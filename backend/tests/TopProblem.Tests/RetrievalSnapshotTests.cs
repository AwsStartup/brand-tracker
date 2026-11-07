using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class RetrievalSnapshotTests
{
    private static JsonElement Json(object value) => JsonSerializer.SerializeToElement(value, Intelligence.Json);
    private static async Task<(Guid User, Guid Run, string Comment)> Seed(ProblemDbContext db, string? body = null, bool missingParent = false)
    {
        var user = new BusinessUser { Email = "snapshot-owner@example.test", Name = "Snapshot" }; db.Add(user);
        var expiry = DateTime.UtcNow.AddDays(2);
        var post = new Content { Id = "hackernews:p", ExternalId = "p", PostId = "hackernews:p", Source = "hackernews", Kind = "Post",
            Title = "Đối soát cửa hàng", Body = "Tìm cách kiểm tra đơn.", ExpiresUtc = expiry };
        var comment = new Content { Id = "hackernews:c", ExternalId = "c", PostId = post.Id, ParentId = missingParent ? "hackernews:missing" : post.Id,
            Source = post.Source, Kind = "Comment", Body = body ?? "K mất tiền nhưng tốn 2h đối soát mỗi ngày.", Score = 99, ExpiresUtc = expiry,
            Author = "private-author", RawJson = "{\"private_upstream\":\"do-not-export\"}" };
        var reply = new Content { Id = "hackernews:d", ExternalId = "d", PostId = post.Id, ParentId = comment.Id, Source = post.Source,
            Kind = "Comment", Body = "Bên tôi không bị vì bán một kênh.", ExpiresUtc = expiry };
        db.AddRange(post, comment, reply);
        var run = new ResearchAnswerRun { OwnerKey = user.Id.ToString("N"), RequestKey = "snapshot", State = "Complete",
            QuestionJson = JsonSerializer.Serialize(new ResearchQuestion("Cửa hàng nhỏ gặp khó khăn gì khi đối soát?", Focus: "cửa hàng"), Intelligence.Json) };
        db.Add(run); await db.SaveChangesAsync();
        var trace = new ResearchTraceData(1, ResearchTrace.Method, "SamplePacked", DateTime.UtcNow,
            new("lexical-corpus-with-recency", 1, 0, 0, "EmbeddingNotConfigured"), 1,
            [new(post.Id, post.Version, ContentRevisions.Observation(post), 1, null, null, 1d / 61, 1, 1, "SelectedByModel")],
            [new(comment.Id, post.Id, comment.Version, ContentRevisions.Observation(comment), 1, ["lexical"])],
            new[] { comment, reply }.Select((c, i) => new TraceComment(c.Id, post.Id, c.Version, ContentRevisions.Observation(c), 90, [], !missingParent,
                i == 0 ? 1 : null, i == 0 ? "Packed:anchor" : "NotSelectedBySampler")).ToArray(),
            [new(post.Id, post.Id, post.Version, ContentRevisions.Observation(post), "body", post.Body!.Length, false, "Post"),
             new(comment.Id, post.Id, comment.Version, ContentRevisions.Observation(comment), "body", Math.Min(650, comment.Body!.Length), comment.Body.Length > 650, "SelectedComment")]);
        await ResearchTrace.SaveAsync(db, run.Id, trace, default); return (user.Id, run.Id, comment.Id);
    }

    [SqlFact] public async Task SnapshotPreservesOriginalTextAndParentRevisionsAndLeavesLabelsPending()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var seeded = await Seed(fixture.Db);
        var service = new ResearchTraceExport(fixture.Db);
        var snapshot = Json(await service.Read(seeded.Run, seeded.User, default, includeSources: true));
        Assert.Equal("retrieval-evaluation-export", snapshot.GetProperty("kind").GetString());
        Assert.Equal("pending-human-review", snapshot.GetProperty("labeling_status").GetString());
        Assert.Equal(3, snapshot.GetProperty("context").GetArrayLength());
        var comment = snapshot.GetProperty("context").EnumerateArray().Single(c => c.GetProperty("id").GetString() == seeded.Comment);
        Assert.Equal("K mất tiền nhưng tốn 2h đối soát mỗi ngày.", comment.GetProperty("text").GetString());
        Assert.Equal("hackernews:p", comment.GetProperty("parent_id").GetString());
        Assert.Equal(64, comment.GetProperty("text_sha256").GetString()!.Length);
        Assert.DoesNotContain("private-author", snapshot.GetRawText());
        Assert.DoesNotContain("do-not-export", snapshot.GetRawText());
        var metadata = Json(await service.Read(seeded.Run, seeded.User, default));
        Assert.False(metadata.TryGetProperty("context", out _));
        Assert.Empty(await fixture.Db.BusinessUsage.ToArrayAsync());
        var contractPath = Environment.GetEnvironmentVariable("PROBLEMRADAR_EVAL_CONTRACT_OUTPUT");
        if (!string.IsNullOrEmpty(contractPath))
        {
            Directory.CreateDirectory(Path.GetDirectoryName(contractPath)!);
            await File.WriteAllTextAsync(contractPath, snapshot.GetRawText()); // Only this synthetic contract, never user data.
        }
    }

    [SqlFact] public async Task CacheUsesOriginalSnapshotAndMissingParentIsNotInvented()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var seeded = await Seed(fixture.Db, missingParent: true);
        var cache = new ResearchAnswerRun { OwnerKey = seeded.User.ToString("N"), RequestKey = "cache", State = "Complete", CachedFromId = seeded.Run };
        fixture.Db.Add(cache); await fixture.Db.SaveChangesAsync();
        var snapshot = Json(await new ResearchTraceExport(fixture.Db).Read(cache.Id, seeded.User, default, includeSources: true));
        Assert.True(snapshot.GetProperty("cached").GetBoolean());
        Assert.Equal(seeded.Run, snapshot.GetProperty("original_run_id").GetGuid());
        Assert.Equal(3, snapshot.GetProperty("context").GetArrayLength());
        Assert.DoesNotContain(snapshot.GetProperty("context").EnumerateArray(), c => c.GetProperty("id").GetString() == "hackernews:missing");
        Assert.Single(await fixture.Db.Set<ResearchTraceRow>().ToArrayAsync());
    }

    [SqlFact] public async Task MutatedUnselectedSourcesAndOversizedSnapshotsAreRefusedWithoutPartialExport()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var seeded = await Seed(fixture.Db);
        await fixture.Db.Contents.Where(c => c.Id == "hackernews:d").ExecuteUpdateAsync(p => p.SetProperty(c => c.Body, "Đã chỉnh sửa."));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => new ResearchTraceExport(fixture.Db)
            .Read(seeded.Run, seeded.User, default, includeSources: true))).Status);
        await using var large = await SqlTestDb.CreateAsync(); var oversized = await Seed(large.Db, new string('x', 2_000_001));
        var service = new ResearchTraceExport(large.Db);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Read(oversized.Run, oversized.User, default, includeSources: true))).Status);
        Assert.Equal("research-retrieval-trace", Json(await service.Read(oversized.Run, oversized.User, default)).GetProperty("kind").GetString());
    }

    [SqlFact] public async Task HttpSnapshotEnforcesOwnerAndNoStoreWithoutCreatingCallsOrQuota()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var seeded = await Seed(fixture.Db);
        await using var factory = new ApiTestFactory(fixture.Db.Database.GetConnectionString()!).WithWebHostBuilder(b => {
            b.UseEnvironment("Development"); b.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?> {
                ["ConnectionStrings:TopProblem"] = fixture.Db.Database.GetConnectionString(), ["Jobs:Enabled"] = "false",
                ["Database:AutoMigrate"] = "false", ["Logging:LogLevel:Default"] = "Warning" }));
            b.ConfigureServices(s => {
                s.RemoveAll<DbContextOptions<ProblemDbContext>>(); s.RemoveAll<ProblemDbContext>();
                s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(fixture.Db.Database.GetConnectionString()));
                s.RemoveAll<BusinessOptions>(); s.AddSingleton(new BusinessOptions { Enabled = true });
            });
        });
        using var client = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        var path = "/api/account/research-traces/" + seeded.Run + "/evaluation";
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(path)).StatusCode);
        var token = (await client.GetFromJsonAsync<JsonElement>("/api/account/csrf")).GetProperty("token").GetString();
        client.DefaultRequestHeaders.Add("X-CSRF-Token", token);
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("snapshot-reader@example.test", "Reader", "snapshot-password-123"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync(path)).StatusCode);
        var user = await fixture.Db.BusinessUsers.SingleAsync(u => u.Email == "snapshot-reader@example.test");
        await fixture.Db.ResearchAnswerRuns.Where(r => r.Id == seeded.Run).ExecuteUpdateAsync(p => p.SetProperty(r => r.OwnerKey, user.Id.ToString("N")));
        Assert.Equal(HttpStatusCode.Conflict,(await client.GetAsync(path)).StatusCode);
        await WorkspaceContentFixture.Grant(fixture.Db,user.Id,"hackernews:p");
        var response = await client.GetAsync(path); response.EnsureSuccessStatusCode(); Assert.True(response.Headers.CacheControl!.NoStore);
        Assert.Equal("retrieval-evaluation-export", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("kind").GetString());
        Assert.Empty(await fixture.Db.BusinessUsage.ToArrayAsync()); Assert.Equal(0, (await fixture.Db.ResearchAnswerRuns.SingleAsync()).ProviderCalls);
    }
}

using System.Text.Json;
using System.Net;
using System.Net.Http.Json;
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

public class TopicEvaluationExportTests
{
    private static TopicEvaluationExport Service(ProblemDbContext db) => new(db,
        new(db, new(db, new ResearchAnswerTests.FakeResearch(), new(db, IntelligenceTests.Options(false), new TestIntelligenceModel()))));

    private static async Task<(Guid User, Guid Topic, Guid Answer, Guid[] Sources)> Seed(ProblemDbContext db)
    {
        var user = new BusinessUser { Email = "evaluation@example.test" };
        var topic = new ResearchTopic { UserId = user.Id, Name = "Cửa hàng", Question = "Câu hỏi đã sửa sau khi tổng hợp" };
        var post = new Content { Id = "fixture:p1", ExternalId = "p1", PostId = "fixture:p1", Kind = "Post", Source = "reddit-archive", Title = "Bán hàng", Body = "Ngữ cảnh bài viết", ExpiresUtc = DateTime.UtcNow.AddDays(1) };
        var comment = new Content { Id = "fixture:c1", ExternalId = "c1", PostId = post.Id, ParentId = post.Id, Source = post.Source, Body = "Tôi chép đơn bằng tay", Score = 10, Author = "not-exported", RawJson = "{\"private\":true}", ExpiresUtc = post.ExpiresUtc };
        var other = new Content { Id = "fixture:unrelated", ExternalId = "unrelated", Body = "Không nằm trong lần nghiên cứu" };
        db.AddRange(user, topic, post, comment, other);
        var sources = new[] { Guid.NewGuid(), Guid.NewGuid() }; var id = Guid.NewGuid();
        foreach (var runId in sources.Append(id))
        {
            var cite = new ResearchCitation(comment.Id, post.Id, comment.Body, "body", comment.Source, null, null);
            var finding = new ResearchFinding("Thao tác nhập đơn", "Chép đơn bằng tay", "Có thể giảm nhập lặp", "Thử công cụ", "Phỏng vấn", [cite], [], 1);
            var answer = new ResearchAnswer(runId, "limited", "Còn nhập liệu thủ công", ResearchPlanning.Plan(new("Vấn đề của cửa hàng?")),
                [finding], new(1,1,1,1,1,2,false), [], new(2,100,30,false), DateTime.UtcNow,
                TopicSynthesis: runId == id ? new(sources, "saved-fingerprint") : null);
            db.Add(new ResearchAnswerRun { Id = runId, OwnerKey = user.Id.ToString("N"), RequestKey = runId.ToString(), State = "Complete",
                QuestionJson = JsonSerializer.Serialize(answer.Plan.Scope, Intelligence.Json), AnswerJson = JsonSerializer.Serialize(answer, Intelligence.Json),
                DependenciesJson = JsonSerializer.Serialize(new[] { post, comment }.Select(c => new ContentDependency(c.Id, c.Version, ContentRevisions.Observation(c))), Intelligence.Json) });
        }
        db.Add(new ResearchTopicAnswer { TopicId = topic.Id, RunId = id });
        await db.SaveChangesAsync(); return (user.Id, topic.Id, id, sources);
    }

    [SqlFact] public async Task ExportPreservesOriginalScopeUsageAndContextWithUnknownLabelsAndNoWrites()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db);
        var bytes = await Service(f.Db).Read(seed.Topic, seed.Answer, seed.User, default);
        using var doc = JsonDocument.Parse(bytes); var root = doc.RootElement; var c = root.GetProperty("cases")[0]; var p = root.GetProperty("pairs")[0];
        Assert.Equal("Vấn đề của cửa hàng?", c.GetProperty("question").GetString());
        Assert.Equal(JsonValueKind.Null, c.GetProperty("answerable").ValueKind);
        Assert.All(c.GetProperty("judgments").EnumerateObject(), j => Assert.Equal(JsonValueKind.Null, j.Value.ValueKind));
        Assert.Equal(2, c.GetProperty("context").GetArrayLength()); Assert.Equal(2, p.GetProperty("source_answers").GetArrayLength());
        Assert.Equal(100, p.GetProperty("synthesis").GetProperty("usage").GetProperty("inputTokens").GetInt32());
        var text = System.Text.Encoding.UTF8.GetString(bytes);
        Assert.DoesNotContain("not-exported", text); Assert.DoesNotContain("unrelated", text); Assert.DoesNotContain("rawJson", text); Assert.DoesNotContain("ownerKey", text);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Equal(3, await f.Db.ResearchAnswerRuns.CountAsync());
    }

    [SqlFact] public async Task ForeignOwnerUnlinkedAnswerAndNonSynthesisCannotExport()
    {
        await using var f = await SqlTestDb.CreateAsync(); var s = await Seed(f.Db); var service = Service(f.Db);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Read(s.Topic, s.Answer, Guid.NewGuid(), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Read(s.Topic, s.Sources[0], s.User, default))).Status);
        f.Db.Add(new ResearchTopicAnswer { TopicId = s.Topic, RunId = s.Sources[0] }); await f.Db.SaveChangesAsync();
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Read(s.Topic, s.Sources[0], s.User, default))).Status);
        await f.Db.ResearchAnswerRuns.Where(r => r.Id == s.Sources[1]).ExecuteUpdateAsync(p => p.SetProperty(r => r.OwnerKey, Guid.NewGuid().ToString("N")));
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Read(s.Topic, s.Answer, s.User, default))).Status);
    }

    [SqlFact] public async Task HttpExportRequiresOwnerSessionAndReturnsPrivateDownloadWithoutAi()
    {
        await using var f = await SqlTestDb.CreateAsync(); var s = await Seed(f.Db); var model = new ResearchAnswerTests.FakeResearch();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b => {
            b.UseEnvironment("Development");
            b.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?> {
                ["ConnectionStrings:TopProblem"] = f.Db.Database.GetConnectionString(), ["Jobs:Enabled"] = "false",
                ["Database:AutoMigrate"] = "false", ["Logging:LogLevel:Default"] = "Warning" }));
            b.ConfigureServices(services => {
                services.RemoveAll<DbContextOptions<ProblemDbContext>>(); services.RemoveAll<ProblemDbContext>();
                services.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                services.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(f.Db.Database.GetConnectionString()));
                services.RemoveAll<BusinessOptions>(); services.AddSingleton(new BusinessOptions { Enabled = true });
                services.RemoveAll<IResearchSynthesizer>(); services.AddSingleton<IResearchSynthesizer>(model);
            });
        });
        using var client = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        var path = $"/api/account/research-topics/{s.Topic}/answers/{s.Answer}/evaluation";
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(path)).StatusCode);
        var csrf = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf.GetProperty("token").GetString());
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("export-http@example.test", "Research", "password-for-test-123"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync(path)).StatusCode);
        var owner = await f.Db.BusinessUsers.SingleAsync(u => u.Email == "export-http@example.test");
        await f.Db.Set<ResearchTopic>().Where(t => t.Id == s.Topic).ExecuteUpdateAsync(p => p.SetProperty(t => t.UserId, owner.Id));
        await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p => p.SetProperty(r => r.OwnerKey, owner.Id.ToString("N")));
        Assert.Equal(HttpStatusCode.Conflict,(await client.GetAsync(path)).StatusCode);
        await WorkspaceContentFixture.Grant(f.Db,owner.Id,"fixture:p1");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token"); // GET is read-only.
        var response = await client.GetAsync(path); response.EnsureSuccessStatusCode();
        Assert.True(response.Headers.CacheControl!.NoStore); Assert.Equal("attachment", response.Content.Headers.ContentDisposition!.DispositionType);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("topic-evaluation-export", json.GetProperty("kind").GetString());
        var fixturePath = Environment.GetEnvironmentVariable("TOPPROBLEM_EVAL_EXPORT_FIXTURE");
        if (!string.IsNullOrEmpty(fixturePath)) await File.WriteAllTextAsync(fixturePath, json.GetRawText());
        await f.Db.Contents.Where(c => c.Id == "fixture:p1").ExecuteUpdateAsync(p => p.SetProperty(c => c.Body, "changed"));
        Assert.Equal(HttpStatusCode.Conflict, (await client.GetAsync(path)).StatusCode);
        Assert.Equal(0, model.Calls); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact] public async Task OversizedContextIsRejectedRatherThanTruncated()
    {
        await using var f = await SqlTestDb.CreateAsync(); var s = await Seed(f.Db);
        var post = await f.Db.Contents.SingleAsync(c => c.Id == "fixture:p1"); post.Body = new string('x', 1_100_000);
        foreach (var run in await f.Db.ResearchAnswerRuns.ToArrayAsync())
        {
            var dependencies = JsonSerializer.Deserialize<ContentDependency[]>(run.DependenciesJson, Intelligence.Json)!;
            run.DependenciesJson = JsonSerializer.Serialize(dependencies.Select(d => d.Id == post.Id ? d with { Hash = ContentRevisions.Observation(post) } : d), Intelligence.Json);
        }
        await f.Db.SaveChangesAsync();
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Read(s.Topic, s.Answer, s.User, default))).Status);
    }

    [SqlFact] public async Task ChangedOrUnavailableDependencyNeverExportsPartialContext()
    {
        foreach (var change in new[] { "changed", "removed", "missing" })
        {
        await using var f = await SqlTestDb.CreateAsync(); var s = await Seed(f.Db);
        var rows = f.Db.Contents.Where(c => c.Id == "fixture:c1");
        if (change == "changed") await rows.ExecuteUpdateAsync(p => p.SetProperty(c => c.Score, 11));
        else if (change == "removed") await rows.ExecuteUpdateAsync(p => p.SetProperty(c => c.Availability, "Removed"));
        else await rows.ExecuteDeleteAsync();
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Read(s.Topic, s.Answer, s.User, default))).Status);
        }
    }
}

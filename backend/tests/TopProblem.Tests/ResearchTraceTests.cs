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

public sealed class ResearchTraceTests
{
    private static readonly ResearchQuestion Question = new("Đối soát đơn hàng gặp khó khăn gì?", Focus: "cửa hàng");
    private static readonly DateTime Now = DateTime.UtcNow;
    private static Content Post(string id) => new() { Id = "hackernews:" + id, ExternalId = id, PostId = "hackernews:" + id,
        Source = "hackernews", Kind = "Post", Title = "Đối soát đơn hàng", Body = "Trao đổi về cửa hàng.", CreatedUtc = Now, ExpiresUtc = Now.AddDays(2) };
    private static Content Comment(Content post, int index) => new() { Id = "hackernews:c" + index.ToString("D3"), ExternalId = "c" + index,
        PostId = post.Id, ParentId = post.Id, Source = post.Source, Kind = "Comment", Body = "Tôi mất 2 giờ để đối soát đơn hàng vì nhập sai số lượng. " + index,
        Score = index, CreatedUtc = Now, ExpiresUtc = post.ExpiresUtc };
    private static ResearchAnswerService Service(ProblemDbContext db, Model model) => new(db,
        new(db, model, new(db, IntelligenceTests.Options(false), new TestIntelligenceModel())),
        new(db, new() { FreeSearchLimit = 20 }), IntelligenceTests.Options(false));
    private static async Task<Guid> Seed(ProblemDbContext db, int comments = 32)
    {
        var user = new BusinessUser { Email = "trace@example.test", Name = "Trace" };
        db.Add(user); var post = Post("p"); db.Add(post);
        db.AddRange(Enumerable.Range(0, comments).Select(i => Comment(post, i)));
        await db.SaveChangesAsync(); return user.Id;
    }
    private static JsonElement Json(object value) => JsonSerializer.SerializeToElement(value, Intelligence.Json);
    private static async Task<ResearchTraceData> ReadTrace(ProblemDbContext db, Guid id) =>
        JsonSerializer.Deserialize<ResearchTraceData>((await db.Set<ResearchTraceRow>().AsNoTracking().SingleAsync(r => r.RunId == id)).PayloadJson, Intelligence.Json)!;

    [SqlFact] public async Task TracePreservesActualRanksAndExplicitlyRecordsOutsideCatalogWindow()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var posts = Enumerable.Range(0, 30).Select(i => Post("p" + i.ToString("D2"))).ToArray();
        fixture.Db.AddRange(posts); await fixture.Db.SaveChangesAsync();
        var result = await new ResearchRetrieval(fixture.Db, IntelligenceTests.Options(false), new TestIntelligenceModel())
            .RetrieveAsync(Question, _ => throw new Exception("No embedding expected"), default);
        var trace = result.Trace!;
        Assert.Equal(24, result.Posts.Length); Assert.Equal(30, trace.Posts.Length);
        Assert.Equal(result.Posts.Select(p => p.Id), trace.Posts.Where(p => p.CatalogRank.HasValue).Select(p => p.Id));
        Assert.Equal(Enumerable.Range(1, 30), trace.Posts.Select(p => p.LexicalRank!.Value));
        Assert.Equal(6, trace.Posts.Count(p => p.Decision == "OutsideCandidateWindow"));
        Assert.All(trace.Posts, p => { Assert.Null(p.LocalRank); Assert.Null(p.MentionRank); Assert.Equal(1d / (60 + p.LexicalRank!.Value), p.FusionScore); });
        Assert.Equal("EmbeddingNotConfigured", trace.Retrieval.DegradedReason);
        Assert.Empty(trace.Comments); Assert.Empty(trace.Packed);
    }

    [SqlFact] public async Task PersistedTraceDescribesSamplerAndPackingWithoutRawTextOrHumanLabels()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var user = await Seed(fixture.Db); var model = new Model();
        var answer = await Service(fixture.Db, model).Answer(new(Question, "trace"), user, false, default);
        var trace = await ReadTrace(fixture.Db, answer.Id!.Value);
        Assert.Equal("SamplePacked", trace.Stage); Assert.Equal(32, trace.AvailableComments);
        Assert.Equal(32, trace.Comments.Length); Assert.Equal(24, trace.Comments.Count(c => c.SelectionRank.HasValue));
        Assert.Contains(trace.Comments, c => c.Decision == "NotSelectedBySampler");
        Assert.All(trace.Comments.Where(c => c.SelectionRank.HasValue), c => Assert.StartsWith("Packed:", c.Decision));
        Assert.Equal(24, trace.Packed.Where(p => p.Role == "SelectedComment").Select(p => p.Id).Distinct().Count());
        Assert.All(trace.Packed, p => Assert.InRange(p.Characters, 1, 900));
        Assert.Contains(trace.Seeds, s => s.Paths.Contains("lexical"));
        Assert.NotEmpty(trace.CatalogExamples!);
        Assert.Equal("SelectedByModel", Assert.Single(trace.Posts).Decision);
        var export = Json(await new ResearchTraceExport(fixture.Db).Read(answer.Id.Value, user, default));
        Assert.Equal("pending-human-review", export.GetProperty("labelingStatus").GetString());
        Assert.Equal("Complete", export.GetProperty("executionState").GetString());
        Assert.DoesNotContain("Tôi mất 2 giờ", export.GetRawText());
        Assert.DoesNotContain("trace@example.test", export.GetRawText());
    }

    [SqlFact] public async Task FailureAfterPackingKeepsTraceAndCachePointsToOriginalWithoutNewRetrieval()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var user = await Seed(fixture.Db, 2);
        var model = new Model { FailSynthesis = true }; var service = Service(fixture.Db, model);
        await Assert.ThrowsAsync<AnalysisException>(() => service.Answer(new(Question, "failed"), user, false, default));
        var failed = await fixture.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync();
        var export = Json(await new ResearchTraceExport(fixture.Db).Read(failed.Id, user, default));
        Assert.Equal("Failed", export.GetProperty("executionState").GetString());
        Assert.Equal("SamplePacked", export.GetProperty("trace").GetProperty("stage").GetString());
        Assert.True((await fixture.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
        model.FailSynthesis = false;
        var a = await service.Answer(new(Question, "success"), user, false, default); var calls = model.Calls;
        var b = await service.Answer(new(Question, "cache"), user, false, default);
        var cached = Json(await new ResearchTraceExport(fixture.Db).Read(b.Id!.Value, user, default));
        Assert.True(cached.GetProperty("cached").GetBoolean()); Assert.Equal(a.Id, cached.GetProperty("originalRunId").GetGuid());
        Assert.Equal(calls, model.Calls);
        Assert.Equal(2, await fixture.Db.Set<ResearchTraceRow>().CountAsync()); // failed + original, no cache trace
    }

    [SqlFact] public async Task TraceRejectsCrossOwnerMissingOldRunAndMutatedUnselectedComment()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var user = await Seed(fixture.Db);
        var answer = await Service(fixture.Db, new Model()).Answer(new(Question, "owner"), user, false, default);
        var export = new ResearchTraceExport(fixture.Db);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => export.Read(answer.Id!.Value, Guid.NewGuid(), default))).Status);
        var old = new ResearchAnswerRun { OwnerKey = user.ToString("N"), RequestKey = "old", State = "Complete" };
        fixture.Db.Add(old); await fixture.Db.SaveChangesAsync();
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => export.Read(old.Id, user, default))).Status);
        var trace = await ReadTrace(fixture.Db, answer.Id!.Value);
        var skipped = trace.Comments.First(c => c.SelectionRank == null && !trace.Packed.Any(p => p.Id == c.Id));
        await fixture.Db.Contents.Where(c => c.Id == skipped.Id).ExecuteUpdateAsync(p => p.SetProperty(c => c.Score, 9999));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => export.Read(answer.Id.Value, user, default))).Status);
        Assert.Equal(1, await fixture.Db.Set<ResearchTraceRow>().CountAsync());
    }

    [SqlFact] public async Task EmptySelectionAndEmptyCorpusRemainDistinctFromModelFailures()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var user = await Seed(fixture.Db, 1); var model = new Model { SelectNone = true };
        var service = Service(fixture.Db, model);
        var none = await service.Answer(new(Question, "none"), user, false, default);
        var trace = await ReadTrace(fixture.Db, none.Id!.Value);
        Assert.Equal("CatalogSelected", trace.Stage); Assert.Equal("NotSelectedByModel", Assert.Single(trace.Posts).Decision);
        Assert.Empty(trace.Packed);
        var empty = await service.Answer(new(Question with { Source = "youtube" }, "empty"), user, false, default);
        trace = await ReadTrace(fixture.Db, empty.Id!.Value);
        Assert.Equal("Retrieved", trace.Stage); Assert.Empty(trace.Posts); Assert.Equal("empty-corpus", trace.Retrieval.Mode);
        Assert.Equal(1, model.Calls);
    }

    [SqlFact] public async Task TraceCanValidateMoreThanSqlParameterLimitAndRejectsMissingOrSuppressedSources()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var user = await Seed(fixture.Db, 2105);
        var post = await fixture.Db.Contents.FirstAsync(c => c.Kind == "Post");
        var run = new ResearchAnswerRun { OwnerKey = user.ToString("N"), RequestKey = "large", State = "Failed" };
        fixture.Db.Add(run); await fixture.Db.SaveChangesAsync();
        var rows = await fixture.Db.Contents.Where(c => c.Kind == "Comment").ToArrayAsync();
        var trace = new ResearchTraceData(1, ResearchTrace.Method, "SamplePacked", DateTime.UtcNow,
            new("lexical-corpus-with-recency", 1, 0, 0, "EmbeddingNotConfigured"), 1,
            [new(post.Id, post.Version, ContentRevisions.Observation(post), 1, null, null, 1d / 61, 1, 1, "SelectedByModel")], [],
            rows.Select(c => new TraceComment(c.Id, post.Id, c.Version, ContentRevisions.Observation(c), 0, [], false, null, "NotSelectedBySampler")).ToArray(), []);
        await ResearchTrace.SaveAsync(fixture.Db, run.Id, trace, default);
        var export = new ResearchTraceExport(fixture.Db);
        Assert.Equal(2105, Json(await export.Read(run.Id, user, default)).GetProperty("trace").GetProperty("comments").GetArrayLength());
        await fixture.Db.Contents.Where(c => c.Id == rows[0].Id).ExecuteUpdateAsync(p => p.SetProperty(c => c.Availability, "Suppressed"));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => export.Read(run.Id, user, default))).Status);
    }

    [SqlFact] public async Task HttpTraceRequiresSessionHonorsOwnerAndNoStoreAndNeverUsesQuota()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var user = await Seed(fixture.Db, 2);
        var answer = await Service(fixture.Db, new Model()).Answer(new(Question, "http"), user, false, default);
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
        var path = "/api/account/research-traces/" + answer.Id;
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(path)).StatusCode);
        var token = (await client.GetFromJsonAsync<JsonElement>("/api/account/csrf")).GetProperty("token").GetString();
        client.DefaultRequestHeaders.Add("X-CSRF-Token", token);
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("reader@example.test", "Reader", "reader-password-123"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync(path)).StatusCode);
        var reader = await fixture.Db.BusinessUsers.SingleAsync(u => u.Email == "reader@example.test");
        await fixture.Db.ResearchAnswerRuns.Where(r => r.Id == answer.Id).ExecuteUpdateAsync(p => p.SetProperty(r => r.OwnerKey, reader.Id.ToString("N")));
        Assert.Equal(HttpStatusCode.Conflict,(await client.GetAsync(path)).StatusCode);
        await WorkspaceContentFixture.Grant(fixture.Db,reader.Id,await fixture.Db.Contents.Where(c=>c.Kind=="Post").Select(c=>c.Id).SingleAsync());
        var response = await client.GetAsync(path); response.EnsureSuccessStatusCode();
        Assert.True(response.Headers.CacheControl!.NoStore);
        Assert.Equal("research-retrieval-trace", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("kind").GetString());
        Assert.Single(await fixture.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact] public async Task LocalSemanticOriginIsRecordedEvenWithoutLexicalMatch()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var post = Post("semantic"); post.Title = "Một câu chuyện"; post.Body = "Một trải nghiệm.";
        var comment = Comment(post, 0); comment.Body = "Mất công chép từng dòng giữa hai phần mềm.";
        fixture.Db.AddRange(post, comment); await fixture.Db.SaveChangesAsync();
        var local = new LocalSemanticRetrieval(new() { Enabled = true, PersistentIndex = false }, new Ranker(comment.Id));
        var result = await new ResearchRetrieval(fixture.Db, IntelligenceTests.Options(false), new TestIntelligenceModel(), local)
            .RetrieveAsync(Question, _ => throw new Exception("Paid embedding not expected"), default);
        var trace = result.Trace!;
        var item = Assert.Single(trace.Posts); Assert.Null(item.LexicalRank); Assert.Equal(1, item.LocalRank);
        Assert.Equal(new[] { "local-semantic" }, Assert.Single(trace.Seeds).Paths);
        Assert.Equal("hybrid-local-semantic-rrf", trace.Retrieval.Mode);
    }

    [SqlFact] public async Task SelectedCommentsCutByTextBudgetAreNotReportedAsModelInput()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var user = await Seed(fixture.Db, 0);
        for (var p = 1; p <= 4; p++)
        {
            var post = Post("long" + p); fixture.Db.Add(post);
            for (var i = 0; i < 32; i++)
            {
                var comment = Comment(post, i);
                comment.Id = "hackernews:long" + p + "c" + i;
                comment.ExternalId = "long" + p + "c" + i;
                comment.Body += new string('x', 1100);
                fixture.Db.Add(comment);
            }
        }
        await fixture.Db.SaveChangesAsync();
        var answer = await Service(fixture.Db, new Model { SelectedLimit = 4 }).Answer(new(Question, "long"), user, false, default);
        var trace = await ReadTrace(fixture.Db, answer.Id!.Value);
        Assert.True(trace.Packed.Sum(p => p.Characters) <= 26000);
        Assert.Contains(trace.Comments, c => c.Decision == "SelectedButNotPacked");
        Assert.All(trace.Comments.Where(c => c.Decision == "SelectedButNotPacked"), c => Assert.DoesNotContain(trace.Packed, p => p.Id == c.Id));
        Assert.Contains(trace.Packed, p => p.Truncated);
    }

    private sealed class Ranker(string id) : ILocalSemanticRanker
    {
        public Task<LocalSemanticResult> RankAsync(string query, LocalSemanticDocument[] documents, CancellationToken ct)
            => Task.FromResult(new LocalSemanticResult("fixture", [new(id, .9)], documents.Length, 0));
    }

    [SqlFact] public async Task FailedCatalogSelectionStillHasInputExamplesButNoPackedSample()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var user = await Seed(fixture.Db, 2);
        await Assert.ThrowsAsync<AnalysisException>(() => Service(fixture.Db, new Model { FailSelection = true })
            .Answer(new(Question, "failed-selection"), user, false, default));
        var run = await fixture.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync();
        var trace = await ReadTrace(fixture.Db, run.Id);
        Assert.Equal("CatalogPrepared", trace.Stage); Assert.NotEmpty(trace.CatalogExamples!);
        Assert.Empty(trace.Packed); Assert.Empty(trace.Comments);
        var exported = Json(await new ResearchTraceExport(fixture.Db).Read(run.Id, user, default));
        Assert.Equal("Failed", exported.GetProperty("executionState").GetString());
    }

    private sealed class Model : IResearchSynthesizer
    {
        public int Calls; public bool FailSynthesis, SelectNone, FailSelection; public int SelectedLimit = 1;
        private async Task Call(ExtractionObserver observer, CancellationToken ct)
        { await observer.BeforeRequest(ct); Calls++; await observer.RecordUsage(10, 2, ct); }
        public async Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver observer, CancellationToken ct)
        { await Call(observer, ct); if (FailSelection) throw new AnalysisException("SelectionFailure"); return SelectNone ? [] : catalog.Take(SelectedLimit).Select(p => p.Id).ToArray(); }
        public async Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver observer, CancellationToken ct)
        { await Call(observer, ct); if (FailSynthesis) throw new AnalysisException("TransportFailure"); return new("", []); }
        public Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] sources, ResearchDraft draft, ExtractionObserver observer, CancellationToken ct)
            => throw new Exception("No findings require verification");
    }
}

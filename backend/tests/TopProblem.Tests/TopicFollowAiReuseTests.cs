using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class TopicFollowAiReuseTests
{
    private const string Post = "youtube:v_abcdefghijk";
    private sealed class Source : IConversationSource
    {
        public string Name => "youtube";
        public Task<SourcePage> FetchAsync(string id, string? cursor, RequestBudget budget, CancellationToken ct)
        {
            budget.Take();
            return Task.FromResult(new SourcePage([
                new() { Id = Post, PostId = Post, ExternalId = "v_abcdefghijk", Source = Name, Kind = "Post", Title = "FPT kết nối", Body = "Mạng chậm", ExpiresUtc = DateTime.UtcNow.AddYears(1) },
                new() { Id = "youtube:c_one", ExternalId = "c_one", PostId = Post, ParentId = Post, Source = Name, Kind = "Comment", Body = "Tôi mất kết nối", ExpiresUtc = DateTime.UtcNow.AddYears(1) }
            ], null));
        }
    }
    private sealed class Model : IResearchSynthesizer
    {
        public int Calls;
        public bool Fail;
        public async Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver observer, CancellationToken ct)
        {
            Calls++; await observer.BeforeRequest(ct); await observer.RecordUsage(12, 3, ct);
            if (Fail) throw new AnalysisException("FixtureFailure");
            return []; // A valid insufficient-evidence result is also worth caching.
        }
        public Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver observer, CancellationToken ct) => throw new InvalidOperationException();
        public Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] sources, ResearchDraft draft, ExtractionObserver observer, CancellationToken ct) => throw new InvalidOperationException();
    }
    private static async Task<ResearchTopic> Topic(ProblemDbContext db, Guid? userId = null)
    {
        if (userId == null) { var user = new BusinessUser { Email = Guid.NewGuid() + "@example.test" }; db.Add(user); WorkspaceProvisioning.AddDefault(db,user); userId = user.Id; }
        var t = new ResearchTopic { Id = Guid.NewGuid(), UserId = userId.Value, Name = "FPT", Question = "Khách hàng FPT gặp khó khăn gì?", Mode = "feedback", Focus = "FPT" };
        db.AddRange(t, new TopicFollow { TopicId = t.Id, Enabled = true }); await db.SaveChangesAsync(); return t;
    }
    private static async Task<LiveResearchRun> Run(ProblemDbContext db, ResearchTopic t, bool follow = true)
    {
        var request = LiveResearchService.Validate(new(t.Question, ["youtube"], Guid.NewGuid().ToString(), true, Focus: t.Focus));
        var usage = new BusinessUsage { UserId = t.UserId };
        var run = new LiveResearchRun { UserId = t.UserId, OwnerKey = t.UserId.ToString("N"), RequestKey = request.RequestKey,
            RequestJson = JsonSerializer.Serialize(request, Intelligence.Json), UsageId = usage.Id };
        db.AddRange(usage, run);
        if (follow) db.Add(new TopicFollowCycle { RunId = run.Id, TopicId = t.Id, CreatedUtc = DateTime.UtcNow, PlannedCredits = 2 });
        await db.SaveChangesAsync(); return run;
    }
    private static ResearchAnswerRequest Input(LiveResearchRun run, ResearchTopic t) => new(new(t.Question, "feedback", t.Focus, PostIds: [Post]), "live-ai:" + run.Id);
    private static (LiveResearchJob Job, ResearchAnswerService Answers, TopicFollowService Follow) Services(ProblemDbContext db, Model model, IntelligenceOptions? options = null)
    {
        options ??= IntelligenceTests.Options(false);
        var business = new BusinessService(db, new() { FreeSearchLimit = 100 });
        var answers = new ResearchAnswerService(db, new(db, model, new(db, options, new TestIntelligenceModel())), business, options);
        var collector = new SourceCollector(db, new(db, new ContentStorageOptions()), [new Source()], NullLogger<SourceCollector>.Instance);
        var reddit = new ThreadCollector(db, new(db), new PageClient(), NullLogger<ThreadCollector>.Instance);
        return (new(db, new LiveResearchTests.FakeSearch(), collector, reddit, new(), new(), answers, business), answers,
            new(db, business, new(), new(), new(), new(), new ConfigurationBuilder().Build()));
    }
    private static async Task<ResearchAnswerRun> Complete(ProblemDbContext db, ResearchTopic t, Model model)
    {
        var run = await Run(db, t); var s = Services(db, model);
        await s.Job.RunAsync(run.Id, default); await s.Follow.Settle(run.Id, default);
        db.ChangeTracker.Clear();
        return await db.ResearchAnswerRuns.AsNoTracking().SingleAsync(a => a.Id == db.LiveResearchRuns.Where(l => l.Id == run.Id).Select(l => l.AnswerRunId).Single());
    }
    private static Task Expire(ProblemDbContext db) => db.ResearchAnswerRuns.ExecuteUpdateAsync(p => p.SetProperty(a => a.ExpiresUtc, DateTime.UtcNow.AddDays(-1)));

    [SqlFact] public async Task UnchangedDailyFollowReusesExpiredAnswerWithoutAiEmbeddingOrExtraQuotaAndDoesNotFillTopic()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Topic(f.Db); var model = new Model();
        var original = await Complete(f.Db, t, model); Assert.Equal(1, model.Calls); await Expire(f.Db);
        var cached = await Complete(f.Db, t, model);
        Assert.Equal(original.Id, cached.CachedFromId); Assert.Null(cached.UsageId); Assert.Equal(0, cached.ProviderCalls); Assert.Equal(0, cached.EmbeddingRequests);
        var value = JsonSerializer.Deserialize<ResearchAnswer>(cached.AnswerJson!, Intelligence.Json)!;
        Assert.True(value.Replayed); Assert.True(value.Cache!.Hit); Assert.Equal(1, value.Cache.OriginalUsage!.Calls);
        Assert.Equal(JsonSerializer.Deserialize<ResearchAnswer>(original.AnswerJson!, Intelligence.Json)!.AsOfUtc, value.AsOfUtc);
        Assert.True(cached.ExpiresUtc > DateTime.UtcNow); Assert.Equal(1, model.Calls);
        Assert.Equal(3, await f.Db.BusinessUsage.CountAsync(u => !u.Refunded)); Assert.Single(await f.Db.Set<ResearchTopicAnswer>().ToArrayAsync());
        await Expire(f.Db); var third = await Complete(f.Db, t, model); Assert.Equal(original.Id, third.CachedFromId); Assert.Equal(1, model.Calls);
        var history = JsonSerializer.SerializeToElement(await Services(f.Db, model).Follow.Read(t.Id, t.UserId, default), Intelligence.Json);
        Assert.Equal(2, history.GetProperty("cycles").EnumerateArray().Count(c => c.GetProperty("ai").GetProperty("reused").GetBoolean()));
        Assert.Single(await f.Db.Set<ResearchTopicAnswer>().ToArrayAsync());
    }

    [SqlFact] public async Task FullCorpusGateDetectsUnselectedCommentReplyReactionRemovalAndScopeOrModelChanges()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Topic(f.Db); var model = new Model();
        await Complete(f.Db, t, model); await Expire(f.Db);
        var pending = await Run(f.Db, t); await f.Db.LiveResearchRuns.Where(l => l.Id == pending.Id).ExecuteUpdateAsync(p => p.SetProperty(l => l.State, "Running"));
        var service = Services(f.Db, model).Answers;
        // A comment absent from the answer dependencies must still invalidate reuse.
        f.Db.Add(new Content { Id = "youtube:c_unselected", ExternalId = "c_unselected", Source = "youtube", PostId = Post, ParentId = "youtube:c_one", Body = "Một nhánh khác", ExpiresUtc = DateTime.UtcNow.AddYears(1) }); await f.Db.SaveChangesAsync();
        Assert.Null(await service.TryReuseFollow(Input(pending, t), pending.Id, t.UserId, default));
        await f.Db.Contents.Where(c => c.Id == "youtube:c_unselected").ExecuteDeleteAsync(); // Isolated fixture only.
        await f.Db.Contents.Where(c => c.Id == "youtube:c_one").ExecuteUpdateAsync(p => p.SetProperty(c => c.ParentId, "youtube:c_other"));
        Assert.Null(await service.TryReuseFollow(Input(pending, t), pending.Id, t.UserId, default));
        await f.Db.Contents.Where(c => c.Id == "youtube:c_one").ExecuteUpdateAsync(p => p.SetProperty(c => c.ParentId, Post).SetProperty(c => c.RawJson, "{\"reactions\":{\"love\":2}}"));
        Assert.Null(await service.TryReuseFollow(Input(pending, t), pending.Id, t.UserId, default));
        await f.Db.Contents.Where(c => c.Id == "youtube:c_one").ExecuteUpdateAsync(p => p.SetProperty(c => c.RawJson, (string?)null).SetProperty(c => c.Availability, "Removed"));
        Assert.Null(await service.TryReuseFollow(Input(pending, t), pending.Id, t.UserId, default));
        await f.Db.Contents.Where(c => c.Id == "youtube:c_one").ExecuteUpdateAsync(p => p.SetProperty(c => c.Availability, "Available"));
        var input = Input(pending, t);
        Assert.Null(await service.TryReuseFollow(input with { Question = input.Question with { Q = "Câu hỏi khác?" } }, pending.Id, t.UserId, default));
        var options = IntelligenceTests.Options(false); options.Extraction.Model = "different-model";
        Assert.Null(await Services(f.Db, model, options).Answers.TryReuseFollow(input, pending.Id, t.UserId, default));
        Assert.NotNull(await service.TryReuseFollow(input, pending.Id, t.UserId, default)); Assert.Equal(1, model.Calls);
    }

    [SqlFact] public async Task ChangedDataAndFailedPriorAiRunAgainWhileManualSearchKeepsItsTtl()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Topic(f.Db); var model = new Model();
        await Complete(f.Db, t, model); await Expire(f.Db);
        f.Db.Add(new Content { Id = "youtube:c_extra", Source = "youtube", ExternalId = "c_extra", PostId = Post, ParentId = Post, Body = "Phản hồi mới", ExpiresUtc = DateTime.UtcNow.AddYears(1) }); await f.Db.SaveChangesAsync();
        var changed = await Complete(f.Db, t, model); Assert.Null(changed.CachedFromId); Assert.Equal(2, model.Calls);
        await Expire(f.Db); var manual = await Run(f.Db, t, follow: false); await Services(f.Db, model).Job.RunAsync(manual.Id, default); Assert.Equal(3, model.Calls);
        await Expire(f.Db); var failedTopic = await Topic(f.Db); var failure = await Run(f.Db, failedTopic); model.Fail = true;
        await Services(f.Db, model).Job.RunAsync(failure.Id, default); model.Fail = false;
        Assert.Equal("Failed", (await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync(a => a.OwnerKey == failedTopic.UserId.ToString("N"))).State);
        var retried = await Complete(f.Db, failedTopic, model); Assert.Null(retried.CachedFromId); Assert.Equal(5, model.Calls);
    }

    [SqlFact] public async Task GateNeverReusesAnotherOwnersOrAnotherTopicsExpiredAnswer()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Topic(f.Db); var model = new Model(); await Complete(f.Db, t, model); await Expire(f.Db);
        foreach (var other in new[] { await Topic(f.Db), await Topic(f.Db, t.UserId) })
        {
            var pending = await Run(f.Db, other); await f.Db.LiveResearchRuns.Where(l => l.Id == pending.Id).ExecuteUpdateAsync(p => p.SetProperty(l => l.State, "Running"));
            Assert.Null(await Services(f.Db, model).Answers.TryReuseFollow(Input(pending, other), pending.Id, other.UserId, default));
        }
        Assert.Equal(1, model.Calls); Assert.Single(await f.Db.ResearchAnswerRuns.ToArrayAsync());
    }

    [SqlFact] public async Task ChangeBeyondFiveHundredCommentNotificationSampleStillInvalidatesAiReuse()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Topic(f.Db); var model = new Model();
        for (var i = 0; i < 505; i++) f.Db.Add(new Content { Id = "youtube:c_bulk_" + i.ToString("D4"), ExternalId = "c_bulk_" + i,
            Source = "youtube", PostId = Post, ParentId = Post, Body = "Phản hồi " + i, ExpiresUtc = DateTime.UtcNow.AddYears(1) });
        await f.Db.SaveChangesAsync(); var original = await Complete(f.Db, t, model); await Expire(f.Db);
        const string changed = "youtube:c_bulk_0504";
        Assert.DoesNotContain(changed, original.DependenciesJson);
        await f.Db.Contents.Where(c => c.Id == changed).ExecuteUpdateAsync(p => p.SetProperty(c => c.Score, 99));
        var run = await Run(f.Db, t); await f.Db.LiveResearchRuns.Where(l => l.Id == run.Id).ExecuteUpdateAsync(p => p.SetProperty(l => l.State, "Running"));
        Assert.Null(await Services(f.Db, model).Answers.TryReuseFollow(Input(run, t), run.Id, t.UserId, default));
        Assert.Equal(1, model.Calls);
    }

    [SqlFact] public async Task FollowCanRevalidateItsPriorCacheReceiptWithoutBuildingAnAliasChain()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Topic(f.Db); var model = new Model();
        var manual = await Run(f.Db, t, follow: false); await Services(f.Db, model).Job.RunAsync(manual.Id, default);
        var original = (await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync(l => l.Id == manual.Id)).AnswerRunId;
        var first = await Complete(f.Db, t, model); Assert.Equal(original, first.CachedFromId);
        await Expire(f.Db); var next = await Complete(f.Db, t, model);
        Assert.Equal(original, next.CachedFromId); Assert.Equal(1, model.Calls);
        Assert.Single(await f.Db.Set<ResearchTopicAnswer>().ToArrayAsync());
    }
}

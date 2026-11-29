using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class TopicFollowTests
{
    private static readonly IDataProtectionProvider Protection = new EphemeralDataProtectionProvider();
    private static EmailOptions Email() => new() { Enabled = true, Host = "smtp.example.test", Username = "test", Password = "not-real", FromAddress = "notify@example.test", PublicBaseUrl = "https://example.test" };
    private static TopicFollowService Service(ProblemDbContext db, int quota = 5, bool jobs = true, bool live = true) => new(db, new(db, new() { FreeSearchLimit = quota }),
        new() { Enabled = live, BrowserScript = typeof(TopicFollowTests).Assembly.Location }, new(), new(), Email(),
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Jobs:Enabled"] = jobs.ToString() }).Build());
    private static async Task<(ResearchTopic Topic, BusinessUser User)> Seed(ProblemDbContext db, int budget = 30, bool ai = false)
    {
        var user = new BusinessUser { Email = Guid.NewGuid() + "@example.test" };
        WorkspaceProvisioning.AddDefault(db,user);
        var topic = new ResearchTopic { Id = Guid.NewGuid(), UserId = user.Id, Name = "FPT Internet", Question = "Người dùng FPT gặp vấn đề gì?", Mode = "feedback", Focus = "FPT" };
        db.AddRange(user, topic); db.Add(new TopicWatchDraft { TopicId = topic.Id, TopicRevision = 1, PlanJson = JsonSerializer.Serialize(new TopicWatchPlan("FPT lỗi mạng", ["youtube"], 1, budget, IncludeAi: ai), Intelligence.Json) });
        await db.SaveChangesAsync(); return (topic, user);
    }
    [SqlFact] public async Task RetiredTopicCannotStartAndExistingFollowStopsWithoutNewQuota(){
        await using var f=await SqlTestDb.CreateAsync();var (topic,user)=await Seed(f.Db);var service=Service(f.Db);
        await service.Set(topic.Id,user.Id,Start(),default);
        await f.Db.Set<ResearchTopic>().Where(t=>t.Id==topic.Id).ExecuteUpdateAsync(p=>p.SetProperty(t=>t.Mode,"startup"));
        f.Db.ChangeTracker.Clear();
        Assert.Null(await service.Tick(topic.Id,default));
        var follow=await f.Db.Set<TopicFollow>().SingleAsync();
        Assert.False(follow.Enabled);Assert.Equal("ScopeChanged",follow.Status);
        Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync());Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>service.Set(topic.Id,user.Id,Start(follow.Revision),default))).Status);
    }
    private static TopicFollowInput Start(int revision = 0, bool email = false) => new(true, email, 1, 1, revision);
    private static async Task Due(ProblemDbContext db, Guid topic)
    {
        db.ChangeTracker.Clear(); await db.Set<TopicFollow>().Where(f => f.TopicId == topic).ExecuteUpdateAsync(p => p.SetProperty(f => f.NextRunUtc, DateTime.UtcNow.AddMinutes(-1)));
        await db.LiveResearchRuns.ExecuteUpdateAsync(p => p.SetProperty(r => r.CreatedUtc, DateTime.UtcNow.AddMinutes(-11)));
    }
    private static async Task Finish(ProblemDbContext db, Guid run, string[] posts, string state = "Complete")
    {
        db.ChangeTracker.Clear(); await db.LiveResearchRuns.Where(r => r.Id == run).ExecuteUpdateAsync(p => p.SetProperty(r => r.State, state).SetProperty(r => r.PostIdsJson, JsonSerializer.Serialize(posts, Intelligence.Json)));
    }

    [SqlFact] public async Task ActivationIsExplicitPrivateRevisionProtectedAndRequiresReadySources()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (t, u) = await Seed(f.Db); var s = Service(f.Db);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Set(t.Id, Guid.NewGuid(), Start(), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Read(t.Id, Guid.NewGuid(), default))).Status);
        Assert.Equal(503, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db, jobs: false).Set(t.Id, u.Id, Start(), default))).Status);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db, live: false).Set(t.Id, u.Id, Start(), default))).Status);
        Assert.Empty(await f.Db.Set<TopicFollow>().ToArrayAsync()); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
        await s.Set(t.Id, u.Id, Start(email: true), default);
        var active = await f.Db.Set<TopicFollow>().AsNoTracking().SingleAsync();
        Assert.True(active.Enabled);
        Assert.False(active.EmailEnabled);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync());
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => s.Set(t.Id, u.Id, Start(), default))).Status);
        f.Db.ChangeTracker.Clear(); await f.Db.Set<ResearchTopic>().Where(x => x.Id == t.Id).ExecuteUpdateAsync(p => p.SetProperty(x => x.Revision, 2));
        Assert.Null(await s.Tick(t.Id, default)); var follow = await f.Db.Set<TopicFollow>().AsNoTracking().SingleAsync(); Assert.False(follow.Enabled); Assert.Equal("ScopeChanged", follow.Status);
    }

    [SqlFact] public async Task ConcurrentTicksAtomicallyCreateOneCycleAndOneUsageAndPauseRefundsQueuedWork()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (t, u) = await Seed(f.Db); await Service(f.Db).Set(t.Id, u.Id, Start(), default);
        async Task<Guid?> Tick()
        { await using var db = new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options); return await Service(db).Tick(t.Id, default); }
        var ticks = await Task.WhenAll(Tick(), Tick()); var id = Assert.Single(ticks, i => i != null)!.Value;
        Assert.Single(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Single(await f.Db.Set<TopicFollowCycle>().ToArrayAsync());
        var run = await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync(); Assert.False(run.Admin); Assert.Equal(u.Id.ToString("N"), run.OwnerKey);
        var request = JsonSerializer.Deserialize<LiveResearchRequest>(run.RequestJson, Intelligence.Json)!; Assert.Equal("FPT lỗi mạng", request.SearchQuery); Assert.Equal(["youtube"], request.Platforms); Assert.False(request.Synthesize);
        f.Db.ChangeTracker.Clear(); await Service(f.Db).Set(t.Id, u.Id, new(false, false, 1, 1, 1), default); f.Db.ChangeTracker.Clear();
        Assert.Equal("Cancelled", (await f.Db.LiveResearchRuns.SingleAsync()).State); Assert.True((await f.Db.BusinessUsage.SingleAsync()).Refunded);
        await Service(f.Db).Settle(id, default); Assert.Equal("Cancelled", (await f.Db.Set<TopicFollowCycle>().SingleAsync()).State);
        Assert.Null(await Service(f.Db).Tick(t.Id, default)); Assert.Empty(await f.Db.Set<EmailNotification>().ToArrayAsync());
    }

    [SqlFact] public async Task RollingBudgetSurvivesPauseResumeAndAccountQuotaIsShared()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (t, u) = await Seed(f.Db, budget: 1); var s = Service(f.Db);
        await s.Set(t.Id, u.Id, Start(), default); var run = (await s.Tick(t.Id, default))!.Value;
        await Finish(f.Db, run, [], "NoResults"); await s.Settle(run, default);
        await s.Set(t.Id, u.Id, new(false, false, 1, 1, 1), default); await s.Set(t.Id, u.Id, Start(2), default); await Due(f.Db, t.Id);
        Assert.Null(await s.Tick(t.Id, default)); Assert.Equal("BudgetWaiting", (await f.Db.Set<TopicFollow>().AsNoTracking().SingleAsync()).Status);
        Assert.Single(await f.Db.Set<TopicFollowCycle>().ToArrayAsync());
        f.Db.ChangeTracker.Clear(); await f.Db.Set<TopicFollowCycle>().ExecuteUpdateAsync(p => p.SetProperty(c => c.CreatedUtc, DateTime.UtcNow.AddDays(-31)));
        await Due(f.Db, t.Id); Assert.Null(await Service(f.Db, quota: 1).Tick(t.Id, default)); Assert.Equal("QuotaWaiting", (await f.Db.Set<TopicFollow>().AsNoTracking().SingleAsync()).Status);
        await Due(f.Db, t.Id); Assert.NotNull(await s.Tick(t.Id, default)); Assert.Equal(2, await f.Db.BusinessUsage.CountAsync());
    }

    [SqlFact] public async Task ObservationsDetectNewCommentsAndReactionsButNeverRenotifyUnchangedData()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (t, u) = await Seed(f.Db); var s = Service(f.Db); await s.Set(t.Id, u.Id, Start(), default);
        var post = new Content { Id = "youtube:v_abcdefghijk", ExternalId = "v_abcdefghijk", Source = "youtube", Kind = "Post", Title = "FPT", Body = "Mạng chậm", RetrievedUtc = DateTime.UtcNow, ExpiresUtc = DateTime.UtcNow.AddYears(1), Score = 1 };
        f.Db.Add(post); await f.Db.SaveChangesAsync();
        var first = (await s.Tick(t.Id, default))!.Value; await Finish(f.Db, first, [post.Id]); await s.Settle(first, default); await s.Settle(first, default);
        Assert.Equal(1, (await f.Db.Set<TopicFollowCycle>().SingleAsync(c => c.RunId == first)).NewPosts);
        await Due(f.Db, t.Id); var same = (await s.Tick(t.Id, default))!.Value; await Finish(f.Db, same, [post.Id]);
        await f.Db.Contents.ExecuteUpdateAsync(p => p.SetProperty(c => c.RetrievedUtc, DateTime.UtcNow.AddMinutes(2))); await s.Settle(same, default);
        Assert.Equal(0, (await f.Db.Set<TopicFollowCycle>().SingleAsync(c => c.RunId == same)).ChangedPosts);
        await Due(f.Db, t.Id); var changed = (await s.Tick(t.Id, default))!.Value; await Finish(f.Db, changed, [post.Id]);
        f.Db.Add(new Content { Id = "youtube:c_one", ExternalId = "c_one", PostId = post.Id, Source = "youtube", Body = "Tôi cũng mất kết nối", ExpiresUtc = post.ExpiresUtc }); await f.Db.SaveChangesAsync(); await s.Settle(changed, default);
        Assert.Equal(1, (await f.Db.Set<TopicFollowCycle>().SingleAsync(c => c.RunId == changed)).ChangedPosts);
        await Due(f.Db, t.Id); var react = (await s.Tick(t.Id, default))!.Value; await Finish(f.Db, react, [post.Id]);
        await f.Db.Contents.Where(c => c.Id == post.Id).ExecuteUpdateAsync(p => p.SetProperty(c => c.Score, 5)); await s.Settle(react, default);
        Assert.Equal(1, (await f.Db.Set<TopicFollowCycle>().SingleAsync(c => c.RunId == react)).ChangedPosts);
        var data = JsonSerializer.SerializeToElement(await s.Read(t.Id, u.Id, default), Intelligence.Json); Assert.Equal(3, data.GetProperty("unread").GetInt32());
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.MarkRead(t.Id, first, Guid.NewGuid(), default))).Status);
        await s.MarkRead(t.Id, first, u.Id, default); Assert.Equal(2, JsonSerializer.SerializeToElement(await s.Read(t.Id, u.Id, default), Intelligence.Json).GetProperty("unread").GetInt32());
        await f.Db.Contents.Where(c => c.Id == post.Id).ExecuteUpdateAsync(p => p.SetProperty(c => c.Availability, "Removed").SetProperty(c => c.Body, (string?)null));
        var hidden = JsonSerializer.SerializeToElement(await s.Read(t.Id, u.Id, default), Intelligence.Json); Assert.All(hidden.GetProperty("cycles").EnumerateArray(), c => Assert.Empty(c.GetProperty("posts").EnumerateArray()));
    }

    [SqlFact] public async Task FollowDigestIsOptInDailyDeduplicatedAndCancelledAfterUnfollow()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (t, u) = await Seed(f.Db); var s = Service(f.Db);
        var today = DateTime.SpecifyKind(DateTime.UtcNow.AddHours(7).Date, DateTimeKind.Utc); var prior = today.AddHours(-7).AddHours(-2);
        f.Db.Add(new NotificationPreference { UserId = u.Id, Email = u.Email, VerifiedUtc = prior.AddDays(-1), Research = true, EnabledSinceUtc = prior.AddDays(-1) }); await f.Db.SaveChangesAsync();
        await s.Set(t.Id, u.Id, Start(email: true), default); var run = (await s.Tick(t.Id, default))!.Value;
        await Finish(f.Db, run, []); await s.Settle(run, default); f.Db.ChangeTracker.Clear();
        await f.Db.Set<TopicFollow>().ExecuteUpdateAsync(p => p.SetProperty(x => x.EmailEnabledUtc, prior.AddDays(-1)));
        await f.Db.Set<TopicFollowCycle>().ExecuteUpdateAsync(p => p.SetProperty(c => c.CompletedUtc, prior).SetProperty(c => c.NewPosts, 1));
        var notification = new NotificationService(f.Db, Email(), Protection); var business = new BusinessService(f.Db, new());
        var clock = new FixedClock(today.AddHours(0)); // 07:00 UTC+7
        await new NotificationPlanner(f.Db, notification, business, Email(), clock).ScanAsync(u.Id, default); Assert.Empty(await f.Db.Set<EmailNotification>().ToArrayAsync());
        clock = new FixedClock(today.AddHours(2)); // 09:00 UTC+7
        await new NotificationPlanner(f.Db, notification, business, Email(), clock).ScanAsync(u.Id, default);
        await new NotificationPlanner(f.Db, notification, business, Email(), clock).ScanAsync(u.Id, default);
        var mail = Assert.Single(await f.Db.Set<EmailNotification>().ToArrayAsync()); Assert.StartsWith("follow:", mail.EventKey);
        var payload = JsonSerializer.Deserialize<EmailPayload>(Protection.CreateProtector("ProblemRadar.EmailPayload.v1").Unprotect(mail.ProtectedPayload))!; Assert.Contains("FPT Internet", payload.Text); Assert.DoesNotContain("Mạng chậm", payload.Text);
        await s.Set(t.Id, u.Id, new(false, false, 1, 1, 1), default);
        var transport = new Transport(); Assert.False(await new EmailDispatcher(f.Db, notification, transport, Email()).DeliverAsync(mail.Id, default)); Assert.Equal(0, transport.Calls);
        Assert.Equal("Cancelled", (await f.Db.Set<EmailNotification>().AsNoTracking().SingleAsync()).State);
    }
    [SqlFact] public async Task ScheduledRequestUsesNativePipelineAndSurvivesMetadataExpiryUntilSettled()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (t, u) = await Seed(f.Db); var s = Service(f.Db);
        var draft = await f.Db.Set<TopicWatchDraft>().SingleAsync();
        var plan = JsonSerializer.Deserialize<TopicWatchPlan>(draft.PlanJson, Intelligence.Json)!;
        draft.PlanJson = JsonSerializer.Serialize(plan with { PublishedWindow = "last-7-days", NewestFirst = true }, Intelligence.Json);
        await f.Db.SaveChangesAsync();
        await s.Set(t.Id, u.Id, Start(), default);
        var id = (await s.Tick(t.Id, default))!.Value; f.Db.ChangeTracker.Clear();
        var request = JsonSerializer.Deserialize<LiveResearchRequest>((await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync()).RequestJson, Intelligence.Json)!;
        Assert.Equal("last-7-days", request.PublishedWindow);
        Assert.True(request.NewestFirst);
        var business = new BusinessService(f.Db, new()); var options = IntelligenceTests.Options(false);
        var answers = new ResearchAnswers(f.Db, new ResearchAnswerTests.FakeResearch(), new(f.Db, options, new TestIntelligenceModel()));
        const string url = "https://www.youtube.com/watch?v=abcdefghijk";
        var search = new LiveResearchTests.FakeSearch { Result = new([url], Hits: [new(url, 1, PublishedUtc: DateTime.UtcNow.AddHours(-1))]) };
        var logger = Microsoft.Extensions.Logging.Abstractions.NullLogger<SourceCollector>.Instance;
        var source = new SourceCollector(f.Db, new(f.Db, new ContentStorageOptions()), [new FollowSource()], logger);
        var reddit = new ThreadCollector(f.Db, new(f.Db), new PageClient(), Microsoft.Extensions.Logging.Abstractions.NullLogger<ThreadCollector>.Instance);
        var job = new LiveResearchJob(f.Db, search, source, reddit, new(), new(), new(f.Db, answers, business, options), business);
        await job.RunAsync(id, default); await job.RunAsync(id, default);
        Assert.Equal(1, search.Calls); Assert.Equal("FPT lỗi mạng", search.LastQuery); Assert.Equal("week", search.LastTimeRange);
        Assert.Single(await f.Db.CrawlRuns.ToArrayAsync());
        Assert.Single(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await f.Db.ResearchAnswerRuns.ToArrayAsync());
        f.Db.ChangeTracker.Clear(); await f.Db.LiveResearchRuns.Where(r => r.Id == id).ExecuteUpdateAsync(p => p.SetProperty(r => r.ExpiresUtc, DateTime.UtcNow.AddHours(-1)));
        var maintenance = new MaintenanceJob(f.Db, new(f.Db, new ContentStorageOptions()), new LiveResearchTests.FakeJobs(), new());
        await maintenance.RunAsync(default);
        Assert.NotEqual("[]", (await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync()).PostIdsJson);
        await s.Settle(id, default); Assert.Equal(1, (await f.Db.Set<TopicFollowCycle>().AsNoTracking().SingleAsync()).NewPosts);
        await maintenance.RunAsync(default); Assert.Equal("[]", (await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync()).PostIdsJson);
        Assert.NotEmpty((await s.Read(t.Id, u.Id, default)).ToString()!); Assert.Single(await f.Db.Contents.ToArrayAsync());
    }
    [SqlFact] public async Task AiOptInRequiresTwoAvailableCreditsAndKeepsItsCycleCapAcrossRetries()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (t, u) = await Seed(f.Db, budget: 2, ai: true);
        var s = Service(f.Db, quota: 1); await s.Set(t.Id, u.Id, Start(), default);
        Assert.Null(await s.Tick(t.Id, default)); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
        await Due(f.Db, t.Id); var id = (await Service(f.Db, quota: 2).Tick(t.Id, default))!.Value;
        var run = await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync(); Assert.True(JsonSerializer.Deserialize<LiveResearchRequest>(run.RequestJson, Intelligence.Json)!.Synthesize);
        Assert.Equal(2, (await f.Db.Set<TopicFollowCycle>().AsNoTracking().SingleAsync()).PlannedCredits);
        Assert.Single(await f.Db.BusinessUsage.ToArrayAsync()); // AI reserves its separate credit only when it actually runs.
        await Finish(f.Db, id, [], "NoResults"); await Service(f.Db).Settle(id, default); await Due(f.Db, t.Id);
        Assert.Null(await Service(f.Db).Tick(t.Id, default)); Assert.Single(await f.Db.Set<TopicFollowCycle>().ToArrayAsync());
    }
    private sealed class FollowSource : IConversationSource
    {
        public string Name => "youtube";
        public Task<SourcePage> FetchAsync(string id, string? cursor, RequestBudget budget, CancellationToken ct)
        {
            budget.Take(); var key = SourceIds.PostKey(Name, id);
            return Task.FromResult(new SourcePage([new() { Id = key, PostId = key, ExternalId = "v_" + id, Source = Name, Kind = "Post", Title = "FPT kết nối", Body = "Phản hồi", ExpiresUtc = DateTime.UtcNow.AddHours(1) }], null));
        }
    }
    private sealed class FixedClock(DateTime now) : TimeProvider { public override DateTimeOffset GetUtcNow() => new(now); }
    private sealed class Transport : IEmailTransport { public int Calls; public Task SendAsync(Guid id, string subject, EmailPayload payload, CancellationToken ct) { Calls++; return Task.CompletedTask; } }
}

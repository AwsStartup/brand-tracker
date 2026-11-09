using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class CrawlRecoverySqlTheoryAttribute : TheoryAttribute
{
    public CrawlRecoverySqlTheoryAttribute() { if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("TOPPROBLEM_TEST_SQL"))) Skip = "Set TOPPROBLEM_TEST_SQL to run SQL integration tests."; }
}

public sealed class CrawlRecoveryTests
{
    private static readonly string Root = SourceIds.PostKey("youtube", "abcdefghijk");
    private static DbContextOptions<ProblemDbContext> Options(ProblemDbContext db) => new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options;
    private static CrawlRun Run(string key = "recovery") => new() { Source = "youtube", PostExternalId = "abcdefghijk", IdempotencyKey = key, RequestHash = "test", MaxRequests = 3, MaxComments = 20 };
    private static Content Item(string id, string kind, string body) => new() { Source = "youtube", Id = id, ExternalId = id[8..], Kind = kind, PostId = Root,
        ParentId = kind == "Comment" ? Root : null, Title = kind == "Post" ? "Brand feedback" : null, Body = body, RetrievedUtc = DateTime.UtcNow, ExpiresUtc = DateTime.UtcNow.AddDays(1) };
    private static SourceCollector Collector(ProblemDbContext db, IConversationSource source) => new(db, new(db), [source], NullLogger<SourceCollector>.Instance);

    [SqlFact]
    public async Task DuplicateWorkerDoesNotFetchAndExpiredWorkerCannotOverwriteTheRecoveredPage()
    {
        await using var f = await SqlTestDb.CreateAsync(); var run = Run(); f.Db.Add(run); await f.Db.SaveChangesAsync(); var options = Options(f.Db);
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously); var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var old = new PageSource("old", async () => { started.TrySetResult(); await release.Task.WaitAsync(TimeSpan.FromSeconds(15)); });
        await using var first = new ProblemDbContext(options); var firstWork = Collector(first, old).CollectAsync(run.Id, default);
        await started.Task.WaitAsync(TimeSpan.FromSeconds(10));
        try
        {
            await using var duplicate = new ProblemDbContext(options); var skipped = new PageSource("duplicate");
            await Collector(duplicate, skipped).CollectAsync(run.Id, default); Assert.Equal(0, skipped.Calls);
            Assert.Equal(1, await f.Db.CrawlRuns.Where(x => x.Id == run.Id).Select(x => x.RequestCount).SingleAsync());
            await f.Db.CrawlRuns.Where(x => x.Id == run.Id).ExecuteUpdateAsync(p => p.SetProperty(x => x.ExecutionLeaseUntilUtc, DateTime.UtcNow.AddMinutes(-1)));
            await using var recovered = new ProblemDbContext(options); var current = new PageSource("new");
            await Collector(recovered, current).CollectAsync(run.Id, default); Assert.Equal(1, current.Calls);
        }
        finally { release.TrySetResult(); await firstWork; }
        var saved = await f.Db.CrawlRuns.AsNoTracking().SingleAsync();
        Assert.Equal("Complete", saved.State); Assert.Equal(2, saved.RequestCount); Assert.Equal(1, saved.RecoveryAttempts); Assert.Null(saved.ExecutionToken);
        Assert.Equal("new", (await f.Db.Contents.AsNoTracking().SingleAsync(x => x.Id == Root)).Body);
    }

    [SqlFact]
    public async Task DeferredRunSurvivesNewCollectorAndKeepsCommittedPageAndSpentBudget()
    {
        await using var f = await SqlTestDb.CreateAsync(); var run = Run(); run.InitialFetched = true; run.CursorJson = "saved-page"; run.RequestCount = 2;
        f.Db.AddRange(run, Item(Root, "Post", "old"), Item("youtube:c_old", "Comment", "old comment"));
        f.Db.Add(new SourceGateState { Source = "youtube", PauseReason = "RateLimited", PauseUntilUtc = DateTime.UtcNow.AddMinutes(3) }); await f.Db.SaveChangesAsync();
        var blocked = new PageSource("blocked", error: "SourceCoolingDown"); await Collector(f.Db, blocked).CollectAsync(run.Id, default);
        var saved = await f.Db.CrawlRuns.AsNoTracking().SingleAsync(); Assert.Equal("Queued", saved.State); Assert.NotNull(saved.NextAttemptUtc); Assert.Equal("saved-page", saved.CursorJson); Assert.Equal(2, saved.RequestCount);
        Assert.Equal("Deferred", JsonSerializer.SerializeToElement(CrawlRecovery.Status(saved), Intelligence.Json).GetProperty("state").GetString());
        await using var beforeDue = new ProblemDbContext(Options(f.Db)); var source = new PageSource("new");
        await Collector(beforeDue, source).CollectAsync(run.Id, default); Assert.Equal(0, source.Calls);
        await f.Db.CrawlRuns.ExecuteUpdateAsync(p => p.SetProperty(x => x.NextAttemptUtc, DateTime.UtcNow.AddMinutes(-1)));
        await using var afterDue = new ProblemDbContext(Options(f.Db)); await Collector(afterDue, source).CollectAsync(run.Id, default);
        saved = await f.Db.CrawlRuns.AsNoTracking().SingleAsync(); Assert.Equal("Complete", saved.State); Assert.Equal(3, saved.RequestCount); Assert.Equal(1, saved.RecoveryAttempts);
        Assert.Equal(3, await f.Db.Contents.CountAsync()); Assert.Equal(1, source.Calls); Assert.Equal("saved-page", source.Cursor);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [CrawlRecoverySqlTheory]
    [InlineData("AccessDenied")]
    [InlineData("Challenge")]
    [InlineData("LoginRequired")]
    [InlineData("SessionInvalid")]
    public async Task HumanActionRequiredSourcesNeverAutomaticallyResume(string reason)
    {
        await using var f = await SqlTestDb.CreateAsync(); var run = Run(); f.Db.Add(run);
        f.Db.Add(new SourceGateState { Source = "youtube", PauseReason = reason, PauseUntilUtc = DateTime.UtcNow.AddMinutes(30) }); await f.Db.SaveChangesAsync();
        await Collector(f.Db, new PageSource("none", error: "SourceCoolingDown")).CollectAsync(run.Id, default);
        var saved = await f.Db.CrawlRuns.AsNoTracking().SingleAsync(); Assert.Equal("Failed", saved.State); Assert.Null(saved.NextAttemptUtc); Assert.Equal(0, saved.RequestCount);
    }

    [CrawlRecoverySqlTheory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task RecoveryCountAndDeadlineStopWithoutSendingAnotherRequest(bool exhausted)
    {
        await using var f = await SqlTestDb.CreateAsync(); var run = Run(); run.NextAttemptUtc = DateTime.UtcNow.AddSeconds(-1);
        run.RecoveryAttempts = exhausted ? 3 : 0; run.RecoveryDeadlineUtc = DateTime.UtcNow.AddHours(exhausted ? 1 : -1); f.Db.Add(run); await f.Db.SaveChangesAsync();
        var source = new PageSource("never"); await Collector(f.Db, source).CollectAsync(run.Id, default);
        var saved = await f.Db.CrawlRuns.AsNoTracking().SingleAsync(); Assert.Equal("Failed", saved.State); Assert.Equal(exhausted ? "CrawlRecoveryLimit" : "CrawlRecoveryDeadline", saved.ErrorCode); Assert.Equal(0, source.Calls);
    }

    [CrawlRecoverySqlTheory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task RequestBoundaryRechecksMembershipAndCancellationBeforeOutbound(bool revoke)
    {
        await using var f = await SqlTestDb.CreateAsync();
        var user = await new AccountService(f.Db, new(f.Db, new())).Register(new(Guid.NewGuid()+"@example.test", "Owner", "recovery-owner-password-123"), default, "Admin");
        WorkspaceContentAccess.Bind(f.Db, await WorkspaceContentAccess.DefaultAsync(f.Db, user.Id, default), user.Id);
        var run = Run(); f.Db.Add(run); WorkspaceCrawlAccess.Pin(f.Db, run); await f.Db.SaveChangesAsync();
        var source = new PageSource("none", beforeRequest: async () => {
            if (revoke) await f.Db.WorkspaceMemberships.ExecuteUpdateAsync(p => p.SetProperty(x => x.Status, "Revoked"));
            else await f.Db.CrawlRuns.Where(x => x.Id == run.Id).ExecuteUpdateAsync(p => p.SetProperty(x => x.CancelRequested, true));
        });
        await Collector(f.Db, source).CollectAsync(run.Id, default);
        var saved = await f.Db.CrawlRuns.AsNoTracking().SingleAsync(); Assert.Equal("Cancelled", saved.State); Assert.Equal(0, saved.RequestCount); Assert.Equal(0, source.Calls);
        Assert.Empty(await f.Db.Contents.IgnoreQueryFilters().ToArrayAsync());
    }

    [SqlFact]
    public async Task CancelledLiveParentBlocksTheNextPhysicalRequestAndNeverDefers()
    {
        await using var f = await SqlTestDb.CreateAsync(); var parent = new LiveResearchRun { OwnerKey = "system", State = "Running", RequestKey = "live-test" }; f.Db.Add(parent);
        var run = Run("live:"+parent.Id+":youtube:abcdefghijk"); f.Db.Add(run); await f.Db.SaveChangesAsync();
        var source = new PageSource("none", beforeRequest: async () => await f.Db.LiveResearchRuns.ExecuteUpdateAsync(p => p.SetProperty(x => x.CancelRequested, true)));
        await Collector(f.Db, source).CollectAsync(run.Id, default);
        var saved = await f.Db.CrawlRuns.AsNoTracking().SingleAsync(); Assert.Equal("Cancelled", saved.State); Assert.Equal(0, source.Calls); Assert.Null(saved.NextAttemptUtc);
    }

    [SqlFact]
    public async Task MaintenanceFindsDueAndExpiredLeasesButDoesNotReplayLiveOrLegacyRunningWork()
    {
        await using var f = await SqlTestDb.CreateAsync(); var now = DateTime.UtcNow;
        var due = Run("due"); due.NextAttemptUtc = now.AddSeconds(-1);
        var future = Run("future"); future.NextAttemptUtc = now.AddMinutes(10);
        var expired = Run("expired"); expired.State = "Running"; expired.ExecutionToken = Guid.NewGuid(); expired.ExecutionLeaseUntilUtc = now.AddSeconds(-1);
        var active = Run("active"); active.State = "Running"; active.ExecutionToken = Guid.NewGuid(); active.ExecutionLeaseUntilUtc = now.AddMinutes(1);
        var legacy = Run("legacy"); legacy.State = "Running"; legacy.UpdatedUtc = now.AddMinutes(-15);
        var live = Run("live:"+Guid.NewGuid()+":youtube:id"); live.State = "Running"; live.ExecutionToken = Guid.NewGuid(); live.ExecutionLeaseUntilUtc = now.AddSeconds(-1);
        f.Db.AddRange(due, future, expired, active, legacy, live); await f.Db.SaveChangesAsync();
        var found = await CrawlRecovery.DueAsync(f.Db, default); Assert.Equal(new[]{due.Id, expired.Id}.Order(), found.Order());
        Assert.Equal("Failed", await f.Db.CrawlRuns.Where(x => x.Id == legacy.Id).Select(x => x.State).SingleAsync());
        Assert.Equal("Running", await f.Db.CrawlRuns.Where(x => x.Id == live.Id).Select(x => x.State).SingleAsync());
        var dto = JsonSerializer.SerializeToElement(CrawlRecovery.Status(expired), Intelligence.Json);
        Assert.False(dto.TryGetProperty("executionToken", out _)); Assert.False(dto.TryGetProperty("topic", out _));
    }

    private sealed class PageSource(string body, Func<Task>? duringRequest = null, string? error = null, Func<Task>? beforeRequest = null) : IConversationSource
    {
        public string Name => "youtube"; public int Calls; public string? Cursor;
        public async Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token)
        {
            Cursor = cursor;
            if (error != null) throw new SourceException(error) { RetryAfterUtc = DateTime.UtcNow.AddMinutes(3) };
            if (beforeRequest != null) await beforeRequest();
            await budget.TakeAsync(token); Calls++;
            if (duringRequest != null) await duringRequest();
            return new([Item(Root, "Post", body), Item("youtube:c_new", "Comment", body)], null);
        }
    }
}

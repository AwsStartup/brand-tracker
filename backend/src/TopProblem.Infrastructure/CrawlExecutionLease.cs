using System.Data;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Run ownership and source pacing are independent. Each run keeps its original budget/cursor.
public sealed class CrawlExecutionLease : IAsyncDisposable
{
    public const int MaxRecoveryAttempts = 3;
    private readonly DbContextOptions<ProblemDbContext> options;
    private readonly Guid runId, execution;
    private readonly CancellationTokenSource linked, monitorStop = new();
    private readonly Guid? liveActor, liveWorkspace, liveRunId;
    private readonly Task monitoring;
    private bool finished;
    private string? stopReason;
    public CancellationToken Token => linked.Token;
    public string? StopReason => Volatile.Read(ref stopReason);

    private CrawlExecutionLease(string connection, CrawlRun run, CancellationToken external, Guid? actor, Guid? workspace)
    {
        options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(connection).Options;
        runId = run.Id; execution = run.ExecutionToken!.Value; liveActor = actor; liveWorkspace = workspace;
        if (run.IdempotencyKey.StartsWith("live:", StringComparison.Ordinal) && Guid.TryParse(run.IdempotencyKey.Split(':').ElementAtOrDefault(1), out var parent)) liveRunId = parent;
        linked = CancellationTokenSource.CreateLinkedTokenSource(external);
        monitoring = MonitorAsync();
    }

    private static async Task<DateTime> NowAsync(ProblemDbContext db, CancellationToken ct) => DateTime.SpecifyKind(
        await db.Database.SqlQueryRaw<DateTime>("SELECT SYSUTCDATETIME() AS Value").SingleAsync(ct), DateTimeKind.Utc);

    private static Task LockAsync(ProblemDbContext db, Guid id, CancellationToken ct)
    {
        var resource = "crawl-execution:" + id.ToString("N");
        return db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51003,'Crawl execution busy',1;", ct);
    }

    public static async Task<CrawlExecutionLease?> AcquireAsync(ProblemDbContext db, Guid id, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await LockAsync(db, id, ct); var now = await NowAsync(db, ct);
        var run = await db.CrawlRuns.SingleAsync(x => x.Id == id, ct); await db.Entry(run).ReloadAsync(ct);
        if (run.State is not ("Queued" or "Running") || run.NextAttemptUtc > now || run.ExecutionLeaseUntilUtc > now)
        { await tx.CommitAsync(ct); return null; }
        Guid? actor = null, workspace = null;
        var live = run.IdempotencyKey.StartsWith("live:", StringComparison.Ordinal);
        if (live && Guid.TryParse(run.IdempotencyKey.Split(':').ElementAtOrDefault(1), out var liveId))
        {
            var parent = await db.LiveResearchRuns.AsNoTracking().SingleOrDefaultAsync(x => x.Id == liveId, ct);
            if (parent == null || parent.CancelRequested || parent.State != "Running") run.CancelRequested = true;
            actor = parent?.UserId;
            if (actor.HasValue) { workspace = await WorkspaceContentAccess.DefaultAsync(db, actor.Value, ct); if (!workspace.HasValue) run.CancelRequested = true; }
        }
        if (run.CancelRequested || !await WorkspaceCrawlAccess.CanCollectAsync(db, run, ct))
        {
            run.State = "Cancelled"; run.ErrorCode = run.CancelRequested ? "CrawlCancelled" : "WorkspaceUnavailable";
            run.NextAttemptUtc = null; run.ExecutionToken = null; run.ExecutionLeaseUntilUtc = null;
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); return null;
        }
        await CrawlRecoveryPolicies.PinAsync(db, run, now, ct);
        var recovering = run.NextAttemptUtc != null || run.ExecutionToken != null;
        if (run.RecoveryDeadlineUtc <= now || recovering && run.RecoveryAttempts >= run.RecoveryMaxAttempts)
        {
            run.State = run.InitialFetched ? "Partial" : "Failed";
            run.ErrorCode = run.RecoveryDeadlineUtc <= now ? "CrawlRecoveryDeadline" : "CrawlRecoveryLimit";
            run.NextAttemptUtc = null; run.ExecutionToken = null; run.ExecutionLeaseUntilUtc = null;
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); return null;
        }
        if (recovering) run.RecoveryAttempts++;
        run.ExecutionToken = Guid.NewGuid(); run.ExecutionLeaseUntilUtc = now.AddSeconds(90);
        run.NextAttemptUtc = null; run.State = "Running"; run.ErrorCode = null; run.UpdatedUtc = now;
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return new(db.Database.GetConnectionString()!, run, ct, actor, workspace);
    }

    private async Task CheckAsync(ProblemDbContext db, CrawlRun run, DateTime now, CancellationToken ct)
    {
        if (run.ExecutionToken != execution || run.ExecutionLeaseUntilUtc <= now || run.State != "Running") throw new SourceException("CrawlExecutionLost");
        if (run.CancelRequested) throw new SourceException("CrawlCancelled");
        if (liveRunId is {} parent && !await db.LiveResearchRuns.AnyAsync(x => x.Id == parent && x.State == "Running" && !x.CancelRequested, ct)) throw new SourceException("CrawlCancelled");
        if (!await WorkspaceCrawlAccess.CanCollectAsync(db, run, ct) || liveActor is {} actor && await WorkspaceContentAccess.DefaultAsync(db, actor, ct) != liveWorkspace)
            throw new SourceException("WorkspaceUnavailable");
        if (run.RecoveryDeadlineUtc <= now) throw new SourceException("CrawlRecoveryDeadline");
    }

    public async Task ReserveRequestAsync(CancellationToken ct)
    {
        await using var db = new ProblemDbContext(options); await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await LockAsync(db, runId, ct); var now = await NowAsync(db, ct);
        var run = await db.CrawlRuns.SingleAsync(x => x.Id == runId, ct); await CheckAsync(db, run, now, ct);
        if (run.RequestCount >= run.MaxRequests) throw new BudgetExceededException();
        run.RequestCount++; run.ExecutionLeaseUntilUtc = now.AddSeconds(90); run.UpdatedUtc = now;
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
    }

    public async Task ValidateRequestAsync(CancellationToken ct)
    {
        await using var db = new ProblemDbContext(options); var now = await NowAsync(db, ct);
        var run = await db.CrawlRuns.AsNoTracking().SingleAsync(x => x.Id == runId, ct);
        await CheckAsync(db, run, now, ct);
    }

    // Hold the execution lock until the existing page/content/admission transaction commits.
    public async Task<int> FencePageAsync(ProblemDbContext db, CancellationToken ct)
    {
        if (db.Database.CurrentTransaction == null) throw new InvalidOperationException("Crawl fencing requires the page transaction.");
        await LockAsync(db, runId, ct); var now = await NowAsync(db, ct);
        var current = await db.CrawlRuns.AsNoTracking().SingleAsync(x => x.Id == runId, ct);
        await CheckAsync(db, current, now, ct); return current.RequestCount;
    }

    public async Task<bool> DeferAsync(CrawlRun run, SourceException error)
    {
        if (run.IdempotencyKey.StartsWith("live:", StringComparison.Ordinal) || error.Code is not ("SourceBusy" or "SourceCoolingDown" or "SourceRateLimited" or
            "GatewayCircuitOpen" or "GatewayUnavailable" or "GatewayTransportFailure" or "GatewayTimeout")) return false;
        await using var db = new ProblemDbContext(options); var now = await NowAsync(db, default);
        var gate = await db.Set<SourceGateState>().AsNoTracking().SingleOrDefaultAsync(x => x.Source == run.Source);
        if (gate?.PauseUntilUtc > now && gate.PauseReason is "AccessDenied" or "Challenge" or "LoginRequired" or "SessionInvalid") return false;
        if (error.Code == "SourceCoolingDown" && gate == null) return false;
        run.RecoveryReason = error.Code;
        var spent = await db.CrawlRuns.Where(x => x.Id == runId).Select(x => x.RequestCount).SingleAsync();
        if (Math.Max(spent, run.RequestCount) >= run.MaxRequests) { run.ErrorCode = "RequestBudget"; return false; }
        if (run.RecoveryAttempts >= (run.RecoveryMaxAttempts ?? MaxRecoveryAttempts)) { run.ErrorCode = "CrawlRecoveryLimit"; return false; }
        var until = error.RetryAfterUtc ?? (gate?.PauseUntilUtc > now ? gate.PauseUntilUtc : null) ??
            now.AddSeconds(error.Code.StartsWith("Gateway", StringComparison.Ordinal)
                ? 60 * (1 << Math.Clamp(run.RecoveryAttempts, 0, 4)) + Random.Shared.Next(20) : 60);
        if (until < now.AddSeconds(10)) until = now.AddSeconds(10);
        if (until > run.RecoveryDeadlineUtc || run.RecoveryDeadlineUtc <= now) { run.ErrorCode = "CrawlRecoveryDeadline"; return false; }
        run.State = "Queued"; run.NextAttemptUtc = until; return true;
    }

    public async Task FinishAsync(CrawlRun observed, int requests)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15)); var ct = timeout.Token;
        await using var db = new ProblemDbContext(options); await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await LockAsync(db, runId, ct); var now = await NowAsync(db, ct);
        var run = await db.CrawlRuns.SingleAsync(x => x.Id == runId, ct);
        if (run.ExecutionToken != execution || run.ExecutionLeaseUntilUtc <= now) { await tx.CommitAsync(ct); finished = true; return; }
        if (run.State != "Cancelled")
        {
            run.State = observed.State; run.ErrorCode = observed.ErrorCode;
            run.NextAttemptUtc = observed.NextAttemptUtc; run.RecoveryReason = observed.RecoveryReason;
            if (run.State == "Queued" && run.NextAttemptUtc == null)
            { run.NextAttemptUtc = now.AddSeconds(30); run.ErrorCode = "CrawlInterrupted"; }
            if (run.State == "Queued" && (run.RecoveryAttempts >= (run.RecoveryMaxAttempts ?? MaxRecoveryAttempts)
                || run.RecoveryDeadlineUtc <= now || run.NextAttemptUtc > run.RecoveryDeadlineUtc))
            {
                run.State = run.InitialFetched || observed.InitialFetched ? "Partial" : "Failed";
                run.ErrorCode = run.RecoveryDeadlineUtc <= now || run.NextAttemptUtc > run.RecoveryDeadlineUtc ? "CrawlRecoveryDeadline" : "CrawlRecoveryLimit";
                run.NextAttemptUtc = null;
            }
        }
        if (run.CancelRequested) { run.State = "Cancelled"; run.ErrorCode = "CrawlCancelled"; run.NextAttemptUtc = null; }
        run.RequestCount = Math.Max(run.RequestCount, requests); observed.RequestCount = run.RequestCount;
        run.ExecutionToken = null; run.ExecutionLeaseUntilUtc = null; run.UpdatedUtc = now;
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); finished = true;
    }

    private async Task MonitorAsync()
    {
        try
        {
            while (true)
            {
                await Task.Delay(TimeSpan.FromSeconds(15), monitorStop.Token);
                await using var db = new ProblemDbContext(options); await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, monitorStop.Token);
                await LockAsync(db, runId, monitorStop.Token); var now = await NowAsync(db, monitorStop.Token);
                var run = await db.CrawlRuns.SingleAsync(x => x.Id == runId, monitorStop.Token);
                await CheckAsync(db, run, now, monitorStop.Token); run.ExecutionLeaseUntilUtc = now.AddSeconds(90);
                await db.SaveChangesAsync(monitorStop.Token); await tx.CommitAsync(monitorStop.Token);
            }
        }
        catch (OperationCanceledException) when (monitorStop.IsCancellationRequested) { }
        catch (Exception error) { stopReason = error is SourceException source ? source.Code : "CrawlExecutionLost"; linked.Cancel(); }
    }

    public async ValueTask DisposeAsync()
    {
        monitorStop.Cancel(); await monitoring;
        if (!finished) await FinishAsync(new CrawlRun { State = "Failed", ErrorCode = "CrawlInterrupted" }, 0);
        linked.Dispose(); monitorStop.Dispose();
    }
}

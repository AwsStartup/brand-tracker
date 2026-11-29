using Hangfire;
using Microsoft.EntityFrameworkCore;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class CrawlJob(ThreadCollector collector, SourceCollector sources, ProblemDbContext db)
{
    [AutomaticRetry(Attempts = 0)]
    [DisableConcurrentExecution(600)]
    public async Task RunAsync(Guid id, CancellationToken token)
    {
        var source = await db.CrawlRuns.Where(r => r.Id == id).Select(r => r.Source).SingleAsync(token);
        if (source == "reddit") await collector.CollectAsync(id, token);
        else await sources.CollectAsync(id, token);
    }
}
public sealed class MaintenanceJob(ProblemDbContext db, ContentStore store, IBackgroundJobClient jobs, RedditOptions options, IArtifactStore? artifactStore = null)
{
    [DisableConcurrentExecution(600)]
    public async Task RunAsync(CancellationToken token)
    {
        var now = DateTime.UtcNow;
        await db.BusinessOrders.Where(o=>o.State=="Pending"&&o.ExpiresUtc<now)
            .ExecuteUpdateAsync(p=>p.SetProperty(o=>o.State,"Expired"),token);
        await store.PurgeExpiredAsync(token, options.RetentionHours);
        if (artifactStore != null)
        {
            var expiredArtifacts = await db.StoredArtifacts.AsNoTracking()
                .Where(a => a.PurgedUtc == null && a.ExpiresUtc != null && a.ExpiresUtc < now)
                .OrderBy(a => a.ExpiresUtc)
                .Take(50)
                .Select(a => a.Id)
                .ToArrayAsync(token);
            foreach (var artifactId in expiredArtifacts)
                await artifactStore.DeleteAsync(artifactId, token);
        }
        var queued = await CrawlRecovery.DueAsync(db, token);
        foreach (var id in queued) jobs.Enqueue<CrawlJob>(j => j.RunAsync(id, CancellationToken.None));
        var liveQueued=await db.LiveResearchRuns.Where(r=>r.State=="Queued"&&r.CreatedUtc>now.AddMinutes(-10)&&r.CreatedUtc<now.AddMinutes(-1))
            .Select(r=>r.Id).Take(20).ToArrayAsync(token);
        foreach(var id in liveQueued)jobs.Enqueue<LiveResearchJob>(j=>j.RunAsync(id,CancellationToken.None));
        var staleLive=db.LiveResearchRuns.Where(r=>(r.State=="Queued"||r.State=="Running")&&r.UpdatedUtc<now.AddMinutes(-10));
        var staleUsage=staleLive.Select(r=>r.UsageId);
        await db.BusinessUsage.Where(u=>staleUsage.Contains(u.Id)).ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Refunded,true),token);
        await staleLive.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Failed").SetProperty(r=>r.ErrorCode,"LiveResearchInterrupted"),token);
        await db.LiveResearchRuns.Where(r=>r.ExpiresUtc<now&&r.State!="Running"&&r.State!="Queued"&&
                !db.Set<TopProblem.Core.TopicFollowCycle>().Any(c=>c.RunId==r.Id&&c.CompletedUtc==null))
            .ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Expired").SetProperty(r=>r.ProgressJson,"[]").SetProperty(r=>r.PostIdsJson,"[]"),token);
        var recoverAnalyses = await db.AnalysisRuns.Where(r => r.State == "Queued" || r.State == "Running" && r.LeaseUntilUtc < now)
            .OrderBy(r => r.CreatedUtc).Take(50).Select(r => r.Id).ToListAsync(token);
        foreach (var id in recoverAnalyses) jobs.Enqueue<AnalysisJob>(j => j.RunAsync(id, CancellationToken.None));
    }
}

public sealed class SessionVaultSyncJob(EncryptedSessionVault vault)
{
    [Queue("scheduler")]
    [AutomaticRetry(Attempts = 0)]
    [DisableConcurrentExecution(120)]
    public Task RunAsync(CancellationToken token) => vault.SyncAllToRuntimeAsync(token);
}
public sealed class AnalysisJob(ThreadIntelligence intelligence, ProblemDbContext db, BusinessOptions business)
{
    [AutomaticRetry(Attempts = 0)]
    [DisableConcurrentExecution(1200)]
    public async Task RunAsync(Guid id, CancellationToken token)
    {
        // Legacy jobs have no provable customer authority. Keep their stored results but stop new provider calls.
        if(business.Enabled && !await db.Set<TopProblem.Core.WorkspaceAnalysisScope>().AnyAsync(s=>s.AnalysisRunId==id,token))
        { await WorkspaceAnalysisAccess.CancelAsync(db,id,"AnalysisScopeMissing",token); return; }
        await intelligence.RunAsync(id, token);
    }
}

public sealed class ScheduledCollectionJob(ProblemDbContext db, IServiceScopeFactory scopes, IBackgroundJobClient jobs, ILogger<ScheduledCollectionJob> logger)
{
    [Queue("scheduler")]
    [AutomaticRetry(Attempts = 0)]
    [DisableConcurrentExecution(600)]
    public async Task RunAsync(CancellationToken token)
    {
        var now=DateTime.UtcNow;
        var due=await db.CollectionSchedules.AsNoTracking().Where(s=>s.Enabled && s.NextRunUtc<=now && (s.LeaseUntilUtc==null || s.LeaseUntilUtc<now))
            .OrderBy(s=>s.NextRunUtc).Take(3).Select(s=>s.Id).ToArrayAsync(token);
        foreach(var id in due)
        {
            token.ThrowIfCancellationRequested();
            try
            {
                // A failed schedule cannot poison the DbContext or prevent another schedule from running.
                await using var scope=scopes.CreateAsyncScope();
                var schedules=scope.ServiceProvider.GetRequiredService<CollectionSchedules>();
                foreach(var run in await schedules.CheckAsync(id,token)) jobs.Enqueue<CrawlJob>(j=>j.RunAsync(run,CancellationToken.None));
            }
            catch(OperationCanceledException) when(token.IsCancellationRequested){throw;}
            catch(Exception e){logger.LogWarning("Scheduled collection {ScheduleId} failed: {ErrorType}",id,e.GetType().Name);}
        }
    }
}

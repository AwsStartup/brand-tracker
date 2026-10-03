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
public sealed class MaintenanceJob(ProblemDbContext db, ContentStore store, IBackgroundJobClient jobs, RedditOptions options)
{
    [DisableConcurrentExecution(600)]
    public async Task RunAsync(CancellationToken token)
    {
        await store.PurgeExpiredAsync(token, options.RetentionHours);
        var queued = await db.CrawlRuns.Where(r => r.State == "Queued" && r.UpdatedUtc < DateTime.UtcNow.AddMinutes(-2))
            .Select(r => r.Id).ToListAsync(token);
        foreach (var id in queued) jobs.Enqueue<CrawlJob>(j => j.RunAsync(id, CancellationToken.None));
    }
}

using Hangfire;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class TopicFollowJob(IServiceScopeFactory scopes, IBackgroundJobClient jobs, ILogger<TopicFollowJob> logger)
{
    internal const string RecurringId = "topic-follow";

    [Queue("scheduler")]
    [AutomaticRetry(Attempts = 0)]
    [DisableConcurrentExecution(300)]
    public async Task RunAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope(); var db = scope.ServiceProvider.GetRequiredService<ProblemDbContext>();
        var pending = await db.Set<TopicFollowCycle>().Where(c => c.CompletedUtc == null).OrderBy(c => c.CreatedUtc).Take(20).Select(c => c.RunId).ToArrayAsync(ct);
        foreach (var id in pending)
        {
            try
            {
                await using var unit = scopes.CreateAsyncScope(); var context = unit.ServiceProvider.GetRequiredService<ProblemDbContext>();
                var run = await context.LiveResearchRuns.AsNoTracking().SingleAsync(r => r.Id == id, ct);
                if (run.State == "Queued") jobs.Enqueue<LiveResearchJob>(j => j.RunAsync(id, CancellationToken.None));
                else
                {
                    if (run.State == "Running" && run.UpdatedUtc < DateTime.UtcNow.AddMinutes(-10))
                        await unit.ServiceProvider.GetRequiredService<LiveResearchService>().Read(id, run.UserId, ct);
                    await unit.ServiceProvider.GetRequiredService<TopicFollowService>().Settle(id, ct);
                }
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception e) { logger.LogWarning("Topic follow reconciliation failed: {ErrorType}", e.GetType().Name); }
        }
        // Keep automated acquisition bounded while the single live worker drains its queue.
        if (await db.LiveResearchRuns.CountAsync(r => r.State == "Queued" || r.State == "Running", ct) >= 20) return;
        var due = await db.Set<TopicFollow>().Where(f => f.Enabled && f.NextRunUtc <= DateTime.UtcNow).OrderBy(f => f.NextRunUtc).Take(5).Select(f => f.TopicId).ToArrayAsync(ct);
        foreach (var id in due)
        {
            try
            {
                await using var unit = scopes.CreateAsyncScope();
                if (await unit.ServiceProvider.GetRequiredService<TopicFollowService>().Tick(id, ct) is {} run)
                    jobs.Enqueue<LiveResearchJob>(j => j.RunAsync(run, CancellationToken.None));
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception e) { logger.LogWarning("Topic follow scheduling failed: {ErrorType}", e.GetType().Name); }
        }
    }
}

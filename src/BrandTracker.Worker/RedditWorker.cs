using BrandTracker.Infrastructure.Jobs;
using BrandTracker.Infrastructure.Persistence;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace BrandTracker.Worker;

public sealed class RedditWorker(NpgsqlDataSource database, PostgresJobQueue queue, RedditJobProcessor processor,
    ILogger<RedditWorker> logger) : BackgroundService
{
    private static readonly TimeSpan LeaseDuration = TimeSpan.FromMinutes(1);
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                // Session lock serializes Reddit calls across all worker replicas in this database.
                // Hold it through a run, release before returning the pooled connection.
                await using var connection = await database.OpenConnectionAsync(stoppingToken);
                await using var enter = new NpgsqlCommand("SELECT pg_try_advisory_lock(164821, 1)", connection);
                if ((bool)(await enter.ExecuteScalarAsync(stoppingToken))!)
                {
                    try
                    {
                        var lease = await queue.ClaimAsync(LeaseDuration, stoppingToken, RedditCollectionStore.JobKind);
                        if (lease is not null) await ExecuteLeaseAsync(lease, stoppingToken);
                    }
                    finally
                    {
                        using var cleanup = new CancellationTokenSource(TimeSpan.FromSeconds(5));
                        await using var leave = new NpgsqlCommand("SELECT pg_advisory_unlock(164821, 1)", connection);
                        await leave.ExecuteScalarAsync(cleanup.Token);
                    }
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception error)
            {
                // No source body, URL, password or SQL parameters in logs.
                logger.LogError("Reddit worker iteration failed: {ErrorType}", error.GetType().Name);
            }
            try { await Task.Delay(TimeSpan.FromSeconds(2), stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }

    private async Task ExecuteLeaseAsync(JobLease lease, CancellationToken stoppingToken)
    {
        using var work = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
        using var heartbeatStop = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
        var heartbeat = HeartbeatAsync(lease, work, heartbeatStop.Token);
        try
        {
            logger.LogInformation("Processing Reddit job {JobId}, attempt {Attempt}", lease.Id, lease.Attempt);
            await processor.ProcessAsync(lease, work.Token);
        }
        catch (OperationCanceledException) when (work.IsCancellationRequested) { }
        catch (Exception error)
        {
            logger.LogError("Reddit job {JobId} failed: {ErrorType}", lease.Id, error.GetType().Name);
            if (!stoppingToken.IsCancellationRequested)
            {
                using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(10));
                await new RedditCollectionStore(database).StopAsync(lease, "ProcessingFailure", true, TimeSpan.FromSeconds(10), deadline.Token);
            }
        }
        finally
        {
            await heartbeatStop.CancelAsync();
            await heartbeat;
        }
    }

    private async Task HeartbeatAsync(JobLease lease, CancellationTokenSource work, CancellationToken stop)
    {
        try
        {
            while (true)
            {
                await Task.Delay(TimeSpan.FromSeconds(15), stop);
                if (!await queue.RenewAsync(lease, LeaseDuration, stop)) { await work.CancelAsync(); return; }
            }
        }
        catch (OperationCanceledException) when (stop.IsCancellationRequested) { }
        catch (Exception error)
        {
            logger.LogWarning("Lease renewal failed for {JobId}: {ErrorType}", lease.Id, error.GetType().Name);
            await work.CancelAsync();
        }
    }
}

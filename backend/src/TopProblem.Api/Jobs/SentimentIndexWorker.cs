using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class SentimentIndexWorker(IServiceScopeFactory scopes, LocalSentimentOptions options, ILogger<SentimentIndexWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        string? cursor = null;
        while (!stoppingToken.IsCancellationRequested)
        {
            var delay = TimeSpan.FromSeconds(25);
            if (options.Enabled && options.PersistentIndex)
            {
                try
                {
                    using var scope = scopes.CreateScope();
                    var batchSize = Math.Clamp(options.BatchSize, 1, 64);
                    var batch = await scope.ServiceProvider.GetRequiredService<CorpusSentimentIndex>().SyncBatchAsync(cursor, batchSize, stoppingToken);
                    cursor = batch.Cursor;
                    if (cursor != null) delay = TimeSpan.FromSeconds(1);
                    if (batch.Updated > 0)
                        logger.LogInformation("Sentiment index: {Scanned} inspected, {Updated} classified", batch.Scanned, batch.Updated);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
                catch (Exception ex) { logger.LogWarning("Sentiment index deferred: {ErrorType}", ex.GetType().Name); }
            }
            try { await Task.Delay(delay, stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
        }
    }
}

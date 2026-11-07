using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class CorpusIndexWorker(IServiceScopeFactory scopes, LocalSemanticOptions options, ILogger<CorpusIndexWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        string? cursor = null;
        while (!stoppingToken.IsCancellationRequested)
        {
            var delay = TimeSpan.FromSeconds(30);
            if (options.Enabled && options.PersistentIndex)
            {
                try
                {
                    using var scope = scopes.CreateScope();
                    var batch = await scope.ServiceProvider.GetRequiredService<CorpusSemanticIndex>().SyncBatchAsync(cursor, 32, stoppingToken);
                    cursor = batch.Cursor;
                    if (cursor != null) delay = TimeSpan.FromSeconds(1);
                    if (batch.Updated > 0) logger.LogInformation("Corpus index: {Scanned} inspected, {Updated} updated", batch.Scanned, batch.Updated);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
                // Do not log exception bodies: upstream responses may contain source material.
                catch (Exception ex) { logger.LogWarning("Corpus index deferred: {ErrorType}", ex.GetType().Name); }
            }
            try { await Task.Delay(delay, stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
        }
    }
}

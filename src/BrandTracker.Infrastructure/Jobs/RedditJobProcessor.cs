using BrandTracker.Application;
using BrandTracker.Infrastructure.Persistence;

namespace BrandTracker.Infrastructure.Jobs;

public sealed class RedditJobProcessor(RedditCollectionStore store, IRedditThreadSource source)
{
    public async Task ProcessAsync(JobLease lease, CancellationToken cancellationToken)
    {
        if (lease.Kind != RedditCollectionStore.JobKind) throw new ArgumentException("Unsupported job kind.");
        var run = await store.LoadAsync(lease, cancellationToken) ?? throw new InvalidOperationException("Run missing.");
        var checkpoint = RedditCollectionStore.Parse<ThreadCheckpoint>(run.Checkpoint);
        var limits = RedditCollectionStore.Parse<ThreadLimits>(run.Limits);
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(TimeSpan.FromMinutes(3));
        try
        {
            while (true)
            {
                deadline.Token.ThrowIfCancellationRequested();
                var batch = await source.ReadAsync(run.PostId, limits, checkpoint, deadline.Token);
                if (!await store.SaveAsync(lease, batch, deadline.Token)) return;
                checkpoint = batch.Checkpoint;
                if (batch.Finished) return;
                await Task.Delay(TimeSpan.FromSeconds(1), deadline.Token);
            }
        }
        catch (SourceException error)
        {
            var retry = error.Code is "RateLimited" or "SourceTimeout" or "SourceUnavailable";
            await store.StopAsync(lease, error.Code, retry, error.RetryAfter ?? TimeSpan.FromSeconds(5 * lease.Attempt), cancellationToken);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            await store.StopAsync(lease, "RuntimeLimit", false, TimeSpan.Zero, cancellationToken);
        }
        // Host cancellation deliberately leaves the last checkpoint; lease expiry allows a new owner to resume.
    }
}

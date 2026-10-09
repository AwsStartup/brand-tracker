using BrandTracker.Domain;

namespace BrandTracker.Application;

public sealed record CollectionLimits(int MaxPosts = 5, int MaxPages = 2, int CommentsPerPost = 50, int MaxDepth = 3);

public sealed class CollectionService
{
    public async Task<IngestionEnvelope> CollectAsync(ISocialConnector connector, TargetDefinition target,
        QueryWindow window, CollectionLimits limits, CancellationToken cancellationToken)
    {
        IngestionContract.ValidateWindow(window);
        if (limits.MaxPosts is < 1 or > 20 || limits.MaxPages is < 1 or > 5 || limits.CommentsPerPost is < 1 or > 100
            || limits.MaxDepth is < 0 or > 10 || limits.MaxPosts * (limits.CommentsPerPost + 1) > IngestionContract.MaxDocuments)
            throw new ArgumentException("Collection budget is out of range.");
        var documents = new Dictionary<string, SourceDocument>();
        var posts = new HashSet<string>();
        var cursors = new HashSet<string>();
        var warnings = new List<string>();
        var reason = StopReason.Exhausted;
        string? cursor = null;
        for (var pageNumber = 0; pageNumber < limits.MaxPages; pageNumber++)
        {
            ConnectorPage page;
            try { page = await connector.SearchAsync(new(window, Math.Min(100, limits.MaxPosts), cursor), cancellationToken); }
            catch (SourceException error) when (documents.Count > 0)
            {
                warnings.Add(error.Code);
                reason = StopReason.SourceFailure;
                break;
            }
            warnings.AddRange(page.Coverage.Warnings);
            foreach (var post in page.Documents.Where(d => d.Kind == DocumentKind.Post))
            {
                if (!posts.Add(post.ExternalId)) continue;
                documents[post.ExternalId] = post;
                try
                {
                    await Task.Delay(TimeSpan.FromSeconds(1), cancellationToken);
                    var thread = await connector.GetThreadAsync(new(post.ExternalId, limits.CommentsPerPost, limits.MaxDepth), cancellationToken);
                    foreach (var document in thread.Documents) documents[document.ExternalId] = document;
                    warnings.AddRange(thread.Coverage.Warnings);
                    if (!thread.Coverage.PaginationComplete && reason != StopReason.SourceFailure) reason = thread.Coverage.StopReason;
                }
                catch (SourceException error)
                {
                    reason = StopReason.SourceFailure;
                    warnings.Add($"{post.ExternalId}:{error.Code}");
                    // Stop on access/rate restrictions; do not keep hitting the source for other posts.
                    if (error.Code is "AccessDenied" or "RateLimited" or "RedirectBlocked") goto Finished;
                }
                if (posts.Count >= limits.MaxPosts)
                {
                    if ((page.NextCursor is not null || !page.Coverage.PaginationComplete) && reason != StopReason.SourceFailure) reason = StopReason.PageLimit;
                    goto Finished;
                }
                await Task.Delay(TimeSpan.FromSeconds(1), cancellationToken);
            }
            if (page.NextCursor is null)
            {
                if (!page.Coverage.PaginationComplete && reason != StopReason.SourceFailure) reason = page.Coverage.StopReason;
                break;
            }
            if (!cursors.Add(page.NextCursor))
            {
                warnings.Add("Repeated cursor stopped; resume requires investigation.");
                reason = StopReason.SourceFailure;
                break;
            }
            cursor = page.NextCursor;
            if (pageNumber == limits.MaxPages - 1 && reason != StopReason.SourceFailure) reason = StopReason.PageLimit;
            await Task.Delay(TimeSpan.FromSeconds(1), cancellationToken);
        }
        Finished:
        var ids = documents.Keys.ToHashSet();
        var resolved = documents.Values.Select(d => d with { ContextMissing = d.ParentExternalId is { } parent && !ids.Contains(parent) }).ToArray();
        var envelope = new IngestionEnvelope("1.0", target, window, resolved,
            new(reason == StopReason.Exhausted, reason, warnings.Distinct().ToArray()));
        IngestionContract.Validate(envelope);
        return envelope;
    }
}

using System.Text.Json;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Live Reddit has a MoreComments frontier, distinct from IConversationSource cursors.
public sealed class GatewayRedditClient(IRedditClient native, CrawlGatewayRouter router, RedditOptions options) : IRedditClient
{
    public const string PendingKind = "gateway-page";
    private sealed record Cursor(string Provider, string Post, string? Value);

    public async Task<RedditPage> FetchThreadAsync(string postId, RequestBudget budget, CancellationToken ct)
    {
        RequireAccess();
        SourceException? last = null;
        try { return await native.FetchThreadAsync(postId, budget, ct); }
        catch (SourceException e) when (CrawlGatewayErrors.CanFallback(e.Code) && !(e.RetryAfterUtc > DateTime.UtcNow)) { last = e; }
        catch (HttpRequestException) { last = new("SourceTransportFailure"); }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested) { last = new("SourceTransportFailure"); }
        foreach (var provider in router.Providers("reddit", "fetch"))
        {
            try { return await FetchAsync(provider, postId, null, budget, ct); }
            catch (SourceException e) when (CrawlGatewayErrors.CanFallback(e.Code) && !(e.RetryAfterUtc > DateTime.UtcNow)) { last = e; }
        }
        throw last ?? new SourceException("SourceUnavailable");
    }

    public async Task<RedditPage> FetchMoreAsync(string postId, IReadOnlyList<PendingItem> items, RequestBudget budget, CancellationToken ct)
    {
        RequireAccess();
        if (!items.Any(i => i.Kind == PendingKind)) return await native.FetchMoreAsync(postId, items, budget, ct);
        if (items.Count != 1 || items[0].Kind != PendingKind || items[0].Id.Length > 120000) throw new SourceException("InvalidSourceCursor");
        Cursor? cursor;
        try { cursor = JsonSerializer.Deserialize<Cursor>(items[0].Id); }
        catch (JsonException) { throw new SourceException("InvalidSourceCursor"); }
        if (cursor == null || cursor.Post != postId || cursor.Value == "") throw new SourceException("InvalidSourceCursor");
        var provider = router.Providers("reddit", "fetch").SingleOrDefault(p => p.Id == cursor.Provider) ?? throw new SourceException("GatewayUnavailable");
        return await FetchAsync(provider, postId, cursor.Value, budget, ct);
    }

    private void RequireAccess()
    {
        // An alternative implementation does not grant access to Reddit.
        if (!options.IsConfigured) throw new SourceException("RedditAccessNotConfigured");
    }

    private async Task<RedditPage> FetchAsync(CrawlGatewayDefinition provider, string postId, string? value, RequestBudget budget, CancellationToken ct)
    {
        var result = await router.CallAsync(provider, new("fetch", "reddit", postId, value), budget, ct);
        var page = result.Page!;
        var replay = new PendingItem(JsonSerializer.Serialize(new Cursor(provider.Id, postId, value)), PendingKind);
        List<PendingItem> pending = page.NextCursor == null ? [] : [new(JsonSerializer.Serialize(new Cursor(provider.Id, postId, page.NextCursor)), PendingKind)];
        // An unverified/partial final page remains resumable and must not become Complete.
        if (page.Warning != null && pending.Count == 0) pending.Add(replay);
        return new(page.Contents, pending) { Replay = replay, Warning = page.Warning };
    }
}

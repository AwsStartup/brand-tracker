using System.Text.Json;
using BrandTracker.Application;
using BrandTracker.Domain;

namespace BrandTracker.Infrastructure.Connectors;

public sealed class ArcticShiftConnector(SourceHttp http) : ISocialConnector
{
    public ConnectorCapabilities Capabilities { get; } = new("reddit-arctic-shift", DataOrigin.Archive, true, true, true,
        false, true, "Archive search restricted to a subreddit; one bounded page; not real-time Reddit", "ImplementedNotLiveVerified");

    public async Task<ConnectorPage> SearchAsync(SearchRequest request, CancellationToken cancellationToken)
    {
        IngestionContract.ValidateWindow(request.Query);
        RedditJsonParser.ValidateSubreddit(request.Query.Subreddit);
        if (request.Query.Subreddit is null || request.Cursor is not null || request.Limit is < 1 or > 100)
            throw new ArgumentException("Archive keyword search requires a subreddit, limit 1..100 and no cursor. Split the window for more results.");
        var query = request.Query;
        var uri = new Uri($"https://arctic-shift.photon-reddit.com/api/posts/search?subreddit={query.Subreddit}&query={Uri.EscapeDataString(query.Text)}&after={query.FromUtc.ToUnixTimeSeconds()}&before={query.ToUtc.ToUnixTimeSeconds()}&sort=desc&limit={request.Limit}");
        var page = await ReadAsync(uri, "t3", request.Limit, cancellationToken);
        return page with { Documents = page.Documents.Where(d => d.PublishedAtUtc >= query.FromUtc && d.PublishedAtUtc < query.ToUtc).ToArray() };
    }

    public Task<ConnectorPage> GetThreadAsync(ThreadRequest request, CancellationToken cancellationToken)
    {
        var id = RedditJsonParser.BareId(request.PostId, "t3_");
        if (request.MaxDocuments is < 1 or > 100) throw new ArgumentOutOfRangeException(nameof(request), "Archive comment page supports 1..100 documents.");
        // Flat comments include replies; no parent is fabricated and missing context is retained.
        return ReadAsync(new Uri($"https://arctic-shift.photon-reddit.com/api/comments/search?link_id={id}&sort=asc&limit={request.MaxDocuments}"),
            "t1", request.MaxDocuments, cancellationToken);
    }

    private async Task<ConnectorPage> ReadAsync(Uri uri, string kind, int limit, CancellationToken cancellationToken)
    {
        using var json = await http.GetAsync(uri, cancellationToken);
        if (!json.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Array) throw new SourceException("ParserChanged");
        var observed = DateTimeOffset.UtcNow;
        var docs = data.EnumerateArray().Take(limit).Select(item => RedditJsonParser.Document(item, kind, Capabilities.Id, DataOrigin.Archive, observed)).ToArray();
        var full = data.GetArrayLength() >= limit;
        return new(RedditJsonParser.ResolveContext(docs), null, new(!full, full ? StopReason.PageLimit : StopReason.Exhausted,
            ["Archive coverage and retrieval lag differ from live Reddit; scores may be stale/initial values.",
             "No timestamp-only continuation: it can skip documents sharing a timestamp. Narrow the query/window when capped."]));
    }
}

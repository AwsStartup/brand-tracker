using System.Text.Json;
using BrandTracker.Application;
using BrandTracker.Domain;

namespace BrandTracker.Infrastructure.Connectors;

public sealed class RedditPublicConnector(SourceHttp http) : ISocialConnector
{
    public ConnectorCapabilities Capabilities { get; } = new("reddit-public-json", DataOrigin.Live, true, true, true,
        false, false, "Reddit public post search; time window filtered locally; returned comment tree only", "ImplementedNotLiveVerified");

    public async Task<ConnectorPage> SearchAsync(SearchRequest request, CancellationToken cancellationToken)
    {
        IngestionContract.ValidateWindow(request.Query);
        RedditJsonParser.ValidateSubreddit(request.Query.Subreddit);
        if (request.Limit is < 1 or > 100) throw new ArgumentOutOfRangeException(nameof(request));
        if (request.Cursor is { } cursor) RedditJsonParser.BareId(cursor, "t3_");
        var path = request.Query.Subreddit is { } subreddit ? $"r/{subreddit}/search.json?restrict_sr=on&" : "search.json?";
        var uri = new Uri($"https://www.reddit.com/{path}q={Uri.EscapeDataString(request.Query.Text)}&type=link&sort=new&raw_json=1&limit={request.Limit}&after={Uri.EscapeDataString(request.Cursor ?? "")}");
        using var json = await http.GetAsync(uri, cancellationToken);
        var children = RedditJsonParser.Children(json.RootElement);
        var observed = DateTimeOffset.UtcNow;
        var documents = new List<SourceDocument>();
        foreach (var child in children.EnumerateArray())
        {
            if (RedditJsonParser.Text(child, "kind") != "t3" || !child.TryGetProperty("data", out var data)) throw new SourceException("ParserChanged");
            var document = RedditJsonParser.Document(data, "t3", Capabilities.Id, DataOrigin.Live, observed);
            if (document.PublishedAtUtc >= request.Query.FromUtc && document.PublishedAtUtc < request.Query.ToUtc) documents.Add(document);
        }
        var next = RedditJsonParser.Text(json.RootElement.GetProperty("data"), "after");
        if (next is not null) RedditJsonParser.BareId(next, "t3_");
        return new(RedditJsonParser.ResolveContext(documents), next,
            new(next is null, next is null ? StopReason.Exhausted : StopReason.PageLimit, ["Search results are a sample; the UTC window is enforced locally."]));
    }

    public async Task<ConnectorPage> GetThreadAsync(ThreadRequest request, CancellationToken cancellationToken)
    {
        var id = RedditJsonParser.BareId(request.PostId, "t3_");
        if (request.MaxDocuments is < 1 or > 1000 || request.MaxDepth is < 0 or > 10) throw new ArgumentOutOfRangeException(nameof(request));
        using var json = await http.GetAsync(new Uri($"https://www.reddit.com/comments/{id}.json?raw_json=1&sort=new&limit={Math.Min(request.MaxDocuments, 100)}&depth={request.MaxDepth}"), cancellationToken);
        if (json.RootElement.ValueKind != JsonValueKind.Array || json.RootElement.GetArrayLength() != 2) throw new SourceException("ParserChanged");
        var documents = new List<SourceDocument>();
        var reason = StopReason.Exhausted;
        var observed = DateTimeOffset.UtcNow;
        void ReadListing(JsonElement listing, int depth)
        {
            foreach (var child in RedditJsonParser.Children(listing).EnumerateArray())
            {
                var kind = RedditJsonParser.Text(child, "kind");
                if (kind == "more") { reason = StopReason.MoreChildren; continue; }
                if (kind is not ("t1" or "t3") || !child.TryGetProperty("data", out var data)) throw new SourceException("ParserChanged");
                if (documents.Count >= request.MaxDocuments) { reason = StopReason.PageLimit; continue; }
                var document = RedditJsonParser.Document(data, kind, Capabilities.Id, DataOrigin.Live, observed);
                if (document.RootPostId != "t3_" + id) throw new SourceException("ParserChanged");
                documents.Add(document);
                if (data.TryGetProperty("replies", out var replies) && replies.ValueKind == JsonValueKind.Object)
                {
                    if (depth >= request.MaxDepth) reason = StopReason.DepthLimit;
                    else ReadListing(replies, depth + 1);
                }
            }
        }
        ReadListing(json.RootElement[0], 0);
        ReadListing(json.RootElement[1], 0);
        var resolved = RedditJsonParser.ResolveContext(documents);
        var reported = resolved.FirstOrDefault(d => d.Kind == DocumentKind.Post)?.CommentsReported;
        if (reported > resolved.Count(d => d.Kind != DocumentKind.Post) && reason == StopReason.Exhausted) reason = StopReason.MoreChildren;
        return new(resolved, null, new(reason == StopReason.Exhausted, reason,
            reason == StopReason.Exhausted ? [] : ["Returned comment tree is incomplete; morechildren expansion is not implemented."]));
    }
}

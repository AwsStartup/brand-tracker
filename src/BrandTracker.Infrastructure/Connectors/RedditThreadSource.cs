using System.Text.Json;
using BrandTracker.Application;
using BrandTracker.Domain;

namespace BrandTracker.Infrastructure.Connectors;

public sealed class RedditThreadSource(SourceHttp http) : IRedditThreadSource
{
    public async Task<ThreadBatch> ReadAsync(string postId, ThreadLimits limits, ThreadCheckpoint checkpoint, CancellationToken cancellationToken)
    {
        RedditJsonParser.BareId(postId, "t3_");
        limits.Validate();
        if (checkpoint.Version != 1) throw new SourceException("CheckpointVersionMismatch");
        var pending = checkpoint.Pending.ToList();
        var expanded = checkpoint.Expanded.ToHashSet();
        var depths = new Dictionary<string, int>(checkpoint.Depths);
        var excluded = new HashSet<string>();
        if (checkpoint.Requests >= limits.MaxRequests) return new([], checkpoint, true, "RequestLimit");
        if (depths.Count >= limits.MaxDocuments) return new([], checkpoint, true, "DocumentLimit");
        var requested = checkpoint.Initialized ? pending.Take(100).ToArray() : [];
        if (checkpoint.Initialized && requested.Length == 0)
            return new([], checkpoint, true, checkpoint.IncompleteReason ?? "Exhausted");
        foreach (var child in requested) RedditJsonParser.BareId(child, "t1_");
        var path = checkpoint.Initialized
            ? $"api/morechildren.json?api_type=json&raw_json=1&link_id=t3_{postId}&children={string.Join(',', requested)}&sort=new&limit_children=false&depth={limits.MaxDepth}"
            : $"comments/{postId}.json?raw_json=1&sort=new&limit=100&depth={limits.MaxDepth}";
        using var json = await http.GetAsync(new Uri("https://www.reddit.com/" + path), cancellationToken);
        var documents = new List<SourceDocument>();
        var candidates = new List<SourceDocument>();
        var incomplete = checkpoint.IncompleteReason;
        var reported = checkpoint.ReportedComments;
        var observed = DateTimeOffset.UtcNow;
        foreach (var child in requested) { pending.Remove(child); expanded.Add(child); }
        void ReadThings(JsonElement children)
        {
            if (children.ValueKind != JsonValueKind.Array) throw new SourceException("ParserChanged");
            foreach (var thing in children.EnumerateArray())
            {
                var kind = RedditJsonParser.Text(thing, "kind");
                if (!thing.TryGetProperty("data", out var data)) throw new SourceException("ParserChanged");
                if (kind == "more")
                {
                    if (!data.TryGetProperty("children", out var ids) || ids.ValueKind != JsonValueKind.Array || ids.GetArrayLength() == 0)
                    { incomplete ??= "UnresolvedMore"; continue; }
                    foreach (var element in ids.EnumerateArray())
                    {
                        var child = RedditJsonParser.BareId(element.GetString() ?? "", "t1_");
                        if (depths.ContainsKey("t1_" + child)) continue;
                        if (expanded.Contains(child)) { incomplete ??= "RepeatedCursor"; continue; }
                        if (pending.Count >= 10000) { incomplete ??= "PendingLimit"; break; }
                        if (!pending.Contains(child)) pending.Add(child);
                    }
                    continue;
                }
                if (kind is not ("t1" or "t3")) throw new SourceException("ParserChanged");
                var document = RedditJsonParser.Document(data, kind, "reddit-public-thread-v1", DataOrigin.Live, observed);
                if (document.RootPostId != "t3_" + postId) throw new SourceException("WrongThread");
                candidates.Add(document);
                if (data.TryGetProperty("replies", out var replies) && replies.ValueKind == JsonValueKind.Object)
                    ReadThings(RedditJsonParser.Children(replies));
            }
        }
        try
        {
            if (!checkpoint.Initialized)
            {
                if (json.RootElement.ValueKind != JsonValueKind.Array || json.RootElement.GetArrayLength() != 2) throw new SourceException("ParserChanged");
                ReadThings(RedditJsonParser.Children(json.RootElement[0]));
                ReadThings(RedditJsonParser.Children(json.RootElement[1]));
                if (candidates.Count(d => d.Kind == DocumentKind.Post) != 1) throw new SourceException("MissingPost");
                reported = candidates.Single(d => d.Kind == DocumentKind.Post).CommentsReported;
            }
            else
            {
                var response = json.RootElement.GetProperty("json");
                if (response.GetProperty("errors").GetArrayLength() != 0) throw new SourceException("SourceRejectedRequest");
                ReadThings(response.GetProperty("data").GetProperty("things"));
            }
            var remaining = candidates.DistinctBy(d => d.ExternalId).Where(d => !depths.ContainsKey(d.ExternalId)).ToList();
            // morechildren can return children before parents; resolve iteratively, never infer parent sentiment.
            while (remaining.Count > 0)
            {
                var progress = false;
                foreach (var document in remaining.ToArray())
                {
                    if (document.ParentExternalId is { } excludedParent && excluded.Contains(excludedParent))
                    {
                        remaining.Remove(document); excluded.Add(document.ExternalId); progress = true; continue;
                    }
                    var depth = document.Kind == DocumentKind.Post ? 0
                        : document.ParentExternalId is { } parent && depths.TryGetValue(parent, out var parentDepth) ? parentDepth + 1 : -1;
                    if (depth < 0) continue;
                    remaining.Remove(document); progress = true;
                    if (depth > limits.MaxDepth) { incomplete = "DepthLimit"; excluded.Add(document.ExternalId); continue; }
                    if (depths.Count >= limits.MaxDocuments) { incomplete = "DocumentLimit"; continue; }
                    depths[document.ExternalId] = depth;
                    documents.Add(document with { ContextMissing = false });
                }
                if (!progress)
                {
                    // Preserve available orphan evidence, but retain unknown depth/context and incomplete coverage.
                    foreach (var document in remaining.Take(limits.MaxDocuments - depths.Count))
                    {
                        documents.Add(document with { ContextMissing = true });
                        depths[document.ExternalId] = limits.MaxDepth;
                    }
                    incomplete ??= "MissingContext";
                    break;
                }
            }
        }
        catch (Exception error) when (error is InvalidOperationException or KeyNotFoundException or ArgumentException)
        { throw new SourceException("ParserChanged"); }
        if (requested.Any(id => !depths.ContainsKey("t1_" + id))) incomplete ??= "MissingRequestedComment";
        pending.RemoveAll(id => depths.ContainsKey("t1_" + id));
        var next = new ThreadCheckpoint(1, true, pending.ToArray(), expanded.ToArray(), depths,
            checkpoint.Requests + 1, reported, incomplete);
        var limit = depths.Count >= limits.MaxDocuments ? "DocumentLimit" : next.Requests >= limits.MaxRequests ? "RequestLimit" : null;
        var finished = pending.Count == 0 || limit is not null;
        var reason = finished ? limit ?? incomplete ?? (reported > depths.Count - 1 ? "ReportedCountMismatch" : "Exhausted") : null;
        return new(documents.ToArray(), next, finished, reason);
    }
}

using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record ArchiveCursor(string Stage, string[]? Ids = null);
public sealed record ArchiveDiscoveryRequest(string Subreddit, string? Query = null, string? Before = null, int Limit = 25);

public sealed class ArcticShiftClient(SourceHttp http, ConversationSourceOptions options) : IConversationSource
{
    public string Name => "reddit-archive";
    private const string Host = "https://arctic-shift.photon-reddit.com";
    private const string PostFields = "id,title,selftext,author,subreddit,score,num_comments,created_utc,retrieved_on";
    private const string CommentFields = "id,body,author,subreddit,score,created_utc,retrieved_on,parent_id,link_id";

    public async Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token)
    {
        if (!options.ArcticShiftEnabled) throw new SourceException("SourceDisabled");
        var state = cursor == null ? new ArchiveCursor("post") : JsonSerializer.Deserialize<ArchiveCursor>(cursor)!;
        if (state.Stage == "post")
        {
            using var doc = await http.GetJsonAsync($"{Host}/api/posts/ids?ids={postId}&fields={PostFields}", budget, token);
            var data = Data(doc.RootElement);
            if (data.GetArrayLength() != 1) throw new SourceException("ArchivePostNotFound");
            var post = Normalize(data[0], "t3", postId);
            if (post.ExternalId != "t3_" + postId) throw new SourceException("CrossThreadPayload");
            return new([post], JsonSerializer.Serialize(new ArchiveCursor("tree")));
        }
        if (state.Stage == "tree")
        {
            using var doc = await http.GetJsonAsync($"{Host}/api/comments/tree?link_id={postId}&limit=100", budget, token);
            Data(doc.RootElement); // Reject error envelopes instead of reporting an empty success.
            var parsed = RedditParser.Parse(doc.RootElement, postId, DateTime.UtcNow, options.RetentionHours);
            var rows = new List<Content>();
            CollectTree(doc.RootElement, postId, rows);
            var pending = parsed.Pending.Select(p => p.Id).Distinct().ToArray();
            return new(rows.DistinctBy(c => c.Id).ToArray(), pending.Length == 0 ? null : JsonSerializer.Serialize(new ArchiveCursor("ids", pending)));
        }
        if (state.Stage != "ids" || state.Ids is not { Length: > 0 } ids) throw new SourceException("InvalidSourceCursor");
        var batch = ids.Take(100).ToArray();
        if (batch.Any(id => !Regex.IsMatch(id, "^[a-z0-9]{1,32}$"))) throw new SourceException("InvalidSourceCursor");
        using var page = await http.GetJsonAsync($"{Host}/api/comments/ids?ids={string.Join(',', batch)}&fields={CommentFields}", budget, token);
        var comments = Data(page.RootElement).EnumerateArray().Select(c => Normalize(c, "t1", postId)).ToArray();
        if (comments.Any(c => !batch.Contains(c.ExternalId[3..]))) throw new SourceException("UnexpectedSourceId");
        var missing = batch.Except(comments.Select(c => c.ExternalId[3..])).ToArray();
        // Preserve a failed page for explicit resume rather than silently dropping absent IDs.
        if (missing.Length > 0) return new(comments, cursor, "ArchiveItemsMissing");
        var remaining = ids.Skip(batch.Length).ToArray();
        return new(comments, remaining.Length == 0 ? null : JsonSerializer.Serialize(new ArchiveCursor("ids", remaining)));
    }

    public async Task<object> DiscoverAsync(ArchiveDiscoveryRequest request, CancellationToken token)
    {
        if (!options.ArcticShiftEnabled) throw new SourceException("SourceDisabled");
        if (!Regex.IsMatch(request.Subreddit ?? "", "^[A-Za-z0-9_]{2,32}$") || request.Limit is < 1 or > 50 || request.Query?.Length > 200 ||
            (request.Before != null && !Regex.IsMatch(request.Before, "^[0-9]{1,12}$"))) throw new ArgumentException("Invalid archive discovery filters.");
        var url = $"{Host}/api/posts/search?subreddit={Uri.EscapeDataString(request.Subreddit!)}&limit={request.Limit}&sort=desc&fields={PostFields}";
        if (!string.IsNullOrWhiteSpace(request.Query)) url += "&query=" + Uri.EscapeDataString(request.Query);
        if (request.Before != null) url += "&before=" + request.Before;
        var budget = new RequestBudget(3);
        using var doc = await http.GetJsonAsync(url, budget, token);
        var rows = Data(doc.RootElement).EnumerateArray().ToArray();
        var oldest = rows.Select(c => RedditParser.Timestamp(c, "created_utc")).Where(d => d.HasValue).Min();
        return new { posts = rows.Select(c => new { id = RedditParser.Text(c, "id"), title = RedditParser.Text(c, "title"),
            url = $"https://www.reddit.com/comments/{RedditParser.Text(c, "id")}/" }).ToArray(),
            after = rows.Length < request.Limit || oldest == null ? null : ((long)(oldest.Value - DateTime.UnixEpoch).TotalSeconds).ToString(),
            requestsUsed = budget.Used, source = Name, coverage = "Archive snapshot; date pagination may omit posts sharing the boundary second." };
    }

    private Content Normalize(JsonElement data, string kind, string postId)
    {
        var c = RedditParser.Normalize(data, kind, postId, DateTime.UtcNow, options.RetentionHours);
        c.Source = Name; c.Id = c.Id.Replace("reddit:", Name + ":"); c.PostId = c.PostId!.Replace("reddit:", Name + ":");
        c.ParentId = c.ParentId?.Replace("reddit:", Name + ":");
        c.SourceObservedUtc = RedditParser.Timestamp(data, "retrieved_on");
        c.ContentHash = RedditParser.Hash(c.Title, c.Body, c.ParentId, c.Author, c.Availability);
        return c;
    }
    private void CollectTree(JsonElement e, string postId, List<Content> rows)
    {
        if (e.ValueKind == JsonValueKind.Array) { foreach (var item in e.EnumerateArray()) CollectTree(item, postId, rows); }
        else if (e.ValueKind == JsonValueKind.Object)
        {
            if (RedditParser.Text(e, "kind") == "t1" && e.TryGetProperty("data", out var d)) rows.Add(Normalize(d, "t1", postId));
            foreach (var property in e.EnumerateObject()) if (property.Value.ValueKind is JsonValueKind.Array or JsonValueKind.Object) CollectTree(property.Value, postId, rows);
        }
    }
    private static JsonElement Data(JsonElement root) => root.TryGetProperty("data", out var data) && data.ValueKind == JsonValueKind.Array
        ? data : throw new SourceException("UnexpectedSourcePayload");
}

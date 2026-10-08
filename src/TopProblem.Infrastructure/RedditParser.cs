using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class RedditParser
{
    public static RedditPage Parse(JsonElement root, string postId, DateTime now, int retentionHours)
    {
        var contents = new Dictionary<string, Content>();
        var pending = new HashSet<PendingItem>();
        var stack = new Stack<JsonElement>();
        stack.Push(root);
        while (stack.TryPop(out var element))
        {
            if (element.ValueKind == JsonValueKind.Array) { foreach (var item in element.EnumerateArray()) stack.Push(item); continue; }
            if (element.ValueKind != JsonValueKind.Object) continue;
            if (element.TryGetProperty("json", out var json)) { stack.Push(json); continue; }
            if (element.TryGetProperty("data", out var data))
            {
                var kind = Text(element, "kind");
                if (kind is "t1" or "t3")
                {
                    var content = Normalize(data, kind, postId, now, retentionHours);
                    contents[content.Id] = content;
                    if (data.TryGetProperty("replies", out var replies)) stack.Push(replies);
                }
                else if (kind == "more")
                {
                    if (data.TryGetProperty("children", out var children) && children.GetArrayLength() > 0)
                        foreach (var child in children.EnumerateArray()) pending.Add(new(child.GetString()!));
                    else if (Text(data, "parent_id") is { } parent && parent.StartsWith("t1_"))
                        pending.Add(new(parent[3..], "subtree"));
                }
                else stack.Push(data);
            }
            if (element.TryGetProperty("children", out var nested) && nested.ValueKind == JsonValueKind.Array) stack.Push(nested);
            if (element.TryGetProperty("things", out var things)) stack.Push(things);
        }
        return new(contents.Values.ToArray(), pending.ToArray());
    }

    public static Content Normalize(JsonElement data, string kind, string postId, DateTime now, int retentionHours)
    {
        var external = Text(data, "name") ?? $"{kind}_{Text(data, "id") ?? throw new SourceException("InvalidSourceId")}";
        if (!System.Text.RegularExpressions.Regex.IsMatch(external, $"^{kind}_[a-z0-9]{{1,32}}$"))
            throw new SourceException("InvalidSourceId");
        if (kind == "t1" && Text(data, "link_id") is { } link && link != $"t3_{postId}")
            throw new SourceException("CrossThreadPayload");
        if (Text(data, "parent_id") is { } parent && !System.Text.RegularExpressions.Regex.IsMatch(parent, "^t[13]_[a-z0-9]{1,32}$"))
            throw new SourceException("InvalidParentId");
        var text = Text(data, kind == "t3" ? "selftext" : "body");
        var status = text == "[deleted]" ? "Deleted" : text == "[removed]" || Text(data, "removed_by_category") != null ? "Removed" : "Available";
        var author = Text(data, "author");
        if (author is "[deleted]" or "None" or "") author = null;
        var c = new Content
        {
            Id = $"reddit:{external}", ExternalId = external, Kind = kind == "t3" ? "Post" : "Comment",
            PostId = $"reddit:t3_{postId}", ParentId = kind == "t3" ? null : Prefix(Text(data, "parent_id")),
            Author = author, Title = status == "Available" ? Text(data, "title") : null,
            Body = status == "Available" ? text : null, Availability = status, Community = Text(data, "subreddit"),
            Score = Number(data, "score"), ReportedComments = Number(data, "num_comments"),
            CreatedUtc = Timestamp(data, "created_utc"), RetrievedUtc = now, ExpiresUtc = now.AddHours(retentionHours)
        };
        // Canonical permalink from IDs, never from an external link or untrusted host.
        c.Permalink = kind == "t3" ? $"https://www.reddit.com/comments/{postId}/" :
            $"https://www.reddit.com/comments/{postId}/_/{external[3..]}/";
        if (status != "Available")
        { c.Author = null; c.Score = null; c.ReportedComments = null; c.Permalink = null; }
        c.RawJson = status == "Available" ? JsonSerializer.Serialize(new
        {
            name = external, parent_id = Text(data, "parent_id"), link_id = Text(data, "link_id"),
            title = c.Title, body = c.Body, author = c.Author, score = c.Score,
            created_utc = c.CreatedUtc, subreddit = c.Community
        }) : null;
        Engagement.Capture(c, data);
        c.ContentHash = Hash(c.Title, c.Body, c.ParentId, c.Author, c.Availability);
        SignalFilter.Apply(c);
        return c;
    }

    public static string? Text(JsonElement e, string name) => e.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
    public static int? Number(JsonElement e, string name) => e.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number) ? number : null;
    public static DateTime? Timestamp(JsonElement e, string name) => e.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var seconds) ? DateTime.UnixEpoch.AddSeconds(seconds) : null;
    public static string Hash(params string?[] parts) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(parts))));
    private static string? Prefix(string? id) => id == null ? null : $"reddit:{id}";
}

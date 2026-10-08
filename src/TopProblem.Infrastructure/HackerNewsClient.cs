using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record HnPending(long Id, long Parent);
public sealed record HnCursor(HnPending[] Pending, long[] Seen);

// Official public API: one item per checkpoint preserves the reply tree across request budgets.
public sealed class HackerNewsClient(SourceHttp http, ConversationSourceOptions options) : IConversationSource
{
    public string Name => "hackernews";
    public async Task<string[]> ListAsync(string sort, CancellationToken ct)
    {
        if (!options.HackerNewsEnabled) throw new SourceException("SourceDisabled");
        if (sort is not ("top" or "best" or "new")) throw new ArgumentException("Invalid HN listing.");
        var body=await http.SendAsync(()=>new(HttpMethod.Get,$"https://hacker-news.firebaseio.com/v0/{sort}stories.json"),new(3),ct);
        using var doc=JsonDocument.Parse(body);
        if(doc.RootElement.ValueKind!=JsonValueKind.Array)throw new SourceException("UnexpectedSourcePayload");
        return doc.RootElement.EnumerateArray().Take(50).Select(item=>item.TryGetInt64(out var id) && id>0
            ? id.ToString(System.Globalization.CultureInfo.InvariantCulture) : throw new SourceException("UnexpectedSourceId")).ToArray();
    }
    public async Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token)
    {
        if (!options.HackerNewsEnabled) throw new SourceException("SourceDisabled");
        if (!Regex.IsMatch(postId, "^[1-9][0-9]{0,17}$")) throw new ArgumentException("Invalid Hacker News item id.");
        var rootId = long.Parse(postId);
        var state = cursor == null ? new HnCursor([new(rootId, 0)], []) : JsonSerializer.Deserialize<HnCursor>(cursor);
        if (state?.Pending is not { Length: > 0 } || state.Seen == null || state.Pending.Length + state.Seen.Length > 20000 ||
            state.Pending.Any(p => p.Id <= 0 || p.Parent < 0) || state.Seen.Contains(state.Pending[0].Id))
            throw new SourceException("InvalidSourceCursor");
        var item = state.Pending[0]; var isPost = cursor == null;
        using var doc = await http.GetJsonAsync($"https://hacker-news.firebaseio.com/v0/item/{item.Id}.json", budget, token);
        var data = doc.RootElement;
        if (Number(data, "id") != item.Id) throw new SourceException("UnexpectedSourceId");
        var unavailable = Flag(data, "deleted") || Flag(data, "dead");
        var type = RedditParser.Text(data, "type");
        if (isPost ? type is not ("story" or "poll") && !unavailable :
            type != "comment" && !unavailable || (Number(data, "parent") is { } parent ? parent != item.Parent : !unavailable))
            throw new SourceException("CrossThreadPayload");
        // Deleted items can omit type/parent. Their location is retained from the parent's kids list.
        var now = DateTime.UtcNow; var postKey = SourceIds.PostKey(Name, postId);
        var content = new Content { Id = isPost ? postKey : $"{Name}:t1_{item.Id}", Source = Name,
            ExternalId = (isPost ? "t3_" : "t1_") + item.Id, Kind = isPost ? "Post" : "Comment", PostId = postKey,
            ParentId = isPost ? null : item.Parent == rootId ? postKey : $"{Name}:t1_{item.Parent}",
            Community = "Hacker News", Availability = unavailable ? Flag(data, "deleted") ? "Deleted" : "Removed" : "Available",
            Author = unavailable ? null : Clip(RedditParser.Text(data, "by"), 128),
            Title = isPost && !unavailable ? Clip(Plain(RedditParser.Text(data, "title")), 1000) : null,
            Body = unavailable ? null : Plain(RedditParser.Text(data, "text")),
            Permalink = unavailable ? null : $"https://news.ycombinator.com/item?id={item.Id}",
            CreatedUtc = RedditParser.Timestamp(data, "time"), RetrievedUtc = now, SourceObservedUtc = now,
            ExpiresUtc = now.AddHours(options.RetentionHours),
            Score = unavailable ? null : Integer(data, "score"), ReportedComments = unavailable ? null : Integer(data, "descendants") };
        Engagement.Capture(content, data);
        content.ContentHash = RedditParser.Hash(content.Title, content.Body, content.ParentId, content.Author, content.Availability);
        SignalFilter.Apply(content);
        var seen = state.Seen.Append(item.Id).ToHashSet();
        var pending = state.Pending.Skip(1).ToList(); var queued = pending.Select(p => p.Id).ToHashSet();
        if (data.TryGetProperty("kids", out var kids))
        {
            if (kids.ValueKind != JsonValueKind.Array) throw new SourceException("UnexpectedSourcePayload");
            foreach (var child in kids.EnumerateArray())
            {
                if (!child.TryGetInt64(out var id) || id <= 0) throw new SourceException("UnexpectedSourceId");
                if (!seen.Contains(id) && queued.Add(id)) pending.Add(new(id, item.Id));
            }
        }
        if (pending.Count + seen.Count > 20000) throw new SourceException("HackerNewsTreeTooLarge");
        return new([content], pending.Count == 0 ? null : JsonSerializer.Serialize(new HnCursor(pending.ToArray(), seen.ToArray())));
    }
    private static bool Flag(JsonElement data, string key) => data.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.True;
    private static long? Number(JsonElement data, string key) => data.TryGetProperty(key, out var value) && value.TryGetInt64(out var number) ? number : null;
    private static int? Integer(JsonElement data, string key) => Number(data, key) is { } n && n is >= int.MinValue and <= int.MaxValue ? (int)n : null;
    private static string? Clip(string? text, int max) => text?.Length > max ? text[..max] : text;
    private static string? Plain(string? html)
    {
        if (html == null) return null;
        var spaced = Regex.Replace(html, @"<\s*(?:p|br|/p|/pre)\b[^>]*>", "\n", RegexOptions.IgnoreCase, TimeSpan.FromSeconds(1));
        return WebUtility.HtmlDecode(Regex.Replace(spaced, "<[^>]*>", "", RegexOptions.None, TimeSpan.FromSeconds(1))).Trim();
    }
}

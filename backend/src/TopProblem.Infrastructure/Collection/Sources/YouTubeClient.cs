using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record YouTubeContinuation(string Token, string? Parent = null);
public sealed record YouTubeCursor(JsonElement Context, YouTubeContinuation[] Pending);

// C# adapter based on youtube-comment-downloader's public-page + continuation approach.
// See THIRD_PARTY_NOTICES.md. No account cookies, API credentials or OAuth are supplied.
public sealed class YouTubeClient(SourceHttp http, ConversationSourceOptions options) : IConversationSource
{
    public string Name => "youtube";
    public async Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token)
    {
        if (!options.YouTubeEnabled) throw new SourceException("SourceDisabled");
        if (cursor == null)
        {
            var html = await http.SendAsync(() => new(HttpMethod.Get, $"https://www.youtube.com/watch?v={postId}&hl=en"), budget, token);
            var config = ExtractJson(html, @"ytcfg\.set\(\s*(?=\{)");
            var initial = ExtractJson(html, @"(?:var\s+)?ytInitialData\s*=\s*(?=\{)");
            var player = ExtractJson(html, @"(?:var\s+)?ytInitialPlayerResponse\s*=\s*(?=\{)");
            if (!player.TryGetProperty("videoDetails", out var details)) throw new SourceException("YouTubeVideoUnavailable");
            if (Text(details, "videoId") != postId) throw new SourceException("CrossThreadPayload");
            if (!config.TryGetProperty("INNERTUBE_CONTEXT", out var context)) throw new SourceException("YouTubeLayoutChanged");
            var sections = Find(initial, "itemSectionRenderer").Where(s => Text(s, "targetId") == "comments-section" || Text(s, "sectionIdentifier") == "comment-item-section");
            var continuations = sections.SelectMany(s => Find(s, "continuationEndpoint")).Select(e => ToContinuation(e)).Where(c => c != null).Cast<YouTubeContinuation>().Distinct().ToArray();
            var now = DateTime.UtcNow;
            var post = new Content { Source = Name, ExternalId = "v_" + postId, Id = SourceIds.PostKey(Name, postId),
                PostId = SourceIds.PostKey(Name, postId), Kind = "Post", Title = Clip(Text(details, "title"), 1000), Body = Text(details, "shortDescription"),
                Author = Clip(Text(details, "channelId"), 128), Community = Clip(Text(details, "author"), 128),
                Permalink = $"https://www.youtube.com/watch?v={postId}", RetrievedUtc = now, ExpiresUtc = now.AddHours(options.RetentionHours) };
            var microformat = Find(player, "playerMicroformatRenderer").FirstOrDefault();
            if (microformat.ValueKind == JsonValueKind.Object && DateTimeOffset.TryParse(Text(microformat, "publishDate"), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var published)) post.CreatedUtc = published.UtcDateTime;
            Engagement.Capture(post, details, Text(details,"author"));
            Finish(post);
            // Missing comment controls can mean disabled comments, consent, or a changed layout. Never claim full coverage.
            return new([post], continuations.Length == 0 ? null : JsonSerializer.Serialize(new YouTubeCursor(context, continuations)),
                continuations.Length == 0 ? "YouTubeCommentsUnavailable" : null);
        }
        var state = JsonSerializer.Deserialize<YouTubeCursor>(cursor) ?? throw new SourceException("InvalidSourceCursor");
        if (state.Pending.Length == 0) throw new SourceException("InvalidSourceCursor");
        var current = state.Pending[0];
        var payload = JsonSerializer.Serialize(new { context = state.Context, continuation = current.Token });
        var raw = await http.SendAsync(() => new(HttpMethod.Post, "https://www.youtube.com/youtubei/v1/next")
        { Content = new StringContent(payload, Encoding.UTF8, "application/json") }, budget, token);
        using var doc = JsonDocument.Parse(raw);
        return ParseContinuation(doc.RootElement, postId, state, options.RetentionHours);
    }

    public static SourcePage ParseContinuation(JsonElement root, string postId, YouTubeCursor state, int retentionHours)
    {
        if (root.TryGetProperty("error", out _) || Find(root, "externalErrorMessage").Any()) throw new SourceException("YouTubeSourceError");
        var current = state.Pending[0];
        var pending = new List<YouTubeContinuation>();
        var parentById = new Dictionary<string, string?>();
        // Record the actual thread parent while walking reply buttons, independent of comment ID formatting.
        foreach (var thread in Find(root, "commentThreadRenderer"))
        {
            var parent = Find(thread, "commentId").Select(v => v.GetString()).FirstOrDefault();
            if (parent != null) parentById[parent] = null;
            if (thread.TryGetProperty("replies", out var replies))
                foreach (var ep in Find(replies, "continuationEndpoint")) if (ToContinuation(ep, parent) is { } c) pending.Add(c);
        }
        var actions = Find(root, "reloadContinuationItemsCommand").Concat(Find(root, "appendContinuationItemsAction")).ToArray();
        if (actions.Length == 0) throw new SourceException("YouTubeLayoutChanged");
        foreach (var action in actions)
        {
            var target = Text(action, "targetId");
            if (target == null || !action.TryGetProperty("continuationItems", out var items)) continue;
            var replyPage = target.StartsWith("comment-replies-item", StringComparison.Ordinal);
            var parent = replyPage ? current.Parent ?? target["comment-replies-item".Length..].TrimStart('-') : null;
            foreach (var item in items.EnumerateArray())
            {
                foreach (var id in Find(item, "commentId")) if (id.ValueKind == JsonValueKind.String) parentById.TryAdd(id.GetString()!, parent);
                if (item.TryGetProperty("continuationItemRenderer", out var renderer))
                {
                    foreach (var ep in Find(renderer, "continuationEndpoint")) if (ToContinuation(ep, parent) is { } c) pending.Add(c);
                    foreach (var command in Find(renderer, "command")) if (ToContinuation(command, parent) is { } c) pending.Add(c);
                }
            }
        }
        var rows = new Dictionary<string, Content>();
        var toolbarStates = Find(root, "engagementToolbarStateEntityPayload").Where(e => Text(e, "key") != null)
            .GroupBy(e => Text(e, "key")!).ToDictionary(g => g.Key, g => g.Last());
        var now = DateTime.UtcNow;
        foreach (var entity in Find(root, "commentEntityPayload"))
        {
            if (!entity.TryGetProperty("properties", out var properties) || Text(properties, "commentId") is not { } id) continue;
            if (!properties.TryGetProperty("content", out var content)) continue;
            var body = Text(content, "content");
            entity.TryGetProperty("author", out var author); entity.TryGetProperty("toolbar", out var toolbar);
            var parent = parentById.TryGetValue(id, out var mapped) ? mapped : current.Parent;
            // Legacy ID convention is only a fallback when the response omits the thread mapping.
            if (parent == null && id.Contains('.')) parent = id[..id.IndexOf('.')];
            var c = Comment(postId, id, parent, body, SafeText(author, "channelId"), SafeText(toolbar, "likeCountNotliked"), now, retentionHours);
            var toolbarKey = Text(properties, "toolbarStateKey");
            bool? heart = toolbarKey != null && toolbarStates.TryGetValue(toolbarKey, out var toolbarState) && Text(toolbarState, "heartState") is { } heartState
                ? heartState == "TOOLBAR_HEART_STATE_HEARTED" : null;
            c.RawJson = JsonSerializer.Serialize(new YouTubeMetadata(Text(properties, "publishedTime"), SafeText(toolbar, "likeCountNotliked"), heart));
            Engagement.Capture(c, entity, SafeText(author,"displayName"), heart);
            rows[c.Id] = c;
        }
        // Older web response schema still appears for some videos/regions.
        foreach (var renderer in Find(root, "commentRenderer"))
        {
            if (Text(renderer, "commentId") is not { } id) continue;
            var body = renderer.TryGetProperty("contentText", out var text) ? RunsText(text) : null;
            var author = Find(renderer, "browseId").FirstOrDefault();
            var parent = parentById.TryGetValue(id, out var mapped) ? mapped : current.Parent;
            if (parent == null && id.Contains('.')) parent = id[..id.IndexOf('.')];
            var votes = renderer.TryGetProperty("voteCount", out var vote) ? RunsText(vote) : null;
            var c = Comment(postId, id, parent, body, author.ValueKind == JsonValueKind.String ? author.GetString() : null, votes, now, retentionHours);
            c.RawJson = JsonSerializer.Serialize(new YouTubeMetadata(renderer.TryGetProperty("publishedTimeText", out var time) ? RunsText(time) : null, votes,
                Find(renderer, "creatorHeartRenderer").Any() ? true : null));
            Engagement.Capture(c, JsonSerializer.SerializeToElement(new { likes=votes }), renderer.TryGetProperty("authorText",out var name)?RunsText(name):null, Find(renderer,"creatorHeartRenderer").Any()?true:null);
            rows[c.Id] = c;
        }
        pending.AddRange(state.Pending.Skip(1));
        pending = pending.Distinct().ToList();
        if (pending.Any(p => p.Token == current.Token)) return new(rows.Values.ToArray(), JsonSerializer.Serialize(state), "SourceCursorRepeated");
        var next = pending.Count == 0 ? null : JsonSerializer.Serialize(new YouTubeCursor(state.Context, pending.ToArray()));
        // An unrecognized response must not silently become Complete.
        return new(rows.Values.ToArray(), next, rows.Count == 0 && pending.Count == 0 ? "YouTubeEmptyPage" : null);
    }

    private static Content Comment(string postId, string id, string? parent, string? body, string? author, string? votes, DateTime now, int retentionHours)
    {
        if (!Regex.IsMatch(id, "^[A-Za-z0-9_.-]{1,120}$") || parent != null && !Regex.IsMatch(parent, "^[A-Za-z0-9_.-]{1,120}$")) throw new SourceException("InvalidSourceId");
        var c = new Content { Source = "youtube", Id = "youtube:c_" + id, ExternalId = "c_" + id, Kind = "Comment", PostId = SourceIds.PostKey("youtube", postId),
            ParentId = parent == null ? SourceIds.PostKey("youtube", postId) : "youtube:c_" + parent, Body = body, Author = Clip(author, 128),
            Score = int.TryParse(votes?.Replace(",", ""), out var count) ? count : null,
            Permalink = $"https://www.youtube.com/watch?v={postId}&lc={Uri.EscapeDataString(id)}", RetrievedUtc = now, ExpiresUtc = now.AddHours(retentionHours) };
        Finish(c); return c;
    }
    private static void Finish(Content c) { c.ContentHash = RedditParser.Hash(c.Title, c.Body, c.ParentId, c.Author); SignalFilter.Apply(c); }
    public static JsonElement ExtractJson(string html, string pattern)
    {
        foreach (Match match in Regex.Matches(html, pattern, RegexOptions.None, TimeSpan.FromSeconds(2)))
        {
            try { var reader = new Utf8JsonReader(Encoding.UTF8.GetBytes(html[(match.Index + match.Length)..])); using var doc = JsonDocument.ParseValue(ref reader); return doc.RootElement.Clone(); }
            catch (JsonException) { }
        }
        throw new SourceException("YouTubeLayoutChanged");
    }
    public static IEnumerable<JsonElement> Find(JsonElement e, string key)
    {
        var stack = new Stack<JsonElement>(); stack.Push(e);
        while (stack.TryPop(out var item))
        {
            if (item.ValueKind == JsonValueKind.Object)
            {
                if (item.TryGetProperty(key, out var match)) yield return match;
                foreach (var p in item.EnumerateObject().Reverse()) if (p.Value.ValueKind is JsonValueKind.Object or JsonValueKind.Array) stack.Push(p.Value);
            }
            else if (item.ValueKind == JsonValueKind.Array) foreach (var child in item.EnumerateArray().Reverse()) stack.Push(child);
        }
    }
    private static YouTubeContinuation? ToContinuation(JsonElement e, string? parent = null) => e.TryGetProperty("continuationCommand", out var cmd) && Text(cmd, "token") is { } token ? new(token, parent) : null;
    private static string? Text(JsonElement e, string key) => RedditParser.Text(e, key);
    private static string? SafeText(JsonElement e, string key) => e.ValueKind == JsonValueKind.Object ? Text(e, key) : null;
    private static string? Clip(string? s, int length) => s?[..Math.Min(s.Length, length)];
    private static string? RunsText(JsonElement e) => Text(e, "simpleText") ?? (e.TryGetProperty("runs", out var runs) ? string.Concat(runs.EnumerateArray().Select(r => Text(r, "text"))) : null);
}

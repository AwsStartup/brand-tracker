using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record TikTokReplyCursor(string RootId, long Offset);
public sealed record TikTokCursor(int Version, string VideoId, long RootOffset, bool RootsDone,
    bool ReplyTurn, TikTokReplyCursor[] Replies, string[] SeenRoots, bool RepliesUnverified = false);

// Best-effort public web endpoints; not an official or guaranteed TikTok API.
// See docs/tiktok-comments-integration.vi.md and third-party/tiktok-comments-scraper/LICENSE.
public sealed class TikTokClient(SourceHttp http, ConversationSourceOptions options) : IConversationSource
{
    public string Name => "tiktok";

    public async Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token)
    {
        if (!options.TikTokEnabled) throw new SourceException("SourceDisabled");
        if (!ValidId(postId)) throw new ArgumentException("Invalid TikTok video id.");
        TikTokCursor state;
        try { state = cursor == null ? new(1, postId, 0, false, false, [], []) : JsonSerializer.Deserialize<TikTokCursor>(cursor)!; }
        catch (JsonException) { throw new SourceException("InvalidSourceCursor"); }
        if (state == null || state.Version != 1 || state.VideoId != postId || state.RootOffset < 0 ||
            state.Replies == null || state.SeenRoots == null || state.SeenRoots.Length > 10000 ||
            state.Replies.Length > 10000 || state.SeenRoots.Any(id => !ValidId(id)) ||
            state.SeenRoots.Distinct().Count() != state.SeenRoots.Length ||
            state.Replies.Any(p => p == null || !ValidId(p.RootId) || p.Offset < 0 || !state.SeenRoots.Contains(p.RootId)) ||
            state.Replies.Select(p => p.RootId).Distinct().Count() != state.Replies.Length ||
            state.RootsDone && state.Replies.Length == 0)
            throw new SourceException("InvalidSourceCursor");

        var reply = state.Replies.Length > 0 && (state.ReplyTurn || state.RootsDone) ? state.Replies[0] : null;
        var offset = reply?.Offset ?? state.RootOffset;
        var query = reply == null ? $"list/?aweme_id={postId}" : $"list/reply/?item_id={postId}&comment_id={reply.RootId}";
        var body = await http.SendAsync(() => new(HttpMethod.Get,
            $"https://www.tiktok.com/api/comment/{query}&count=20&cursor={offset.ToString(CultureInfo.InvariantCulture)}&aid=1988"), budget, token);
        if (!body.TrimStart().StartsWith('{')) throw new SourceException("TikTokCommentsUnavailable");
        using var doc = JsonDocument.Parse(body);
        var data = doc.RootElement;
        if (Number(data, "status_code") is not { } status) throw new SourceException("TikTokLayoutChanged");
        if (status != 0) throw new SourceException("TikTokCommentsUnavailable");
        var more = Number(data, "has_more");
        if (more is not (0 or 1) || !data.TryGetProperty("comments", out var items) ||
            items.ValueKind is not (JsonValueKind.Array or JsonValueKind.Null)) throw new SourceException("TikTokLayoutChanged");
        var comments = items.ValueKind == JsonValueKind.Array ? items.EnumerateArray().ToArray() : [];
        var nextOffset = Number(data, "cursor");
        if (more == 1 && (nextOffset == null || nextOffset <= offset || comments.Length == 0))
            throw new SourceException("TikTokCursorStalled");
        // An empty first page with a nonzero/unknown total is not evidence of an empty discussion.
        if (offset == 0 && comments.Length == 0 && Number(data, "total") != 0)
            throw new SourceException("TikTokCommentsUnavailable");

        var now = DateTime.UtcNow;
        var postKey = SourceIds.PostKey(Name, postId);
        var contents = new List<Content>();
        var pending = state.Replies.ToList();
        var seen = state.SeenRoots.ToHashSet(StringComparer.Ordinal);
        var unverified = state.RepliesUnverified;
        if (reply != null) pending.RemoveAt(0);
        foreach (var item in comments)
        {
            if (item.ValueKind != JsonValueKind.Object) throw new SourceException("TikTokLayoutChanged");
            var id = Id(item, "cid");
            if (!ValidId(id)) throw new SourceException("UnexpectedSourceId");
            if (Id(item, "aweme_id") != postId) throw new SourceException("CrossThreadPayload");
            var rootId = NonzeroId(item, "reply_id");
            var nestedParent = NonzeroId(item, "reply_to_reply_id");
            if (reply == null ? rootId != null || nestedParent != null : rootId != reply.RootId || id == reply.RootId || nestedParent == id)
                throw new SourceException("CrossThreadPayload");
            var text = Text(item, "text");
            if (text == null) throw new SourceException("TikTokLayoutChanged");
            var user = item.TryGetProperty("user", out var u) && u.ValueKind == JsonValueKind.Object ? u : default;
            var content = new Content
            {
                Id = $"tiktok:c_{id}", ExternalId = $"c_{id}", Source = Name, Kind = "Comment", PostId = postKey,
                ParentId = reply == null ? postKey : $"tiktok:c_{nestedParent ?? reply.RootId}",
                Author = Clip(Id(user, "uid") ?? Text(user, "unique_id"), 128), Body = text, Community = "TikTok",
                Permalink = $"https://www.tiktok.com/@_/video/{postId}?comment_id={id}",
                CreatedUtc = Timestamp(item), RetrievedUtc = now, SourceObservedUtc = now, ExpiresUtc = now.AddHours(options.RetentionHours),
                Score = Integer(item, "digg_count"), ReportedComments = Integer(item, "reply_comment_total"),
                RawJson = JsonSerializer.Serialize(new { videoId = postId, rootCommentId = rootId, replyToCommentId = nestedParent,
                    displayName = Clip(Text(user, "nickname"), 128), language = Clip(Text(item, "comment_language"), 32),
                    pinned = item.TryGetProperty("author_pin", out var pin) && pin.ValueKind == JsonValueKind.True })
            };
            Engagement.Capture(content, item, Text(user, "nickname"));
            Prepare(content);
            contents.Add(content);
            if (reply == null && seen.Add(id!))
            {
                var replies = Integer(item, "reply_comment_total");
                if (replies == null) unverified = true;
                if (replies > 0) pending.Add(new(id!, 0));
            }
        }
        if (seen.Count > 10000) throw new SourceException("TikTokTreeTooLarge");
        if (reply != null && more == 1) pending.Add(reply with { Offset = nextOffset!.Value });

        if (cursor == null)
        {
            // The share title describes the video. The share description describes the comment: never use it as video text.
            var title = comments.Select(c => c.TryGetProperty("share_info", out var share) ? Text(share, "title") : null)
                .FirstOrDefault(t => !string.IsNullOrWhiteSpace(t));
            var post = new Content { Id = postKey, ExternalId = $"v_{postId}", Source = Name, Kind = "Post", PostId = postKey,
                Title = Clip(title, 1000) ?? $"Video TikTok {postId}", Community = "TikTok",
                Permalink = $"https://www.tiktok.com/@_/video/{postId}", ReportedComments = Integer(data, "total"),
                RetrievedUtc = now, SourceObservedUtc = now, ExpiresUtc = now.AddHours(options.RetentionHours),
                RawJson = JsonSerializer.Serialize(new { videoId = postId, titleOrigin = title == null ? "placeholder" : "comment-share-info",
                    context = "video-not-transcribed" }) };
            Engagement.Capture(post, default, contentStatus: "OriginalTextUnavailable");
            Prepare(post);
            contents.Insert(0, post);
        }
        var rootsDone = reply == null ? more == 0 : state.RootsDone;
        var next = new TikTokCursor(1, postId, reply == null && more == 1 ? nextOffset!.Value : state.RootOffset,
            rootsDone, reply == null, pending.ToArray(), seen.ToArray(), unverified);
        var done = rootsDone && pending.Count == 0;
        return new(contents, done ? null : JsonSerializer.Serialize(next), done && unverified ? "TikTokRepliesUnverified" : null);
    }

    private static bool ValidId(string? id) => id != null && Regex.IsMatch(id, "^[1-9][0-9]{0,19}$", RegexOptions.CultureInvariant);
    private static string? Text(JsonElement data, string key) => data.ValueKind == JsonValueKind.Object &&
        data.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
    private static string? Id(JsonElement data, string key) => data.ValueKind == JsonValueKind.Object && data.TryGetProperty(key, out var value)
        ? value.ValueKind == JsonValueKind.String ? value.GetString() : value.ValueKind == JsonValueKind.Number ? value.GetRawText() : null : null;
    private static string? NonzeroId(JsonElement data, string key)
    {
        var id = Id(data, key);
        if (id is null or "0" or "") return null;
        if (!ValidId(id)) throw new SourceException("UnexpectedSourceId");
        return id;
    }
    private static long? Number(JsonElement data, string key) => long.TryParse(Id(data, key), NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) ? n : null;
    private static int? Integer(JsonElement data, string key) => Number(data, key) is >= 0 and <= int.MaxValue ? (int)Number(data, key)!.Value : null;
    private static DateTime? Timestamp(JsonElement data) => Number(data, "create_time") is > 0 and <= 253402300799L
        ? DateTimeOffset.FromUnixTimeSeconds(Number(data, "create_time")!.Value).UtcDateTime : null;
    private static string? Clip(string? text, int max) => text?.Length > max ? text[..max] : text;
    private static void Prepare(Content content)
    {
        content.ContentHash = RedditParser.Hash(content.Title, content.Body, content.ParentId, content.Author, content.Availability);
        SignalFilter.Apply(content);
    }
}

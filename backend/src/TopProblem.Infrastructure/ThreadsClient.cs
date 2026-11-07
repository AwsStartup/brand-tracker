using System.Globalization;
using System.Net;
using System.Numerics;
using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record ThreadsPageCursor(string MediaId, string? After = null);
public sealed record ThreadsCursor(int Version, string PostCode, ThreadsPageCursor[] Pending, string[] Expanded,
    ThreadsPageCursor[] Unresolved, string[] PageHashes, bool Unverified = false, string[]? UnresolvedParents = null);

// Adapted protocol and field mapping from galihkjaya/threadscraper (MIT).
// Public web GraphQL with an optional operator-owned browser session, not the official Threads API.
public sealed class ThreadsClient(SourceHttp http, CookieContainer cookies, ConversationSourceOptions options, NativeSourceSession? session=null) : IConversationSource
{
    private readonly SemaphoreSlim sessionGate = new(1, 1);
    private string? lsd;
    private DateTime sessionExpires;
    private long sessionRevision=-1;
    private static readonly Uri Origin = new("https://www.threads.com/");
    private const string Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    public string Name => "threads";

    public static string MediaId(string code)
    {
        if (!Regex.IsMatch(code, "^[A-Za-z0-9_-]{5,11}$", RegexOptions.CultureInvariant)) throw new ArgumentException("Invalid Threads shortcode.");
        BigInteger number = 0;
        foreach (var c in code) number = number * 64 + Alphabet.IndexOf(c);
        if (number <= 0) throw new ArgumentException("Invalid Threads shortcode.");
        return number.ToString(CultureInfo.InvariantCulture);
    }

    public async Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token)
    {
        if (!options.ThreadsEnabled) throw new SourceException("SourceDisabled");
        var rootId = MediaId(postId);
        ThreadsCursor state;
        try { state = cursor == null ? new(1, postId, [new(rootId)], [], [], []) : JsonSerializer.Deserialize<ThreadsCursor>(cursor)!; }
        catch (JsonException) { throw new SourceException("InvalidSourceCursor"); }
        if (state == null || state.Version != 1 || state.PostCode != postId || state.Pending is not { Length: > 0 and <= 10000 } ||
            state.Unresolved == null || state.Unresolved.Length > 10000 || state.Expanded == null || state.Expanded.Length > 10000 ||
            state.PageHashes == null || state.PageHashes.Length > 10000 || state.Expanded.Any(id => !ValidId(id)) ||
            state.UnresolvedParents?.Length > 10000 || state.UnresolvedParents?.Any(id => !ValidId(id)) == true ||
            state.Pending.Concat(state.Unresolved).Any(p => p == null || !ValidId(p.MediaId) || p.After?.Length > 4096))
            throw new SourceException("InvalidSourceCursor");
        var task = state.Pending[0];
        var body = await FetchQuery(task, budget, token);
        using var doc = JsonDocument.Parse(body);
        var raw = doc.RootElement;
        if (raw.TryGetProperty("errors", out var errors) && errors.ValueKind != JsonValueKind.Null &&
            (errors.ValueKind != JsonValueKind.Array || errors.GetArrayLength() > 0)) throw new SourceException("ThreadsQueryFailed");
        var data = Child(Child(raw, "data"), "data");
        if (!data.TryGetProperty("edges", out var edges) || edges.ValueKind != JsonValueKind.Array)
            throw new SourceException("ThreadsLayoutChanged");
        var groups = new List<JsonElement[]>();
        foreach (var edge in edges.EnumerateArray())
        {
            var node = Child(edge, "node");
            if (!node.TryGetProperty("thread_items", out var items) || items.ValueKind != JsonValueKind.Array)
                throw new SourceException("ThreadsLayoutChanged");
            groups.Add(items.EnumerateArray().Select(item => Child(item, "post")).ToArray());
        }
        var target = groups.SelectMany(g => g).FirstOrDefault(p => Id(p, "pk") == task.MediaId);
        // A direct query's first page must identify the requested post; never use its first comment as the post.
        if (task.After == null && target.ValueKind == JsonValueKind.Undefined) throw new SourceException("ThreadsPostUnavailable");
        if (cursor == null && Text(target, "code") != postId) throw new SourceException("CrossThreadPayload");
        var contents = new List<Content>();
        var pending = state.Pending.Skip(1).ToList();
        var unresolved = state.Unresolved.ToList();
        var expanded = state.Expanded.ToHashSet(StringComparer.Ordinal);
        expanded.Add(task.MediaId);
        var unverified = state.Unverified;
        var unknownParents = (state.UnresolvedParents ?? []).ToHashSet(StringComparer.Ordinal);
        var postKey = SourceIds.PostKey(Name, postId);
        if (cursor == null) contents.Add(ParsePost(target, postKey, postId, true, null));
        foreach (var group in groups)
        {
            var targetIndex = Array.FindIndex(group, p => Id(p, "pk") == task.MediaId);
            // The target group contains ancestors + target, not independent replies. Exclude those ancestors.
            var start = targetIndex >= 0 ? targetIndex + 1 : 0;
            for (var i = start; i < group.Length; i++)
            {
                var post = group[i]; var id = Id(post, "pk");
                if (!ValidId(id)) throw new SourceException("UnexpectedSourceId");
                if (id == rootId || id == task.MediaId) continue;
                var tpa = Child(post, "text_post_app_info");
                var explicitParent = Id(tpa, "reply_to_post_id") ?? Id(post, "reply_to_post_id");
                if (explicitParent != null && (!ValidId(explicitParent) || explicitParent == id)) throw new SourceException("CrossThreadPayload");
                // Only the first item in a reply edge is known to answer the queried post. Inline previews
                // do not carry a parent post ID; do not infer one from array order or author username.
                var parent = explicitParent ?? (targetIndex < 0 && i == 0 ? task.MediaId : null);
                var content = ParsePost(post, postKey, postId, false, parent == rootId ? postKey : parent == null ? null : $"threads:t1_{parent}");
                // Leave ambiguous previews for their parent's direct query; this prevents an unknown parent
                // preview overwriting an already established reply relationship in a later page.
                if (parent != null) { contents.Add(content); unknownParents.Remove(id!); }
                else unknownParents.Add(id!);
                var count = Integer(tpa, "direct_reply_count");
                if (count == null) unverified = true;
                if (count > 0 && !expanded.Contains(id!) && pending.All(p => p.MediaId != id)) pending.Add(new(id!));
            }
        }
        var pageHash = RedditParser.Hash(task.MediaId, string.Join(',', groups.SelectMany(g => g).Select(p => Id(p, "pk"))));
        if (task.After != null && state.PageHashes.Contains(pageHash)) throw new SourceException("ThreadsCursorStalled");
        var pageInfo = Child(data, "page_info");
        var more = Boolean(pageInfo, "has_next_page");
        var after = Text(pageInfo, "end_cursor");
        if (more == true && !string.IsNullOrWhiteSpace(after) && after != task.After && after.Length <= 4096 && groups.Count > 0)
            pending.Insert(0, task with { After = after });
        else if (more != false) unresolved.Add(task);
        if (expanded.Count + pending.Count > 10000) throw new SourceException("ThreadsTreeTooLarge");
        var done = pending.Count == 0;
        var missing = unresolved.Distinct().ToArray();
        var retry = done && missing.Length > 0;
        var next = new ThreadsCursor(1, postId, retry ? missing : pending.ToArray(), expanded.ToArray(), retry ? [] : missing,
            retry ? [] : state.PageHashes.Append(pageHash).TakeLast(10000).ToArray(), unverified, unknownParents.ToArray());
        return new(contents.DistinctBy(c => c.Id).ToArray(), done && !retry ? null : JsonSerializer.Serialize(next),
            retry ? "ThreadsPaginationUnavailable" : done && (unverified || unknownParents.Count > 0) ? "ThreadsRepliesUnverified" : null);
    }

    private async Task<string> FetchQuery(ThreadsPageCursor task, RequestBudget budget, CancellationToken token)
    {
        await sessionGate.WaitAsync(token);
        try
        {
            session?.Refresh();
            if(session!=null&&sessionRevision!=session.Revision){lsd=null;sessionRevision=session.Revision;}
            if (lsd == null || sessionExpires <= DateTime.UtcNow)
            {
                var html = await http.SendAsync(() => new(HttpMethod.Get, Origin), budget, token);
                var match = Regex.Match(html, "\"LSD\",\\[\\],\\{\"token\":\"([^\"]{1,512})\"", RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
                var csrf = cookies.GetCookies(Origin)["csrftoken"]?.Value;
                if (!match.Success || string.IsNullOrWhiteSpace(csrf)) throw new SourceException("ThreadsSessionUnavailable");
                lsd = match.Groups[1].Value;
                sessionExpires = DateTime.UtcNow.AddMinutes(20);
            }
            var variables = JsonSerializer.Deserialize<Dictionary<string, object>>(RelayVariables)!;
            variables["postID"] = task.MediaId;
            if(session?.Authenticated==true){
                foreach(var key in variables.Keys.Where(k=>k.Contains("IsLoggedIn",StringComparison.Ordinal)).ToArray())variables[key]=true;
            }
            if (task.After != null) { variables["after"] = task.After; variables["first"] = 20; }
            var payload = new Dictionary<string, string> { ["av"] = "0", ["__user"] = "0", ["__a"] = "1", ["dpr"] = "1",
                ["__ccg"] = "EXCELLENT", ["__spin_b"] = "trunk", ["hl"] = "en", ["fb_api_caller_class"] = "RelayModern",
                ["fb_api_req_friendly_name"] = "BarcelonaPostPageDirectQuery", ["server_timestamps"] = "true",
                ["doc_id"] = "26739870295663957", ["lsd"] = lsd, ["variables"] = JsonSerializer.Serialize(variables) };
            var body = await http.SendAsync(() =>
            {
                var request = new HttpRequestMessage(HttpMethod.Post, new Uri(Origin, "graphql/query")) { Content = new FormUrlEncodedContent(payload) };
                request.Headers.Referrer = Origin;
                request.Headers.Add("Origin", Origin.GetLeftPart(UriPartial.Authority));
                request.Headers.Add("X-FB-LSD", lsd);
                request.Headers.Add("X-CSRFToken", cookies.GetCookies(Origin)["csrftoken"]?.Value);
                request.Headers.Add("X-IG-App-ID", "238260118697367");
                request.Headers.Add("X-ASBD-ID", "359341");
                request.Headers.Add("X-FB-Friendly-Name", "BarcelonaPostPageDirectQuery");
                if(session?.Authenticated!=true)request.Headers.Add("X-Logged-Out-Threads-Migrated-Request", "true");
                request.Headers.Add("X-Root-Field-Name", "xdt_api__v1__text_feed__media_id__replies__connection");
                return request;
            }, budget, token);
            if (!body.TrimStart().StartsWith('{')) throw new SourceException("ThreadsCommentsUnavailable");
            return body;
        }
        catch (SourceException e) when (e.Code is "SourceAccessDenied" or "ThreadsCommentsUnavailable")
        { lsd = null; throw; } // Next explicit resume obtains a fresh anonymous session; no repeated 403 loop.
        finally { sessionGate.Release(); }
    }

    private Content ParsePost(JsonElement post, string postKey, string postCode, bool isPost, string? parent)
    {
        var id = Id(post, "pk"); var code = Text(post, "code");
        if (!ValidId(id) || code == null || !Regex.IsMatch(code, "^[A-Za-z0-9_-]{5,11}$", RegexOptions.CultureInvariant) ||
            code.All(c => c == 'A') || MediaId(code) != id) throw new SourceException("UnexpectedSourceId");
        var caption = Text(Child(post, "caption"), "text"); var tpa = Child(post, "text_post_app_info");
        if (caption == null)
        {
            var fragments = Child(tpa, "text_fragments");
            if (fragments.TryGetProperty("fragments", out var parts) && parts.ValueKind == JsonValueKind.Array)
                caption = string.Concat(parts.EnumerateArray().Select(p => Text(p, "plaintext") ?? Text(Child(p, "mention_fragment"), "display_text") ?? ""));
        }
        var user = Child(post, "user"); var username = Text(user, "username");
        var now = DateTime.UtcNow;
        var content = new Content { Id = isPost ? postKey : $"threads:t1_{id}", ExternalId = isPost ? $"t3_{postCode}" : $"t1_{id}",
            Source = Name, Kind = isPost ? "Post" : "Comment", PostId = postKey, ParentId = parent,
            Author = Clip(username, 128), Community = "Threads", Body = caption,
            Title = isPost ? Clip(caption, 1000) ?? $"Bài Threads {postCode}" : null,
            Permalink = username != null && Regex.IsMatch(username, "^[A-Za-z0-9_.]{1,128}$") ? $"https://www.threads.com/@{username}/post/{code}" : $"https://www.threads.com/t/{code}",
            Score = Boolean(post, "like_and_view_counts_disabled") == true ? null : Integer(post, "like_count"),
            ReportedComments = Integer(tpa, "direct_reply_count"), CreatedUtc = Timestamp(post), RetrievedUtc = now,
            SourceObservedUtc = now, ExpiresUtc = now.AddHours(options.RetentionHours),
            RawJson = JsonSerializer.Serialize(new { code, mediaId = id, parentOrigin = parent == null ? "unknown" : "direct-query-or-explicit-id",
                textOnly = true, language = Text(post, "detected_language") }) };
        Engagement.Capture(content, post, Text(user, "full_name"));
        content.ContentHash = RedditParser.Hash(content.Title, content.Body, content.ParentId, content.Author, content.Availability);
        SignalFilter.Apply(content);
        return content;
    }

    // The original project documents these feature flags for this persisted query. Changes are isolated here.
    private const string RelayVariables = """
    {"sort_order":"TOP","__relay_internal__pv__BarcelonaIsLoggedInrelayprovider":false,
    "__relay_internal__pv__BarcelonaHasPostAuthorNotifControlsrelayprovider":true,"__relay_internal__pv__BarcelonaShouldShowFediverseM1Featuresrelayprovider":false,
    "__relay_internal__pv__BarcelonaHasInlineReplyComposerrelayprovider":false,"__relay_internal__pv__BarcelonaHasDearAlgoConsumptionrelayprovider":true,
    "__relay_internal__pv__BarcelonaHasEventBadgerelayprovider":false,"__relay_internal__pv__BarcelonaGenAIRepliesEnabledrelayprovider":false,
    "__relay_internal__pv__BarcelonaIsSearchDiscoveryEnabledrelayprovider":false,"__relay_internal__pv__BarcelonaHasCommunitiesrelayprovider":true,
    "__relay_internal__pv__BarcelonaHasGameScoreSharerelayprovider":true,"__relay_internal__pv__BarcelonaHasPublicViewCountCardrelayprovider":true,
    "__relay_internal__pv__BarcelonaHasCommunityEntityCardrelayprovider":false,"__relay_internal__pv__BarcelonaHasScorecardCommunityrelayprovider":false,
    "__relay_internal__pv__BarcelonaHasMusicrelayprovider":true,"__relay_internal__pv__BarcelonaHasNewspaperLinkStylerelayprovider":false,
    "__relay_internal__pv__BarcelonaHasMessagingrelayprovider":false,"__relay_internal__pv__BarcelonaHasGhostPostEmojiActivationrelayprovider":false,
    "__relay_internal__pv__BarcelonaOptionalCookiesEnabledrelayprovider":true,"__relay_internal__pv__BarcelonaHasDearAlgoWebProductionrelayprovider":false,
    "__relay_internal__pv__BarcelonaIsCrawlerrelayprovider":false,"__relay_internal__pv__BarcelonaHasCommunityTopContributorsrelayprovider":false,
    "__relay_internal__pv__BarcelonaCanSeeSponsoredContentrelayprovider":false,"__relay_internal__pv__BarcelonaShouldShowFediverseM075Featuresrelayprovider":false,
    "__relay_internal__pv__BarcelonaIsInternalUserrelayprovider":false}
    """;
    private static readonly JsonElement Empty = JsonSerializer.SerializeToElement(new { });
    private static JsonElement Child(JsonElement data, string key) => data.ValueKind == JsonValueKind.Object && data.TryGetProperty(key, out var child) && child.ValueKind == JsonValueKind.Object ? child : Empty;
    private static string? Text(JsonElement data, string key) => data.ValueKind == JsonValueKind.Object && data.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    private static string? Id(JsonElement data, string key) => data.ValueKind == JsonValueKind.Object && data.TryGetProperty(key, out var v) ? v.ValueKind == JsonValueKind.String ? v.GetString() : v.ValueKind == JsonValueKind.Number ? v.GetRawText() : null : null;
    private static long? Number(JsonElement data, string key) => long.TryParse(Id(data, key), NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) ? n : null;
    private static bool? Boolean(JsonElement data, string key) => data.ValueKind == JsonValueKind.Object && data.TryGetProperty(key, out var v) ? v.ValueKind == JsonValueKind.True ? true : v.ValueKind == JsonValueKind.False ? false : null : null;
    private static int? Integer(JsonElement data, string key) => Number(data, key) is >= 0 and <= int.MaxValue ? (int)Number(data, key)!.Value : null;
    private static bool ValidId(string? id) => id != null && Regex.IsMatch(id, "^[1-9][0-9]{0,19}$", RegexOptions.CultureInvariant);
    private static DateTime? Timestamp(JsonElement data) => Number(data, "taken_at") is > 0 and <= 253402300799L ? DateTimeOffset.FromUnixTimeSeconds(Number(data, "taken_at")!.Value).UtcDateTime : null;
    private static string? Clip(string? text, int max) => text?.Length > max ? text[..max] : text;
}

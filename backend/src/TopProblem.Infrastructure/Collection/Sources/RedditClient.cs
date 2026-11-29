using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class RedditOptions
{
    public string Mode { get; set; } = "OAuth";
    public bool Enabled { get; set; }
    public bool AccessApproved { get; set; }
    public string ClientId { get; set; } = "";
    public string ClientSecret { get; set; } = "";
    public string RefreshToken { get; set; } = "";
    public string UserAgent { get; set; } = "";
    public int RequestsPerMinute { get; set; } = 30;
    public int RetentionHours { get; set; } = 24;
    public bool IsPublic => Mode == "PublicJson";
    public bool IsConfigured => Enabled && !string.IsNullOrWhiteSpace(UserAgent) &&
        (IsPublic || (Mode == "OAuth" && AccessApproved && ClientId.Length > 0 && ClientSecret.Length > 0));
    public int EffectiveRequestsPerMinute => Math.Clamp(RequestsPerMinute, 1, IsPublic ? 10 : 100);
}

public sealed record RedditListingRequest(string Subreddit, string Sort = "new", string Time = "all", int Limit = 25, string? After = null);
public sealed record RedditListingPost(string Id, string Url, string? Title, string? Community, int? ReportedComments);
public sealed record RedditListingPage(IReadOnlyList<RedditListingPost> Posts, string? After, int RequestsUsed, string Mode);
public interface IRedditListingClient
{
    Task<RedditListingPage> FetchListingAsync(RedditListingRequest request, CancellationToken token);
}

public interface IRedditDelay { Task WaitAsync(TimeSpan delay, CancellationToken token); }
public sealed class RedditDelay : IRedditDelay
{
    public Task WaitAsync(TimeSpan delay, CancellationToken token) => Task.Delay(delay, token);
}

// Singleton: every data request (including retries) passes the same limiter.
public sealed class RedditClient(HttpClient http, RedditOptions options, IRedditDelay delay, ILogger<RedditClient> logger) : IRedditClient, IRedditListingClient
{
    private readonly SemaphoreSlim gate = new(1, 1);
    private string? accessToken;
    private DateTime tokenExpires;
    private DateTime nextAllowed;

    public async Task<RedditListingPage> FetchListingAsync(RedditListingRequest request, CancellationToken token)
    {
        if (request.Subreddit == null || !Regex.IsMatch(request.Subreddit, "^[A-Za-z0-9_]{2,32}$") ||
            request.Sort is not ("new" or "hot" or "top" or "rising" or "controversial") ||
            request.Time is not ("hour" or "day" or "week" or "month" or "year" or "all") ||
            request.Limit is < 1 or > 100 ||
            (request.After != null && !Regex.IsMatch(request.After, "^t3_[a-z0-9]{1,32}$")))
            throw new ArgumentException("Invalid subreddit, sort, time, limit (1–100), or after cursor.");
        var budget = new RequestBudget(4);
        using var json = await FetchJsonAsync($"r/{request.Subreddit}/{request.Sort}?t={request.Time}&limit={request.Limit}&after={request.After}&raw_json=1", budget, token);
        if (!json.RootElement.TryGetObjectProperty("data", out var data) ||
            !data.TryGetObjectProperty("children", out var children) || children.ValueKind != JsonValueKind.Array)
            throw new SourceException("UnexpectedSourcePayload");
        var posts = new Dictionary<string, RedditListingPost>();
        foreach (var child in children.EnumerateArray())
        {
            if (RedditParser.Text(child, "kind") != "t3" || !child.TryGetObjectProperty("data", out var item)) continue;
            var id = ValidateId(RedditParser.Text(item, "id") ?? "");
            posts[id] = new(id, $"https://www.reddit.com/comments/{id}/", RedditParser.Text(item, "title"),
                RedditParser.Text(item, "subreddit"), RedditParser.Number(item, "num_comments"));
        }
        var after = RedditParser.Text(data, "after");
        if (after != null && !Regex.IsMatch(after, "^t3_[a-z0-9]{1,32}$")) throw new SourceException("InvalidSourceCursor");
        return new(posts.Values.Take(request.Limit).ToArray(), after, budget.Used, options.Mode);
    }

    public async Task<string[]> SearchPostsAsync(string query,int limit,CancellationToken token)
    {
        return (await SearchNativePostsAsync(query,limit,token)).Urls;
    }
    public async Task<SocialSearchResult> SearchNativePostsAsync(string query,int limit,CancellationToken token,string sort="relevance",string timeRange="all")
    {
        if(string.IsNullOrWhiteSpace(query)||query.Length>650||limit is <1 or >20||!NativeSearchSpec.Supports("reddit",sort)||!NativeSearchSpec.SupportsTime("reddit",timeRange))throw new ArgumentException("Invalid Reddit search.");
        query=query.Trim();var nativeSort=sort=="recent"?"new":sort;
        using var json=await FetchJsonAsync("search?q="+Uri.EscapeDataString(query)+"&type=link&sort="+nativeSort+"&t="+timeRange+"&limit="+limit+"&raw_json=1",new RequestBudget(3),token,maximumAttempts:3);
        if(!json.RootElement.TryGetObjectProperty("data",out var data)||!data.TryGetObjectProperty("children",out var children)||children.ValueKind!=JsonValueKind.Array)
            throw new SourceException("UnexpectedSourcePayload");
        var hits=new List<NativeSearchHit>();var seen=new HashSet<string>();
        static string? Clip(string? s,int n)=>s==null?null:s[..Math.Min(s.Length,n)];
        foreach(var child in children.EnumerateArray()){
            if(RedditParser.Text(child,"kind")!="t3"||!child.TryGetObjectProperty("data",out var item))continue;
            var id=RedditParser.Text(item,"id");if(id==null||!Regex.IsMatch(id,"^[a-z0-9]{1,32}$")||!seen.Add(id))continue;
            DateTime? published=null;
            if(item.TryGetProperty("created_utc",out var stamp)&&stamp.ValueKind==JsonValueKind.Number&&stamp.TryGetDouble(out var seconds)&&
                double.IsFinite(seconds)&&seconds>=0&&seconds<=253402300799)published=DateTime.UnixEpoch.AddSeconds(seconds);
            hits.Add(new("https://www.reddit.com/comments/"+id+"/",hits.Count+1,Clip(RedditParser.Text(item,"title"),500),
                Clip(RedditParser.Text(item,"selftext"),1000),Clip(RedditParser.Text(item,"subreddit"),100),
                RedditParser.Number(item,"score"),RedditParser.Number(item,"num_comments"),published));
            if(hits.Count>=limit)break;
        }
        return new(hits.Select(h=>h.Url).ToArray(),Hits:hits.ToArray(),Query:query,SearchUrl:NativeSearchSpec.Url("reddit",query,sort,timeRange),
            Ranking:NativeSearchSpec.Ranking("reddit",sort),ObservedUtc:DateTime.UtcNow,TimeRange:timeRange);
    }

    public Task<RedditPage> FetchThreadAsync(string postId, RequestBudget budget, CancellationToken token) =>
        FetchAsync($"comments/{ValidateId(postId)}?limit=100&sort=old&raw_json=1", postId, budget, token);

    public Task<RedditPage> FetchMoreAsync(string postId, IReadOnlyList<PendingItem> items, RequestBudget budget, CancellationToken token)
    {
        ValidateId(postId);
        if (items.Count is < 1 or > 100) throw new ArgumentException("Expansion batch must contain 1 to 100 IDs.");
        foreach (var item in items) ValidateId(item.Id);
        var path = items[0].Kind == "subtree"
            ? $"comments/{postId}?comment={items[0].Id}&limit=100&sort=old&raw_json=1"
            : $"api/morechildren?api_type=json&link_id=t3_{postId}&children={string.Join(',', items.Select(i => i.Id))}&sort=old&raw_json=1";
        return FetchAsync(path, postId, budget, token);
    }

    private async Task<RedditPage> FetchAsync(string path, string postId, RequestBudget budget, CancellationToken token)
    {
        using var json = await FetchJsonAsync(path, budget, token);
        return RedditParser.Parse(json.RootElement, postId, DateTime.UtcNow, options.RetentionHours);
    }

    private async Task<JsonDocument> FetchJsonAsync(string path, RequestBudget budget, CancellationToken token, int maximumAttempts = 4)
    {
        if (!options.IsConfigured) throw new SourceException("RedditAccessNotConfigured");
        await gate.WaitAsync(token);
        try
        {
            for (var attempt = 0; attempt < maximumAttempts; attempt++)
            {
                token.ThrowIfCancellationRequested();
                if (nextAllowed > DateTime.UtcNow) await delay.WaitAsync(nextAllowed - DateTime.UtcNow, token);
                if (!options.IsPublic) { await budget.ValidateAsync(token); await EnsureTokenAsync(token); }
                await budget.TakeAsync(token);
                var queryIndex = path.IndexOf('?');
                var publicPath = path.Insert(queryIndex < 0 ? path.Length : queryIndex, ".json");
                using var request = new HttpRequestMessage(HttpMethod.Get, options.IsPublic
                    ? $"https://www.reddit.com/{publicPath}" : $"https://oauth.reddit.com/{path}");
                if (!options.IsPublic) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
                request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
                request.Headers.TryAddWithoutValidation("User-Agent", options.UserAgent);
                HttpResponseMessage response;
                // Space failed attempts as well as successful requests.
                nextAllowed = DateTime.UtcNow.AddSeconds(60d / options.EffectiveRequestsPerMinute);
                try { response = await http.SendAsync(request, token); }
                catch (HttpRequestException) when (attempt < maximumAttempts - 1)
                { await delay.WaitAsync(TimeSpan.FromSeconds(Math.Pow(2, attempt)), token); continue; }
                catch (TaskCanceledException) when (!token.IsCancellationRequested && attempt < maximumAttempts - 1)
                { await delay.WaitAsync(TimeSpan.FromSeconds(Math.Pow(2, attempt)), token); continue; }
                catch (TaskCanceledException) when (!token.IsCancellationRequested)
                { throw new SourceException("SourceTransportFailure"); }
                using (response)
                {
                    nextAllowed = DateTime.UtcNow.AddSeconds(60d / options.EffectiveRequestsPerMinute);
                    var remaining = Header(response, "X-Ratelimit-Remaining");
                    if (remaining is <= 1 && Header(response, "X-Ratelimit-Reset") is { } reset)
                        nextAllowed = DateTime.UtcNow.AddSeconds(Math.Max(reset, 1));
                    logger.LogInformation("Reddit data request status {Status}; request {RequestNumber}", (int)response.StatusCode, budget.Used);
                    if (!options.IsPublic && response.StatusCode == HttpStatusCode.Unauthorized && attempt == 0)
                    { accessToken = null; continue; }
                    if (response.StatusCode == HttpStatusCode.TooManyRequests || (int)response.StatusCode >= 500)
                    {
                        var wait = response.Headers.RetryAfter?.Delta ??
                            (response.Headers.RetryAfter?.Date is { } date ? date - DateTimeOffset.UtcNow :
                            TimeSpan.FromSeconds(Header(response, "X-Ratelimit-Reset") ?? Math.Pow(2, attempt) + Random.Shared.NextDouble()));
                        var until = DateTime.UtcNow.Add(wait > TimeSpan.Zero ? wait : TimeSpan.FromSeconds(1));
                        if (until > nextAllowed) nextAllowed = until;
                        if (attempt == maximumAttempts - 1)
                            throw new SourceException(response.StatusCode == HttpStatusCode.TooManyRequests ? "SourceRateLimited" : "SourceUnavailable")
                            { RetryAfterUtc = response.StatusCode == HttpStatusCode.TooManyRequests || response.Headers.RetryAfter != null ? nextAllowed : null };
                        continue;
                    }
                    if (options.IsPublic && response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                        throw new SourceException("PublicJsonAccessDenied");
                    if (response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.NotFound)
                        throw new SourceException("ThreadInaccessible");
                    if (!response.IsSuccessStatusCode) throw new SourceException("SourceRequestRejected");
                    JsonDocument json;
                    try { json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(token)); }
                    catch (JsonException) { throw new SourceException("UnexpectedSourcePayload"); }
                    if (json.RootElement.TryGetObjectProperty("error", out var sourceError) &&
                        sourceError.ValueKind == JsonValueKind.Number && sourceError.TryGetInt32(out var code) && code >= 400)
                    { json.Dispose(); throw new SourceException(options.IsPublic && code is 401 or 403 ? "PublicJsonAccessDenied" : "SourcePayloadError"); }
                    if (json.RootElement.TryGetObjectProperty("json", out var apiJson) &&
                        apiJson.TryGetObjectProperty("errors", out var errors) && errors.ValueKind == JsonValueKind.Array && errors.GetArrayLength() > 0)
                    { json.Dispose(); throw new SourceException("SourcePayloadError"); }
                    if (json.RootElement.ValueKind is not (JsonValueKind.Array or JsonValueKind.Object))
                    { json.Dispose(); throw new SourceException("UnexpectedSourcePayload"); }
                    return json;
                }
            }
            throw new SourceException("SourceRetryExhausted");
        }
        finally { gate.Release(); }
    }

    private async Task EnsureTokenAsync(CancellationToken token)
    {
        if (accessToken != null && tokenExpires > DateTime.UtcNow.AddSeconds(30)) return;
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://www.reddit.com/api/v1/access_token");
        request.Headers.Authorization = new("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{options.ClientId}:{options.ClientSecret}")));
        request.Headers.TryAddWithoutValidation("User-Agent", options.UserAgent);
        request.Content = new FormUrlEncodedContent(options.RefreshToken.Length > 0
            ? new Dictionary<string, string> { ["grant_type"] = "refresh_token", ["refresh_token"] = options.RefreshToken }
            : new Dictionary<string, string> { ["grant_type"] = "client_credentials" });
        using var response = await http.SendAsync(request, token);
        if (!response.IsSuccessStatusCode) throw new SourceException("OAuthFailed");
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(token));
        accessToken = RedditParser.Text(json.RootElement, "access_token") ?? throw new SourceException("OAuthTokenMissing");
        tokenExpires = DateTime.UtcNow.AddSeconds(RedditParser.Number(json.RootElement, "expires_in") ?? 3600);
    }
    private static double? Header(HttpResponseMessage response, string name) => response.Headers.TryGetValues(name, out var values) &&
        double.TryParse(values.FirstOrDefault(), NumberStyles.Float, CultureInfo.InvariantCulture, out var value) ? value : null;
    private static string ValidateId(string id) => Regex.IsMatch(id, "^[a-z0-9]{1,32}$") ? id : throw new ArgumentException("Invalid Reddit ID.");
}

internal static class JsonExtensions
{
    internal static bool TryGetObjectProperty(this JsonElement e, string name, out JsonElement value)
    { value = default; return e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out value); }
}

using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Server-owned configuration only. Neither executable paths nor endpoints come from API input.
public sealed class CrawlGatewayOptions
{
    public bool Enabled { get; set; }
    public int FailureThreshold { get; set; } = 2;
    public int CooldownSeconds { get; set; } = 120;
    public List<CrawlGatewayDefinition> Providers { get; set; } = [];
    public void Validate()
    {
        if (FailureThreshold is < 1 or > 10 || CooldownSeconds is < 10 or > 3600 || Providers.Count > 32)
            throw new InvalidOperationException("Invalid CrawlGateways limits.");
        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var p in Providers)
        {
            if (!Regex.IsMatch(p.Id, "^[a-z][a-z0-9-]{0,39}$") || p.Id == "native" || !ids.Add(p.Id) ||
                p.TimeoutSeconds is < 1 or > 50 || p.SearchSources.Concat(p.FetchSources).Any(s => !SocialSearch.Platforms.Contains(s) && s is not ("hackernews" or "reddit-archive")))
                throw new InvalidOperationException("Invalid crawl gateway definition.");
            if (p.Endpoint != null)
            {
                if (!Uri.TryCreate(p.Endpoint, UriKind.Absolute, out var url) || url.Scheme is not ("https" or "http") ||
                    url.UserInfo.Length != 0 || url.Query.Length != 0 || url.Fragment.Length != 0 ||
                    url.Scheme == "http" && !url.IsLoopback && !p.AllowInsecureInternalHttp)
                    throw new InvalidOperationException("Crawl gateway requires HTTPS or explicitly allowed internal HTTP.");
            }
            else if (string.IsNullOrWhiteSpace(p.Executable) || p.Arguments.Length == 0)
                throw new InvalidOperationException("Crawl gateway requires an endpoint or executable and arguments.");
        }
    }
}

public sealed class CrawlGatewayDefinition
{
    public bool PublicDiscovery { get; set; }
    public int SearchPriority { get; set; } = 100;
    public int FetchPriority { get; set; } = 100;
    public string Id { get; set; } = "";
    public string? Endpoint { get; set; }
    public string? ApiKey { get; set; }
    public bool AllowInsecureInternalHttp { get; set; }
    public string Executable { get; set; } = "python";
    public string[] Arguments { get; set; } = [];
    public string[] SearchSources { get; set; } = [];
    public string[] FetchSources { get; set; } = [];
    public int TimeoutSeconds { get; set; } = 40;
}

public sealed record CrawlGatewayRequest(string Operation, string Source, string? PostId = null, string? Cursor = null,
    string? SourceUrl = null, string? Query = null, int Limit = 10, string Sort = "relevance", string TimeRange = "all", double MinIntervalSeconds = 3, int MaxRequests = 6,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    string[]? StatisticsVideoIds = null);
public sealed record CrawlGatewayUsage(int UpstreamRequests, int Limit, string Unit, string Coverage);
public sealed record CrawlGatewayResponse(int SchemaVersion, string Source, string Operation,
    SocialSearchResult? Search = null, SourcePage? Page = null, string? ErrorCode = null, DateTime? RetryAfterUtc = null, bool Complete = false, CrawlGatewayUsage? Usage = null);
public sealed record CrawlGatewayHealth(string Provider, string Source, string Operation, string State,
    long Successes, long Failures, string? LastError, DateTime? RetryAfterUtc, long UpstreamRequests = 0, long UnmeteredCalls = 0);

public interface ICrawlGatewayTransport
{
    Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition provider, CrawlGatewayRequest request, CancellationToken ct);
}

// Bounds apply while reading, before JSON allocation. No shell or redirect following.
public sealed class CrawlGatewayTransport : ICrawlGatewayTransport, IDisposable
{
    private const int MaxChars = 2_000_000;
    private readonly HttpClient http = new(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
        { Timeout = Timeout.InfiniteTimeSpan };
    public async Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition provider, CrawlGatewayRequest request, CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(provider.TimeoutSeconds));
        try
        {
            string output;
            if (provider.Endpoint != null)
            {
                using var message = new HttpRequestMessage(HttpMethod.Post, provider.Endpoint) { Content = JsonContent.Create(request, options: Intelligence.Json) };
                if (!string.IsNullOrWhiteSpace(provider.ApiKey)) message.Headers.Add("X-Api-Key", provider.ApiKey);
                using var response = await http.SendAsync(message, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
                var retry = response.Headers.RetryAfter?.Date?.UtcDateTime;
                if (response.Headers.RetryAfter?.Delta is {} delta) retry = DateTime.UtcNow.AddSeconds(Math.Clamp(delta.TotalSeconds, 1, 86400));
                if (!response.IsSuccessStatusCode)
                    throw new SourceException(response.StatusCode switch {
                        HttpStatusCode.TooManyRequests => "SourceRateLimited", HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => "SourceAccessDenied",
                        HttpStatusCode.NotFound => "GatewayUnavailable", _ => "GatewayTransportFailure"
                    }) { RetryAfterUtc = retry };
                await using var stream = await response.Content.ReadAsStreamAsync(timeout.Token);
                using var reader = new StreamReader(stream, Encoding.UTF8);
                output = await ReadBoundedAsync(reader, MaxChars, timeout.Token);
            }
            else
            {
                var start = new ProcessStartInfo(provider.Executable) { UseShellExecute = false, CreateNoWindow = true,
                    RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
                    StandardInputEncoding = new UTF8Encoding(false), StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
                foreach (var arg in provider.Arguments) start.ArgumentList.Add(arg);
                start.Environment["PYTHONIOENCODING"] = "utf-8";
                using var process = new Process { StartInfo = start };
                try { process.Start(); } catch (System.ComponentModel.Win32Exception) { throw new SourceException("GatewayNotInstalled"); }
                try
                {
                    // Cancel sibling reads too when a stream exceeds its cap, so a noisy child cannot deadlock.
                    async Task<string> ReadAsync(StreamReader reader, int max)
                    { try { return await ReadBoundedAsync(reader, max, timeout.Token); } catch { timeout.Cancel(); throw; } }
                    var stdout = ReadAsync(process.StandardOutput, MaxChars);
                    var stderr = ReadAsync(process.StandardError, 32000);
                    await process.StandardInput.WriteLineAsync(JsonSerializer.Serialize(request, Intelligence.Json).AsMemory(), timeout.Token);
                    process.StandardInput.Close();
                    await Task.WhenAll(stdout, stderr, process.WaitForExitAsync(timeout.Token));
                    output = await stdout;
                    if (process.ExitCode != 0) throw new SourceException("GatewayTransportFailure");
                }
                finally { if (!process.HasExited) process.Kill(entireProcessTree: true); }
            }
            return JsonSerializer.Deserialize<CrawlGatewayResponse>(output, Intelligence.Json) ?? throw new SourceException("GatewayInvalidPayload");
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new SourceException("GatewayTimeout"); }
        catch (JsonException) { throw new SourceException("GatewayInvalidPayload"); }
        catch (HttpRequestException) { throw new SourceException("GatewayTransportFailure"); }
        catch (IOException) { throw new SourceException("GatewayTransportFailure"); }
    }
    private static async Task<string> ReadBoundedAsync(StreamReader reader, int maximum, CancellationToken ct)
    {
        var result = new StringBuilder(); var buffer = new char[4096]; int count;
        while ((count = await reader.ReadAsync(buffer.AsMemory(), ct)) > 0)
        { if (result.Length + count > maximum) throw new SourceException("GatewayPayloadTooLarge"); result.Append(buffer, 0, count); }
        return result.ToString();
    }
    public void Dispose() => http.Dispose();
}

public interface IManagedCrawlProviderSource
{
    IReadOnlyList<CrawlGatewayDefinition> ActiveProviders();
}

public static class CrawlGatewayErrors
{
    // Explicitly exclude permission, budget, lease, cancellation, rate limit, not-found and cursor errors.
    public static bool CanFallback(string? code) => code is "NativeBrowserNotInstalled" or "NativeSearchUnavailable" or "NativeSearchTimeout" or
        "NativeSearchPageUnavailable" or "NativeSearchNoVisibleResults" or "NoSupportedPostUrls" or
        "SourceTransportFailure" or "SourceUnavailable" or "UnexpectedSourcePayload" or "SourceHttp500" or "SourceHttp502" or "SourceHttp503" or "SourceHttp504" or
        "FacebookLayoutChanged" or "FacebookQueryFailed" or "TikTokLayoutChanged" or "TikTokCommentsUnavailable" or
        "ThreadsLayoutChanged" or "ThreadsQueryFailed" or "ThreadsCommentsUnavailable" or "YouTubeLayoutChanged" or "YouTubeSourceError" or
        "GatewayUnsupportedScope" or "GatewayCircuitOpen" or "GatewayUnavailable" or "GatewayTransportFailure" or "GatewayTimeout" or "GatewayNotInstalled" or "GatewayInvalidPayload" or "GatewayPayloadTooLarge" or "GatewayQuotaExhausted";
}

public sealed class CrawlGatewayRouter(CrawlGatewayOptions options, ICrawlGatewayTransport transport, ISourceGovernor? governor = null, TimeProvider? clock = null, ConversationSourceOptions? sourceOptions = null, IManagedCrawlProviderSource? dynamicProviders = null)
{
    private sealed class State
    {
        public readonly SemaphoreSlim Gate = new(1, 1);
        public int ConsecutiveFailures;
        public long Successes, Failures, UpstreamRequests, UnmeteredCalls;
        public string? Error;
        public DateTime? Until;
    }
    private readonly ConcurrentDictionary<(string Provider, string Source, string Operation), State> states = new();
    private DateTime Now => (clock ?? TimeProvider.System).GetUtcNow().UtcDateTime;
    public IEnumerable<CrawlGatewayDefinition> Providers(string source, string operation)
    {
        var managed = dynamicProviders?.ActiveProviders() ?? [];
        var configured = options.Enabled ? options.Providers : [];
        return managed.Concat(configured)
            .Where(p => (operation == "search" ? p.SearchSources : p.FetchSources).Contains(source, StringComparer.Ordinal))
            .OrderBy(p => operation == "search" ? p.SearchPriority : p.FetchPriority);
    }
    public CrawlGatewayHealth[] Health() => states.Select(x => new CrawlGatewayHealth(x.Key.Provider, x.Key.Source, x.Key.Operation,
        x.Value.Until > Now ? "CoolingDown" : x.Value.Successes + x.Value.Failures == 0 ? "Unobserved" : x.Value.Error != null ? "Degraded" : "Ready",
        Interlocked.Read(ref x.Value.Successes), Interlocked.Read(ref x.Value.Failures), x.Value.Error, x.Value.Until,
        Interlocked.Read(ref x.Value.UpstreamRequests),Interlocked.Read(ref x.Value.UnmeteredCalls))).ToArray();
    public async Task<CrawlGatewayResponse> CallAsync(CrawlGatewayDefinition provider, CrawlGatewayRequest request, RequestBudget? budget, CancellationToken ct)
    {
        var publicIndex=request.Operation=="search"&&provider.PublicDiscovery;
        // Search-engine throttles apply to the provider, not to the social platform being indexed.
        var state = states.GetOrAdd((provider.Id, publicIndex?"public-web":request.Source, request.Operation), _ => new());
        if (!(publicIndex?await state.Gate.WaitAsync(TimeSpan.FromSeconds(provider.TimeoutSeconds),ct):await state.Gate.WaitAsync(0, ct))) throw new SourceException("GatewayUnavailable");
        try
        {
            if (state.Until > Now)
            {
                // Cooling down after a terminal error must not turn it into a failover opportunity.
                if (state.Error != null && !CrawlGatewayErrors.CanFallback(state.Error))
                    throw new SourceException(state.Error) { RetryAfterUtc = state.Until };
                throw new SourceException("GatewayCircuitOpen");
            }
            await using var permit = governor == null || publicIndex || !SourceGovernorRules.Sources.Contains(request.Source) ? null : await governor.AcquireAsync(request.Source, ct);
            var allowance=Math.Min(6,budget?.Remaining??6);
            if (budget != null) await budget.TakeAsync(ct);
            permit?.Observe("Unavailable");
            try
            {
                request=request with{MinIntervalSeconds=publicIndex?3:60d/Math.Clamp(sourceOptions?.RequestsPerMinute??20,1,30),MaxRequests=allowance};
                var result = await transport.SendAsync(provider, request, ct);
                if (result.SchemaVersion != 1 || result.Source != request.Source || result.Operation != request.Operation)
                    throw new SourceException("GatewayInvalidPayload");
                if(result.Usage is {} usage)
                {
                    if(usage.UpstreamRequests<0||usage.Limit is <1 or >64||usage.UpstreamRequests>usage.Limit||usage.UpstreamRequests>allowance||usage.Unit!="upstream-http-attempt")throw new SourceException("GatewayInvalidPayload");
                    Interlocked.Add(ref state.UpstreamRequests,usage.UpstreamRequests);
                    if(budget!=null)for(var i=1;i<usage.UpstreamRequests;i++)if(!await budget.TryTakeAsync(ct))break;
                }
                else Interlocked.Increment(ref state.UnmeteredCalls);
                if (result.ErrorCode != null)
                    throw new SourceException(NormalizeError(result.ErrorCode)) { RetryAfterUtc = result.RetryAfterUtc };
                if (request.Operation == "search") ValidateSearch(result.Search, request);
                else
                {
                    ValidatePage(result.Page, request, provider.Id, sourceOptions?.RetentionHours ?? 24);
                    if (!result.Complete && result.Page!.NextCursor == null && result.Page.Warning == null)
                        result = result with { Page = result.Page with { Warning = "GatewayCoverageUnverified" } };
                }
                state.ConsecutiveFailures = 0; state.Until = null; state.Error = null; Interlocked.Increment(ref state.Successes);
                permit?.Observe(request.Operation == "search" && result.Search!.Urls.Length == 0 ? "NoResults" : "Success"); return result;
            }
            catch (SourceException e)
            {
                if (e.Code == "GatewayUnsupportedScope") { permit?.Observe("NoResults"); throw; }
                state.Error = e.Code; Interlocked.Increment(ref state.Failures);
                if (++state.ConsecutiveFailures >= options.FailureThreshold || !CrawlGatewayErrors.CanFallback(e.Code))
                    state.Until = e.RetryAfterUtc > Now ? e.RetryAfterUtc : Now.AddSeconds(options.CooldownSeconds);
                permit?.Observe(e.Code switch { "SourceRateLimited" => "RateLimited", "SourceAccessDenied" => "AccessDenied",
                    "NativeSearchChallenge" => "Challenge", "NativeSearchLoginRequired" => "LoginRequired", "GatewayTimeout" => "Timeout", _ => "Unavailable" }, e.RetryAfterUtc);
                throw;
            }
        }
        finally { state.Gate.Release(); }
    }
    private static string NormalizeError(string error) => error switch {
        "RATE_LIMITED" => "SourceRateLimited", "AUTH_REQUIRED" or "NEED_LOGIN" => "NativeSearchLoginRequired", "PLATFORM_BLOCKED" => "NativeSearchChallenge",
        "NOT_FOUND" => "SourceNotFound", "NEED_SETUP" => "GatewayNotInstalled", "TIMEOUT" => "GatewayTimeout", "QUOTA_EXHAUSTED" => "GatewayQuotaExhausted",
        "REQUEST_BUDGET" => "GatewayRequestBudget", "CURSOR_INVALID" => "InvalidSourceCursor", "CURSOR_CAPACITY" => "GatewayCursorCapacity",
        "UPSTREAM_BROKEN" => "GatewayUnavailable", _ => error is "SourceRateLimited" or "SourceAccessDenied" or "SourceNotFound" or
            "NativeSearchLoginRequired" or "NativeSearchChallenge" or "GatewayInvalidPayload" or "GatewayUnsupportedScope" or "GatewayUnavailable" or
            "GatewayRequestBudget" or "GatewayQuotaExhausted" or "InvalidSourceCursor" or "GatewayCursorCapacity" or "GatewayUnresolvedItems" or "SourceDisabled" ? error : "GatewayUnavailable"
    };
    private static void ValidateSearch(SocialSearchResult? search, CrawlGatewayRequest request)
    {
        if (search?.Urls == null || search.Urls.Length > request.Limit || search.Hits?.Length > 20 || search.TimeRange != request.TimeRange ||
            search.Limitation != null && search.Urls.Length == 0) throw new SourceException(search?.Limitation is {} error ? NormalizeError(error) : "GatewayInvalidPayload");
        foreach (var url in search.Urls)
            try { if (request.Source == "facebook") FacebookUrlInput.Parse(url); else SourceIds.Parse(request.Source, url); }
            catch (ArgumentException) { throw new SourceException("GatewayInvalidPayload"); }
    }
    private static void ValidatePage(SourcePage? page, CrawlGatewayRequest request, string provider, int retentionHours)
    {
        if (page?.Contents == null || page.Contents.Count > 1000 || page.NextCursor?.Length > 100000 ||
            page.Contents.Any(c => c == null) || page.NextCursor != null && page.NextCursor == request.Cursor)
            throw new SourceException("GatewayInvalidPayload");
        var key = SourceIds.PostKey(request.Source, request.PostId!);
        if (request.Cursor == null && !page.Contents.Any(c => c.Kind == "Post" && c.Id == key)) throw new SourceException("GatewayInvalidPayload");
        var ids = new HashSet<string>(); var now = DateTime.UtcNow;
        foreach (var c in page.Contents)
        {
            var commentPrefix = request.Source is "youtube" or "tiktok" ? "c_" : "t1_";
            var tombstone = request.Source == "reddit" && c.Availability is "Deleted" or "Removed";
            if (string.IsNullOrEmpty(c.ExternalId) || c.Source != request.Source || c.PostId != key || c.Kind is not ("Post" or "Comment") ||
                c.Id != $"{request.Source}:{c.ExternalId}" || !ids.Add(c.Id) || c.Id.Length > 128 ||
                c.Kind == "Post" && (c.Id != key || c.ParentId != null) || c.Kind == "Comment" &&
                (!c.ExternalId.StartsWith(commentPrefix, StringComparison.Ordinal) || c.ParentId != key && c.ParentId?.StartsWith(request.Source + ":" + commentPrefix, StringComparison.Ordinal) != true) ||
                c.Body?.Length > 200000 || c.Title?.Length > 1000 || c.Author?.Length > 128 || c.Community?.Length > 128 ||
                c.ParentId?.Length > 128 || c.Permalink?.Length > 2048 ||
                c.ReportedComments < 0 || c.Availability != "Available" && !tombstone || c.ParentId == c.Id ||
                tombstone && (c.Body != null || c.Title != null || c.Author != null || c.Score != null || c.ReportedComments != null))
                throw new SourceException("GatewayInvalidPayload");
            if (c.Kind == "Post" || c.Permalink != null)
                try { var id = SourceIds.Parse(request.Source, c.Permalink ?? ""); if (c.Kind == "Post" && id != request.PostId) throw new ArgumentException(); }
                catch (ArgumentException) { throw new SourceException("GatewayInvalidPayload"); }
            // Raw third-party envelopes can contain tokens. Keep only our provenance; no untrusted filter decisions.
            // Observation freshness includes RawJson. Keep volatile fetch times in the dedicated fields below,
            // otherwise an identical refresh invalidates saved answers and human review every time.
            c.RawJson = tombstone ? null : JsonSerializer.Serialize(new { crawlGateway = new { provider, completenessVerified = false } });
            c.RetrievedUtc = now; c.SourceObservedUtc = now; c.ExpiresUtc = now.AddHours(retentionHours);
            c.Version = 1; c.Topic = null;
            c.ContentHash = RedditParser.Hash(c.Title, c.Body, c.ParentId, c.Author, c.Availability);
            SignalFilter.Apply(c);
        }
    }
}

public sealed class GatewayConversationSource(IConversationSource native, CrawlGatewayRouter router, ConversationSourceOptions options) : IConversationSource
{
    private const string Prefix = "bt-gateway-v1:";
    private sealed record Cursor(string Provider, string Source, string PostId, string? Value);
    public string Name => native.Name;
    public Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken ct) => FetchWithUrlAsync(postId, cursor, null, budget, ct);
    public async Task<SourcePage> FetchWithUrlAsync(string postId, string? cursor, string? sourceUrl, RequestBudget budget, CancellationToken ct)
    {
        if (!options.IsEnabled(Name)) throw new SourceException("SourceDisabled");
        Cursor? pinned = null;
        if (cursor?.StartsWith(Prefix, StringComparison.Ordinal) == true)
        {
            try { pinned = JsonSerializer.Deserialize<Cursor>(cursor[Prefix.Length..]); }
            catch (JsonException) { throw new SourceException("InvalidSourceCursor"); }
            if (pinned == null || pinned.Source != Name || pinned.PostId != postId || pinned.Value == "" || string.IsNullOrEmpty(pinned.Provider)) throw new SourceException("InvalidSourceCursor");
        }
        // Raw legacy cursors always belong to the original adapter. Never hand one to another provider.
        SourceException? last = null;
        var providers = router.Providers(Name, "fetch").Where(p => pinned == null || p.Id == pinned.Provider).ToArray();
        // Use the explicitly configured YouTube Data API for a fresh fetch, avoiding fragile public-page markup.
        var youtubeApi = cursor == null && Name == "youtube"
            ? providers.FirstOrDefault(p => p.Endpoint == CrawlApiVault.ManagedScheme + "youtube-data-api") : null;
        if (youtubeApi != null)
        {
            try
            {
                var result = await router.CallAsync(youtubeApi, new("fetch", Name, postId, null, sourceUrl), budget, ct);
                return Pin(result.Page!, youtubeApi.Id, postId, null);
            }
            catch (SourceException e) when (CrawlGatewayErrors.CanFallback(e.Code) && !(e.RetryAfterUtc > DateTime.UtcNow)) { last = e; }
        }
        if (pinned == null || pinned.Provider == "native")
        {
            try
            {
                var value = pinned == null ? cursor : pinned.Value;
                var page = native is PostDetailsSource details ? await details.FetchWithUrlAsync(postId, value, sourceUrl, budget, ct) :
                    await native.FetchAsync(postId, value, budget, ct);
                return Pin(page, "native", postId, value);
            }
            catch (SourceException e) when (cursor == null && CrawlGatewayErrors.CanFallback(e.Code) && !(e.RetryAfterUtc > DateTime.UtcNow)) { last = e; }
            catch (HttpRequestException) when (cursor == null) { last = new("SourceTransportFailure"); }
            catch (JsonException) when (cursor == null) { last = new("UnexpectedSourcePayload"); }
        }
        foreach (var provider in providers)
        {
            if (provider == youtubeApi) continue;
            try
            {
                var result = await router.CallAsync(provider, new("fetch", Name, postId, pinned?.Value, sourceUrl), budget, ct);
                return Pin(result.Page!, provider.Id, postId, pinned?.Value);
            }
            catch (SourceException e) when (pinned == null && CrawlGatewayErrors.CanFallback(e.Code) && !(e.RetryAfterUtc > DateTime.UtcNow)) { last = e; }
        }
        throw last ?? new SourceException(pinned == null ? "SourceUnavailable" : "GatewayUnavailable");
    }
    private SourcePage Pin(SourcePage page, string provider, string postId, string? start) => page.NextCursor == null && page.Warning == null ? page : page with {
        NextCursor = Prefix + JsonSerializer.Serialize(new Cursor(provider, Name, postId, page.NextCursor ?? start)) };
    // An overflow page must be replayed from its START, including an initial page from a fallback provider.
    public string ReplayCursor(SourcePage page, string postId, string? current)
    {
        if (current != null) return current;
        var provider = "native";
        var raw = page.Contents.FirstOrDefault()?.RawJson;
        if (raw != null)
        {
            using var doc = JsonDocument.Parse(raw);
            if (doc.RootElement.TryGetProperty("crawlGateway", out var provenance)) provider = provenance.GetProperty("provider").GetString()!;
        }
        return Prefix + JsonSerializer.Serialize(new Cursor(provider, Name, postId, null));
    }
}

public sealed class GatewaySocialSearch(ISocialSearch native, CrawlGatewayRouter router) : ISocialSearch, IPublicSocialSearch
{
    public bool CanSearch(string source) => native.CanSearch(source); // Existing source toggles remain authoritative.

    public async Task<SocialSearchResult> EnrichSearchMetadataAsync(string source, SocialSearchResult result, string? priority,
        bool needsPublishedDate, CancellationToken ct)
    {
        if (source != "youtube" || result.Urls.Length == 0 || (priority == null && !needsPublishedDate)) return result;
        var provider = router.Providers(source, "search").FirstOrDefault(p => p.Endpoint == CrawlApiVault.ManagedScheme + "youtube-data-api");
        if (provider == null) return result;
        var hits = (result.Hits ?? []).GroupBy(h => h.Url).ToDictionary(g => g.Key, g => g.First(), StringComparer.Ordinal);
        var ids = result.Urls.Where(url => !hits.TryGetValue(url, out var hit) ||
            (needsPublishedDate && hit.PublishedUtc == null) ||
            (priority == "views" && hit.ViewCount == null) || (priority == "comments" && hit.ReportedComments == null))
            .Select(url => SourceIds.Parse(source, url)).Distinct(StringComparer.Ordinal).Take(20).ToArray();
        if (ids.Length == 0) return result;

        try
        {
            var response = await router.CallAsync(provider, new("search", source, Limit: ids.Length, StatisticsVideoIds: ids), null, ct);
            var statistics = (response.Search?.Hits ?? []).GroupBy(h => SourceIds.Parse(source, h.Url))
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.Ordinal);
            return result with { Hits = result.Urls.Select((url, i) =>
            {
                var hit = hits.GetValueOrDefault(url) ?? new NativeSearchHit(url, i + 1);
                return statistics.TryGetValue(SourceIds.Parse(source, url), out var stats)
                    ? hit with { ViewCount = stats.ViewCount ?? hit.ViewCount, ReportedComments = stats.ReportedComments ?? hit.ReportedComments,
                        PublishedUtc = CollectionPublicationWindow.ValidDate(stats.PublishedUtc, DateTime.UtcNow) ?? hit.PublishedUtc }
                    : hit;
            }).ToArray() };
        }
        catch (Exception e) when (e is SourceException or HttpRequestException or JsonException or ArgumentException)
        {
            return result;
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            return result;
        }
    }
    public async Task<SocialSearchResult> SearchPublicAsync(string source, string question, int limit, CancellationToken ct)
    {
        if(!CanSearch(source))throw new SourceException("SourceDisabled");
        if(string.IsNullOrWhiteSpace(question)||question.Length>650||limit is <1 or >20)throw new ArgumentException("Invalid public discovery scope.");
        SocialSearchResult last=new([],"GatewayNotInstalled");
        foreach(var provider in router.Providers(source,"search").Where(p=>p.PublicDiscovery))
        {
            try
            {
                var response=await router.CallAsync(provider,new("search",source,Query:question,Limit:limit),null,ct);
                var result=response.Search!;
                if(result.Urls.Length==0){last=new([],"NativeSearchNoVisibleResults");continue;}
                return result with{Query=question,ObservedUtc=DateTime.UtcNow,ContextMode="public-web:"+provider.Id,
                    Ranking="gateway-discovery",SearchUrl=null,Limitation="GatewayDiscoveryOnly"};
            }
            catch(SourceException e)
            {
                if(!CrawlGatewayErrors.CanFallback(e.Code)||e.RetryAfterUtc>DateTime.UtcNow)return new([],e.Code){RetryAfterUtc=e.RetryAfterUtc};
                last=new([],e.Code);
            }
        }
        return last;
    }
    public async Task<SocialSearchResult> SearchAsync(string source, string question, int limit, CancellationToken ct, string sort = "relevance", string timeRange = "all")
    {
        SocialSearchResult result;
        try { result = await native.SearchAsync(source, question, limit, ct, sort, timeRange); }
        catch (SourceException e) when (CrawlGatewayErrors.CanFallback(e.Code)) { result = new([], e.Code) { RetryAfterUtc = e.RetryAfterUtc }; }
        catch (HttpRequestException) { result = new([], "SourceTransportFailure"); }
        if (result.Urls.Length != 0 || !CrawlGatewayErrors.CanFallback(result.Limitation) || result.RetryAfterUtc > DateTime.UtcNow) return result;
        foreach (var provider in router.Providers(source, "search"))
        {
            try
            {
                var response = await router.CallAsync(provider, new("search", source, Query: question, Limit: limit, Sort: sort, TimeRange: timeRange), null, ct);
                var search = response.Search!;
                return search with { Query = question, ObservedUtc = DateTime.UtcNow, ContextMode = "gateway:" + provider.Id,
                    Ranking = "gateway-discovery", SearchUrl = null,
                    Hits = search.Urls.Select((url, i) => {
                        var h = search.Hits?.FirstOrDefault(h => h.Url == url);
                        static string? Clip(string? s, int max) => s == null ? null : s[..Math.Min(s.Length, max)];
                        return new NativeSearchHit(url, i + 1, Clip(h?.Title, 500), Clip(h?.Snippet, 1000),
                            ReportedComments: h?.ReportedComments is >= 0 ? h.ReportedComments : null,
                            PublishedUtc: h?.PublishedUtc is {} date && date >= DateTime.UnixEpoch && date <= DateTime.UtcNow ? date : null)
                            { ViewCount = h?.ViewCount is >= 0 ? h.ViewCount : null };
                    }).ToArray() };
            }
            catch (SourceException e)
            {
                if (!CrawlGatewayErrors.CanFallback(e.Code) || e.RetryAfterUtc > DateTime.UtcNow)
                    return new([], e.Code) { RetryAfterUtc = e.RetryAfterUtc };
                result = new([], e.Code);
            }
        }
        return result;
    }
}

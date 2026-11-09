using System.Net;
using System.Text.Json;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class ConversationSourceOptions
{
    public bool ArcticShiftEnabled { get; set; } = true;
    public bool YouTubeEnabled { get; set; } = true;
    public bool HackerNewsEnabled { get; set; } = true;
    public bool TikTokEnabled { get; set; } = true;
    public bool ThreadsEnabled { get; set; } = true;
    public bool FacebookEnabled { get; set; } = true;
    public int RequestsPerMinute { get; set; } = 20;
    public int RetentionHours { get; set; } = 24;
    public bool IsEnabled(string source) => source switch { "reddit-archive" => ArcticShiftEnabled, "youtube" => YouTubeEnabled, "hackernews" => HackerNewsEnabled, "tiktok" => TikTokEnabled, "threads" => ThreadsEnabled, "facebook" => FacebookEnabled, _ => false };
}

// One singleton per host: even discovery and background jobs share the same pacing clock.
public sealed class SourceHttp(HttpClient client, IRedditDelay delay, int requestsPerMinute, ISourceGovernor? governor = null, string? source = null)
{
    private readonly SemaphoreSlim gate = new(1, 1);
    private DateTime nextRequest;

    // Redirects are returned to the resolver, which validates every destination before following.
    // This method shares the client's pacing gate and request accounting; it never auto-retries.
    public async Task<(string Html, Uri? Location)> GetRedirectPageAsync(string url, RequestBudget budget, CancellationToken token)
    {
        await gate.WaitAsync(token);
        try
        {
            var wait = nextRequest - DateTime.UtcNow;
            if (wait > TimeSpan.FromSeconds(30)) throw new SourceException("SourceRateLimited");
            if (wait > TimeSpan.Zero) await delay.WaitAsync(wait, token);
            await using var permit = governor == null ? null : await governor.AcquireAsync(source!, token);
            token.ThrowIfCancellationRequested();
            await budget.TakeAsync(token);
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.UserAgent.ParseAdd("BrandTracker/0.2 (brand-issue-tracker)");
            permit?.Observe("Unavailable");
            using var response = await client.SendAsync(request, token);
            Observe(permit, response);
            nextRequest = DateTime.UtcNow.AddSeconds(60d / Math.Clamp(requestsPerMinute, 1, 30));
            if (response.IsSuccessStatusCode) return (await response.Content.ReadAsStringAsync(token), null);
            if (response.StatusCode is HttpStatusCode.MovedPermanently or HttpStatusCode.Found or HttpStatusCode.SeeOther or HttpStatusCode.TemporaryRedirect or HttpStatusCode.PermanentRedirect && response.Headers.Location != null)
                return ("", response.Headers.Location);
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                var retry = response.Headers.RetryAfter?.Delta ?? response.Headers.RetryAfter?.Date - DateTimeOffset.UtcNow;
                if (retry > TimeSpan.Zero) nextRequest = DateTime.UtcNow.Add(retry.Value);
                throw new SourceException("SourceRateLimited");
            }
            throw new SourceException(response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden ? "SourceAccessDenied" :
                response.StatusCode == HttpStatusCode.NotFound ? "SourceNotFound" : "SourceHttp" + (int)response.StatusCode);
        }
        finally { gate.Release(); }
    }

    public async Task<string> SendAsync(Func<HttpRequestMessage> create, RequestBudget budget, CancellationToken token)
    {
        await gate.WaitAsync(token);
        try
        {
            for (var attempt = 0; ; attempt++)
            {
                var wait = nextRequest - DateTime.UtcNow;
                if (wait > TimeSpan.FromSeconds(30)) throw new SourceException("SourceRateLimited");
                if (wait > TimeSpan.Zero) await delay.WaitAsync(wait, token);
                await using var permit = governor == null ? null : await governor.AcquireAsync(source!, token);
                token.ThrowIfCancellationRequested();
                await budget.TakeAsync(token);
                using var request = create();
                request.Headers.UserAgent.ParseAdd("BrandTracker/0.2 (brand-issue-tracker)");
                permit?.Observe("Unavailable");
                using var response = await client.SendAsync(request, token);
                Observe(permit, response);
                nextRequest = DateTime.UtcNow.AddSeconds(60d / Math.Clamp(requestsPerMinute, 1, 30));
                if (response.IsSuccessStatusCode) return await response.Content.ReadAsStringAsync(token);
                if (response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                    throw new SourceException("SourceAccessDenied");
                if (response.StatusCode == HttpStatusCode.NotFound) throw new SourceException("SourceNotFound");
                var retryable = response.StatusCode == HttpStatusCode.TooManyRequests || (int)response.StatusCode >= 500;
                if (!retryable) throw new SourceException("SourceHttp" + (int)response.StatusCode);
                var retry = response.Headers.RetryAfter?.Delta ?? (response.Headers.RetryAfter?.Date - DateTimeOffset.UtcNow);
                if (response.Headers.TryGetValues("X-RateLimit-Reset", out var values) && double.TryParse(values.FirstOrDefault(),
                    System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var seconds))
                    retry = TimeSpan.FromSeconds(Math.Clamp(seconds, 0, 86400));
                retry ??= TimeSpan.FromSeconds(Math.Pow(2, attempt + 1));
                nextRequest = DateTime.UtcNow.Add(retry.Value > TimeSpan.FromSeconds(3) ? retry.Value : TimeSpan.FromSeconds(3));
                if (attempt >= 2 || retry > TimeSpan.FromSeconds(30))
                    throw new SourceException(response.StatusCode == HttpStatusCode.TooManyRequests ? "SourceRateLimited" : "SourceUnavailable");
            }
        }
        finally { gate.Release(); }
    }

    public async Task<JsonDocument> GetJsonAsync(string url, RequestBudget budget, CancellationToken token)
    {
        var body = await SendAsync(() => new(HttpMethod.Get, url), budget, token);
        if (!body.TrimStart().StartsWith('{')) throw new SourceException("UnexpectedSourcePayload");
        return JsonDocument.Parse(body);
    }

    private static void Observe(SourcePermit? permit, HttpResponseMessage response)
    {
        var retry = response.Headers.RetryAfter?.Date?.UtcDateTime;
        if (response.Headers.RetryAfter?.Delta is {} delta) retry = DateTime.UtcNow.Add(delta);
        permit?.Observe(response.StatusCode == HttpStatusCode.TooManyRequests ? "RateLimited" :
            response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden ? "AccessDenied" :
            response.StatusCode == HttpStatusCode.NotFound ? "NoResults" : response.IsSuccessStatusCode || (int)response.StatusCode is >=300 and <400 ? "Success" : "Unavailable", retry);
    }
}

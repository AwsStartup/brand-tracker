using System.Net;
using System.Text.Json;
using BrandTracker.Application;

namespace BrandTracker.Infrastructure.Connectors;

public sealed class SourceHttp(HttpClient client)
{
    // Public JSON / archive access only. Never reuse an operator/browser session.
    public static HttpClient CreateClient() => new(new HttpClientHandler
    {
        AllowAutoRedirect = false,
        UseCookies = false,
        UseDefaultCredentials = false,
        Credentials = null,
        PreAuthenticate = false
    })
    {
        Timeout = Timeout.InfiniteTimeSpan
    };

    public async Task<JsonDocument> GetAsync(Uri uri, CancellationToken cancellationToken)
    {
        if (uri.Scheme != "https" || !uri.IsDefaultPort || uri.UserInfo.Length != 0
            || !(uri.Host is "www.reddit.com" or "arctic-shift.photon-reddit.com"))
            throw new ArgumentException("Source host is not allowlisted.");
        if (client.DefaultRequestHeaders.Contains("Authorization")
            || client.DefaultRequestHeaders.Contains("Cookie")
            || client.DefaultRequestHeaders.Contains("Proxy-Authorization"))
            throw new SourceException("SourceAuthenticationNotAllowed");
        for (var attempt = 0; attempt < 3; attempt++)
        {
            using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            deadline.CancelAfter(TimeSpan.FromSeconds(15));
            using var request = new HttpRequestMessage(HttpMethod.Get, uri);
            request.Headers.UserAgent.ParseAdd("BrandTracker/0.1 (+https://github.com/AwsStartup/brand-tracker)");
            request.Headers.Accept.ParseAdd("application/json");
            try
            {
                using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, deadline.Token);
                if (response.StatusCode == HttpStatusCode.TooManyRequests)
                {
                    var retry = response.Headers.RetryAfter?.Delta;
                    if (retry is null && response.Headers.RetryAfter?.Date is { } date) retry = date - DateTimeOffset.UtcNow;
                    if (retry is null && response.Headers.TryGetValues("X-RateLimit-Reset", out var values)
                        && double.TryParse(values.FirstOrDefault(), System.Globalization.CultureInfo.InvariantCulture, out var seconds))
                        retry = TimeSpan.FromSeconds(Math.Clamp(seconds, 0, 86400));
                    throw new SourceException("RateLimited", retry is { } delay && delay > TimeSpan.Zero ? delay : TimeSpan.FromMinutes(1));
                }
                if (response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                    throw new SourceException("AccessDenied");
                if ((int)response.StatusCode is >= 300 and < 400) throw new SourceException("RedirectBlocked");
                if (response.StatusCode == HttpStatusCode.NotFound) throw new SourceException("NotFound");
                if ((int)response.StatusCode >= 500)
                {
                    if (attempt == 2) throw new SourceException("SourceUnavailable");
                }
                else
                {
                    if (!response.IsSuccessStatusCode) throw new SourceException("SourceRejectedRequest");
                    if (response.Content.Headers.ContentType?.MediaType is not "application/json")
                        throw new SourceException("ParserChanged");
                    if (response.Content.Headers.ContentLength > IngestionContract.MaxBytes)
                        throw new SourceException("PayloadTooLarge");
                    await using var input = await response.Content.ReadAsStreamAsync(deadline.Token);
                    using var output = new MemoryStream();
                    var buffer = new byte[8192];
                    int read;
                    while ((read = await input.ReadAsync(buffer, deadline.Token)) > 0)
                    {
                        if (output.Length + read > IngestionContract.MaxBytes) throw new SourceException("PayloadTooLarge");
                        output.Write(buffer, 0, read);
                    }
                    try { return JsonDocument.Parse(output.ToArray(), new JsonDocumentOptions { MaxDepth = 64 }); }
                    catch (JsonException) { throw new SourceException("ParserChanged"); }
                }
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                if (attempt == 2) throw new SourceException("SourceTimeout");
            }
            catch (HttpRequestException)
            {
                if (attempt == 2) throw new SourceException("SourceUnavailable");
            }
            await Task.Delay(TimeSpan.FromMilliseconds(200 * (1 << attempt)), cancellationToken);
        }
        throw new SourceException("SourceUnavailable");
    }
}

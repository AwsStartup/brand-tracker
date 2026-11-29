using System.Net;
using System.Text.Json;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record SemanticHealthResult(bool Configured, bool Ready, string State, DateTimeOffset CheckedUtc,
    DateTimeOffset ValidUntilUtc, string Scope = "worker-health-not-index-coverage");

// A bounded, authenticated, non-inference probe. It never sends corpus text or calls paid AI.
public sealed class SemanticHealth(HttpClient http, LocalSemanticOptions options, TimeProvider time) : IDisposable
{
    private readonly SemaphoreSlim gate = new(1, 1);
    private SemanticHealthResult? cached;

    public async Task<SemanticHealthResult> ReadAsync(CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        try
        {
            if (cached is { } previous && previous.ValidUntilUtc > time.GetUtcNow()) return previous;
            var state = options.Enabled ? await ProbeAsync(ct) : "Disabled";
            var now = time.GetUtcNow();
            return cached = new(options.Enabled, state == "Ready", state, now, now.AddSeconds(15));
        }
        finally { gate.Release(); }
    }

    private async Task<string> ProbeAsync(CancellationToken ct)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(2));
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, options.Endpoint.TrimEnd('/') + "/health");
            request.Headers.Add("X-Semantic-Token", options.Token);
            using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, deadline.Token);
            if (response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden) return "Unauthorized";
            if (!response.IsSuccessStatusCode) return "Unavailable";
            if (response.Content.Headers.ContentLength > 4096) return "InvalidResponse";
            using var stream = await response.Content.ReadAsStreamAsync(deadline.Token);
            var bytes = new byte[4097];
            var length = 0;
            while (length < bytes.Length)
            {
                var read = await stream.ReadAsync(bytes.AsMemory(length), deadline.Token);
                if (read == 0) break;
                length += read;
            }
            if (length > 4096) return "InvalidResponse";
            var payload = JsonSerializer.Deserialize<Payload>(bytes.AsSpan(0, length), new JsonSerializerOptions(JsonSerializerDefaults.Web));
            if (payload?.Ready == null || string.IsNullOrEmpty(payload.Model)) return "InvalidResponse";
            if (payload.Model != CorpusSemanticIndex.Model) return "ModelMismatch";
            return payload.Ready.Value ? "Ready" : "Starting";
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return "Timeout"; }
        catch (HttpRequestException) { return "Unavailable"; }
        catch (IOException) { return "Unavailable"; }
        catch (JsonException) { return "InvalidResponse"; }
    }

    private sealed record Payload(bool? Ready, string? Model);
    public void Dispose() { http.Dispose(); gate.Dispose(); }
}

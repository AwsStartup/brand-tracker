using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class JevTriageOptions
{
    public bool Enabled { get; set; }
    public string ApiKey { get; set; } = "";
    public string Model { get; set; } = "jev-1.13.0";
    public double MinConfidence { get; set; } = 0.8;
    public bool Configured => !string.IsNullOrWhiteSpace(ApiKey) && !string.IsNullOrWhiteSpace(Model);
    public void Validate()
    {
        if (!double.IsFinite(MinConfidence) || MinConfidence is < 0 or > 1 || Model.Length is < 1 or > 80 ||
            Model.Any(c => !(char.IsLetterOrDigit(c) || c is '-' or '.')))
            throw new InvalidOperationException("Invalid Jev model or confidence threshold.");
    }
}

public sealed partial class AiProvider
{
    // Replaces only the first classification call. Grounding and exact evidence validation remain unchanged.
    // Contract: https://docs.typesafe.ai/api. No OpenAI/Gemini key is ever sent to this endpoint.
    private async Task<StructuredResponse> JevTriageAsync(ConversationContext context, CancellationToken token, ExtractionObserver? observer)
    {
        var cfg = options.Jev;
        if (!cfg.Configured) throw new AnalysisException("JevUnavailable");
        var state = new { anchor = context.Parts.Single(p => p.Id == context.AnchorId), context.Incomplete,
            background = context.Parts.Where(p => p.Id != context.AnchorId) };
        var criteria = Acts.Keys.ToDictionary(k => k, _ => (string?)null);
        var body = new { model = cfg.Model, state, questions = new { act = new { type = "choice", instructions = TriagePrompt, criteria } } };
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.typesafe.ai/v1/systemone")
        { Content = JsonContent.Create(body) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cfg.ApiKey);
        if (observer != null) await observer.BeforeRequest(token);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromSeconds(options.TimeoutSeconds));
        try
        {
            using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
            if (!response.IsSuccessStatusCode) throw new AnalysisException($"JevHttp{(int)response.StatusCode}");
            await response.Content.LoadIntoBufferAsync(1_000_000, timeout.Token);
            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync(timeout.Token));
            var root = document.RootElement;
            var input = Number(root, "usage", "input_tokens"); var output = Number(root, "usage", "output_tokens");
            if (observer != null) await observer.RecordUsage(input, output, token);
            var answer = root.GetProperty("answers").GetProperty("act");
            var choice = answer.GetProperty("choice").GetString();
            var confidence = answer.GetProperty("confidence").GetDouble();
            var probabilities = answer.GetProperty("probabilities").EnumerateObject().ToDictionary(p => p.Name, p => p.Value.GetDouble());
            if (answer.GetProperty("type").GetString() != "choice" || choice == null || !Acts.ContainsKey(choice) ||
                !double.IsFinite(confidence) || confidence is < 0 or > 1 || probabilities.Count != Acts.Count ||
                probabilities.Any(p => !Acts.ContainsKey(p.Key) || !double.IsFinite(p.Value) || p.Value is < 0 or > 1) ||
                Math.Abs(probabilities.Values.Sum() - 1) > 0.01 || probabilities[choice] + 0.000001 < probabilities.Values.Max())
                throw new AnalysisException("InvalidJevResponse");
            return new(JsonSerializer.Serialize(new Triage(choice), Intelligence.Json), input, output,
                confidence < cfg.MinConfidence ? "JevLowConfidence" : null);
        }
        catch (OperationCanceledException) when (!token.IsCancellationRequested) { throw new AnalysisException("JevTimeout"); }
        catch (HttpRequestException) { throw new AnalysisException("JevTransportFailure"); }
        catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException or ArgumentException or FormatException)
        { throw new AnalysisException("InvalidJevResponse"); }
    }
}

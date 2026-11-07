using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

// Run from repository root. Synthetic fixtures only; no SQL writes, crawls, embeddings or AI judge.
string Arg(string name, string fallback) => Array.IndexOf(args, name) is var i && i >= 0 && i + 1 < args.Length ? args[i + 1] : fallback;
var mode = Arg("--mode", "staged"); var dataset = Arg("--dataset", "evaluation/conversation-it-development-v2.json");
var outputPath = Arg("--output", $"artifacts/evaluation/{mode}-{DateTime.UtcNow:yyyyMMdd-HHmmss}.json");
var maxCalls = int.Parse(Arg("--max-calls", "46"));
if (mode is not ("staged" or "legacy") || maxCalls is < 1 or > 100) throw new ArgumentException("Use --mode staged|legacy and --max-calls 1..100.");
var cases = JsonSerializer.Deserialize<EvalCase[]>(File.ReadAllText(dataset), Intelligence.Json)!;
if (cases.Length is < 1 or > 50 || cases.Select(c => c.Id).Distinct().Count() != cases.Length) throw new ArgumentException("Use 1..50 uniquely named cases.");
if (!args.Contains("--live"))
{
    Console.WriteLine($"Validated {cases.Length} synthetic cases. Add --live to call configured AI. Maximum requests: {maxCalls}. No requests sent."); return;
}
using var config = JsonDocument.Parse(File.ReadAllText(Arg("--config", "backend/src/TopProblem.Api/appsettings.Local.json")));
var options = config.RootElement.GetProperty("Intelligence").Deserialize<IntelligenceOptions>(Intelligence.Json)!;
options.Validate(); if (!options.Ready) throw new InvalidOperationException("AI is not configured in the selected local configuration.");
using var http = new HttpClient(); using var cancellation = new CancellationTokenSource();
Console.CancelKeyPress += (_, e) => { e.Cancel = true; cancellation.Cancel(); };
var provider = new AiProvider(http, options); var calls = 0; long inputTokens = 0, outputTokens = 0; var usageIncomplete = false;
var results = new List<EvalResult>(); var started = DateTime.UtcNow;
var observer = new ExtractionObserver(ct =>
{
    ct.ThrowIfCancellationRequested();
    if (calls >= maxCalls) throw new AnalysisException("EvaluationCallBudget");
    calls++; return Task.CompletedTask;
}, (input, output, _) =>
{
    inputTokens += input ?? 0; outputTokens += output ?? 0; usageIncomplete |= input == null || output == null;
    return Task.CompletedTask;
});
Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outputPath))!);
if (File.Exists(outputPath)) throw new IOException("Output exists; choose a new report path to retain previous evaluation results.");
try
{
    foreach (var sample in cases)
    {
        if (calls + (mode == "staged" ? 2 : 1) > maxCalls) break;
        var now = DateTime.UtcNow;
        var post = new Content { Id = "eval:post", Kind = "Post", PostId = "eval:post", Title = "Developer workflows", Body = "Share your experiences with software tools.", ExpiresUtc = now.AddHours(1) };
        var parent = new Content { Id = "eval:parent", PostId = post.Id, ParentId = post.Id, Body = sample.Parent, ExpiresUtc = now.AddHours(1) };
        var anchor = new Content { Id = "eval:anchor", PostId = post.Id, ParentId = sample.MissingParent || sample.Parent != null ? parent.Id : post.Id, Body = sample.Anchor, ExpiresUtc = now.AddHours(1) };
        var rows = new List<Content> { post, anchor }; if (sample.Parent != null) rows.Add(parent);
        var context = Intelligence.Context(anchor, post, rows.ToDictionary(c => c.Id), now, options.MaxContextChars);
        try
        {
            ExtractionResponse response;
            if (mode == "legacy")
            {
                await observer.BeforeRequest(cancellation.Token);
                response = await provider.ExtractLegacyAsync(context, cancellation.Token);
                await observer.RecordUsage(response.InputTokens, response.OutputTokens, cancellation.Token);
            }
            else response = await provider.ExtractAsync(context, cancellation.Token, observer);
            var errors = new List<string>();
            foreach (var draft in response.Document.Problems)
                try { Intelligence.Validate(draft, context); } catch (AnalysisException e) { errors.Add(e.Message); }
            var review = response.ReviewReason ?? errors.FirstOrDefault();
            var actual = review != null ? "ReviewRequired" : response.Document.Problems.Length == 0 ? "NoProblem" : string.Join(",", response.Document.Problems.Select(p => p.Stance));
            var claims = response.Document.Problems.SelectMany(p => p.Claims).ToArray();
            var missingClaims = sample.ClaimKinds.Where(k => !claims.Any(c => c.Kind == k)).ToArray();
            var unexpectedClaims = sample.AllowedClaimKinds == null ? [] : claims.Select(c => c.Kind)
                .Where(k => !sample.AllowedClaimKinds.Contains(k)).Distinct().ToArray();
            var missingNumbers = sample.Numbers.Where(n => !response.Document.Problems.Any(p => p.Pain.Contains(n, StringComparison.Ordinal) || p.Claims.Any(c => c.Text.Contains(n, StringComparison.Ordinal)))).ToArray();
            var passed = actual == sample.Expected && missingClaims.Length == 0 && missingNumbers.Length == 0 && unexpectedClaims.Length == 0;
            results.Add(new(sample.Id, sample.Language, sample.Expected, actual, passed, review, missingClaims, missingNumbers, response.Document.Problems, unexpectedClaims));
            Console.WriteLine($"{sample.Id}: {actual}; {(passed ? "PASS" : "FAIL")}");
        }
        catch (Exception e) when (e is AnalysisException or OperationCanceledException)
        {
            usageIncomplete = true;
            var error = e is AnalysisException ? e.Message : "Cancelled";
            results.Add(new(sample.Id, sample.Language, sample.Expected, "ProviderFailure", false, error, [], [], []));
            Console.WriteLine($"{sample.Id}: {error}; stopped"); break;
        }
    }
}
finally
{
    var labels = cases.Select(c => c.Expected).Distinct().OrderBy(x => x).ToArray();
    var metrics = labels.Select(label =>
    {
        var tp = results.Count(r => r.Expected == label && r.Actual == label);
        var fp = results.Count(r => r.Expected != label && r.Actual == label);
        var fn = results.Count(r => r.Expected == label && r.Actual != label);
        return new { label, support = results.Count(r => r.Expected == label), tp, fp, fn,
            precision = tp + fp == 0 ? 0 : (double)tp / (tp + fp), recall = tp + fn == 0 ? 0 : (double)tp / (tp + fn),
            f1 = 2 * tp + fp + fn == 0 ? 0 : 2.0 * tp / (2 * tp + fp + fn) };
    }).ToArray();
    var completed = results.Count == cases.Length && results.All(r => r.Actual != "ProviderFailure");
    var report = new { startedUtc = started, finishedUtc = DateTime.UtcNow, mode, pipeline = mode == "staged" ? Intelligence.PromptVersion : "problem-extraction-v3",
        provider = options.Extraction.Provider, model = options.Extraction.Model, revision = options.Extraction.Revision,
        triageProvider = mode == "staged" && options.Jev.Enabled ? "TypeSafe" : options.Extraction.Provider,
        triageModel = mode == "staged" && options.Jev.Enabled ? options.Jev.Model : options.Extraction.Model,
        triageMinConfidence = mode == "staged" && options.Jev.Enabled ? (double?)options.Jev.MinConfidence : null,
        dataset, datasetHash = Intelligence.Hash(File.ReadAllText(dataset)), planned = cases.Length, evaluated = results.Count,
        completed, calls, inputTokens, outputTokens, usageIncomplete, scoringVersion = "labels-and-claim-kinds-v2",
        passed = results.Count(r => r.Passed), macroF1 = completed ? (double?)metrics.Average(m => m.f1) : null, metrics,
        claimKindsCheckedCases = cases.Count(c => c.AllowedClaimKinds != null),
        semanticReview = "Not a human-reviewed factuality score; labels/required and allowed claim kinds/numbers/quote integrity only.", results };
    File.WriteAllText(outputPath, JsonSerializer.Serialize(report, new JsonSerializerOptions(Intelligence.Json) { WriteIndented = true }));
    Console.WriteLine($"Report: {outputPath}; passed={report.passed}/{cases.Length}; calls={calls}; macroF1={report.macroF1:F3}");
    if (!report.completed || report.passed != cases.Length) Environment.ExitCode = 2;
}

internal sealed record EvalCase(string Id, string Language, string Anchor, string? Parent, string Expected, string[] ClaimKinds, string[] Numbers,
    bool MissingParent = false, string[]? AllowedClaimKinds = null);
internal sealed record EvalResult(string Id, string Language, string Expected, string Actual, bool Passed, string? ReviewReason,
    string[] MissingClaims, string[] MissingNumbers, MentionDraft[] Problems, string[]? UnexpectedClaims = null);

using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class LocalSentimentOptions
{
    public bool Enabled { get; set; }
    public bool PersistentIndex { get; set; } = true;
    public bool ClassifyOnDemand { get; set; } = true;
    public bool PreFilterExtraction { get; set; } = true;
    public string Endpoint { get; set; } = "http://127.0.0.1:5192";
    public string Token { get; set; } = "";
    public int BatchSize { get; set; } = 32;
    public int TimeoutSeconds { get; set; } = 25;

    public void Validate()
    {
        if (BatchSize is < 1 or > 64 || TimeoutSeconds is < 1 or > 90 ||
            !Uri.TryCreate(Endpoint, UriKind.Absolute, out var uri) || uri.Scheme != "http" ||
            uri.Host is not ("127.0.0.1" or "[::1]") || uri.AbsolutePath != "/" || uri.Query != "" || uri.UserInfo != "" || uri.Fragment != "" ||
            (Enabled && Token.Length < 32))
        {
            throw new InvalidOperationException("Invalid loopback sentiment service configuration.");
        }
    }
}

public sealed class ContentSentimentAssessment
{
    public string ContentId { get; set; } = "";
    public string Space { get; set; } = "";
    public string DependencyHash { get; set; } = "";
    public string Language { get; set; } = "unknown";
    public string Sentiment { get; set; } = "Unknown";
    public string? BinaryPolarity { get; set; }
    public bool IsPolarized { get; set; }
    public double NegativeScore { get; set; }
    public double PositiveScore { get; set; }
    public double NeutralScore { get; set; }
    public double MaxNegativeScore { get; set; }
    public double MaxPositiveScore { get; set; }
    public double Confidence { get; set; }
    public double PolarityConfidence { get; set; }
    public bool ClauseMixed { get; set; }
    public bool NeedsReview { get; set; }
    public DateTime AssessedUtc { get; set; }
}

public sealed record LocalSentimentItem(string Id, string Text);
public sealed record LocalSentimentPrediction(
    string Id,
    string Language,
    string Sentiment,
    string? BinaryPolarity,
    bool IsPolarized,
    double NegativeScore,
    double PositiveScore,
    double NeutralScore,
    double MaxNegativeScore,
    double MaxPositiveScore,
    double Confidence,
    double PolarityConfidence,
    bool ClauseMixed,
    bool NeedsReview);
public sealed record LocalSentimentBatchResult(string Model, LocalSentimentPrediction[] Results);

public interface ILocalSentimentClassifier
{
    Task<LocalSentimentBatchResult> ClassifyAsync(LocalSentimentItem[] items, CancellationToken ct);
}

public sealed class LocalSentimentClient(HttpClient http, LocalSentimentOptions options) : ILocalSentimentClassifier
{
    private static readonly HashSet<string> AllowedSentiments = new(["Negative", "Positive", "Mixed", "Neutral", "Unknown"], StringComparer.Ordinal);
    private static readonly HashSet<string> AllowedPolarities = new(["Negative", "Positive"], StringComparer.Ordinal);

    public async Task<LocalSentimentBatchResult> ClassifyAsync(LocalSentimentItem[] items, CancellationToken ct)
    {
        if (items.Length is < 1 or > 64)
            throw new ArgumentOutOfRangeException(nameof(items));

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(options.TimeoutSeconds));
        using var request = new HttpRequestMessage(HttpMethod.Post, options.Endpoint.TrimEnd('/') + "/classify");
        request.Headers.Add("X-Sentiment-Token", options.Token);
        request.Content = new StringContent(
            JsonSerializer.Serialize(new { items }, new JsonSerializerOptions(JsonSerializerDefaults.Web)
            {
                Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
            }),
            System.Text.Encoding.UTF8,
            "application/json");

        using var response = await http.SendAsync(request, deadline.Token);
        response.EnsureSuccessStatusCode();
        if (response.Content.Headers.ContentLength > 500_000)
            throw new AnalysisException("LocalSentimentInvalidResponse");

        var result = await response.Content.ReadFromJsonAsync<LocalSentimentBatchResult>(cancellationToken: deadline.Token);
        var requestedIds = items.Select(x => x.Id).ToHashSet(StringComparer.Ordinal);
        if (result == null || result.Model != CorpusSentimentIndex.Model || result.Results == null ||
            result.Results.Length != items.Length ||
            result.Results.Select(r => r?.Id).Distinct(StringComparer.Ordinal).Count() != items.Length ||
            result.Results.Any(r => r == null || !requestedIds.Contains(r.Id) ||
                !AllowedSentiments.Contains(r.Sentiment) ||
                (r.BinaryPolarity != null && !AllowedPolarities.Contains(r.BinaryPolarity)) ||
                !ValidScore(r.NegativeScore) || !ValidScore(r.PositiveScore) || !ValidScore(r.NeutralScore) ||
                !ValidScore(r.MaxNegativeScore) || !ValidScore(r.MaxPositiveScore) ||
                !ValidScore(r.Confidence) || !ValidScore(r.PolarityConfidence)))
        {
            throw new AnalysisException("LocalSentimentInvalidResponse");
        }
        return result;
    }

    private static bool ValidScore(double value) => double.IsFinite(value) && value is >= -0.001 and <= 1.001;
}

public sealed record SentimentIndexBatch(string? Cursor, int Scanned, int Updated);

public sealed class CorpusSentimentIndex(ProblemDbContext db, ILocalSentimentClassifier classifier, LocalSentimentOptions options)
{
    public const string Model = "5CD-AI/Vietnamese-Sentiment-visobert+cardiffnlp/twitter-roberta-base-sentiment-latest/int8-polarity-v1";
    public const string Space = Model + "/vi-social-v1";

    public bool Enabled => options.Enabled;

    public static string Stamp(Content c) => ContentRevisions.Evidence(c);

    public static string InputText(Content c)
    {
        var raw = ((c.Title ?? "") + "\n" + (c.Body ?? "")).Trim();
        var normalized = VietnameseText.Normalize(raw).Text;
        return Clip(normalized, 2400);
    }

    private static string Clip(string text, int max)
    {
        if (text.Length <= max) return text;
        var len = char.IsHighSurrogate(text[max - 1]) ? max - 1 : max;
        return text[..len];
    }

    public async Task<SentimentIndexBatch> SyncBatchAsync(string? cursor, int size, CancellationToken ct)
    {
        if (size is < 1 or > 64) throw new ArgumentOutOfRangeException(nameof(size));
        var now = DateTime.UtcNow;
        await db.Set<ContentSentimentAssessment>()
            .Where(a => !db.Contents.Any(c => c.Id == a.ContentId && c.Availability == "Available" && c.ExpiresUtc > now))
            .ExecuteDeleteAsync(ct);

        var scope = db.Contents.AsNoTracking().Where(c =>
            c.Availability == "Available" && c.ExpiresUtc > now &&
            (c.Kind == "Post" || c.Kind == "Comment") &&
            c.FilterDecision == "Keep" &&
            (c.Title != null || c.Body != null));
        if (cursor != null) scope = scope.Where(c => string.Compare(c.Id, cursor) > 0);

        var rows = await scope.OrderBy(c => c.Id).Take(size).ToArrayAsync(ct);
        if (rows.Length == 0) return new(null, 0, 0);

        var ids = rows.Select(c => c.Id).ToArray();
        var existing = await db.Set<ContentSentimentAssessment>()
            .Where(a => a.Space == Space && ids.Contains(a.ContentId))
            .ToDictionaryAsync(a => a.ContentId, StringComparer.Ordinal, ct);

        var pending = rows.Where(r => !existing.TryGetValue(r.Id, out var cur) || cur.DependencyHash != Stamp(r)).ToArray();
        if (pending.Length > 0)
        {
            var items = pending.Select(r => new LocalSentimentItem(r.Id, InputText(r))).Where(x => x.Text.Length > 0).ToArray();
            if (items.Length > 0)
            {
                var classified = await classifier.ClassifyAsync(items, ct);
                var byId = pending.ToDictionary(r => r.Id, StringComparer.Ordinal);
                foreach (var pred in classified.Results)
                {
                    var row = byId[pred.Id];
                    if (!existing.TryGetValue(row.Id, out var entity))
                    {
                        entity = new ContentSentimentAssessment { ContentId = row.Id, Space = Space };
                        db.Set<ContentSentimentAssessment>().Add(entity);
                    }
                    Apply(entity, Stamp(row), pred);
                }
                await db.SaveChangesAsync(ct);
                return new(rows.Length < size ? null : rows[^1].Id, rows.Length, classified.Results.Length);
            }
        }
        return new(rows.Length < size ? null : rows[^1].Id, rows.Length, 0);
    }

    public async Task<Dictionary<string, LocalSentimentHint>> ReadOrClassifyAsync(IEnumerable<Content> comments, CancellationToken ct)
    {
        var eligible = comments.Where(c => c.Kind == "Comment" && c.Availability == "Available" && !string.IsNullOrWhiteSpace(c.Body))
            .DistinctBy(c => c.Id)
            .ToArray();
        if (eligible.Length == 0) return new(StringComparer.Ordinal);

        var ids = eligible.Select(c => c.Id).ToArray();
        var stamps = eligible.ToDictionary(c => c.Id, Stamp, StringComparer.Ordinal);
        var stored = await db.Set<ContentSentimentAssessment>().AsNoTracking()
            .Where(a => a.Space == Space && ids.Contains(a.ContentId))
            .ToArrayAsync(ct);

        var hints = new Dictionary<string, LocalSentimentHint>(StringComparer.Ordinal);
        foreach (var row in stored)
        {
            if (stamps.TryGetValue(row.ContentId, out var expected) && row.DependencyHash == expected)
                hints[row.ContentId] = ToHint(row);
        }

        if (options.Enabled && options.ClassifyOnDemand)
        {
            var missing = eligible.Where(c => !hints.ContainsKey(c.Id) && SignalFilter.Evaluate(c).Decision == "Keep")
                .Take(Math.Min(128, options.BatchSize * 4))
                .ToArray();
            foreach (var chunk in missing.Chunk(Math.Clamp(options.BatchSize, 1, 64)))
            {
                var reqItems = chunk.Select(c => new LocalSentimentItem(c.Id, InputText(c))).Where(i => i.Text.Length > 0).ToArray();
                if (reqItems.Length == 0) continue;
                try
                {
                    var batch = await classifier.ClassifyAsync(reqItems, ct);
                    foreach (var pred in batch.Results)
                    {
                        hints[pred.Id] = new LocalSentimentHint(
                            pred.Sentiment,
                            pred.BinaryPolarity,
                            Clamp01(pred.NegativeScore),
                            Clamp01(pred.PositiveScore),
                            Clamp01(pred.MaxNegativeScore),
                            Clamp01(pred.Confidence),
                            pred.ClauseMixed,
                            pred.NeedsReview);
                    }
                }
                catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException or JsonException or AnalysisException)
                {
                    if (ct.IsCancellationRequested) throw;
                    break; // Degrade gracefully to heuristic cues without failing the request.
                }
            }
        }
        return hints;
    }

    public static LocalSentimentHint ToHint(ContentSentimentAssessment a) => new(
        a.Sentiment, a.BinaryPolarity, a.NegativeScore, a.PositiveScore, a.MaxNegativeScore, a.Confidence, a.ClauseMixed, a.NeedsReview);

    private static void Apply(ContentSentimentAssessment entity, string stamp, LocalSentimentPrediction p)
    {
        entity.DependencyHash = stamp;
        entity.Language = p.Language.Length <= 16 ? p.Language : p.Language[..16];
        entity.Sentiment = p.Sentiment;
        entity.BinaryPolarity = p.BinaryPolarity;
        entity.IsPolarized = p.IsPolarized;
        entity.NegativeScore = Clamp01(p.NegativeScore);
        entity.PositiveScore = Clamp01(p.PositiveScore);
        entity.NeutralScore = Clamp01(p.NeutralScore);
        entity.MaxNegativeScore = Clamp01(p.MaxNegativeScore);
        entity.MaxPositiveScore = Clamp01(p.MaxPositiveScore);
        entity.Confidence = Clamp01(p.Confidence);
        entity.PolarityConfidence = Clamp01(p.PolarityConfidence);
        entity.ClauseMixed = p.ClauseMixed;
        entity.NeedsReview = p.NeedsReview;
        entity.AssessedUtc = DateTime.UtcNow;
    }

    private static double Clamp01(double value) => Math.Clamp(value, 0d, 1d);
}

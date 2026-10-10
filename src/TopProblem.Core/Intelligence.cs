using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace TopProblem.Core;

public sealed class AnalysisRun
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string PostId { get; set; } = "";
    public string IdempotencyKey { get; set; } = "";
    public string RequestHash { get; set; } = "";
    public string ContextHash { get; set; } = "";
    public string State { get; set; } = "Queued";
    public string Provider { get; set; } = "";
    public string Model { get; set; } = "";
    public string EmbeddingSpace { get; set; } = "";
    public string PipelineVersion { get; set; } = Intelligence.Version;
    public int MaxUnits { get; set; }
    public int Observed { get; set; }
    public int Eligible { get; set; }
    public int Selected { get; set; }
    public int Processed { get; set; }
    public int Reused { get; set; }
    public int Rejected { get; set; }
    public int ProviderCalls { get; set; }
    public int EmbeddingCalls { get; set; }
    public long InputTokens { get; set; }
    public long OutputTokens { get; set; }
    public bool UsageIncomplete { get; set; }
    public bool CancelRequested { get; set; }
    public string? ErrorCode { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime? LeaseUntilUtc { get; set; }
}

public sealed class AnalysisUnit
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RunId { get; set; }
    public string AnchorId { get; set; } = "";
    public string ContextHash { get; set; } = "";
    public string DependenciesJson { get; set; } = "[]";
    public bool ContextIncomplete { get; set; }
    public string State { get; set; } = "Pending";
    public string? ErrorCode { get; set; }
}

public sealed class ProblemMention
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UnitId { get; set; }
    public string Pain { get; set; } = "";
    public string Category { get; set; } = "Other";
    public string? Industry { get; set; }
    public string? Audience { get; set; }
    public string? Job { get; set; }
    public string Stance { get; set; } = "Unknown";
    public string Sentiment { get; set; } = "Unknown";
    public bool? SelfReported { get; set; }
    public string ClaimsJson { get; set; } = "[]";
    public string EvidenceJson { get; set; } = "[]";
}

public sealed class MentionEmbedding
{
    public Guid MentionId { get; set; }
    public string Space { get; set; } = "";
    public int Dimensions { get; set; }
    public byte[] Vector { get; set; } = [];
}

public sealed record ContentDependency(string Id, int Version, string Hash);
public sealed record ContextPart(string Id, int Version, string? Title, string? Body, string? ParentId = null);
public sealed record ConversationContext(string AnchorId, string Hash, ContextPart[] Parts, ContentDependency[] Dependencies, bool Incomplete,
    bool AnchorTruncated = false);
public sealed record QuoteDraft(string ContentId, string Field, string Quote);
public sealed record ClaimDraft(string Kind, string Text, QuoteDraft[] Evidence);
public sealed record MentionDraft(string Pain, string Category, string? Industry, string? Audience, string? Job,
    string Stance, string Sentiment, bool? SelfReported, QuoteDraft[] Evidence, ClaimDraft[] Claims);
public sealed record ExtractionDocument(MentionDraft[] Problems);
public sealed record EvidenceSpan(string ContentId, int Version, string Field, int Start, int Length);
public sealed record VerifiedClaim(string Kind, string Text, EvidenceSpan[] Evidence);
public sealed record ExtractionResponse(ExtractionDocument Document, long? InputTokens, long? OutputTokens, string? ReviewReason = null);
public sealed record ExtractionObserver(Func<CancellationToken, Task> BeforeRequest,
    Func<long?, long?, CancellationToken, Task> RecordUsage);
public interface IProblemExtractor
{
    Task<ExtractionResponse> ExtractAsync(ConversationContext context, CancellationToken token);
    async Task<ExtractionResponse> ExtractAsync(ConversationContext context, CancellationToken token, ExtractionObserver observer)
    {
        await observer.BeforeRequest(token);
        var result = await ExtractAsync(context, token);
        await observer.RecordUsage(result.InputTokens, result.OutputTokens, token);
        return result;
    }
}
public interface IEmbeddingProvider
{
    Task<float[]> EmbedAsync(string text, bool query, CancellationToken token);
}
public sealed class AnalysisException(string code) : Exception(code);

public static class Intelligence
{
    public const string Version = "thread-intelligence-v1";
    public const string PromptVersion = "problem-extraction-v9-extractive";
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    { UnmappedMemberHandling = System.Text.Json.Serialization.JsonUnmappedMemberHandling.Disallow };
    public static readonly string[] Categories = ["Cost", "Performance", "Reliability", "Availability", "Privacy", "UX", "Safety", "Workflow", "Other"];
    public static readonly string[] Stances = ["ReportsProblem", "Agrees", "Contradicts", "SuggestsSolution", "Asks", "Unknown"];
    public static readonly string[] Sentiments = ["Negative", "Neutral", "Positive", "Mixed", "Unknown"];
    public static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
    public static bool Available(Content c, DateTime now) => c.Availability == "Available" && c.ExpiresUtc > now;
    // Include relations and presentation metadata: changes to authors/time must not leave stale metrics.
    public static string Revision(Content c) => Hash(JsonSerializer.Serialize(new { c.Id, c.Version, c.Title, c.Body,
        c.ParentId, c.PostId, c.Author, c.CreatedUtc, c.Permalink, c.Source, c.Availability, c.Score, c.RawJson }, Json));
    public static string ThreadHash(IEnumerable<Content> rows, DateTime now, bool legacyRevision = false) => Hash(string.Join('\n', rows
        .Where(c => Available(c, now)).OrderBy(c => c.Id, StringComparer.Ordinal)
        .Select(c => legacyRevision ? Revision(c) : ContentRevisions.Evidence(c))));
    public static bool Eligible(Content c) => !string.IsNullOrWhiteSpace(c.Title + c.Body) &&
        SignalFilter.Evaluate(c).Decision is not ("Purge" or "SkipAnalysis" or "ContextOnly");

    public static ConversationContext Context(Content anchor, Content post, IReadOnlyDictionary<string, Content> rows,
        DateTime now, int maxChars = 16000, bool legacyRevision = false)
    {
        var parts = new List<ContextPart>(); var dependencies = new List<ContentDependency>();
        var seen = new HashSet<string>(StringComparer.Ordinal); var incomplete = false; var anchorTruncated = false; var remaining = maxChars;
        void Add(Content c)
        {
            if (!seen.Add(c.Id)) return;
            if (!Available(c, now)) { incomplete = true; return; }
            dependencies.Add(new(c.Id, c.Version, legacyRevision ? Revision(c) : ContentRevisions.Evidence(c)));
            string? Clip(string? text)
            {
                if (text == null) return null;
                var n = Math.Min(text.Length, remaining);
                if (n > 0 && n < text.Length && char.IsHighSurrogate(text[n - 1])) n--;
                remaining -= n;
                if (n < text.Length) { incomplete = true; if (c.Id == anchor.Id) anchorTruncated = true; }
                return text[..n];
            }
            parts.Add(new(c.Id, c.Version, Clip(c.Title), Clip(c.Body), c.ParentId));
        }
        Add(anchor);
        var current = anchor; var path = new HashSet<string>(StringComparer.Ordinal) { anchor.Id };
        for (var depth = 0; current.Id != post.Id; depth++)
        {
            if (depth == 6 || current.ParentId == null || !rows.TryGetValue(current.ParentId, out var parent) || !path.Add(parent.Id))
            { incomplete = true; break; }
            Add(parent); current = parent;
        }
        Add(post);
        return new(anchor.Id, Hash(JsonSerializer.Serialize(new { parts, dependencies, incomplete }, Json)),
            parts.ToArray(), dependencies.ToArray(), incomplete, anchorTruncated);
    }

    public static ProblemMention Validate(MentionDraft draft, ConversationContext context)
    {
        static bool Short(string? x, int n) => x == null || x.Length <= n;
        if (string.IsNullOrWhiteSpace(draft.Pain) || !Short(draft.Pain, 700) || !Categories.Contains(draft.Category) ||
            !Stances.Contains(draft.Stance) || !Sentiments.Contains(draft.Sentiment) || !Short(draft.Industry, 160) ||
            !Short(draft.Audience, 300) || !Short(draft.Job, 500) || draft.Claims == null || draft.Claims.Length > 6)
            throw new AnalysisException("InvalidExtraction");
        EvidenceSpan[] Spans(QuoteDraft[] quotes)
        {
            if (quotes == null || quotes.Length is < 1 or > 8) throw new AnalysisException("InvalidEvidence");
            return quotes.Select(q =>
            {
                if (q == null || string.IsNullOrWhiteSpace(q.Quote) || q.Quote.Length > 2000) throw new AnalysisException("InvalidEvidence");
                var part = context.Parts.SingleOrDefault(p => p.Id == q.ContentId);
                var text = q.Field == "title" ? part?.Title : q.Field == "body" ? part?.Body : null;
                var start = text?.IndexOf(q.Quote, StringComparison.Ordinal) ?? -1;
                if (part == null || start < 0) throw new AnalysisException("InvalidEvidence");
                return new EvidenceSpan(part.Id, part.Version, q.Field, start, q.Quote.Length);
            }).Distinct().ToArray();
        }
        var evidence = Spans(draft.Evidence);
        if (!evidence.Any(e => e.ContentId == context.AnchorId)) throw new AnalysisException("AnchorEvidenceRequired");
        var anchor = context.Parts.Single(p => p.Id == context.AnchorId);
        if ((anchor.Body ?? anchor.Title ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length < 5 &&
            (context.Incomplete || anchor.ParentId == null || !evidence.Any(e => e.ContentId == anchor.ParentId))) throw new AnalysisException("ParentEvidenceRequired");
        var claims = draft.Claims.Select(c =>
        {
            if (c == null || c.Kind is not ("Need" or "Solution" or "Impact" or "Entity") || string.IsNullOrWhiteSpace(c.Text) || c.Text.Length > 800)
                throw new AnalysisException("InvalidExtraction");
            return new VerifiedClaim(c.Kind, c.Text, Spans(c.Evidence));
        }).ToArray();
        return new() { Pain = draft.Pain, Category = draft.Category, Industry = draft.Industry, Audience = draft.Audience,
            Job = draft.Job, Stance = draft.Stance, Sentiment = draft.Sentiment, SelfReported = draft.SelfReported,
            EvidenceJson = JsonSerializer.Serialize(evidence, Json), ClaimsJson = JsonSerializer.Serialize(claims, Json) };
    }
}

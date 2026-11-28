using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record FunnelLayerMetrics(
    int ObservedComments,
    int PassedHygiene,
    int SkippedHygieneNoise,
    int BrandExcluded,
    int BrandAmbiguous,
    int LocalSentimentEnriched,
    int SemanticNearDuplicates,
    int SkippedPurePraise);

/// <summary>
/// Multi-layer pre-AI filtering cascade (Hygiene -> Brand Identity -> Local Sentiment -> E5 Near-Dedup -> Cost Gate).
/// </summary>
public static class PreAiFilterPipeline
{
    public const double NearDuplicateCosineThreshold = 0.93;

    public static async Task<Dictionary<string, string>> SemanticDuplicateGroupsAsync(
        ProblemDbContext db,
        Content post,
        IReadOnlyCollection<Content> comments,
        CancellationToken ct,
        AnalysisPipelinePolicy? pipelinePolicy = null)
    {
        var policy = pipelinePolicy ?? AnalysisPipelinePolicy.Default;
        var result = new Dictionary<string, string>(StringComparer.Ordinal);
        if (!policy.SemanticDedupeEnabled || comments.Count < 2 || comments.Count > 1000) return result;
        var threshold = policy.SemanticDedupeCosineThreshold;

        var ids = comments.Select(c => c.Id).ToArray();
        var entries = await db.Set<CorpusEmbedding>().AsNoTracking()
            .Where(e => e.Space == CorpusSemanticIndex.Space && ids.Contains(e.ContentId))
            .ToArrayAsync(ct);
        if (entries.Length < 2) return result;

        var vectors = new List<(string Id, float[] Vec)>(entries.Length);
        foreach (var entry in entries.OrderBy(e => e.ContentId, StringComparer.Ordinal))
        {
            try
            {
                var parsed = JsonSerializer.Deserialize<float[][]>(entry.Vectors);
                if (parsed is { Length: > 0 } && parsed[0] is { Length: 384 } v && v.All(float.IsFinite))
                    vectors.Add((entry.ContentId, v));
            }
            catch (JsonException) { }
        }

        // Greedy canonical leader clustering for near-duplicate seeding/copypasta comments.
        var leaders = new List<(string GroupKey, float[] Vec)>();
        foreach (var (id, vec) in vectors)
        {
            string? assigned = null;
            foreach (var leader in leaders)
            {
                double dot = 0;
                for (var i = 0; i < 384; i++) dot += vec[i] * leader.Vec[i];
                if (dot >= threshold)
                {
                    assigned = leader.GroupKey;
                    break;
                }
            }
            if (assigned == null)
            {
                assigned = "sem-" + Intelligence.Hash(post.Id + ":" + id)[..12];
                leaders.Add((assigned, vec));
            }
            result[id] = assigned;
        }

        var groupCounts = result.Values.GroupBy(v => v, StringComparer.Ordinal)
            .Where(g => g.Count() > 1)
            .Select(g => g.Key)
            .ToHashSet(StringComparer.Ordinal);
        return result.Where(kv => groupCounts.Contains(kv.Value)).ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal);
    }

    public static async Task<BrandIdentityDefinition?> ResolveApprovedBrandProfileAsync(
        ProblemDbContext db,
        string? focus,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(focus) || db.ContentActorId == null) return null;
        var target = BrandIdentityRules.Normalize(focus);
        if (target.Length == 0) return null;

        var actor = db.ContentActorId.Value;
        var profiles = await db.Set<BrandIdentityProfile>().AsNoTracking()
            .Where(p => p.UserId == actor)
            .ToArrayAsync(ct);

        foreach (var row in profiles)
        {
            try
            {
                var def = JsonSerializer.Deserialize<BrandIdentityDefinition>(row.DefinitionJson, Intelligence.Json);
                if (def == null || def.ReviewStatus != "Approved") continue;
                var validated = BrandIdentityRules.Validate(def);
                if (BrandIdentityRules.Normalize(validated.CanonicalName) == target ||
                    validated.Aliases.Any(a => a.Status == "Approved" && BrandIdentityRules.Normalize(a.Value) == target))
                {
                    return validated;
                }
            }
            catch { }
        }
        return null;
    }

    public static Content[] FilterByBrandIdentity(
        BrandIdentityDefinition? profile,
        Content post,
        Content[] comments,
        out int excludedCount,
        out HashSet<string> ambiguousIds,
        AnalysisPipelinePolicy? pipelinePolicy = null)
    {
        var policy = pipelinePolicy ?? AnalysisPipelinePolicy.Default;
        excludedCount = 0;
        ambiguousIds = new HashSet<string>(StringComparer.Ordinal);
        if (!policy.EnforceApprovedBrandProfile || profile == null || comments.Length == 0) return comments;

        var byId = comments.Append(post).DistinctBy(c => c.Id).ToDictionary(c => c.Id, StringComparer.Ordinal);
        var postText = ((post.Title ?? "") + "\n" + (post.Body ?? "")).Trim();
        var kept = new List<Content>(comments.Length);

        foreach (var c in comments)
        {
            var parent = c.ParentId != null && byId.TryGetValue(c.ParentId, out var p) ? p : post;
            var parentText = parent.Id == post.Id
                ? postText
                : ((parent.Title ?? "") + "\n" + (parent.Body ?? "") + "\n" + postText).Trim();

            var decision = BrandIdentityRules.Match(
                profile,
                c.Body ?? "",
                c.Permalink,
                parentText,
                parent.Permalink);

            // Drop comments that explicitly match configured exclusions without confirming target brand.
            if (decision.Status == "Unrelated" && decision.ExclusionMatches.Length > 0)
            {
                excludedCount++;
                continue;
            }
            if (decision.Status == "Ambiguous" || decision.MultipleTargets)
            {
                if (!policy.RetainAmbiguousBrandMentions)
                {
                    excludedCount++;
                    continue;
                }
                ambiguousIds.Add(c.Id);
            }

            kept.Add(c);
        }
        return kept.ToArray();
    }

    public static IReadOnlyDictionary<string, LocalSentimentHint>? ApplySentimentPolicy(
        IReadOnlyDictionary<string, LocalSentimentHint>? rawHints,
        AnalysisPipelinePolicy? pipelinePolicy)
    {
        var policy = pipelinePolicy ?? AnalysisPipelinePolicy.Default;
        if (!policy.LocalSentimentEnabled || rawHints == null || rawHints.Count == 0)
            return policy.LocalSentimentEnabled ? rawHints : null;
        if (policy.IsDefault) return rawHints;

        var adjusted = new Dictionary<string, LocalSentimentHint>(rawHints.Count, StringComparer.Ordinal);
        foreach (var (id, h) in rawHints)
        {
            var margin = Math.Abs(h.PositiveScore - h.NegativeScore);
            var clauseMixed = policy.ClauseMixedSplittingEnabled && h.ClauseMixed;
            string sentiment;
            string? binaryPolarity;
            bool needsReview;

            if (clauseMixed)
            {
                sentiment = "Mixed";
                binaryPolarity = h.MaxNegativeScore >= h.PositiveScore ? "Negative" : "Positive";
                needsReview = true;
            }
            else if (margin < policy.PolarityDeadzoneMargin || h.Confidence < policy.MinPolarizedConfidence)
            {
                sentiment = h.Sentiment == "Unknown" ? "Unknown" : "Neutral";
                binaryPolarity = null;
                needsReview = h.NeedsReview || margin < policy.PolarityDeadzoneMargin;
            }
            else
            {
                var isNeg = h.NegativeScore >= h.PositiveScore;
                sentiment = isNeg ? "Negative" : "Positive";
                binaryPolarity = sentiment;
                needsReview = h.Confidence < Math.Min(0.95, policy.MinPolarizedConfidence + 0.12);
            }

            adjusted[id] = h with
            {
                Sentiment = sentiment,
                BinaryPolarity = binaryPolarity,
                ClauseMixed = clauseMixed,
                NeedsReview = needsReview
            };
        }
        return adjusted;
    }

    /// <summary>
    /// Determines whether a selected comment can bypass paid problem-extraction LLM calls
    /// because the local model confidently classified it as pure positive/neutral with zero pain/request/counter cues.
    /// </summary>
    public static bool ShouldSkipProblemExtraction(Content comment, LocalSentimentHint? sentiment, AnalysisPipelinePolicy? pipelinePolicy = null)
    {
        var policy = pipelinePolicy ?? AnalysisPipelinePolicy.Default;
        if (!policy.SkipPurePraiseInExtraction || comment.Kind == "Post" || sentiment == null) return false;
        var view = VietnameseText.Normalize(comment.Body);
        var cues = VietnameseSignals.Analyze(view.Text);
        if (cues.Pain || cues.Attempt || cues.Counter || cues.Question || cues.Impact || cues.Agreement || cues.Quoted)
            return false;

        // Pure high-confidence praise without any complaint/workaround/counter-evidence cue has no problem to extract.
        if (sentiment.Sentiment == "Positive" && !sentiment.ClauseMixed && !sentiment.NeedsReview &&
            sentiment.Confidence >= policy.PraiseSkipMinConfidence && sentiment.MaxNegativeScore < 0.18)
        {
            return true;
        }
        return false;
    }
}

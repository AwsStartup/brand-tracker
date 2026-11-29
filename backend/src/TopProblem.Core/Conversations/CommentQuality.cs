using System.Text;
using System.Text.RegularExpressions;

namespace TopProblem.Core;

// Selection hints, NOT truth probabilities, validated labels, or a person/bot detector.
public sealed record LocalSentimentHint(string Sentiment, string? BinaryPolarity, double NegativeScore,
    double PositiveScore, double MaxNegativeScore, double Confidence, bool ClauseMixed, bool NeedsReview);

public sealed record CommentAssessment(string ContentId, string BranchId, string? AuthorKey,
    int Priority, string Value, string Sentiment, string Authenticity, string[] Roles,
    int Specificity, int Experience, int Reasoning, int Actionability, bool ContextComplete,
    string[] Ancestors, int ReplyCount, long? EngagementCount, double? EngagementPercentile,
    string DuplicateGroup, int DuplicateCount, string[] Reasons,
    string Method = CommentQuality.Version, double? Confidence = null,
    string? BinaryPolarity = null, double? NegativeScore = null, double? PositiveScore = null, bool? NeedsReview = null);
public sealed record CommentQualityReport(string PostId, string Version, int Observed, int Assessable,
    int ContextMissing, int RepeatedComments, int ConcreteCandidates, CommentAssessment[] Comments,
    string Status = "heuristic-unvalidated", string PolicyHash = "",
    [property: System.Text.Json.Serialization.JsonIgnore] CommentQualityPolicy? Policy = null,
    int LocalSentimentCount = 0);

public static partial class CommentQuality
{
    public const string Version = "comment-quality-v2-vi-social";
    public const int MaxAncestors = 12;

    public static CommentQualityReport Assess(Content post, IEnumerable<Content> rows, DateTime now, CommentQualityPolicy? policy = null,
        IReadOnlyDictionary<string, LocalSentimentHint>? localSentiments = null,
        IReadOnlyDictionary<string, string>? semanticDuplicateGroups = null,
        AnalysisPipelinePolicy? pipelinePolicy = null)
    {
        policy ??= new();
        policy.Validate();
        var pipe = pipelinePolicy ?? AnalysisPipelinePolicy.Default;
        var method = policy.Method();
        if (!Intelligence.Available(post, now)) return new(post.Id, method, 0, 0, 0, 0, 0, [], PolicyHash: policy.Fingerprint(), Policy: policy);
        var comments = rows.Where(c => c.Kind == "Comment" && c.PostId == post.Id && c.Source == post.Source && Intelligence.Available(c, now))
            .DistinctBy(c => c.Id).OrderBy(c => c.Id, StringComparer.Ordinal).ToArray();
        var map = comments.ToDictionary(c => c.Id, StringComparer.Ordinal);
        var language = comments.ToDictionary(c => c.Id, c => VietnameseText.Normalize(c.Body));
        var normalized = comments.ToDictionary(c => c.Id, c => Normalize(language[c.Id].Text));
        string GroupKey(Content c) => semanticDuplicateGroups != null && semanticDuplicateGroups.TryGetValue(c.Id, out var semGroup)
            ? semGroup
            : Intelligence.Hash(normalized[c.Id].Length == 0 ? c.Id : normalized[c.Id])[..16];
        var groupKeys = comments.ToDictionary(c => c.Id, GroupKey);
        var duplicates = comments.GroupBy(c => groupKeys[c.Id]).ToDictionary(g => g.Key, g => g.Count());
        var replies = comments.Where(c => c.ParentId != null).GroupBy(c => c.ParentId!).ToDictionary(g => g.Key, g => g.Count());
        var counts = comments.ToDictionary(c => c.Id, Count);
        // Midrank within the same post/platform. Unknown counts remain unknown; a lone observation gets no boost.
        var known = counts.Values.Where(v => v.HasValue).Select(v => v!.Value).Order().ToArray();
        var ranks = known.Select((v, i) => (v, i)).GroupBy(x => x.v).ToDictionary(g => g.Key,
            g => known.Length < 2 ? 0d : g.Average(x => x.i) / (known.Length - 1));
        var results = new List<CommentAssessment>();
        var localMatched = 0;
        foreach (var c in comments)
        {
            var text = normalized[c.Id]; var roles = new List<string>(); var reasons = new List<string>();
            var chain = new List<string>(); var seen = new HashSet<string> { c.Id }; var current = c;
            var complete = !string.IsNullOrWhiteSpace(post.Title + post.Body);
            var branch = c.Id;
            while (current.ParentId != post.Id)
            {
                if (current.ParentId == null || !seen.Add(current.ParentId) || chain.Count >= MaxAncestors || !map.TryGetValue(current.ParentId, out var parent))
                { complete = false; break; }
                chain.Add(parent.Id); branch = parent.Id; current = parent;
                if (string.IsNullOrWhiteSpace(parent.Body)) complete = false;
            }
            var cues = VietnameseSignals.Analyze(language[c.Id].Text);
            var firstPerson = cues.FirstPerson; var pain = cues.Pain; var attempt = cues.Attempt;
            var counter = cues.Counter; var explanation = cues.Explanation; var impact = cues.Impact;
            var question = cues.Question; var agreement = cues.Agreement;
            var link = Match(text, @"https?://\S+");
            var specific = (impact ? 1 : 0) + (explanation ? 1 : 0) + (attempt ? 1 : 0);
            var experience = cues.Experience ? 2 : firstPerson ? 1 : 0;
            var reasoning = explanation ? 2 : counter ? 1 : 0;
            var actionability = attempt ? 2 : pain || question ? 1 : 0;
            if (pain) roles.Add("pain-candidate");
            if (experience == 2) roles.Add("experience-candidate");
            if (attempt) roles.Add("solution-candidate");
            if (counter) roles.Add("counterpoint-candidate");
            if (question) roles.Add("question");
            if (cues.Speculation) roles.Add("speculation-candidate");
            if (cues.Humor) roles.Add("figurative-context-required");
            if (cues.Quoted) roles.Add("quoted-context-required");
            if (language[c.Id].Edits.Length > 0) reasons.Add("vi-teencode-normalized");
            if (language[c.Id].AmbiguousTokens.Length > 0) reasons.Add("ambiguous-shorthand-preserved");
            if (agreement) roles.Add("agreement-context-required");
            if (link) roles.Add("external-reference-unverified");
            if (impact) reasons.Add("cost-or-time-detail");
            if (explanation) reasons.Add("reason-given");
            if (attempt) reasons.Add("attempt-or-solution");
            if (experience == 2) reasons.Add("first-person-context");
            if (!complete) reasons.Add("missing-or-cyclic-context");
            var dupKey = groupKeys[c.Id];
            var n = text.Length == 0 ? 1 : duplicates[dupKey];
            if (n > 1) reasons.Add(semanticDuplicateGroups?.ContainsKey(c.Id) == true ? "near-duplicate-semantic-group" : "repeated-text-not-proof-of-bot");
            // Polarity cues abstain on negation, sarcasm and unrecognized language. Absence of cues != neutral.
            var positive = Match(text, @"\b(hài lòng|rất tốt|tuyệt vời|hữu ích|yêu thích|satisfied|excellent|helpful)\b");
            var negative = Match(text, @"\b(thất vọng|bực|tệ|ghét|khó chịu|frustrated|terrible|disappointed)\b");
            var ambiguous = cues.Question || cues.Speculation || cues.Humor || cues.Quoted || Match(text, @"\b(không|chẳng|chả|đâu|not|never|no|mỉa mai)\b");
            var sentiment = ambiguous ? "Unknown" : positive && negative ? "MixedCue" : positive ? "PositiveCue" : negative ? "NegativeCue" : "Unknown";
            double? confidence = null;
            string? binaryPolarity = null;
            double? negScore = null;
            double? posScore = null;
            bool? needsReview = null;
            var count = counts[c.Id]; double? percentile = count is { } v ? ranks[v] : null;
            var substantive = specific > 0 || experience == 2 || reasoning > 0 || attempt;
            var priority = policy.SpecificityWeight * specific + policy.ExperienceWeight * experience + policy.ReasoningWeight * reasoning
                + policy.ActionabilityWeight * actionability + (complete ? policy.ContextWeight : 0)
                + (substantive ? policy.EngagementWeight * (percentile ?? 0) : 0);
            if (localSentiments != null && localSentiments.TryGetValue(c.Id, out var hint))
            {
                localMatched++;
                if (hint.Sentiment != "Unknown") sentiment = hint.Sentiment;
                confidence = Math.Round(hint.Confidence, 4);
                binaryPolarity = hint.BinaryPolarity;
                negScore = Math.Round(hint.NegativeScore, 4);
                posScore = Math.Round(hint.PositiveScore, 4);
                needsReview = hint.NeedsReview;
                if (hint.ClauseMixed) reasons.Add("local-sentiment-clause-mixed");
                else if (hint.Sentiment is "Negative" or "Positive") reasons.Add("local-sentiment-" + hint.Sentiment.ToLowerInvariant());
                if (substantive && hint.ClauseMixed)
                    priority = Math.Min(100, priority + pipe.ClauseMixedPriorityBoost);
                else if (substantive && hint.MaxNegativeScore >= 0.70)
                    priority = Math.Min(100, priority + pipe.NegativePriorityBoost);
            }
            if (text.Length == 0) { priority = 0; reasons.Add("empty"); }
            if (agreement) reasons.Add("retain-with-parent");
            results.Add(new(c.Id, branch, c.Author == null ? null : Intelligence.Hash(c.Source + "/" + c.Author)[..16],
                (int)Math.Round(priority), text.Length == 0 ? "NoText" : substantive ? "Candidate" : "Uncertain",
                sentiment, "Unknown", roles.ToArray(), specific, experience, reasoning, actionability, complete,
                chain.ToArray(), replies.GetValueOrDefault(c.Id), count, percentile,
                dupKey, n, reasons.ToArray(),
                Method: localSentiments != null && localMatched > 0 ? method + "+local-sentiment-v1" : method,
                Confidence: confidence, BinaryPolarity: binaryPolarity, NegativeScore: negScore, PositiveScore: posScore, NeedsReview: needsReview));
        }
        return new(post.Id, localMatched > 0 ? method + "+local-sentiment-v1" : method, results.Count, results.Count(c => c.Value != "NoText"), results.Count(c => !c.ContextComplete),
            results.Count(c => c.DuplicateCount > 1), results.Count(c => c.Value == "Candidate"), results.ToArray(),
            Status: localMatched > 0 ? "local-onnx-plus-heuristics" : "heuristic-unvalidated",
            PolicyHash: policy.Fingerprint(), Policy: policy, LocalSentimentCount: localMatched);
    }

    // Soft selection, never delete data or label an unselected comment worthless.
    public static string[] Select(CommentQualityReport report, int limit, IEnumerable<string>? seedIds = null)
    {
        if (limit <= 0) return [];
        var policy = report.Policy ?? new();
        policy.Validate();
        var pool = report.Comments.Where(c => c.Value != "NoText").ToDictionary(c => c.ContentId);
        var selected = new List<CommentAssessment>(); var seeds = (seedIds ?? []).ToHashSet(StringComparer.Ordinal);
        void Add(CommentAssessment? c) { if (c != null && selected.Count < limit && pool.Remove(c.ContentId)) selected.Add(c); }
        // Reserve relevance seeds without letting lexical matches consume the entire context window.
        foreach (var c in pool.Values.Where(c => seeds.Contains(c.ContentId)).OrderByDescending(c => c.Priority).ThenBy(c => c.ContentId, StringComparer.Ordinal).Take(Math.Max(1, limit / 4)).ToArray()) Add(c);
        foreach (var role in new[] { "counterpoint-candidate", "solution-candidate", "experience-candidate" })
            Add(pool.Values.Where(c => c.Roles.Contains(role)).OrderByDescending(c => c.Priority).ThenBy(c => c.ContentId, StringComparer.Ordinal).FirstOrDefault());
        // At least one uncertain contribution: heuristics must not erase new language/domain patterns.
        if (limit >= 4) Add(pool.Values.Where(c => c.Value == "Uncertain").OrderBy(c => c.ContentId, StringComparer.Ordinal).FirstOrDefault());
        while (selected.Count < limit && pool.Count > 0)
        {
            double Marginal(CommentAssessment c) => c.Priority + (seeds.Contains(c.ContentId) ? policy.SeedBonus : 0)
                - policy.DuplicatePenalty * selected.Count(s => s.DuplicateGroup == c.DuplicateGroup)
                - policy.BranchPenalty * selected.Count(s => s.BranchId == c.BranchId)
                - (c.AuthorKey == null ? 0 : policy.AuthorPenalty * selected.Count(s => s.AuthorKey == c.AuthorKey));
            Add(pool.Values.OrderByDescending(Marginal).ThenBy(c => c.ContentId, StringComparer.Ordinal).First());
        }
        return selected.Select(c => c.ContentId).ToArray();
    }

    private static long? Count(Content c)
    {
        var metrics = Engagement.From(c)?.Metrics;
        foreach (var key in new[] { "reactions", "likes", "score" })
            if (metrics?.GetValueOrDefault(key)?.Count is { } n) return n;
        return c.Score;
    }
    private static string Normalize(string value) => Whitespace().Replace(value.Normalize(NormalizationForm.FormC).ToLowerInvariant().Trim(), " ");
    private static bool Match(string text, string pattern) => Regex.IsMatch(text, pattern, RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100));
    [GeneratedRegex(@"\s+")] private static partial Regex Whitespace();
}

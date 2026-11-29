namespace TopProblem.Infrastructure;

public sealed record BriefEvidence(Guid MentionId, string PostId, string Source, string Text, EvidenceView[] Evidence);
public sealed record ObservationMonth(string Month, int Mentions, int Conversations);
public sealed record OpportunityDimension(string Key, int Weight, int? ObservedCount, string Measure, string MissingRequirement);
public sealed record ResearchBrief(int RealMentions, int SyntheticMentions, int Conversations, int Platforms,
    int UnknownDates, int SelfReported, int IncompleteContext, DiscoveryFacet[] Sources, ObservationMonth[] PublishedMonths,
    BriefEvidence[] Needs, BriefEvidence[] Solutions, BriefEvidence[] Counterexamples, OpportunityDimension[] Dimensions,
    string[] NextQuestions, double? OpportunityScore = null, double? GrowthPercent = null, double? Confidence = null,
    string ScoreStatus = "insufficient-validated-inputs", string Scope = "returned-results-only",
    string TimeMeaning = "publication-month-not-collection-trend", string CrossSourceMeaning = "source-diversity-not-independent-validation",
    ResearchDashboard? Dashboard = null);

public static class ResearchBriefBuilder
{
    public static ResearchBrief Build(IReadOnlyList<ProblemCard> cards)
    {
        // Synthetic data never contributes to market evidence. Collapse live/archive duplicates and repeated claims per anchor.
        var real = cards.Where(c => c.Source != "fixture").DistinctBy(c => Canonical(c.AnchorId)).ToArray();
        var conversations = real.Select(c => Canonical(c.PostId)).Distinct().Count();
        var sources = real.GroupBy(c => Platform(c.Source)).Select(g => new DiscoveryFacet(g.Key, g.Count()))
            .OrderByDescending(g => g.Count).ThenBy(g => g.Value, StringComparer.Ordinal).ToArray();
        // Imported data has unknown provenance; do not label it an independent platform.
        var platforms = sources.Count(s => s.Value is "reddit" or "youtube" or "hackernews" or "tiktok" or "threads" or "facebook");
        var months = real.Where(c => c.PublishedUtc != null).GroupBy(c => c.PublishedUtc!.Value.ToString("yyyy-MM", System.Globalization.CultureInfo.InvariantCulture))
            .OrderBy(g => g.Key).Select(g => new ObservationMonth(g.Key, g.Count(), g.Select(c => Canonical(c.PostId)).Distinct().Count())).ToArray();
        // Keep distinct claims from every real card even when one anchor contains several classified mentions.
        var evidenceCards = cards.Where(c => c.Source != "fixture").ToArray();
        BriefEvidence[] Claims(string kind) => evidenceCards.SelectMany(p => p.Claims.Where(c => c.Kind == kind)
            .Select(c => new BriefEvidence(p.Id, p.PostId, p.Source, c.Text, c.Evidence)))
            .DistinctBy(c => Canonical(c.PostId) + "\n" + c.Text, StringComparer.OrdinalIgnoreCase).ToArray();
        var needs = Claims("Need"); var solutions = Claims("Solution");
        var counterexamples = evidenceCards.Where(c => c.Stance == "Contradicts")
            .DistinctBy(c => Canonical(c.AnchorId)).Select(c => new BriefEvidence(c.Id, c.PostId, c.Source, c.Pain, c.Evidence)).ToArray();
        return new(real.Length, cards.Count(c => c.Source == "fixture"), conversations, platforms,
            real.Count(c => c.PublishedUtc == null), real.Count(c => c.SelfReported == true), real.Count(c => c.ContextComplete != true), sources, months,
            needs, solutions, counterexamples,
            [new("frequency", 20, conversations, "distinct-returned-conversations", "validated-problem-cluster-and-sampling-denominator"),
             new("growth", 20, null, "unavailable", "comparable-collection-windows-and-coverage"),
             new("engagement", 15, null, "unavailable", "platform-specific-normalized-metrics"),
             new("painIntensity", 15, real.Count(c => c.Stance == "ReportsProblem" && c.Sentiment is "Negative" or "Mixed"), "negative-or-mixed-problem-anchors", "validated-intensity-not-sentiment"),
             new("purchaseIntent", 15, null, "unavailable", "explicit-payment-evidence-and-intent-validation"),
             new("crossSource", 10, platforms, "observed-platforms", "same-problem-matching-and-syndication-check"),
             new("solutionGap", 5, solutions.Length, "solution-claims", "explicit-failure-evidence-not-absence-of-solutions")],
            ["Ai gặp vấn đề này, trong tình huống cụ thể nào?",
             "Họ đã thử giải pháp gì và phần nào vẫn chưa được giải quyết?",
             "Có lời xác nhận chi phí, mức thiệt hại hoặc sẵn sàng trả tiền không?",
             "Ý kiến phản biện và những người không gặp vấn đề nói gì?",
             "Hãy phỏng vấn người dùng để kiểm chứng trước khi chọn giải pháp và mô hình kinh doanh."],
            Dashboard: ResearchDashboardBuilder.Build(cards));
    }
    private static string Platform(string source) => source == "reddit-archive" ? "reddit" : source;
    private static string Canonical(string id) => id.Replace("reddit-archive:", "reddit:", StringComparison.Ordinal);
}

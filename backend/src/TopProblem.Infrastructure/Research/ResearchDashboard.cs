namespace TopProblem.Infrastructure;

public sealed record ObservedRate(string Key, int Numerator, int Denominator, double? Percent, Guid[] MentionIds,
    string Unit = "distinct-content");
public sealed record ProblemBreakdown(string Category, ObservedRate Rate, BriefEvidence[] Examples);
public sealed record ResearchDashboard(int Contents, int Conversations, int IdentifiedAccounts, int ContentsWithoutAccount,
    ObservedRate[] Signals, ObservedRate[] Sentiments, ObservedRate AccountNeeds, ProblemBreakdown[] Problems,
    string Scope = "returned-ranked-results-only", string Validation = "AI-labels-not-human-verified",
    double? SolutionSuccessPercent = null, double? StartupSuccessPercent = null,
    string SuccessStatus = "outcomes-not-measured");

public static class ResearchDashboardBuilder
{
    public static ResearchDashboard Build(IReadOnlyList<ProblemCard> cards)
    {
        // Union labels/claims per original content, not per generated mention. Same Reddit live/archive item counts once.
        var groups = cards.Where(c => c.Source != "fixture").GroupBy(c => Canonical(c.AnchorId))
            .Select(g => g.ToArray()).ToArray();
        ObservedRate Rate(string key, Func<ProblemCard[], bool> match) {
            var matched = groups.Where(match).ToArray();
            return new(key, matched.Length, groups.Length, Percent(matched.Length, groups.Length),
                matched.SelectMany(g => g.Select(c => c.Id)).Distinct().ToArray());
        }
        var sentiments = new[] { "Negative", "Mixed", "Positive", "Neutral", "Unknown" }
            .Select(s => Rate(s, g => Sentiment(g) == s)).ToArray();
        var signals = new[] {
            Rate("negative", g => Sentiment(g) == "Negative"),
            Rate("needs", g => g.Any(c => c.Claims.Any(x => x.Kind == "Need"))),
            Rate("solutions", g => g.Any(c => c.Stance == "SuggestsSolution" || c.Claims.Any(x => x.Kind == "Solution"))),
            Rate("counterexamples", g => g.Any(c => c.Stance == "Contradicts"))
        };
        // Accounts remain source-qualified. Do not infer a real person's identity across platforms or from unknown imports.
        var accounts = groups.SelectMany(g => g).Where(c => AccountKey(c) != null).GroupBy(c => AccountKey(c)!).ToArray();
        var wanting = accounts.Where(g => g.Any(c => c.SelfReported == true && c.Claims.Any(x => x.Kind == "Need"))).ToArray();
        var accountNeeds = new ObservedRate("selfReportedNeeds", wanting.Length, accounts.Length, Percent(wanting.Length, accounts.Length),
            wanting.SelectMany(g => g.Where(c => c.SelfReported == true && c.Claims.Any(x => x.Kind == "Need")).Select(c => c.Id)).Distinct().ToArray(),
            "source-qualified-accounts");
        var categories = groups.SelectMany(g => g.Where(c => c.Stance == "ReportsProblem").Select(c => c.Category)).Distinct();
        var problems = categories.Select(category => new ProblemBreakdown(category,
            Rate(category, g => g.Any(c => c.Stance == "ReportsProblem" && c.Category == category)),
            groups.Select(g => g.FirstOrDefault(c => c.Stance == "ReportsProblem" && c.Category == category)).Where(c => c != null)
                .Take(2).Select(c => new BriefEvidence(c!.Id, c.PostId, c.Source, c.Pain, c.Evidence)).ToArray()))
            .OrderByDescending(p => p.Rate.Numerator).ThenBy(p => p.Category, StringComparer.Ordinal).ToArray();
        return new(groups.Length, groups.SelectMany(g => g).Select(c => Canonical(c.PostId)).Distinct().Count(), accounts.Length,
            groups.Count(g => g.All(c => AccountKey(c) == null)), signals, sentiments, accountNeeds, problems);
    }
    private static double? Percent(int numerator, int denominator) => denominator == 0 ? null : Math.Round(100d * numerator / denominator, 1, MidpointRounding.AwayFromZero);
    private static string Sentiment(ProblemCard[] group)
    {
        var known = group.Select(c => c.Sentiment).Where(s => s is "Negative" or "Mixed" or "Positive" or "Neutral").Distinct().ToArray();
        // Conflicting labels within one original content are mixed; Unknown never silently becomes Neutral.
        return known.Length == 0 ? "Unknown" : known.Length == 1 ? known[0] : "Mixed";
    }
    private static string? AccountKey(ProblemCard card)
    {
        if (card.Source is not ("reddit" or "reddit-archive" or "youtube" or "hackernews" or "tiktok" or "threads" or "facebook") || string.IsNullOrWhiteSpace(card.Account) ||
            card.Account.Equals("[deleted]", StringComparison.OrdinalIgnoreCase) || card.Account.Equals("[removed]", StringComparison.OrdinalIgnoreCase)) return null;
        var account = card.Account.Trim();
        return (card.Source == "reddit-archive" ? "reddit" : card.Source) + ":" +
            (card.Source is "reddit" or "reddit-archive" ? account.ToUpperInvariant() : account);
    }
    private static string Canonical(string id) => id.Replace("reddit-archive:", "reddit:", StringComparison.Ordinal);
}

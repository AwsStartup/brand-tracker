using BrandTracker.Domain;

namespace BrandTracker.Application;

public static class MetricCalculator
{
    public static MetricSnapshot Calculate(ProcessingScope scope, QueryWindow window, string analysisVersion,
        IEnumerable<EffectiveAnnotation> annotations)
    {
        scope.Validate();
        IngestionContract.ValidateWindow(window);
        ArgumentException.ThrowIfNullOrWhiteSpace(analysisVersion);
        var items = annotations.ToArray();
        if (items.Any(a => a is null || !Enum.IsDefined(a.Sentiment) || !Enum.IsDefined(a.Kind)
            || a.Revision < 1 || string.IsNullOrWhiteSpace(a.DocumentId) || string.IsNullOrWhiteSpace(a.Platform)))
            throw new ArgumentException("Invalid effective annotation.");
        if (items.Any(a => a.TenantId != scope.TenantId || a.BrandId != scope.BrandId || a.AnalysisVersion != analysisVersion))
            throw new ArgumentException("Cross-tenant/brand/analysis-version input is forbidden.");
        var groups = items.GroupBy(a => (a.Platform, a.DocumentId)).ToArray();
        if (groups.Any(g => g.Distinct().Count() > 1))
            throw new ArgumentException("Conflicting effective annotations; resolve revisions before aggregation.");
        var eligible = groups.Select(g => g.First()).Where(a => !a.Deleted && a.Relevant
            && a.PublishedAtUtc >= window.FromUtc && a.PublishedAtUtc < window.ToUtc).ToArray();
        var comments = eligible.Where(a => a.Kind != DocumentKind.Post).ToArray();
        var final = comments.Where(a => !a.PendingReview).ToArray();
        int Count(Sentiment label) => final.Count(a => a.Sentiment == label);
        var positive = Count(Sentiment.Positive);
        var negative = Count(Sentiment.Negative);
        var neutral = Count(Sentiment.Neutral);
        var mixed = Count(Sentiment.Mixed);
        var classified = positive + negative + neutral + mixed;
        return new(eligible.Count(a => a.Kind == DocumentKind.Post), classified, positive, negative, neutral, mixed,
            Count(Sentiment.Unknown), comments.Count(a => a.PendingReview),
            classified == 0 ? null : (decimal)positive / classified,
            classified == 0 ? null : (decimal)negative / classified, analysisVersion, window.FromUtc, window.ToUtc);
    }
}

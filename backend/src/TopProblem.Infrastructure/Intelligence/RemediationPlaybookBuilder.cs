using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

/// <summary>
/// Builds structured, CRM-ready remediation playbooks strictly from post-verification ResearchFinding fields
/// and source assessments—never inventing facts beyond what VerifyAsync already approved.
/// </summary>
public static partial class RemediationPlaybookBuilder
{
    public static ResearchPlaybook? Build(ResearchFindingDraft finding, ResearchSource[] sources, AnalysisPipelinePolicy? pipelinePolicy = null)
    {
        var policy = pipelinePolicy ?? AnalysisPipelinePolicy.Default;
        if (!policy.GeneratePlaybooks) return null;
        var map = sources.ToDictionary(s => s.Id, StringComparer.Ordinal);
        var cited = finding.Evidence.Select(q => map.GetValueOrDefault(q.SourceId)).Where(s => s != null).Cast<ResearchSource>().DistinctBy(s => s.ContentId).ToArray();
        var counters = finding.CounterEvidence.Select(q => map.GetValueOrDefault(q.SourceId)).Where(s => s != null).Cast<ResearchSource>().DistinctBy(s => s.ContentId).ToArray();

        var combinedText = string.Join(" ", finding.Title, finding.Observation, finding.Hypothesis, finding.ValidationStep);
        var impactArea = ClassifyArea(combinedText);
        var archetype = PostIssueDiagnostics.MatchArchetype(combinedText, impactArea);
        var priority = EstimatePriority(cited, counters, combinedText);
        var suggestedRole = DefaultRole(impactArea);

        var actions = new List<ResearchPlaybookAction>();
        if (!string.IsNullOrWhiteSpace(finding.Hypothesis))
        {
            foreach (var clause in SplitActionSteps(finding.Hypothesis).Take(2))
            {
                actions.Add(new ResearchPlaybookAction(
                    ClipTitle(clause),
                    clause,
                    suggestedRole,
                    string.IsNullOrWhiteSpace(finding.ValidationStep) ? archetype.VerificationMetric : Clip(finding.ValidationStep, 280)));
            }
        }
        if (actions.Count == 1 && Math.Clamp(policy.MaxPlaybookActionsPerFinding, 1, 5) >= 3)
        {
            actions.Add(new ResearchPlaybookAction(
                ClipTitle(archetype.SystemicActionTitle),
                archetype.SystemicActionDetail,
                suggestedRole,
                string.IsNullOrWhiteSpace(finding.ValidationStep) ? archetype.VerificationMetric : Clip(finding.ValidationStep, 280)));
        }
        if (!string.IsNullOrWhiteSpace(finding.ValidationStep))
        {
            actions.Add(new ResearchPlaybookAction(
                "Kiểm chứng & đo kết quả: " + ClipTitle(finding.ValidationStep, 110),
                finding.ValidationStep,
                "Phân tích thương hiệu & " + suggestedRole,
                Clip(finding.ValidationStep, 280)));
        }
        if (actions.Count == 0)
        {
            actions.Add(new ResearchPlaybookAction(
                ClipTitle(archetype.ImmediateActionTitle),
                archetype.ImmediateActionDetail,
                archetype.ImmediateRole.Role,
                archetype.VerificationMetric));
            actions.Add(new ResearchPlaybookAction(
                "Kiểm chứng & đo kết quả: " + ClipTitle(archetype.VerificationActionTitle, 110),
                archetype.VerificationMetric,
                "Phân tích thương hiệu",
                archetype.VerificationMetric));
        }

        var negCount = cited.Count(s => s.Assessment?.Sentiment is "Negative" or "NegativeCue" or "Mixed" or "MixedCue");
        var posCount = cited.Concat(counters).DistinctBy(s => s.ContentId).Count(s => s.Assessment?.Sentiment is "Positive" or "PositiveCue");
        var rootCause = !string.IsNullOrWhiteSpace(finding.Inference) ? finding.Inference : archetype.RootCauseTemplate;

        return new ResearchPlaybook(
            RootCauseHypothesis: rootCause,
            ImpactArea: impactArea,
            SuggestedPriority: priority,
            SuggestedOwnerRole: suggestedRole,
            NegativeEvidenceCount: negCount,
            CounterOrPositiveCount: Math.Max(counters.Length, posCount),
            Actions: actions.Take(Math.Clamp(policy.MaxPlaybookActionsPerFinding, 1, 5)).ToArray());
    }

    public static ResearchSentimentSummary Summarize(IEnumerable<CommentAssessment> assessments, int skippedNoise = 0, int brandExcluded = 0)
    {
        var list = assessments.ToArray();
        var neg = list.Count(a => a.Sentiment is "Negative" or "NegativeCue");
        var pos = list.Count(a => a.Sentiment is "Positive" or "PositiveCue");
        var mixed = list.Count(a => a.Sentiment is "Mixed" or "MixedCue");
        var neutral = list.Count(a => a.Sentiment == "Neutral");
        var unknown = list.Length - neg - pos - mixed - neutral;
        var localScored = list.Count(a => a.Confidence.HasValue);
        return new ResearchSentimentSummary(
            AssessedComments: list.Length,
            LocalModelScored: localScored,
            Negative: neg,
            Positive: pos,
            Mixed: mixed,
            Neutral: neutral,
            Unknown: unknown,
            SkippedNoise: skippedNoise,
            BrandExcluded: brandExcluded);
    }

    public static string InferImpactArea(string? text) => ClassifyArea(text ?? "");

    public static string AreaOwner(string area) => DefaultRole(area);

    public static string AreaLabel(string area) => area switch
    {
        "Product" => "Sản phẩm & Kỹ thuật",
        "CustomerSupport" => "Chăm sóc khách hàng & Bảo hành",
        "Pricing" => "Giá & Thanh toán · Chính sách",
        "Communication" => "Truyền thông & Minh bạch thông tin",
        _ => "Vận hành & Giao nhận dịch vụ"
    };

    private static string ClassifyArea(string text) =>
        PostIssueDiagnostics.ClassifyImpactArea(text);

    private static string DefaultRole(string area) => area switch
    {
        "Product" => "Sản phẩm & Kỹ thuật (Product/Engineering)",
        "CustomerSupport" => "Chăm sóc khách hàng (CSKH)",
        "Pricing" => "Thương mại & Chính sách giá",
        "Communication" => "Truyền thông & Quan hệ khách hàng",
        _ => "Vận hành dịch vụ (Operations)"
    };

    private static string EstimatePriority(ResearchSource[] cited, ResearchSource[] counters, string text)
    {
        var distinctPosts = cited.Select(s => s.PostId).Distinct(StringComparer.Ordinal).Count();
        var distinctAuthors = cited.Select(s => s.Assessment?.AuthorKey).Where(a => a != null).Distinct(StringComparer.Ordinal).Count();
        var hasHighNeg = cited.Any(s => (s.Assessment?.NegativeScore ?? 0) >= 0.82 || s.Assessment?.Reasons.Contains("cost-or-time-detail") == true);
        var urgentCue = UrgentCue().IsMatch(text.ToLowerInvariant());

        if (urgentCue && (distinctPosts >= 2 || distinctAuthors >= 2)) return "Critical";
        if (urgentCue || (hasHighNeg && distinctAuthors >= 2 && counters.Length == 0)) return "High";
        if (cited.Length >= 2 || hasHighNeg) return "Normal";
        return "Low";
    }

    private static string[] SplitActionSteps(string text)
    {
        var parts = ActionDelimiter().Split(text)
            .Select(s => s.Trim(' ', '-', '•', ';', '.'))
            .Where(s => s.Length >= 12)
            .ToArray();
        return parts.Length > 0 ? parts : [text.Trim()];
    }

    private static string ClipTitle(string text, int max = 140)
    {
        var clean = Regex.Replace(text.Trim(), @"\s+", " ");
        if (clean.Length <= max) return clean;
        var cut = char.IsHighSurrogate(clean[max - 1]) ? max - 1 : max;
        return clean[..(cut - 1)].TrimEnd() + "…";
    }

    private static string Clip(string text, int max)
    {
        if (text.Length <= max) return text;
        var cut = char.IsHighSurrogate(text[max - 1]) ? max - 1 : max;
        return text[..cut];
    }

    [GeneratedRegex(@"\b(tổng đài|cskh|hỗ trợ|bảo hành|khiếu nại|phản hồi chậm|nhân viên tư vấn|support|helpdesk|ticket)\b", RegexOptions.CultureInvariant)]
    private static partial Regex SupportCue();

    [GeneratedRegex(@"\b(giá|cước|phí|thanh toán|hoàn tiền|đối soát|hóa đơn|chi phí|billing|invoice|refund|price)\b", RegexOptions.CultureInvariant)]
    private static partial Regex PricingCue();

    [GeneratedRegex(@"\b(app|ứng dụng|web|lỗi|sập|lag|kết nối|tính năng|đăng nhập|otp|bug|crash|latency|feature)\b", RegexOptions.CultureInvariant)]
    private static partial Regex ProductCue();

    [GeneratedRegex(@"\b(thông báo|truyền thông|hướng dẫn|chính sách|công bố|minh bạch|quảng cáo|pr)\b", RegexOptions.CultureInvariant)]
    private static partial Regex CommsCue();

    [GeneratedRegex(@"\b(an toàn|mất tiền|rò rỉ|bảo mật|sập diện rộng|ngưng hoạt động|khẩn|nghiêm trọng|outage|security|fraud)\b", RegexOptions.CultureInvariant)]
    private static partial Regex UrgentCue();

    [GeneratedRegex(@"(?:;\s*|\.\s+(?=[A-ZÀ-ỸĐ]))")]
    private static partial Regex ActionDelimiter();
}

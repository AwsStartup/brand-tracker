namespace TopProblem.Core;

public sealed record AnalysisPipelinePolicy(
    // Layer 1: Social Noise, Placeholder & Promo Spam Filter
    bool FilterPlaceholders = true,
    bool FilterGiveawaySpam = true,
    bool FilterAffiliatePromo = true,
    int MinMeaningfulChars = 1,

    // Layer 2: Brand Entity Disambiguation
    bool EnforceApprovedBrandProfile = true,
    bool RetainAmbiguousBrandMentions = true,

    // Layer 3: Semantic Near-Duplicate Grouping (E5 / Vector)
    bool SemanticDedupeEnabled = true,
    double SemanticDedupeCosineThreshold = 0.93,

    // Layer 4: Local ONNX INT8 Sentiment (2-Polarity + Deadzone + Clause-Mixed)
    bool LocalSentimentEnabled = true,
    double PolarityDeadzoneMargin = 0.12,
    double MinPolarizedConfidence = 0.52,
    bool ClauseMixedSplittingEnabled = true,
    int NegativePriorityBoost = 4,
    int ClauseMixedPriorityBoost = 4,
    bool SkipPurePraiseInExtraction = true,
    double PraiseSkipMinConfidence = 0.80,

    // Layer 5: AI Synthesis, Citation Verification & Remediation Playbooks
    int MaxCandidatePosts = 4,
    int MaxSampledComments = 60,
    bool VerifyCitationsStrict = true,
    bool GeneratePlaybooks = true,
    int MaxPlaybookActionsPerFinding = 3)
{
    public static readonly AnalysisPipelinePolicy Default = new();

    public bool IsDefault => Equals(Default);

    public void Validate()
    {
        if (MinMeaningfulChars is < 1 or > 80 ||
            !double.IsFinite(SemanticDedupeCosineThreshold) || SemanticDedupeCosineThreshold is < 0.80 or > 0.99 ||
            !double.IsFinite(PolarityDeadzoneMargin) || PolarityDeadzoneMargin is < 0.02 or > 0.45 ||
            !double.IsFinite(MinPolarizedConfidence) || MinPolarizedConfidence is < 0.35 or > 0.95 ||
            NegativePriorityBoost is < 0 or > 25 ||
            ClauseMixedPriorityBoost is < 0 or > 30 ||
            !double.IsFinite(PraiseSkipMinConfidence) || PraiseSkipMinConfidence is < 0.50 or > 0.99 ||
            MaxCandidatePosts is < 1 or > 8 ||
            MaxSampledComments is < 10 or > 120 ||
            MaxPlaybookActionsPerFinding is < 1 or > 5)
        {
            throw new ArgumentException("Thông số cấu hình các tầng lọc hoặc xử lý AI nằm ngoài ngưỡng an toàn.");
        }
    }
}

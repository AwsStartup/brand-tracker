using System.Text.Json;

namespace TopProblem.Core;

public sealed record CommentQualityPolicy(double SpecificityWeight = 10, double ExperienceWeight = 10,
    double ReasoningWeight = 10, double ActionabilityWeight = 7.5, double ContextWeight = 10,
    double EngagementWeight = 5, double SeedBonus = 8, double DuplicatePenalty = 65,
    double BranchPenalty = 12, double AuthorPenalty = 8)
{
    public void Validate()
    {
        var weights = new[] { SpecificityWeight, ExperienceWeight, ReasoningWeight, ActionabilityWeight,
            ContextWeight, EngagementWeight, SeedBonus, DuplicatePenalty, BranchPenalty, AuthorPenalty };
        var maximums = new[] { 30d, 30, 30, 30, 30, 10, 30, 100, 30, 30 };
        for (var i = 0; i < weights.Length; i++)
            if (!double.IsFinite(weights[i]) || weights[i] < 0 || weights[i] > maximums[i] || weights[i] * 2 != Math.Truncate(weights[i] * 2))
                throw new ArgumentException("Trọng số cần nằm trong giới hạn cho phép, theo bước 0,5.");
    }

    // Exclude computed identity properties from canonical input.
    public string Fingerprint() => Intelligence.Hash("comment-quality-policy-v1:" + JsonSerializer.Serialize(new[] {
        SpecificityWeight, ExperienceWeight, ReasoningWeight, ActionabilityWeight, ContextWeight,
        EngagementWeight, SeedBonus, DuplicatePenalty, BranchPenalty, AuthorPenalty }, Intelligence.Json));
    public string Method() => this == new CommentQualityPolicy() ? CommentQuality.Version : CommentQuality.Version + ":" + Fingerprint();
}

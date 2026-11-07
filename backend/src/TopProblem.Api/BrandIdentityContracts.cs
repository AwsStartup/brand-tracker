using TopProblem.Core;

namespace TopProblem.Api;

public sealed record BrandIdentityInput(BrandIdentityDefinition Definition, int Revision = 0);
public sealed record BrandIdentityView(Guid BrandId, string BrandName, BrandIdentityDefinition Definition, int Revision,
    DateTime? CreatedUtc, DateTime? UpdatedUtc, DateTime? ReviewedUtc);
public sealed record BrandIdentityHistory(int Revision, string ReviewStatus, DateTime CreatedUtc, string ActorName);
public sealed record BrandIdentityPreviewInput(string Text, string? Url = null, string? ParentText = null, string? ParentUrl = null,
    BrandIdentityDefinition? Draft = null, int? ExpectedRevision = null);
public sealed record BrandIdentityPreview(Guid BrandId, int ProfileRevision, bool DraftPreview, BrandIdentityDecision Decision, string[] Warnings);
public sealed record BrandIdentityQueryInput(BrandIdentityDefinition? Draft = null, int? ExpectedRevision = null, string[]? Platforms = null,
    int MaxQueriesPerPlatform = 6, Dictionary<string, string>? Sorts = null, Dictionary<string, string>? TimeRanges = null);
public sealed record BrandIdentityQuery(string Platform, string Query, string Origin, string Sort, string TimeRange, bool SourceEnabled, string Setup);
public sealed record BrandIdentityQueryPreview(Guid BrandId, int ProfileRevision, string ReviewStatus, string PlanVersion,
    bool Executable, BrandIdentityQuery[] Queries, string[] Warnings, int OmittedSeeds);

namespace TopProblem.Core;

// Structural provenance, not a semantic cluster or an independence/confidence score.
public sealed record ResearchBranchContext(string? RootId, string Status, bool ParentIncluded,
    string[] AncestorIds, string Selection);
public sealed record ResearchBranchSample(string PostId, string RootId, int InspectedComments,
    int SampledComments, bool RootIncluded);
public sealed record ResearchBranchCoverage(int InspectedComments, int InspectedBranches, int SampledBranches,
    int UnresolvedComments, int IncompleteSampledComments, int LinkedReplies, bool ScanLimited,
    ResearchBranchSample[] Samples);
public sealed record ResearchFindingBasis(int SupportingComments, int CounterComments, int CitedComments,
    int CitedPosts, int Branches, int KnownAuthorHandles, int UnknownAuthorComments,
    int RepeatedTextComments, int IncompleteContextComments);

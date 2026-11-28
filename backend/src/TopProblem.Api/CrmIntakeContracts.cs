namespace TopProblem.Api;

public sealed record CrmIntakeSelection(Guid BrandId, string PostId, string[] ContentIds, Guid? ExistingCaseId = null);
public sealed record CrmIntakeInput(CrmIntakeSelection Selection, string PreviewHash, string Title = "", string Description = "",
    string Priority = "Normal", string ActionTitle = "", string ActionNotes = "", DateOnly? ActionDueDate = null,
    bool ConfirmDuplicate = false, bool ConfirmContextGaps = false);
public sealed record CrmIntakeCandidate(Guid Id, string Title, string Stage, int Revision, int MatchingEvidence);
public sealed record CrmIntakeEvidence(string ContentId, int ContentVersion, string SourceRevision, int ReviewRevision,
    string Quote, bool Truncated, bool ContextIncomplete, CrmIntakeContext[] Context, string DependenciesJson);
public sealed record CrmIntakeContext(string ContentId, string Text);
public sealed record CrmIntakePreview(string Hash, Guid BrandId, string BrandName, string PostId,
    CrmIntakeEvidence[] Evidence, CrmIntakeCandidate[] Duplicates, CrmIntakeCandidate? Target);
public sealed record CrmIntakeResult(Guid Id, Guid CaseId, int AddedEvidence, int RefreshedEvidence, Guid? ActionId, bool Replayed);
public sealed record CrmSourceView(string Status, string? ContentId, string? PostId, int ContentVersion, int ReviewRevision,
    string? Quote, string? Url, bool ContextIncomplete, int SpanStart, int SpanLength);

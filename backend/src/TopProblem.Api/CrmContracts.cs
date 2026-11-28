namespace TopProblem.Api;

public sealed record CrmBrandInput(string Name, string Kind = "Business", string? Website = null, string? Description = null, int Revision = 0);
public sealed record CrmCaseInput(Guid BrandId, string Title, string? Description = null, string Stage = "New", string Priority = "Normal", DateOnly? DueDate = null, string? Resolution = null, int Revision = 0,
    Guid? AssigneeUserId = null, bool ClearAssignee = false);
public sealed record CrmActionInput(string Title, string? Notes = null, string Status = "Todo", DateOnly? DueDate = null, int Revision = 0,
    Guid? AssigneeUserId = null, string Priority = "Normal", int? SortOrder = null, bool ClearAssignee = false);
public sealed record CrmAssignInput(Guid? AssigneeUserId, int Revision);
public sealed record CrmEvidenceInput(string Title, string? Url = null, string? Note = null, int Revision = 0);
public sealed record CrmNoteInput(string Body);
public sealed record CrmCommentInput(string Body, Guid? ActionId = null, Guid[]? MentionUserIds = null);

public sealed record CrmBrandView
{
    public Guid Id { get; init; }
    public string Name { get; init; } = "";
    public string Kind { get; init; } = "";
    public string Website { get; init; } = "";
    public string Description { get; init; } = "";
    public int Revision { get; init; }
    public DateTime CreatedUtc { get; init; }
    public DateTime UpdatedUtc { get; init; }
    public int OpenCases { get; init; }
}

public sealed record CrmCaseView
{
    public Guid Id { get; init; }
    public string IssueKey { get; init; } = "";
    public Guid BrandId { get; init; }
    public string BrandName { get; init; } = "";
    public string BrandKind { get; init; } = "";
    public Guid? AssigneeUserId { get; init; }
    public string AssigneeName { get; init; } = "";
    public Guid? ReporterUserId { get; init; }
    public string ReporterName { get; init; } = "";
    public string Title { get; init; } = "";
    public string Description { get; init; } = "";
    public string Stage { get; init; } = "";
    public string Priority { get; init; } = "";
    public DateOnly? DueDate { get; init; }
    public string Resolution { get; init; } = "";
    public int Revision { get; init; }
    public DateTime CreatedUtc { get; init; }
    public DateTime UpdatedUtc { get; init; }
    public DateTime? ResolvedUtc { get; init; }
    public int ActionCount { get; init; }
    public int DoneActions { get; init; }
    public int EvidenceCount { get; init; }
    public int CommentCount { get; init; }
}

public sealed record CrmActionView(
    Guid Id,
    Guid CaseId,
    string Title,
    string Notes,
    string Status,
    DateOnly? DueDate,
    int Revision,
    DateTime CreatedUtc,
    DateTime UpdatedUtc,
    DateTime? CompletedUtc,
    Guid? AssigneeUserId = null,
    string AssigneeName = "",
    string Priority = "Normal",
    int SortOrder = 0);

public sealed record CrmTaskCardView(
    Guid Id,
    Guid CaseId,
    string CaseTitle,
    string CaseStage,
    string IssueKey,
    Guid BrandId,
    string BrandName,
    string Title,
    string Notes,
    string Status,
    string Priority,
    int SortOrder,
    DateOnly? DueDate,
    Guid? AssigneeUserId,
    string AssigneeName,
    int Revision,
    DateTime CreatedUtc,
    DateTime UpdatedUtc,
    DateTime? CompletedUtc,
    int CommentCount);

public sealed record CrmTeamMemberOption(Guid UserId, string Name, string Email, string Role);

public sealed record CrmTaskBoardView(
    CrmTaskCardView[] Items,
    int Total,
    CrmTeamMemberOption[] Members,
    string[] ActorPermissions,
    Guid ActorUserId,
    string WorkspaceName);

public sealed record CrmEvidenceView(Guid Id, Guid CaseId, string Title, string Url, string Note, int Revision, DateTime CreatedUtc, DateTime UpdatedUtc)
{
    public CrmSourceView? Source { get; init; }
}

public sealed record CrmActivityView(
    Guid Id,
    Guid CaseId,
    string Kind,
    string Summary,
    DateTime CreatedUtc,
    string ActorName,
    Guid? ActorUserId = null,
    Guid? ActionId = null,
    string Mentions = "");

public sealed record CrmSummary(int OpenCases, int OverdueActions, int ResolvedCases, int TotalBrands, DateOnly AsOfDate, string TimeZone);
public sealed record CrmCasePage(CrmCaseView[] Items, int Total, int Offset, int Limit, CrmSummary Summary);
public sealed record CrmCaseDetail(CrmCaseView Record, CrmBrandView Brand, CrmActionView[] Actions, CrmEvidenceView[] Evidence, CrmActivityView[] Activity);

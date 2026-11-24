namespace TopProblem.Api;

public sealed record CrmBrandInput(string Name, string Kind = "Business", string? Website = null, string? Description = null, int Revision = 0);
public sealed record CrmCaseInput(Guid BrandId, string Title, string? Description = null, string Stage = "New", string Priority = "Normal", DateOnly? DueDate = null, string? Resolution = null, int Revision = 0);
public sealed record CrmActionInput(string Title, string? Notes = null, string Status = "Todo", DateOnly? DueDate = null, int Revision = 0);
public sealed record CrmEvidenceInput(string Title, string? Url = null, string? Note = null, int Revision = 0);
public sealed record CrmNoteInput(string Body);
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
    public Guid BrandId { get; init; }
    public string BrandName { get; init; } = "";
    public string BrandKind { get; init; } = "";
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
}
public sealed record CrmActionView(Guid Id, Guid CaseId, string Title, string Notes, string Status, DateOnly? DueDate,
    int Revision, DateTime CreatedUtc, DateTime UpdatedUtc, DateTime? CompletedUtc);
public sealed record CrmEvidenceView(Guid Id, Guid CaseId, string Title, string Url, string Note, int Revision, DateTime CreatedUtc, DateTime UpdatedUtc)
{
    public CrmSourceView? Source { get; init; }
}
public sealed record CrmActivityView(Guid Id, Guid CaseId, string Kind, string Summary, DateTime CreatedUtc, string ActorName);
public sealed record CrmSummary(int OpenCases, int OverdueActions, int ResolvedCases, int TotalBrands, DateOnly AsOfDate, string TimeZone);
public sealed record CrmCasePage(CrmCaseView[] Items, int Total, int Offset, int Limit, CrmSummary Summary);
public sealed record CrmCaseDetail(CrmCaseView Record, CrmBrandView Brand, CrmActionView[] Actions, CrmEvidenceView[] Evidence, CrmActivityView[] Activity);

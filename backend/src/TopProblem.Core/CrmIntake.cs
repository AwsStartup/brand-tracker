namespace TopProblem.Core;

// Receipts and references contain no copied social text. Content retention remains authoritative.
public sealed class CrmIntake : ICrmOwned
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid WorkspaceId { get; set; }
    public Guid BrandId { get; set; }
    public Guid CaseId { get; set; }
    public string RequestHash { get; set; } = "";
    public string PreviewHash { get; set; } = "";
    public int AddedEvidence { get; set; }
    public int RefreshedEvidence { get; set; }
    public Guid? ActionId { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class CrmEvidenceSource
{
    public Guid EvidenceId { get; set; }
    public Guid UserId { get; set; }
    public Guid CaseId { get; set; }
    public Guid WorkspaceId { get; set; }
    public Guid BrandId { get; set; }
    public Guid IntakeId { get; set; }
    public string ContentId { get; set; } = "";
    public string PostId { get; set; } = "";
    public int ContentVersion { get; set; }
    public string SourceRevision { get; set; } = "";
    public int ReviewRevision { get; set; }
    public string Field { get; set; } = "Body";
    public int SpanStart { get; set; }
    public int SpanLength { get; set; }
    public string DependenciesJson { get; set; } = "[]";
    public bool ContextIncomplete { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

namespace TopProblem.Core;

public interface ICrmOwned
{
    Guid Id { get; set; }
    Guid UserId { get; set; }
}

public sealed class CrmBrand : ICrmOwned
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid WorkspaceId { get; set; }
    public string Name { get; set; } = "";
    public string Kind { get; set; } = "Business";
    public string Website { get; set; } = "";
    public string Description { get; set; } = "";
    public int Revision { get; set; } = 1;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class CrmCase : ICrmOwned
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid BrandId { get; set; }
    public string IssueKey { get; set; } = "";
    public Guid? AssigneeUserId { get; set; }
    public Guid? ReporterUserId { get; set; }
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public string Stage { get; set; } = "New";
    public string Priority { get; set; } = "Normal";
    public DateOnly? DueDate { get; set; }
    public string Resolution { get; set; } = "";
    public int Revision { get; set; } = 1;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedUtc { get; set; }
}

public sealed class CrmAction : ICrmOwned
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid CaseId { get; set; }
    public Guid? AssigneeUserId { get; set; }
    public string Title { get; set; } = "";
    public string Notes { get; set; } = "";
    public string Status { get; set; } = "Todo";
    public string Priority { get; set; } = "Normal";
    public int SortOrder { get; set; }
    public DateOnly? DueDate { get; set; }
    public int Revision { get; set; } = 1;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedUtc { get; set; }
}

public sealed class CrmEvidence : ICrmOwned
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid CaseId { get; set; }
    public string Title { get; set; } = "";
    public string Url { get; set; } = "";
    public string Note { get; set; } = "";
    public int Revision { get; set; } = 1;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class CrmActivity : ICrmOwned
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid? ActorUserId { get; set; }
    public Guid CaseId { get; set; }
    public Guid? ActionId { get; set; }
    public string Kind { get; set; } = "";
    public string Summary { get; set; } = "";
    public string MentionsJson { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

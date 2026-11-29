namespace TopProblem.Core;

// A recorded admission proves which account-owned run brought a thread into a workspace.
// This is an access boundary, not a statement about a platform's commercial data license.
public sealed class WorkspaceCollectionItem
{
    public Guid WorkspaceId { get; set; }
    public Guid RunId { get; set; }
    public Guid? LiveRunId { get; set; }
    public Guid? LegacyReviewId { get; set; }
    public Guid? OwnedCrawlId { get; set; }
    public string ContentId { get; set; } = "";
    public Guid UserId { get; set; }
    public string OwnerKey { get; set; } = "";
    public Guid? CrawlRunId { get; set; }
    public string Basis { get; set; } = "LiveCollection";
    public string ObservationHash { get; set; } = "";
    public DateTime AdmittedUtc { get; set; } = DateTime.UtcNow;
}

// Created atomically with an authenticated crawl, never inferred from the worker's identity.
public sealed class WorkspaceCrawlScope
{
    public Guid CrawlRunId { get; set; }
    public Guid WorkspaceId { get; set; }
    public Guid UserId { get; set; }
    public string? RequiredContentId { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class WorkspaceLegacyReview
{
    public Guid Id { get; set; }
    public Guid WorkspaceId { get; set; }
    public Guid UserId { get; set; }
    public string RequestHash { get; set; } = "";
    public string Reason { get; set; } = "";
    public int ImportedRoots { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class WorkspaceContentGrant
{
    public Guid WorkspaceId { get; set; }
    public string ContentId { get; set; } = "";
    public string Source { get; set; } = "";
    public Guid AdmissionRunId { get; set; }
    public string Status { get; set; } = "Active";
    public int Revision { get; set; } = 1;
    public string RevocationReason { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime? RevokedUtc { get; set; }
}

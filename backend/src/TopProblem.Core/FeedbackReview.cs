namespace TopProblem.Core;

public sealed class FeedbackAnnotation
{
    public Guid WorkspaceId { get; set; }
    public Guid BrandId { get; set; }
    public Guid UserId { get; set; }
    public string ContentId { get; set; } = "";
    public string PostId { get; set; } = "";
    public string SourceRevision { get; set; } = "";
    public int Revision { get; set; }
    public string Decision { get; set; } = "NeedsReview";
    public string Relevance { get; set; } = "Uncertain";
    public string Sentiment { get; set; } = "Unknown";
    public string Intent { get; set; } = "Unknown";
    public string Aspect { get; set; } = "";
    public string TagsJson { get; set; } = "[]";
    public string Note { get; set; } = "";
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class FeedbackReviewReceipt
{
    public Guid WorkspaceId { get; set; }
    public Guid UserId { get; set; }
    public string OperationKey { get; set; } = "";
    public string RequestHash { get; set; } = "";
    public string ResultJson { get; set; } = "[]";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

// Stores dependency identifiers, never a second retained copy of customer text.
public sealed class FeedbackReviewSnapshot
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid WorkspaceId { get; set; }
    public Guid UserId { get; set; }
    public Guid BrandId { get; set; }
    public int BrandRevision { get; set; }
    public string BrandName { get; set; } = "";
    public string PostId { get; set; } = "";
    public string ActorStampHash { get; set; } = "";
    public string PolicyHash { get; set; } = "";
    public string Fingerprint { get; set; } = "";
    public string ItemsJson { get; set; } = "[]";
    public string AnnotationHash { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresUtc { get; set; }
}

public sealed record ReviewSnapshotItem(string ContentId, string SourceRevision, bool ContextOnly);
public sealed record ReviewedEvidence(FeedbackReviewSnapshot Snapshot, Content Post, Content[] Anchors, Content[] Context);

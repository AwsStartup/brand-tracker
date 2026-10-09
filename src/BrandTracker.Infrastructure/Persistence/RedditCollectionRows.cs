namespace BrandTracker.Infrastructure.Persistence;

public sealed class RedditCollectionRun
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid BrandId { get; set; }
    public Guid JobId { get; set; }
    public string Url { get; set; } = "";
    public string PostId { get; set; } = "";
    public string Status { get; set; } = "queued";
    public string? StopReason { get; set; }
    public string Limits { get; set; } = "{}";
    public string Checkpoint { get; set; } = "{}";
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public sealed class RedditStoredDocument
{
    public Guid TenantId { get; set; }
    public Guid BrandId { get; set; }
    public Guid RunId { get; set; }
    public string ExternalId { get; set; } = "";
    public string RootPostId { get; set; } = "";
    public string? ParentExternalId { get; set; }
    public string Kind { get; set; } = "";
    public string Origin { get; set; } = "";
    public string Document { get; set; } = "{}";
}

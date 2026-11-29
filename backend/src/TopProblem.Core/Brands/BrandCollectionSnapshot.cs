namespace TopProblem.Core;

// An optional server-resolved selection. No client-supplied identity or raw query is trusted.
public sealed record BrandIdentityRunSelection(Guid BrandId, int ProfileRevision, int QueryIndex = 0);

// One immutable receipt per live run. OwnerKey joins the existing (including local) run contract.
public sealed class BrandCollectionSnapshot
{
    public Guid Id { get; set; }
    public string OwnerKey { get; set; } = "";
    public Guid UserId { get; set; }
    public Guid BrandId { get; set; }
    public int ProfileRevision { get; set; }
    public string SnapshotJson { get; set; } = "";
    public string SnapshotHash { get; set; } = "";
    public DateTime CreatedUtc { get; set; }
}

public sealed record BrandCollectionQuery(string Platform, string Query, string Origin, string Sort, string TimeRange);
public sealed record BrandCollectionPlan(string Version, Guid BrandId, int ProfileRevision, string DefinitionHash,
    BrandIdentityDefinition Definition, BrandCollectionQuery[] Queries, int SearchLimit, int PostsPerPlatform,
    DateTime CapturedUtc, int MaxCommentsPerPost = 50, int MaxRequestsPerPost = 6);

namespace TopProblem.Core;

// Append-only revisions. Publishing moves a separate compare-and-swap pointer.
public sealed class SystemConfigRevision
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Kind { get; set; } = "";
    public int Revision { get; set; }
    public int SchemaVersion { get; set; } = 1;
    public string ValuesJson { get; set; } = "{}";
    public string Hash { get; set; } = "";
    public string State { get; set; } = "Draft";
    public Guid ActorId { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public int? RestoredFrom { get; set; }
}

public sealed class SystemConfigPointer
{
    public string Kind { get; set; } = "";
    public int Revision { get; set; }
}

public sealed record GraphPolicy(int MaxPrimaryNodes = 80, string DefaultDimension = "3d", string Motion = "system", bool Particles = true);
public sealed record ReviewPolicy(int MaxAnchors = 80, int SnapshotMinutes = 30, int MaxParentDepth = 12);
public sealed record EffectiveEvidencePolicy(GraphPolicy Graph, ReviewPolicy Review, string GraphHash, string ReviewHash);

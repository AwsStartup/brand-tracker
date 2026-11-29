namespace TopProblem.Core;

// Immutable execution authority captured with the analysis submission, not inferred by a worker.
public sealed class WorkspaceAnalysisScope
{
    public Guid AnalysisRunId { get; set; }
    public Guid WorkspaceId { get; set; }
    public Guid UserId { get; set; }
    public string ActorStampHash { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

namespace TopProblem.Core;

// Deliberately has no Enabled/NextRun/lease fields; never consumed by collection workers.
public sealed class TopicWatchDraft
{
    public Guid TopicId { get; set; }
    public string PlanJson { get; set; } = "";
    public int TopicRevision { get; set; }
    public int Revision { get; set; } = 1;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

namespace TopProblem.Core;

// Durable per-schedule observation state. Never delete the source content when a watch stops.
public sealed class ScheduledPost
{
    public Guid ScheduleId { get; set; }
    public string ExternalId { get; set; } = "";
    public Guid? LastRunId { get; set; }
    public DateTime NextDueUtc { get; set; } = DateTime.UtcNow;
    public int Continuations { get; set; }
    public int Retries { get; set; }
    public string? StopReason { get; set; }
}

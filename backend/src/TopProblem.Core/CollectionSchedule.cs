namespace TopProblem.Core;

public sealed class CollectionSchedule
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string Source { get; set; } = "hackernews";
    public string? Community { get; set; }
    public string Sort { get; set; } = "top";
    public string Mode { get; set; } = "listing";
    public string? Query { get; set; }
    public string TimeRange { get; set; } = "all";
    public bool Enabled { get; set; } = true;
    public int IntervalMinutes { get; set; } = 360;
    public int MaxPosts { get; set; } = 2;
    public int MaxComments { get; set; } = 20;
    public int MaxRequests { get; set; } = 30;
    public DateTime NextRunUtc { get; set; } = DateTime.UtcNow;
    public DateTime? LeaseUntilUtc { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}
public sealed class CollectionCheck
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ScheduleId { get; set; }
    public DateTime StartedUtc { get; set; } = DateTime.UtcNow;
    public DateTime? FinishedUtc { get; set; }
    public string State { get; set; } = "Checking";
    public string? ErrorCode { get; set; }
    public int Found { get; set; }
    public int SkippedExisting { get; set; }
    public int Queued { get; set; }
    public int RefreshQueued { get; set; }
    public int Continued { get; set; }
    public int Retried { get; set; }
    public int Blocked { get; set; }
    public int Monitored { get; set; }
    public string SelectedIdsJson { get; set; } = "[]";
}

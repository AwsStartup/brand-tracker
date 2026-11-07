namespace TopProblem.Core;

public sealed class TopicFollow
{
    public Guid TopicId { get; set; }
    public string PlanJson { get; set; } = "";
    public int TopicRevision { get; set; }
    public int DraftRevision { get; set; }
    public int Revision { get; set; } = 1;
    public bool Enabled { get; set; }
    public bool EmailEnabled { get; set; }
    public DateTime EmailEnabledUtc { get; set; }
    public DateTime NextRunUtc { get; set; }
    public string Status { get; set; } = "Active";
}

public sealed class TopicFollowCycle
{
    public Guid RunId { get; set; }
    public Guid TopicId { get; set; }
    public DateTime CreatedUtc { get; set; }
    public DateTime? CompletedUtc { get; set; }
    public DateTime? ReadUtc { get; set; }
    public int PlannedCredits { get; set; }
    public string State { get; set; } = "Queued";
    public int NewPosts { get; set; }
    public int ChangedPosts { get; set; }
    public string PostIdsJson { get; set; } = "[]";
}

public sealed class TopicFollowObservation
{
    public Guid TopicId { get; set; }
    public string PostId { get; set; } = "";
    public string Fingerprint { get; set; } = "";
}

namespace TopProblem.Core;

public sealed class ResearchTopic
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Name { get; set; } = "";
    public string Question { get; set; } = "";
    public string Mode { get; set; } = "feedback";
    public string Focus { get; set; } = "";
    public int Revision { get; set; } = 1;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class ResearchTopicAnswer
{
    public Guid TopicId { get; set; }
    public Guid RunId { get; set; }
    public DateTime AddedUtc { get; set; } = DateTime.UtcNow;
}

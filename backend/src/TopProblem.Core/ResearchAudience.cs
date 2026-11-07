namespace TopProblem.Core;

// A research scope, not an inferred demographic or a collection of user identities.
public sealed class ResearchAudience
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string MembersJson { get; set; } = "[]";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

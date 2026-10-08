namespace TopProblem.Core;

public sealed class LiveResearchRun
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string OwnerKey { get; set; } = "";
    public Guid? UserId { get; set; }
    public bool Admin { get; set; }
    public string RequestKey { get; set; } = "";
    public string RequestHash { get; set; } = "";
    public string RequestJson { get; set; } = "{}";
    public string ProgressJson { get; set; } = "[]";
    public string PostIdsJson { get; set; } = "[]";
    public string State { get; set; } = "Queued";
    public string? ErrorCode { get; set; }
    public Guid? UsageId { get; set; }
    public Guid? AnswerRunId { get; set; }
    public bool CancelRequested { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresUtc { get; set; } = DateTime.UtcNow.AddHours(1);
}
public sealed record LiveResearchRequest(string Q, string[] Platforms, string RequestKey, bool Synthesize = false,
    int PostsPerPlatform = 1, string[]? SeedUrls = null, string? Focus = null);
public sealed record LivePlatformProgress(string Source, string State, int Found = 0, int Collected = 0, string? Detail = null);
public sealed record SocialSearchResult(string[] Urls, string? Limitation = null);
public interface ISocialSearch
{
    bool CanSearch(string source);
    Task<SocialSearchResult> SearchAsync(string source, string question, int limit, CancellationToken ct);
}

using System.Text.Json;

namespace TopProblem.Core;

public sealed class Content
{
    public string Id { get; set; } = "";
    public string Source { get; set; } = "reddit";
    public string ExternalId { get; set; } = "";
    public string Kind { get; set; } = "Comment";
    public string? PostId { get; set; }
    public string? ParentId { get; set; }
    public string? Author { get; set; }
    public string? Title { get; set; }
    public string? Body { get; set; }
    public string? Community { get; set; }
    public string? Permalink { get; set; }
    public int? Score { get; set; }
    public int? ReportedComments { get; set; }
    public DateTime? CreatedUtc { get; set; }
    public DateTime RetrievedUtc { get; set; }
    public DateTime? SourceObservedUtc { get; set; }
    public DateTime ExpiresUtc { get; set; }
    public string Availability { get; set; } = "Available";
    public string ContentHash { get; set; } = "";
    public int Version { get; set; } = 1;
    public string? RawJson { get; set; }
    public string FilterDecision { get; set; } = "Keep";
    public string FilterReasons { get; set; } = "[]";
    public string SignalLabels { get; set; } = "[]";
    public string? Topic { get; set; }
}

public sealed class CrawlRun
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string IdempotencyKey { get; set; } = "";
    public string RequestHash { get; set; } = "";
    public string PostExternalId { get; set; } = "";
    public string? SourceUrl { get; set; }
    public string Source { get; set; } = "reddit";
    public string? CursorJson { get; set; }
    public string State { get; set; } = "Queued";
    public int MaxComments { get; set; } = 500;
    public int MaxRequests { get; set; } = 40;
    public int RequestCount { get; set; }
    public int ObservedComments { get; set; }
    public bool InitialFetched { get; set; }
    public string PendingJson { get; set; } = "[]";
    public string UnavailableJson { get; set; } = "[]";
    public string? ErrorCode { get; set; }
    public string? Topic { get; set; }
    public bool CancelRequested { get; set; }
    [System.Text.Json.Serialization.JsonIgnore]
    public Guid? ExecutionToken { get; set; }
    public DateTime? ExecutionLeaseUntilUtc { get; set; }
    public DateTime? NextAttemptUtc { get; set; }
    public DateTime? RecoveryDeadlineUtc { get; set; }
    public int RecoveryAttempts { get; set; }
    public int? RecoveryPolicyRevision { get; set; }
    public int? RecoveryMaxAttempts { get; set; }
    public int? RecoveryWindowMinutes { get; set; }
    public string? RecoveryReason { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class MetricSnapshot
{
    public long Id { get; set; }
    public string ContentId { get; set; } = "";
    public DateTime ObservedUtc { get; set; }
    public int? Score { get; set; }
    public int? ReportedComments { get; set; }
    public string? EngagementJson { get; set; }
}

public sealed record PendingItem(string Id, string Kind = "more");
public sealed record RedditPage(IReadOnlyList<Content> Contents, IReadOnlyList<PendingItem> Pending)
{
    // A tool page must replay through the same provider when a comment budget splits it.
    public PendingItem? Replay { get; init; }
    public string? Warning { get; init; }
}
public sealed record FilterResult(string Decision, string[] Reasons, string[] Signals);
public sealed record CommentView(string Id, string? ParentId, int? Depth, string ParentState, string? Body,
    string? Author, int? Score, DateTime? CreatedUtc, string? Permalink, string FilterDecision, string[] Signals,
    DateTime? RetrievedUtc = null, DateTime? SourceObservedUtc = null, YouTubeMetadata? YouTube = null, EngagementInfo? Engagement = null);
public sealed record YouTubeMetadata(string? PublishedTime, string? Likes, bool? CreatorHeart)
{
    public static YouTubeMetadata? From(Content c) => c.Source == "youtube" && c.RawJson != null && c.Availability == "Available"
        ? JsonSerializer.Deserialize<YouTubeMetadata>(c.RawJson, new JsonSerializerOptions(JsonSerializerDefaults.Web)) : null;
}
public sealed record ThreadMetrics(int Comments, int KnownParticipants, int UnknownAuthorComments,
    int Replies, int UnresolvedParents, int? MaxDepth, double? ReplyRatio);

public sealed class RequestBudget(int maximum, Func<CancellationToken, Task>? authorize = null, Func<CancellationToken, Task>? validate = null)
{
    public int Used { get; private set; }
    public int Remaining => Math.Max(0, maximum - Used);
    public void Take()
    {
        if (Used >= maximum) throw new BudgetExceededException();
        Used++;
    }
    public async Task TakeAsync(CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        if (Used >= maximum) throw new BudgetExceededException();
        if (authorize != null) await authorize(token);
        Take();
    }
    public async Task<bool> TryTakeAsync(CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        if (Used >= maximum) return false;
        if (authorize != null) await authorize(token);
        if (Used >= maximum) return false;
        Used++;
        return true;
    }
    public Task ValidateAsync(CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        return validate?.Invoke(token) ?? Task.CompletedTask;
    }
}
public sealed class BudgetExceededException : Exception;
public sealed class SourceException(string code) : Exception(code)
{
    public string Code { get; } = code;
    public DateTime? RetryAfterUtc { get; init; }
}

public interface IRedditClient
{
    Task<RedditPage> FetchThreadAsync(string postId, RequestBudget budget, CancellationToken cancellationToken);
    Task<RedditPage> FetchMoreAsync(string postId, IReadOnlyList<PendingItem> items, RequestBudget budget, CancellationToken cancellationToken);
}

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
    int PostsPerPlatform = 1, string[]? SeedUrls = null, string? Focus = null, string? SearchQuery = null, int SearchLimit = 10,
    Dictionary<string,string>? Sorts = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    Dictionary<string,string>? TimeRanges = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    BrandIdentityRunSelection? Identity = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    string? CollectionMode = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    string? PublishedWindow = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingDefault)]
    bool NewestFirst = false,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    string? EngagementPriority = null);
public sealed record LivePlatformProgress(string Source, string State, int Found = 0, int Collected = 0, string? Detail = null,
    SocialSearchResult? Search = null, string[]? CollectedUrls = null, Guid? ActiveCrawlId = null,
    int Attempted = 0, int AttemptLimit = 0, int ObservedComments = 0, int Requests = 0, bool PostFetched = false,
    string[]? ExcludedByDateUrls = null);

public static class CollectionPublicationWindow
{
    public static bool IsValid(string? window) => window is null or "all" or "today" or "this-week" or "last-7-days" or "last-30-days" or "last-6-months" or "last-year";

    public static DateTime? StartUtc(string? window, DateTime referenceUtc)
    {
        // Vietnam currently observes UTC+7 year-round. Weeks start on Monday.
        var localTime = referenceUtc.AddHours(7);
        var localDay = localTime.Date;
        return window switch
        {
            "today" => localDay.AddHours(-7),
            "this-week" => localDay.AddDays(-((int)localDay.DayOfWeek + 6) % 7).AddHours(-7),
            "last-7-days" => referenceUtc.AddDays(-7),
            "last-30-days" => referenceUtc.AddDays(-30),
            "last-6-months" => localTime.AddMonths(-6).AddHours(-7),
            "last-year" => localTime.AddYears(-1).AddHours(-7),
            _ => null
        };
    }

    public static string? NativeRange(string? window) => window switch
    {
        "today" => "day",
        "this-week" or "last-7-days" => "week",
        "last-6-months" or "last-year" => "year",
        // A platform's calendar month can be shorter than 30 days.
        _ => null
    };

    public static DateTime? ValidDate(DateTime? date, DateTime now) =>
        date is {} value && value >= DateTime.UnixEpoch && value <= now ? value : null;
}
public static class CollectionLoadOptions
{
    public const int MaxPostsPerSource = 5;
    public const int ExtraAttemptsPerSource = 2;

    public static bool IsValidPriority(string? priority) => priority is null or "views" or "comments";
}
public sealed record NativeSearchHit(string Url, int Rank, string? Title = null, string? Snippet = null,
    string? Community = null, int? Score = null, int? ReportedComments = null, DateTime? PublishedUtc = null)
{
    [System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public long? ViewCount { get; init; }
    public int? NativePosition { get; init; }
    public int? ObservationBatch { get; init; }
    public string? PositionScope { get; init; }
    public string? ObservationMethod { get; init; }
}
public sealed record SocialSearchResult(string[] Urls, string? Limitation = null, NativeSearchHit[]? Hits = null,
    string? Query = null, string? SearchUrl = null, string Ranking = "platform-relevance", DateTime? ObservedUtc = null, string TimeRange = "all")
{
    public DateTime? RetryAfterUtc { get; init; }
    public string? ContextMode { get; init; }
    public string? Locale { get; init; }
}
public interface ISocialSearch
{
    bool CanSearch(string source);
    Task<SocialSearchResult> SearchAsync(string source, string question, int limit, CancellationToken ct, string sort = "relevance", string timeRange = "all");
}

// Explicit public-index discovery is a different operation from searching an authenticated platform.
public interface IPublicSocialSearch
{
    Task<SocialSearchResult> SearchPublicAsync(string source, string question, int limit, CancellationToken ct);
}

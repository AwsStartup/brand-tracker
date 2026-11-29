namespace TopProblem.Core;

public interface ISecretCipher
{
    string Protect(string purpose, string plaintext);
    string Unprotect(string purpose, string ciphertext);
}

public sealed record CrawlApiProviderSpec(
    string Id,
    string Name,
    string TierLabel,
    string FreeQuotaSummary,
    string DocsUrl,
    bool RequiresKey,
    int DefaultDailyLimit,
    int DefaultMonthlyLimit,
    int SearchPriority,
    int FetchPriority,
    bool PublicDiscovery,
    string[] SearchSources,
    string[] FetchSources,
    string[] SecretFields);

public static class CrawlApiCatalog
{
    public static readonly IReadOnlyList<CrawlApiProviderSpec> All =
    [
        new("youtube-data-api", "YouTube Data API v3", "Official Free Tier", "10.000 units/ngày miễn phí (1 unit = 100 bình luận)",
            "https://developers.google.com/youtube/v3/getting-started", true, 10_000, 300_000, 15, 10, false,
            ["youtube"], ["youtube"], ["apiKey"]),
        new("serper-search", "Serper.dev Google Search API", "Free Trial Credits", "2.500 truy vấn miễn phí khi đăng ký",
            "https://serper.dev", true, 250, 2_500, 20, 100, true,
            ["facebook", "tiktok", "threads", "reddit", "youtube"], [], ["apiKey"]),
        new("tavily-search", "Tavily AI Search API", "Official Free Tier", "1.000 truy vấn miễn phí / tháng",
            "https://tavily.com", true, 100, 1_000, 25, 100, true,
            ["facebook", "tiktok", "threads", "reddit", "youtube"], [], ["apiKey"]),
        new("brave-search", "Brave Search Data API", "Free Plan / Trial", "2.000 truy vấn miễn phí / tháng",
            "https://brave.com/search/api/", true, 150, 2_000, 30, 100, true,
            ["facebook", "tiktok", "threads", "reddit", "youtube"], [], ["apiKey"]),
        new("exa-search", "Exa.ai Search API", "Free Trial Credits", "Gói credit miễn phí tìm liên kết MXH chính xác",
            "https://exa.ai", true, 100, 1_000, 35, 100, true,
            ["facebook", "tiktok", "threads", "reddit", "youtube"], [], ["apiKey"]),
        new("hn-algolia", "Hacker News Algolia API", "Official Free API", "Miễn phí 100%, không cần API key",
            "https://hn.algolia.com/api", false, 5_000, 100_000, 10, 100, true,
            ["hackernews"], [], []),
        new("reddit-oauth", "Reddit Official Data API (OAuth2)", "Official Free Tier", "100 requests/phút cho ứng dụng OAuth đã đăng ký",
            "https://www.reddit.com/prefs/apps", true, 5_000, 100_000, 12, 12, false,
            ["reddit"], ["reddit"], ["clientId", "clientSecret", "userAgent", "refreshToken"]),
        new("apify-social", "Apify Social Scrapers (Free Tier)", "Free Monthly Credits", "$5 credit miễn phí tự cấp lại mỗi tháng (FB/TikTok/Threads)",
            "https://apify.com/pricing", true, 50, 400, 100, 20, false,
            [], ["facebook", "tiktok", "threads"], ["apiKey", "facebookActor", "tiktokActor", "threadsActor"]),
        new("scrapecreators-social", "ScrapeCreators Social API", "Free Trial Credits", "Gói credit dùng thử đọc bình luận TikTok/FB/Threads/Reddit không cần cookie",
            "https://scrapecreators.com", true, 100, 1_000, 100, 25, false,
            [], ["tiktok", "facebook", "threads", "reddit"], ["apiKey"]),
        new("ensembledata-social", "EnsembleData Social API", "Free Trial Units", "Gói units miễn phí mỗi ngày trong kỳ dùng thử (TikTok/Threads/YT/Reddit)",
            "https://ensembledata.com", true, 100, 1_500, 100, 30, false,
            [], ["tiktok", "threads", "youtube", "reddit"], ["apiKey"])
    ];

    public static CrawlApiProviderSpec? Find(string? id) =>
        All.FirstOrDefault(p => string.Equals(p.Id, id, StringComparison.Ordinal));
}

public sealed class CrawlApiProviderRow
{
    public string ProviderId { get; set; } = "";
    public bool Enabled { get; set; }
    public string? EncryptedSecretsJson { get; set; }
    public string? KeyHint { get; set; }
    public int DailyQuotaLimit { get; set; }
    public int MonthlyQuotaLimit { get; set; }
    public int WarningPercent { get; set; } = 80;
    public int CutoffPercent { get; set; } = 95;
    public DateTime? LastProbeUtc { get; set; }
    public string? LastProbeState { get; set; }
    public string? LastProbeMessage { get; set; }
    public int Revision { get; set; } = 1;
    public Guid? UpdatedBy { get; set; }
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class CrawlApiQuotaBucket
{
    public string ProviderId { get; set; } = "";
    public string PeriodKind { get; set; } = "Day"; // Day | Month
    public string PeriodKey { get; set; } = "";     // yyyy-MM-dd | yyyy-MM
    public long UnitsUsed { get; set; }
    public long CallsCount { get; set; }
    public long BlockedCalls { get; set; }
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class CrawlSourceSessionRow
{
    public string Source { get; set; } = ""; // facebook | tiktok | threads | reddit | youtube
    public bool Enabled { get; set; }
    public string? EncryptedPayload { get; set; }
    public string? AccountHint { get; set; }
    public int CookieCount { get; set; }
    public bool HasProxy { get; set; }
    public bool HasMsToken { get; set; }
    public string? UserAgent { get; set; }
    public DateTime? EarliestExpiryUtc { get; set; }
    public string Status { get; set; } = "Missing"; // Missing | Active | Frozen | Expired
    public string? FreezeReason { get; set; }
    public DateTime? FrozenUtc { get; set; }
    public DateTime? LastVerifiedUtc { get; set; }
    public long Revision { get; set; } = 1;
    public Guid? UpdatedBy { get; set; }
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class VnPayTransaction
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public string TxnRef { get; set; } = "";
    public long AmountVnd { get; set; }
    public string? VnpTransactionNo { get; set; }
    public string? BankCode { get; set; }
    public string? CardType { get; set; }
    public string? ResponseCode { get; set; }
    public string? TransactionStatus { get; set; }
    public string? PayDate { get; set; }
    public string State { get; set; } = "Pending"; // Pending | Applied | Failed | InvalidSignature | Review
    public string? ClientIp { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedUtc { get; set; }
}

public sealed class StoredArtifact
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? WorkspaceId { get; set; }
    public Guid? OwnerUserId { get; set; }
    public string Kind { get; set; } = "ThreadExport"; // RawCrawlBatch | ThreadExport | EvidenceAttachment | Report
    public string? ContentId { get; set; }
    public string StorageBackend { get; set; } = "Local"; // Local | S3
    public string ObjectKey { get; set; } = "";
    public string ContentType { get; set; } = "application/json";
    public long ByteLength { get; set; }
    public string Sha256 { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ExpiresUtc { get; set; }
    public DateTime? PurgedUtc { get; set; }
}

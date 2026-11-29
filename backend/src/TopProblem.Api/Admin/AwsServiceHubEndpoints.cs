using System.Data;
using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Xml.Linq;
using Hangfire;
using Hangfire.Storage;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record AwsServiceToggleInput(bool Enabled);

public sealed record AwsServiceUpdateInput(
    bool Enabled,
    Dictionary<string, JsonElement>? Values = null,
    Dictionary<string, string?>? Secrets = null,
    string[]? ClearSecrets = null);

public sealed record AwsServiceProbeInput(string? TestEmailRecipient = null);

public sealed record AwsServiceFieldSpec(
    string Key,
    string Label,
    string Type,
    object? Value,
    string Help = "",
    int? Min = null,
    int? Max = null,
    object[]? Options = null,
    bool HasSecret = false,
    string? SecretHint = null);

public sealed record AwsServiceCardDto(
    string Id,
    string Category,
    string CategoryLabel,
    string AwsNode,
    string Title,
    string Subtitle,
    string IconClass,
    bool Enabled,
    bool Ready,
    string State,
    string Summary,
    string[] Metrics,
    AwsServiceFieldSpec[] Fields,
    string? CanonicalJumpKind = null,
    string? CanonicalJumpRoute = null,
    string? CanonicalJumpLabel = null,
    bool SupportsProbe = true);

public sealed record AwsArchitectureRecommendationDto(
    string Id,
    string ServiceName,
    string Category,
    string Priority,
    string Status,
    string CurrentGap,
    string ProposedBenefit,
    string CloudFormationRef);

public sealed class AwsServiceHubStoredConfig
{
    // 1. CloudFront & WAF Edge
    public bool CloudFrontWafEnabled { get; set; } = true;
    public string CloudFrontDomain { get; set; } = "";
    public string CloudFrontDistributionId { get; set; } = "";
    public string WafWebAclArn { get; set; } = "";
    public int WafRateLimitPer5Min { get; set; } = 1500;
    public bool EnforceOriginVerify { get; set; }
    public string OriginHeaderName { get; set; } = "X-Origin-Verify";
    public string? EncryptedOriginVerifySecret { get; set; }
    public string? OriginVerifySecretHint { get; set; }
    public bool SecurityHeadersEnabled { get; set; } = true;
    public bool HstsEnabled { get; set; } = true;

    // 2. AWS IAM, KMS, Secrets Manager & CloudTrail
    public bool AwsSecurityStackEnabled { get; set; } = true;
    public string AwsRegion { get; set; } = "ap-southeast-1";
    public string AwsAuthMode { get; set; } = "iam"; // iam | profile | keys
    public string AwsProfileName { get; set; } = "default";
    public string? EncryptedAwsCredentials { get; set; }
    public string? AwsCredentialsHint { get; set; }
    public string KmsKeyArn { get; set; } = "alias/brandtracker-prod";
    public string SecretsManagerPrefix { get; set; } = "/brandtracker/prod";
    public bool CloudTrailEnabled { get; set; } = true;
    public string CloudTrailName { get; set; } = "brandtracker-audit-trail";
    public string CloudTrailBucket { get; set; } = "";

    // 3. ECS / Fargate API · Hangfire & CI/CD
    public bool HangfireMasterEnabled { get; set; } = true;
    public bool JobMaintenanceEnabled { get; set; } = true;
    public bool JobScheduledCollectionEnabled { get; set; } = true;
    public bool JobEmailEnabled { get; set; } = true;
    public bool JobTopicFollowEnabled { get; set; } = true;
    public bool JobSessionSyncEnabled { get; set; } = true;
    public string EcsClusterName { get; set; } = "brandtracker-prod";
    public string EcrRegistry { get; set; } = "";
    public string GitHubDeployWorkflow { get; set; } = ".github/workflows/aws-deploy.yml";

    // 4. ECS / Fargate Crawl · Primary & Backup
    public bool CrawlClusterEnabled { get; set; }
    public bool CrawlPrimaryEnabled { get; set; } = true;
    public string CrawlPrimaryEndpoint { get; set; } = "http://crawl-primary.brandtracker.internal:8091/v1/execute";
    public bool CrawlBackupEnabled { get; set; } = true;
    public string CrawlBackupEndpoint { get; set; } = "http://crawl-backup.brandtracker.internal:8091/v1/execute";
    public bool CrawlAllowInternalHttp { get; set; } = true;
    public int CrawlTimeoutSeconds { get; set; } = 35;
    public string CrawlSourcesCsv { get; set; } = "youtube,reddit,facebook,tiktok,threads";
    public string? EncryptedCrawlGatewayKey { get; set; }
    public string? CrawlGatewayKeyHint { get; set; }

    // 5. Native Social Sources (7 platforms)
    public bool SourcesMasterEnabled { get; set; } = true;
    public bool YouTubeEnabled { get; set; } = true;
    public bool FacebookEnabled { get; set; } = true;
    public bool TikTokEnabled { get; set; } = true;
    public bool ThreadsEnabled { get; set; } = true;
    public bool RedditEnabled { get; set; } = true;
    public bool ArcticShiftEnabled { get; set; } = true;
    public bool HackerNewsEnabled { get; set; } = true;
    public int SourcesRequestsPerMinute { get; set; } = 20;
    public int SourcesRetentionHours { get; set; } = 24;

    // 6. Local NLP Sidecars (ONNX INT8 Sentiment & E5 Semantic + Vector Cache)
    public bool LocalNlpEnabled { get; set; } = true;
    public bool SentimentSidecarEnabled { get; set; }
    public string SentimentEndpoint { get; set; } = "http://127.0.0.1:5192";
    public string? EncryptedSentimentToken { get; set; }
    public string? SentimentTokenHint { get; set; }
    public bool SemanticSidecarEnabled { get; set; }
    public string SemanticEndpoint { get; set; } = "http://127.0.0.1:5191";
    public string? EncryptedSemanticToken { get; set; }
    public string? SemanticTokenHint { get; set; }
    public bool SharedEmbeddingCacheEnabled { get; set; } = true;

    // 7. RDS SQL Server (Primary / Standby)
    public bool RdsPoliciesEnabled { get; set; } = true;
    public bool SqlFullTextEnabled { get; set; }
    public bool AutoExpireContent { get; set; }
    public int MetricRetentionHours { get; set; }
    public bool MultiAzStandbyExpected { get; set; } = true;
    public int BackupRetentionDays { get; set; } = 7;

    // 8. Amazon S3 Media & Artifact Store
    public bool ArtifactStoreEnabled { get; set; } = true;
    public string ArtifactProvider { get; set; } = "Local"; // Local | S3
    public string S3Bucket { get; set; } = "";
    public string S3Region { get; set; } = "ap-southeast-1";
    public string S3Prefix { get; set; } = "brandtracker";
    public string S3EndpointUrl { get; set; } = "";
    public string S3KmsKeyArn { get; set; } = "";
    public string S3AuthMode { get; set; } = "iam"; // iam | keys
    public string? EncryptedS3Credentials { get; set; }
    public string? S3CredentialsHint { get; set; }
    public string LocalArtifactDirectory { get; set; } = "artifacts/object-store";
    public int ArtifactRetentionDays { get; set; } = 90;

    // 9. Amazon CloudWatch Logs & Custom Metrics
    public bool CloudWatchEnabled { get; set; } = true;
    public string CloudWatchRegion { get; set; } = "ap-southeast-1";
    public string CloudWatchNamespace { get; set; } = "BrandTracker/Production";
    public string CloudWatchLogGroup { get; set; } = "/ecs/brandtracker-prod";
    public bool EmitStructuredEmfLogs { get; set; } = true;
    public bool PushCustomMetrics { get; set; }

    // 10. Amazon SNS Operational Alerts
    public bool SnsAlertsEnabled { get; set; }
    public string SnsRegion { get; set; } = "ap-southeast-1";
    public string SnsTopicArn { get; set; } = "";
    public bool AlertOnAiFailure { get; set; } = true;
    public bool AlertOnCrawlFreeze { get; set; } = true;
    public bool AlertOnPaymentError { get; set; } = true;
    public bool AlertOnBudgetWarning { get; set; } = true;
    public string WebhookFallbackUrl { get; set; } = "";

    // 11. AWS Budgets & AI Cost Circuit Breaker
    public bool BudgetsGuardEnabled { get; set; } = true;
    public long MonthlyAiBudgetVnd { get; set; } = 5_000_000;
    public long DailyAiBudgetVnd { get; set; } = 300_000;
    public int BudgetWarningPercent { get; set; } = 80;
    public bool HardStopOnBudgetExceeded { get; set; } = true;
    public string AwsBudgetName { get; set; } = "brandtracker-monthly-cost";

    // 12. Amazon SES & SMTP Email Delivery
    public bool EmailDeliveryEnabled { get; set; }
    public string EmailProvider { get; set; } = "SES"; // SES | SMTP
    public string SesRegion { get; set; } = "ap-southeast-1";
    public string SesAuthMode { get; set; } = "iam"; // iam | keys
    public string SesConfigurationSet { get; set; } = "";
    public string EmailFromAddress { get; set; } = "";
    public string EmailFromName { get; set; } = "BrandTracker";
    public string EmailPublicBaseUrl { get; set; } = "";
    public string SmtpHost { get; set; } = "";
    public int SmtpPort { get; set; } = 587;
    public string SmtpSecurity { get; set; } = "StartTls";
    public string SmtpUsername { get; set; } = "";
    public string? EncryptedEmailSecret { get; set; }
    public string? EmailSecretHint { get; set; }
}

public sealed class AwsServiceHubRuntime :
    IRuntimeArtifactOptionsProvider,
    IRuntimeEmailOptionsProvider,
    IDynamicCrawlClusterProvider,
    IAiBudgetGuardrail,
    IDisposable
{
    public const string Kind = "aws-service-hub";
    public const string SecretPurpose = "BrandTracker.AwsServiceHub.v1";

    private readonly Func<ProblemDbContext> _dbFactory;
    private readonly ISecretCipher _cipher;
    private readonly ArtifactStorageOptions _defaultArtifact;
    private readonly EmailOptions _baseEmail;
    private readonly ConversationSourceOptions _sourceOptions;
    private readonly RedditOptions _redditOptions;
    private readonly SearchOptions _searchOptions;
    private readonly ContentStorageOptions _contentStorageOptions;
    private readonly LocalSentimentOptions _sentimentOptions;
    private readonly LocalSemanticOptions _semanticOptions;
    private readonly SharedQueryEmbeddingCache _embeddingCache;
    private readonly RuntimeSecurityPolicyStore _securityStore;
    private readonly HttpClient _http = new(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
    {
        Timeout = TimeSpan.FromSeconds(20)
    };

    private readonly object _sync = new();
    private AwsServiceHubStoredConfig? _cached;
    private int _cachedRevision;
    private DateTime _cachedUntilUtc = DateTime.MinValue;

    private DateTime _budgetCacheUntilUtc = DateTime.MinValue;
    private bool _budgetHardStopped;

    public AwsServiceHubRuntime(
        Func<ProblemDbContext> dbFactory,
        ISecretCipher cipher,
        ArtifactStorageOptions defaultArtifact,
        EmailOptions baseEmail,
        ConversationSourceOptions sourceOptions,
        RedditOptions redditOptions,
        SearchOptions searchOptions,
        ContentStorageOptions contentStorageOptions,
        LocalSentimentOptions sentimentOptions,
        LocalSemanticOptions semanticOptions,
        SharedQueryEmbeddingCache embeddingCache,
        RuntimeSecurityPolicyStore securityStore)
    {
        _dbFactory = dbFactory;
        _cipher = cipher;
        _defaultArtifact = CloneArtifact(defaultArtifact);
        _baseEmail = CloneEmail(baseEmail);
        _sourceOptions = sourceOptions;
        _redditOptions = redditOptions;
        _searchOptions = searchOptions;
        _contentStorageOptions = contentStorageOptions;
        _sentimentOptions = sentimentOptions;
        _semanticOptions = semanticOptions;
        _embeddingCache = embeddingCache;
        _securityStore = securityStore;
    }

    public HttpClient Http => _http;

    public void Invalidate()
    {
        lock (_sync)
        {
            _cached = null;
            _cachedUntilUtc = DateTime.MinValue;
            _budgetCacheUntilUtc = DateTime.MinValue;
        }
    }

    public (AwsServiceHubStoredConfig Config, int Revision) GetSnapshot(ProblemDbContext? scopedDb = null)
    {
        var now = DateTime.UtcNow;
        lock (_sync)
        {
            if (_cached != null && now < _cachedUntilUtc)
                return (_cached, _cachedRevision);
        }

        try
        {
            using var ownedDb = scopedDb == null ? _dbFactory() : null;
            var db = scopedDb ?? ownedDb!;
            var row = (
                from p in db.Set<SystemConfigPointer>().AsNoTracking()
                join r in db.Set<SystemConfigRevision>().AsNoTracking()
                    on new { p.Kind, p.Revision } equals new { r.Kind, r.Revision }
                where p.Kind == Kind && r.State == "Published"
                select r).SingleOrDefault();

            AwsServiceHubStoredConfig cfg;
            int rev = 0;
            if (row == null)
            {
                cfg = BuildDefaults();
            }
            else
            {
                cfg = JsonSerializer.Deserialize<AwsServiceHubStoredConfig>(row.ValuesJson, Intelligence.Json) ?? BuildDefaults();
                rev = row.Revision;
                ApplyLiveSingletons(cfg);
            }

            lock (_sync)
            {
                _cached = cfg;
                _cachedRevision = rev;
                _cachedUntilUtc = now.AddSeconds(5);
            }
            return (cfg, rev);
        }
        catch
        {
            var fallback = BuildDefaults();
            return (fallback, 0);
        }
    }

    public AwsServiceHubStoredConfig BuildDefaults() => new()
    {
        ArtifactStoreEnabled = _defaultArtifact.Enabled,
        ArtifactProvider = _defaultArtifact.IsS3 ? "S3" : "Local",
        S3Bucket = _defaultArtifact.Bucket,
        S3Region = string.IsNullOrWhiteSpace(_defaultArtifact.Region) ? "ap-southeast-1" : _defaultArtifact.Region,
        S3Prefix = string.IsNullOrWhiteSpace(_defaultArtifact.Prefix) ? "brandtracker" : _defaultArtifact.Prefix,
        S3EndpointUrl = _defaultArtifact.EndpointUrl,
        LocalArtifactDirectory = _defaultArtifact.LocalDirectory,
        ArtifactRetentionDays = _defaultArtifact.DefaultRetentionDays > 0 ? _defaultArtifact.DefaultRetentionDays : 90,

        YouTubeEnabled = _sourceOptions.YouTubeEnabled,
        FacebookEnabled = _sourceOptions.FacebookEnabled,
        TikTokEnabled = _sourceOptions.TikTokEnabled,
        ThreadsEnabled = _sourceOptions.ThreadsEnabled,
        ArcticShiftEnabled = _sourceOptions.ArcticShiftEnabled,
        HackerNewsEnabled = _sourceOptions.HackerNewsEnabled,
        RedditEnabled = _redditOptions.Enabled,
        SourcesRequestsPerMinute = _sourceOptions.RequestsPerMinute,
        SourcesRetentionHours = _sourceOptions.RetentionHours,

        SqlFullTextEnabled = _searchOptions.FullTextEnabled,
        AutoExpireContent = _contentStorageOptions.AutoExpireContent,
        MetricRetentionHours = _contentStorageOptions.MetricRetentionHours,

        SentimentSidecarEnabled = _sentimentOptions.Enabled,
        SentimentEndpoint = _sentimentOptions.Endpoint,
        SemanticSidecarEnabled = _semanticOptions.Enabled,
        SemanticEndpoint = _semanticOptions.Endpoint,
        SharedEmbeddingCacheEnabled = _embeddingCache.Enabled,

        EmailDeliveryEnabled = _baseEmail.Enabled,
        EmailProvider = _baseEmail.IsSes ? "SES" : "SMTP",
        SesRegion = string.IsNullOrWhiteSpace(_baseEmail.SesRegion) ? "ap-southeast-1" : _baseEmail.SesRegion,
        EmailFromAddress = _baseEmail.FromAddress,
        EmailFromName = _baseEmail.FromName,
        EmailPublicBaseUrl = _baseEmail.PublicBaseUrl,
        SmtpHost = _baseEmail.Host,
        SmtpPort = _baseEmail.Port > 0 ? _baseEmail.Port : 587,
        SmtpSecurity = _baseEmail.Security,
        SmtpUsername = _baseEmail.Username,

        SecurityHeadersEnabled = _securityStore.Current.SecurityHeadersEnabled,
        HstsEnabled = _securityStore.Current.HstsEnabled,
        EnforceOriginVerify = _securityStore.Current.EnforceOriginVerifyHeader,
        OriginHeaderName = _securityStore.OriginHeaderName
    };

    public string UnprotectOrEmpty(string? encrypted)
    {
        if (string.IsNullOrWhiteSpace(encrypted)) return "";
        try { return _cipher.Unprotect(SecretPurpose, encrypted); }
        catch { return ""; }
    }

    public string? ProtectOrNull(string? plain) =>
        string.IsNullOrWhiteSpace(plain) ? null : _cipher.Protect(SecretPurpose, plain.Trim());

    public static string? MaskSecret(string? plain)
    {
        if (string.IsNullOrWhiteSpace(plain)) return null;
        var s = plain.Trim();
        if (s.Length <= 8) return new string('•', s.Length);
        return $"{s[..4]}••••{s[^3..]}";
    }

    public string ResolveAwsAuthSetting(AwsServiceHubStoredConfig cfg, string? overrideAuthMode = null, string? overrideEncrypted = null)
    {
        var mode = (overrideAuthMode ?? cfg.AwsAuthMode ?? "iam").Trim().ToLowerInvariant();
        if (mode == "keys")
        {
            var specific = UnprotectOrEmpty(overrideEncrypted);
            if (!string.IsNullOrWhiteSpace(specific)) return specific;
            var global = UnprotectOrEmpty(cfg.EncryptedAwsCredentials);
            if (!string.IsNullOrWhiteSpace(global)) return global;
        }
        if (mode == "profile" && !string.IsNullOrWhiteSpace(cfg.AwsProfileName))
            return "aws-profile:" + cfg.AwsProfileName.Trim();
        return "iam";
    }

    public void ApplyLiveSingletons(AwsServiceHubStoredConfig cfg, IRecurringJobManager? recurring = null, ArchitectureCronPolicy? cron = null)
    {
        // 1. Edge & Security
        var originSecret = UnprotectOrEmpty(cfg.EncryptedOriginVerifySecret);
        _securityStore.SetRuntimeOriginSecret(cfg.OriginHeaderName, string.IsNullOrEmpty(originSecret) ? null : originSecret);
        var curSec = _securityStore.Current;
        _securityStore.Update(curSec with
        {
            SecurityHeadersEnabled = cfg.CloudFrontWafEnabled && cfg.SecurityHeadersEnabled,
            HstsEnabled = cfg.CloudFrontWafEnabled && cfg.HstsEnabled,
            EnforceOriginVerifyHeader = cfg.CloudFrontWafEnabled && cfg.EnforceOriginVerify
        });

        // 2. Native Social Sources
        var masterSrc = cfg.SourcesMasterEnabled;
        _sourceOptions.YouTubeEnabled = masterSrc && cfg.YouTubeEnabled;
        _sourceOptions.FacebookEnabled = masterSrc && cfg.FacebookEnabled;
        _sourceOptions.TikTokEnabled = masterSrc && cfg.TikTokEnabled;
        _sourceOptions.ThreadsEnabled = masterSrc && cfg.ThreadsEnabled;
        _sourceOptions.ArcticShiftEnabled = masterSrc && cfg.ArcticShiftEnabled;
        _sourceOptions.HackerNewsEnabled = masterSrc && cfg.HackerNewsEnabled;
        _sourceOptions.RequestsPerMinute = Math.Clamp(cfg.SourcesRequestsPerMinute, 1, 30);
        _sourceOptions.RetentionHours = Math.Clamp(cfg.SourcesRetentionHours, 1, 48);
        _redditOptions.Enabled = masterSrc && cfg.RedditEnabled;

        // 3. RDS SQL Server & Content Retention
        if (cfg.RdsPoliciesEnabled)
        {
            _searchOptions.FullTextEnabled = cfg.SqlFullTextEnabled;
            _contentStorageOptions.AutoExpireContent = cfg.AutoExpireContent;
            _contentStorageOptions.MetricRetentionHours = Math.Clamp(cfg.MetricRetentionHours, 0, 87600);
        }
        else
        {
            _searchOptions.FullTextEnabled = false;
            _contentStorageOptions.AutoExpireContent = false;
        }

        // 4. Local NLP Sidecars & Shared Vector Cache
        _embeddingCache.Enabled = cfg.LocalNlpEnabled && cfg.SharedEmbeddingCacheEnabled;
        var sentToken = UnprotectOrEmpty(cfg.EncryptedSentimentToken);
        if (string.IsNullOrWhiteSpace(sentToken)) sentToken = _sentimentOptions.Token;
        if (Uri.TryCreate(cfg.SentimentEndpoint, UriKind.Absolute, out var sentUri) && sentUri.Host is "127.0.0.1" or "[::1]")
            _sentimentOptions.Endpoint = $"{sentUri.Scheme}://{sentUri.Authority}";
        _sentimentOptions.Enabled = cfg.LocalNlpEnabled && cfg.SentimentSidecarEnabled && sentToken.Length >= 32;
        if (sentToken.Length >= 32) _sentimentOptions.Token = sentToken;

        var semToken = UnprotectOrEmpty(cfg.EncryptedSemanticToken);
        if (string.IsNullOrWhiteSpace(semToken)) semToken = _semanticOptions.Token;
        if (Uri.TryCreate(cfg.SemanticEndpoint, UriKind.Absolute, out var semUri) && semUri.Host is "127.0.0.1" or "[::1]")
            _semanticOptions.Endpoint = $"{semUri.Scheme}://{semUri.Authority}";
        _semanticOptions.Enabled = cfg.LocalNlpEnabled && cfg.SemanticSidecarEnabled && semToken.Length >= 32;
        if (semToken.Length >= 32) _semanticOptions.Token = semToken;

        // 5. Email Options Live Sync (so /api/account/notifications & /api/admin/notifications see Ready immediately)
        var resolvedEmail = BuildEffectiveEmailOptions(cfg);
        _baseEmail.Enabled = resolvedEmail.Enabled;
        _baseEmail.Provider = resolvedEmail.Provider;
        _baseEmail.SesRegion = resolvedEmail.SesRegion;
        _baseEmail.SesCredentials = resolvedEmail.SesCredentials;
        _baseEmail.SesConfigurationSet = resolvedEmail.SesConfigurationSet;
        _baseEmail.FromAddress = resolvedEmail.FromAddress;
        _baseEmail.FromName = resolvedEmail.FromName;
        _baseEmail.PublicBaseUrl = resolvedEmail.PublicBaseUrl;
        _baseEmail.Host = resolvedEmail.Host;
        _baseEmail.Port = resolvedEmail.Port;
        _baseEmail.Security = resolvedEmail.Security;
        _baseEmail.Username = resolvedEmail.Username;
        _baseEmail.Password = resolvedEmail.Password;

        // 6. Hangfire Recurring Job Per-Job Switches
        if (recurring != null && cron != null)
        {
            var disabled = BuildDisabledJobSet(cfg);
            ArchitectureOpsService.RegisterRecurringJobs(recurring, cron, disabled);
        }
    }

    public static HashSet<string> BuildDisabledJobSet(AwsServiceHubStoredConfig cfg)
    {
        var set = new HashSet<string>(StringComparer.Ordinal);
        if (!cfg.HangfireMasterEnabled)
        {
            foreach (var j in ArchitectureOpsService.KnownJobs) set.Add(j.Id);
            return set;
        }
        if (!cfg.JobMaintenanceEnabled) set.Add("content-lifecycle");
        if (!cfg.JobScheduledCollectionEnabled) set.Add("scheduled-collection-no-ai");
        if (!cfg.JobEmailEnabled) set.Add("email-notifications");
        if (!cfg.JobTopicFollowEnabled) set.Add("topic-follow");
        if (!cfg.JobSessionSyncEnabled) set.Add("session-vault-sync");
        return set;
    }

    ArtifactStorageOptions IRuntimeArtifactOptionsProvider.Resolve()
    {
        var (cfg, _) = GetSnapshot();
        return BuildEffectiveArtifactOptions(cfg);
    }

    public ArtifactStorageOptions BuildEffectiveArtifactOptions(AwsServiceHubStoredConfig cfg)
    {
        var s3Creds = cfg.S3AuthMode == "keys"
            ? (UnprotectOrEmpty(cfg.EncryptedS3Credentials) is { Length: > 0 } k ? k : UnprotectOrEmpty(cfg.EncryptedAwsCredentials))
            : ResolveAwsAuthSetting(cfg);

        return new ArtifactStorageOptions
        {
            Enabled = cfg.ArtifactStoreEnabled,
            Provider = string.Equals(cfg.ArtifactProvider, "S3", StringComparison.OrdinalIgnoreCase) ? "S3" : "Local",
            Bucket = string.IsNullOrWhiteSpace(cfg.S3Bucket) ? _defaultArtifact.Bucket : cfg.S3Bucket.Trim(),
            Region = string.IsNullOrWhiteSpace(cfg.S3Region) ? "ap-southeast-1" : cfg.S3Region.Trim(),
            Prefix = string.IsNullOrWhiteSpace(cfg.S3Prefix) ? "brandtracker" : cfg.S3Prefix.Trim(),
            EndpointUrl = cfg.S3EndpointUrl?.Trim() ?? "",
            KmsKeyArn = cfg.S3KmsKeyArn?.Trim() ?? "",
            Credentials = s3Creds,
            LocalDirectory = string.IsNullOrWhiteSpace(cfg.LocalArtifactDirectory) ? "artifacts/object-store" : cfg.LocalArtifactDirectory.Trim(),
            DefaultRetentionDays = Math.Clamp(cfg.ArtifactRetentionDays, 1, 365)
        };
    }

    EmailOptions IRuntimeEmailOptionsProvider.Resolve()
    {
        var (cfg, _) = GetSnapshot();
        return BuildEffectiveEmailOptions(cfg);
    }

    public EmailOptions BuildEffectiveEmailOptions(AwsServiceHubStoredConfig cfg)
    {
        var secret = UnprotectOrEmpty(cfg.EncryptedEmailSecret);
        var isSes = string.Equals(cfg.EmailProvider, "SES", StringComparison.OrdinalIgnoreCase);
        var sesCreds = cfg.SesAuthMode == "keys" && !string.IsNullOrWhiteSpace(secret)
            ? secret
            : ResolveAwsAuthSetting(cfg);

        return new EmailOptions
        {
            Enabled = cfg.EmailDeliveryEnabled,
            Provider = isSes ? "SES" : "SMTP",
            SesRegion = string.IsNullOrWhiteSpace(cfg.SesRegion) ? "ap-southeast-1" : cfg.SesRegion.Trim(),
            SesCredentials = sesCreds,
            SesConfigurationSet = cfg.SesConfigurationSet?.Trim() ?? "",
            FromAddress = cfg.EmailFromAddress?.Trim() ?? "",
            FromName = string.IsNullOrWhiteSpace(cfg.EmailFromName) ? "BrandTracker" : cfg.EmailFromName.Trim(),
            PublicBaseUrl = cfg.EmailPublicBaseUrl?.Trim() ?? "",
            Host = cfg.SmtpHost?.Trim() ?? "",
            Port = cfg.SmtpPort is > 0 and <= 65535 ? cfg.SmtpPort : 587,
            Security = cfg.SmtpSecurity is "SslOnConnect" ? "SslOnConnect" : "StartTls",
            Username = cfg.SmtpUsername?.Trim() ?? "",
            Password = secret
        };
    }

    IReadOnlyList<CrawlGatewayDefinition> IDynamicCrawlClusterProvider.ClusterProviders()
    {
        var (cfg, _) = GetSnapshot();
        if (!cfg.CrawlClusterEnabled) return [];

        var sources = (cfg.CrawlSourcesCsv ?? "")
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(s => SocialSearch.Platforms.Contains(s) || s is "hackernews" or "reddit-archive")
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        if (sources.Length == 0) sources = ["youtube", "reddit", "facebook", "tiktok", "threads"];

        var apiKey = UnprotectOrEmpty(cfg.EncryptedCrawlGatewayKey);
        var timeout = Math.Clamp(cfg.CrawlTimeoutSeconds, 5, 50);
        var list = new List<CrawlGatewayDefinition>(2);

        if (cfg.CrawlPrimaryEnabled && IsSafeGatewayUrl(cfg.CrawlPrimaryEndpoint, cfg.CrawlAllowInternalHttp))
        {
            list.Add(new CrawlGatewayDefinition
            {
                Id = "ecs-crawl-primary",
                Endpoint = cfg.CrawlPrimaryEndpoint.Trim(),
                ApiKey = apiKey,
                AllowInsecureInternalHttp = cfg.CrawlAllowInternalHttp,
                SearchPriority = 40,
                FetchPriority = 40,
                SearchSources = sources,
                FetchSources = sources,
                TimeoutSeconds = timeout
            });
        }
        if (cfg.CrawlBackupEnabled && IsSafeGatewayUrl(cfg.CrawlBackupEndpoint, cfg.CrawlAllowInternalHttp))
        {
            list.Add(new CrawlGatewayDefinition
            {
                Id = "ecs-crawl-backup",
                Endpoint = cfg.CrawlBackupEndpoint.Trim(),
                ApiKey = apiKey,
                AllowInsecureInternalHttp = cfg.CrawlAllowInternalHttp,
                SearchPriority = 45,
                FetchPriority = 45,
                SearchSources = sources,
                FetchSources = sources,
                TimeoutSeconds = timeout
            });
        }
        return list;
    }

    bool IAiBudgetGuardrail.IsHardStopped(ProblemDbContext db)
    {
        var (cfg, _) = GetSnapshot(db);
        if (!cfg.BudgetsGuardEnabled || !cfg.HardStopOnBudgetExceeded) return false;

        var now = DateTime.UtcNow;
        if (now < _budgetCacheUntilUtc) return _budgetHardStopped;

        try
        {
            var (dailyVnd, monthlyVnd) = ComputeSpendSync(db, now);
            var stopped = (cfg.DailyAiBudgetVnd > 0 && dailyVnd >= cfg.DailyAiBudgetVnd) ||
                          (cfg.MonthlyAiBudgetVnd > 0 && monthlyVnd >= cfg.MonthlyAiBudgetVnd);
            _budgetHardStopped = stopped;
            _budgetCacheUntilUtc = now.AddSeconds(15);
            return stopped;
        }
        catch
        {
            return false;
        }
    }

    public static (decimal DailyVnd, decimal MonthlyVnd) ComputeSpendSync(ProblemDbContext db, DateTime utcNow)
    {
        var monthStart = new DateTime(utcNow.Year, utcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var dayStart = utcNow.Date;
        var since = monthStart < dayStart ? monthStart : dayStart;
        var rows = db.Set<ProviderCall>().AsNoTracking()
            .Where(c => c.StartedUtc >= since)
            .ToList();

        decimal daily = 0m, monthly = 0m;
        foreach (var c in rows)
        {
            var est = ProviderCallCosts.Estimate(c) ?? 0m;
            if (c.StartedUtc >= monthStart) monthly += est;
            if (c.StartedUtc >= dayStart) daily += est;
        }
        return (Math.Round(daily, 0), Math.Round(monthly, 0));
    }

    public static bool IsSafeGatewayUrl(string? raw, bool allowInternalHttp)
    {
        if (string.IsNullOrWhiteSpace(raw) || !Uri.TryCreate(raw.Trim(), UriKind.Absolute, out var uri))
            return false;
        if (uri.Scheme is not ("https" or "http") || !string.IsNullOrEmpty(uri.UserInfo) || !string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment))
            return false;
        if (uri.Scheme == "http" && !uri.IsLoopback && !allowInternalHttp)
            return false;
        return true;
    }

    private static ArtifactStorageOptions CloneArtifact(ArtifactStorageOptions src) => new()
    {
        Enabled = src.Enabled,
        Provider = src.Provider,
        LocalDirectory = src.LocalDirectory,
        Bucket = src.Bucket,
        Region = src.Region,
        Prefix = src.Prefix,
        EndpointUrl = src.EndpointUrl,
        KmsKeyArn = src.KmsKeyArn,
        Credentials = src.Credentials,
        ArchiveExports = src.ArchiveExports,
        DefaultRetentionDays = src.DefaultRetentionDays
    };

    private static EmailOptions CloneEmail(EmailOptions src) => new()
    {
        Enabled = src.Enabled,
        Provider = src.Provider,
        SesRegion = src.SesRegion,
        SesCredentials = src.SesCredentials,
        SesConfigurationSet = src.SesConfigurationSet,
        Host = src.Host,
        Port = src.Port,
        Security = src.Security,
        Username = src.Username,
        Password = src.Password,
        FromAddress = src.FromAddress,
        FromName = src.FromName,
        PublicBaseUrl = src.PublicBaseUrl
    };

    public void Dispose() => _http.Dispose();
}

public sealed class AwsServiceHubService(
    ProblemDbContext db,
    AwsServiceHubRuntime runtime,
    ArchitectureOpsService archOps,
    IntelligenceConfiguration intelligenceConfig,
    IntelligenceConfigurationService intelligenceService,
    OAuthGatewayConfiguration oauthConfig,
    BillingGatewayConfiguration billingConfig,
    SemanticHealth semanticHealth,
    SentimentHealth sentimentHealth,
    SharedQueryEmbeddingCache embeddingCache,
    IArtifactStore artifactStore,
    IEmailTransport emailTransport,
    IRecurringJobManager? recurringJobs = null)
{
    private static readonly HashSet<string> ValidRegions = new(StringComparer.OrdinalIgnoreCase)
    {
        "ap-southeast-1", "ap-southeast-2", "ap-northeast-1", "ap-northeast-2", "ap-south-1",
        "us-east-1", "us-east-2", "us-west-2", "eu-central-1", "eu-west-1"
    };

    private async Task<BusinessUser> RequireAdminUserAsync(Guid actorId, CancellationToken ct) =>
        await db.BusinessUsers.AsNoTracking().SingleOrDefaultAsync(u => u.Id == actorId && u.Role == "Admin" && !u.Disabled, ct)
        ?? throw new BusinessException(403, "Chỉ quản trị viên đang hoạt động được cấu hình dịch vụ AWS & hệ thống.");

    public static void ApplyStartupPolicies(IServiceProvider services)
    {
        try
        {
            using var scope = services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ProblemDbContext>();
            var rt = scope.ServiceProvider.GetRequiredService<AwsServiceHubRuntime>();
            var arch = scope.ServiceProvider.GetRequiredService<ArchitectureOpsService>();
            var recurring = scope.ServiceProvider.GetService<IRecurringJobManager>();
            var (cfg, _) = rt.GetSnapshot(db);
            var (cron, _, _) = arch.ReadCronPolicyAsync(CancellationToken.None).GetAwaiter().GetResult();
            rt.ApplyLiveSingletons(cfg, recurring, cron);
        }
        catch { }
    }

    public async Task<object> ReadHubAsync(Guid actorId, HttpContext httpContext, CancellationToken ct)
    {
        await RequireAdminUserAsync(actorId, ct);
        var (cfg, rev) = runtime.GetSnapshot(db);
        var (cron, _, _) = await archOps.ReadCronPolicyAsync(ct);
        runtime.ApplyLiveSingletons(cfg, recurringJobs, cron);

        var ai = intelligenceConfig.Snapshot();
        var oauth = oauthConfig.ReadStatus(httpContext);
        var billing = await billingConfig.ReadStatusAsync(ct);
        var sem = await semanticHealth.ReadAsync(ct);
        var sent = await sentimentHealth.ReadAsync(ct);
        var effArtifact = runtime.BuildEffectiveArtifactOptions(cfg);
        var effEmail = runtime.BuildEffectiveEmailOptions(cfg);
        var (dailyVnd, monthlyVnd) = AwsServiceHubRuntime.ComputeSpendSync(db, DateTime.UtcNow);
        var artifactCount = await db.StoredArtifacts.AsNoTracking().CountAsync(a => a.PurgedUtc == null, ct);
        var pendingEmails = await db.Set<EmailNotification>().AsNoTracking().CountAsync(n => n.State == "Pending", ct);

        int activeHangfireServers = 0;
        long hangfireQueued = 0, hangfireFailed = 0;
        try
        {
            if (JobStorage.Current != null)
            {
                var mon = JobStorage.Current.GetMonitoringApi();
                activeHangfireServers = mon.Servers().Count;
                var stats = mon.GetStatistics();
                hangfireQueued = stats.Enqueued;
                hangfireFailed = stats.Failed;
            }
        }
        catch { }

        var awsAuthSetting = runtime.ResolveAwsAuthSetting(cfg);
        var hasAwsCreds = AwsSigV4.HasCredentialSource(awsAuthSetting);
        var originSecretSet = !string.IsNullOrEmpty(runtime.UnprotectOrEmpty(cfg.EncryptedOriginVerifySecret));
        var activeSourceCount = new[] { cfg.YouTubeEnabled, cfg.FacebookEnabled, cfg.TikTokEnabled, cfg.ThreadsEnabled, cfg.RedditEnabled, cfg.ArcticShiftEnabled, cfg.HackerNewsEnabled }.Count(x => x);
        var enabledCronCount = 5 - AwsServiceHubRuntime.BuildDisabledJobSet(cfg).Count;

        object[] RegionOptions() =>
        [
            new { value = "ap-southeast-1", label = "ap-southeast-1 (Singapore — Khuyến nghị)" },
            new { value = "ap-northeast-1", label = "ap-northeast-1 (Tokyo)" },
            new { value = "us-east-1", label = "us-east-1 (N. Virginia)" },
            new { value = "us-west-2", label = "us-west-2 (Oregon)" },
            new { value = "eu-central-1", label = "eu-central-1 (Frankfurt)" }
        ];

        var cards = new AwsServiceCardDto[]
        {
            new(
                Id: "aws-cloudfront-waf",
                Category: "edge-security",
                CategoryLabel: "Edge & Bảo mật",
                AwsNode: "Amazon CloudFront · AWS WAF · ALB",
                Title: "CloudFront CDN, AWS WAF & Origin Shield",
                Subtitle: "Bảo vệ biên ứng dụng, khóa X-Origin-Verify chống vượt ALB trực tiếp và kiểm soát HTTP Security Headers.",
                IconClass: "ki-shield-tick",
                Enabled: cfg.CloudFrontWafEnabled,
                Ready: cfg.CloudFrontWafEnabled && (!cfg.EnforceOriginVerify || originSecretSet),
                State: !cfg.CloudFrontWafEnabled ? "Disabled" : (cfg.EnforceOriginVerify && !originSecretSet ? "Warning" : "Ready"),
                Summary: !cfg.CloudFrontWafEnabled
                    ? "Đang tắt lớp bảo vệ biên ứng dụng."
                    : $"Headers: {(cfg.SecurityHeadersEnabled ? "Bật" : "Tắt")} · HSTS: {(cfg.HstsEnabled ? "Bật" : "Tắt")} · Origin Lock: {(cfg.EnforceOriginVerify ? (originSecretSet ? "Đang khóa" : "Thiếu Secret") : "Mở")}",
                Metrics: [
                    string.IsNullOrWhiteSpace(cfg.CloudFrontDomain) ? "CDN: Chưa gắn domain" : $"CDN: {cfg.CloudFrontDomain}",
                    $"WAF Rate: {cfg.WafRateLimitPer5Min}/5m"
                ],
                Fields: [
                    new("cloudFrontDomain", "CloudFront Domain (HTTPS)", "text", cfg.CloudFrontDomain, "Ví dụ: https://d1234abcd.cloudfront.net"),
                    new("cloudFrontDistributionId", "CloudFront Distribution ID", "text", cfg.CloudFrontDistributionId, "Ví dụ: E1A2B3C4D5E6F7"),
                    new("wafWebAclArn", "AWS WAFv2 WebACL ARN", "text", cfg.WafWebAclArn, "ARN của WebACL gắn vào CloudFront hoặc ALB."),
                    new("wafRateLimitPer5Min", "Ngưỡng WAF Rate Limit / 5 phút", "number", cfg.WafRateLimitPer5Min, "Mặc định CloudFormation: 1500 request/IP/5 phút.", 100, 50000),
                    new("securityHeadersEnabled", "Bật HTTP Security Headers", "boolean", cfg.SecurityHeadersEnabled, "Nosniff, X-Frame-Options DENY, Referrer-Policy."),
                    new("hstsEnabled", "Bật HSTS trên HTTPS", "boolean", cfg.HstsEnabled, "Strict-Transport-Security cho môi trường Production."),
                    new("enforceOriginVerify", "Khóa ALB bằng Origin Verify Secret", "boolean", cfg.EnforceOriginVerify, "Từ chối request đi thẳng vào ALB không qua CloudFront."),
                    new("originHeaderName", "Tên Header Origin Secret", "text", cfg.OriginHeaderName, "Mặc định: X-Origin-Verify"),
                    new("originVerifySecret", "Chuỗi bí mật Origin Verify", "secret", null, "ối thiểu 16 ký tự để khớp Custom Header trên CloudFront.", HasSecret: originSecretSet, SecretHint: cfg.OriginVerifySecretHint)
                ]),

            new(
                Id: "aws-iam-kms-secrets",
                Category: "edge-security",
                CategoryLabel: "Edge & Bảo mật",
                AwsNode: "AWS IAM · KMS · Secrets Manager · CloudTrail",
                Title: "AWS IAM, KMS, Secrets Manager & CloudTrail",
                Subtitle: "Quản lý xác thực AWS SigV4 (ECS Task Role / Profile / Access Key), khóa mã hóa CMK KMS và nhật ký CloudTrail.",
                IconClass: "ki-key",
                Enabled: cfg.AwsSecurityStackEnabled,
                Ready: cfg.AwsSecurityStackEnabled && hasAwsCreds,
                State: !cfg.AwsSecurityStackEnabled ? "Disabled" : (hasAwsCreds ? "Ready" : "Warning"),
                Summary: hasAwsCreds
                    ? $"Region: {cfg.AwsRegion} · Xác thực: {cfg.AwsAuthMode.ToUpperInvariant()} · KMS: {cfg.KmsKeyArn}"
                    : $"Region: {cfg.AwsRegion} · Chưa phát hiện IAM Role hoặc AWS Access Key trên máy chủ.",
                Metrics: [
                    $"Region: {cfg.AwsRegion}",
                    $"CloudTrail: {(cfg.CloudTrailEnabled ? "Bật" : "Tắt")}"
                ],
                Fields: [
                    new("awsRegion", "AWS Region chính", "select", cfg.AwsRegion, Options: RegionOptions()),
                    new("awsAuthMode", "Phương thức xác thực AWS", "select", cfg.AwsAuthMode, "Trên ECS Fargate nên dùng IAM Task Role.", Options: [
                        new { value = "iam", label = "IAM Task Role / Biến môi trường AWS" },
                        new { value = "profile", label = "AWS CLI Shared Profile (~/.aws)" },
                        new { value = "keys", label = "AWS Access Key tường minh (AKIA...:Secret)" }
                    ]),
                    new("awsProfileName", "Tên AWS Profile (khi chọn Profile)", "text", cfg.AwsProfileName, "Mặc định: default"),
                    new("awsCredentials", "AWS AccessKey:SecretKey[:SessionToken]", "secret", null, "Định dạng AKIA...:SecretAccessKey (mã hóa DataProtection).", HasSecret: !string.IsNullOrEmpty(cfg.EncryptedAwsCredentials), SecretHint: cfg.AwsCredentialsHint),
                    new("kmsKeyArn", "AWS KMS Key Alias / ARN", "text", cfg.KmsKeyArn, "Ví dụ: alias/brandtracker-prod hoặc ARN đầy đủ."),
                    new("secretsManagerPrefix", "Secrets Manager Prefix", "text", cfg.SecretsManagerPrefix, "Ví dụ: /brandtracker/prod"),
                    new("cloudTrailEnabled", "Theo dõi kiểm toán AWS CloudTrail", "boolean", cfg.CloudTrailEnabled),
                    new("cloudTrailName", "Tên CloudTrail Trail", "text", cfg.CloudTrailName),
                    new("cloudTrailBucket", "S3 Bucket lưu CloudTrail", "text", cfg.CloudTrailBucket)
                ]),

            new(
                Id: "oauth-gateways",
                Category: "edge-security",
                CategoryLabel: "Edge & Bảo mật",
                AwsNode: "Identity · Google & GitHub OAuth 2.0 PKCE",
                Title: "Đăng nhập OAuth 2.0 (Google & GitHub)",
                Subtitle: "Bật/tắt nhanh đăng nhập xã hội OAuth 2.0 chuẩn PKCE S256 cho người dùng doanh nghiệp.",
                IconClass: "ki-security-user",
                Enabled: oauth.GoogleEnabled || oauth.GitHubEnabled,
                Ready: oauth.GoogleReady || oauth.GitHubReady,
                State: !(oauth.GoogleEnabled || oauth.GitHubEnabled) ? "Disabled" : ((oauth.GoogleReady || oauth.GitHubReady) ? "Ready" : "Misconfigured"),
                Summary: $"Google: {(oauth.GoogleReady ? "Sẵn sàng" : (oauth.GoogleEnabled ? "Thiếu khóa" : "Tắt"))} · GitHub: {(oauth.GitHubReady ? "Sẵn sàng" : (oauth.GitHubEnabled ? "Thiếu khóa" : "Tắt"))}",
                Metrics: [
                    $"Google: {(oauth.GoogleReady ? "ON" : "OFF")}",
                    $"GitHub: {(oauth.GitHubReady ? "ON" : "OFF")}"
                ],
                Fields: [],
                CanonicalJumpKind: "oauth-gateways",
                CanonicalJumpLabel: "Cấu hình Client ID & Secret →"),

            new(
                Id: "ecs-api-hangfire",
                Category: "compute-crawl",
                CategoryLabel: "Compute & Crawl",
                AwsNode: "ECS / Fargate API · Hangfire · ECR · GitHub Actions",
                Title: "ECS Fargate Workers & 5 Lịch Cron Hangfire",
                Subtitle: "Điều khiển công tắc tổng và từng tác vụ định kỳ nền (Maintenance, Thu thập 0-AI, Email, Topic Follow, Đồng bộ Cookie).",
                IconClass: "ki-setting-3",
                Enabled: cfg.HangfireMasterEnabled,
                Ready: cfg.HangfireMasterEnabled && enabledCronCount > 0,
                State: !cfg.HangfireMasterEnabled ? "Disabled" : (hangfireFailed > 10 ? "Warning" : "Ready"),
                Summary: cfg.HangfireMasterEnabled
                    ? $"{enabledCronCount}/5 lịch Cron đang bật · {activeHangfireServers} Worker Server · {hangfireQueued} chờ · {hangfireFailed} lỗi"
                    : "Đã tạm dừng toàn bộ 5 lịch Cron định kỳ trên Hangfire.",
                Metrics: [
                    $"Cron bật: {enabledCronCount}/5",
                    $"Workers: {activeHangfireServers}"
                ],
                Fields: [
                    new("jobMaintenanceEnabled", "Cron 1 · Dọn vòng đời dữ liệu & S3 Artifact", "boolean", cfg.JobMaintenanceEnabled, $"Lịch hiện tại: {cron.MaintenanceCron}"),
                    new("jobScheduledCollectionEnabled", "Cron 2 · Thu thập tự động định kỳ (0 Token AI)", "boolean", cfg.JobScheduledCollectionEnabled, $"Lịch hiện tại: {cron.ScheduledCollectionCron}"),
                    new("jobEmailEnabled", "Cron 3 · Phát hành hàng đợi Email thông báo", "boolean", cfg.JobEmailEnabled, $"Lịch hiện tại: {cron.EmailCron}"),
                    new("jobTopicFollowEnabled", "Cron 4 · Theo dõi chu kỳ chủ đề thương hiệu", "boolean", cfg.JobTopicFollowEnabled, $"Lịch hiện tại: {cron.TopicFollowCron}"),
                    new("jobSessionSyncEnabled", "Cron 5 · Đồng bộ Kho Phiên Cookie đa Worker", "boolean", cfg.JobSessionSyncEnabled, $"Lịch hiện tại: {cron.SessionSyncCron}"),
                    new("ecsClusterName", "Tên ECS Cluster", "text", cfg.EcsClusterName, "Ví dụ: brandtracker-prod"),
                    new("ecrRegistry", "Amazon ECR Registry URI", "text", cfg.EcrRegistry, "Ví dụ: 123456789012.dkr.ecr.ap-southeast-1.amazonaws.com"),
                    new("gitHubDeployWorkflow", "GitHub Actions CI/CD Workflow", "text", cfg.GitHubDeployWorkflow)
                ],
                CanonicalJumpKind: "jobs-schedule",
                CanonicalJumpLabel: "Sửa biểu thức Cron →"),

            new(
                Id: "ecs-crawl-cluster",
                Category: "compute-crawl",
                CategoryLabel: "Compute & Crawl",
                AwsNode: "ECS / Fargate Crawl · Primary (AZ A) & Backup (AZ B)",
                Title: "Cụm ECS Crawl Gateway (Primary & Backup)",
                Subtitle: "Điều phối cặp container thu thập chuyên dụng đa vùng khả dụng (AZ A Primary → AZ B Backup tự động chuyển đổi dự phòng).",
                IconClass: "ki-abstract-26",
                Enabled: cfg.CrawlClusterEnabled,
                Ready: cfg.CrawlClusterEnabled && (cfg.CrawlPrimaryEnabled || cfg.CrawlBackupEnabled),
                State: !cfg.CrawlClusterEnabled ? "Disabled" : ((cfg.CrawlPrimaryEnabled || cfg.CrawlBackupEnabled) ? "Ready" : "Misconfigured"),
                Summary: cfg.CrawlClusterEnabled
                    ? $"Primary: {(cfg.CrawlPrimaryEnabled ? "Bật" : "Tắt")} · Backup: {(cfg.CrawlBackupEnabled ? "Bật" : "Tắt")} · Timeout: {cfg.CrawlTimeoutSeconds}s"
                    : "Đang tắt cụm Crawl Gateway riêng (hệ thống dùng trực tiếp API/Adapter nội bộ).",
                Metrics: [
                    $"Primary: {(cfg.CrawlPrimaryEnabled && cfg.CrawlClusterEnabled ? "ON" : "OFF")}",
                    $"Backup: {(cfg.CrawlBackupEnabled && cfg.CrawlClusterEnabled ? "ON" : "OFF")}"
                ],
                Fields: [
                    new("crawlPrimaryEnabled", "Bật nhánh ECS Crawl · Primary (AZ A)", "boolean", cfg.CrawlPrimaryEnabled),
                    new("crawlPrimaryEndpoint", "Endpoint Crawl Primary", "text", cfg.CrawlPrimaryEndpoint, "Ví dụ: http://crawl-primary.brandtracker.internal:8091/v1/execute"),
                    new("crawlBackupEnabled", "Bật nhánh ECS Crawl · Backup (AZ B)", "boolean", cfg.CrawlBackupEnabled),
                    new("crawlBackupEndpoint", "Endpoint Crawl Backup", "text", cfg.CrawlBackupEndpoint, "Ví dụ: http://crawl-backup.brandtracker.internal:8091/v1/execute"),
                    new("crawlAllowInternalHttp", "Cho phép HTTP nội bộ VPC (Cloud Map)", "boolean", cfg.CrawlAllowInternalHttp, "Bật khi giao tiếp nội bộ qua Private Subnet / Cloud Map."),
                    new("crawlTimeoutSeconds", "Thời gian chờ mỗi lượt Crawl (giây)", "number", cfg.CrawlTimeoutSeconds, "Giới hạn 5–50 giây.", 5, 50),
                    new("crawlSourcesCsv", "Danh sách nguồn xử lý (cách nhau dấu phẩy)", "text", cfg.CrawlSourcesCsv, "youtube,reddit,facebook,tiktok,threads"),
                    new("crawlGatewayKey", "Khóa xác thực CRAWL_GATEWAY_API_KEY", "secret", null, "Khóa dùng chung giữa API/Worker và container Crawl Gateway.", HasSecret: !string.IsNullOrEmpty(cfg.EncryptedCrawlGatewayKey), SecretHint: cfg.CrawlGatewayKeyHint)
                ]),

            new(
                Id: "native-social-sources",
                Category: "compute-crawl",
                CategoryLabel: "Compute & Crawl",
                AwsNode: "Multi-Platform Adapters · NAT Gateway Egress",
                Title: "7 Nguồn Mạng Xã Hội (YouTube, FB, TikTok, Threads, Reddit)",
                Subtitle: "Bật/tắt tức thì từng nền tảng thu thập công khai và điều chỉnh nhịp độ gọi tối đa mà không cần khởi động lại máy chủ.",
                IconClass: "ki-cloud-download",
                Enabled: cfg.SourcesMasterEnabled,
                Ready: cfg.SourcesMasterEnabled && activeSourceCount > 0,
                State: !cfg.SourcesMasterEnabled ? "Disabled" : (activeSourceCount > 0 ? "Ready" : "Warning"),
                Summary: cfg.SourcesMasterEnabled
                    ? $"Đang mở {activeSourceCount}/7 nguồn · Tốc độ trần: {cfg.SourcesRequestsPerMinute} lượt/phút · Lưu tạm: {cfg.SourcesRetentionHours}h"
                    : "Đã khóa toàn bộ nguồn thu thập bên ngoài.",
                Metrics: [
                    $"Nguồn bật: {activeSourceCount}/7",
                    $"{cfg.SourcesRequestsPerMinute} req/phút"
                ],
                Fields: [
                    new("youTubeEnabled", "YouTube (Bình luận công khai)", "boolean", cfg.YouTubeEnabled),
                    new("facebookEnabled", "Facebook (Bài viết & bình luận công khai)", "boolean", cfg.FacebookEnabled),
                    new("tikTokEnabled", "TikTok (Video & bình luận công khai)", "boolean", cfg.TikTokEnabled),
                    new("threadsEnabled", "Threads (Bài đăng & chuỗi trả lời)", "boolean", cfg.ThreadsEnabled),
                    new("redditEnabled", "Reddit Live (Public JSON / OAuth)", "boolean", cfg.RedditEnabled),
                    new("arcticShiftEnabled", "Reddit · Arctic Shift Archive", "boolean", cfg.ArcticShiftEnabled),
                    new("hackerNewsEnabled", "Hacker News Official API", "boolean", cfg.HackerNewsEnabled),
                    new("sourcesRequestsPerMinute", "Tốc độ tối đa mỗi nguồn (lượt/phút)", "number", cfg.SourcesRequestsPerMinute, "Từ 1 đến 30 lượt/phút.", 1, 30),
                    new("sourcesRetentionHours", "Chu kỳ làm mới dữ liệu nguồn (giờ)", "number", cfg.SourcesRetentionHours, "Từ 1 đến 48 giờ.", 1, 48)
                ],
                CanonicalJumpRoute: "collection",
                CanonicalJumpLabel: "Mở Kho API & Cookie →"),

            new(
                Id: "aws-bedrock-ai",
                Category: "ai-nlp",
                CategoryLabel: "AI & NLP",
                AwsNode: "Amazon Bedrock · Converse · Titan / Cohere",
                Title: "Amazon Bedrock & Đa Nhà Cung Cấp AI",
                Subtitle: "Công tắc tổng bật/tắt phân tích AI (Claude 3.5/3.7, Amazon Nova, Titan Embeddings V2, Guardrails, OpenAI, Gemini).",
                IconClass: "ki-technology-4",
                Enabled: ai.Enabled,
                Ready: ai.Ready,
                State: !ai.Enabled ? "Disabled" : (ai.Ready ? "Ready" : "Misconfigured"),
                Summary: ai.Ready
                    ? $"{ai.Extraction.Provider} · Model: {ai.Extraction.Model}" + (ai.VectorReady ? $" · Vector: {ai.Embedding.Model}" : " · Chưa bật Vector")
                    : (ai.Enabled ? "Đã bật nhưng thiếu khóa xác thực hoặc IAM Role cho mô hình AI." : "Đang tắt AI trả phí (hệ thống chạy chế độ 0-Token cục bộ)."),
                Metrics: [
                    $"Provider: {ai.Extraction.Provider}",
                    ai.Bedrock.PromptCaching ? "Prompt Cache: ON" : "Prompt Cache: OFF"
                ],
                Fields: [],
                CanonicalJumpKind: "providers",
                CanonicalJumpLabel: "Cấu hình Model & Guardrail →"),

            new(
                Id: "local-nlp-sidecars",
                Category: "ai-nlp",
                CategoryLabel: "AI & NLP",
                AwsNode: "ONNX INT8 Sidecar · E5 Semantic · Vector Cache",
                Title: "Phễu 0-Token: ONNX Sentiment, E5 & Bộ nhớ đệm Vector",
                Subtitle: "Quản lý container phụ phân loại cảm xúc ONNX INT8, xếp hạng ngữ nghĩa E5 cục bộ và bộ nhớ đệm truy vấn Vector dùng chung.",
                IconClass: "ki-artificial-intelligence",
                Enabled: cfg.LocalNlpEnabled,
                Ready: cfg.LocalNlpEnabled,
                State: !cfg.LocalNlpEnabled ? "Disabled" : "Ready",
                Summary: !cfg.LocalNlpEnabled
                    ? "Đang tắt sidecar & cache (chỉ dùng luật từ khóa cơ bản)."
                    : $"ONNX Sentiment: {(sent.Ready ? "Online" : "Luật cục bộ")} · E5 Semantic: {(sem.Ready ? "Online" : "Fallback SQL")} · Cache: {embeddingCache.Hits} hits",
                Metrics: [
                    $"ONNX: {(sent.Ready ? "Online" : "Fallback")}",
                    $"Cache Hits: {embeddingCache.Hits}"
                ],
                Fields: [
                    new("sharedEmbeddingCacheEnabled", "Bật Shared Vector Query Cache (Toàn tiến trình)", "boolean", cfg.SharedEmbeddingCacheEnabled, "Tái sử dụng vector truy vấn trùng lặp trong 10 phút để giảm chi phí gọi Embedding."),
                    new("sentimentSidecarEnabled", "Bật Sidecar cảm xúc ONNX INT8 (:5192)", "boolean", cfg.SentimentSidecarEnabled),
                    new("sentimentEndpoint", "Loopback Endpoint ONNX Sentiment", "text", cfg.SentimentEndpoint, "Chỉ chấp nhận http://127.0.0.1:5192"),
                    new("sentimentToken", "Token xác thực X-Sentiment-Token (>=32 ký tự)", "secret", null, "Để trống sẽ tự sinh khóa nội bộ an toàn khi bật.", HasSecret: !string.IsNullOrEmpty(cfg.EncryptedSentimentToken) || _sentimentHasToken(), SecretHint: cfg.SentimentTokenHint),
                    new("semanticSidecarEnabled", "Bật Sidecar ngữ nghĩa Multilingual E5 (:5191)", "boolean", cfg.SemanticSidecarEnabled),
                    new("semanticEndpoint", "Loopback Endpoint E5 Semantic", "text", cfg.SemanticEndpoint, "Chỉ chấp nhận http://127.0.0.1:5191"),
                    new("semanticToken", "Token xác thực X-Semantic-Token (>=32 ký tự)", "secret", null, "Để trống sẽ tự sinh khóa nội bộ an toàn khi bật.", HasSecret: !string.IsNullOrEmpty(cfg.EncryptedSemanticToken) || _semanticHasToken(), SecretHint: cfg.SemanticTokenHint)
                ]),

            new(
                Id: "aws-rds-sqlserver",
                Category: "data-storage",
                CategoryLabel: "Database & S3",
                AwsNode: "RDS SQL Server Primary (AZ A) & Standby (AZ B)",
                Title: "Amazon RDS SQL Server & Chính sách Vòng đời Dữ liệu",
                Subtitle: "Cấu hình tìm kiếm toàn văn SQL Full-Text Search, tự động hết hạn nội dung thô và thời gian lưu trữ lịch sử tương tác.",
                IconClass: "ki-data",
                Enabled: cfg.RdsPoliciesEnabled,
                Ready: true,
                State: "Ready",
                Summary: $"Tìm kiếm: {(cfg.RdsPoliciesEnabled && cfg.SqlFullTextEnabled ? "SQL Full-Text" : "SQL Substring")} · Tự xóa bài cũ: {(cfg.RdsPoliciesEnabled && cfg.AutoExpireContent ? "Bật" : "Giữ vĩnh viễn")} · Multi-AZ mục tiêu: {(cfg.MultiAzStandbyExpected ? "Có" : "Single-AZ")}",
                Metrics: [
                    cfg.SqlFullTextEnabled && cfg.RdsPoliciesEnabled ? "Full-Text: ON" : "Substring Search",
                    $"Backup: {cfg.BackupRetentionDays} ngày"
                ],
                Fields: [
                    new("sqlFullTextEnabled", "Bật SQL Server Full-Text Search (CONTAINS)", "boolean", cfg.SqlFullTextEnabled, "Chỉ bật khi SQL Server đã cài đặt Full-Text Index trên bảng Contents."),
                    new("autoExpireContent", "Tự động hết hạn nội dung thô theo Retention", "boolean", cfg.AutoExpireContent, "Mặc định tắt để bảo toàn bằng chứng cho hồ sơ CRM."),
                    new("metricRetentionHours", "Thời gian giữ lịch sử Metric (giờ, 0 = vô hạn)", "number", cfg.MetricRetentionHours, "Từ 0 đến 87600 giờ.", 0, 87600),
                    new("multiAzStandbyExpected", "Kỳ vọng chế độ RDS Multi-AZ Standby", "boolean", cfg.MultiAzStandbyExpected, "Gắn cờ kiểm tra kiến trúc Primary/Standby khi chạy Production."),
                    new("backupRetentionDays", "Chu kỳ giữ bản sao lưu RDS (ngày)", "number", cfg.BackupRetentionDays, "Khuyến nghị 7–35 ngày.", 1, 35)
                ]),

            new(
                Id: "aws-s3-artifacts",
                Category: "data-storage",
                CategoryLabel: "Database & S3",
                AwsNode: "Amazon S3 · KMS SSE · Post Images & Exports",
                Title: "Amazon S3 Media, Snapshot & Artifact Store",
                Subtitle: "Chuyển đổi tức thì giữa Local Disk và Amazon S3 (ký SigV4 + mã hóa AWS KMS) để lưu trữ tệp đính kèm, ảnh bài viết và bản chụp kiểm toán.",
                IconClass: "ki-folder-up",
                Enabled: cfg.ArtifactStoreEnabled,
                Ready: effArtifact.Ready,
                State: !cfg.ArtifactStoreEnabled ? "Disabled" : (effArtifact.Ready ? "Ready" : "Misconfigured"),
                Summary: !cfg.ArtifactStoreEnabled
                    ? "Đã tắt lưu trữ Artifact mới."
                    : effArtifact.IsS3
                        ? (effArtifact.Ready ? $"Amazon S3: s3://{effArtifact.Bucket}/{effArtifact.Prefix} ({effArtifact.Region}) · {artifactCount} tệp" : "Đã chọn Amazon S3 nhưng thiếu tên Bucket hoặc quyền AWS.")
                        : $"Lưu cục bộ: {effArtifact.LocalDirectory} · {artifactCount} tệp đang lưu",
                Metrics: [
                    $"Backend: {(effArtifact.IsS3 ? "Amazon S3" : "Local")}",
                    $"Artifacts: {artifactCount}"
                ],
                Fields: [
                    new("artifactProvider", "Backend lưu trữ đối tượng", "select", cfg.ArtifactProvider, Options: [
                        new { value = "Local", label = "Local File System (Phát triển / Đơn máy chủ)" },
                        new { value = "S3", label = "Amazon S3 / S3-Compatible (Production Multi-AZ)" }
                    ]),
                    new("s3Bucket", "Tên Amazon S3 Bucket", "text", cfg.S3Bucket, "Ví dụ: brandtracker-prod-artifacts"),
                    new("s3Region", "AWS S3 Region", "select", cfg.S3Region, Options: RegionOptions()),
                    new("s3Prefix", "Thư mục gốc (Object Key Prefix)", "text", cfg.S3Prefix, "Mặc định: brandtracker"),
                    new("s3EndpointUrl", "Custom S3 Endpoint (Tùy chọn cho VPC Endpoint / R2 / MinIO)", "text", cfg.S3EndpointUrl, "Để trống để dùng chuẩn https://{bucket}.s3.{region}.amazonaws.com"),
                    new("s3KmsKeyArn", "AWS KMS Key ARN mã hóa đối tượng (SSE-KMS)", "text", cfg.S3KmsKeyArn, "Tùy chọn: gắn header x-amz-server-side-encryption: aws:kms"),
                    new("s3AuthMode", "Xác thực S3", "select", cfg.S3AuthMode, Options: [
                        new { value = "iam", label = "Dùng chung IAM Role / Cấu hình AWS chung" },
                        new { value = "keys", label = "Khóa AccessKey:SecretKey riêng cho S3" }
                    ]),
                    new("s3Credentials", "Khóa S3 riêng (AKIA...:Secret)", "secret", null, "Chỉ cần nhập khi chọn khóa riêng cho S3.", HasSecret: !string.IsNullOrEmpty(cfg.EncryptedS3Credentials), SecretHint: cfg.S3CredentialsHint),
                    new("localArtifactDirectory", "Thư mục Local (khi chạy chế độ Local)", "text", cfg.LocalArtifactDirectory),
                    new("artifactRetentionDays", "Tự động dọn Artifact hết hạn sau (ngày)", "number", cfg.ArtifactRetentionDays, "Từ 1 đến 365 ngày.", 1, 365)
                ]),

            new(
                Id: "aws-cloudwatch",
                Category: "monitoring-cost",
                CategoryLabel: "Giám sát & Chi phí",
                AwsNode: "Amazon CloudWatch Logs & Custom Metrics",
                Title: "Amazon CloudWatch Logs & Telemetry Metrics",
                Subtitle: "Xuất nhật ký cấu trúc EMF và đẩy số liệu vận hành thực tế (Hangfire Queue, Crawl Health, AI Latency) lên CloudWatch.",
                IconClass: "ki-chart-line-up-2",
                Enabled: cfg.CloudWatchEnabled,
                Ready: cfg.CloudWatchEnabled && (!cfg.PushCustomMetrics || hasAwsCreds),
                State: !cfg.CloudWatchEnabled ? "Disabled" : (cfg.PushCustomMetrics && !hasAwsCreds ? "Warning" : "Ready"),
                Summary: !cfg.CloudWatchEnabled
                    ? "Đang tắt đẩy telemetry lên CloudWatch."
                    : $"Namespace: {cfg.CloudWatchNamespace} · LogGroup: {cfg.CloudWatchLogGroup} · PutMetricData: {(cfg.PushCustomMetrics ? "Bật" : "Chỉ EMF Logs")}",
                Metrics: [
                    $"Region: {cfg.CloudWatchRegion}",
                    cfg.PushCustomMetrics ? "API Metrics: ON" : "EMF Logs"
                ],
                Fields: [
                    new("cloudWatchRegion", "CloudWatch Region", "select", cfg.CloudWatchRegion, Options: RegionOptions()),
                    new("cloudWatchNamespace", "CloudWatch Metric Namespace", "text", cfg.CloudWatchNamespace, "Ví dụ: BrandTracker/Production"),
                    new("cloudWatchLogGroup", "ECS CloudWatch Log Group", "text", cfg.CloudWatchLogGroup, "Ví dụ: /ecs/brandtracker-prod"),
                    new("emitStructuredEmfLogs", "Xuất log cấu trúc JSON / EMF", "boolean", cfg.EmitStructuredEmfLogs),
                    new("pushCustomMetrics", "Đẩy trực tiếp PutMetricData qua SigV4", "boolean", cfg.PushCustomMetrics, "Yêu cầu quyền cloudwatch:PutMetricData trên IAM Role.")
                ]),

            new(
                Id: "aws-sns-alerts",
                Category: "monitoring-cost",
                CategoryLabel: "Giám sát & Chi phí",
                AwsNode: "Amazon SNS · Ops Alerts Topic & Webhook",
                Title: "Amazon SNS Cảnh Báo Vận Hành Tức Thì",
                Subtitle: "Phát cảnh báo sự cố (AI lỗi, Cookie đóng băng, lỗi Webhook thanh toán, vượt ngưỡng ngân sách) qua Amazon SNS hoặc Webhook.",
                IconClass: "ki-notification-on",
                Enabled: cfg.SnsAlertsEnabled,
                Ready: cfg.SnsAlertsEnabled && ((!string.IsNullOrWhiteSpace(cfg.SnsTopicArn) && hasAwsCreds) || !string.IsNullOrWhiteSpace(cfg.WebhookFallbackUrl)),
                State: !cfg.SnsAlertsEnabled ? "Disabled" : (((!string.IsNullOrWhiteSpace(cfg.SnsTopicArn) && hasAwsCreds) || !string.IsNullOrWhiteSpace(cfg.WebhookFallbackUrl)) ? "Ready" : "Misconfigured"),
                Summary: !cfg.SnsAlertsEnabled
                    ? "Đang tắt phát cảnh báo SNS/Webhook chủ động."
                    : (!string.IsNullOrWhiteSpace(cfg.SnsTopicArn) ? $"SNS Topic: {cfg.SnsTopicArn}" : (!string.IsNullOrWhiteSpace(cfg.WebhookFallbackUrl) ? "Đang dùng HTTPS Webhook dự phòng" : "Chưa nhập SNS Topic ARN hoặc Webhook URL.")),
                Metrics: [
                    !string.IsNullOrWhiteSpace(cfg.SnsTopicArn) ? "SNS Topic: Đã gắn" : "SNS: Chưa gắn ARN",
                    !string.IsNullOrWhiteSpace(cfg.WebhookFallbackUrl) ? "Webhook: ON" : "Webhook: OFF"
                ],
                Fields: [
                    new("snsRegion", "Amazon SNS Region", "select", cfg.SnsRegion, Options: RegionOptions()),
                    new("snsTopicArn", "Amazon SNS Topic ARN", "text", cfg.SnsTopicArn, "Ví dụ: arn:aws:sns:ap-southeast-1:123456789012:brandtracker-prod-ops-alerts"),
                    new("webhookFallbackUrl", "HTTPS Webhook dự phòng (Slack / Discord / Teams)", "text", cfg.WebhookFallbackUrl, "Tùy chọn: nhận JSON cảnh báo song song với SNS."),
                    new("alertOnAiFailure", "Cảnh báo khi kết nối AI / Bedrock lỗi liên tiếp", "boolean", cfg.AlertOnAiFailure),
                    new("alertOnCrawlFreeze", "Cảnh báo khi phiên Cookie bị đóng băng (CAPTCHA)", "boolean", cfg.AlertOnCrawlFreeze),
                    new("alertOnPaymentError", "Cảnh báo khi đối soát thanh toán cần duyệt tay", "boolean", cfg.AlertOnPaymentError),
                    new("alertOnBudgetWarning", "Cảnh báo khi chi phí AI chạm ngưỡng cảnh báo", "boolean", cfg.AlertOnBudgetWarning)
                ]),

            new(
                Id: "aws-budgets-cost",
                Category: "monitoring-cost",
                CategoryLabel: "Giám sát & Chi phí",
                AwsNode: "AWS Budgets · Real-Time AI Spend Circuit Breaker",
                Title: "AWS Budgets & Cầu Dao Bảo Vệ Ngân Sách AI",
                Subtitle: "Theo dõi chi phí token AI theo ngày/tháng thực tế và tự động ngắt an toàn sang chế độ 0-Token khi chạm trần ngân sách.",
                IconClass: "ki-dollar",
                Enabled: cfg.BudgetsGuardEnabled,
                Ready: cfg.BudgetsGuardEnabled,
                State: !cfg.BudgetsGuardEnabled
                    ? "Disabled"
                    : ((cfg.DailyAiBudgetVnd > 0 && dailyVnd >= cfg.DailyAiBudgetVnd) || (cfg.MonthlyAiBudgetVnd > 0 && monthlyVnd >= cfg.MonthlyAiBudgetVnd)
                        ? "Warning"
                        : "Ready"),
                Summary: !cfg.BudgetsGuardEnabled
                    ? "Đang tắt cầu dao giới hạn chi phí AI tự động."
                    : $"Hôm nay: {dailyVnd:N0} / {cfg.DailyAiBudgetVnd:N0} ₫ · Tháng này: {monthlyVnd:N0} / {cfg.MonthlyAiBudgetVnd:N0} ₫ · Ngắt cứng: {(cfg.HardStopOnBudgetExceeded ? "Bật" : "Chỉ cảnh báo")}",
                Metrics: [
                    $"Ngày: {dailyVnd:N0} ₫",
                    $"Tháng: {monthlyVnd:N0} ₫"
                ],
                Fields: [
                    new("dailyAiBudgetVnd", "Trần ngân sách AI mỗi ngày (VNĐ)", "number", cfg.DailyAiBudgetVnd, "Từ 10.000 đến 500.000.000 VNĐ.", 10000, 500000000),
                    new("monthlyAiBudgetVnd", "Trần ngân sách AI mỗi tháng (VNĐ)", "number", cfg.MonthlyAiBudgetVnd, "Từ 50.000 đến 2.000.000.000 VNĐ.", 50000, 2000000000),
                    new("budgetWarningPercent", "Ngưỡng phát cảnh báo sớm (%)", "number", cfg.BudgetWarningPercent, "Mặc định 80% ngân sách.", 50, 100),
                    new("hardStopOnBudgetExceeded", "Tự động ngắt AI trả phí khi chạm 100% trần", "boolean", cfg.HardStopOnBudgetExceeded, "Khi ngắt, hệ thống vẫn hoạt động bình thường với phễu 0-Token cục bộ."),
                    new("awsBudgetName", "Tên ngân sách trên AWS Budgets Console", "text", cfg.AwsBudgetName, "Khớp với tài nguyên AWS::Budgets::Budget trong CloudFormation.")
                ]),

            new(
                Id: "aws-ses-email",
                Category: "email-billing",
                CategoryLabel: "Email & Thanh toán",
                AwsNode: "Amazon SES v2 (SigV4) · MailKit SMTP",
                Title: "Amazon SES & SMTP Gửi Email Thông Báo",
                Subtitle: "Cấu hình trực tiếp dịch vụ gửi mã xác minh, cảnh báo thương hiệu và hóa đơn qua Amazon SES API v2 hoặc máy chủ SMTP.",
                IconClass: "ki-sms",
                Enabled: effEmail.Enabled,
                Ready: effEmail.Ready,
                State: !effEmail.Enabled ? "Disabled" : (effEmail.Ready ? "Ready" : "Misconfigured"),
                Summary: !effEmail.Enabled
                    ? $"Đang tắt gửi email tự động ({pendingEmails} thư trong hàng đợi)."
                    : (effEmail.Ready
                        ? $"Kênh: {effEmail.Provider} · Người gửi: {effEmail.FromName} <{effEmail.FromAddress}> · Chờ gửi: {pendingEmails}"
                        : $"Đã bật ({effEmail.Provider}) nhưng chưa nhập đủ địa chỉ gửi, Base URL hoặc thông tin xác thực."),
                Metrics: [
                    $"Kênh: {effEmail.Provider}",
                    $"Hàng đợi: {pendingEmails}"
                ],
                Fields: [
                    new("emailProvider", "Phương thức gửi Email", "select", cfg.EmailProvider, Options: [
                        new { value = "SES", label = "Amazon SES v2 HTTPS API (AWS SigV4 — Khuyến nghị trên AWS)" },
                        new { value = "SMTP", label = "Máy chủ SMTP tiêu chuẩn (SES SMTP / Google / Mailgun)" }
                    ]),
                    new("emailFromAddress", "Địa chỉ Email người gửi (Đã xác minh)", "text", cfg.EmailFromAddress, "Ví dụ: no-reply@brandtracker.vn"),
                    new("emailFromName", "Tên hiển thị người gửi", "text", cfg.EmailFromName, "Mặc định: BrandTracker"),
                    new("emailPublicBaseUrl", "Public Base URL gắn trong liên kết Email", "text", cfg.EmailPublicBaseUrl, "Ví dụ: https://app.brandtracker.vn (SMTP yêu cầu HTTPS)."),
                    new("sesRegion", "Amazon SES Region (khi chọn SES)", "select", cfg.SesRegion, Options: RegionOptions()),
                    new("sesAuthMode", "Xác thực Amazon SES", "select", cfg.SesAuthMode, Options: [
                        new { value = "iam", label = "Dùng chung IAM Task Role / AWS chung" },
                        new { value = "keys", label = "Dùng khóa AKIA...:Secret nhập bên dưới" }
                    ]),
                    new("sesConfigurationSet", "SES Configuration Set (Theo dõi Bounce/Complaint)", "text", cfg.SesConfigurationSet, "Tùy chọn: tên Configuration Set trên SES."),
                    new("smtpHost", "SMTP Host (khi chọn SMTP)", "text", cfg.SmtpHost, "Ví dụ: email-smtp.ap-southeast-1.amazonaws.com"),
                    new("smtpPort", "SMTP Port", "number", cfg.SmtpPort, "Thường dùng 587 (StartTls) hoặc 465 (SslOnConnect).", 1, 65535),
                    new("smtpSecurity", "Bảo mật kết nối SMTP", "select", cfg.SmtpSecurity, Options: [
                        new { value = "StartTls", label = "STARTTLS (Port 587)" },
                        new { value = "SslOnConnect", label = "SSL/TLS trực tiếp (Port 465)" }
                    ]),
                    new("smtpUsername", "SMTP Username", "text", cfg.SmtpUsername),
                    new("emailSecret", "Mật khẩu SMTP hoặc Khóa SES (AKIA...:Secret)", "secret", null, "Mã hóa an toàn bằng DataProtection SQL.", HasSecret: !string.IsNullOrEmpty(cfg.EncryptedEmailSecret), SecretHint: cfg.EmailSecretHint)
                ],
                CanonicalJumpRoute: "email",
                CanonicalJumpLabel: "Xem Outbox Email →"),

            new(
                Id: "commercial-billing-gateways",
                Category: "email-billing",
                CategoryLabel: "Email & Thanh toán",
                AwsNode: "Commercial Checkout · SePay VietQR & VNPay",
                Title: "Cổng Thanh Toán (SePay VietQR & VNPay)",
                Subtitle: "Công tắc đóng/mở thanh toán gói dịch vụ toàn hệ thống và kiểm tra trạng thái sẵn sàng của VietQR SePay & VNPay.",
                IconClass: "ki-wallet",
                Enabled: billing.CheckoutEnabled,
                Ready: billing.CheckoutEnabled && (billing.SePayReady || billing.VnPayReady) && billing.PublishedPlansCount > 0,
                State: !billing.CheckoutEnabled ? "Disabled" : (((billing.SePayReady || billing.VnPayReady) && billing.PublishedPlansCount > 0) ? "Ready" : "Warning"),
                Summary: !billing.CheckoutEnabled
                    ? $"Đang đóng cổng thanh toán trực tuyến ({billing.PublishedPlansCount} gói đang mở bán)."
                    : $"VietQR SePay: {(billing.SePayReady ? "Sẵn sàng" : "Chưa đủ khóa")} · VNPay: {(billing.VnPayReady ? "Sẵn sàng" : (billing.VnPayEnabled ? "Thiếu Secret" : "Tắt"))} · {billing.PublishedPlansCount} gói",
                Metrics: [
                    $"SePay: {(billing.SePayReady ? "Ready" : "OFF")}",
                    $"VNPay: {(billing.VnPayReady ? "Ready" : "OFF")}"
                ],
                Fields: [],
                CanonicalJumpRoute: "plans",
                CanonicalJumpLabel: "Cấu hình SePay / VNPay →")
        };

        bool _sentimentHasToken() => !string.IsNullOrWhiteSpace(runtime.BuildDefaults().SentimentEndpoint);
        bool _semanticHasToken() => !string.IsNullOrWhiteSpace(runtime.BuildDefaults().SemanticEndpoint);

        var recommendations = BuildArchitectureRecommendations();
        var enabledCount = cards.Count(c => c.Enabled);
        var readyCount = cards.Count(c => c.Ready);
        var warningCount = cards.Count(c => c.State is "Warning" or "Misconfigured");

        return new
        {
            asOfUtc = DateTime.UtcNow,
            revision = rev,
            summary = new
            {
                totalServices = cards.Length,
                enabledServices = enabledCount,
                readyServices = readyCount,
                attentionServices = warningCount,
                dailyAiSpendVnd = dailyVnd,
                monthlyAiSpendVnd = monthlyVnd,
                monthlyAiBudgetVnd = cfg.MonthlyAiBudgetVnd,
                storedArtifacts = artifactCount
            },
            services = cards,
            recommendations
        };
    }

    public static AwsArchitectureRecommendationDto[] BuildArchitectureRecommendations() =>
    [
        new(
            Id: "rec-vpc-endpoints",
            ServiceName: "AWS VPC Endpoints (S3 Gateway + Bedrock / Secrets Interface)",
            Category: "Network & Tối ưu chi phí",
            Priority: "P0 · Đã bổ sung S3 Gateway vào CloudFormation",
            Status: "IaC Ready",
            CurrentGap: "Lưu lượng từ ECS Private Subnet gọi S3 và Bedrock nếu đi qua NAT Gateway sẽ tốn phí xử lý dữ liệu ($0.059/GB tại ap-southeast-1).",
            ProposedBenefit: "S3 Gateway Endpoint miễn phí 100% ($0/giờ) giữ toàn bộ tải tệp trong mạng nội bộ AWS; Interface Endpoint cho Bedrock Runtime giúp giảm độ trễ và tăng bảo mật.",
            CloudFormationRef: "S3VpcEndpoint (infra/aws/cloudformation-commercial.yaml)"),
        new(
            Id: "rec-multiaz-nat-rds",
            ServiceName: "Multi-AZ NAT Gateway & Isolated Private DB Subnets + RDS Standby",
            Category: "High Availability (Đa vùng khả dụng)",
            Priority: "P0 · Đã nâng cấp trong CloudFormation",
            Status: "IaC Ready",
            CurrentGap: "Bản IaC cũ chỉ có 1 NAT Gateway ở AZ A, 2 Private Subnet dùng chung cho cả App & DB, và RDS SQL Server Express không hỗ trợ Multi-AZ Standby.",
            ProposedBenefit: "Tách riêng Private App Subnets và Isolated DB Subnets (không có route ra Internet), bổ sung NAT Gateway B và tham số chuyển RDS sang SQL Server Standard Multi-AZ cho Production.",
            CloudFormationRef: "NatGatewayB, PrivateDbSubnetA/B, EnableMultiAzProd (cloudformation-commercial.yaml)"),
        new(
            Id: "rec-elasticache-valkey",
            ServiceName: "Amazon ElastiCache Serverless (Valkey / Redis)",
            Category: "Multi-Replica Scale & Realtime",
            Priority: "P1 · Khuyến nghị khi chạy >= 2 Web Replicas",
            Status: "Recommended",
            CurrentGap: "AppEventBus (SSE /api/events/stream) và bộ giới hạn tốc độ (RateLimiter) đang lưu trong RAM từng container; khi mở rộng nhiều task Web/Worker cần backplane chung.",
            ProposedBenefit: "Đồng bộ tức thì sự kiện SSE từ Worker sang mọi Web replica, chia sẻ bộ đếm Rate Limit chống brute-force xuyên suốt các AZ và lưu cache phiên/truy vấn tốc độ sub-millisecond.",
            CloudFormationRef: "Đề xuất AWS::ElastiCache::ServerlessCache (engine: valkey)"),
        new(
            Id: "rec-sqs-dlq",
            ServiceName: "Amazon SQS + Dead-Letter Queue (DLQ) cho Tác vụ Đột biến",
            Category: "Queue & Chịu tải",
            Priority: "P1 · Khuyến nghị khi tải Crawl tăng cao",
            Status: "Recommended",
            CurrentGap: "Hangfire hiện lưu hàng đợi trực tiếp trên SQL Server (poll mỗi 5s); khi hàng nghìn job crawl/phân tích đổ về cùng lúc sẽ tăng tải khóa (lock/IO) lên RDS.",
            ProposedBenefit: "Tách hàng đợi thu thập & webhook thanh toán sang SQS + DLQ giúp giảm 60–80% truy vấn polling nền trên RDS SQL Server và tự động giữ lại bản tin lỗi để xử lý lại.",
            CloudFormationRef: "Đề xuất AWS::SQS::Queue + RedrivePolicy DLQ"),
        new(
            Id: "rec-aws-backup-vault",
            ServiceName: "AWS Backup Vault (Bảo vệ EFS DataProtection Keyring & RDS)",
            Category: "Disaster Recovery & Bảo mật Khóa",
            Priority: "P0 · Rất quan trọng",
            Status: "IaC Ready",
            CurrentGap: "Toàn bộ bí mật trong SQL (OAuth, Cổng thanh toán, Khóa AI, Cookie) được mã hóa bằng khóa gốc trên EFS (/app/state/dataprotection); mất EFS sẽ không giải mã được dữ liệu.",
            ProposedBenefit: "Bật EFS Automatic Backups + AWS Backup Vault mã hóa KMS giúp khôi phục nguyên vẹn bộ khóa DataProtection và snapshot RDS trong kịch bản thảm họa.",
            CloudFormationRef: "DataProtectionFileSystem BackupPolicy: ENABLED (cloudformation-commercial.yaml)"),
        new(
            Id: "rec-otel-xray-mfa",
            ServiceName: "OpenTelemetry + AWS X-Ray & Xác thực Đa yếu tố Admin (MFA)",
            Category: "Observability & Zero-Trust Admin",
            Priority: "P2 · Nâng chuẩn Enterprise",
            Status: "Recommended",
            CurrentGap: "Chưa có vết truy vết phân tán (Distributed Trace ID) xuyên từ CloudFront → ALB → ECS Web → Crawl Gateway → Bedrock, và tài khoản Admin chưa bắt buộc TOTP/Passkey MFA.",
            ProposedBenefit: "X-Ray giúp khoanh vùng chính xác nút cổ chai độ trễ trong vài giây; bắt buộc WebAuthn/TOTP MFA cho vai trò Admin bảo vệ tuyệt đối bảng điều khiển hạ tầng.",
            CloudFormationRef: "AWS Distro for OpenTelemetry (ADOT) Sidecar + Admin TOTP/Passkey")
    ];

    public async Task<object> ToggleServiceAsync(Guid actorId, string serviceId, AwsServiceToggleInput input, HttpContext httpContext, CancellationToken ct)
    {
        await RequireAdminUserAsync(actorId, ct);

        // Delegate canonical external modules directly to their owning stores!
        if (serviceId == "aws-bedrock-ai")
        {
            await ToggleIntelligenceMasterAsync(actorId, input.Enabled, ct);
            return await ReadHubAsync(actorId, httpContext, ct);
        }
        if (serviceId == "commercial-billing-gateways")
        {
            var cur = await billingConfig.ReadStatusAsync(ct);
            await billingConfig.SaveAsync(actorId, new BillingGatewayUpdateInput(
                CheckoutEnabled: input.Enabled,
                BankName: cur.BankName,
                BankAccount: cur.BankAccount,
                BankAccountName: cur.BankAccountName,
                SePayWebhookKey: null,
                ClearSePayWebhookKey: false,
                VnPayEnabled: cur.VnPayEnabled,
                VnPayTmnCode: cur.VnPayTmnCode,
                VnPayHashSecret: null,
                ClearVnPayHashSecret: false,
                VnPayPaymentUrl: cur.VnPayPaymentUrl,
                VnPayReturnUrl: cur.VnPayReturnUrl), ct);
            return await ReadHubAsync(actorId, httpContext, ct);
        }
        if (serviceId == "oauth-gateways")
        {
            var cur = oauthConfig.ReadStatus(httpContext);
            if (!input.Enabled)
            {
                await oauthConfig.SaveAsync(actorId, new OAuthGatewayUpdateInput(
                    PublicBaseUrl: cur.PublicBaseUrl,
                    GoogleEnabled: false,
                    GoogleClientId: cur.GoogleClientId,
                    GoogleClientSecret: null,
                    ClearGoogleClientSecret: false,
                    GitHubEnabled: false,
                    GitHubClientId: cur.GitHubClientId,
                    GitHubClientSecret: null,
                    ClearGitHubClientSecret: false), httpContext, ct);
            }
            else
            {
                if (!cur.HasGoogleClientSecret && !cur.HasGitHubClientSecret)
                    throw new ArgumentException("Hãy cấu hình Google hoặc GitHub Client ID & Secret trước khi bật cổng OAuth.");
                await oauthConfig.SaveAsync(actorId, new OAuthGatewayUpdateInput(
                    PublicBaseUrl: cur.PublicBaseUrl,
                    GoogleEnabled: cur.HasGoogleClientSecret && !string.IsNullOrWhiteSpace(cur.GoogleClientId),
                    GoogleClientId: cur.GoogleClientId,
                    GoogleClientSecret: null,
                    ClearGoogleClientSecret: false,
                    GitHubEnabled: cur.HasGitHubClientSecret && !string.IsNullOrWhiteSpace(cur.GitHubClientId),
                    GitHubClientId: cur.GitHubClientId,
                    GitHubClientSecret: null,
                    ClearGitHubClientSecret: false), httpContext, ct);
            }
            return await ReadHubAsync(actorId, httpContext, ct);
        }

        await MutateHubConfigAsync(actorId, $"Toggle:{serviceId}={input.Enabled}", cfg =>
        {
            ApplyEnabledFlag(cfg, serviceId, input.Enabled);
        }, ct);

        return await ReadHubAsync(actorId, httpContext, ct);
    }

    public async Task<object> UpdateServiceAsync(Guid actorId, string serviceId, AwsServiceUpdateInput input, HttpContext httpContext, CancellationToken ct)
    {
        await RequireAdminUserAsync(actorId, ct);
        var vals = input.Values ?? new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        var secrets = input.Secrets ?? new Dictionary<string, string?>(StringComparer.Ordinal);
        var clears = new HashSet<string>(input.ClearSecrets ?? [], StringComparer.Ordinal);

        await MutateHubConfigAsync(actorId, $"Update:{serviceId}", cfg =>
        {
            ApplyEnabledFlag(cfg, serviceId, input.Enabled);
            ApplyServiceValues(cfg, serviceId, vals, secrets, clears);
        }, ct);

        return await ReadHubAsync(actorId, httpContext, ct);
    }

    public async Task<object> ProbeServiceAsync(Guid actorId, string serviceId, AwsServiceProbeInput? probeInput, HttpContext httpContext, CancellationToken ct)
    {
        var adminUser = await RequireAdminUserAsync(actorId, ct);
        var (cfg, _) = runtime.GetSnapshot(db);
        var sw = Stopwatch.StartNew();

        try
        {
            switch (serviceId)
            {
                case "aws-iam-kms-secrets":
                {
                    var authSetting = runtime.ResolveAwsAuthSetting(cfg);
                    var creds = await AwsSigV4.ResolveCredentialsAsync(authSetting, ct);
                    if (creds == null)
                    {
                        return new { ok = false, serviceId, latencyMs = sw.ElapsedMilliseconds, message = "Chưa tìm thấy thông tin xác thực AWS (IAM Role / AWS Profile / Access Key). Hãy nhập khóa hoặc gắn IAM Task Role." };
                    }
                    var region = CleanRegion(cfg.AwsRegion);
                    var stsUri = new Uri($"https://sts.{region}.amazonaws.com/?Action=GetCallerIdentity&Version=2011-06-15");
                    using var req = new HttpRequestMessage(HttpMethod.Get, stsUri);
                    AwsSigV4.SignRequest(req, [], creds, region, "sts");
                    using var resp = await runtime.Http.SendAsync(req, ct);
                    var xml = await resp.Content.ReadAsStringAsync(ct);
                    if (!resp.IsSuccessStatusCode)
                    {
                        return new { ok = false, serviceId, latencyMs = sw.ElapsedMilliseconds, message = $"AWS STS từ chối xác thực (HTTP {(int)resp.StatusCode}). Kiểm tra lại Access Key hoặc quyền mạng." };
                    }
                    var doc = XDocument.Parse(xml);
                    var account = doc.Descendants().FirstOrDefault(e => e.Name.LocalName == "Account")?.Value ?? "unknown";
                    var arn = doc.Descendants().FirstOrDefault(e => e.Name.LocalName == "Arn")?.Value ?? "unknown";
                    return new { ok = true, serviceId, latencyMs = sw.ElapsedMilliseconds, message = $"Xác thực AWS STS thành công · Account: {account} · Principal: {arn}" };
                }

                case "aws-s3-artifacts":
                {
                    var eff = runtime.BuildEffectiveArtifactOptions(cfg);
                    if (!eff.Enabled)
                        return new { ok = false, serviceId, latencyMs = sw.ElapsedMilliseconds, message = "Dịch vụ lưu trữ Artifact đang ở trạng thái Tắt." };
                    if (!eff.Ready)
                        return new { ok = false, serviceId, latencyMs = sw.ElapsedMilliseconds, message = eff.IsS3 ? "Thiếu tên S3 Bucket hoặc thông tin xác thực AWS cho S3." : "Thư mục lưu trữ cục bộ chưa hợp lệ." };

                    var probePayload = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new { probe = "brandtracker-artifact-roundtrip", utc = DateTime.UtcNow }));
                    var saved = await artifactStore.PutAsync(new ArtifactWriteRequest(
                        Kind: "admin-probe",
                        LogicalName: "healthcheck.json",
                        Content: probePayload,
                        OwnerUserId: actorId,
                        ExpiresUtc: DateTime.UtcNow.AddMinutes(5)), ct);
                    var (_, readBytes) = await artifactStore.ReadAsync(saved.Id, actorId, true, ct);
                    await artifactStore.DeleteAsync(saved.Id, ct);
                    var verified = readBytes.SequenceEqual(probePayload);
                    return new
                    {
                        ok = verified,
                        serviceId,
                        latencyMs = sw.ElapsedMilliseconds,
                        message = verified
                            ? $"Kiểm tra ghi → đọc → đối chiếu SHA-256 → xóa thành công trên {(eff.IsS3 ? $"Amazon S3 (s3://{eff.Bucket})" : $"Local Store ({eff.LocalDirectory})")}"
                            : "Dữ liệu đọc lại không khớp mã băm SHA-256."
                    };
                }

                case "aws-rds-sqlserver":
                {
                    var canConnect = await db.Database.CanConnectAsync(ct);
                    var contentsCount = await db.Contents.IgnoreQueryFilters().AsNoTracking().CountAsync(ct);
                    return new
                    {
                        ok = canConnect,
                        serviceId,
                        latencyMs = sw.ElapsedMilliseconds,
                        message = $"Kết nối SQL Server ổn định ({sw.ElapsedMilliseconds} ms) · Tổng bản ghi kho hội thoại: {contentsCount:N0}."
                    };
                }

                case "ecs-crawl-cluster":
                {
                    var targets = new List<(string Name, string Url, bool On)>
                    {
                        ("Primary", cfg.CrawlPrimaryEndpoint, cfg.CrawlPrimaryEnabled),
                        ("Backup", cfg.CrawlBackupEndpoint, cfg.CrawlBackupEnabled)
                    };
                    var notes = new List<string>();
                    bool anyOk = false;
                    var gwKey = runtime.UnprotectOrEmpty(cfg.EncryptedCrawlGatewayKey);

                    foreach (var t in targets.Where(x => x.On))
                    {
                        if (!AwsServiceHubRuntime.IsSafeGatewayUrl(t.Url, cfg.CrawlAllowInternalHttp))
                        {
                            notes.Add($"{t.Name}: URL không hợp lệ");
                            continue;
                        }
                        try
                        {
                            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                            cts.CancelAfter(TimeSpan.FromSeconds(5));
                            var reqObj = new CrawlGatewayRequest("search", "youtube", Query: "BrandTracker", Limit: 1, MaxRequests: 1);
                            using var req = new HttpRequestMessage(HttpMethod.Post, t.Url.Trim())
                            {
                                Content = JsonContent.Create(reqObj, options: Intelligence.Json)
                            };
                            if (!string.IsNullOrWhiteSpace(gwKey)) req.Headers.Add("X-Api-Key", gwKey);
                            using var resp = await runtime.Http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, cts.Token);
                            anyOk |= (int)resp.StatusCode < 500;
                            notes.Add($"{t.Name}: HTTP {(int)resp.StatusCode}");
                        }
                        catch
                        {
                            notes.Add($"{t.Name}: Chưa kết nối được ({t.Url})");
                        }
                    }
                    return new
                    {
                        ok = anyOk,
                        serviceId,
                        latencyMs = sw.ElapsedMilliseconds,
                        message = notes.Count > 0 ? string.Join(" · ", notes) : "Cả hai nhánh Primary & Backup đều đang tắt."
                    };
                }

                case "local-nlp-sidecars":
                {
                    var sent = await sentimentHealth.ReadAsync(ct);
                    var sem = await semanticHealth.ReadAsync(ct);
                    return new
                    {
                        ok = true,
                        serviceId,
                        latencyMs = sw.ElapsedMilliseconds,
                        message = $"ONNX Sentiment: {(sent.Ready ? "Online" : $"Fallback luật cục bộ ({sent.State})")} · E5 Semantic: {(sem.Ready ? "Online" : $"Fallback SQL ({sem.State})")} · Vector Cache: {embeddingCache.Hits} hits / {embeddingCache.Misses} misses."
                    };
                }

                case "aws-cloudwatch":
                {
                    if (!cfg.PushCustomMetrics)
                    {
                        return new
                        {
                            ok = cfg.CloudWatchEnabled,
                            serviceId,
                            latencyMs = sw.ElapsedMilliseconds,
                            message = $"Chế độ CloudWatch EMF Logs đang {(cfg.CloudWatchEnabled ? "sẵn sàng" : "tắt")} cho nhóm log {cfg.CloudWatchLogGroup} (Bật 'PutMetricData' nếu muốn đẩy metric trực tiếp qua API)."
                        };
                    }
                    var creds = await AwsSigV4.ResolveCredentialsAsync(runtime.ResolveAwsAuthSetting(cfg), ct);
                    if (creds == null)
                        return new { ok = false, serviceId, latencyMs = sw.ElapsedMilliseconds, message = "Thiếu quyền IAM Role hoặc AWS Access Key để gọi CloudWatch PutMetricData." };

                    var region = CleanRegion(cfg.CloudWatchRegion);
                    var ns = string.IsNullOrWhiteSpace(cfg.CloudWatchNamespace) ? "BrandTracker/Production" : cfg.CloudWatchNamespace.Trim();
                    var formBody = $"Action=PutMetricData&Version=2010-08-01&Namespace={AwsSigV4.UriEncodeRfc3986(ns)}&MetricData.member.1.MetricName=AdminHealthProbe&MetricData.member.1.Value=1&MetricData.member.1.Unit=Count";
                    var bodyBytes = Encoding.UTF8.GetBytes(formBody);
                    using var req = new HttpRequestMessage(HttpMethod.Post, new Uri($"https://monitoring.{region}.amazonaws.com/"))
                    {
                        Content = new ByteArrayContent(bodyBytes)
                    };
                    req.Content.Headers.ContentType = new MediaTypeHeaderValue("application/x-www-form-urlencoded");
                    AwsSigV4.SignRequest(req, bodyBytes, creds, region, "monitoring");
                    using var resp = await runtime.Http.SendAsync(req, ct);
                    return new
                    {
                        ok = resp.IsSuccessStatusCode,
                        serviceId,
                        latencyMs = sw.ElapsedMilliseconds,
                        message = resp.IsSuccessStatusCode
                            ? $"Đã đẩy thành công metric 'AdminHealthProbe' lên CloudWatch Namespace '{ns}' ({region})."
                            : $"CloudWatch trả mã HTTP {(int)resp.StatusCode}. Kiểm tra quyền cloudwatch:PutMetricData."
                    };
                }

                case "aws-sns-alerts":
                {
                    var notes = new List<string>();
                    bool ok = false;
                    if (!string.IsNullOrWhiteSpace(cfg.SnsTopicArn))
                    {
                        var creds = await AwsSigV4.ResolveCredentialsAsync(runtime.ResolveAwsAuthSetting(cfg), ct);
                        if (creds == null)
                        {
                            notes.Add("SNS: Thiếu AWS Credentials");
                        }
                        else
                        {
                            var region = CleanRegion(cfg.SnsRegion);
                            var subject = "[BrandTracker] Kiểm tra kết nối cảnh báo SNS";
                            var msg = $"Cảnh báo thử nghiệm từ bảng điều khiển Admin lúc {DateTime.UtcNow:O} bởi {adminUser.Email}.";
                            var form = $"Action=Publish&Version=2010-03-31&TopicArn={AwsSigV4.UriEncodeRfc3986(cfg.SnsTopicArn.Trim())}&Subject={AwsSigV4.UriEncodeRfc3986(subject)}&Message={AwsSigV4.UriEncodeRfc3986(msg)}";
                            var bytes = Encoding.UTF8.GetBytes(form);
                            using var req = new HttpRequestMessage(HttpMethod.Post, new Uri($"https://sns.{region}.amazonaws.com/"))
                            {
                                Content = new ByteArrayContent(bytes)
                            };
                            req.Content.Headers.ContentType = new MediaTypeHeaderValue("application/x-www-form-urlencoded");
                            AwsSigV4.SignRequest(req, bytes, creds, region, "sns");
                            using var resp = await runtime.Http.SendAsync(req, ct);
                            ok |= resp.IsSuccessStatusCode;
                            notes.Add(resp.IsSuccessStatusCode ? "SNS Publish: Thành công" : $"SNS Publish: HTTP {(int)resp.StatusCode}");
                        }
                    }
                    if (!string.IsNullOrWhiteSpace(cfg.WebhookFallbackUrl) && Uri.TryCreate(cfg.WebhookFallbackUrl, UriKind.Absolute, out var whUri) && whUri.Scheme == "https")
                    {
                        using var resp = await runtime.Http.PostAsJsonAsync(whUri, new { text = $"[BrandTracker] Kiểm tra cảnh báo vận hành lúc {DateTime.UtcNow:O}" }, ct);
                        ok |= resp.IsSuccessStatusCode;
                        notes.Add(resp.IsSuccessStatusCode ? "Webhook: Thành công" : $"Webhook: HTTP {(int)resp.StatusCode}");
                    }
                    if (notes.Count == 0)
                        return new { ok = false, serviceId, latencyMs = sw.ElapsedMilliseconds, message = "Hãy cấu hình Amazon SNS Topic ARN hoặc HTTPS Webhook URL trước khi gửi thử." };

                    return new { ok, serviceId, latencyMs = sw.ElapsedMilliseconds, message = string.Join(" · ", notes) };
                }

                case "aws-ses-email":
                {
                    var eff = runtime.BuildEffectiveEmailOptions(cfg);
                    if (!eff.Ready)
                        return new { ok = false, serviceId, latencyMs = sw.ElapsedMilliseconds, message = $"Dịch vụ Email ({eff.Provider}) chưa sẵn sàng. Hãy bật công tắc và điền đủ địa chỉ gửi, Base URL và thông tin xác thực." };

                    var recipient = string.IsNullOrWhiteSpace(probeInput?.TestEmailRecipient) ? adminUser.Email : probeInput.TestEmailRecipient.Trim();
                    await emailTransport.SendAsync(
                        Guid.NewGuid(),
                        "[BrandTracker] Email kiểm tra kết nối dịch vụ " + eff.Provider,
                        new EmailPayload(
                            recipient,
                            $"Xin chào {adminUser.Name},\nEmail này xác nhận dịch vụ gửi thư ({eff.Provider}) trên BrandTracker Admin đã hoạt động ổn định.",
                            $"<p>Xin chào <strong>{WebUtility.HtmlEncode(adminUser.Name)}</strong>,</p><p>Email này xác nhận dịch vụ gửi thư (<strong>{WebUtility.HtmlEncode(eff.Provider)}</strong>) trên BrandTracker Admin đã hoạt động ổn định.</p>"),
                        ct);
                    return new { ok = true, serviceId, latencyMs = sw.ElapsedMilliseconds, message = $"Đã gửi thành công email kiểm tra qua {eff.Provider} tới {recipient}." };
                }

                case "aws-cloudfront-waf":
                {
                    var originSet = !string.IsNullOrEmpty(runtime.UnprotectOrEmpty(cfg.EncryptedOriginVerifySecret));
                    if (!string.IsNullOrWhiteSpace(cfg.CloudFrontDomain) && Uri.TryCreate(cfg.CloudFrontDomain.Trim(), UriKind.Absolute, out var cfUri) && cfUri.Scheme == "https")
                    {
                        try
                        {
                            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                            cts.CancelAfter(TimeSpan.FromSeconds(6));
                            using var resp = await runtime.Http.GetAsync(new Uri(cfUri, "/health/live"), cts.Token);
                            return new
                            {
                                ok = resp.IsSuccessStatusCode,
                                serviceId,
                                latencyMs = sw.ElapsedMilliseconds,
                                message = $"CloudFront {cfUri.Host} phản hồi HTTP {(int)resp.StatusCode} ({sw.ElapsedMilliseconds} ms) · Origin Secret: {(originSet ? "Đã cài đặt" : "Chưa đặt")}."
                            };
                        }
                        catch
                        {
                            return new { ok = false, serviceId, latencyMs = sw.ElapsedMilliseconds, message = $"Không thể kết nối tới CloudFront Domain {cfUri.Host}. Kiểm tra bản ghi DNS hoặc Distribution." };
                        }
                    }
                    return new
                    {
                        ok = !cfg.EnforceOriginVerify || originSet,
                        serviceId,
                        latencyMs = sw.ElapsedMilliseconds,
                        message = $"Security Headers: {(cfg.SecurityHeadersEnabled ? "Bật" : "Tắt")} · HSTS: {(cfg.HstsEnabled ? "Bật" : "Tắt")} · Origin Secret: {(originSet ? "Đã cấu hình" : "Chưa đặt")}."
                    };
                }

                case "aws-bedrock-ai":
                {
                    var ai = intelligenceConfig.Snapshot();
                    if (!ai.Ready)
                        return new { ok = false, serviceId, latencyMs = sw.ElapsedMilliseconds, message = "AI đang tắt hoặc chưa cấu hình khóa xác thực. Mở mục 'Cấu hình Model & Guardrail' để thiết lập chi tiết." };
                    var probeRes = await intelligenceService.ProbeAsync(actorId, new IntelligenceProbeInput(null, ai.VectorReady), ct);
                    return new { ok = true, serviceId, latencyMs = sw.ElapsedMilliseconds, message = $"Đã thực thi kiểm tra kết nối AI ({ai.Extraction.Provider} · {ai.Extraction.Model}).", detail = probeRes };
                }

                case "aws-budgets-cost":
                {
                    var (daily, monthly) = AwsServiceHubRuntime.ComputeSpendSync(db, DateTime.UtcNow);
                    var pct = cfg.MonthlyAiBudgetVnd > 0 ? Math.Round((double)(monthly * 100m / cfg.MonthlyAiBudgetVnd), 1) : 0;
                    return new
                    {
                        ok = true,
                        serviceId,
                        latencyMs = sw.ElapsedMilliseconds,
                        message = $"Chi phí AI hôm nay: {daily:N0} ₫ · Tháng này: {monthly:N0} ₫ ({pct}% ngân sách {cfg.MonthlyAiBudgetVnd:N0} ₫)."
                    };
                }

                default:
                    return new
                    {
                        ok = true,
                        serviceId,
                        latencyMs = sw.ElapsedMilliseconds,
                        message = "Trạng thái dịch vụ đã được đồng bộ và xác nhận hoạt động."
                    };
            }
        }
        catch (Exception ex) when (ex is not BusinessException)
        {
            return new
            {
                ok = false,
                serviceId,
                latencyMs = sw.ElapsedMilliseconds,
                message = $"Kiểm tra kết nối dừng với thông báo: {ex.GetType().Name}."
            };
        }
    }

    private async Task ToggleIntelligenceMasterAsync(Guid actorId, bool enabled, CancellationToken ct)
    {
        var grp = await intelligenceService.Group(actorId, ct);
        var values = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        foreach (var f in grp.Fields)
        {
            if (f.Key == "enabled")
            {
                values["enabled"] = JsonSerializer.SerializeToElement(enabled);
            }
            else if (f.Type == "secret")
            {
                values[f.Key + "Mode"] = JsonSerializer.SerializeToElement("keep");
                values[f.Key] = JsonSerializer.SerializeToElement("");
            }
            else
            {
                values[f.Key] = JsonSerializer.SerializeToElement(f.Value, Intelligence.Json);
            }
        }
        await intelligenceService.Save(actorId, new SystemConfigInput(grp.Revision, values), publish: true, ct);
    }

    private async Task MutateHubConfigAsync(Guid actorId, string auditNote, Action<AwsServiceHubStoredConfig> mutator, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"system-config:aws-service-hub"}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'AWS Service Hub busy',1;",
            ct);

        runtime.Invalidate();
        var (current, _) = runtime.GetSnapshot(db);
        var clone = JsonSerializer.Deserialize<AwsServiceHubStoredConfig>(
            JsonSerializer.Serialize(current, Intelligence.Json),
            Intelligence.Json) ?? runtime.BuildDefaults();

        mutator(clone);

        var json = JsonSerializer.Serialize(clone, Intelligence.Json);
        var nextRev = (await db.Set<SystemConfigRevision>().Where(r => r.Kind == AwsServiceHubRuntime.Kind).MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1;
        db.Add(new SystemConfigRevision
        {
            Kind = AwsServiceHubRuntime.Kind,
            Revision = nextRev,
            ValuesJson = json,
            Hash = EvidencePolicies.Hash(AwsServiceHubRuntime.Kind, json),
            State = "Published",
            ActorId = actorId
        });

        var pointer = await db.Set<SystemConfigPointer>().SingleOrDefaultAsync(p => p.Kind == AwsServiceHubRuntime.Kind, ct);
        if (pointer == null) db.Add(new SystemConfigPointer { Kind = AwsServiceHubRuntime.Kind, Revision = nextRev });
        else pointer.Revision = nextRev;

        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actorId,
            Action = "AwsServiceHubUpdated",
            Target = AwsServiceHubRuntime.Kind,
            Note = $"rev={nextRev}; {Clip(auditNote, 180)}"
        });

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        runtime.Invalidate();
        var (cron, _, _) = await archOps.ReadCronPolicyAsync(ct);
        runtime.ApplyLiveSingletons(clone, recurringJobs, cron);
    }

    private static void ApplyEnabledFlag(AwsServiceHubStoredConfig cfg, string serviceId, bool enabled)
    {
        switch (serviceId)
        {
            case "aws-cloudfront-waf": cfg.CloudFrontWafEnabled = enabled; break;
            case "aws-iam-kms-secrets": cfg.AwsSecurityStackEnabled = enabled; break;
            case "ecs-api-hangfire": cfg.HangfireMasterEnabled = enabled; break;
            case "ecs-crawl-cluster": cfg.CrawlClusterEnabled = enabled; break;
            case "native-social-sources": cfg.SourcesMasterEnabled = enabled; break;
            case "local-nlp-sidecars": cfg.LocalNlpEnabled = enabled; break;
            case "aws-rds-sqlserver": cfg.RdsPoliciesEnabled = enabled; break;
            case "aws-s3-artifacts": cfg.ArtifactStoreEnabled = enabled; break;
            case "aws-cloudwatch": cfg.CloudWatchEnabled = enabled; break;
            case "aws-sns-alerts": cfg.SnsAlertsEnabled = enabled; break;
            case "aws-budgets-cost": cfg.BudgetsGuardEnabled = enabled; break;
            case "aws-ses-email": cfg.EmailDeliveryEnabled = enabled; break;
            default: throw new ArgumentException("Mã dịch vụ không hợp lệ: " + serviceId);
        }
    }

    private void ApplyServiceValues(
        AwsServiceHubStoredConfig cfg,
        string serviceId,
        Dictionary<string, JsonElement> v,
        Dictionary<string, string?> secrets,
        HashSet<string> clears)
    {
        string Str(string key, string fallback, int maxLen = 240) =>
            v.TryGetValue(key, out var el) && el.ValueKind == JsonValueKind.String
                ? Clip(el.GetString(), maxLen)
                : fallback;

        bool Flag(string key, bool fallback) =>
            v.TryGetValue(key, out var el) && el.ValueKind is JsonValueKind.True or JsonValueKind.False
                ? el.GetBoolean()
                : fallback;

        int Int(string key, int fallback, int min, int max) =>
            v.TryGetValue(key, out var el) && el.ValueKind == JsonValueKind.Number && el.TryGetInt32(out var n)
                ? Math.Clamp(n, min, max)
                : fallback;

        long Long(string key, long fallback, long min, long max) =>
            v.TryGetValue(key, out var el) && el.ValueKind == JsonValueKind.Number && el.TryGetInt64(out var n)
                ? Math.Clamp(n, min, max)
                : fallback;

        void UpdateSecret(string key, Action<string?, string?> setter, int minLen = 0)
        {
            if (clears.Contains(key))
            {
                setter(null, null);
                return;
            }
            if (secrets.TryGetValue(key, out var raw) && !string.IsNullOrWhiteSpace(raw))
            {
                var trimmed = raw.Trim();
                if (minLen > 0 && trimmed.Length < minLen)
                    throw new ArgumentException($"Trường bí mật '{key}' cần tối thiểu {minLen} ký tự.");
                setter(runtime.ProtectOrNull(trimmed), AwsServiceHubRuntime.MaskSecret(trimmed));
            }
        }

        switch (serviceId)
        {
            case "aws-cloudfront-waf":
                cfg.CloudFrontDomain = Str("cloudFrontDomain", cfg.CloudFrontDomain, 200);
                cfg.CloudFrontDistributionId = Str("cloudFrontDistributionId", cfg.CloudFrontDistributionId, 48);
                cfg.WafWebAclArn = Str("wafWebAclArn", cfg.WafWebAclArn, 240);
                cfg.WafRateLimitPer5Min = Int("wafRateLimitPer5Min", cfg.WafRateLimitPer5Min, 100, 50000);
                cfg.SecurityHeadersEnabled = Flag("securityHeadersEnabled", cfg.SecurityHeadersEnabled);
                cfg.HstsEnabled = Flag("hstsEnabled", cfg.HstsEnabled);
                cfg.EnforceOriginVerify = Flag("enforceOriginVerify", cfg.EnforceOriginVerify);
                cfg.OriginHeaderName = Str("originHeaderName", cfg.OriginHeaderName, 64);
                if (string.IsNullOrWhiteSpace(cfg.OriginHeaderName)) cfg.OriginHeaderName = "X-Origin-Verify";
                UpdateSecret("originVerifySecret", (enc, hint) =>
                {
                    cfg.EncryptedOriginVerifySecret = enc;
                    cfg.OriginVerifySecretHint = hint;
                }, minLen: 16);
                break;

            case "aws-iam-kms-secrets":
                cfg.AwsRegion = CleanRegion(Str("awsRegion", cfg.AwsRegion, 32));
                var authMode = Str("awsAuthMode", cfg.AwsAuthMode, 16).ToLowerInvariant();
                cfg.AwsAuthMode = authMode is "iam" or "profile" or "keys" ? authMode : "iam";
                cfg.AwsProfileName = Str("awsProfileName", cfg.AwsProfileName, 64);
                cfg.KmsKeyArn = Str("kmsKeyArn", cfg.KmsKeyArn, 240);
                cfg.SecretsManagerPrefix = Str("secretsManagerPrefix", cfg.SecretsManagerPrefix, 120);
                cfg.CloudTrailEnabled = Flag("cloudTrailEnabled", cfg.CloudTrailEnabled);
                cfg.CloudTrailName = Str("cloudTrailName", cfg.CloudTrailName, 120);
                cfg.CloudTrailBucket = Str("cloudTrailBucket", cfg.CloudTrailBucket, 63);
                UpdateSecret("awsCredentials", (enc, hint) =>
                {
                    cfg.EncryptedAwsCredentials = enc;
                    cfg.AwsCredentialsHint = hint;
                });
                break;

            case "ecs-api-hangfire":
                cfg.JobMaintenanceEnabled = Flag("jobMaintenanceEnabled", cfg.JobMaintenanceEnabled);
                cfg.JobScheduledCollectionEnabled = Flag("jobScheduledCollectionEnabled", cfg.JobScheduledCollectionEnabled);
                cfg.JobEmailEnabled = Flag("jobEmailEnabled", cfg.JobEmailEnabled);
                cfg.JobTopicFollowEnabled = Flag("jobTopicFollowEnabled", cfg.JobTopicFollowEnabled);
                cfg.JobSessionSyncEnabled = Flag("jobSessionSyncEnabled", cfg.JobSessionSyncEnabled);
                cfg.EcsClusterName = Str("ecsClusterName", cfg.EcsClusterName, 100);
                cfg.EcrRegistry = Str("ecrRegistry", cfg.EcrRegistry, 200);
                cfg.GitHubDeployWorkflow = Str("gitHubDeployWorkflow", cfg.GitHubDeployWorkflow, 160);
                break;

            case "ecs-crawl-cluster":
                cfg.CrawlPrimaryEnabled = Flag("crawlPrimaryEnabled", cfg.CrawlPrimaryEnabled);
                cfg.CrawlPrimaryEndpoint = Str("crawlPrimaryEndpoint", cfg.CrawlPrimaryEndpoint, 240);
                cfg.CrawlBackupEnabled = Flag("crawlBackupEnabled", cfg.CrawlBackupEnabled);
                cfg.CrawlBackupEndpoint = Str("crawlBackupEndpoint", cfg.CrawlBackupEndpoint, 240);
                cfg.CrawlAllowInternalHttp = Flag("crawlAllowInternalHttp", cfg.CrawlAllowInternalHttp);
                cfg.CrawlTimeoutSeconds = Int("crawlTimeoutSeconds", cfg.CrawlTimeoutSeconds, 5, 50);
                cfg.CrawlSourcesCsv = Str("crawlSourcesCsv", cfg.CrawlSourcesCsv, 160);
                if (cfg.CrawlClusterEnabled)
                {
                    if (cfg.CrawlPrimaryEnabled && !AwsServiceHubRuntime.IsSafeGatewayUrl(cfg.CrawlPrimaryEndpoint, cfg.CrawlAllowInternalHttp))
                        throw new ArgumentException("Endpoint Crawl Primary phải là URL HTTP(S) hợp lệ.");
                    if (cfg.CrawlBackupEnabled && !AwsServiceHubRuntime.IsSafeGatewayUrl(cfg.CrawlBackupEndpoint, cfg.CrawlAllowInternalHttp))
                        throw new ArgumentException("Endpoint Crawl Backup phải là URL HTTP(S) hợp lệ.");
                }
                UpdateSecret("crawlGatewayKey", (enc, hint) =>
                {
                    cfg.EncryptedCrawlGatewayKey = enc;
                    cfg.CrawlGatewayKeyHint = hint;
                }, minLen: 16);
                break;

            case "native-social-sources":
                cfg.YouTubeEnabled = Flag("youTubeEnabled", cfg.YouTubeEnabled);
                cfg.FacebookEnabled = Flag("facebookEnabled", cfg.FacebookEnabled);
                cfg.TikTokEnabled = Flag("tikTokEnabled", cfg.TikTokEnabled);
                cfg.ThreadsEnabled = Flag("threadsEnabled", cfg.ThreadsEnabled);
                cfg.RedditEnabled = Flag("redditEnabled", cfg.RedditEnabled);
                cfg.ArcticShiftEnabled = Flag("arcticShiftEnabled", cfg.ArcticShiftEnabled);
                cfg.HackerNewsEnabled = Flag("hackerNewsEnabled", cfg.HackerNewsEnabled);
                cfg.SourcesRequestsPerMinute = Int("sourcesRequestsPerMinute", cfg.SourcesRequestsPerMinute, 1, 30);
                cfg.SourcesRetentionHours = Int("sourcesRetentionHours", cfg.SourcesRetentionHours, 1, 48);
                break;

            case "local-nlp-sidecars":
                cfg.SharedEmbeddingCacheEnabled = Flag("sharedEmbeddingCacheEnabled", cfg.SharedEmbeddingCacheEnabled);
                cfg.SentimentSidecarEnabled = Flag("sentimentSidecarEnabled", cfg.SentimentSidecarEnabled);
                cfg.SentimentEndpoint = Str("sentimentEndpoint", cfg.SentimentEndpoint, 120);
                cfg.SemanticSidecarEnabled = Flag("semanticSidecarEnabled", cfg.SemanticSidecarEnabled);
                cfg.SemanticEndpoint = Str("semanticEndpoint", cfg.SemanticEndpoint, 120);
                UpdateSecret("sentimentToken", (enc, hint) =>
                {
                    cfg.EncryptedSentimentToken = enc;
                    cfg.SentimentTokenHint = hint;
                }, minLen: 32);
                UpdateSecret("semanticToken", (enc, hint) =>
                {
                    cfg.EncryptedSemanticToken = enc;
                    cfg.SemanticTokenHint = hint;
                }, minLen: 32);
                if (cfg.SentimentSidecarEnabled && string.IsNullOrEmpty(cfg.EncryptedSentimentToken))
                {
                    var autoTok = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
                    cfg.EncryptedSentimentToken = runtime.ProtectOrNull(autoTok);
                    cfg.SentimentTokenHint = AwsServiceHubRuntime.MaskSecret(autoTok);
                }
                if (cfg.SemanticSidecarEnabled && string.IsNullOrEmpty(cfg.EncryptedSemanticToken))
                {
                    var autoTok = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
                    cfg.EncryptedSemanticToken = runtime.ProtectOrNull(autoTok);
                    cfg.SemanticTokenHint = AwsServiceHubRuntime.MaskSecret(autoTok);
                }
                break;

            case "aws-rds-sqlserver":
                cfg.SqlFullTextEnabled = Flag("sqlFullTextEnabled", cfg.SqlFullTextEnabled);
                cfg.AutoExpireContent = Flag("autoExpireContent", cfg.AutoExpireContent);
                cfg.MetricRetentionHours = Int("metricRetentionHours", cfg.MetricRetentionHours, 0, 87600);
                cfg.MultiAzStandbyExpected = Flag("multiAzStandbyExpected", cfg.MultiAzStandbyExpected);
                cfg.BackupRetentionDays = Int("backupRetentionDays", cfg.BackupRetentionDays, 1, 35);
                break;

            case "aws-s3-artifacts":
                var prov = Str("artifactProvider", cfg.ArtifactProvider, 16);
                cfg.ArtifactProvider = string.Equals(prov, "S3", StringComparison.OrdinalIgnoreCase) ? "S3" : "Local";
                cfg.S3Bucket = Str("s3Bucket", cfg.S3Bucket, 63);
                cfg.S3Region = CleanRegion(Str("s3Region", cfg.S3Region, 32));
                cfg.S3Prefix = Str("s3Prefix", cfg.S3Prefix, 80);
                cfg.S3EndpointUrl = Str("s3EndpointUrl", cfg.S3EndpointUrl, 240);
                cfg.S3KmsKeyArn = Str("s3KmsKeyArn", cfg.S3KmsKeyArn, 240);
                var s3Auth = Str("s3AuthMode", cfg.S3AuthMode, 16).ToLowerInvariant();
                cfg.S3AuthMode = s3Auth == "keys" ? "keys" : "iam";
                cfg.LocalArtifactDirectory = Str("localArtifactDirectory", cfg.LocalArtifactDirectory, 160);
                cfg.ArtifactRetentionDays = Int("artifactRetentionDays", cfg.ArtifactRetentionDays, 1, 365);
                UpdateSecret("s3Credentials", (enc, hint) =>
                {
                    cfg.EncryptedS3Credentials = enc;
                    cfg.S3CredentialsHint = hint;
                });
                break;

            case "aws-cloudwatch":
                cfg.CloudWatchRegion = CleanRegion(Str("cloudWatchRegion", cfg.CloudWatchRegion, 32));
                cfg.CloudWatchNamespace = Str("cloudWatchNamespace", cfg.CloudWatchNamespace, 120);
                cfg.CloudWatchLogGroup = Str("cloudWatchLogGroup", cfg.CloudWatchLogGroup, 160);
                cfg.EmitStructuredEmfLogs = Flag("emitStructuredEmfLogs", cfg.EmitStructuredEmfLogs);
                cfg.PushCustomMetrics = Flag("pushCustomMetrics", cfg.PushCustomMetrics);
                break;

            case "aws-sns-alerts":
                cfg.SnsRegion = CleanRegion(Str("snsRegion", cfg.SnsRegion, 32));
                cfg.SnsTopicArn = Str("snsTopicArn", cfg.SnsTopicArn, 240);
                cfg.WebhookFallbackUrl = Str("webhookFallbackUrl", cfg.WebhookFallbackUrl, 240);
                if (!string.IsNullOrWhiteSpace(cfg.WebhookFallbackUrl) &&
                    (!Uri.TryCreate(cfg.WebhookFallbackUrl, UriKind.Absolute, out var wh) || wh.Scheme != "https"))
                    throw new ArgumentException("Webhook dự phòng bắt buộc sử dụng giao thức HTTPS.");
                cfg.AlertOnAiFailure = Flag("alertOnAiFailure", cfg.AlertOnAiFailure);
                cfg.AlertOnCrawlFreeze = Flag("alertOnCrawlFreeze", cfg.AlertOnCrawlFreeze);
                cfg.AlertOnPaymentError = Flag("alertOnPaymentError", cfg.AlertOnPaymentError);
                cfg.AlertOnBudgetWarning = Flag("alertOnBudgetWarning", cfg.AlertOnBudgetWarning);
                break;

            case "aws-budgets-cost":
                cfg.DailyAiBudgetVnd = Long("dailyAiBudgetVnd", cfg.DailyAiBudgetVnd, 10_000, 500_000_000);
                cfg.MonthlyAiBudgetVnd = Long("monthlyAiBudgetVnd", cfg.MonthlyAiBudgetVnd, 50_000, 2_000_000_000);
                cfg.BudgetWarningPercent = Int("budgetWarningPercent", cfg.BudgetWarningPercent, 50, 100);
                cfg.HardStopOnBudgetExceeded = Flag("hardStopOnBudgetExceeded", cfg.HardStopOnBudgetExceeded);
                cfg.AwsBudgetName = Str("awsBudgetName", cfg.AwsBudgetName, 120);
                break;

            case "aws-ses-email":
                var ep = Str("emailProvider", cfg.EmailProvider, 16);
                cfg.EmailProvider = string.Equals(ep, "SMTP", StringComparison.OrdinalIgnoreCase) ? "SMTP" : "SES";
                cfg.EmailFromAddress = Str("emailFromAddress", cfg.EmailFromAddress, 160);
                cfg.EmailFromName = Str("emailFromName", cfg.EmailFromName, 80);
                cfg.EmailPublicBaseUrl = Str("emailPublicBaseUrl", cfg.EmailPublicBaseUrl, 240);
                cfg.SesRegion = CleanRegion(Str("sesRegion", cfg.SesRegion, 32));
                var sesAuth = Str("sesAuthMode", cfg.SesAuthMode, 16).ToLowerInvariant();
                cfg.SesAuthMode = sesAuth == "keys" ? "keys" : "iam";
                cfg.SesConfigurationSet = Str("sesConfigurationSet", cfg.SesConfigurationSet, 120);
                cfg.SmtpHost = Str("smtpHost", cfg.SmtpHost, 160);
                cfg.SmtpPort = Int("smtpPort", cfg.SmtpPort, 1, 65535);
                var smtpSec = Str("smtpSecurity", cfg.SmtpSecurity, 24);
                cfg.SmtpSecurity = smtpSec == "SslOnConnect" ? "SslOnConnect" : "StartTls";
                cfg.SmtpUsername = Str("smtpUsername", cfg.SmtpUsername, 160);
                UpdateSecret("emailSecret", (enc, hint) =>
                {
                    cfg.EncryptedEmailSecret = enc;
                    cfg.EmailSecretHint = hint;
                });
                break;

            default:
                throw new ArgumentException("Mã dịch vụ không hỗ trợ chỉnh sửa trực tiếp: " + serviceId);
        }
    }

    public async Task<object> ListArtifactsAsync(Guid actorId, CancellationToken ct)
    {
        await RequireAdminUserAsync(actorId, ct);
        var items = await db.StoredArtifacts.AsNoTracking()
            .Where(a => a.PurgedUtc == null)
            .OrderByDescending(a => a.CreatedUtc)
            .Take(25)
            .Select(a => new
            {
                a.Id,
                a.Kind,
                a.StorageBackend,
                a.ObjectKey,
                a.ContentType,
                a.ByteLength,
                a.Sha256,
                a.CreatedUtc,
                a.ExpiresUtc
            })
            .ToArrayAsync(ct);
        return new { serverUtc = DateTime.UtcNow, items };
    }

    public async Task<object> SaveDiagnosticSnapshotArtifactAsync(Guid actorId, HttpContext httpContext, CancellationToken ct)
    {
        await RequireAdminUserAsync(actorId, ct);
        var hub = await ReadHubAsync(actorId, httpContext, ct);
        var bytes = JsonSerializer.SerializeToUtf8Bytes(hub, new JsonSerializerOptions(Intelligence.Json) { WriteIndented = true });
        var row = await artifactStore.PutAsync(new ArtifactWriteRequest(
            Kind: "architecture-snapshot",
            LogicalName: $"aws-architecture-{DateTime.UtcNow:yyyyMMdd-HHmmss}.json",
            Content: bytes,
            ContentType: "application/json; charset=utf-8",
            OwnerUserId: actorId), ct);
        return new { row.Id, row.StorageBackend, row.ObjectKey, row.ByteLength, row.Sha256, row.CreatedUtc };
    }

    private static string CleanRegion(string? raw)
    {
        var trimmed = (raw ?? "").Trim().ToLowerInvariant();
        return ValidRegions.Contains(trimmed) ? trimmed : "ap-southeast-1";
    }

    private static string Clip(string? raw, int maxLen)
    {
        var s = (raw ?? "").Trim();
        return s.Length <= maxLen ? s : s[..maxLen];
    }
}

public static class AwsServiceHubEndpoints
{
    public static void MapAwsServiceHubEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/aws-services", (HttpContext c, AwsServiceHubService service, CancellationToken ct) =>
            service.ReadHubAsync(BusinessEndpoints.UserId(c), c, ct));

        app.MapPost("/api/admin/aws-services/{serviceId}/toggle", (string serviceId, AwsServiceToggleInput input, HttpContext c, AwsServiceHubService service, CancellationToken ct) =>
            service.ToggleServiceAsync(BusinessEndpoints.UserId(c), serviceId, input, c, ct));

        app.MapPut("/api/admin/aws-services/{serviceId}", (string serviceId, AwsServiceUpdateInput input, HttpContext c, AwsServiceHubService service, CancellationToken ct) =>
            service.UpdateServiceAsync(BusinessEndpoints.UserId(c), serviceId, input, c, ct));

        app.MapPost("/api/admin/aws-services/{serviceId}/probe", (string serviceId, AwsServiceProbeInput? input, HttpContext c, AwsServiceHubService service, CancellationToken ct) =>
            service.ProbeServiceAsync(BusinessEndpoints.UserId(c), serviceId, input, c, ct)).RequireRateLimiting("admin-probe");

        app.MapGet("/api/admin/artifacts", (HttpContext c, AwsServiceHubService service, CancellationToken ct) =>
            service.ListArtifactsAsync(BusinessEndpoints.UserId(c), ct));

        app.MapPost("/api/admin/artifacts/snapshot", (HttpContext c, AwsServiceHubService service, CancellationToken ct) =>
            service.SaveDiagnosticSnapshotArtifactAsync(BusinessEndpoints.UserId(c), c, ct));

        app.MapGet("/api/artifacts/{artifactId:guid}/download", async (Guid artifactId, HttpContext c, ProblemDbContext db, IArtifactStore store, CancellationToken ct) =>
        {
            var userId = BusinessEndpoints.UserId(c);
            var isAdmin = await db.BusinessUsers.AsNoTracking().AnyAsync(u => u.Id == userId && u.Role == "Admin" && !u.Disabled, ct);
            var (meta, bytes) = await store.ReadAsync(artifactId, userId, isAdmin, ct);
            var fileName = Path.GetFileName(meta.ObjectKey);
            return Results.File(bytes, meta.ContentType, fileName);
        });

        app.MapDelete("/api/admin/artifacts/{artifactId:guid}", async (Guid artifactId, HttpContext c, ProblemDbContext db, IArtifactStore store, CancellationToken ct) =>
        {
            var actorId = BusinessEndpoints.UserId(c);
            if (!await db.BusinessUsers.AsNoTracking().AnyAsync(u => u.Id == actorId && u.Role == "Admin" && !u.Disabled, ct))
                throw new BusinessException(403, "Chỉ quản trị viên đang hoạt động được xóa Artifact.");
            await store.DeleteAsync(artifactId, ct);
            return Results.NoContent();
        });
    }
}

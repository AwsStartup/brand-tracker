using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Hangfire;
using Hangfire.Storage;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record ArchitectureCronPolicy(
    string MaintenanceCron = "*/2 * * * *",
    string ScheduledCollectionCron = "*/5 * * * *",
    string EmailCron = "*/2 * * * *",
    string TopicFollowCron = "*/5 * * * *",
    string SessionSyncCron = "*/2 * * * *")
{
    public static ArchitectureCronPolicy FromConfiguration(IConfiguration configuration) => new(
        MaintenanceCron: CleanCronOrDefault(configuration["Jobs:MaintenanceCron"], "*/2 * * * *"),
        ScheduledCollectionCron: CleanCronOrDefault(configuration["Jobs:ScheduledCollectionCron"], "*/5 * * * *"),
        EmailCron: CleanCronOrDefault(configuration["Jobs:EmailCron"], "*/2 * * * *"),
        TopicFollowCron: CleanCronOrDefault(configuration["Jobs:TopicFollowCron"], "*/5 * * * *"),
        SessionSyncCron: CleanCronOrDefault(configuration["Jobs:SessionSyncCron"], "*/2 * * * *"));

    private static string CleanCronOrDefault(string? raw, string fallback) =>
        !string.IsNullOrWhiteSpace(raw) && ArchitectureOpsService.IsValidCronExpression(raw.Trim()) ? raw.Trim() : fallback;
}

public sealed record ArchitectureSecurityPolicy(
    bool SecurityHeadersEnabled = true,
    bool HstsEnabled = true,
    bool EnforceOriginVerifyHeader = false,
    int AdminProbePermitPerMinute = 10,
    int AuthPermitPerMinute = 10);

public sealed class RuntimeSecurityPolicyStore
{
    private readonly IConfiguration _configuration;
    private volatile ArchitectureSecurityPolicy? _cached;
    private volatile string? _runtimeOriginHeaderName;
    private volatile string? _runtimeOriginVerifySecret;

    public RuntimeSecurityPolicyStore(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public string OriginHeaderName =>
        !string.IsNullOrWhiteSpace(_runtimeOriginHeaderName)
            ? _runtimeOriginHeaderName!
            : string.IsNullOrWhiteSpace(_configuration["Security:OriginVerifyHeader"])
                ? "X-Origin-Verify"
                : _configuration["Security:OriginVerifyHeader"]!.Trim();

    public string? OriginVerifySecret =>
        !string.IsNullOrEmpty(_runtimeOriginVerifySecret)
            ? _runtimeOriginVerifySecret
            : string.IsNullOrWhiteSpace(_configuration["Security:OriginVerifySecret"])
                ? null
                : _configuration["Security:OriginVerifySecret"]!.Trim();

    public void SetRuntimeOriginSecret(string? headerName, string? secret)
    {
        _runtimeOriginHeaderName = string.IsNullOrWhiteSpace(headerName) ? null : headerName.Trim();
        _runtimeOriginVerifySecret = string.IsNullOrWhiteSpace(secret) ? null : secret.Trim();
    }

    public ArchitectureSecurityPolicy DefaultPolicy => new(
        SecurityHeadersEnabled: _configuration.GetValue("Security:HeadersEnabled", true),
        HstsEnabled: _configuration.GetValue("Security:HstsEnabled", true),
        EnforceOriginVerifyHeader: _configuration.GetValue("Security:EnforceOriginVerify", !string.IsNullOrWhiteSpace(OriginVerifySecret)),
        AdminProbePermitPerMinute: Math.Clamp(_configuration.GetValue("Security:AdminProbePermitPerMinute", 10), 2, 60),
        AuthPermitPerMinute: Math.Clamp(_configuration.GetValue("Security:AuthPermitPerMinute", 10), 3, 60));

    public ArchitectureSecurityPolicy Current => _cached ?? DefaultPolicy;

    public void Update(ArchitectureSecurityPolicy policy) => _cached = policy;

    public bool VerifyOriginHeader(HttpContext context)
    {
        var policy = Current;
        var expected = OriginVerifySecret;
        if (!policy.EnforceOriginVerifyHeader || string.IsNullOrEmpty(expected)) return true;
        if (context.Request.Path.StartsWithSegments("/health")) return true;
        if (!context.Request.Headers.TryGetValue(OriginHeaderName, out var values)) return false;
        var provided = values.FirstOrDefault() ?? "";
        var expectedBytes = Encoding.UTF8.GetBytes(expected);
        var providedBytes = Encoding.UTF8.GetBytes(provided);
        return CryptographicOperations.FixedTimeEquals(expectedBytes, providedBytes);
    }
}

public sealed class ArchitectureOpsService(
    ProblemDbContext db,
    IConfiguration configuration,
    RuntimeSecurityPolicyStore securityStore,
    IntelligenceConfiguration intelligenceConfig,
    OAuthGatewayConfiguration oauthConfig,
    ArtifactStorageOptions artifactOptions,
    SemanticHealth semanticHealth,
    SentimentHealth sentimentHealth,
    EncryptedSessionVault sessionVault,
    IRecurringJobManager? recurringJobs = null)
{
    public const string JobsKind = "jobs-schedule";
    public const string SecurityKind = "security-policy";

    public static readonly (string Id, string Label, string Queue, string Purpose)[] KnownJobs =
    [
        ("content-lifecycle", "Vòng đời dữ liệu & dọn Artifact/Order hết hạn", "default", "Xử lý đơn hết hạn, dọn nội dung & S3/Local artifact quá hạn, khôi phục phiên thu thập & phân tích treo."),
        ("scheduled-collection-no-ai", "Thu thập tự động theo lịch (0 token AI)", "scheduler", "Thực thi các lịch thu thập định kỳ của thương hiệu qua SourceGovernor không tiêu tốn hạn mức AI."),
        ("email-notifications", "Gửi thông báo Email hàng đợi", "notifications", "Phát hành thông báo sự cố thương hiệu, đơn hàng và cảnh báo hệ thống qua SMTP/SES."),
        (TopicFollowJob.RecurringId, "Theo dõi chủ đề & chu kỳ thương hiệu", "scheduler", "Cập nhật chu kỳ theo dõi chủ đề đã cấu hình và đối chiếu biến động phản hồi mới."),
        ("session-vault-sync", "Đồng bộ & bảo vệ Kho Phiên Cookie đa Worker", "scheduler", "Đồng bộ phiên mã hóa DataProtection xuống worker và tự gỡ file phiên đã hết hạn hoặc bị đóng băng.")
    ];

    private static readonly Regex CronTokenRegex = new(
        @"^(\*|\*\/[1-9][0-9]?|[0-9]{1,2}(-[0-9]{1,2})?(,[0-9]{1,2}(-[0-9]{1,2})?)*)$",
        RegexOptions.CultureInvariant | RegexOptions.Compiled);

    public static bool IsValidCronExpression(string? cron)
    {
        if (string.IsNullOrWhiteSpace(cron) || cron.Length > 64) return false;
        var parts = cron.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return parts.Length == 5 && parts.All(p => CronTokenRegex.IsMatch(p));
    }

    private async Task RequireAdminAsync(Guid actor, CancellationToken ct)
    {
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == actor && u.Role == "Admin" && !u.Disabled, ct))
            throw new BusinessException(403, "Chỉ quản trị viên đang hoạt động được phép quản trị kiến trúc & lịch nền.");
    }

    public async Task<(ArchitectureCronPolicy Cron, int Revision, string Hash)> ReadCronPolicyAsync(CancellationToken ct)
    {
        var pointer = await db.Set<SystemConfigPointer>().AsNoTracking().SingleOrDefaultAsync(p => p.Kind == JobsKind, ct);
        if (pointer == null)
        {
            var def = ArchitectureCronPolicy.FromConfiguration(configuration);
            return (def, 0, EvidencePolicies.Hash(JobsKind, JsonSerializer.Serialize(def, Intelligence.Json)));
        }
        var rev = await db.Set<SystemConfigRevision>().AsNoTracking()
            .SingleOrDefaultAsync(r => r.Kind == JobsKind && r.Revision == pointer.Revision && r.State == "Published", ct);
        if (rev == null)
        {
            var def = ArchitectureCronPolicy.FromConfiguration(configuration);
            return (def, 0, EvidencePolicies.Hash(JobsKind, JsonSerializer.Serialize(def, Intelligence.Json)));
        }
        var parsed = JsonSerializer.Deserialize<ArchitectureCronPolicy>(rev.ValuesJson, Intelligence.Json)
            ?? ArchitectureCronPolicy.FromConfiguration(configuration);
        return (parsed, rev.Revision, rev.Hash);
    }

    public async Task<(ArchitectureSecurityPolicy Policy, int Revision, string Hash)> ReadSecurityPolicyAsync(CancellationToken ct)
    {
        var pointer = await db.Set<SystemConfigPointer>().AsNoTracking().SingleOrDefaultAsync(p => p.Kind == SecurityKind, ct);
        if (pointer == null)
        {
            var def = securityStore.DefaultPolicy;
            securityStore.Update(def);
            return (def, 0, EvidencePolicies.Hash(SecurityKind, JsonSerializer.Serialize(def, Intelligence.Json)));
        }
        var rev = await db.Set<SystemConfigRevision>().AsNoTracking()
            .SingleOrDefaultAsync(r => r.Kind == SecurityKind && r.Revision == pointer.Revision && r.State == "Published", ct);
        if (rev == null)
        {
            var def = securityStore.DefaultPolicy;
            securityStore.Update(def);
            return (def, 0, EvidencePolicies.Hash(SecurityKind, JsonSerializer.Serialize(def, Intelligence.Json)));
        }
        var parsed = JsonSerializer.Deserialize<ArchitectureSecurityPolicy>(rev.ValuesJson, Intelligence.Json)
            ?? securityStore.DefaultPolicy;
        securityStore.Update(parsed);
        return (parsed, rev.Revision, rev.Hash);
    }

    public async Task<object> ReadConfigurationAsync(Guid actor, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var (cron, cronRev, cronHash) = await ReadCronPolicyAsync(ct);
        var (sec, secRev, secHash) = await ReadSecurityPolicyAsync(ct);

        var history = await db.Set<SystemConfigRevision>().AsNoTracking()
            .Where(r => r.Kind == JobsKind || r.Kind == SecurityKind)
            .OrderByDescending(r => r.Revision)
            .Take(60)
            .ToArrayAsync(ct);

        object[] HistoryOf(string kind) => history
            .Where(r => r.Kind == kind)
            .Select(r => (object)new { r.Revision, r.State, r.CreatedUtc, Actor = r.ActorId, r.Hash, r.RestoredFrom })
            .ToArray();

        var groups = new[]
        {
            new ConfigGroup(
                JobsKind,
                "Lịch Cron & Tác vụ nền (Hangfire Scheduler)",
                "Quản lý biểu thức Cron 5 trường chuẩn cho toàn bộ 5 tác vụ định kỳ của kiến trúc Web/Worker. Khi xuất bản, lịch mới được cập nhật trực tiếp vào Hangfire SQL Storage không cần khởi động lại.",
                "Immediate",
                "Available",
                cronRev,
                cronHash,
                [
                    new("maintenanceCron", "Cron Vòng đời dữ liệu & dọn Artifact (content-lifecycle)", "text", cron.MaintenanceCron, "Mặc định: */2 * * * * (mỗi 2 phút). Dọn bài/đơn/S3 artifact hết hạn & phục hồi job treo."),
                    new("scheduledCollectionCron", "Cron Thu thập tự động theo lịch (scheduled-collection-no-ai)", "text", cron.ScheduledCollectionCron, "Mặc định: */5 * * * * (mỗi 5 phút). Quét lịch thu thập 0 token AI."),
                    new("emailCron", "Cron Thông báo Email (email-notifications)", "text", cron.EmailCron, "Mặc định: */2 * * * * (mỗi 2 phút). Gửi email cảnh báo & hóa đơn."),
                    new("topicFollowCron", "Cron Theo dõi chủ đề thương hiệu (topic-follow)", "text", cron.TopicFollowCron, "Mặc định: */5 * * * * (mỗi 5 phút). Đối chiếu chu kỳ chủ đề."),
                    new("sessionSyncCron", "Cron Đồng bộ Kho Phiên Cookie (session-vault-sync)", "text", cron.SessionSyncCron, "Mặc định: */2 * * * * (mỗi 2 phút). Đồng bộ & gỡ phiên hết hạn/đóng băng trên các worker.")
                ],
                HistoryOf(JobsKind)),
            new ConfigGroup(
                SecurityKind,
                "Bảo mật Kiến trúc, Edge Headers & Chống lạm dụng",
                "Kiểm soát HTTP Security Headers (HSTS, Frame-Ancestors/DENY, Nosniff, Permissions-Policy), xác thực bí mật CloudFront/WAF Origin Header và ngưỡng chống dò khóa API.",
                "Immediate",
                "Available",
                secRev,
                secHash,
                [
                    new("securityHeadersEnabled", "Bật HTTP Security Headers (Nosniff, X-Frame-Options, Referrer & Permissions-Policy)", "boolean", sec.SecurityHeadersEnabled, "Bảo vệ chống clickjacking, MIME sniffing và rò rỉ referrer trên mọi phản hồi."),
                    new("hstsEnabled", "Bật Strict-Transport-Security (HSTS) trên HTTPS Production", "boolean", sec.HstsEnabled, "Ép trình duyệt luôn kết nối qua TLS/HTTPS khi chạy ngoài môi trường Development."),
                    new("enforceOriginVerifyHeader", "Bắt buộc kiểm tra CloudFront / WAF Origin Secret Header", "boolean", sec.EnforceOriginVerifyHeader, $"Khi đã cấu hình Security__OriginVerifySecret, từ chối truy cập trực tiếp không qua CloudFront/WAF ({securityStore.OriginHeaderName})."),
                    new("adminProbePermitPerMinute", "Giới hạn lượt gọi thử kết nối AI mỗi phút (Rate Limit)", "number", sec.AdminProbePermitPerMinute, "Bảo vệ tránh gọi nhầm hoặc spam API Bedrock/OpenAI từ công cụ Probe.", 2, 60),
                    new("authPermitPerMinute", "Giới hạn lượt đăng nhập / OAuth mỗi phút theo IP", "number", sec.AuthPermitPerMinute, "Ngưỡng chống brute-force đăng nhập tài khoản và OAuth callback.", 3, 60)
                ],
                HistoryOf(SecurityKind))
        };

        var status = await BuildStatusSnapshotAsync(ct);
        return new { groups, status };
    }

    public async Task<object> ReadStatusAsync(Guid actor, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        return await BuildStatusSnapshotAsync(ct);
    }

    public async Task<object> TriggerJobAsync(Guid actor, string jobId, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var match = KnownJobs.FirstOrDefault(j => string.Equals(j.Id, jobId, StringComparison.Ordinal));
        if (string.IsNullOrEmpty(match.Id))
            throw new ArgumentException("Mã cron job không hợp lệ.");

        if (recurringJobs == null)
            throw new BusinessException(503, "Bộ lập lịch Hangfire chưa được kích hoạt trong tiến trình này.");

        var (cron, _, _) = await ReadCronPolicyAsync(ct);
        RegisterRecurringJobs(recurringJobs, cron);
        recurringJobs.Trigger(match.Id);

        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actor,
            Action = "ArchitectureJobTriggered",
            Target = match.Id,
            Note = $"Triggered recurring job '{match.Id}' on queue '{match.Queue}'"
        });
        await db.SaveChangesAsync(ct);
        return await BuildStatusSnapshotAsync(ct);
    }

    public static string Normalize(string kind, Dictionary<string, JsonElement>? values)
    {
        if (kind == JobsKind)
        {
            var keys = new[] { "maintenanceCron", "scheduledCollectionCron", "emailCron", "topicFollowCron", "sessionSyncCron" };
            if (values == null || values.Count != keys.Length || values.Keys.Except(keys, StringComparer.Ordinal).Any())
                throw new ArgumentException("Cần đầy đủ 5 trường biểu thức Cron hợp lệ.");

            string Cron(string key)
            {
                if (values[key].ValueKind != JsonValueKind.String) throw new ArgumentException("Biểu thức Cron không hợp lệ: " + key);
                var v = values[key].GetString()!.Trim();
                if (!IsValidCronExpression(v))
                    throw new ArgumentException($"Biểu thức Cron '{key}' phải gồm đúng 5 trường chuẩn (ví dụ: */5 * * * *).");
                return v;
            }

            var model = new ArchitectureCronPolicy(
                Cron("maintenanceCron"),
                Cron("scheduledCollectionCron"),
                Cron("emailCron"),
                Cron("topicFollowCron"),
                Cron("sessionSyncCron"));
            return JsonSerializer.Serialize(model, Intelligence.Json);
        }

        if (kind == SecurityKind)
        {
            var keys = new[] { "securityHeadersEnabled", "hstsEnabled", "enforceOriginVerifyHeader", "adminProbePermitPerMinute", "authPermitPerMinute" };
            if (values == null || values.Count != keys.Length || values.Keys.Except(keys, StringComparer.Ordinal).Any())
                throw new ArgumentException("Cần đầy đủ trường chính sách bảo mật hợp lệ.");

            bool Flag(string key) => values[key].ValueKind is JsonValueKind.True or JsonValueKind.False
                ? values[key].GetBoolean()
                : throw new ArgumentException("Giá trị bật/tắt không hợp lệ: " + key);
            int Num(string key, int min, int max) => values[key].ValueKind == JsonValueKind.Number && values[key].TryGetInt32(out var n) && n >= min && n <= max
                ? n
                : throw new ArgumentException($"Giá trị ngoài giới hạn ({min}–{max}): {key}");

            var model = new ArchitectureSecurityPolicy(
                Flag("securityHeadersEnabled"),
                Flag("hstsEnabled"),
                Flag("enforceOriginVerifyHeader"),
                Num("adminProbePermitPerMinute", 2, 60),
                Num("authPermitPerMinute", 3, 60));
            return JsonSerializer.Serialize(model, Intelligence.Json);
        }

        throw new ArgumentException("Nhóm cấu hình kiến trúc không hợp lệ.");
    }

    public async Task<object> ValidateAsync(Guid actor, string kind, SystemConfigInput input, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var json = Normalize(kind, input.Values);
        return new { Valid = true, Values = json };
    }

    public Task<SystemConfigRevision> SaveAsync(Guid actor, string kind, SystemConfigInput input, bool publish, CancellationToken ct) =>
        AppendAsync(actor, kind, input.ExpectedRevision, Normalize(kind, input.Values), publish, null, ct);

    public async Task<SystemConfigRevision> RollbackAsync(Guid actor, string kind, SystemConfigRollback input, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var previous = await db.Set<SystemConfigRevision>().AsNoTracking()
            .SingleOrDefaultAsync(r => r.Kind == kind && r.Revision == input.TargetRevision && r.State == "Published", ct)
            ?? throw new BusinessException(404, "Không tìm thấy phiên bản đã xuất bản.");
        var canonical = Normalize(kind, JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(previous.ValuesJson)!);
        return await AppendAsync(actor, kind, input.ExpectedRevision, canonical, true, input.TargetRevision, ct);
    }

    private async Task<SystemConfigRevision> AppendAsync(Guid actor, string kind, int expected, string json, bool publish, int? restoredFrom, CancellationToken ct)
    {
        if (expected < 0) throw new ArgumentException("Phiên bản không hợp lệ.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var resource = "system-config:" + kind;
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Configuration busy',1;", ct);
        await RequireAdminAsync(actor, ct);

        var pointer = await db.Set<SystemConfigPointer>().SingleOrDefaultAsync(p => p.Kind == kind, ct);
        if (pointer != null) await db.Entry(pointer).ReloadAsync(ct);
        if ((pointer?.Revision ?? 0) != expected)
            throw new BusinessException(409, "Cấu hình đã thay đổi. Hãy tải lại trước khi lưu.");

        var nextRev = (await db.Set<SystemConfigRevision>().Where(r => r.Kind == kind).MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1;
        var revision = new SystemConfigRevision
        {
            Kind = kind,
            Revision = nextRev,
            ValuesJson = json,
            Hash = EvidencePolicies.Hash(kind, json),
            State = publish ? "Published" : "Draft",
            ActorId = actor,
            RestoredFrom = restoredFrom
        };
        db.Add(revision);
        await db.SaveChangesAsync(ct);

        if (publish)
        {
            if (pointer == null) db.Add(new SystemConfigPointer { Kind = kind, Revision = revision.Revision });
            else pointer.Revision = revision.Revision;
        }

        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actor,
            Action = publish ? (restoredFrom == null ? "SystemConfigPublished" : "SystemConfigRolledBack") : "SystemConfigDrafted",
            Target = kind,
            Note = "revision=" + revision.Revision + "; hash=" + revision.Hash
        });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        if (publish)
        {
            if (kind == JobsKind && recurringJobs != null)
            {
                var cron = JsonSerializer.Deserialize<ArchitectureCronPolicy>(json, Intelligence.Json)!;
                RegisterRecurringJobs(recurringJobs, cron);
            }
            else if (kind == SecurityKind)
            {
                var sec = JsonSerializer.Deserialize<ArchitectureSecurityPolicy>(json, Intelligence.Json)!;
                securityStore.Update(sec);
            }
        }

        return revision;
    }

    private async Task<object> BuildStatusSnapshotAsync(CancellationToken ct)
    {
        var (cron, _, _) = await ReadCronPolicyAsync(ct);
        var (sec, _, _) = await ReadSecurityPolicyAsync(ct);
        var ai = intelligenceConfig.Snapshot();
        var oauth = oauthConfig.Resolve();
        var sessions = await sessionVault.ListAsync(ct);
        var sem = await semanticHealth.ReadAsync(ct);
        var sent = await sentimentHealth.ReadAsync(ct);

        var jobsEnabled = configuration.GetValue("Jobs:Enabled", true);
        var proxyEnabled = configuration.GetValue("ForwardedHeaders:Enabled", false);
        var keyRingConfigured = !string.IsNullOrWhiteSpace(configuration["Business:DataProtectionPath"]);
        var originSecretConfigured = !string.IsNullOrWhiteSpace(securityStore.OriginVerifySecret);

        string DefaultCronFor(string id) => id switch
        {
            "content-lifecycle" => cron.MaintenanceCron,
            "scheduled-collection-no-ai" => cron.ScheduledCollectionCron,
            "email-notifications" => cron.EmailCron,
            TopicFollowJob.RecurringId => cron.TopicFollowCron,
            "session-vault-sync" => cron.SessionSyncCron,
            _ => "*/5 * * * *"
        };

        var recurringMap = new Dictionary<string, RecurringJobDto>(StringComparer.Ordinal);
        int activeServers = 0;
        long enqueued = 0, processing = 0, scheduled = 0, failed = 0, succeeded = 0;
        try
        {
            if (JobStorage.Current != null)
            {
                using var conn = JobStorage.Current.GetConnection();
                foreach (var dto in conn.GetRecurringJobs())
                    recurringMap[dto.Id] = dto;

                var mon = JobStorage.Current.GetMonitoringApi();
                activeServers = mon.Servers().Count;
                var stats = mon.GetStatistics();
                enqueued = stats.Enqueued;
                processing = stats.Processing;
                scheduled = stats.Scheduled;
                failed = stats.Failed;
                succeeded = stats.Succeeded;
            }
        }
        catch { /* Hangfire storage may not be initialized in lightweight unit tests */ }

        var cronItems = KnownJobs.Select(j =>
        {
            recurringMap.TryGetValue(j.Id, out var dto);
            return new
            {
                id = j.Id,
                label = j.Label,
                queue = dto?.Queue ?? j.Queue,
                purpose = j.Purpose,
                cron = dto?.Cron ?? DefaultCronFor(j.Id),
                registered = dto != null,
                lastExecutionUtc = dto?.LastExecution,
                nextExecutionUtc = dto?.NextExecution,
                lastJobState = dto?.LastJobState ?? (dto != null ? "Scheduled" : "PendingRegistration")
            };
        }).ToArray();

        var activeSessions = sessions.Count(s => s.Status == "Active" && s.Enabled);
        var frozenSessions = sessions.Count(s => s.Status is "Frozen" or "Expired");
        var storedArtifactsCount = await db.StoredArtifacts.AsNoTracking().CountAsync(a => a.PurgedUtc == null, ct);

        var services = new object[]
        {
            new
            {
                id = "bedrock-ai",
                category = "AI & NLP",
                title = $"AI Synthesis & Vector ({ai.Extraction.Provider})",
                ready = ai.Ready,
                state = ai.Ready ? "Ready" : (ai.Enabled ? "Misconfigured" : "Disabled"),
                summary = ai.Ready
                    ? $"Model: {ai.Extraction.Model}" + (ai.Extraction.Provider == "Bedrock" ? $" · Region {ai.Extraction.EffectiveRegion}" : "") + (ai.VectorReady ? $" · Vector: {ai.Embedding.Model}" : " · Chưa bật Vector")
                    : "Chưa bật hoặc thiếu thông tin xác thực mô hình AI."
            },
            new
            {
                id = "local-nlp",
                category = "AI & NLP",
                title = "Phễu lọc 0-Token (ONNX Sentiment & E5 Semantic)",
                ready = true,
                state = "Ready",
                summary = $"Luật ngữ nghĩa cục bộ luôn sẵn sàng · Sidecar Sentiment: {(sent.Ready ? "Online" : "Fallback cục bộ")} · E5: {(sem.Ready ? "Online" : "Fallback SQL")}"
            },
            new
            {
                id = "storage-s3-sql",
                category = "Storage & Vault",
                title = $"Lưu trữ SQL Server & Artifact ({(artifactOptions.IsS3 ? "Amazon S3" : "Local Store")})",
                ready = artifactOptions.Ready,
                state = artifactOptions.Ready ? "Ready" : "Misconfigured",
                summary = $"{(artifactOptions.IsS3 ? $"S3 Bucket: {artifactOptions.Bucket} ({artifactOptions.Region})" : $"Local: {artifactOptions.LocalDirectory}")} · {storedArtifactsCount} artifact lưu trữ"
            },
            new
            {
                id = "session-api-vault",
                category = "Storage & Vault",
                title = "Kho Cookie & Khóa mã hóa DataProtection",
                ready = true,
                state = frozenSessions > 0 ? "Warning" : "Ready",
                summary = $"{activeSessions}/5 phiên cookie hoạt động" + (frozenSessions > 0 ? $" · {frozenSessions} phiên đóng băng/hết hạn" : "") + (keyRingConfigured ? " · Keyring bền vững (EFS/Disk)" : " · Keyring mặc định máy chủ")
            },
            new
            {
                id = "edge-security",
                category = "Security & Edge",
                title = "Bảo mật HTTP, Cookie+CSRF, OAuth PKCE & Edge WAF",
                ready = sec.SecurityHeadersEnabled,
                state = sec.EnforceOriginVerifyHeader && !originSecretConfigured ? "Warning" : "Ready",
                summary = $"Headers: {(sec.SecurityHeadersEnabled ? "Bật" : "Tắt")} · Proxy/ALB: {(proxyEnabled ? "Bật" : "Trực tiếp")} · Origin Verify: {(sec.EnforceOriginVerifyHeader && originSecretConfigured ? "Đang khóa" : "Tắt")} · OAuth: {(oauth.Google.Ready || oauth.GitHub.Ready ? "Đã kết nối" : "Chưa bật")}"
            },
            new
            {
                id = "hangfire-workers",
                category = "Cron & Workers",
                title = "Hangfire Workers & 5 Lịch Cron Định kỳ",
                ready = jobsEnabled && cronItems.All(c => c.registered || activeServers == 0),
                state = jobsEnabled ? "Ready" : "Disabled",
                summary = $"Worker: {(jobsEnabled ? $"{activeServers} server hoạt động" : "Tách sang Worker container")} · Hàng đợi: {enqueued} chờ · {processing} đang chạy · {failed} lỗi"
            }
        };

        return new
        {
            asOfUtc = DateTime.UtcNow,
            jobsEnabled,
            workerStats = new { activeServers, enqueued, processing, scheduled, succeeded, failed },
            services,
            cronJobs = cronItems
        };
    }

    public static void RegisterRecurringJobs(IRecurringJobManager recurring, ArchitectureCronPolicy cron, IReadOnlySet<string>? disabledJobIds = null)
    {
        void Apply(string id, Action add)
        {
            if (disabledJobIds != null && disabledJobIds.Contains(id))
                recurring.RemoveIfExists(id);
            else
                add();
        }

        Apply("content-lifecycle", () => recurring.AddOrUpdate<MaintenanceJob>("content-lifecycle",
            j => j.RunAsync(CancellationToken.None), cron.MaintenanceCron));
        Apply("scheduled-collection-no-ai", () => recurring.AddOrUpdate<ScheduledCollectionJob>("scheduled-collection-no-ai", "scheduler",
            j => j.RunAsync(CancellationToken.None), cron.ScheduledCollectionCron));
        Apply("email-notifications", () => recurring.AddOrUpdate<EmailNotificationJob>("email-notifications", "notifications",
            j => j.RunAsync(CancellationToken.None), cron.EmailCron));
        Apply(TopicFollowJob.RecurringId, () => recurring.AddOrUpdate<TopicFollowJob>(TopicFollowJob.RecurringId, "scheduler",
            j => j.RunAsync(CancellationToken.None), cron.TopicFollowCron));
        Apply("session-vault-sync", () => recurring.AddOrUpdate<SessionVaultSyncJob>("session-vault-sync", "scheduler",
            j => j.RunAsync(CancellationToken.None), cron.SessionSyncCron));
    }

    public static void ApplyStartupPoliciesAndJobs(IServiceProvider services, IConfiguration configuration, bool registerJobs)
    {
        ArchitectureCronPolicy cron = ArchitectureCronPolicy.FromConfiguration(configuration);
        try
        {
            using var scope = services.CreateScope();
            var ops = scope.ServiceProvider.GetRequiredService<ArchitectureOpsService>();
            cron = ops.ReadCronPolicyAsync(CancellationToken.None).GetAwaiter().GetResult().Cron;
            _ = ops.ReadSecurityPolicyAsync(CancellationToken.None).GetAwaiter().GetResult();
        }
        catch { /* Un-migrated test database or transient startup state falls back to configuration defaults */ }

        if (!registerJobs) return;
        try
        {
            using var scope = services.CreateScope();
            var recurring = scope.ServiceProvider.GetRequiredService<IRecurringJobManager>();
            RegisterRecurringJobs(recurring, cron);
        }
        catch { }
    }
}

public static class ArchitectureOpsEndpoints
{
    public static void MapArchitectureOpsEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/architecture-config", (HttpContext c, ArchitectureOpsService service, CancellationToken ct) =>
            service.ReadConfigurationAsync(BusinessEndpoints.UserId(c), ct));

        app.MapGet("/api/admin/architecture/status", (HttpContext c, ArchitectureOpsService service, CancellationToken ct) =>
            service.ReadStatusAsync(BusinessEndpoints.UserId(c), ct));

        app.MapPost("/api/admin/architecture/jobs/{jobId}/trigger", (string jobId, HttpContext c, ArchitectureOpsService service, CancellationToken ct) =>
            service.TriggerJobAsync(BusinessEndpoints.UserId(c), jobId, ct));

        app.MapPost("/api/admin/architecture-config/{kind}/validate", (string kind, SystemConfigInput input, HttpContext c, ArchitectureOpsService service, CancellationToken ct) =>
            service.ValidateAsync(BusinessEndpoints.UserId(c), kind, input, ct));

        app.MapPost("/api/admin/architecture-config/{kind}/draft", (string kind, SystemConfigInput input, HttpContext c, ArchitectureOpsService service, CancellationToken ct) =>
            service.SaveAsync(BusinessEndpoints.UserId(c), kind, input, false, ct));

        app.MapPost("/api/admin/architecture-config/{kind}/publish", (string kind, SystemConfigInput input, HttpContext c, ArchitectureOpsService service, CancellationToken ct) =>
            service.SaveAsync(BusinessEndpoints.UserId(c), kind, input, true, ct));

        app.MapPost("/api/admin/architecture-config/{kind}/rollback", (string kind, SystemConfigRollback input, HttpContext c, ArchitectureOpsService service, CancellationToken ct) =>
            service.RollbackAsync(BusinessEndpoints.UserId(c), kind, input, ct));
    }
}

using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record TopicWatchPlan(string Query, string[] Platforms, int IntervalHours = 24,
    int CreditsPer30Days = 30, int PostsPerPlatform = 1, bool IncludeAi = false,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    string? PublishedWindow = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingDefault)]
    bool NewestFirst = false,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    string? EngagementPriority = null);
public sealed record TopicWatchInput(TopicWatchPlan Plan, int TopicRevision, int Revision = 0);
public sealed record TopicWatchView(TopicWatchPlan Plan, int TopicRevision, int Revision, DateTime UpdatedUtc, bool ScopeChanged);
public sealed record TopicWatchPlatform(string Id, bool Enabled, string Setup);
public sealed record TopicWatchPreview(string State, int ScheduledCycles30Days, int CreditsPerCycle, int BudgetedCycles30Days,
    int CreditCeiling30Days, int MaxPosts30Days, int MaxCommentsPerPost, int MaxRequestsPerPost,
    int CurrentCreditsRemaining, DateTime CurrentPeriodEndsUtc, TopicWatchPlatform[] Platforms, string[] Warnings);

public sealed class TopicWatchService(ProblemDbContext db, BusinessService business, LiveResearchOptions live,
    ConversationSourceOptions sources, RedditOptions reddit, IConfiguration config, TopicFollowScheduler? scheduler = null,
    CrawlGatewayRouter? gateways = null)
{
    private async Task<ResearchTopic> Owned(Guid id, Guid user, CancellationToken ct) =>
        await db.Set<ResearchTopic>().AsNoTracking().SingleOrDefaultAsync(t => t.Id == id && t.UserId == user, ct)
        ?? throw new BusinessException(404, "Không tìm thấy chủ đề này.");

    public static TopicWatchPlan Validate(TopicWatchInput input)
    {
        var p = input?.Plan;
        if (p == null || string.IsNullOrWhiteSpace(p.Query) || p.Query.Trim().Length is < 2 or > 250 || p.Query.Any(char.IsControl) ||
            p.Platforms is not { Length: >= 1 and <= 5 } || p.Platforms.Any(s => !SocialSearch.Platforms.Contains(s)) ||
            p.Platforms.Distinct(StringComparer.Ordinal).Count() != p.Platforms.Length ||
            p.IntervalHours is not (1 or 6 or 24) || p.CreditsPer30Days is < 1 or > 3000 || p.PostsPerPlatform is < 1 or > CollectionLoadOptions.MaxPostsPerSource ||
            input!.TopicRevision < 1 || input.Revision < 0)
            throw new ArgumentException("Chọn từ khóa 2–250 ký tự, 1–5 nền tảng khác nhau, chu kỳ 1/6/24 giờ, 1–3.000 lượt trong 30 ngày và 1–5 bài mỗi nguồn.");
        if (p.CreditsPer30Days < (p.IncludeAi ? 2 : 1)) throw new ArgumentException("Ngân sách phải đủ cho ít nhất một chu kỳ dự kiến.");
        if (!CollectionPublicationWindow.IsValid(p.PublishedWindow)) throw new ArgumentException("Chọn khoảng ngày đăng hợp lệ.");
        if (!CollectionLoadOptions.IsValidPriority(p.EngagementPriority) || p.EngagementPriority != null && p.NewestFirst)
            throw new ArgumentException("Chọn một thứ tự ưu tiên hợp lệ.");
        return p with { Query = p.Query.Trim(), Platforms = p.Platforms.Order(StringComparer.Ordinal).ToArray(),
            PublishedWindow = p.PublishedWindow == "all" ? null : p.PublishedWindow };
    }

    private TopicWatchPlatform Platform(string source, HashSet<string>? workerSessions)
    {
        var enabled = live.Enabled && (source == "reddit" ? reddit.IsConfigured : sources.IsEnabled(source));
        var gateway = enabled && source != "reddit" && gateways?.Providers(source, "search").Any() == true;
        var setup = !enabled ? "Disabled" : source == "reddit" ? "ApiConfiguredUnverified" :
            gateway ? "GatewayConfiguredUnverified" :
            workerSessions == null && !File.Exists(live.BrowserScript) ? "ScriptMissing" :
            (workerSessions?.Contains(source) ?? File.Exists(live.SessionPath(source))) ? "SessionPresentUnverified" :
            source is "facebook" or "threads" or "tiktok" ? "PublicSearchUnverified" : "AnonymousUnverified";
        return new(source, enabled, setup);
    }

    internal async Task<TopicWatchPlatform[]> ReadPlatforms(IEnumerable<string> selected, CancellationToken ct)
    {
        HashSet<string>? workerSessions = null;
        if (scheduler != null && !config.GetValue("Jobs:Enabled", true))
        {
            // The separate worker mounts the browser and syncs sessions from the shared vault.
            var now = DateTime.UtcNow;
            var active = await db.CrawlSourceSessions.AsNoTracking()
                .Where(s => s.Enabled && s.Status == "Active" && s.CookieCount > 0 && s.EncryptedPayload != null
                    && (s.EarliestExpiryUtc == null || s.EarliestExpiryUtc > now))
                .Select(s => s.Source).ToArrayAsync(ct);
            workerSessions = active.ToHashSet(StringComparer.Ordinal);
        }
        return selected.Select(source => Platform(source, workerSessions)).ToArray();
    }

    internal static bool SetupAvailable(TopicWatchPlatform platform) =>
        platform.Setup is "ApiConfiguredUnverified" or "GatewayConfiguredUnverified" or "SessionPresentUnverified" or "AnonymousUnverified" or "PublicSearchUnverified";

    private static TopicWatchView View(TopicWatchDraft d, ResearchTopic t) => new(
        JsonSerializer.Deserialize<TopicWatchPlan>(d.PlanJson, Intelligence.Json)!, d.TopicRevision, d.Revision, d.UpdatedUtc, d.TopicRevision != t.Revision);

    public async Task<object> Read(Guid id, Guid user, CancellationToken ct)
    {
        var topic = await Owned(id, user, ct);
        var draft = await db.Set<TopicWatchDraft>().AsNoTracking().SingleOrDefaultAsync(d => d.TopicId == id, ct);
        return new { State = "DraftOnly", Draft = draft == null ? null : View(draft, topic), Platforms = await ReadPlatforms(SocialSearch.Platforms, ct) };
    }

    public async Task<TopicWatchView> Save(Guid id, Guid user, TopicWatchInput input, CancellationToken ct)
    {
        var plan = Validate(input);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"research-topics:" + user},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Topic busy',1;", ct);
        var topic = await Owned(id, user, ct);
        if (topic.Revision != input.TopicRevision) throw new BusinessException(409, "Chủ đề đã thay đổi. Mở lại chủ đề trước khi lưu kế hoạch.");
        var row = await db.Set<TopicWatchDraft>().SingleOrDefaultAsync(d => d.TopicId == id, ct);
        if ((row?.Revision ?? 0) != input.Revision) throw new BusinessException(409, "Bản nháp đã được sửa ở nơi khác. Tải lại trước khi lưu.");
        var json = JsonSerializer.Serialize(plan, Intelligence.Json);
        if (row == null) { row = new() { TopicId = id, PlanJson = json, TopicRevision = topic.Revision }; db.Add(row); }
        else if (row.PlanJson != json || row.TopicRevision != topic.Revision)
        { row.PlanJson = json; row.TopicRevision = topic.Revision; row.Revision++; row.UpdatedUtc = DateTime.UtcNow; }
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return View(row, topic);
    }

    public async Task<TopicWatchPreview> Preview(Guid id, Guid user, TopicWatchInput input, CancellationToken ct)
    {
        var topic = await Owned(id, user, ct); var plan = Validate(input);
        if (topic.Revision != input.TopicRevision) throw new BusinessException(409, "Chủ đề đã thay đổi. Mở lại chủ đề trước khi xem dự toán.");
        var entitlement = await business.Entitlements(user, ct);
        var cycles = 720 / plan.IntervalHours; var credits = plan.IncludeAi ? 2 : 1;
        var budgeted = Math.Min(cycles, plan.CreditsPer30Days / credits);
        var available = Math.Max(0, entitlement.Limit - entitlement.Used);
        var platforms = await ReadPlatforms(plan.Platforms, ct);
        var warnings = new List<string> {
            "Bản nháp chưa kích hoạt lịch. Xem trước và lưu nháp không tạo job, gọi AI, gửi email hoặc giữ/trừ lượt.",
            "Dự toán cho 30 ngày liên tục theo khoảng giờ, không phải tháng lịch; chưa chọn giờ chạy đầu tiên.",
            "Một chu kỳ dự kiến dùng 1 lượt thu thập; nếu chọn AI thì thêm tối đa 1 lượt nghiên cứu. Khi bật theo dõi, mỗi chu kỳ tính vào trần 30 ngày gần nhất dù tài khoản được hoàn lượt vì nguồn không có dữ liệu.",
            "Khoảng ngày đăng được tính lại theo thời điểm từng chu kỳ. Số bài có thể lưu phụ thuộc nguồn và ngày đăng xác định được.",
            "Hạn mức tài khoản là ảnh chụp kỳ hiện tại, dùng chung với các nghiên cứu khác; không bảo đảm ngân sách cho 30 ngày tiếp theo.",
            "Chưa dự toán tiền/token hoặc xác minh truy cập nguồn trực tiếp. Cần kiểm tra quyền, nguồn và ngân sách lần nữa trước khi kích hoạt." };
        var schedulerStatus = scheduler?.Read() ?? TopicFollowScheduler.FromLocalJobs(config);
        if (!schedulerStatus.Ready) warnings.Add(schedulerStatus.Message!);
        if (platforms.Any(p => !SetupAvailable(p))) warnings.Add("Một số nguồn chưa đủ cấu hình. Có thể lưu nháp để hoàn thiện sau.");
        if (platforms.Any(p => p.Setup == "PublicSearchUnverified")) warnings.Add("Nguồn chưa có phiên sẽ thử tìm công khai. Nền tảng có thể yêu cầu quản trị viên kết nối phiên.");
        if (budgeted < cycles) warnings.Add("Ngân sách dự kiến không đủ mọi chu kỳ; cần tăng khoảng giờ hoặc giảm phạm vi trước khi bật.");
        if (budgeted * credits > available) warnings.Add("Dự toán vượt số lượt còn lại của kỳ hiện tại.");
        return new("DraftOnly", cycles, credits, budgeted, budgeted * credits, budgeted * plan.Platforms.Length * plan.PostsPerPlatform,
            50, 6, available, entitlement.End, platforms, warnings.ToArray());
    }
}

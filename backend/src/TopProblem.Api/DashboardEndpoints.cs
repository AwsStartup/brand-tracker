using System.Globalization;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record DashboardDayView(string Date, int Posts, int Comments, int CasesCreated, int CasesResolved, int Answers);
public sealed record DashboardCountView(string Name, int Count);
public sealed record DashboardSourceView(string Source, int Posts, int Comments, DateTime? LastRetrievedUtc);
public sealed record DashboardBrandProgressView(
    Guid Id, string Name, string Kind, string Website, int OpenCases, int ResolvedCases, int TotalCases,
    int TotalActions, int DoneActions, int ProgressPercent, DateTime UpdatedUtc);
public sealed record DashboardActionItemView(
    Guid Id, Guid CaseId, string CaseTitle, Guid BrandId, string BrandName, string Priority,
    string Title, string Status, DateOnly? DueDate, bool IsOverdue);
public sealed record DashboardActivityItemView(
    Guid Id, Guid CaseId, string CaseTitle, string BrandName, string Kind, string Summary, DateTime CreatedUtc);
public sealed record DashboardThreadItemView(
    string Id, string Source, string Community, string Title, int CommentCount, DateTime RetrievedUtc);
public sealed record DashboardAlertView(string Kind, string Tone, string Title, string Detail, string TargetRoute);
public sealed record DashboardSentimentOverview(
    int ScoredComments, int Negative, int Positive, int Mixed, int Neutral, int NeedsReview, int FilteredNoiseComments);
public sealed record DashboardOverviewView(
    DateTime AsOfUtc, DateOnly AsOfDate, int Days, string TimeZone,
    int BrandsCount, int OpenCases, int InProgressCases, int WaitingCases, int ResolvedCases30d, int TotalCases,
    int TotalActions, int DoneActions, int OverdueActions, int DueSoonActions, int TotalEvidence,
    int StoredPosts, int StoredComments, int TrackedTopics, int SavedAnswers,
    DashboardCountView[] Stages, DashboardCountView[] Priorities,
    DashboardDayView[] Daily, DashboardSourceView[] Sources,
    DashboardBrandProgressView[] Brands, DashboardActionItemView[] UpcomingActions,
    DashboardActivityItemView[] RecentActivities, DashboardThreadItemView[] RecentThreads,
    DashboardAlertView[] Alerts,
    DashboardSentimentOverview? Sentiment = null);

public sealed record CrmCalendarEventView(
    string Id, string Kind, Guid CaseId, Guid? ActionId, Guid BrandId, string BrandName,
    string Title, string StageOrStatus, string Priority, DateOnly Date, bool IsOverdue, string Description);
public sealed record CrmCalendarView(DateOnly AsOfDate, string TimeZone, CrmCalendarEventView[] Events);

public static class DashboardEndpoints
{
    private const string BusinessTimeZone = "Asia/Ho_Chi_Minh";

    public static void MapDashboardEndpoints(this WebApplication app)
    {
        app.MapGet("/api/dashboard/overview", async (HttpContext c, BusinessOptions options, ProblemDbContext db, int? days, CancellationToken ct) =>
        {
            Guid? actor = null;
            if (options.Enabled)
            {
                actor = c.Items["business-user"] is BusinessUser { Disabled: false } user
                    ? user.Id
                    : throw new BusinessException(401, "Vui lòng đăng nhập để tiếp tục.");
            }
            return await ReadOverviewAsync(db, actor, days ?? 14, DateTime.UtcNow, ct);
        });

        app.MapGet("/api/crm/calendar", async (HttpContext c, BusinessOptions options, ProblemDbContext db, DateOnly? from, DateOnly? to, CancellationToken ct) =>
        {
            if (!options.Enabled) throw new BusinessException(503, "Bật tài khoản để sử dụng CRM riêng tư.");
            var actor = c.Items["business-user"] is BusinessUser { Disabled: false } user
                ? user.Id
                : throw new BusinessException(401, "Vui lòng đăng nhập để tiếp tục.");
            return await ReadCalendarAsync(db, actor, from, to, DateTime.UtcNow, ct);
        });
    }

    public static async Task<DashboardOverviewView> ReadOverviewAsync(ProblemDbContext db, Guid? userId, int days, DateTime nowUtc, CancellationToken ct)
    {
        if (days is not (7 or 14 or 30))
            throw new ArgumentException("Chọn khoảng thời gian 7, 14 hoặc 30 ngày.");

        var localNow = nowUtc.AddHours(7);
        var today = DateOnly.FromDateTime(localNow);
        var soonCutoff = today.AddDays(7);
        var firstLocalDate = localNow.Date.AddDays(1 - days);
        var fromUtc = firstLocalDate.AddHours(-7);
        var since30dUtc = nowUtc.AddDays(-30);

        var available = db.Contents.AsNoTracking().Where(c => c.Availability == "Available" && c.ExpiresUtc > nowUtc);
        var sources = (await available
            .GroupBy(c => c.Source)
            .Select(g => new DashboardSourceView(
                g.Key,
                g.Count(c => c.Kind == "Post"),
                g.Count(c => c.Kind == "Comment"),
                g.Max(c => (DateTime?)c.RetrievedUtc)))
            .ToArrayAsync(ct))
            .OrderByDescending(s => s.Comments + s.Posts)
            .ThenBy(s => s.Source)
            .ToArray();

        var contentDaily = await available
            .Where(c => c.RetrievedUtc >= fromUtc && c.RetrievedUtc <= nowUtc)
            .GroupBy(c => c.RetrievedUtc.AddHours(7).Date)
            .Select(g => new { Date = g.Key, Posts = g.Count(c => c.Kind == "Post"), Comments = g.Count(c => c.Kind == "Comment") })
            .ToArrayAsync(ct);

        var recentPosts = await available
            .Where(c => c.Kind == "Post")
            .OrderByDescending(c => c.RetrievedUtc)
            .ThenBy(c => c.Id)
            .Take(6)
            .Select(c => new
            {
                c.Id,
                c.Source,
                Community = c.Community ?? "",
                c.Title,
                c.ReportedComments,
                c.RetrievedUtc
            })
            .ToArrayAsync(ct);

        var postIds = recentPosts.Select(p => p.Id).ToArray();
        var observedByPost = postIds.Length == 0
            ? new Dictionary<string, int>()
            : await available
                .Where(c => c.Kind == "Comment" && c.PostId != null && postIds.Contains(c.PostId))
                .GroupBy(c => c.PostId!)
                .Select(g => new { PostId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.PostId, x => x.Count, ct);

        var recentThreads = recentPosts
            .Select(p =>
            {
                var rawTitle = string.IsNullOrWhiteSpace(p.Title) ? p.Id : p.Title;
                return new DashboardThreadItemView(
                    p.Id,
                    p.Source,
                    p.Community,
                    rawTitle.Length > 140 ? rawTitle[..140] + "…" : rawTitle,
                    observedByPost.GetValueOrDefault(p.Id, p.ReportedComments ?? 0),
                    p.RetrievedUtc);
            })
            .ToArray();

        int brandsCount = 0, openCases = 0, inProgressCases = 0, waitingCases = 0, resolvedCases30d = 0, totalCases = 0;
        int totalActions = 0, doneActions = 0, overdueActions = 0, dueSoonActions = 0, totalEvidence = 0;
        int trackedTopics = 0, savedAnswers = 0;
        DashboardCountView[] stages = [];
        DashboardCountView[] priorities = [];
        DashboardBrandProgressView[] brandRows = [];
        DashboardActionItemView[] upcomingActions = [];
        DashboardActivityItemView[] recentActivities = [];
        var alerts = new List<DashboardAlertView>();

        Dictionary<DateTime, int> createdByDay = [];
        Dictionary<DateTime, int> resolvedByDay = [];
        Dictionary<DateTime, int> answersByDay = [];

        if (userId.HasValue)
        {
            var uid = userId.Value;
            var ownerKey = uid.ToString("N");

            var ownedBrands = db.Set<CrmBrand>().AsNoTracking().Where(x => x.UserId == uid);
            var ownedCases = db.Set<CrmCase>().AsNoTracking().Where(x => x.UserId == uid);
            var ownedActions = db.Set<CrmAction>().AsNoTracking().Where(x => x.UserId == uid);
            var ownedEvidence = db.Set<CrmEvidence>().AsNoTracking().Where(x => x.UserId == uid);
            var ownedActivities = db.Set<CrmActivity>().AsNoTracking().Where(x => x.UserId == uid);

            brandsCount = await ownedBrands.CountAsync(ct);
            totalCases = await ownedCases.CountAsync(ct);
            openCases = await ownedCases.CountAsync(x => x.Stage != "Resolved", ct);
            inProgressCases = await ownedCases.CountAsync(x => x.Stage == "InProgress", ct);
            waitingCases = await ownedCases.CountAsync(x => x.Stage == "Waiting", ct);
            resolvedCases30d = await ownedCases.CountAsync(x => x.Stage == "Resolved" && x.ResolvedUtc >= since30dUtc, ct);

            totalActions = await ownedActions.CountAsync(ct);
            doneActions = await ownedActions.CountAsync(x => x.Status == "Done", ct);
            overdueActions = await ownedActions.CountAsync(x => x.Status != "Done" && x.DueDate != null && x.DueDate < today, ct);
            dueSoonActions = await ownedActions.CountAsync(x => x.Status != "Done" && x.DueDate != null && x.DueDate >= today && x.DueDate <= soonCutoff, ct);
            totalEvidence = await ownedEvidence.CountAsync(ct);

            trackedTopics = await db.Set<ResearchTopic>().AsNoTracking().CountAsync(x => x.UserId == uid, ct);
            var userAnswers = db.ResearchAnswerRuns.AsNoTracking().Where(r => r.OwnerKey == ownerKey && r.State == "Complete");
            savedAnswers = await userAnswers.CountAsync(ct);

            stages = await ownedCases.GroupBy(x => x.Stage).Select(g => new DashboardCountView(g.Key, g.Count())).ToArrayAsync(ct);
            priorities = await ownedCases.Where(x => x.Stage != "Resolved").GroupBy(x => x.Priority).Select(g => new DashboardCountView(g.Key, g.Count())).ToArrayAsync(ct);

            createdByDay = await ownedCases
                .Where(c => c.CreatedUtc >= fromUtc && c.CreatedUtc <= nowUtc)
                .GroupBy(c => c.CreatedUtc.AddHours(7).Date)
                .Select(g => new { Date = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.Date, x => x.Count, ct);

            resolvedByDay = await ownedCases
                .Where(c => c.ResolvedUtc != null && c.ResolvedUtc >= fromUtc && c.ResolvedUtc <= nowUtc)
                .GroupBy(c => c.ResolvedUtc!.Value.AddHours(7).Date)
                .Select(g => new { Date = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.Date, x => x.Count, ct);

            answersByDay = await userAnswers
                .Where(r => r.CreatedUtc >= fromUtc && r.CreatedUtc <= nowUtc)
                .GroupBy(r => r.CreatedUtc.AddHours(7).Date)
                .Select(g => new { Date = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.Date, x => x.Count, ct);

            var rawBrands = await ownedBrands
                .OrderByDescending(b => b.UpdatedUtc)
                .ThenBy(b => b.Name)
                .Take(8)
                .Select(b => new
                {
                    b.Id,
                    b.Name,
                    b.Kind,
                    b.Website,
                    b.UpdatedUtc,
                    OpenCases = ownedCases.Count(c => c.BrandId == b.Id && c.Stage != "Resolved"),
                    ResolvedCases = ownedCases.Count(c => c.BrandId == b.Id && c.Stage == "Resolved"),
                    TotalActions = (from a in ownedActions join c in ownedCases on a.CaseId equals c.Id where c.BrandId == b.Id select a.Id).Count(),
                    DoneActions = (from a in ownedActions join c in ownedCases on a.CaseId equals c.Id where c.BrandId == b.Id && a.Status == "Done" select a.Id).Count()
                })
                .ToArrayAsync(ct);

            brandRows = rawBrands.Select(b =>
            {
                var totalBrandCases = b.OpenCases + b.ResolvedCases;
                var pct = b.TotalActions > 0
                    ? (int)Math.Round(100d * b.DoneActions / b.TotalActions)
                    : totalBrandCases > 0
                        ? (int)Math.Round(100d * b.ResolvedCases / totalBrandCases)
                        : 0;
                return new DashboardBrandProgressView(
                    b.Id, b.Name, b.Kind, b.Website, b.OpenCases, b.ResolvedCases, totalBrandCases,
                    b.TotalActions, b.DoneActions, pct, b.UpdatedUtc);
            }).ToArray();

            upcomingActions = await (
                from a in ownedActions
                where a.Status != "Done"
                join c in ownedCases on a.CaseId equals c.Id
                join b in ownedBrands on c.BrandId equals b.Id
                orderby a.DueDate == null, a.DueDate, a.CreatedUtc
                select new DashboardActionItemView(
                    a.Id, c.Id, c.Title, b.Id, b.Name, c.Priority,
                    a.Title, a.Status, a.DueDate, a.DueDate != null && a.DueDate < today))
                .Take(8)
                .ToArrayAsync(ct);

            recentActivities = await (
                from act in ownedActivities
                join c in ownedCases on act.CaseId equals c.Id
                join b in ownedBrands on c.BrandId equals b.Id
                orderby act.CreatedUtc descending, act.Id descending
                select new DashboardActivityItemView(
                    act.Id, c.Id, c.Title, b.Name, act.Kind, act.Summary, act.CreatedUtc))
                .Take(10)
                .ToArrayAsync(ct);

            var urgentCases = await ownedCases.CountAsync(x => x.Stage != "Resolved" && (x.Priority == "Critical" || x.Priority == "High"), ct);
            if (overdueActions > 0)
                alerts.Add(new("overdue_actions", "danger", $"{overdueActions} hành động đã quá hạn", "Mở danh sách vấn đề để cập nhật tiến độ hoặc điều chỉnh kế hoạch xử lý.", "/crm"));
            if (urgentCases > 0)
                alerts.Add(new("urgent_cases", "warning", $"{urgentCases} hồ sơ mức Cao / Khẩn cấp đang mở", "Ưu tiên đối chiếu bằng chứng và phân công hành động kiểm chứng.", "/crm"));
            if (dueSoonActions > 0)
                alerts.Add(new("due_soon", "primary", $"{dueSoonActions} hành động đến hạn trong 7 ngày tới", "Xem lịch hạn xử lý trên Calendar để chủ động hoàn tất.", "/crm"));
            if (brandsCount == 0)
                alerts.Add(new("onboarding_brand", "info", "Khởi tạo thương hiệu đầu tiên", "Tạo hồ sơ thương hiệu và cấu hình bộ từ khóa nhận diện để bắt đầu theo dõi.", "/brands"));
        }

        if (recentThreads.Length > 0)
            alerts.Add(new("recent_threads", "success", $"{sources.Sum(s => s.Posts)} bài đăng & {sources.Sum(s => s.Comments)} bình luận khả dụng", "Mở thư viện phản hồi để duyệt trích dẫn và đưa vào hồ sơ CRM.", "/conversations"));

        var daily = Enumerable.Range(0, days).Select(i =>
        {
            var d = firstLocalDate.AddDays(i);
            var c = contentDaily.FirstOrDefault(x => x.Date == d);
            return new DashboardDayView(
                d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                c?.Posts ?? 0,
                c?.Comments ?? 0,
                createdByDay.GetValueOrDefault(d, 0),
                resolvedByDay.GetValueOrDefault(d, 0),
                answersByDay.GetValueOrDefault(d, 0));
        }).ToArray();

        var filteredNoise = await available.CountAsync(c => c.Kind == "Comment" && c.FilterDecision == "SkipAnalysis", ct);
        var activeSentiments = from s in db.Set<ContentSentimentAssessment>().AsNoTracking()
                               join c in available on s.ContentId equals c.Id
                               where s.Space == CorpusSentimentIndex.Space && c.Kind == "Comment"
                               select s;
        var sentGroups = await activeSentiments
            .GroupBy(s => s.Sentiment)
            .Select(g => new { Sentiment = g.Key, Count = g.Count(), Review = g.Count(x => x.NeedsReview) })
            .ToArrayAsync(ct);
        var sentimentOverview = new DashboardSentimentOverview(
            ScoredComments: sentGroups.Sum(x => x.Count),
            Negative: sentGroups.Where(x => x.Sentiment == "Negative").Sum(x => x.Count),
            Positive: sentGroups.Where(x => x.Sentiment == "Positive").Sum(x => x.Count),
            Mixed: sentGroups.Where(x => x.Sentiment == "Mixed").Sum(x => x.Count),
            Neutral: sentGroups.Where(x => x.Sentiment == "Neutral").Sum(x => x.Count),
            NeedsReview: sentGroups.Sum(x => x.Review),
            FilteredNoiseComments: filteredNoise);

        return new DashboardOverviewView(
            nowUtc, today, days, BusinessTimeZone,
            brandsCount, openCases, inProgressCases, waitingCases, resolvedCases30d, totalCases,
            totalActions, doneActions, overdueActions, dueSoonActions, totalEvidence,
            sources.Sum(s => s.Posts), sources.Sum(s => s.Comments), trackedTopics, savedAnswers,
            stages, priorities, daily, sources,
            brandRows, upcomingActions, recentActivities, recentThreads, alerts.ToArray(),
            sentimentOverview);
    }

    public static async Task<CrmCalendarView> ReadCalendarAsync(ProblemDbContext db, Guid userId, DateOnly? from, DateOnly? to, DateTime nowUtc, CancellationToken ct)
    {
        if (from.HasValue && to.HasValue && to.Value < from.Value)
            throw new ArgumentException("Ngày kết thúc không được nhỏ hơn ngày bắt đầu.");

        var today = DateOnly.FromDateTime(nowUtc.AddHours(7));
        var start = from ?? today.AddMonths(-2);
        var end = to ?? today.AddMonths(4);

        var ownedBrands = db.Set<CrmBrand>().AsNoTracking().Where(x => x.UserId == userId);
        var ownedCases = db.Set<CrmCase>().AsNoTracking().Where(x => x.UserId == userId);
        var ownedActions = db.Set<CrmAction>().AsNoTracking().Where(x => x.UserId == userId);

        var caseEvents = await (
            from c in ownedCases
            where c.DueDate != null && c.DueDate >= start && c.DueDate <= end
            join b in ownedBrands on c.BrandId equals b.Id
            orderby c.DueDate, c.Id
            select new CrmCalendarEventView(
                "case:" + c.Id, "case", c.Id, null, b.Id, b.Name,
                c.Title, c.Stage, c.Priority, c.DueDate!.Value,
                c.Stage != "Resolved" && c.DueDate < today,
                c.Description))
            .Take(200)
            .ToArrayAsync(ct);

        var actionEvents = await (
            from a in ownedActions
            where a.DueDate != null && a.DueDate >= start && a.DueDate <= end
            join c in ownedCases on a.CaseId equals c.Id
            join b in ownedBrands on c.BrandId equals b.Id
            orderby a.DueDate, a.Id
            select new CrmCalendarEventView(
                "action:" + a.Id, "action", c.Id, a.Id, b.Id, b.Name,
                a.Title, a.Status, c.Priority, a.DueDate!.Value,
                a.Status != "Done" && a.DueDate < today,
                a.Notes))
            .Take(200)
            .ToArrayAsync(ct);

        var combined = caseEvents.Concat(actionEvents)
            .OrderBy(e => e.Date)
            .ThenBy(e => e.Kind)
            .ThenBy(e => e.Id)
            .ToArray();

        return new CrmCalendarView(today, BusinessTimeZone, combined);
    }
}

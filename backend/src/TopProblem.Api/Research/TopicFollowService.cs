using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record TopicFollowInput(bool Enabled, bool EmailEnabled, int TopicRevision, int DraftRevision, int Revision);

public sealed class TopicFollowService(ProblemDbContext db, BusinessService business, LiveResearchOptions live,
    ConversationSourceOptions sources, RedditOptions reddit, EmailOptions email, IConfiguration config,
    TopicFollowScheduler? scheduler = null, TopicWatchService? watch = null)
{
    private Task Lock(Guid user, CancellationToken ct) => db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"research-topics:" + user},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Topic busy',1;", ct);
    private Task UsageLock(Guid user, CancellationToken ct) => db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"business-usage:" + user},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Usage busy',1;", ct);
    private async Task<ResearchTopic> Owned(Guid id, Guid user, CancellationToken ct) =>
        await db.Set<ResearchTopic>().AsNoTracking().SingleOrDefaultAsync(t => t.Id == id && t.UserId == user, ct) ?? throw new BusinessException(404, "Không tìm thấy chủ đề.");
    private async Task<bool> SourcesReady(TopicWatchPlan plan, CancellationToken ct)
    {
        if (watch != null)
            return (await watch.ReadPlatforms(plan.Platforms, ct)).Any(TopicWatchService.SetupAvailable);
        return live.Enabled && plan.Platforms.Any(s => s == "reddit" ? reddit.IsConfigured :
            sources.IsEnabled(s) && File.Exists(live.BrowserScript));
    }
    private TopicFollowSchedulerStatus SchedulerStatus() => scheduler?.Read() ?? TopicFollowScheduler.FromLocalJobs(config);
    private Task<bool> EmailReady(Guid user, CancellationToken ct) => db.Set<NotificationPreference>().AnyAsync(p => p.UserId == user && p.VerifiedUtc != null && p.Research &&
        db.BusinessUsers.Any(u => u.Id == user && !u.Disabled && u.Email == p.Email), ct);

    public async Task<object> Read(Guid id, Guid user, CancellationToken ct, Guid? before = null, string? filter = null)
    {
        await Owned(id, user, ct);
        filter ??= "all";
        if (filter is not ("all" or "changes" or "unread")) throw new ArgumentException("Chọn tất cả lượt, có thay đổi hoặc chưa đọc.");
        var follow = await db.Set<TopicFollow>().AsNoTracking().SingleOrDefaultAsync(f => f.TopicId == id, ct);
        var query = db.Set<TopicFollowCycle>().AsNoTracking().Where(c => c.TopicId == id);
        if (before is {} anchorId)
        {
            // Resolve in the owned topic, independently of read-state filters so reading the anchor does not break pagination.
            var anchor = await query.Where(c => c.RunId == anchorId).Select(c => new { c.CreatedUtc, c.RunId }).SingleOrDefaultAsync(ct)
                ?? throw new BusinessException(404, "Không tìm thấy mốc lịch sử trong chủ đề này.");
            query = query.Where(c => c.CreatedUtc < anchor.CreatedUtc || c.CreatedUtc == anchor.CreatedUtc && c.RunId.CompareTo(anchor.RunId) < 0);
        }
        if (filter is "changes" or "unread") query = query.Where(c => c.NewPosts + c.ChangedPosts > 0);
        if (filter == "unread") query = query.Where(c => c.ReadUtc == null);
        var page = await query.OrderByDescending(c => c.CreatedUtc).ThenByDescending(c => c.RunId).Take(21).ToArrayAsync(ct);
        var rows = page.Take(20).ToArray();
        var runIds = rows.Select(c => c.RunId).ToArray();
        var ownerKey = user.ToString("N");
        var runProgress = await db.LiveResearchRuns.AsNoTracking().Where(r => runIds.Contains(r.Id) && r.OwnerKey == ownerKey)
            .Select(r => new { r.Id, r.ProgressJson }).ToDictionaryAsync(r => r.Id, r => r.ProgressJson, ct);
        var ai = await (from l in db.LiveResearchRuns.AsNoTracking()
            join a in db.ResearchAnswerRuns.AsNoTracking() on l.AnswerRunId equals (Guid?)a.Id
            where runIds.Contains(l.Id) && a.OwnerKey == user.ToString("N") && a.State == "Complete"
            select new { l.Id, Reused = a.CachedFromId != null, a.ProviderCalls, a.EmbeddingRequests, a.InputTokens, a.OutputTokens,
                OriginalRunUtc = db.ResearchAnswerRuns.Where(o => o.Id == (a.CachedFromId ?? a.Id)).Select(o => o.CreatedUtc).FirstOrDefault() }).ToArrayAsync(ct);
        var ids = rows.SelectMany(c => JsonSerializer.Deserialize<string[]>(c.PostIdsJson, Intelligence.Json) ?? []).Distinct().ToArray();
        var now = DateTime.UtcNow;
        var posts = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id) && c.Kind == "Post" && c.Availability == "Available" && c.ExpiresUtc > now)
            .Select(c => new { c.Id, c.Title, c.Source }).ToArrayAsync(ct);
        var used = await db.Set<TopicFollowCycle>().Where(c => c.TopicId == id && c.CreatedUtc > now.AddDays(-30)).SumAsync(c => (int?)c.PlannedCredits, ct) ?? 0;
        var schedulerStatus = SchedulerStatus();
        return new { Follow = follow, RollingCredits = used, JobsEnabled = schedulerStatus.Ready, Scheduler = schedulerStatus, EmailAvailable = email.Ready,
            NextBefore = page.Length > 20 ? (Guid?)rows[^1].RunId : null, Filter = filter,
            EmailReady = email.Ready && await EmailReady(user, ct), Unread = await db.Set<TopicFollowCycle>().CountAsync(c => c.TopicId == id && c.ReadUtc == null && c.NewPosts + c.ChangedPosts > 0, ct),
            Cycles = rows.Select(c => new { c.RunId, c.State, c.CreatedUtc, c.CompletedUtc, c.ReadUtc, c.NewPosts, c.ChangedPosts,
                Sources = runProgress.TryGetValue(c.RunId, out var json)
                    ? JsonSerializer.Deserialize<LivePlatformProgress[]>(json, Intelligence.Json)?.Select(p => new { p.Source, p.Found, p.Collected, p.Detail }) : null,
                Ai = ai.Where(a => a.Id == c.RunId).Select(a => new { a.Reused, a.ProviderCalls, a.EmbeddingRequests, a.InputTokens, a.OutputTokens, a.OriginalRunUtc }).SingleOrDefault(),
                Posts = posts.Where(p => (JsonSerializer.Deserialize<string[]>(c.PostIdsJson, Intelligence.Json) ?? []).Contains(p.Id)) }) };
    }

    public async Task Set(Guid id, Guid user, TopicFollowInput input, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct); await Lock(user, ct);
        var topic = await Owned(id, user, ct); var row = await db.Set<TopicFollow>().SingleOrDefaultAsync(f => f.TopicId == id, ct);
        if (input.Revision < 0 || input.Revision != (row?.Revision ?? 0)) throw new BusinessException(409, "Trạng thái theo dõi đã đổi. Tải lại trước khi cập nhật.");
        if (!input.Enabled)
        {
            if (row != null)
            {
                row.Enabled = false; row.EmailEnabled = false; row.Status = "Paused"; row.Revision++;
                await UsageLock(user, ct);
                var pending = await (from c in db.Set<TopicFollowCycle>() join r in db.LiveResearchRuns on c.RunId equals r.Id
                    where c.TopicId == id && c.CompletedUtc == null && (r.State == "Queued" || r.State == "Running") select r).ToArrayAsync(ct);
                foreach (var run in pending)
                {
                    run.CancelRequested = true;
                    if (run.State == "Queued")
                    {
                        // Conditional claim prevents racing the live worker's Queued -> Running transition.
                        var changed = await db.LiveResearchRuns.Where(r => r.Id == run.Id && r.State == "Queued").ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Cancelled").SetProperty(r => r.CancelRequested, true), ct);
                        if (changed > 0 && run.UsageId is {} usage) await db.BusinessUsage.Where(u => u.Id == usage).ExecuteUpdateAsync(p => p.SetProperty(u => u.Refunded, true), ct);
                    }
                }
            }
        }
        else
        {
            if (!ResearchPlanning.IsBrandScope(topic.Mode, topic.Focus)) throw new BusinessException(409, "Chỉnh chủ đề cũ thành tracker của một thương hiệu trước khi bật theo dõi.");
            var schedulerStatus = SchedulerStatus();
            if (!schedulerStatus.Ready) throw new BusinessException(503, schedulerStatus.Message!);
            if (!await db.BusinessUsers.AnyAsync(u => u.Id == user && !u.Disabled, ct)) throw new BusinessException(403, "Tài khoản không khả dụng.");
            var draft = await db.Set<TopicWatchDraft>().SingleOrDefaultAsync(d => d.TopicId == id, ct) ?? throw new BusinessException(409, "Lưu bản nháp từ khóa trước khi theo dõi.");
            if (topic.Revision != input.TopicRevision || draft.TopicRevision != topic.Revision || draft.Revision != input.DraftRevision)
                throw new BusinessException(409, "Phạm vi hoặc bản nháp đã thay đổi. Tải lại và kiểm tra trước khi theo dõi.");
            var plan = TopicWatchService.Validate(new(JsonSerializer.Deserialize<TopicWatchPlan>(draft.PlanJson, Intelligence.Json)!, topic.Revision));
            if (!await SourcesReady(plan, ct))
                throw new BusinessException(409, "Chưa có nguồn khả dụng. Chọn ít nhất một kênh đã bật hoặc kiểm tra cấu hình trong Quản trị.");
            var enableDigest = input.EmailEnabled && email.Ready && await EmailReady(user, ct);
            if (row != null && await db.Set<TopicFollowCycle>().AnyAsync(c => c.TopicId == id && c.CompletedUtc == null, ct)) throw new BusinessException(409, "Chờ lượt đang chạy kết thúc trước khi áp dụng cấu hình.");
            if (row == null) { row = new() { TopicId = id }; db.Add(row); }
            else row.Revision++;
            if (enableDigest && !row.EmailEnabled) row.EmailEnabledUtc = DateTime.UtcNow;
            row.EmailEnabled = enableDigest; row.Enabled = true; row.Status = "Active";
            row.PlanJson = draft.PlanJson; row.TopicRevision = topic.Revision; row.DraftRevision = draft.Revision;
            // Resuming does not reset the rolling budget or accelerate an existing cadence.
            row.NextRunUtc = row.NextRunUtc > DateTime.UtcNow ? row.NextRunUtc : DateTime.UtcNow;
        }
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
    }

    public async Task MarkRead(Guid id, Guid run, Guid user, CancellationToken ct)
    {
        await Owned(id, user, ct);
        if (await db.Set<TopicFollowCycle>().Where(c => c.TopicId == id && c.RunId == run).ExecuteUpdateAsync(p => p.SetProperty(c => c.ReadUtc, DateTime.UtcNow), ct) == 0)
            throw new BusinessException(404, "Không tìm thấy thông báo.");
    }

    // One transaction commits the cycle, live request and account usage together. Enqueue happens later and is recoverable.
    public async Task<Guid?> Tick(Guid id, CancellationToken ct)
    {
        var owner = await db.Set<ResearchTopic>().Where(t => t.Id == id).Select(t => (Guid?)t.UserId).SingleOrDefaultAsync(ct);
        if (owner == null || !config.GetValue("Jobs:Enabled", true)) return null;
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct); await Lock(owner.Value, ct); await UsageLock(owner.Value, ct);
        var topic = await Owned(id, owner.Value, ct); var row = await db.Set<TopicFollow>().SingleAsync(f => f.TopicId == id, ct); var now = DateTime.UtcNow;
        if (!row.Enabled || row.NextRunUtc > now || await db.Set<TopicFollowCycle>().AnyAsync(c => c.TopicId == id && c.CompletedUtc == null, ct)) return null;
        async Task<Guid?> Block(string status, DateTime next, bool disable = false)
        { row.Status = status; row.NextRunUtc = next; if (disable) { row.Enabled = false; row.EmailEnabled = false; row.Revision++; } await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); return null; }
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == owner && !u.Disabled, ct)) return await Block("AccountDisabled", now, true);
        if (await WorkspaceContentAccess.DefaultAsync(db, owner.Value, ct) == null) return await Block("WorkspaceUnavailable", now, true);
        if (!ResearchPlanning.IsBrandScope(topic.Mode, topic.Focus)) return await Block("ScopeChanged", now, true);
        if (row.TopicRevision != topic.Revision) return await Block("ScopeChanged", now, true);
        var plan = JsonSerializer.Deserialize<TopicWatchPlan>(row.PlanJson, Intelligence.Json)!;
        if (!await SourcesReady(plan, ct)) return await Block("SourceUnavailable", now.AddHours(plan.IntervalHours));
        var credits = plan.IncludeAi ? 2 : 1;
        var used = await db.Set<TopicFollowCycle>().Where(c => c.TopicId == id && c.CreatedUtc > now.AddDays(-30)).SumAsync(c => (int?)c.PlannedCredits, ct) ?? 0;
        if (used + credits > plan.CreditsPer30Days) return await Block("BudgetWaiting", now.AddHours(plan.IntervalHours));
        var e = await business.Entitlements(owner.Value, ct);
        if (e.Limit - e.Used < credits) return await Block("QuotaWaiting", now.AddHours(plan.IntervalHours));
        var key = owner.Value.ToString("N");
        if (await db.LiveResearchRuns.AnyAsync(r => r.OwnerKey == key && (r.State == "Queued" || r.State == "Running"), ct) ||
            await db.LiveResearchRuns.CountAsync(r => r.OwnerKey == key && r.CreatedUtc > now.AddMinutes(-10), ct) >= 3)
            return await Block("AccountBusy", now.AddMinutes(10));
        var runId = Guid.NewGuid();
        var request = LiveResearchService.Validate(new(topic.Question, plan.Platforms, "follow:" + runId.ToString("N"),
            plan.IncludeAi, plan.PostsPerPlatform, Focus: topic.Focus, SearchQuery: plan.Query, SearchLimit: 20,
            PublishedWindow: plan.PublishedWindow, NewestFirst: plan.NewestFirst, EngagementPriority: plan.EngagementPriority));
        var json = JsonSerializer.Serialize(request, Intelligence.Json);
        var usage = new BusinessUsage { UserId = owner.Value, OrderId = e.OrderId, PeriodStartUtc = e.Start };
        db.Add(usage); db.Add(new LiveResearchRun { Id = runId, UserId = owner.Value, OwnerKey = key, Admin = false, RequestKey = request.RequestKey,
            RequestHash = Intelligence.Hash(json), RequestJson = json, UsageId = usage.Id });
        db.Add(new TopicFollowCycle { RunId = runId, TopicId = id, CreatedUtc = now, PlannedCredits = credits });
        row.NextRunUtc = now.AddHours(plan.IntervalHours); row.Status = "Active";
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); return runId;
    }

    public async Task Settle(Guid runId, CancellationToken ct)
    {
        var cycle = await db.Set<TopicFollowCycle>().AsNoTracking().SingleOrDefaultAsync(c => c.RunId == runId, ct);
        if (cycle == null || cycle.CompletedUtc != null) return;
        var user = await db.Set<ResearchTopic>().Where(t => t.Id == cycle.TopicId).Select(t => t.UserId).SingleAsync(ct);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct); await Lock(user, ct);
        cycle = await db.Set<TopicFollowCycle>().SingleAsync(c => c.RunId == runId, ct);
        if (cycle.CompletedUtc != null) return;
        var run = await db.LiveResearchRuns.AsNoTracking().SingleAsync(r => r.Id == runId, ct);
        if (run.State is "Queued" or "Running") return;
        var now = DateTime.UtcNow; var ids = JsonSerializer.Deserialize<string[]>(run.PostIdsJson, Intelligence.Json) ?? [];
        var changed = new List<string>();
        foreach (var id in ids.Distinct().Take(10))
        {
            var post = await db.Contents.AsNoTracking().SingleOrDefaultAsync(c => c.Id == id && c.Kind == "Post" && c.Availability == "Available" && c.ExpiresUtc > now, ct);
            if (post == null) continue;
            var comments = db.Contents.AsNoTracking().Where(c => c.PostId == id && c.Source == post.Source && c.Kind == "Comment" && c.Availability == "Available" && c.ExpiresUtc > now);
            var total = await comments.CountAsync(ct);
            var sample = await comments.OrderBy(c => c.Id).Take(500).ToArrayAsync(ct);
            var hash = Intelligence.Hash(total + ":" + string.Join("|", sample.Prepend(post).Select(Fingerprint)));
            var observation = await db.Set<TopicFollowObservation>().SingleOrDefaultAsync(o => o.TopicId == cycle.TopicId && o.PostId == id, ct);
            if (observation == null) { db.Add(new TopicFollowObservation { TopicId = cycle.TopicId, PostId = id, Fingerprint = hash }); cycle.NewPosts++; changed.Add(id); }
            else if (observation.Fingerprint != hash) { observation.Fingerprint = hash; cycle.ChangedPosts++; changed.Add(id); }
        }
        cycle.State = run.State; cycle.CompletedUtc = now; cycle.PostIdsJson = JsonSerializer.Serialize(changed, Intelligence.Json);
        var original = run.AnswerRunId is {} answerId ? await db.ResearchAnswerRuns.Where(r => r.Id == answerId && r.OwnerKey == user.ToString("N") && r.State == "Complete")
            .Select(r => (Guid?)(r.CachedFromId ?? r.Id)).SingleOrDefaultAsync(ct) : null;
        if (original is {} answer &&
            !await db.Set<ResearchTopicAnswer>().AnyAsync(a => a.TopicId == cycle.TopicId && a.RunId == answer, ct) && await db.Set<ResearchTopicAnswer>().CountAsync(a => a.TopicId == cycle.TopicId, ct) < 50)
            db.Add(new ResearchTopicAnswer { TopicId = cycle.TopicId, RunId = answer });
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
    }

    public static string Fingerprint(Content c)
    {
        var engagement = Engagement.From(c);
        return Intelligence.Hash(JsonSerializer.Serialize(new { c.Id, c.Version, c.Score, c.ReportedComments,
            Metrics = engagement?.Metrics.OrderBy(p => p.Key), Reactions = engagement?.Reactions.OrderBy(r => r.Type) }, Intelligence.Json));
    }
}

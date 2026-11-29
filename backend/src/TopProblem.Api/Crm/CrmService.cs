using System.Data;
using System.Globalization;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class CrmService(ProblemDbContext db, AppEventBus? events = null)
{
    private const string BusinessTimeZone = "Asia/Ho_Chi_Minh";
    private static readonly string[] Kinds = ["Business", "Product", "PublicPerson"];
    private static readonly string[] Stages = ["New", "InProgress", "Waiting", "Resolved"];
    private static readonly string[] Priorities = ["Low", "Normal", "High", "Critical"];
    private static readonly string[] Statuses = ["Todo", "InProgress", "InReview", "Done"];

    internal sealed record ActorScope(
        Guid ActorId,
        Guid DataOwnerId,
        Guid? WorkspaceId,
        string WorkspaceName,
        string Role,
        HashSet<string> Permissions,
        HashSet<Guid>? AllowedBrandIds)
    {
        public bool IsOwner => Role == "Owner" || ActorId == DataOwnerId;
        public bool Has(string permission) => IsOwner || Permissions.Contains(permission);
        public bool AllowsBrand(Guid brandId) => AllowedBrandIds == null || AllowedBrandIds.Contains(brandId);
    }

    internal async Task<ActorScope> ResolveScope(Guid actor, CancellationToken ct)
    {
        try
        {
            var user = await db.BusinessUsers.AsNoTracking()
                .Where(x => x.Id == actor && !x.Disabled)
                .Select(x => new { x.Id, x.Name, x.ActiveWorkspaceId })
                .SingleOrDefaultAsync(ct);

            if (user == null)
                return new(actor, actor, null, "BrandTracker", "Owner", new(WorkspacePermissions.AllKeys, StringComparer.Ordinal), null);

            if (user.ActiveWorkspaceId is { } selectedWsId)
            {
                var mem = await db.WorkspaceMemberships.AsNoTracking()
                    .SingleOrDefaultAsync(x => x.WorkspaceId == selectedWsId && x.UserId == actor && x.Status == "Active", ct)
                    ?? throw new BusinessException(403, "Quyền truy cập không gian làm việc này đã bị thu hồi hoặc tạm dừng.");
                var ws = await db.Workspaces.AsNoTracking().SingleAsync(x => x.Id == selectedWsId, ct);
                var perms = WorkspacePermissions.Resolve(mem.Role, mem.PermissionsJson);
                HashSet<Guid>? allowed = null;
                if (mem.Role != "Owner" && ws.OwnerUserId != actor && mem.BrandScopeMode == "Selected")
                {
                    var ids = await db.WorkspaceMemberBrands.AsNoTracking()
                        .Where(x => x.WorkspaceId == ws.Id && x.UserId == actor)
                        .Select(x => x.BrandId)
                        .ToArrayAsync(ct);
                    allowed = ids.ToHashSet();
                }
                return new(actor, ws.OwnerUserId, ws.Id, ws.Name, mem.Role, perms, allowed);
            }

            var ownWs = await db.Workspaces.AsNoTracking().SingleOrDefaultAsync(x => x.OwnerUserId == actor, ct);
            return new(actor, actor, ownWs?.Id, ownWs?.Name ?? user.Name, "Owner", new(WorkspacePermissions.AllKeys, StringComparer.Ordinal), null);
        }
        catch (Microsoft.Data.SqlClient.SqlException ex) when (ex.Number is 207 or 208)
        {
            // Legacy schema compatibility when database is rolled back prior to Workspace/ActiveWorkspaceId migrations.
            return new(actor, actor, null, "BrandTracker", "Owner", new(WorkspacePermissions.AllKeys, StringComparer.Ordinal), null);
        }
    }

    private IQueryable<T> Owned<T>(Guid dataOwner) where T : class, ICrmOwned => db.Set<T>().Where(x => x.UserId == dataOwner);

    private IQueryable<CrmBrand> ScopedBrands(ActorScope s)
    {
        var q = Owned<CrmBrand>(s.DataOwnerId);
        if (s.AllowedBrandIds != null)
        {
            var ids = s.AllowedBrandIds.ToArray();
            q = q.Where(b => ids.Contains(b.Id));
        }
        return q;
    }

    public async Task<CrmBrandView[]> Brands(Guid user, CancellationToken ct)
    {
        var s = await ResolveScope(user, ct);
        return await BrandViews(s).OrderBy(x => x.Name).ThenBy(x => x.Id).ToArrayAsync(ct);
    }

    private IQueryable<CrmBrandView> BrandViews(ActorScope s) => ScopedBrands(s).AsNoTracking().Select(x =>
        new CrmBrandView
        {
            Id = x.Id,
            Name = x.Name,
            Kind = x.Kind,
            Website = x.Website,
            Description = x.Description,
            Revision = x.Revision,
            CreatedUtc = x.CreatedUtc,
            UpdatedUtc = x.UpdatedUtc,
            OpenCases = db.Set<CrmCase>().Count(c => c.UserId == s.DataOwnerId && c.BrandId == x.Id && c.Stage != "Resolved")
        });

    private IQueryable<CrmCaseView> CaseViews(ActorScope s) =>
        from c in Owned<CrmCase>(s.DataOwnerId).AsNoTracking()
        join b in ScopedBrands(s).AsNoTracking() on c.BrandId equals b.Id
        join assignee in db.BusinessUsers.AsNoTracking() on c.AssigneeUserId equals assignee.Id into assignees
        from assignee in assignees.DefaultIfEmpty()
        join reporter in db.BusinessUsers.AsNoTracking() on c.ReporterUserId equals reporter.Id into reporters
        from reporter in reporters.DefaultIfEmpty()
        select new CrmCaseView
        {
            Id = c.Id,
            IssueKey = c.IssueKey,
            BrandId = c.BrandId,
            BrandName = b.Name,
            BrandKind = b.Kind,
            AssigneeUserId = c.AssigneeUserId,
            AssigneeName = assignee == null ? "" : assignee.Name,
            ReporterUserId = c.ReporterUserId,
            ReporterName = reporter == null ? "" : reporter.Name,
            Title = c.Title,
            Description = c.Description,
            Stage = c.Stage,
            Priority = c.Priority,
            DueDate = c.DueDate,
            Resolution = c.Resolution,
            Revision = c.Revision,
            CreatedUtc = c.CreatedUtc,
            UpdatedUtc = c.UpdatedUtc,
            ResolvedUtc = c.ResolvedUtc,
            ActionCount = db.Set<CrmAction>().Count(a => a.UserId == s.DataOwnerId && a.CaseId == c.Id),
            DoneActions = db.Set<CrmAction>().Count(a => a.UserId == s.DataOwnerId && a.CaseId == c.Id && a.Status == "Done"),
            EvidenceCount = db.Set<CrmEvidence>().Count(e => e.UserId == s.DataOwnerId && e.CaseId == c.Id),
            CommentCount = db.Set<CrmActivity>().Count(n => n.UserId == s.DataOwnerId && n.CaseId == c.Id && (n.Kind == "Note" || n.Kind == "Comment"))
        };

    public async Task<CrmCasePage> Cases(Guid user, string? q, Guid? brandId, string? stage, string? priority, string? sort, int offset, int limit, CancellationToken ct, string? assignee = null)
    {
        var s = await ResolveScope(user, ct);
        q = Text(q, 200, "Từ khóa");
        if (offset < 0 || offset > 2000 || limit is < 1 or > 100) throw new ArgumentException("Khoảng trang không hợp lệ; mỗi trang từ 1 đến 100 hồ sơ.");
        if (!string.IsNullOrEmpty(stage)) Choice(stage, Stages, "Trạng thái");
        if (!string.IsNullOrEmpty(priority)) Choice(priority, Priorities, "Ưu tiên");
        if (brandId.HasValue) await FindScopedBrand(brandId.Value, s, ct);
        sort = string.IsNullOrEmpty(sort) ? "updated_desc" : Choice(sort, ["updated_desc", "created_desc", "due_asc"], "Thứ tự");

        var rows = CaseViews(s);
        if (q.Length > 0) rows = rows.Where(x => x.Title.Contains(q) || x.Description.Contains(q) || x.BrandName.Contains(q) || x.IssueKey.Contains(q));
        if (brandId.HasValue) rows = rows.Where(x => x.BrandId == brandId);
        if (!string.IsNullOrEmpty(stage)) rows = rows.Where(x => x.Stage == stage);
        if (!string.IsNullOrEmpty(priority)) rows = rows.Where(x => x.Priority == priority);
        if (!string.IsNullOrWhiteSpace(assignee))
        {
            var af = assignee.Trim();
            if (string.Equals(af, "me", StringComparison.OrdinalIgnoreCase))
                rows = rows.Where(x => x.AssigneeUserId == user);
            else if (string.Equals(af, "unassigned", StringComparison.OrdinalIgnoreCase))
                rows = rows.Where(x => x.AssigneeUserId == null);
            else if (Guid.TryParse(af, out var aid))
                rows = rows.Where(x => x.AssigneeUserId == aid);
            else throw new ArgumentException("Bộ lọc người phụ trách không hợp lệ.");
        }

        var total = await rows.CountAsync(ct);
        rows = sort switch
        {
            "created_desc" => rows.OrderByDescending(x => x.CreatedUtc).ThenBy(x => x.Id),
            "due_asc" => rows.OrderBy(x => x.DueDate == null).ThenBy(x => x.DueDate).ThenBy(x => x.Id),
            _ => rows.OrderByDescending(x => x.UpdatedUtc).ThenBy(x => x.Id)
        };
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTime.UtcNow, BusinessTimeZone));
        var since = DateTime.UtcNow.AddDays(-30);

        var scopedBrandIds = s.AllowedBrandIds?.ToArray();
        var openCasesCount = scopedBrandIds == null
            ? await Owned<CrmCase>(s.DataOwnerId).CountAsync(x => x.Stage != "Resolved", ct)
            : await Owned<CrmCase>(s.DataOwnerId).CountAsync(x => scopedBrandIds.Contains(x.BrandId) && x.Stage != "Resolved", ct);
        var overdueActionsCount = scopedBrandIds == null
            ? await Owned<CrmAction>(s.DataOwnerId).CountAsync(x => x.Status != "Done" && x.DueDate < today, ct)
            : await (from a in Owned<CrmAction>(s.DataOwnerId)
                     join c in Owned<CrmCase>(s.DataOwnerId) on a.CaseId equals c.Id
                     where scopedBrandIds.Contains(c.BrandId) && a.Status != "Done" && a.DueDate < today
                     select a.Id).CountAsync(ct);
        var resolvedCount = scopedBrandIds == null
            ? await Owned<CrmCase>(s.DataOwnerId).CountAsync(x => x.Stage == "Resolved" && x.ResolvedUtc >= since, ct)
            : await Owned<CrmCase>(s.DataOwnerId).CountAsync(x => scopedBrandIds.Contains(x.BrandId) && x.Stage == "Resolved" && x.ResolvedUtc >= since, ct);
        var totalBrandsCount = await ScopedBrands(s).CountAsync(ct);

        var summary = new CrmSummary(openCasesCount, overdueActionsCount, resolvedCount, totalBrandsCount, today, BusinessTimeZone);
        return new(await rows.Skip(offset).Take(limit).ToArrayAsync(ct), total, offset, limit, summary);
    }

    public async Task<CrmTaskBoardView> Tasks(Guid user, string? q, Guid? brandId, string? assignee, string? status, string? priority, CancellationToken ct)
    {
        var s = await ResolveScope(user, ct);
        q = Text(q, 200, "Từ khóa");
        if (!string.IsNullOrEmpty(status)) Choice(status, Statuses, "Trạng thái hành động");
        if (!string.IsNullOrEmpty(priority)) Choice(priority, Priorities, "Ưu tiên");
        if (brandId.HasValue) await FindScopedBrand(brandId.Value, s, ct);

        var baseQuery =
            from a in Owned<CrmAction>(s.DataOwnerId).AsNoTracking()
            join c in Owned<CrmCase>(s.DataOwnerId).AsNoTracking() on a.CaseId equals c.Id
            join b in ScopedBrands(s).AsNoTracking() on c.BrandId equals b.Id
            join u in db.BusinessUsers.AsNoTracking() on a.AssigneeUserId equals u.Id into users
            from u in users.DefaultIfEmpty()
            select new
            {
                a.Id,
                CaseId = c.Id,
                CaseTitle = c.Title,
                CaseStage = c.Stage,
                c.IssueKey,
                BrandId = b.Id,
                BrandName = b.Name,
                a.Title,
                a.Notes,
                a.Status,
                a.Priority,
                a.SortOrder,
                a.DueDate,
                a.AssigneeUserId,
                AssigneeName = u == null ? "" : u.Name,
                a.Revision,
                a.CreatedUtc,
                a.UpdatedUtc,
                a.CompletedUtc,
                CommentCount = db.Set<CrmActivity>().Count(act => act.UserId == s.DataOwnerId && act.CaseId == c.Id && act.ActionId == a.Id && (act.Kind == "Comment" || act.Kind == "Note"))
            };

        if (q.Length > 0)
            baseQuery = baseQuery.Where(x => x.Title.Contains(q) || x.Notes.Contains(q) || x.CaseTitle.Contains(q) || x.IssueKey.Contains(q) || x.BrandName.Contains(q));
        if (brandId.HasValue) baseQuery = baseQuery.Where(x => x.BrandId == brandId.Value);
        if (!string.IsNullOrEmpty(status)) baseQuery = baseQuery.Where(x => x.Status == status);
        if (!string.IsNullOrEmpty(priority)) baseQuery = baseQuery.Where(x => x.Priority == priority);
        if (!string.IsNullOrWhiteSpace(assignee))
        {
            var af = assignee.Trim();
            if (string.Equals(af, "me", StringComparison.OrdinalIgnoreCase))
                baseQuery = baseQuery.Where(x => x.AssigneeUserId == user);
            else if (string.Equals(af, "unassigned", StringComparison.OrdinalIgnoreCase))
                baseQuery = baseQuery.Where(x => x.AssigneeUserId == null);
            else if (Guid.TryParse(af, out var aid))
                baseQuery = baseQuery.Where(x => x.AssigneeUserId == aid);
            else throw new ArgumentException("Bộ lọc người phụ trách không hợp lệ.");
        }

        var total = await baseQuery.CountAsync(ct);
        var rawItems = await baseQuery
            .OrderBy(x => x.SortOrder)
            .ThenByDescending(x => x.UpdatedUtc)
            .ThenBy(x => x.Id)
            .Take(250)
            .ToArrayAsync(ct);

        var items = rawItems.Select(x => new CrmTaskCardView(
            x.Id, x.CaseId, x.CaseTitle, x.CaseStage, x.IssueKey, x.BrandId, x.BrandName,
            x.Title, x.Notes, x.Status, x.Priority, x.SortOrder, x.DueDate,
            x.AssigneeUserId, x.AssigneeName, x.Revision, x.CreatedUtc, x.UpdatedUtc, x.CompletedUtc, x.CommentCount)).ToArray();

        var members = await LoadWorkspaceRoster(s, ct);
        return new(items, total, members, s.Permissions.OrderBy(x => x, StringComparer.Ordinal).ToArray(), user, s.WorkspaceName);
    }

    public async Task<CrmCaseDetail> Read(Guid id, Guid user, CancellationToken ct)
    {
        var s = await ResolveScope(user, ct);
        var record = await CaseViews(s).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw Missing();
        var brand = await BrandViews(s).SingleAsync(x => x.Id == record.BrandId, ct);
        var actions = await (from a in Owned<CrmAction>(s.DataOwnerId).AsNoTracking()
                             where a.CaseId == id
                             join u in db.BusinessUsers.AsNoTracking() on a.AssigneeUserId equals u.Id into users
                             from u in users.DefaultIfEmpty()
                             orderby a.SortOrder, a.CreatedUtc, a.Id
                             select new CrmActionView(
                                 a.Id, a.CaseId, a.Title, a.Notes, a.Status, a.DueDate,
                                 a.Revision, a.CreatedUtc, a.UpdatedUtc, a.CompletedUtc,
                                 a.AssigneeUserId, u == null ? "" : u.Name, a.Priority, a.SortOrder)).ToArrayAsync(ct);

        var evidence = await Owned<CrmEvidence>(s.DataOwnerId).AsNoTracking()
            .Where(x => x.CaseId == id)
            .OrderByDescending(x => x.CreatedUtc).ThenBy(x => x.Id)
            .ToArrayAsync(ct);

        var defaultOwnerName = await db.BusinessUsers.Where(x => x.Id == s.DataOwnerId).Select(x => x.Name).SingleAsync(ct);
        var activity = await (from act in Owned<CrmActivity>(s.DataOwnerId).AsNoTracking()
                              where act.CaseId == id
                              join u in db.BusinessUsers.AsNoTracking() on act.ActorUserId equals u.Id into actors
                              from u in actors.DefaultIfEmpty()
                              orderby act.CreatedUtc descending, act.Id descending
                              select new CrmActivityView(
                                  act.Id, act.CaseId, act.Kind, act.Summary, act.CreatedUtc,
                                  u == null ? defaultOwnerName : u.Name,
                                  act.ActorUserId, act.ActionId, act.MentionsJson)).Take(200).ToArrayAsync(ct);

        var sources = await new CrmSourceReader(db).Read(s.DataOwnerId, id, ct);
        return new(record, brand, actions, evidence.Select(x => EvidenceView(x) with { Source = sources.GetValueOrDefault(x.Id) }).ToArray(), activity);
    }

    public async Task<CrmBrandView> SaveBrand(Guid id, Guid user, CrmBrandInput input, CancellationToken ct)
    {
        Identity(id, input.Revision);
        var name = Text(input.Name, 120, "Tên thương hiệu", 1); var kind = Choice(input.Kind, Kinds, "Loại thương hiệu");
        var website = Url(input.Website); var description = Text(input.Description, 2000, "Mô tả", multiline: true);
        var s = await ResolveScope(user, ct);
        if (!s.Has(WorkspacePermissions.BrandsIdentity))
            throw new BusinessException(403, "Tài khoản thành viên của bạn chưa được cấp quyền thêm hoặc sửa thương hiệu.");
        if (!s.AllowsBrand(id) && await Owned<CrmBrand>(s.DataOwnerId).AnyAsync(x => x.Id == id, ct))
            throw Missing();

        await Write(user, s.DataOwnerId, async () =>
        {
            var row = await Owned<CrmBrand>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id, ct);
            if (row == null)
            {
                if (s.AllowedBrandIds != null)
                    throw new BusinessException(403, "Tài khoản giới hạn theo thương hiệu không được tạo thương hiệu mới.");
                await CanCreate<CrmBrand>(id, s.DataOwnerId, input.Revision, 200, ct);
                var workspace = await WorkspaceProvisioning.DefaultForCrm(db, s.DataOwnerId, ct);
                db.Add(new CrmBrand { Id = id, UserId = s.DataOwnerId, WorkspaceId = workspace, Name = name, Kind = kind, Website = website, Description = description });
                return;
            }
            if (row.Name == name && row.Kind == kind && row.Website == website && row.Description == description) return;
            Revision(row.Revision, input.Revision);
            row.Name = name; row.Kind = kind; row.Website = website; row.Description = description; row.Revision++; row.UpdatedUtc = DateTime.UtcNow;
        }, ct);
        var freshScope = await ResolveScope(user, ct);
        return await BrandViews(freshScope).SingleAsync(x => x.Id == id, ct);
    }

    public async Task DeleteBrand(Guid id, Guid user, CancellationToken ct)
    {
        if (id == Guid.Empty) throw new ArgumentException("Mã thương hiệu không hợp lệ.");
        var s = await ResolveScope(user, ct);
        if (!s.Has(WorkspacePermissions.BrandsIdentity))
            throw new BusinessException(403, "Tài khoản thành viên của bạn chưa được cấp quyền xóa thương hiệu.");
        if (!s.AllowsBrand(id)) throw Missing();

        await Write(user, s.DataOwnerId, async () =>
        {
            var brand = await Owned<CrmBrand>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw Missing();
            if (await db.Set<BrandCollectionSnapshot>().AnyAsync(x => x.BrandId == id && x.UserId == s.DataOwnerId, ct))
                throw new BusinessException(409, "Thương hiệu này đã có dữ liệu thu thập lưu trữ lịch sử nên không thể xóa trực tiếp.");

            var caseIds = await Owned<CrmCase>(s.DataOwnerId).Where(x => x.BrandId == id).Select(x => x.Id).ToArrayAsync(ct);
            await db.Set<CrmEvidenceSource>().Where(x => x.UserId == s.DataOwnerId && x.BrandId == id).ExecuteDeleteAsync(ct);
            await db.Set<CrmIntake>().Where(x => x.UserId == s.DataOwnerId && x.BrandId == id).ExecuteDeleteAsync(ct);
            if (caseIds.Length > 0)
            {
                await Owned<CrmAction>(s.DataOwnerId).Where(x => caseIds.Contains(x.CaseId)).ExecuteDeleteAsync(ct);
                await Owned<CrmEvidence>(s.DataOwnerId).Where(x => caseIds.Contains(x.CaseId)).ExecuteDeleteAsync(ct);
                await Owned<CrmActivity>(s.DataOwnerId).Where(x => caseIds.Contains(x.CaseId)).ExecuteDeleteAsync(ct);
                await Owned<CrmCase>(s.DataOwnerId).Where(x => caseIds.Contains(x.Id)).ExecuteDeleteAsync(ct);
            }
            await db.Set<FeedbackAnnotation>().Where(x => x.UserId == s.DataOwnerId && x.BrandId == id).ExecuteDeleteAsync(ct);
            await db.Set<FeedbackReviewSnapshot>().Where(x => x.UserId == s.DataOwnerId && x.BrandId == id).ExecuteDeleteAsync(ct);
            await db.WorkspaceMemberBrands.Where(x => x.BrandId == id).ExecuteDeleteAsync(ct);
            await db.Set<BrandIdentityVersion>().Where(x => x.UserId == s.DataOwnerId && x.BrandId == id).ExecuteDeleteAsync(ct);
            await db.Set<BrandIdentityProfile>().Where(x => x.UserId == s.DataOwnerId && x.Id == id).ExecuteDeleteAsync(ct);
            db.Remove(brand);
        }, ct);
    }

    public async Task DeleteCase(Guid id, Guid user, CancellationToken ct)
    {
        if (id == Guid.Empty) throw new ArgumentException("Mã vấn đề không hợp lệ.");
        var s = await ResolveScope(user, ct);
        if (!s.Has(WorkspacePermissions.KanbanCasesManage))
            throw new BusinessException(403, "Tài khoản của bạn chưa được cấp quyền xóa hồ sơ vấn đề.");

        await Write(user, s.DataOwnerId, async () =>
        {
            var issue = await Owned<CrmCase>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw Missing();
            if (!s.AllowsBrand(issue.BrandId)) throw Missing();

            await db.Set<CrmEvidenceSource>().Where(x => x.UserId == s.DataOwnerId && x.CaseId == id).ExecuteDeleteAsync(ct);
            await db.Set<CrmIntake>().Where(x => x.UserId == s.DataOwnerId && x.CaseId == id).ExecuteDeleteAsync(ct);
            await Owned<CrmAction>(s.DataOwnerId).Where(x => x.CaseId == id).ExecuteDeleteAsync(ct);
            await Owned<CrmEvidence>(s.DataOwnerId).Where(x => x.CaseId == id).ExecuteDeleteAsync(ct);
            await Owned<CrmActivity>(s.DataOwnerId).Where(x => x.CaseId == id).ExecuteDeleteAsync(ct);
            db.Remove(issue);
        }, ct);
    }

    public async Task<CrmCaseView> SaveCase(Guid id, Guid user, CrmCaseInput input, CancellationToken ct)
    {
        Identity(id, input.Revision);
        var title = Text(input.Title, 160, "Tên vấn đề", 1); var description = Text(input.Description, 4000, "Mô tả", multiline: true);
        var stage = Choice(input.Stage, Stages, "Trạng thái"); var priority = Choice(input.Priority, Priorities, "Ưu tiên");
        var resolution = Text(input.Resolution, 4000, "Kết quả xử lý", multiline: true);
        if (stage == "Resolved" && resolution.Length < 10) throw new ArgumentException("Ghi kết quả xử lý ít nhất 10 ký tự trước khi đóng vấn đề.");
        if (stage != "Resolved") resolution = "";

        var s = await ResolveScope(user, ct);
        Guid? notifyAssignee = null;

        await Write(user, s.DataOwnerId, async () =>
        {
            var brand = await FindScopedBrand(input.BrandId, s, ct);
            var row = await Owned<CrmCase>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id, ct);
            var created = row == null;
            if (created)
            {
                if (!s.Has(WorkspacePermissions.KanbanCasesManage))
                    throw new BusinessException(403, "Tài khoản của bạn chưa được cấp quyền tạo hồ sơ vấn đề mới.");
                if (stage == "Resolved" && !s.Has(WorkspacePermissions.CrmCasesResolve))
                    throw new BusinessException(403, "Chỉ chủ không gian hoặc quản lý có quyền đóng vấn đề (Resolved).");
                await CanCreate<CrmCase>(id, s.DataOwnerId, input.Revision, 2000, ct);
                var nextKey = await NextIssueKey(s.DataOwnerId, brand.Name, ct);
                Guid? validAssignee = null;
                if (input.AssigneeUserId.HasValue)
                    validAssignee = await ValidateAssignee(s, input.AssigneeUserId.Value, ct);
                row = new()
                {
                    Id = id,
                    UserId = s.DataOwnerId,
                    BrandId = input.BrandId,
                    IssueKey = nextKey,
                    ReporterUserId = user,
                    AssigneeUserId = validAssignee
                };
                db.Add(row);
                notifyAssignee = validAssignee;
            }
            else
            {
                if (!s.AllowsBrand(row!.BrandId)) throw Missing();
                var nextAssignee = input.ClearAssignee ? null : (input.AssigneeUserId ?? row.AssigneeUserId);
                if (input.AssigneeUserId.HasValue && input.AssigneeUserId != row.AssigneeUserId)
                    nextAssignee = await ValidateAssignee(s, input.AssigneeUserId.Value, ct);

                if (row.BrandId == input.BrandId && row.Title == title && row.Description == description &&
                    row.Stage == stage && row.Priority == priority && row.DueDate == input.DueDate &&
                    row.Resolution == resolution && row.AssigneeUserId == nextAssignee)
                    return;

                var transitioningResolve = (row.Stage != "Resolved" && stage == "Resolved") || (row.Stage == "Resolved" && stage != "Resolved");
                if (transitioningResolve && !s.Has(WorkspacePermissions.CrmCasesResolve))
                    throw new BusinessException(403, "Tài khoản của bạn chưa được cấp quyền nghiệm thu đóng hoặc mở lại vấn đề.");
                if (!s.Has(WorkspacePermissions.KanbanCasesManage))
                {
                    // Responder with kanban.tasks.own may move stage (except Resolved) on cases assigned to them
                    var onlyStageMove = row.BrandId == input.BrandId && row.Title == title && row.Description == description &&
                        row.Priority == priority && row.DueDate == input.DueDate && row.AssigneeUserId == nextAssignee && !transitioningResolve;
                    if (!onlyStageMove || !s.Has(WorkspacePermissions.KanbanTasksOwn) || row.AssigneeUserId != user)
                        throw new BusinessException(403, "Tài khoản của bạn chỉ được cập nhật trạng thái các công việc được giao.");
                }
                Revision(row.Revision, input.Revision);
                if (row.AssigneeUserId != nextAssignee) notifyAssignee = nextAssignee;
                row.AssigneeUserId = nextAssignee;
            }
            if (!created && row!.BrandId != input.BrandId && await db.Set<CrmEvidenceSource>().AnyAsync(x => x.CaseId == id && x.UserId == s.DataOwnerId, ct))
                throw new BusinessException(409, "Vấn đề đã liên kết phản hồi phải giữ nguyên thương hiệu nguồn.");
            if (stage == "Resolved" && await Owned<CrmAction>(s.DataOwnerId).AnyAsync(x => x.CaseId == id && x.Status != "Done", ct))
                throw new BusinessException(409, "Hoàn thành các hành động đang mở trước khi đóng vấn đề.");
            var before = row!.Stage;
            var eventKind = created ? "BrandCaseCreated" : before == "Resolved" && stage != "Resolved" ? "CaseReopened" : stage == "Resolved" && before != stage ? "CaseResolved" : before != stage ? "StageChanged" : "CaseUpdated";
            row.BrandId = input.BrandId; row.Title = title; row.Description = description; row.Stage = stage; row.Priority = priority;
            row.DueDate = input.DueDate; row.Resolution = resolution;
            row.ResolvedUtc = stage == "Resolved" ? row.ResolvedUtc ?? DateTime.UtcNow : null;
            if (!created) row.Revision++;
            row.UpdatedUtc = DateTime.UtcNow;
            Log(row, user, eventKind, stage == "Resolved" ? resolution : title);
        }, ct);

        if (notifyAssignee.HasValue && notifyAssignee.Value != user)
            events?.Publish(notifyAssignee.Value, "crm", "inbox");
        events?.Publish(s.DataOwnerId, "crm");
        return await CaseViews(s).SingleAsync(x => x.Id == id, ct);
    }

    public async Task<CrmCaseView> AssignCase(Guid id, Guid user, CrmAssignInput input, CancellationToken ct)
    {
        if (id == Guid.Empty || input == null || input.Revision < 1)
            throw new ArgumentException("Mã vấn đề hoặc phiên bản không hợp lệ.");
        var s = await ResolveScope(user, ct);
        await Write(user, s.DataOwnerId, async () =>
        {
            var row = await Owned<CrmCase>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw Missing();
            if (!s.AllowsBrand(row.BrandId)) throw Missing();
            var selfClaim = input.AssigneeUserId == user && row.AssigneeUserId == null && s.Has(WorkspacePermissions.KanbanTasksOwn);
            if (!s.Has(WorkspacePermissions.KanbanCasesManage) && !selfClaim)
                throw new BusinessException(403, "Tài khoản của bạn chưa được cấp quyền phân công vấn đề cho người khác.");
            Guid? validAssignee = null;
            if (input.AssigneeUserId.HasValue)
                validAssignee = await ValidateAssignee(s, input.AssigneeUserId.Value, ct);
            if (row.AssigneeUserId == validAssignee) return;
            Revision(row.Revision, input.Revision);
            row.AssigneeUserId = validAssignee;
            row.Revision++;
            row.UpdatedUtc = DateTime.UtcNow;
            var assigneeName = validAssignee.HasValue
                ? await db.BusinessUsers.Where(u => u.Id == validAssignee.Value).Select(u => u.Name).SingleAsync(ct)
                : "Chưa phân công";
            Log(row, user, "CaseAssigned", $"Phân công vấn đề cho: {assigneeName}");
        }, ct);

        if (input.AssigneeUserId.HasValue && input.AssigneeUserId.Value != user)
            events?.Publish(input.AssigneeUserId.Value, "crm", "inbox");
        events?.Publish(s.DataOwnerId, "crm");
        return await CaseViews(s).SingleAsync(x => x.Id == id, ct);
    }

    public async Task<CrmActionView> SaveAction(Guid caseId, Guid id, Guid user, CrmActionInput input, CancellationToken ct)
    {
        Identity(id, input.Revision);
        var title = Text(input.Title, 160, "Tên hành động", 1); var notes = Text(input.Notes, 2000, "Ghi chú", multiline: true);
        var status = Choice(input.Status, Statuses, "Trạng thái hành động");
        var priority = Choice(input.Priority ?? "Normal", Priorities, "Ưu tiên hành động");
        var s = await ResolveScope(user, ct);

        CrmAction? saved = null;
        string assigneeName = "";
        Guid? notifyAssignee = null;

        await Write(user, s.DataOwnerId, async () =>
        {
            var issue = await FindScopedCase(caseId, s, ct);
            var row = await Owned<CrmAction>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id && x.CaseId == caseId, ct);
            var created = row == null;

            Guid? nextAssignee = created
                ? (input.AssigneeUserId.HasValue ? await ValidateAssignee(s, input.AssigneeUserId.Value, ct) : null)
                : (input.ClearAssignee ? null : (input.AssigneeUserId.HasValue ? await ValidateAssignee(s, input.AssigneeUserId.Value, ct) : row!.AssigneeUserId));
            var nextSort = input.SortOrder ?? (row?.SortOrder ?? 0);

            if (row != null && row.Title == title && row.Notes == notes && row.Status == status &&
                row.DueDate == input.DueDate && row.AssigneeUserId == nextAssignee && row.Priority == priority && row.SortOrder == nextSort)
            {
                saved = row;
                if (row.AssigneeUserId.HasValue)
                    assigneeName = await db.BusinessUsers.Where(u => u.Id == row.AssigneeUserId.Value).Select(u => u.Name).SingleOrDefaultAsync(ct) ?? "";
                return;
            }

            if (created)
            {
                if (!s.Has(WorkspacePermissions.KanbanCasesManage) && !(s.Has(WorkspacePermissions.KanbanTasksOwn) && (nextAssignee == null || nextAssignee == user)))
                    throw new BusinessException(403, "Tài khoản của bạn chưa được cấp quyền giao đầu việc mới cho người khác.");
            }
            else if (!s.Has(WorkspacePermissions.KanbanCasesManage))
            {
                if (!s.Has(WorkspacePermissions.KanbanTasksOwn) || (row!.AssigneeUserId != null && row.AssigneeUserId != user))
                    throw new BusinessException(403, "Tài khoản của bạn chỉ được cập nhật đầu việc được giao cho mình.");
                if (nextAssignee != row.AssigneeUserId && nextAssignee != user)
                    throw new BusinessException(403, "Tài khoản của bạn không được chuyển đầu việc cho thành viên khác.");
            }

            if (issue.Stage == "Resolved" && status != "Done") throw new BusinessException(409, "Mở lại vấn đề trước khi thêm hành động chưa hoàn thành.");

            if (created)
            {
                await CanCreate<CrmAction>(id, s.DataOwnerId, input.Revision, null, ct);
                if (await Owned<CrmAction>(s.DataOwnerId).CountAsync(x => x.CaseId == caseId, ct) >= 100) throw Limit();
                row = new() { Id = id, UserId = s.DataOwnerId, CaseId = caseId }; db.Add(row);
                notifyAssignee = nextAssignee;
            }
            else
            {
                Revision(row!.Revision, input.Revision);
                if (row.AssigneeUserId != nextAssignee) notifyAssignee = nextAssignee;
                row.Revision++;
            }

            var completed = row!.Status != "Done" && status == "Done";
            var inReview = row.Status != "InReview" && status == "InReview";
            row.Title = title; row.Notes = notes; row.Status = status; row.DueDate = input.DueDate;
            row.AssigneeUserId = nextAssignee; row.Priority = priority; row.SortOrder = nextSort;
            row.UpdatedUtc = DateTime.UtcNow; row.CompletedUtc = status == "Done" ? row.CompletedUtc ?? DateTime.UtcNow : null;
            if (nextAssignee.HasValue)
                assigneeName = await db.BusinessUsers.Where(u => u.Id == nextAssignee.Value).Select(u => u.Name).SingleOrDefaultAsync(ct) ?? "";
            Touch(issue);
            Log(issue, user, created ? "ActionCreated" : completed ? "ActionDone" : inReview ? "ActionInReview" : "ActionUpdated", title, row.Id);
            saved = row;
        }, ct);

        if (notifyAssignee.HasValue && notifyAssignee.Value != user)
            events?.Publish(notifyAssignee.Value, "crm", "inbox");
        events?.Publish(s.DataOwnerId, "crm");
        return ActionView(saved!, assigneeName);
    }

    public async Task<CrmActionView> AssignAction(Guid caseId, Guid actionId, Guid user, CrmAssignInput input, CancellationToken ct)
    {
        if (caseId == Guid.Empty || actionId == Guid.Empty || input == null || input.Revision < 1)
            throw new ArgumentException("Mã hành động hoặc phiên bản không hợp lệ.");
        var s = await ResolveScope(user, ct);
        CrmAction? saved = null;
        string assigneeName = "";

        await Write(user, s.DataOwnerId, async () =>
        {
            var issue = await FindScopedCase(caseId, s, ct);
            var row = await Owned<CrmAction>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == actionId && x.CaseId == caseId, ct) ?? throw Missing();
            var selfClaim = input.AssigneeUserId == user && row.AssigneeUserId == null && s.Has(WorkspacePermissions.KanbanTasksOwn);
            if (!s.Has(WorkspacePermissions.KanbanCasesManage) && !selfClaim)
                throw new BusinessException(403, "Tài khoản của bạn chưa được cấp quyền phân công đầu việc cho người khác.");
            Guid? validAssignee = null;
            if (input.AssigneeUserId.HasValue)
            {
                validAssignee = await ValidateAssignee(s, input.AssigneeUserId.Value, ct);
                assigneeName = await db.BusinessUsers.Where(u => u.Id == validAssignee.Value).Select(u => u.Name).SingleAsync(ct);
            }
            if (row.AssigneeUserId == validAssignee) { saved = row; return; }
            Revision(row.Revision, input.Revision);
            row.AssigneeUserId = validAssignee;
            row.Revision++;
            row.UpdatedUtc = DateTime.UtcNow;
            Touch(issue);
            Log(issue, user, "ActionAssigned", $"{row.Title} → {(assigneeName.Length > 0 ? assigneeName : "Chưa giao")}", row.Id);
            saved = row;
        }, ct);

        if (input.AssigneeUserId.HasValue && input.AssigneeUserId.Value != user)
            events?.Publish(input.AssigneeUserId.Value, "crm", "inbox");
        events?.Publish(s.DataOwnerId, "crm");
        return ActionView(saved!, assigneeName);
    }

    public async Task<CrmEvidenceView> SaveEvidence(Guid caseId, Guid id, Guid user, CrmEvidenceInput input, CancellationToken ct)
    {
        Identity(id, input.Revision);
        var title = Text(input.Title, 160, "Tên nguồn", 1); var url = Url(input.Url); var note = Text(input.Note, 4000, "Ghi chú bằng chứng", multiline: true);
        if (url.Length == 0 && note.Length < 10) throw new ArgumentException("Thêm URL nguồn hoặc ghi chú bằng chứng ít nhất 10 ký tự.");
        var s = await ResolveScope(user, ct);
        if (!s.Has(WorkspacePermissions.EvidenceCurate) && !s.Has(WorkspacePermissions.KanbanCasesManage) && !s.Has(WorkspacePermissions.KanbanTasksOwn))
            throw new BusinessException(403, "Tài khoản của bạn chưa được cấp quyền cập nhật bằng chứng.");

        CrmEvidence? saved = null;
        await Write(user, s.DataOwnerId, async () =>
        {
            var issue = await FindScopedCase(caseId, s, ct);
            var row = await Owned<CrmEvidence>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id && x.CaseId == caseId, ct);
            if (row != null && row.Title == title && row.Url == url && row.Note == note) { saved = row; return; }
            var created = row == null;
            if (row == null)
            {
                await CanCreate<CrmEvidence>(id, s.DataOwnerId, input.Revision, null, ct);
                if (await Owned<CrmEvidence>(s.DataOwnerId).CountAsync(x => x.CaseId == caseId, ct) >= 100) throw Limit();
                row = new() { Id = id, UserId = s.DataOwnerId, CaseId = caseId }; db.Add(row);
            }
            else { Revision(row.Revision, input.Revision); row.Revision++; }
            row.Title = title; row.Url = url; row.Note = note; row.UpdatedUtc = DateTime.UtcNow;
            Touch(issue); Log(issue, user, created ? "EvidenceAdded" : "EvidenceUpdated", title); saved = row;
        }, ct);
        return EvidenceView(saved!);
    }

    public async Task<CrmActivityView> AddNote(Guid caseId, Guid id, Guid user, CrmNoteInput input, CancellationToken ct)
    {
        Identity(id, 0); var body = Text(input.Body, 2000, "Ghi chú", 1, true);
        var s = await ResolveScope(user, ct);
        if (!s.Has(WorkspacePermissions.KanbanTasksOwn) && !s.Has(WorkspacePermissions.KanbanCasesManage))
            throw new BusinessException(403, "Tài khoản chỉ đọc không được thêm ghi chú xử lý.");

        CrmActivity? saved = null;
        await Write(user, s.DataOwnerId, async () =>
        {
            var issue = await FindScopedCase(caseId, s, ct);
            var row = await Owned<CrmActivity>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id && x.CaseId == caseId, ct);
            if (row != null)
            {
                if (row.Kind != "Note" || row.Summary != body) throw new BusinessException(409, "Mã ghi chú đã được sử dụng. Tạo ghi chú mới để giữ nguyên lịch sử.");
                saved = row; return;
            }
            await CanCreate<CrmActivity>(id, s.DataOwnerId, 0, null, ct);
            row = new() { Id = id, UserId = s.DataOwnerId, ActorUserId = user, CaseId = caseId, Kind = "Note", Summary = body };
            db.Add(row); Touch(issue); saved = row;
        }, ct);
        var actor = await db.BusinessUsers.Where(x => x.Id == (saved!.ActorUserId ?? user)).Select(x => x.Name).SingleAsync(ct);
        events?.Publish(s.DataOwnerId, "crm");
        return new(saved!.Id, caseId, saved.Kind, saved.Summary, saved.CreatedUtc, actor, saved.ActorUserId, saved.ActionId, saved.MentionsJson);
    }

    public async Task<CrmActivityView> AddComment(Guid caseId, Guid id, Guid user, CrmCommentInput input, CancellationToken ct)
    {
        Identity(id, 0); var body = Text(input.Body, 2000, "Bình luận trao đổi", 1, true);
        var s = await ResolveScope(user, ct);
        if (!s.Has(WorkspacePermissions.KanbanTasksOwn) && !s.Has(WorkspacePermissions.KanbanCasesManage))
            throw new BusinessException(403, "Tài khoản của bạn chưa được cấp quyền trao đổi trên bảng công việc.");

        CrmActivity? saved = null;
        Guid[] validMentions = [];

        await Write(user, s.DataOwnerId, async () =>
        {
            var issue = await FindScopedCase(caseId, s, ct);
            if (input.ActionId.HasValue && !await Owned<CrmAction>(s.DataOwnerId).AnyAsync(a => a.Id == input.ActionId.Value && a.CaseId == caseId, ct))
                throw new BusinessException(404, "Không tìm thấy đầu việc thuộc vấn đề này.");

            if (input.MentionUserIds is { Length: > 0 } && s.WorkspaceId.HasValue)
            {
                var requested = input.MentionUserIds.Distinct().Take(20).ToArray();
                validMentions = await db.WorkspaceMemberships.AsNoTracking()
                    .Where(m => m.WorkspaceId == s.WorkspaceId.Value && m.Status == "Active" && requested.Contains(m.UserId))
                    .Select(m => m.UserId)
                    .ToArrayAsync(ct);
            }
            var mentionsJson = validMentions.Length > 0 ? JsonSerializer.Serialize(validMentions) : "";

            var row = await Owned<CrmActivity>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id && x.CaseId == caseId, ct);
            if (row != null)
            {
                if (row.Kind != "Comment" || row.Summary != body || row.ActionId != input.ActionId)
                    throw new BusinessException(409, "Mã bình luận đã được sử dụng cho nội dung khác.");
                saved = row; return;
            }
            await CanCreate<CrmActivity>(id, s.DataOwnerId, 0, null, ct);
            row = new()
            {
                Id = id,
                UserId = s.DataOwnerId,
                ActorUserId = user,
                CaseId = caseId,
                ActionId = input.ActionId,
                Kind = "Comment",
                Summary = body,
                MentionsJson = mentionsJson
            };
            db.Add(row); Touch(issue); saved = row;
        }, ct);

        var actor = await db.BusinessUsers.Where(x => x.Id == user).Select(x => x.Name).SingleAsync(ct);
        foreach (var targetUser in validMentions.Where(uid => uid != user))
            events?.Publish(targetUser, "crm", "inbox");
        events?.Publish(s.DataOwnerId, "crm");
        return new(saved!.Id, caseId, saved.Kind, saved.Summary, saved.CreatedUtc, actor, saved.ActorUserId, saved.ActionId, saved.MentionsJson);
    }

    private async Task Write(Guid actor, Guid dataOwner, Func<Task> mutation, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            var resource = "crm-owner:" + dataOwner.ToString("N");
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'CRM request busy',1;", ct);
            if (!await db.BusinessUsers.AnyAsync(x => x.Id == actor && !x.Disabled, ct)) throw new BusinessException(401, "Vui lòng đăng nhập để tiếp tục.");
            await mutation(); await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct);
        }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear(); throw new BusinessException(409, "Hồ sơ đã thay đổi. Tải lại dữ liệu trước khi lưu.");
        }
        catch { db.ChangeTracker.Clear(); throw; }
    }

    private async Task<CrmBrand> FindScopedBrand(Guid id, ActorScope s, CancellationToken ct)
    {
        if (!s.AllowsBrand(id)) throw Missing();
        return await Owned<CrmBrand>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw Missing();
    }

    private async Task<CrmCase> FindScopedCase(Guid id, ActorScope s, CancellationToken ct)
    {
        var issue = await Owned<CrmCase>(s.DataOwnerId).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw Missing();
        if (!s.AllowsBrand(issue.BrandId)) throw Missing();
        return issue;
    }

    private async Task<Guid> ValidateAssignee(ActorScope s, Guid assigneeUserId, CancellationToken ct)
    {
        if (!await db.BusinessUsers.AnyAsync(x => x.Id == assigneeUserId && !x.Disabled, ct))
            throw new BusinessException(404, "Không tìm thấy tài khoản người nhận việc.");
        if (assigneeUserId == s.DataOwnerId) return assigneeUserId;
        var wsId = s.WorkspaceId ?? await db.Workspaces.Where(x => x.OwnerUserId == s.DataOwnerId).Select(x => (Guid?)x.Id).SingleOrDefaultAsync(ct);
        if (!wsId.HasValue || !await db.WorkspaceMemberships.AnyAsync(m => m.WorkspaceId == wsId.Value && m.UserId == assigneeUserId && m.Status == "Active", ct))
            throw new BusinessException(404, "Người nhận việc không phải thành viên đang hoạt động của không gian này.");
        return assigneeUserId;
    }

    private async Task<CrmTeamMemberOption[]> LoadWorkspaceRoster(ActorScope s, CancellationToken ct)
    {
        var wsId = s.WorkspaceId ?? await db.Workspaces.AsNoTracking().Where(x => x.OwnerUserId == s.DataOwnerId).Select(x => (Guid?)x.Id).SingleOrDefaultAsync(ct);
        if (!wsId.HasValue)
        {
            return await db.BusinessUsers.AsNoTracking().Where(x => x.Id == s.DataOwnerId && !x.Disabled)
                .Select(x => new CrmTeamMemberOption(x.Id, x.Name, x.Email, "Owner")).ToArrayAsync(ct);
        }
        var includeEmail = s.IsOwner;
        var rows = await (from m in db.WorkspaceMemberships.AsNoTracking()
                          join u in db.BusinessUsers.AsNoTracking() on m.UserId equals u.Id
                          where m.WorkspaceId == wsId.Value && m.Status == "Active" && !u.Disabled
                          orderby m.Role == "Owner" ? 0 : 1, u.Name, u.Id
                          select new { u.Id, u.Name, u.Email, m.Role }).ToArrayAsync(ct);
        return rows.Select(x => new CrmTeamMemberOption(x.Id, x.Name, includeEmail ? x.Email : "", x.Role)).ToArray();
    }

    private async Task<string> NextIssueKey(Guid dataOwnerId, string brandName, CancellationToken ct)
    {
        var prefix = BuildKeyPrefix(brandName);
        var ws = await db.Workspaces.SingleOrDefaultAsync(x => x.OwnerUserId == dataOwnerId, ct);
        if (ws != null)
        {
            ws.IssueSequence++;
            return $"{prefix}-{ws.IssueSequence}";
        }
        var count = await Owned<CrmCase>(dataOwnerId).CountAsync(ct) + 1;
        return $"{prefix}-{count}";
    }

    private static string BuildKeyPrefix(string brandName)
    {
        var decomposed = (brandName ?? "").Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder();
        foreach (var ch in decomposed)
        {
            var cat = CharUnicodeInfo.GetUnicodeCategory(ch);
            if (cat == UnicodeCategory.NonSpacingMark) continue;
            var mapped = ch is 'đ' or 'Đ' ? 'D' : char.ToUpperInvariant(ch);
            if (mapped is >= 'A' and <= 'Z' or >= '0' and <= '9' or ' ')
                sb.Append(mapped);
        }
        var words = sb.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (words.Length == 0) return "BT";
        if (words.Length >= 2)
        {
            var acronym = string.Concat(words.Take(4).Select(w => w[0]));
            if (acronym.Length >= 2) return acronym;
        }
        var first = words[0];
        return first[..Math.Min(4, first.Length)];
    }

    private async Task CanCreate<T>(Guid id, Guid dataOwner, int revision, int? limit, CancellationToken ct) where T : class, ICrmOwned
    {
        if (revision != 0 || await db.Set<T>().AnyAsync(x => x.Id == id, ct)) throw Missing();
        if (limit.HasValue && await Owned<T>(dataOwner).CountAsync(ct) >= limit) throw Limit();
    }

    private void Log(CrmCase issue, Guid actor, string kind, string summary, Guid? actionId = null) =>
        db.Add(new CrmActivity { UserId = issue.UserId, ActorUserId = actor, CaseId = issue.Id, ActionId = actionId, Kind = kind, Summary = summary });

    private static void Touch(CrmCase issue) { issue.Revision++; issue.UpdatedUtc = DateTime.UtcNow; }
    private static void Identity(Guid id, int revision) { if (id == Guid.Empty || revision < 0) throw new ArgumentException("Mã hồ sơ hoặc phiên bản không hợp lệ."); }
    private static void Revision(int actual, int expected) { if (actual != expected) throw new BusinessException(409, "Hồ sơ đã thay đổi. Tải lại dữ liệu trước khi lưu."); }
    private static BusinessException Missing() => new(404, "Không tìm thấy hồ sơ CRM này.");
    private static BusinessException Limit() => new(409, "Đã đạt giới hạn hồ sơ CRM. Hãy sử dụng các hồ sơ hiện có.");
    private static string Choice(string? value, string[] choices, string label) => choices.Contains(value) ? value! : throw new ArgumentException(label + " không hợp lệ.");

    private static string Text(string? value, int max, string label, int min = 0, bool multiline = false)
    {
        var text = value?.Trim() ?? "";
        if (text.Length < min || text.Length > max || text.Any(c => char.IsControl(c) && !(multiline && c is '\n' or '\r' or '\t')))
            throw new ArgumentException($"{label} cần từ {min} đến {max} ký tự hợp lệ.");
        return text;
    }

    private static string Url(string? input)
    {
        var value = Text(input, 2048, "URL");
        if (value.Length > 0 && (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https") || string.IsNullOrEmpty(uri.Host) || uri.UserInfo.Length > 0))
            throw new ArgumentException("URL cần bắt đầu bằng https:// hoặc http:// và không chứa thông tin đăng nhập.");
        return value;
    }

    private static CrmActionView ActionView(CrmAction x, string assigneeName = "") =>
        new(x.Id, x.CaseId, x.Title, x.Notes, x.Status, x.DueDate, x.Revision, x.CreatedUtc, x.UpdatedUtc, x.CompletedUtc,
            x.AssigneeUserId, assigneeName, x.Priority, x.SortOrder);

    private static CrmEvidenceView EvidenceView(CrmEvidence x) =>
        new(x.Id, x.CaseId, x.Title, x.Url, x.Note, x.Revision, x.CreatedUtc, x.UpdatedUtc);
}

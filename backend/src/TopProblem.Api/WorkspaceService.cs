using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record WorkspaceInput(string Name, int Revision);
public sealed record WorkspaceSelectInput(Guid WorkspaceId);

// Exact 6-field contract preserved for /api/account/workspaces compatibility.
public sealed record WorkspaceView
{
    public Guid Id { get; init; }
    public string Name { get; init; } = "";
    public string Role { get; init; } = "";
    public int Revision { get; init; }
    public DateTime CreatedUtc { get; init; }
    public DateTime UpdatedUtc { get; init; }
}

public sealed record WorkspaceChoiceView(Guid Id, string Name, string Role, bool IsOwner, bool IsActive);
public sealed record WorkspaceSessionContext(
    Guid? Id,
    string Name,
    string Role,
    bool IsOwner,
    string[] Permissions,
    string BrandScopeMode,
    Guid[] AllowedBrandIds,
    int? QuotaCapPerPeriod,
    int QuotaUsedByActor,
    WorkspaceChoiceView[] Workspaces);

public sealed record WorkspaceSeatSummary(
    int UsedSeats,
    int TotalSeats,
    int IncludedSeats,
    int AddonSeats,
    int MaxSeats,
    long ExtraSeatPriceVnd,
    string PlanTier,
    string PlanName,
    DateTime? PeriodEndsUtc,
    bool CanInvite,
    bool CanBuyAddonSeats);

public sealed record WorkspaceQuotaSummary(
    int Used,
    int Limit,
    int Remaining,
    DateTime PeriodStartUtc,
    DateTime PeriodEndUtc);

public sealed record WorkspaceMemberView(
    Guid UserId,
    string Name,
    string Email,
    string Role,
    string Status,
    string[] Permissions,
    bool HasCustomPermissions,
    string BrandScopeMode,
    Guid[] BrandIds,
    int? QuotaCapPerPeriod,
    int QuotaUsedInPeriod,
    int Revision,
    DateTime JoinedUtc,
    bool IsOwner);

public sealed record WorkspaceInviteView(
    Guid Id,
    string Role,
    string[] Permissions,
    string BrandScopeMode,
    Guid[] BrandIds,
    int? QuotaCapPerPeriod,
    int MaxUses,
    int UsedCount,
    string Note,
    DateTime ExpiresUtc,
    DateTime CreatedUtc);

public sealed record WorkspaceBrandOption(Guid Id, string Name, string Kind);

public sealed record WorkspaceTeamOverview(
    Guid WorkspaceId,
    string WorkspaceName,
    int WorkspaceRevision,
    string ActorRole,
    bool IsOwner,
    string[] ActorPermissions,
    WorkspaceSeatSummary Seats,
    WorkspaceQuotaSummary QuotaPool,
    WorkspaceMemberView[] Members,
    WorkspaceInviteView[] Invites,
    WorkspaceBrandOption[] Brands);

public sealed record WorkspaceInviteInput(
    string Role = "Responder",
    string[]? Permissions = null,
    string BrandScopeMode = "All",
    Guid[]? BrandIds = null,
    int? QuotaCapPerPeriod = null,
    int ExpiresInHours = 72,
    int MaxUses = 1,
    string? Note = null);

public sealed record CreatedWorkspaceInvite(WorkspaceInviteView Invite, string Token, string InvitePath);

public sealed record WorkspaceInvitePreview(
    bool Valid,
    bool Expired,
    string WorkspaceName,
    string InviterName,
    string Role,
    string[] Permissions,
    string BrandScopeMode,
    int? QuotaCapPerPeriod,
    DateTime? ExpiresUtc,
    string? Reason);

public sealed record WorkspaceInviteAcceptResult(Guid WorkspaceId, string WorkspaceName, string Role, bool AlreadyMember);

public sealed record WorkspaceMemberUpdateInput(
    string Role,
    string Status = "Active",
    string[]? Permissions = null,
    string BrandScopeMode = "All",
    Guid[]? BrandIds = null,
    int? QuotaCapPerPeriod = null,
    int? Revision = null);

public sealed class WorkspaceService(ProblemDbContext db, BusinessService business, BusinessOptions? options = null, AppEventBus? events = null)
{
    private static readonly string[] InviteRoles = ["Manager", "Analyst", "Responder", "Viewer"];
    private static readonly string[] MemberStatuses = ["Active", "Suspended", "Revoked"];
    private static readonly string[] BrandModes = ["All", "Selected"];

    private IQueryable<WorkspaceView> Visible(Guid user) =>
        from workspace in db.Workspaces.AsNoTracking()
        join membership in db.WorkspaceMemberships.AsNoTracking() on workspace.Id equals membership.WorkspaceId
        join account in db.BusinessUsers.AsNoTracking() on membership.UserId equals account.Id
        where membership.UserId == user && membership.Status == "Active" && !account.Disabled
        select new WorkspaceView
        {
            Id = workspace.Id,
            Name = workspace.Name,
            Role = membership.Role,
            Revision = workspace.Revision,
            CreatedUtc = workspace.CreatedUtc,
            UpdatedUtc = workspace.UpdatedUtc
        };

    public Task<WorkspaceView[]> List(Guid user, CancellationToken ct) =>
        Visible(user).OrderBy(x => x.Name).ThenBy(x => x.Id).ToArrayAsync(ct);

    public async Task<WorkspaceView> Read(Guid id, Guid user, CancellationToken ct) =>
        await Visible(user).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw Missing();

    public async Task<WorkspaceView> Rename(Guid id, Guid user, WorkspaceInput input, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Trim().Length > 120 || input.Name.Any(char.IsControl) || input.Revision < 1)
            throw new ArgumentException("Tên không gian cần từ 1 đến 120 ký tự và phiên bản lưu hợp lệ.");
        var name = input.Name.Trim();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            var resource = "workspace:" + id.ToString("N");
            await LockWorkspace(resource, ct);
            var current = await Read(id, user, ct);
            if (current.Role != "Owner") throw new BusinessException(403, "Chỉ chủ sở hữu được đổi tên không gian.");
            var row = await db.Workspaces.SingleAsync(x => x.Id == id, ct);
            if (row.Name != name)
            {
                if (row.Revision != input.Revision) throw new BusinessException(409, "Không gian đã thay đổi. Hãy tải lại trước khi lưu.");
                row.Name = name; row.Revision++; row.UpdatedUtc = DateTime.UtcNow;
                business.Audit(user, "WorkspaceRenamed", id.ToString(), $"revision={row.Revision}");
                await db.SaveChangesAsync(ct);
            }
            await tx.CommitAsync(ct);
            return await Read(id, user, ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear(); throw new BusinessException(409, "Không gian đã thay đổi. Hãy tải lại trước khi lưu.");
        }
        catch { db.ChangeTracker.Clear(); throw; }
    }

    public async Task<WorkspaceSessionContext> GetSessionContext(Guid userId, CancellationToken ct)
    {
        var activeId = await WorkspaceContentAccess.DefaultAsync(db, userId, ct);
        var list = await (from workspace in db.Workspaces.AsNoTracking()
                          join membership in db.WorkspaceMemberships.AsNoTracking() on workspace.Id equals membership.WorkspaceId
                          join account in db.BusinessUsers.AsNoTracking() on membership.UserId equals account.Id
                          where membership.UserId == userId && membership.Status == "Active" && !account.Disabled
                          orderby workspace.OwnerUserId == userId descending, workspace.Name, workspace.Id
                          select new WorkspaceChoiceView(
                              workspace.Id,
                              workspace.Name,
                              membership.Role,
                              workspace.OwnerUserId == userId,
                              workspace.Id == activeId)).ToArrayAsync(ct);

        if (!activeId.HasValue)
        {
            return new(null, "Không gian cá nhân", "Owner", true, WorkspacePermissions.AllKeys, "All", [], null, 0, list);
        }

        var ws = await db.Workspaces.AsNoTracking().SingleAsync(x => x.Id == activeId.Value, ct);
        var mem = await db.WorkspaceMemberships.AsNoTracking()
            .SingleAsync(x => x.WorkspaceId == activeId.Value && x.UserId == userId && x.Status == "Active", ct);
        var perms = WorkspacePermissions.Resolve(mem.Role, mem.PermissionsJson).OrderBy(x => x, StringComparer.Ordinal).ToArray();
        var allowedBrands = mem.Role != "Owner" && mem.BrandScopeMode == "Selected"
            ? await db.WorkspaceMemberBrands.AsNoTracking()
                .Where(x => x.WorkspaceId == ws.Id && x.UserId == userId)
                .Select(x => x.BrandId)
                .ToArrayAsync(ct)
            : [];

        var (_, quota) = await ComputeSeatsAndQuota(ws, ct);
        var usedByActor = await db.BusinessUsage.AsNoTracking().CountAsync(x =>
            !x.Refunded && x.UserId == userId && x.PeriodStartUtc == quota.PeriodStartUtc &&
            (x.WorkspaceId == ws.Id || (ws.OwnerUserId == userId && x.WorkspaceId == null)), ct);

        return new(ws.Id, ws.Name, mem.Role, ws.OwnerUserId == userId || mem.Role == "Owner",
            perms, mem.Role == "Owner" ? "All" : mem.BrandScopeMode, allowedBrands,
            mem.Role == "Owner" ? null : mem.QuotaCapPerPeriod, usedByActor, list);
    }

    public async Task<WorkspaceSessionContext> SelectWorkspace(Guid userId, Guid workspaceId, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var user = await db.BusinessUsers.SingleOrDefaultAsync(x => x.Id == userId && !x.Disabled, ct)
            ?? throw new BusinessException(401, "Tài khoản không khả dụng.");
        var membership = await db.WorkspaceMemberships.AsNoTracking()
            .SingleOrDefaultAsync(x => x.WorkspaceId == workspaceId && x.UserId == userId && x.Status == "Active", ct)
            ?? throw Missing();
        var ws = await db.Workspaces.AsNoTracking().SingleAsync(x => x.Id == workspaceId, ct);
        user.ActiveWorkspaceId = ws.OwnerUserId == userId ? null : workspaceId;
        business.Audit(userId, "WorkspaceSelected", workspaceId.ToString(), $"role={membership.Role}");
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        events?.Publish(userId, "account", "crm", "team");
        return await GetSessionContext(userId, ct);
    }

    public async Task<WorkspaceTeamOverview> TeamOverview(Guid workspaceId, Guid actor, CancellationToken ct)
    {
        var actorMem = await db.WorkspaceMemberships.AsNoTracking()
            .SingleOrDefaultAsync(x => x.WorkspaceId == workspaceId && x.UserId == actor && x.Status == "Active", ct)
            ?? throw Missing();
        if (!await db.BusinessUsers.AnyAsync(x => x.Id == actor && !x.Disabled, ct)) throw Missing();

        var ws = await db.Workspaces.AsNoTracking().SingleAsync(x => x.Id == workspaceId, ct);
        var actorPerms = WorkspacePermissions.Resolve(actorMem.Role, actorMem.PermissionsJson);
        var isOwner = ws.OwnerUserId == actor || actorMem.Role == "Owner";
        var canManageMembers = isOwner || actorPerms.Contains(WorkspacePermissions.WorkspaceMembers);

        var (seats, quota) = await ComputeSeatsAndQuota(ws, ct);

        var rawMembers = await (from m in db.WorkspaceMemberships.AsNoTracking()
                                join u in db.BusinessUsers.AsNoTracking() on m.UserId equals u.Id
                                where m.WorkspaceId == ws.Id && (canManageMembers ? m.Status != "Revoked" : (m.Status == "Active" && !u.Disabled))
                                orderby ws.OwnerUserId == m.UserId descending, m.Status == "Active" descending, u.Name, u.Id
                                select new { m, u }).ToArrayAsync(ct);

        var memberBrands = await db.WorkspaceMemberBrands.AsNoTracking()
            .Where(x => x.WorkspaceId == ws.Id)
            .GroupBy(x => x.UserId)
            .ToDictionaryAsync(g => g.Key, g => g.Select(x => x.BrandId).ToArray(), ct);

        var usageByMember = await db.BusinessUsage.AsNoTracking()
            .Where(x => !x.Refunded && x.PeriodStartUtc == quota.PeriodStartUtc &&
                (x.WorkspaceId == ws.Id || (x.WorkspaceId == null && x.UserId == ws.OwnerUserId)))
            .GroupBy(x => x.UserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

        var members = rawMembers.Select(x =>
        {
            var memberIsOwner = ws.OwnerUserId == x.u.Id || x.m.Role == "Owner";
            var perms = WorkspacePermissions.Resolve(x.m.Role, x.m.PermissionsJson).OrderBy(k => k, StringComparer.Ordinal).ToArray();
            return new WorkspaceMemberView(
                x.u.Id,
                x.u.Name,
                canManageMembers || x.u.Id == actor ? x.u.Email : MaskEmail(x.u.Email),
                x.m.Role,
                x.u.Disabled ? "Suspended" : x.m.Status,
                perms,
                !string.IsNullOrWhiteSpace(x.m.PermissionsJson),
                memberIsOwner ? "All" : x.m.BrandScopeMode,
                memberBrands.GetValueOrDefault(x.u.Id) ?? [],
                memberIsOwner ? null : x.m.QuotaCapPerPeriod,
                usageByMember.GetValueOrDefault(x.u.Id, 0),
                x.m.Revision,
                x.m.CreatedUtc,
                memberIsOwner);
        }).ToArray();

        var now = DateTime.UtcNow;
        var invites = canManageMembers
            ? (await db.WorkspaceInvites.AsNoTracking()
                .Where(x => x.WorkspaceId == ws.Id && x.RevokedUtc == null && x.ExpiresUtc > now && x.UsedCount < x.MaxUses)
                .OrderByDescending(x => x.CreatedUtc)
                .Take(50)
                .ToArrayAsync(ct))
                .Select(ToInviteView)
                .ToArray()
            : [];

        var brands = await db.Set<CrmBrand>().AsNoTracking()
            .Where(x => x.UserId == ws.OwnerUserId)
            .OrderBy(x => x.Name)
            .Select(x => new WorkspaceBrandOption(x.Id, x.Name, x.Kind))
            .ToArrayAsync(ct);

        return new(ws.Id, ws.Name, ws.Revision, actorMem.Role, isOwner,
            actorPerms.OrderBy(x => x, StringComparer.Ordinal).ToArray(),
            seats, quota, members, invites, brands);
    }

    // Invite-Link ONLY flow per product decision: generates a single cryptographic invite URL token.
    public async Task<CreatedWorkspaceInvite> CreateInvite(Guid workspaceId, Guid actor, WorkspaceInviteInput input, CancellationToken ct)
    {
        if (input == null || !InviteRoles.Contains(input.Role))
            throw new ArgumentException("Chọn vai trò hợp lệ cho nhân sự (Manager, Analyst, Responder hoặc Viewer).");
        if (!BrandModes.Contains(input.BrandScopeMode))
            throw new ArgumentException("Phạm vi thương hiệu chỉ hỗ trợ All hoặc Selected.");
        if (input.QuotaCapPerPeriod is < 0 or > 100_000)
            throw new ArgumentException("Trần hạn mức cá nhân cần để trống (dùng chung toàn bể) hoặc từ 0 đến 100.000 lượt.");
        if (input.ExpiresInHours is < 1 or > 720 || input.MaxUses is < 1 or > 50)
            throw new ArgumentException("Thời hạn link mời từ 1–720 giờ và số lượt nhận tối đa 1–50 người.");
        var note = (input.Note ?? "").Trim();
        if (note.Length > 240 || note.Any(char.IsControl))
            throw new ArgumentException("Ghi chú lời mời tối đa 240 ký tự hợp lệ.");

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await LockWorkspace("workspace:" + workspaceId.ToString("N"), ct);

        var ws = await AuthorizeManager(workspaceId, actor, ct);
        var (seats, _) = await ComputeSeatsAndQuota(ws, ct);
        if (seats.UsedSeats >= seats.TotalSeats)
            throw new BusinessException(409, seats.PlanTier == "Business"
                ? $"Đã sử dụng hết {seats.UsedSeats}/{seats.TotalSeats} ghế hiện có. Hãy mua thêm ghế thành viên trước khi tạo link mời."
                : "Gói hiện tại chỉ bao gồm 1 ghế cá nhân. Hãy nâng cấp lên gói Business (từ 5 ghế) để mời nhân sự tham gia.");

        var validBrandIds = await ValidateBrandScope(ws.OwnerUserId, input.BrandScopeMode, input.BrandIds, ct);
        var customPermsJson = WorkspacePermissions.SerializeCustom(input.Role, input.Permissions);
        var rawToken = "inv_" + Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(24));
        var now = DateTime.UtcNow;

        var invite = new WorkspaceInvite
        {
            WorkspaceId = ws.Id,
            CodeHash = HashToken(rawToken),
            Role = input.Role,
            PermissionsJson = customPermsJson,
            BrandScopeMode = input.BrandScopeMode,
            BrandIdsJson = JsonSerializer.Serialize(validBrandIds),
            QuotaCapPerPeriod = input.QuotaCapPerPeriod,
            MaxUses = Math.Min(input.MaxUses, Math.Max(1, seats.TotalSeats - seats.UsedSeats)),
            UsedCount = 0,
            Note = note,
            ExpiresUtc = now.AddHours(input.ExpiresInHours),
            CreatedByUserId = actor,
            CreatedUtc = now
        };
        db.WorkspaceInvites.Add(invite);
        business.Audit(actor, "WorkspaceInviteCreated", ws.Id.ToString(), $"invite={invite.Id}; role={invite.Role}; maxUses={invite.MaxUses}");
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        events?.Publish(actor, "team");
        return new(ToInviteView(invite), rawToken, $"/account?invite={rawToken}");
    }

    public async Task RevokeInvite(Guid workspaceId, Guid inviteId, Guid actor, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await LockWorkspace("workspace:" + workspaceId.ToString("N"), ct);
        await AuthorizeManager(workspaceId, actor, ct);
        var invite = await db.WorkspaceInvites.SingleOrDefaultAsync(x => x.Id == inviteId && x.WorkspaceId == workspaceId, ct)
            ?? throw new BusinessException(404, "Không tìm thấy link mời.");
        if (invite.RevokedUtc == null)
        {
            invite.RevokedUtc = DateTime.UtcNow;
            business.Audit(actor, "WorkspaceInviteRevoked", workspaceId.ToString(), $"invite={inviteId}");
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        events?.Publish(actor, "team");
    }

    public async Task<WorkspaceInvitePreview> PreviewInvite(string token, CancellationToken ct)
    {
        var hash = ValidateAndHashToken(token);
        var row = await (from inv in db.WorkspaceInvites.AsNoTracking()
                         join ws in db.Workspaces.AsNoTracking() on inv.WorkspaceId equals ws.Id
                         join creator in db.BusinessUsers.AsNoTracking() on inv.CreatedByUserId equals creator.Id
                         where inv.CodeHash == hash
                         select new { inv, WorkspaceName = ws.Name, InviterName = creator.Name }).SingleOrDefaultAsync(ct);
        if (row == null)
            throw new BusinessException(404, "Link mời không tồn tại hoặc không hợp lệ.");

        var now = DateTime.UtcNow;
        var perms = WorkspacePermissions.Resolve(row.inv.Role, row.inv.PermissionsJson).OrderBy(x => x, StringComparer.Ordinal).ToArray();
        if (row.inv.RevokedUtc != null)
            return new(false, false, row.WorkspaceName, row.InviterName, row.inv.Role, perms, row.inv.BrandScopeMode, row.inv.QuotaCapPerPeriod, row.inv.ExpiresUtc, "Link mời đã bị chủ không gian thu hồi.");
        if (row.inv.ExpiresUtc <= now)
            return new(false, true, row.WorkspaceName, row.InviterName, row.inv.Role, perms, row.inv.BrandScopeMode, row.inv.QuotaCapPerPeriod, row.inv.ExpiresUtc, "Link mời đã hết hạn hiệu lực.");
        if (row.inv.UsedCount >= row.inv.MaxUses)
            return new(false, false, row.WorkspaceName, row.InviterName, row.inv.Role, perms, row.inv.BrandScopeMode, row.inv.QuotaCapPerPeriod, row.inv.ExpiresUtc, "Link mời đã được sử dụng hết số lượt cho phép.");

        return new(true, false, row.WorkspaceName, row.InviterName, row.inv.Role, perms, row.inv.BrandScopeMode, row.inv.QuotaCapPerPeriod, row.inv.ExpiresUtc, null);
    }

    public async Task<WorkspaceInviteAcceptResult> AcceptInvite(Guid actor, string token, CancellationToken ct)
    {
        var hash = ValidateAndHashToken(token);
        var inviteLookup = await db.WorkspaceInvites.AsNoTracking().SingleOrDefaultAsync(x => x.CodeHash == hash, ct)
            ?? throw new BusinessException(404, "Link mời không tồn tại hoặc không hợp lệ.");

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await LockWorkspace("workspace:" + inviteLookup.WorkspaceId.ToString("N"), ct);

        var user = await db.BusinessUsers.SingleOrDefaultAsync(x => x.Id == actor && !x.Disabled, ct)
            ?? throw new BusinessException(401, "Vui lòng đăng nhập bằng tài khoản đang hoạt động.");
        var invite = await db.WorkspaceInvites.SingleAsync(x => x.Id == inviteLookup.Id, ct);
        var ws = await db.Workspaces.SingleAsync(x => x.Id == invite.WorkspaceId, ct);

        var existing = await db.WorkspaceMemberships.SingleOrDefaultAsync(x => x.WorkspaceId == ws.Id && x.UserId == actor, ct);
        if (existing is { Status: "Active" })
        {
            user.ActiveWorkspaceId = ws.OwnerUserId == actor ? null : ws.Id;
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            events?.Publish(actor, "account", "crm", "team");
            return new(ws.Id, ws.Name, existing.Role, true);
        }

        var now = DateTime.UtcNow;
        if (invite.RevokedUtc != null || invite.ExpiresUtc <= now || invite.UsedCount >= invite.MaxUses)
            throw new BusinessException(409, "Link mời đã hết hạn, đã thu hồi hoặc đã hết lượt nhận ghế.");

        var (seats, _) = await ComputeSeatsAndQuota(ws, ct);
        if (seats.UsedSeats >= seats.TotalSeats)
            throw new BusinessException(409, "Không gian làm việc đã hết ghế trống. Hãy báo chủ không gian mở thêm ghế.");

        var brandIds = ParseGuidArray(invite.BrandIdsJson);
        if (existing == null)
        {
            existing = new WorkspaceMembership
            {
                WorkspaceId = ws.Id,
                UserId = actor,
                Role = invite.Role,
                Status = "Active",
                PermissionsJson = invite.PermissionsJson,
                BrandScopeMode = invite.BrandScopeMode,
                QuotaCapPerPeriod = invite.QuotaCapPerPeriod,
                InvitedByUserId = invite.CreatedByUserId,
                Revision = 1,
                CreatedUtc = now,
                UpdatedUtc = now
            };
            db.WorkspaceMemberships.Add(existing);
        }
        else
        {
            existing.Role = invite.Role;
            existing.Status = "Active";
            existing.PermissionsJson = invite.PermissionsJson;
            existing.BrandScopeMode = invite.BrandScopeMode;
            existing.QuotaCapPerPeriod = invite.QuotaCapPerPeriod;
            existing.InvitedByUserId = invite.CreatedByUserId;
            existing.Revision++;
            existing.UpdatedUtc = now;
        }

        await SyncMemberBrands(ws.Id, ws.OwnerUserId, actor, invite.BrandScopeMode, brandIds, ct);
        invite.UsedCount++;
        user.ActiveWorkspaceId = ws.Id;
        business.Audit(actor, "WorkspaceInviteAccepted", ws.Id.ToString(), $"invite={invite.Id}; role={invite.Role}");
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        events?.Publish(actor, "account", "crm", "team");
        events?.Publish(ws.OwnerUserId, "account", "team", "crm");
        return new(ws.Id, ws.Name, invite.Role, false);
    }

    public async Task<WorkspaceMemberView> UpdateMember(Guid workspaceId, Guid memberUserId, Guid actor, WorkspaceMemberUpdateInput input, CancellationToken ct)
    {
        if (input == null || !InviteRoles.Contains(input.Role))
            throw new ArgumentException("Chọn vai trò thành viên hợp lệ (Manager, Analyst, Responder hoặc Viewer).");
        if (!MemberStatuses.Contains(input.Status))
            throw new ArgumentException("Trạng thái thành viên chỉ hỗ trợ Active, Suspended hoặc Revoked.");
        if (!BrandModes.Contains(input.BrandScopeMode))
            throw new ArgumentException("Phạm vi thương hiệu chỉ hỗ trợ All hoặc Selected.");
        if (input.QuotaCapPerPeriod is < 0 or > 100_000)
            throw new ArgumentException("Trần hạn mức cá nhân cần để trống hoặc từ 0 đến 100.000 lượt.");

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await LockWorkspace("workspace:" + workspaceId.ToString("N"), ct);

        var ws = await AuthorizeManager(workspaceId, actor, ct);
        if (memberUserId == ws.OwnerUserId)
            throw new BusinessException(409, "Không thể hạ quyền hoặc khóa tài khoản chủ sở hữu không gian làm việc.");

        var mem = await db.WorkspaceMemberships.SingleOrDefaultAsync(x => x.WorkspaceId == ws.Id && x.UserId == memberUserId, ct)
            ?? throw new BusinessException(404, "Không tìm thấy thành viên trong không gian làm việc.");
        if (mem.Role == "Owner")
            throw new BusinessException(409, "Không thể chỉnh sửa quyền của chủ sở hữu.");
        if (input.Revision.HasValue && input.Revision.Value != mem.Revision)
            throw new BusinessException(409, "Thông tin thành viên đã thay đổi. Hãy tải lại danh sách.");

        if (mem.Status != "Active" && input.Status == "Active")
        {
            var (seats, _) = await ComputeSeatsAndQuota(ws, ct);
            if (seats.UsedSeats >= seats.TotalSeats)
                throw new BusinessException(409, $"Không đủ ghế trống ({seats.UsedSeats}/{seats.TotalSeats}) để kích hoạt lại thành viên.");
        }

        var validBrandIds = await ValidateBrandScope(ws.OwnerUserId, input.BrandScopeMode, input.BrandIds, ct);
        mem.Role = input.Role;
        mem.Status = input.Status;
        mem.PermissionsJson = WorkspacePermissions.SerializeCustom(input.Role, input.Permissions);
        mem.BrandScopeMode = input.BrandScopeMode;
        mem.QuotaCapPerPeriod = input.QuotaCapPerPeriod;
        mem.Revision++;
        mem.UpdatedUtc = DateTime.UtcNow;

        await SyncMemberBrands(ws.Id, ws.OwnerUserId, memberUserId, input.BrandScopeMode, validBrandIds, ct);

        if (input.Status != "Active")
        {
            var memberAccount = await db.BusinessUsers.SingleOrDefaultAsync(x => x.Id == memberUserId, ct);
            if (memberAccount?.ActiveWorkspaceId == ws.Id)
                memberAccount.ActiveWorkspaceId = null;
        }

        business.Audit(actor, "WorkspaceMemberUpdated", ws.Id.ToString(), $"member={memberUserId}; role={mem.Role}; status={mem.Status}; rev={mem.Revision}");
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        events?.Publish(memberUserId, "account", "crm", "team");
        events?.Publish(actor, "team", "crm");

        var overview = await TeamOverview(workspaceId, actor, ct);
        return overview.Members.FirstOrDefault(x => x.UserId == memberUserId)
            ?? new WorkspaceMemberView(memberUserId, "", "", mem.Role, mem.Status,
                WorkspacePermissions.Resolve(mem.Role, mem.PermissionsJson).ToArray(),
                !string.IsNullOrWhiteSpace(mem.PermissionsJson), mem.BrandScopeMode, validBrandIds,
                mem.QuotaCapPerPeriod, 0, mem.Revision, mem.CreatedUtc, false);
    }

    private async Task<Workspace> AuthorizeManager(Guid workspaceId, Guid actor, CancellationToken ct)
    {
        var ws = await db.Workspaces.SingleOrDefaultAsync(x => x.Id == workspaceId, ct) ?? throw Missing();
        var mem = await db.WorkspaceMemberships.AsNoTracking()
            .SingleOrDefaultAsync(x => x.WorkspaceId == workspaceId && x.UserId == actor && x.Status == "Active", ct)
            ?? throw Missing();
        if (!await db.BusinessUsers.AnyAsync(x => x.Id == actor && !x.Disabled, ct)) throw Missing();
        var perms = WorkspacePermissions.Resolve(mem.Role, mem.PermissionsJson);
        if (ws.OwnerUserId != actor && mem.Role != "Owner" && !perms.Contains(WorkspacePermissions.WorkspaceMembers))
            throw new BusinessException(403, "Chỉ chủ không gian làm việc mới được mời nhân sự hoặc thay đổi phân quyền.");
        return ws;
    }

    private async Task<(WorkspaceSeatSummary Seats, WorkspaceQuotaSummary Quota)> ComputeSeatsAndQuota(Workspace ws, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var activeSub = await db.BusinessOrders.AsNoTracking()
            .SingleOrDefaultAsync(x => x.UserId == ws.OwnerUserId && x.OrderKind == "Subscription" && x.State == "Paid" && x.StartsUtc <= now && x.EndsUtc > now, ct);

        int includedSeats = 1, addonSeats = 0, maxSeats = 1;
        long extraSeatPrice = 0;
        string planTier = "Personal";
        string planName = activeSub?.PlanName ?? "Khám phá miễn phí";

        if (activeSub != null)
        {
            var plan = await db.BusinessPlans.AsNoTracking().SingleOrDefaultAsync(x => x.Id == activeSub.PlanId, ct);
            includedSeats = Math.Max(activeSub.SeatsCount, plan?.IncludedSeats ?? 1);
            maxSeats = Math.Max(includedSeats, plan?.MaxSeats ?? includedSeats);
            extraSeatPrice = plan?.ExtraSeatPriceVnd ?? 0;
            planTier = plan?.PlanTier == "Business" || includedSeats > 1 || maxSeats > 1 ? "Business" : "Personal";
            addonSeats = await db.BusinessOrders.AsNoTracking()
                .Where(x => x.UserId == ws.OwnerUserId && x.OrderKind == "SeatAddon" && x.State == "Paid" && x.EndsUtc > now)
                .SumAsync(x => (int?)x.SeatsCount, ct) ?? 0;
        }

        var totalSeats = includedSeats + addonSeats;
        var usedSeats = await (from m in db.WorkspaceMemberships.AsNoTracking()
                               join u in db.BusinessUsers.AsNoTracking() on m.UserId equals u.Id
                               where m.WorkspaceId == ws.Id && m.Status == "Active" && !u.Disabled
                               select m.UserId).CountAsync(ct);

        var start = activeSub?.StartsUtc ?? new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = activeSub?.EndsUtc ?? start.AddMonths(1);
        var orderId = activeSub?.Id;
        var limit = activeSub?.SearchLimit ?? (options?.FreeSearchLimit ?? 5);
        var usedQuota = await db.BusinessUsage.AsNoTracking().CountAsync(x =>
            !x.Refunded && x.PeriodStartUtc == start && x.OrderId == orderId &&
            (x.WorkspaceId == ws.Id || (x.WorkspaceId == null && x.UserId == ws.OwnerUserId)), ct);

        var seats = new WorkspaceSeatSummary(
            usedSeats,
            totalSeats,
            includedSeats,
            addonSeats,
            maxSeats,
            extraSeatPrice,
            planTier,
            planName,
            activeSub?.EndsUtc,
            usedSeats < totalSeats,
            activeSub != null && planTier == "Business" && extraSeatPrice > 0 && totalSeats < maxSeats);

        var quota = new WorkspaceQuotaSummary(usedQuota, limit, Math.Max(0, limit - usedQuota), start, end);
        return (seats, quota);
    }

    private async Task<Guid[]> ValidateBrandScope(Guid ownerUserId, string mode, Guid[]? brandIds, CancellationToken ct)
    {
        if (mode != "Selected") return [];
        var distinct = (brandIds ?? []).Where(x => x != Guid.Empty).Distinct().ToArray();
        if (distinct.Length == 0)
            throw new ArgumentException("Chọn ít nhất 1 thương hiệu khi giới hạn phạm vi theo thương hiệu.");
        var ownedCount = await db.Set<CrmBrand>().AsNoTracking().CountAsync(x => x.UserId == ownerUserId && distinct.Contains(x.Id), ct);
        if (ownedCount != distinct.Length)
            throw new BusinessException(404, "Có thương hiệu không thuộc không gian làm việc này.");
        return distinct;
    }

    private async Task SyncMemberBrands(Guid workspaceId, Guid ownerUserId, Guid memberUserId, string mode, Guid[] brandIds, CancellationToken ct)
    {
        var existing = await db.WorkspaceMemberBrands.Where(x => x.WorkspaceId == workspaceId && x.UserId == memberUserId).ToListAsync(ct);
        if (existing.Count > 0) db.WorkspaceMemberBrands.RemoveRange(existing);
        if (mode == "Selected" && brandIds.Length > 0)
        {
            var valid = await db.Set<CrmBrand>().AsNoTracking()
                .Where(x => x.UserId == ownerUserId && brandIds.Contains(x.Id))
                .Select(x => x.Id)
                .ToArrayAsync(ct);
            foreach (var bid in valid)
                db.WorkspaceMemberBrands.Add(new WorkspaceMemberBrand { WorkspaceId = workspaceId, UserId = memberUserId, BrandId = bid });
        }
    }

    private static WorkspaceInviteView ToInviteView(WorkspaceInvite x) =>
        new(x.Id, x.Role, WorkspacePermissions.Resolve(x.Role, x.PermissionsJson).OrderBy(k => k, StringComparer.Ordinal).ToArray(),
            x.BrandScopeMode, ParseGuidArray(x.BrandIdsJson), x.QuotaCapPerPeriod, x.MaxUses, x.UsedCount, x.Note, x.ExpiresUtc, x.CreatedUtc);

    private static Guid[] ParseGuidArray(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try { return JsonSerializer.Deserialize<Guid[]>(json) ?? []; }
        catch { return []; }
    }

    private static string ValidateAndHashToken(string? token)
    {
        if (string.IsNullOrWhiteSpace(token) || token.Trim().Length is < 16 or > 128)
            throw new ArgumentException("Mã link mời không hợp lệ.");
        return HashToken(token.Trim());
    }

    private static string HashToken(string raw) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));

    private static string MaskEmail(string email)
    {
        var at = email.IndexOf('@');
        if (at <= 2) return email;
        return email[..2] + "***" + email[at..];
    }

    private Task LockWorkspace(string resource, CancellationToken ct) =>
        db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Workspace busy',1;", ct);

    private static BusinessException Missing() => new(404, "Không tìm thấy không gian làm việc.");
}

using System.Security.Claims;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class BusinessAccess
{
    private static readonly HashSet<string> Public =
    [
        "/api/config/public",
        "/api/feature-catalog",
        "/api/account/me",
        "/api/account/csrf",
        "/api/account/login",
        "/api/account/register",
        "/api/account/reset",
        "/api/account/oauth/providers",
        "/api/billing/plans",
        "/api/billing/sepay/webhook",
        "/api/billing/vnpay/ipn",
        "/api/billing/vnpay/return"
    ];

    public static bool IsPublicRoute(string method, string path) =>
        Public.Contains(path) ||
        method == "GET" && Regex.IsMatch(path, @"^/api/account/invites/[A-Za-z0-9_-]{16,128}$") ||
        method == "GET" && Regex.IsMatch(path, @"^/api/account/oauth/(?:google|github)/(?:start|callback)$");

    public static bool MemberRoute(string method, string path) =>
        method == "GET" && path is "/api/config/evidence" or "/api/events/stream" ||
        method is "GET" or "PUT" && Regex.IsMatch(path, @"^/api/threads/[^/]+/review$") ||
        method == "GET" && Regex.IsMatch(path, @"^/api/threads/[^/]+/review/preview$") ||
        method == "POST" && Regex.IsMatch(path, @"^/api/threads/[^/]+/review/snapshots$") ||
        method == "POST" && Regex.IsMatch(path, @"^/api/threads/[^/]+/review/labels$") ||
        method is "GET" or "PUT" && Regex.IsMatch(path, @"^/api/crm/brands/[0-9a-fA-F-]{36}/identity$") ||
        method == "GET" && Regex.IsMatch(path, @"^/api/crm/brands/[0-9a-fA-F-]{36}/identity/history$") ||
        method == "POST" && Regex.IsMatch(path, @"^/api/crm/brands/[0-9a-fA-F-]{36}/identity/(?:preview|queries)$") ||
        method == "POST" && path == "/api/crm/intakes/preview" ||
        method == "PUT" && Regex.IsMatch(path, @"^/api/crm/intakes/[0-9a-fA-F-]{36}$") ||
        method == "GET" && Regex.IsMatch(path, @"^/api/crm/(?:brands|calendar|tasks|cases(?:/[0-9a-fA-F-]{36})?)$") ||
        method == "GET" && path == "/api/dashboard/overview" ||
        method == "PUT" && Regex.IsMatch(path, @"^/api/crm/(?:brands/[0-9a-fA-F-]{36}|cases/[0-9a-fA-F-]{36}(?:/assign|/actions/[0-9a-fA-F-]{36}(?:/assign)?|/(?:evidence|notes|comments)/[0-9a-fA-F-]{36})?)$") ||
        method == "GET" && Regex.IsMatch(path, @"^/api/workspaces/[0-9a-fA-F-]{36}/team$") ||
        method == "POST" && Regex.IsMatch(path, @"^/api/workspaces/[0-9a-fA-F-]{36}/invites$") ||
        method == "DELETE" && Regex.IsMatch(path, @"^/api/workspaces/[0-9a-fA-F-]{36}/invites/[0-9a-fA-F-]{36}$") ||
        method == "PUT" && Regex.IsMatch(path, @"^/api/workspaces/[0-9a-fA-F-]{36}/members/[0-9a-fA-F-]{36}$") ||
        (method == "GET" && (path is "/api/status" or "/api/search" or "/api/insights/issue-radar" or "/api/research/audiences" or "/api/research/communities" or "/api/research/live/capabilities" or "/api/research/history" or "/api/research/progress" ||
            Regex.IsMatch(path, @"^/api/research/answers/[0-9a-fA-F-]{36}$") ||
            Regex.IsMatch(path, @"^/api/research/live/[0-9a-fA-F-]{36}$") ||
            Regex.IsMatch(path, @"^/api/threads/[^/]+(?:/(?:comments|statistics|engagement|intelligence|comment-quality|latest-insight|graph|problem-graph|export))?$"))) ||
        method == "POST" && Regex.IsMatch(path, @"^/api/threads/[^/]+/quick-insight$") ||
        method == "POST" && Regex.IsMatch(path, @"^/api/research/live/[0-9a-fA-F-]{36}/cancel$") ||
        method == "POST" && path is ("/api/research/live" or "/api/discovery/search" or "/api/discovery/network" or "/api/research/plan" or "/api/research/answers" or "/api/research/quick-insight") ||
        path.StartsWith("/api/account/", StringComparison.Ordinal) ||
        path.StartsWith("/api/billing/", StringComparison.Ordinal) && path is not ("/api/billing/sepay/webhook" or "/api/billing/vnpay/ipn" or "/api/billing/vnpay/return");

    public static string? RequiredWorkspacePermission(string method, string path)
    {
        if (method == "POST" && (path is "/api/research/answers" or "/api/research/quick-insight" or "/api/research/plan" or "/api/discovery/search" or "/api/discovery/network" ||
            Regex.IsMatch(path, @"^/api/threads/[^/]+/quick-insight$")))
            return WorkspacePermissions.AnalysisRun;
        if (method == "POST" && (path == "/api/research/live" || Regex.IsMatch(path, @"^/api/research/live/[0-9a-fA-F-]{36}/cancel$")))
            return WorkspacePermissions.CollectionManual;
        if (method is not "GET" && path.StartsWith("/api/account/research-topics", StringComparison.Ordinal))
            return WorkspacePermissions.CollectionSchedule;
        if (method == "PUT" && Regex.IsMatch(path, @"^/api/crm/brands/[0-9a-fA-F-]{36}(?:/identity)?$"))
            return WorkspacePermissions.BrandsIdentity;
        if (path == "/api/crm/intakes/preview" || Regex.IsMatch(path, @"^/api/crm/intakes/[0-9a-fA-F-]{36}$") ||
            (method is "PUT" or "POST" && Regex.IsMatch(path, @"^/api/threads/[^/]+/review(?:/(?:snapshots|labels))?$")))
            return WorkspacePermissions.EvidenceCurate;
        if (method == "GET" && (path is "/api/search" or "/api/insights/issue-radar" || path.StartsWith("/api/threads/", StringComparison.Ordinal)))
            return WorkspacePermissions.EvidenceRead;
        return null;
    }

    public static async Task Invoke(HttpContext c, RequestDelegate next, BusinessOptions options, ProblemDbContext db, IAntiforgery antiforgery)
    {
        var path = c.Request.Path.Value ?? "";
        if (!path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase)) { await next(c); return; }
        if (!options.Enabled)
        {
            if (path.StartsWith("/api/account/") || path.StartsWith("/api/billing/") || path.StartsWith("/api/admin/"))
                throw new BusinessException(503, "Chế độ kinh doanh chưa bật.");
            await next(c); return;
        }
        c.Response.Headers.CacheControl = "no-store";
        var userId = c.User.FindFirstValue(ClaimTypes.NameIdentifier);
        var user = Guid.TryParse(userId, out var id) ? await db.BusinessUsers.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id, c.RequestAborted) : null;
        if (user?.Disabled == true || user?.SecurityStamp != c.User.FindFirstValue("stamp")) user = null;
        if (user != null) c.Items["business-user"] = user;
        if (!IsPublicRoute(c.Request.Method, path))
        {
            if (user == null) throw new BusinessException(401, "Vui lòng đăng nhập để tiếp tục.");
            if (user.Role != "Admin" && !MemberRoute(c.Request.Method, path))
                throw new BusinessException(403, "Chức năng này dành cho quản trị viên.");
        }
        if (c.Request.Method is not ("GET" or "HEAD" or "OPTIONS") && path is not ("/api/billing/sepay/webhook" or "/api/billing/vnpay/ipn"))
        {
            try { await antiforgery.ValidateRequestAsync(c); }
            catch (AntiforgeryValidationException) { throw new BusinessException(400, "Phiên xác nhận đã hết hạn. Hãy tải lại trang."); }
        }
        db.PublicCatalogOnly = user?.Role != "Admin";
        var workspace = user == null ? null : await WorkspaceContentAccess.DefaultAsync(db, user.Id, c.RequestAborted);
        WorkspaceContentAccess.Bind(db, workspace, user?.Id);
        db.AuthenticatedActorStampHash = user == null ? null : Intelligence.Hash(user.SecurityStamp);
        if (user != null && workspace == null && (path.StartsWith("/api/crm/", StringComparison.Ordinal) || path == "/api/dashboard/overview" || path == "/api/insights/issue-radar" || path.StartsWith("/api/research/", StringComparison.Ordinal) ||
            path.StartsWith("/api/threads/", StringComparison.Ordinal) || path.StartsWith("/api/discovery/", StringComparison.Ordinal) || path == "/api/search" || path.StartsWith("/api/account/research-traces/", StringComparison.Ordinal) || path.StartsWith("/api/account/research-topics", StringComparison.Ordinal)))
            throw new BusinessException(403, "Quyền truy cập không gian làm việc đã bị thu hồi hoặc tạm dừng.");

        if (user != null && user.Role != "Admin" && workspace.HasValue)
        {
            var requiredPerm = RequiredWorkspacePermission(c.Request.Method, path);
            if (requiredPerm != null)
            {
                var mem = await db.WorkspaceMemberships.AsNoTracking()
                    .SingleOrDefaultAsync(x => x.WorkspaceId == workspace.Value && x.UserId == user.Id && x.Status == "Active", c.RequestAborted);
                var perms = mem == null ? new HashSet<string>(StringComparer.Ordinal) : WorkspacePermissions.Resolve(mem.Role, mem.PermissionsJson);
                if (!perms.Contains(requiredPerm))
                    throw new BusinessException(403, $"Tài khoản thành viên của bạn chưa được cấp quyền thực hiện thao tác này ({requiredPerm}).");
            }
        }
        await next(c);
    }
}

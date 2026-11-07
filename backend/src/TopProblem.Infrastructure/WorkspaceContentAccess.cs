using Microsoft.EntityFrameworkCore;

namespace TopProblem.Infrastructure;

public static class WorkspaceContentAccess
{
    public static Task<Guid?> DefaultAsync(ProblemDbContext db, Guid user, CancellationToken ct) =>
        db.Workspaces.Where(w => w.OwnerUserId == user &&
            db.WorkspaceMemberships.Any(m => m.WorkspaceId == w.Id && m.UserId == user && m.Status == "Active") &&
            db.BusinessUsers.Any(u => u.Id == user && !u.Disabled)).Select(w => (Guid?)w.Id).SingleOrDefaultAsync(ct);

    public static Task<bool> CurrentAsync(ProblemDbContext db, CancellationToken ct) => !db.RequireWorkspaceContent
        ? Task.FromResult(true)
        : db.WorkspaceMemberships.AnyAsync(m => m.WorkspaceId == db.ContentWorkspaceId && m.UserId == db.ContentActorId && m.Status == "Active" &&
            db.BusinessUsers.Any(u => u.Id == m.UserId && !u.Disabled), ct);

    public static void Bind(ProblemDbContext db, Guid? workspace, Guid? actor)
    {
        db.RequireWorkspaceContent = true; db.ContentWorkspaceId = workspace; db.ContentActorId = actor;
    }
}

using Microsoft.EntityFrameworkCore;

namespace TopProblem.Infrastructure;

public static class WorkspaceContentAccess
{
    public static async Task<Guid?> DefaultAsync(ProblemDbContext db, Guid user, CancellationToken ct)
    {
        var account = await db.BusinessUsers.AsNoTracking()
            .Where(u => u.Id == user && !u.Disabled)
            .Select(u => new { u.Id, u.ActiveWorkspaceId })
            .SingleOrDefaultAsync(ct);
        if (account == null) return null;
        if (account.ActiveWorkspaceId is { } selected)
        {
            var validSelected = await db.WorkspaceMemberships.AsNoTracking()
                .AnyAsync(m => m.WorkspaceId == selected && m.UserId == user && m.Status == "Active", ct);
            if (validSelected) return selected;
        }
        return await db.Workspaces.AsNoTracking()
            .Where(w => w.OwnerUserId == user &&
                db.WorkspaceMemberships.Any(m => m.WorkspaceId == w.Id && m.UserId == user && m.Status == "Active"))
            .Select(w => (Guid?)w.Id)
            .SingleOrDefaultAsync(ct);
    }

    public static Task<bool> CurrentAsync(ProblemDbContext db, CancellationToken ct) => !db.RequireWorkspaceContent
        ? Task.FromResult(true)
        : db.WorkspaceMemberships.AnyAsync(m => m.WorkspaceId == db.ContentWorkspaceId && m.UserId == db.ContentActorId && m.Status == "Active" &&
            db.BusinessUsers.Any(u => u.Id == m.UserId && !u.Disabled), ct);

    public static void Bind(ProblemDbContext db, Guid? workspace, Guid? actor)
    {
        db.RequireWorkspaceContent = true; db.ContentWorkspaceId = workspace; db.ContentActorId = actor;
    }
}

using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class WorkspaceProvisioning
{
    // The caller commits the account, workspace and membership in the same transaction.
    public static Workspace AddDefault(ProblemDbContext db, BusinessUser user)
    {
        var name = string.IsNullOrWhiteSpace(user.Name) ? "BrandTracker" : user.Name.Trim();
        var workspace = new Workspace { OwnerUserId = user.Id, Name = name[..Math.Min(name.Length, 120)], CreatedUtc = user.CreatedUtc };
        db.Add(workspace);
        db.Add(new WorkspaceMembership { WorkspaceId = workspace.Id, UserId = user.Id, CreatedUtc = user.CreatedUtc });
        db.BusinessAudit.Add(new BusinessAudit { ActorId = user.Id, Action = "WorkspaceCreated", Target = workspace.Id.ToString(), Note = "default-owner" });
        return workspace;
    }

    // Legacy integrations can create accounts directly. CRM's existing owner transaction
    // serializes this compatibility path; the unique owner index is the final safeguard.
    public static async Task<Guid> DefaultForCrm(ProblemDbContext db, Guid user, CancellationToken ct)
    {
        var workspace = await db.Workspaces.SingleOrDefaultAsync(x => x.OwnerUserId == user, ct);
        if (workspace != null) return workspace.Id;
        var owner = await db.BusinessUsers.SingleAsync(x => x.Id == user && !x.Disabled, ct);
        return AddDefault(db, owner).Id;
    }
}

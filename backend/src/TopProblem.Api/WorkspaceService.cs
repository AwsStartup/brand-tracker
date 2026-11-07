using System.Data;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record WorkspaceInput(string Name, int Revision);
public sealed record WorkspaceView
{
    public Guid Id { get; init; }
    public string Name { get; init; } = "";
    public string Role { get; init; } = "";
    public int Revision { get; init; }
    public DateTime CreatedUtc { get; init; }
    public DateTime UpdatedUtc { get; init; }
}

public sealed class WorkspaceService(ProblemDbContext db, BusinessService business)
{
    private IQueryable<WorkspaceView> Visible(Guid user) =>
        from workspace in db.Workspaces.AsNoTracking()
        join membership in db.WorkspaceMemberships.AsNoTracking() on workspace.Id equals membership.WorkspaceId
        join account in db.BusinessUsers.AsNoTracking() on membership.UserId equals account.Id
        where membership.UserId == user && membership.Status == "Active" && !account.Disabled
        select new WorkspaceView {
            Id = workspace.Id, Name = workspace.Name, Role = membership.Role, Revision = workspace.Revision,
            CreatedUtc = workspace.CreatedUtc, UpdatedUtc = workspace.UpdatedUtc
        };

    public Task<WorkspaceView[]> List(Guid user, CancellationToken ct) => Visible(user).OrderBy(x => x.Name).ThenBy(x => x.Id).ToArrayAsync(ct);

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
            // Share the CRM owner lock so a future scope change has one serialization point.
            var resource = "crm-owner:" + user.ToString("N");
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Workspace busy',1;", ct);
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

    private static BusinessException Missing() => new(404, "Không tìm thấy không gian làm việc.");
}

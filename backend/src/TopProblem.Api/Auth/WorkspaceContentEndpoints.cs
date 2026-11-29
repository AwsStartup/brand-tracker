using System.Data;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record RevokeContentInput(string ContentId, int Revision, string Reason);
public static class WorkspaceContentEndpoints
{
    public static void MapWorkspaceContentEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/content-access/legacy-preview", (Guid workspaceId, HttpContext c, LegacyContentReviewService service, CancellationToken ct) =>
            service.Preview(BusinessEndpoints.UserId(c), workspaceId, ct));
        app.MapPost("/api/admin/content-access/legacy-import", (LegacyContentReviewInput input, HttpContext c, LegacyContentReviewService service, CancellationToken ct) =>
            service.Import(BusinessEndpoints.UserId(c), input, ct));
        app.MapGet("/api/admin/content-access", async (ProblemDbContext db, CancellationToken ct) => {
            var posts=db.Contents.IgnoreQueryFilters().AsNoTracking().Where(c=>c.Kind=="Post");
            return new { Sources=await posts.GroupBy(c=>c.Source).Select(g=>new {
                Source=g.Key,StoredPosts=g.Count(),
                UnassignedPosts=g.Count(c=>!db.WorkspaceContentGrants.Any(a=>a.ContentId==c.Id)),
                WithoutActiveGrant=g.Count(c=>!db.WorkspaceContentGrants.Any(a=>a.ContentId==c.Id&&a.Source==c.Source&&a.Status=="Active"))
            }).ToArrayAsync(ct), Policy="owned-live-run-admissions; unattributed corpus retained without customer access" };
        });
        app.MapGet("/api/account/workspaces/{id:guid}/content-grants", async (Guid id, int? offset, HttpContext c, WorkspaceService workspaces, ProblemDbContext db, CancellationToken ct) => {
            await workspaces.Read(id, BusinessEndpoints.UserId(c), ct);
            var skip=offset??0;if(skip is <0 or >5000)throw new ArgumentException("Trang không hợp lệ.");
            var grants=db.WorkspaceContentGrants.AsNoTracking().Where(g=>g.WorkspaceId==id);
            return new { Total=await grants.CountAsync(ct), Offset=skip, Limit=100,
                Items=await grants.OrderByDescending(g=>g.CreatedUtc).ThenBy(g=>g.ContentId).Skip(skip).Take(100)
                    .Select(g=>new{g.ContentId,g.Status,g.Revision,g.CreatedUtc,g.RevokedUtc,g.RevocationReason}).ToArrayAsync(ct) };
        });
        app.MapPost("/api/account/workspaces/{id:guid}/content-grants/revoke", async (Guid id, RevokeContentInput input, HttpContext c, WorkspaceService workspaces, ProblemDbContext db, CancellationToken ct) => {
            var actor=BusinessEndpoints.UserId(c);
            if(string.IsNullOrWhiteSpace(input.ContentId)||input.ContentId.Length>180||input.Revision<1||string.IsNullOrWhiteSpace(input.Reason)||input.Reason.Trim().Length is <10 or >500||input.Reason.Any(char.IsControl))
                throw new ArgumentException("Cần mã nội dung, phiên bản và lý do thu hồi từ 10 đến 500 ký tự.");
            await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
            var resource="workspace-content:"+id.ToString("N");
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Content access busy',1;",ct);
            if((await workspaces.Read(id,actor,ct)).Role!="Owner")throw new BusinessException(403,"Chỉ chủ sở hữu được thu hồi quyền nội dung.");
            var grant=await db.WorkspaceContentGrants.SingleOrDefaultAsync(g=>g.WorkspaceId==id&&g.ContentId==input.ContentId,ct)??throw new BusinessException(404,"Không tìm thấy quyền nội dung.");
            if(grant.Status!="Revoked"){
                if(grant.Revision!=input.Revision)throw new BusinessException(409,"Quyền nội dung đã thay đổi. Hãy tải lại trước khi lưu.");
                grant.Status="Revoked";grant.Revision++;grant.RevokedUtc=DateTime.UtcNow;grant.RevocationReason=input.Reason.Trim();
                db.BusinessAudit.Add(new BusinessAudit { ActorId=actor,Action="WorkspaceContentRevoked",Target=id.ToString(),Note="content="+Intelligence.Hash(input.ContentId)+"; revision="+grant.Revision });
                await db.SaveChangesAsync(ct);
            }
            await tx.CommitAsync(ct);return Results.Ok(new{grant.ContentId,grant.Status,grant.Revision,grant.RevokedUtc});
        });
    }
}

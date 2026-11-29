using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record LegacyContentReviewInput(Guid WorkspaceId, Guid OperationId, int ExpectedRoots, string Reason, bool RightsConfirmed);
public sealed record LegacyContentReviewResult(Guid Id, Guid WorkspaceId, int ImportedRoots, DateTime CreatedUtc, bool Replayed = false);

public sealed class LegacyContentReviewService(ProblemDbContext db, WorkspaceService workspaces)
{
    private IQueryable<Content> Eligible() => db.Contents.IgnoreQueryFilters().AsNoTracking().Where(c => c.Kind == "Post" && c.Availability == "Available" &&
        c.ExpiresUtc > DateTime.UtcNow && (c.Source == "reddit" || c.Source == "reddit-archive" || c.Source == "youtube" || c.Source == "tiktok" || c.Source == "facebook" || c.Source == "threads" || c.Source == "hackernews") &&
        !db.WorkspaceContentGrants.Any(g => g.ContentId == c.Id) && !db.WorkspaceCollectionItems.Any(i => i.ContentId == c.Id));

    private async Task Owner(Guid actor, Guid workspace, CancellationToken ct)
    {
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == actor && u.Role == "Admin" && !u.Disabled, ct)) throw new BusinessException(403, "Chỉ quản trị viên được duyệt kho dữ liệu cũ.");
        var member = await workspaces.Read(workspace, actor, ct);
        if (member.Role != "Owner" || !await db.Workspaces.AnyAsync(w => w.Id == workspace && w.OwnerUserId == actor, ct))
            throw new BusinessException(403, "Chỉ tiếp nhận kho cũ vào không gian do chính bạn sở hữu.");
    }

    public async Task<object> Preview(Guid actor, Guid workspace, CancellationToken ct)
    {
        await Owner(actor, workspace, ct);
        return new { WorkspaceId = workspace, EligibleRoots = await Eligible().CountAsync(ct),
            Sources = await Eligible().GroupBy(c => c.Source).Select(g => new { Source = g.Key, Roots = g.Count() }).ToArrayAsync(ct),
            Limit = 500, RequiresRightsConfirmation = true };
    }

    public async Task<LegacyContentReviewResult> Import(Guid actor, LegacyContentReviewInput input, CancellationToken ct)
    {
        if (input.OperationId == Guid.Empty || input.WorkspaceId == Guid.Empty || input.ExpectedRoots is < 1 or > 500 || !input.RightsConfirmed ||
            string.IsNullOrWhiteSpace(input.Reason) || input.Reason.Trim().Length is < 10 or > 500 || input.Reason.Any(char.IsControl))
            throw new ArgumentException("Cần xác nhận quyền dữ liệu, số bài từ 1 đến 500 và lý do từ 10 đến 500 ký tự.");
        var hash = Intelligence.Hash(JsonSerializer.Serialize(input with { Reason = input.Reason.Trim() }, Intelligence.Json));
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await db.Database.ExecuteSqlRawAsync("DECLARE @r int; EXEC @r=sp_getapplock @Resource='legacy-content-review',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Legacy review busy',1;", ct);
        await Owner(actor, input.WorkspaceId, ct);
        var previous = await db.WorkspaceLegacyReviews.AsNoTracking().SingleOrDefaultAsync(r => r.Id == input.OperationId, ct);
        if (previous != null)
        {
            if (previous.UserId != actor || previous.WorkspaceId != input.WorkspaceId) throw new BusinessException(404, "Không tìm thấy biên nhận duyệt.");
            if (previous.RequestHash != hash) throw new BusinessException(409, "Mã thao tác đã dùng cho nội dung khác.");
            await tx.CommitAsync(ct); return new(previous.Id, previous.WorkspaceId, previous.ImportedRoots, previous.CreatedUtc, true);
        }
        var posts = await Eligible().OrderBy(c => c.Id).Take(501).ToArrayAsync(ct);
        if (posts.Length != input.ExpectedRoots) throw new BusinessException(409, "Kho dữ liệu đã thay đổi. Hãy xem lại số bài trước khi tiếp nhận.");
        var review = new WorkspaceLegacyReview { Id = input.OperationId, UserId = actor, WorkspaceId = input.WorkspaceId,
            Reason = input.Reason.Trim(), RequestHash = hash, ImportedRoots = posts.Length };
        db.Add(review);
        foreach (var post in posts)
        {
            var external = post.ExternalId.StartsWith("v_", StringComparison.Ordinal) ? post.ExternalId[2..] : post.ExternalId.StartsWith("t3_", StringComparison.Ordinal) ? post.ExternalId[3..] : post.ExternalId;
            var crawlId = await db.CrawlRuns.Where(r => r.Source == post.Source && r.PostExternalId == external)
                .OrderByDescending(r => r.CreatedUtc).Select(r => (Guid?)r.Id).FirstOrDefaultAsync(ct);
            db.WorkspaceCollectionItems.Add(new() { WorkspaceId = input.WorkspaceId, RunId = review.Id, LegacyReviewId = review.Id, ContentId = post.Id,
                UserId = actor, OwnerKey = actor.ToString("N"), CrawlRunId = crawlId, Basis = "LegacyManualReview", ObservationHash = ContentRevisions.Observation(post) });
            db.WorkspaceContentGrants.Add(new() { WorkspaceId = input.WorkspaceId, ContentId = post.Id, Source = post.Source, AdmissionRunId = review.Id });
        }
        db.BusinessAudit.Add(new() { ActorId = actor, Action = "LegacyContentReviewed", Target = review.Id.ToString(), Note = $"workspace={input.WorkspaceId}; roots={posts.Length}" });
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return new(review.Id, review.WorkspaceId, review.ImportedRoots, review.CreatedUtc);
    }
}

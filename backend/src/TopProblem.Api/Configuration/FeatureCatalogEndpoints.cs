using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record FeatureCatalogUpdateInput(
    int ExpectedRevision,
    FeatureModePolicy? ModePolicy = null,
    FeatureCatalogItemOverride[]? Items = null);

public sealed record FeatureCatalogResetInput(int ExpectedRevision);

public static class FeatureCatalogEndpoints
{
    public static void MapFeatureCatalogEndpoints(this WebApplication app)
    {
        app.MapGet("/api/feature-catalog", (FeatureCatalogService service, CancellationToken ct) =>
            service.ReadPublicAsync(ct));

        app.MapGet("/api/admin/feature-catalog", (HttpContext c, FeatureCatalogService service, CancellationToken ct) =>
            service.ReadAdminAsync(BusinessEndpoints.UserId(c), ct));

        app.MapPut("/api/admin/feature-catalog", (HttpContext c, FeatureCatalogUpdateInput input, FeatureCatalogService service, CancellationToken ct) =>
            service.SaveAsync(BusinessEndpoints.UserId(c), input, ct));

        app.MapPost("/api/admin/feature-catalog/rollback", (HttpContext c, SystemConfigRollback input, FeatureCatalogService service, CancellationToken ct) =>
            service.RollbackAsync(BusinessEndpoints.UserId(c), input, ct));

        app.MapPost("/api/admin/feature-catalog/reset", (HttpContext c, FeatureCatalogResetInput input, FeatureCatalogService service, CancellationToken ct) =>
            service.ResetAsync(BusinessEndpoints.UserId(c), input, ct));
    }

    public static object FormatPublicPayload(FeatureCatalogSnapshot snap) => new
    {
        snap.Revision,
        snap.Hash,
        snap.Document.ModePolicy,
        Sections = FeatureCatalog.Sections,
        snap.Document.Items,
        Summary = FeatureCatalog.BuildSummary(snap.Document)
    };
}

public sealed class FeatureCatalogService(
    ProblemDbContext db,
    FeatureCatalogPolicies policies)
{
    public async Task RequireAdminAsync(Guid actor, CancellationToken ct)
    {
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == actor && u.Role == "Admin" && !u.Disabled, ct))
            throw new BusinessException(403, "Chỉ quản trị viên đang hoạt động được phân loại và bật/tắt tính năng giao diện.");
    }

    public async Task<object> ReadPublicAsync(CancellationToken ct)
    {
        var snap = await policies.ReadAsync(ct);
        return FeatureCatalogEndpoints.FormatPublicPayload(snap);
    }

    public async Task<object> ReadAdminAsync(Guid actor, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        policies.Invalidate();
        var snap = await policies.ReadAsync(ct);
        var history = await db.Set<SystemConfigRevision>().AsNoTracking()
            .Where(r => r.Kind == FeatureCatalogPolicies.Kind)
            .OrderByDescending(r => r.Revision).Take(50)
            .Select(r => (object)new { r.Revision, r.State, r.CreatedUtc, Actor = r.ActorId, r.Hash, r.RestoredFrom })
            .ToArrayAsync(ct);

        return new
        {
            Kind = FeatureCatalogPolicies.Kind,
            snap.Revision,
            snap.Hash,
            snap.Document.ModePolicy,
            Sections = FeatureCatalog.Sections,
            snap.Document.Items,
            Summary = FeatureCatalog.BuildSummary(snap.Document),
            History = history
        };
    }

    public async Task<object> SaveAsync(Guid actor, FeatureCatalogUpdateInput input, CancellationToken ct)
    {
        if (input == null) throw new ArgumentException("Thiếu dữ liệu cập nhật danh mục tính năng.");
        if (input.ModePolicy == null && (input.Items == null || input.Items.Length == 0))
            throw new ArgumentException("Cần cung cấp chế độ mặc định hoặc ít nhất một tính năng cần cập nhật.");

        await RequireAdminAsync(actor, ct);
        var current = await policies.ReadAsync(ct);

        var baseOverrides = current.Document.Items
            .ToDictionary(i => i.Key, i => new FeatureCatalogItemOverride(i.Key, i.Tier, i.Enabled, i.Order), StringComparer.Ordinal);

        if (input.Items != null)
        {
            if (input.Items.Length > 100)
                throw new ArgumentException("Số lượng mục cập nhật vượt quá giới hạn cho phép.");

            // Validate incoming overrides strictly first before merging onto current state
            _ = FeatureCatalog.MergeWithDefaults(input.ModePolicy ?? current.Document.ModePolicy, input.Items, strictValidation: true);
            foreach (var ov in input.Items)
            {
                baseOverrides[ov.Key.Trim()] = ov;
            }
        }

        var nextDoc = FeatureCatalog.MergeWithDefaults(
            input.ModePolicy ?? current.Document.ModePolicy,
            baseOverrides.Values,
            strictValidation: true);

        var rev = await AppendPublishedAsync(actor, input.ExpectedRevision, nextDoc, null, "FeatureCatalogPublished", ct);
        policies.Invalidate();
        var fresh = await policies.ReadAsync(ct);
        return new
        {
            rev.Revision,
            rev.State,
            rev.Hash,
            rev.RestoredFrom,
            fresh.Document.ModePolicy,
            fresh.Document.Items,
            Summary = FeatureCatalog.BuildSummary(fresh.Document)
        };
    }

    public async Task<object> RollbackAsync(Guid actor, SystemConfigRollback input, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var prev = await db.Set<SystemConfigRevision>().AsNoTracking()
            .SingleOrDefaultAsync(r => r.Kind == FeatureCatalogPolicies.Kind && r.Revision == input.TargetRevision && r.State == "Published", ct)
            ?? throw new BusinessException(404, "Không tìm thấy phiên bản phân loại tính năng đã xuất bản.");
        var decoded = FeatureCatalogPolicies.Decode(prev);
        var rev = await AppendPublishedAsync(actor, input.ExpectedRevision, decoded, input.TargetRevision, "FeatureCatalogRolledBack", ct);
        policies.Invalidate();
        var fresh = await policies.ReadAsync(ct);
        return new
        {
            rev.Revision,
            rev.State,
            rev.Hash,
            rev.RestoredFrom,
            fresh.Document.ModePolicy,
            fresh.Document.Items,
            Summary = FeatureCatalog.BuildSummary(fresh.Document)
        };
    }

    public async Task<object> ResetAsync(Guid actor, FeatureCatalogResetInput input, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var rev = await AppendPublishedAsync(actor, input.ExpectedRevision, FeatureCatalog.Default, null, "FeatureCatalogReset", ct);
        policies.Invalidate();
        var fresh = await policies.ReadAsync(ct);
        return new
        {
            rev.Revision,
            rev.State,
            rev.Hash,
            rev.RestoredFrom,
            fresh.Document.ModePolicy,
            fresh.Document.Items,
            Summary = FeatureCatalog.BuildSummary(fresh.Document)
        };
    }

    private async Task<SystemConfigRevision> AppendPublishedAsync(
        Guid actor,
        int expectedRevision,
        FeatureCatalogDocument doc,
        int? restoredFrom,
        string auditAction,
        CancellationToken ct)
    {
        if (expectedRevision < 0) throw new ArgumentException("Phiên bản dự kiến không hợp lệ.");
        var json = JsonSerializer.Serialize(FeatureCatalog.ToStoredState(doc), Intelligence.Json);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var resource = "system-config:" + FeatureCatalogPolicies.Kind;
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Feature catalog busy',1;", ct);
        await RequireAdminAsync(actor, ct);

        var pointer = await db.Set<SystemConfigPointer>().SingleOrDefaultAsync(p => p.Kind == FeatureCatalogPolicies.Kind, ct);
        if (pointer != null) await db.Entry(pointer).ReloadAsync(ct);
        if ((pointer?.Revision ?? 0) != expectedRevision)
            throw new BusinessException(409, "Danh mục phân loại tính năng đã thay đổi ở phiên khác. Hãy tải lại trước khi lưu.");

        var nextRev = (await db.Set<SystemConfigRevision>()
            .Where(r => r.Kind == FeatureCatalogPolicies.Kind)
            .MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1;

        var revision = new SystemConfigRevision
        {
            Kind = FeatureCatalogPolicies.Kind,
            Revision = nextRev,
            ValuesJson = json,
            Hash = EvidencePolicies.Hash(FeatureCatalogPolicies.Kind, json),
            State = "Published",
            ActorId = actor,
            RestoredFrom = restoredFrom
        };
        db.Add(revision);
        await db.SaveChangesAsync(ct);

        if (pointer == null)
            db.Add(new SystemConfigPointer { Kind = FeatureCatalogPolicies.Kind, Revision = nextRev });
        else
            pointer.Revision = nextRev;

        var summary = FeatureCatalog.BuildSummary(doc);
        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actor,
            Action = auditAction,
            Target = FeatureCatalogPolicies.Kind,
            Note = $"revision={nextRev}; defaultMode={doc.ModePolicy.DefaultMode}; core={summary.CoreCount}; advanced={summary.AdvancedCount}; disabled={summary.DisabledCount}"
        });

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return revision;
    }
}

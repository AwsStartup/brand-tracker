using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

// KW-06 deliberately keeps one query/source. KW-07 adds multi-query observations and deduplication.
public static class BrandCollectionSnapshots
{
    public const string Version = "brand-collection-single-query-v1";
    public static LiveResearchRequest Normalize(LiveResearchRequest request)
    {
        if (request?.Identity is not {} selection) return LiveResearchService.Validate(request!);
        if (selection.BrandId == Guid.Empty || selection.ProfileRevision < 1 || selection.QueryIndex is < 0 or > 9)
            throw new ArgumentException("Chọn thương hiệu, phiên bản hồ sơ đã lưu và chỉ số truy vấn từ 0–9.");
        if (request.Focus != null || request.SearchQuery != null || request.SeedUrls is { Length: > 0 } && request.CollectionMode != "urls")
            throw new ArgumentException("Lượt dùng hồ sơ nhận diện không nhận Focus, SearchQuery hoặc URL bổ sung. Phạm vi do server chụp từ hồ sơ đã duyệt.");
        // Reuse existing limits/capability normalization; the temporary focus is never persisted.
        return LiveResearchService.Validate(request with { Focus = "Brand identity" }) with { Focus = null };
    }
    public static string InputHash(LiveResearchRequest request) => Intelligence.Hash(JsonSerializer.Serialize(
        request.Identity == null ? request : request with { Focus = null }, Intelligence.Json));

    public static async Task EnsureOwner(ProblemDbContext db, BrandIdentityRunSelection selection, Guid? user, CancellationToken ct)
    {
        if (user == null) throw new BusinessException(401, "Vui lòng đăng nhập để dùng hồ sơ nhận diện.");
        // Acquire before any serializable brand read: CRM writers hold this lock before updating the brand.
        var resource = "crm-owner:" + user.Value.ToString("N");
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Identity capture busy',1;", ct);
        if (user == null || !await db.BusinessUsers.AnyAsync(u => u.Id == user && !u.Disabled, ct))
            throw new BusinessException(401, "Vui lòng đăng nhập để dùng hồ sơ nhận diện.");
        if (!await db.Set<CrmBrand>().AnyAsync(b => b.Id == selection.BrandId && b.UserId == user, ct))
            throw new BusinessException(404, "Không tìm thấy thương hiệu này.");
    }
    public static BrandCollectionPlan Compile(BrandIdentityDefinition definition, LiveResearchRequest request, DateTime now)
    {
        var selection = request.Identity ?? throw new ArgumentException("Missing identity selection.");
        if (selection.BrandId == Guid.Empty || selection.ProfileRevision < 1 || selection.QueryIndex is < 0 or > 9)
            throw new ArgumentException("Invalid stored identity selection.");
        var validated = BrandIdentityRules.Validate(definition);
        if (validated.ReviewStatus != "Approved") throw new BusinessException(409, "Lưu và duyệt hồ sơ nhận diện trước khi tạo lượt thu thập.");
        var seeds = BrandIdentityRules.QuerySeeds(validated);
        if (selection.QueryIndex >= seeds.Length) throw new ArgumentException("Truy vấn đã chọn không tồn tại hoặc chưa đủ ngữ cảnh/duyệt. Hãy xem lại bản xem trước.");
        var seed = seeds[selection.QueryIndex];
        var queries = request.Platforms.Select(p => new BrandCollectionQuery(p, seed.Query, seed.Origin,
            request.Sorts?.GetValueOrDefault(p) ?? "relevance", request.TimeRanges?.GetValueOrDefault(p) ?? "all")).ToArray();
        return new(Version, selection.BrandId, selection.ProfileRevision,
            Intelligence.Hash(JsonSerializer.Serialize(validated, Intelligence.Json)), validated, queries, request.SearchLimit, request.PostsPerPlatform, now);
    }
    // Must execute inside the live submission transaction. Lock order: business-usage then crm-owner.
    public static async Task<BrandCollectionSnapshot> Capture(ProblemDbContext db, LiveResearchRequest request, Guid user, Guid runId, CancellationToken ct)
    {
        var selection = request.Identity!;
        await EnsureOwner(db, selection, user, ct);
        var profile = await db.Set<BrandIdentityProfile>().AsNoTracking().SingleOrDefaultAsync(p => p.Id == selection.BrandId && p.UserId == user, ct);
        if (profile == null || profile.Revision != selection.ProfileRevision)
            throw new BusinessException(409, "Hồ sơ nhận diện đã thay đổi hoặc chưa được lưu. Hãy tải lại và xem trước truy vấn.");
        var historical = await db.Set<BrandIdentityVersion>().AsNoTracking().SingleOrDefaultAsync(v => v.BrandId == profile.Id && v.UserId == user && v.Revision == profile.Revision, ct);
        if (historical == null || historical.DefinitionJson != profile.DefinitionJson || historical.DefinitionHash != profile.DefinitionHash)
            throw new BusinessException(409, "Phiên bản hồ sơ không nhất quán. Chưa tạo lượt thu thập.");
        var definition = JsonSerializer.Deserialize<BrandIdentityDefinition>(historical.DefinitionJson, Intelligence.Json)!;
        var plan = Compile(definition, request, DateTime.UtcNow);
        if (plan.DefinitionHash != historical.DefinitionHash) throw new BusinessException(409, "Hash hồ sơ không nhất quán.");
        var json = JsonSerializer.Serialize(plan, Intelligence.Json);
        if (json.Length > 131072) throw new ArgumentException("Snapshot nhận diện quá lớn.");
        return new() { Id = runId, OwnerKey = user.ToString("N"), UserId = user, BrandId = profile.Id,
            ProfileRevision = profile.Revision, SnapshotJson = json, SnapshotHash = Intelligence.Hash(json), CreatedUtc = plan.CapturedUtc };
    }
    // Reads the captured history version only; never the current profile. Invalid receipts fail closed.
    public static async Task<BrandCollectionPlan?> Load(ProblemDbContext db, LiveResearchRun run, LiveResearchRequest request, CancellationToken ct)
    {
        var row = await db.Set<BrandCollectionSnapshot>().AsNoTracking().SingleOrDefaultAsync(x => x.Id == run.Id, ct);
        if (request.Identity == null) {
            if (row != null) throw Invalid();
            return null;
        }
        try {
            if (row == null || run.UserId != row.UserId || run.OwnerKey != row.OwnerKey || row.OwnerKey != row.UserId.ToString("N") ||
                row.BrandId != request.Identity.BrandId || row.ProfileRevision != request.Identity.ProfileRevision ||
                row.SnapshotHash != Intelligence.Hash(row.SnapshotJson) || run.RequestHash != InputHash(request) ||
                request.SearchQuery != null || request.SeedUrls is { Length: > 0 } && request.CollectionMode != "urls") throw Invalid();
            var plan = JsonSerializer.Deserialize<BrandCollectionPlan>(row.SnapshotJson, Intelligence.Json) ?? throw Invalid();
            if (plan.Version != Version || plan.BrandId != row.BrandId || plan.ProfileRevision != row.ProfileRevision ||
                plan.CapturedUtc != row.CreatedUtc || request.Focus != plan.Definition.CanonicalName) throw Invalid();
            var historical = await db.Set<BrandIdentityVersion>().AsNoTracking().SingleOrDefaultAsync(v => v.BrandId == row.BrandId && v.UserId == row.UserId && v.Revision == row.ProfileRevision, ct);
            if (historical == null || historical.DefinitionHash != plan.DefinitionHash ||
                historical.DefinitionJson != JsonSerializer.Serialize(plan.Definition, Intelligence.Json)) throw Invalid();
            var expected = Compile(plan.Definition, LiveResearchService.Validate(request), plan.CapturedUtc);
            if (JsonSerializer.Serialize(expected, Intelligence.Json) != row.SnapshotJson) throw Invalid();
            return plan;
        }
        catch (Exception e) when (e is JsonException or ArgumentException or NullReferenceException or BusinessException) { throw Invalid(); }
    }
    public static BusinessException Invalid() => new(409, "Snapshot lượt thu thập thiếu hoặc không hợp lệ. Hãy tạo lượt mới.");
}

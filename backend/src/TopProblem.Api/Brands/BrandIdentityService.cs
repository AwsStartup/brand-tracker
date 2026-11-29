using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class BrandIdentityService(ProblemDbContext db, LiveResearchOptions live, ConversationSourceOptions sources, RedditOptions reddit)
{
    private static BusinessException Missing() => new(404, "Không tìm thấy thương hiệu này.");
    private static BusinessException Stale() => new(409, "Hồ sơ nhận diện đã thay đổi. Giữ bản nháp và tải phiên bản mới trước khi lưu.");
    private async Task<(CrmBrand Brand, Guid DataOwnerId, CrmService.ActorScope Scope)> BrandWithScope(Guid id, Guid actor, CancellationToken ct)
    {
        var scope = await new CrmService(db).ResolveScope(actor, ct);
        if (!scope.AllowsBrand(id)) throw Missing();
        var brand = await db.Set<CrmBrand>().AsNoTracking().SingleOrDefaultAsync(x => x.Id == id && x.UserId == scope.DataOwnerId, ct) ?? throw Missing();
        return (brand, scope.DataOwnerId, scope);
    }
    private static BrandIdentityDefinition Definition(string json) => JsonSerializer.Deserialize<BrandIdentityDefinition>(json, Intelligence.Json) ?? throw new InvalidOperationException("Invalid identity snapshot.");
    private static BrandIdentityView View(CrmBrand brand, BrandIdentityProfile? row) => new(brand.Id, brand.Name,
        row == null ? new() { CanonicalName = brand.Name } : Definition(row.DefinitionJson), row?.Revision ?? 0, row?.CreatedUtc, row?.UpdatedUtc, row?.ReviewedUtc);

    public async Task<BrandIdentityView> Read(Guid id, Guid user, CancellationToken ct)
    {
        var (brand, dataOwner, _) = await BrandWithScope(id, user, ct);
        var row = await db.Set<BrandIdentityProfile>().AsNoTracking().SingleOrDefaultAsync(x => x.Id == id && x.UserId == dataOwner, ct);
        return View(brand, row);
    }
    public async Task<BrandIdentityView> Save(Guid id, Guid user, BrandIdentityInput input, CancellationToken ct)
    {
        var preScope = await new CrmService(db).ResolveScope(user, ct);
        if (!preScope.Has(WorkspacePermissions.BrandsIdentity))
            throw new BusinessException(403, "Tài khoản thành viên của bạn chưa được cấp quyền chỉnh sửa hồ sơ nhận diện thương hiệu.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            var resource = "crm-owner:" + preScope.DataOwnerId.ToString("N");
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Identity request busy',1;", ct);
            if (!await db.BusinessUsers.AnyAsync(x => x.Id == user && !x.Disabled, ct)) throw new BusinessException(401, "Vui lòng đăng nhập để tiếp tục.");
            var (brand, dataOwner, _) = await BrandWithScope(id, user, ct);
            if (input == null || input.Revision < 0) throw new ArgumentException("Phiên bản hồ sơ không hợp lệ.");
            var definition = BrandIdentityRules.Validate(input.Definition);
            var json = JsonSerializer.Serialize(definition, Intelligence.Json);
            if (json.Length > 65536) throw new ArgumentException("Hồ sơ nhận diện quá lớn.");
            var row = await db.Set<BrandIdentityProfile>().SingleOrDefaultAsync(x => x.Id == id && x.UserId == dataOwner, ct);
            if (row != null && row.DefinitionJson == json) { await tx.CommitAsync(ct); return View(brand, row); }
            if (input.Revision != (row?.Revision ?? 0)) throw Stale();
            var now = DateTime.UtcNow;
            if (row == null) { row = new() { Id = id, UserId = dataOwner, CreatedUtc = now }; db.Add(row); }
            else row.Revision++;
            row.DefinitionJson = json; row.DefinitionHash = Intelligence.Hash(json); row.UpdatedUtc = now;
            row.ReviewedUtc = definition.ReviewStatus == "Approved" ? now : null;
            db.Add(new BrandIdentityVersion { UserId = dataOwner, BrandId = id, Revision = row.Revision, DefinitionJson = json, DefinitionHash = row.DefinitionHash, CreatedUtc = now });
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
            return View(brand, row);
        }
        catch (DbUpdateException) { db.ChangeTracker.Clear(); throw Stale(); }
        catch { db.ChangeTracker.Clear(); throw; }
    }
    public async Task<BrandIdentityHistory[]> History(Guid id, Guid user, CancellationToken ct)
    {
        var (_, dataOwner, _) = await BrandWithScope(id, user, ct);
        var rows = await db.Set<BrandIdentityVersion>().AsNoTracking().Where(x => x.UserId == dataOwner && x.BrandId == id)
            .OrderByDescending(x => x.Revision).Take(50).ToArrayAsync(ct);
        var actor = await db.BusinessUsers.Where(x => x.Id == dataOwner).Select(x => x.Name).SingleAsync(ct);
        return rows.Select(x => new BrandIdentityHistory(x.Revision, Definition(x.DefinitionJson).ReviewStatus, x.CreatedUtc, actor)).ToArray();
    }
    private async Task<BrandIdentityView> Sample(Guid id, Guid user, BrandIdentityDefinition? draft, int? expected, CancellationToken ct)
    {
        var saved = await Read(id, user, ct);
        if (expected.HasValue && expected != saved.Revision) throw Stale();
        return saved with { Definition = BrandIdentityRules.Validate(draft ?? saved.Definition) };
    }
    public async Task<BrandIdentityPreview> Preview(Guid id, Guid user, BrandIdentityPreviewInput input, CancellationToken ct)
    {
        var (_, dataOwner, _) = await BrandWithScope(id, user, ct);
        var profile = await Sample(id, user, input.Draft, input.ExpectedRevision, ct);
        var others = await db.Set<CrmBrand>().AsNoTracking().Where(x => x.UserId == dataOwner && x.Id != id).Select(x => x.Name).ToArrayAsync(ct);
        var result = BrandIdentityRules.Match(profile.Definition, input.Text, input.Url, input.ParentText, input.ParentUrl, others);
        return new(id, profile.Revision, input.Draft != null, result, Warnings(profile, input.Draft != null));
    }
    public async Task<BrandIdentityQueryPreview> Queries(Guid id, Guid user, BrandIdentityQueryInput input, CancellationToken ct)
    {
        var profile = await Sample(id, user, input.Draft, input.ExpectedRevision, ct);
        var platforms = input.Platforms ?? ["facebook", "tiktok", "youtube"];
        if (platforms.Length is < 1 or > 5 || platforms.Any(p => p == null || !SocialSearch.Platforms.Contains(p)) || input.MaxQueriesPerPlatform is < 1 or > 10)
            throw new ArgumentException("Chọn 1–5 nguồn hợp lệ và 1–10 truy vấn mỗi nguồn.");
        platforms = platforms.Distinct(StringComparer.Ordinal).ToArray();
        if (input.Sorts?.Any(x => !platforms.Contains(x.Key) || !NativeSearchSpec.Supports(x.Key, x.Value)) == true ||
            input.TimeRanges?.Any(x => !platforms.Contains(x.Key) || !NativeSearchSpec.SupportsTime(x.Key, x.Value)) == true)
            throw new ArgumentException("Nguồn không hỗ trợ cách xếp hạng hoặc thời gian đã chọn.");
        var seeds = BrandIdentityRules.QuerySeeds(profile.Definition);
        var warnings = Warnings(profile, input.Draft != null).ToList();
        warnings.Add("Chỉ xem trước truy vấn. Chưa chạy nguồn, chưa tạo snapshot/job hoặc tính lượt.");
        if (profile.Definition.Aliases.Any(a => a.Status == "Candidate")) warnings.Add("Tên ứng viên chưa được dùng làm truy vấn.");
        if (seeds.Length == 0) warnings.Add("Chưa có truy vấn đủ ngữ cảnh; bổ sung tên đầy đủ hoặc context.");
        var queries = platforms.SelectMany(platform => seeds.Take(input.MaxQueriesPerPlatform).Select(seed => new BrandIdentityQuery(platform, seed.Query, seed.Origin,
            input.Sorts?.GetValueOrDefault(platform) ?? "relevance", input.TimeRanges?.GetValueOrDefault(platform) ?? "all",
            live.Enabled && (platform == "reddit" ? reddit.IsConfigured : sources.IsEnabled(platform)), Setup(platform)))).ToArray();
        return new(id, profile.Revision, profile.Definition.ReviewStatus, "brand-identity-preview-v1", false, queries, warnings.ToArray(), Math.Max(0, seeds.Length - input.MaxQueriesPerPlatform));
    }
    private string Setup(string platform) => !live.Enabled ? "LiveDisabled" : platform == "reddit" ? reddit.IsConfigured ? "ApiConfigured" : "ApiNotConfigured" :
        !File.Exists(live.BrowserScript) ? "ScriptMissing" : File.Exists(live.SessionPath(platform)) ? "SessionPresentUnverified" : platform is "facebook" or "threads" or "tiktok" ? "SessionMissing" : "AnonymousUnverified";
    private static string[] Warnings(BrandIdentityView p, bool draft) =>
        (draft ? new[] { "Đang kiểm tra bản nháp trong bộ nhớ, chưa lưu." } : Array.Empty<string>())
        .Concat(p.Definition.ReviewStatus == "Approved" ? [] : new[] { "Hồ sơ chưa duyệt. Kết quả mẫu không tự duyệt cấu hình hoặc tên ứng viên." })
        .Append("Chỉ nhận diện đối tượng trong mẫu, không xác minh khách hàng, cảm xúc hoặc độ phủ mạng xã hội.").ToArray();
}

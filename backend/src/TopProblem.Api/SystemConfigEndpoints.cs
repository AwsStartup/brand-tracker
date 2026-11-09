using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record SystemConfigInput(int ExpectedRevision, Dictionary<string, JsonElement> Values);
public sealed record SystemConfigRollback(int ExpectedRevision, int TargetRevision);
public sealed record ConfigField(string Key, string Label, string Type, object Value, string Help = "", int? Min = null, int? Max = null, object[]? Options = null, double? Step = null);
public sealed record ConfigGroup(string Kind, string Title, string Description, string ApplyMode, string Status, int Revision, string Hash, ConfigField[] Fields, object[] History);

public static class SystemConfigEndpoints
{
    public static void MapSystemConfigEndpoints(this WebApplication app)
    {
        app.MapGet("/api/config/evidence", (EvidencePolicies policies, CancellationToken ct) => policies.Read(ct));
        app.MapGet("/api/admin/collection/health", async (HttpContext c, SystemConfigService service, ISourceGovernor governor, ProblemDbContext db, CancellationToken ct) => {
            await service.RequireAdmin(BusinessEndpoints.UserId(c), ct);
            var rows = await governor.ReadAsync(ct);
            return new { ServerUtc = DateTime.UtcNow, Rows = rows,
                PolicyRevision = await db.Set<SystemConfigPointer>().Where(p => p.Kind == "collection").Select(p => (int?)p.Revision).SingleOrDefaultAsync(ct) ?? 0 };
        });
        app.MapGet("/api/admin/system-config", (HttpContext c, SystemConfigService service, CancellationToken ct) => service.List(BusinessEndpoints.UserId(c), ct));
        app.MapGet("/api/admin/collection/recovery", async (HttpContext c, SystemConfigService service, ProblemDbContext db, CancellationToken ct) => {
            await service.RequireAdmin(BusinessEndpoints.UserId(c), ct);
            return await CrawlRecoveryPolicies.OperationsAsync(db, ct);
        });
        app.MapPost("/api/admin/system-config/{kind}/validate", async (string kind, SystemConfigInput input, HttpContext c, SystemConfigService service, CancellationToken ct) =>
        { await service.RequireAdmin(BusinessEndpoints.UserId(c), ct); return new { Valid = true, Values = SystemConfigService.Normalize(kind, input.Values) }; });
        app.MapPost("/api/admin/system-config/{kind}/draft", (string kind, SystemConfigInput input, HttpContext c, SystemConfigService service, CancellationToken ct) =>
            service.Save(BusinessEndpoints.UserId(c), kind, input, false, ct));
        app.MapPost("/api/admin/system-config/{kind}/publish", (string kind, SystemConfigInput input, HttpContext c, SystemConfigService service, CancellationToken ct) =>
            service.Save(BusinessEndpoints.UserId(c), kind, input, true, ct));
        app.MapPost("/api/admin/system-config/{kind}/rollback", (string kind, SystemConfigRollback input, HttpContext c, SystemConfigService service, CancellationToken ct) =>
            service.Rollback(BusinessEndpoints.UserId(c), kind, input, ct));
    }
}

public sealed class SystemConfigService(ProblemDbContext db, EvidencePolicies policies, IntelligenceConfigurationService? intelligence = null)
{
    public async Task RequireAdmin(Guid actor, CancellationToken ct)
    {
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == actor && u.Role == "Admin" && !u.Disabled, ct))
            throw new BusinessException(403, "Chỉ quản trị viên đang hoạt động được cấu hình hệ thống.");
    }

    public async Task<object> List(Guid actor, CancellationToken ct)
    {
        await RequireAdmin(actor, ct); var policy = await policies.Read(ct);
        var history = await db.Set<SystemConfigRevision>().AsNoTracking().OrderByDescending(r => r.CreatedUtc).ThenByDescending(r => r.Revision).Take(100).ToArrayAsync(ct);
        var pointers = await db.Set<SystemConfigPointer>().AsNoTracking().ToDictionaryAsync(p => p.Kind, p => p.Revision, ct);
        object[] History(string kind) => history.Where(r => r.Kind == kind).Select(r => (object)new { r.Revision, r.CreatedUtc, Actor = r.ActorId, r.State, r.Hash, r.RestoredFrom }).ToArray();
        var collection = await SourceGovernor.PolicyAsync(db, ct);
        var recovery = await CrawlRecoveryPolicies.ReadAsync(db, ct);
        var groups = new List<ConfigGroup> {
            new("recovery", "Khôi phục thu thập", "Áp dụng cho phiên mới hoặc được tiếp tục thủ công. Phiên đang chạy / hẹn lại giữ chính sách đã chốt, hạn mức và dữ liệu đã lưu. Không tự vượt yêu cầu đăng nhập hay xác minh.", "NextOperation", "Available", recovery.Revision, EvidencePolicies.Hash("recovery", JsonSerializer.Serialize(recovery.Policy, Intelligence.Json)), [
                new("maxAutomaticAttempts", "Lần tự tiếp tục tối đa", "number", recovery.Policy.MaxAutomaticAttempts, "0 tắt tự tiếp tục cho phiên mới; không hủy phiên đang chạy hoặc đã hẹn lại.", 0, 5),
                new("windowMinutes", "Thời hạn khôi phục (phút)", "number", recovery.Policy.WindowMinutes, "Tính từ lúc bắt đầu chu kỳ; không kéo dài hạn của phiên cũ.", 15, 1440),
                new("maintenanceBatchSize", "Phiên xét mỗi lượt", "number", recovery.Policy.MaintenanceBatchSize, "Giới hạn ứng viên mỗi lượt bảo trì; không tăng tốc độ request hoặc hạn mức nguồn.", 1, 50)], History("recovery")),
            new("collection", "Điều phối thu thập", "Bộ tìm kiếm trình duyệt và tải bài dùng chung trạng thái SQL theo nguồn. Thay đổi áp dụng cho tác vụ mới; thời gian tạm nghỉ đã ghi không bị rút ngắn. API Reddit giữ bộ giới hạn riêng.", "NextOperation", "Available", pointers.GetValueOrDefault("collection"), EvidencePolicies.Hash("collection", JsonSerializer.Serialize(collection, Intelligence.Json)), [
                new("requestsPerMinute", "Lượt qua bộ điều phối mỗi phút", "number", collection.RequestsPerMinute, "Một tìm kiếm trình duyệt là một lượt. Mỗi lần tải HTTP là một lượt. Không phải tổng request mạng xã hội.", 1, 30),
                new("rateLimitCooldownSeconds", "Tạm nghỉ khi bị giới hạn (giây)", "number", collection.RateLimitCooldownSeconds, "Giữ thời gian dài hơn nếu nền tảng gửi Retry-After.", 30, 86400),
                new("accessDeniedCooldownSeconds", "Tạm nghỉ khi bị từ chối / yêu cầu đăng nhập (giây)", "number", collection.AccessDeniedCooldownSeconds, "Cần kiểm tra quyền truy cập hoặc phiên trước khi thử lại.", 30, 86400),
                new("challengeCooldownSeconds", "Tạm nghỉ khi cần xác minh (giây)", "number", collection.ChallengeCooldownSeconds, "Không tự động vượt yêu cầu xác minh.", 60, 86400)], History("collection")),
            new("graph", "Đồ thị bằng chứng", "Giới hạn và chuyển động cho lần mở đồ thị tiếp theo; người dùng có thể chọn 2D và giảm chuyển động.", "NextOperation", "Available", pointers.GetValueOrDefault("graph"), policy.GraphHash, [
                new("maxPrimaryNodes", "Số điểm chính mặc định", "number", policy.Graph.MaxPrimaryNodes, "Điểm ngữ cảnh được tính riêng; trần kỹ thuật vẫn là 160.", 10, 160),
                new("defaultDimension", "Không gian mặc định", "select", policy.Graph.DefaultDimension, Options: [new{value="3d",label="3D"},new{value="2d",label="2D"}]),
                new("motion", "Chuyển động mặc định", "select", policy.Graph.Motion, "Mặc định tôn trọng cài đặt hệ thống.", Options: [new{value="system",label="Theo hệ thống"},new{value="reduced",label="Giảm chuyển động"}]),
                new("particles", "Điểm chuyển động trên liên kết", "boolean", policy.Graph.Particles, "Chỉ khi chuyển động được bật; không hàm ý dữ liệu đang cập nhật trực tiếp.")], History("graph")),
            new("review", "Sàng lọc trước AI", "Giới hạn cho bản chốt bằng chứng mới; các bản đã chốt giữ nguyên chính sách gốc.", "NextOperation", "Available", pointers.GetValueOrDefault("review"), policy.ReviewHash, [
                new("maxAnchors", "Bằng chứng được chọn tối đa", "number", policy.Review.MaxAnchors, "Chỉ bình luận đã duyệt và đúng thương hiệu.", 1, 160),
                new("snapshotMinutes", "Hiệu lực bản chốt (phút)", "number", policy.Review.SnapshotMinutes, "Đổi nội dung hoặc nhãn duyệt sẽ làm bản chốt cũ hết hiệu lực sớm.", 5, 60),
                new("maxParentDepth", "Độ sâu ngữ cảnh cha", "number", policy.Review.MaxParentDepth, "Ngữ cảnh được đánh dấu riêng, không phải bình luận đã chọn.", 1, 12)], History("review"))
        };
        groups.AddRange(new[] {
            new ConfigGroup("quality", "Quy tắc & hiệu chỉnh nhãn", "Đang dùng comment-quality-v2-vi-social chưa được kiểm định. Chỉnh trọng số cần bộ đánh giá tiếng Việt và phiên bản thuật toán.", "Planned", "Planned",0,"",[],[]),
            new ConfigGroup("sources", "Nguồn thu thập & phiên đăng nhập", "Công cụ thu thập được cấu hình khi khởi động. Phiên nguồn được quản lý bằng quy trình riêng, không nhập bí mật tại đây.", "Restart", "ReadOnly",0,"",[],[]),
            new ConfigGroup("providers", "Kết nối AI", "Cấu hình nhà cung cấp hiện cần khởi động lại. Có nhật ký AI riêng; không lưu API key trong biểu mẫu này.", "Restart", "ReadOnly",0,"",[],[]),
            new ConfigGroup("products", "Gói sản phẩm", "Quản lý giá, hạn mức và ưu đãi tại trang Gói dịch vụ; không ghi đè hợp đồng đã mua.", "Planned", "Planned",0,"",[],[]),
            new ConfigGroup("delivery", "Email & triển khai", "Có trang Email thông báo riêng. Thông số hạ tầng, SMTP và quyền AWS thuộc cấu hình triển khai.", "Restart", "ReadOnly",0,"",[],[])
        });
        var quality = QualityPolicies.Decode(await new QualityPolicies(db).PublishedAsync(ct));
        groups[groups.FindIndex(g => g.Kind == "quality")] = QualityPolicyConfiguration.Group(quality, History("quality"));
        if (intelligence != null) groups[groups.FindIndex(g => g.Kind == "providers")] = await intelligence.Group(actor, ct);
        return new { Groups = groups };
    }

    // Strict allowlist and canonical serialization keep policy hashes stable across input key ordering.
    public static string Normalize(string kind, Dictionary<string, JsonElement>? values)
    {
        if (kind == "quality") return QualityPolicyConfiguration.Normalize(values);
        var keys = kind switch { "recovery" => new[]{"maxAutomaticAttempts","windowMinutes","maintenanceBatchSize"}, "collection" => new[]{"requestsPerMinute","rateLimitCooldownSeconds","accessDeniedCooldownSeconds","challengeCooldownSeconds"}, "graph" => new[]{"maxPrimaryNodes","defaultDimension","motion","particles"}, "review" => ["maxAnchors","snapshotMinutes","maxParentDepth"], _ => throw new ArgumentException("Nhóm này chưa hỗ trợ chỉnh trực tiếp.") };
        if (values == null || values.Count != keys.Length || values.Keys.Except(keys, StringComparer.Ordinal).Any()) throw new ArgumentException("Cần đầy đủ trường cấu hình hợp lệ; không nhận trường bổ sung.");
        int Number(string key, int min, int max) => values[key].ValueKind == JsonValueKind.Number && values[key].TryGetInt32(out var v) && v >= min && v <= max ? v : throw new ArgumentException("Giá trị ngoài giới hạn: " + key);
        string Choice(string key, params string[] allowed) => values[key].ValueKind == JsonValueKind.String && allowed.Contains(values[key].GetString(), StringComparer.Ordinal) ? values[key].GetString()! : throw new ArgumentException("Giá trị không hợp lệ: " + key);
        bool Boolean(string key) => values[key].ValueKind is JsonValueKind.True or JsonValueKind.False ? values[key].GetBoolean() : throw new ArgumentException("Cần giá trị bật hoặc tắt: " + key);
        if (kind == "recovery") return JsonSerializer.Serialize(new CrawlRecoveryPolicy(Number("maxAutomaticAttempts", 0, 5), Number("windowMinutes", 15, 1440), Number("maintenanceBatchSize", 1, 50)), Intelligence.Json);
        if (kind == "collection") return JsonSerializer.Serialize(new SourceGovernorPolicy(Number("requestsPerMinute", 1, 30), Number("rateLimitCooldownSeconds", 30, 86400), Number("accessDeniedCooldownSeconds", 30, 86400), Number("challengeCooldownSeconds", 60, 86400)), Intelligence.Json);
        return kind == "graph" ? JsonSerializer.Serialize(new GraphPolicy(Number("maxPrimaryNodes", 10, 160), Choice("defaultDimension", "2d", "3d"), Choice("motion", "system", "reduced"), Boolean("particles")), Intelligence.Json)
            : JsonSerializer.Serialize(new ReviewPolicy(Number("maxAnchors", 1, 160), Number("snapshotMinutes", 5, 60), Number("maxParentDepth", 1, 12)), Intelligence.Json);
    }

    public Task<SystemConfigRevision> Save(Guid actor, string kind, SystemConfigInput input, bool publish, CancellationToken ct) =>
        Append(actor, kind, input.ExpectedRevision, Normalize(kind, input.Values), publish, null, ct);

    public async Task<SystemConfigRevision> Rollback(Guid actor, string kind, SystemConfigRollback input, CancellationToken ct)
    {
        await RequireAdmin(actor, ct);
        var previous = await db.Set<SystemConfigRevision>().AsNoTracking().SingleOrDefaultAsync(r => r.Kind == kind && r.Revision == input.TargetRevision && r.State == "Published", ct)
            ?? throw new BusinessException(404, "Không tìm thấy phiên bản đã xuất bản.");
        var canonical = Normalize(kind, JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(previous.ValuesJson)!);
        return await Append(actor, kind, input.ExpectedRevision, canonical, true, input.TargetRevision, ct);
    }

    private async Task<SystemConfigRevision> Append(Guid actor, string kind, int expected, string json, bool publish, int? restoredFrom, CancellationToken ct)
    {
        if (expected < 0) throw new ArgumentException("Phiên bản không hợp lệ.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var resource = "system-config:" + kind;
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Configuration busy',1;", ct);
        await RequireAdmin(actor, ct);
        var pointer = await db.Set<SystemConfigPointer>().SingleOrDefaultAsync(p => p.Kind == kind, ct);
        if (pointer != null) await db.Entry(pointer).ReloadAsync(ct);
        if ((pointer?.Revision ?? 0) != expected) throw new BusinessException(409, "Cấu hình đã thay đổi. Hãy tải lại trước khi lưu.");
        var revision = new SystemConfigRevision { Kind = kind, Revision = (await db.Set<SystemConfigRevision>().Where(r => r.Kind == kind).MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1,
            ValuesJson = json, Hash = EvidencePolicies.Hash(kind, json), State = publish ? "Published" : "Draft", ActorId = actor, RestoredFrom = restoredFrom };
        db.Add(revision); await db.SaveChangesAsync(ct);
        if (publish) { if (pointer == null) db.Add(new SystemConfigPointer { Kind = kind, Revision = revision.Revision }); else pointer.Revision = revision.Revision; }
        db.BusinessAudit.Add(new BusinessAudit { ActorId = actor, Action = publish ? restoredFrom == null ? "SystemConfigPublished" : "SystemConfigRolledBack" : "SystemConfigDrafted",
            Target = kind, Note = "revision=" + revision.Revision + "; hash=" + revision.Hash });
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); return revision;
    }
}

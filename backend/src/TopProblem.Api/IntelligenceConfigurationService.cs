using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record IntelligenceConfigReceipt(int Revision, string State, string Hash, int? RestoredFrom);

public sealed class IntelligenceConfigurationService(ProblemDbContext db, IntelligenceConfiguration configuration)
{
    private static readonly string[] Keys = ["enabled", "extractionProvider", "extractionModel", "extractionApiKeyMode", "extractionApiKey",
        "embeddingProvider", "embeddingModel", "embeddingApiKeyMode", "embeddingApiKey", "jevEnabled", "jevModel", "jevMinConfidence",
        "jevApiKeyMode", "jevApiKey", "maxContextChars", "maxOutputTokens", "timeoutSeconds"];

    private async Task RequireAdmin(Guid actor, CancellationToken ct)
    {
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == actor && u.Role == "Admin" && !u.Disabled, ct))
            throw new BusinessException(403, "Chỉ quản trị viên đang hoạt động được cấu hình AI.");
    }

    public async Task<ConfigGroup> Group(Guid actor, CancellationToken ct)
    {
        await RequireAdmin(actor, ct);
        var revision = await configuration.Published().SingleOrDefaultAsync(ct);
        var options = configuration.Decode(revision);
        var history = await db.Set<SystemConfigRevision>().AsNoTracking().Where(r => r.Kind == IntelligenceConfiguration.Kind)
            .OrderByDescending(r => r.Revision).Take(100)
            .Select(r => new { r.Revision, r.State, r.CreatedUtc, r.Hash, r.RestoredFrom }).ToArrayAsync(ct);
        object[] providers = [new { value = "OpenAI", label = "OpenAI" }, new { value = "Gemini", label = "Gemini" }, new { value = "Bedrock", label = "AWS Bedrock" }];
        return new("providers", "Kết nối & xử lý AI", "Cấu hình áp dụng cho yêu cầu hoặc tác vụ xử lý mới. Kiểm tra xác nhận định dạng và ngân sách. Khóa API được mã hóa trong kho dữ liệu.",
            "NextOperation", "Available", revision?.Revision ?? 0, revision?.Hash ?? "", [
            new("enabled", "Bật phân tích bằng AI", "boolean", options.Enabled),
            new("extractionProvider", "Nhà cung cấp phân tích", "select", options.Extraction.Provider, Options: providers),
            new("extractionModel", "Mô hình phân tích", "text", options.Extraction.Model, "Nhập mã mô hình do nhà cung cấp cung cấp."),
            new("extractionApiKey", "Khóa API phân tích", "secret", !string.IsNullOrWhiteSpace(options.Extraction.ApiKey)),
            new("embeddingProvider", "Nhà cung cấp vector", "select", options.Embedding.Provider, Options: providers),
            new("embeddingModel", "Mô hình vector", "text", options.Embedding.Model, "Để trống cùng khóa API khi chưa dùng vector bên ngoài."),
            new("embeddingApiKey", "Khóa API vector", "secret", !string.IsNullOrWhiteSpace(options.Embedding.ApiKey)),
            new("maxContextChars", "Ký tự ngữ cảnh tối đa", "number", options.MaxContextChars, "Ngân sách trích xuất cho mỗi bình luận.", 2000, 24000),
            new("maxOutputTokens", "Token trả lời tối đa", "number", options.MaxOutputTokens, "Ngân sách mỗi lượt gọi mô hình.", 500, 8000),
            new("timeoutSeconds", "Thời gian chờ AI (giây)", "number", options.TimeoutSeconds, Min: 5, Max: 180),
            new("jevEnabled", "Dùng bộ phân loại TypeSafe", "boolean", options.Jev.Enabled),
            new("jevModel", "Mô hình TypeSafe", "text", options.Jev.Model),
            new("jevMinConfidence", "Ngưỡng tin cậy TypeSafe", "number", options.Jev.MinConfidence, "Từ 0 đến 1. Kết quả dưới ngưỡng được báo cần kiểm tra.", 0, 1),
            new("jevApiKey", "Khóa API TypeSafe", "secret", !string.IsNullOrWhiteSpace(options.Jev.ApiKey))], history.Cast<object>().ToArray());
    }

    public async Task<object> Validate(Guid actor, SystemConfigInput input, CancellationToken ct)
    {
        await RequireAdmin(actor, ct);
        var revision = await configuration.Published().SingleOrDefaultAsync(ct);
        if (input.ExpectedRevision != (revision?.Revision ?? 0)) throw Conflict();
        var options = Normalize(input.Values, configuration.Decode(revision));
        configuration.Encode(options);
        return new { Valid = true, Configured = options.Ready, VectorConfigured = options.VectorReady };
    }

    public Task<IntelligenceConfigReceipt> Save(Guid actor, SystemConfigInput input, bool publish, CancellationToken ct) =>
        Append(actor, input.ExpectedRevision, input.Values, publish, null, ct);

    public Task<IntelligenceConfigReceipt> Rollback(Guid actor, SystemConfigRollback input, CancellationToken ct) =>
        Append(actor, input.ExpectedRevision, null, true, input.TargetRevision, ct);

    private async Task<IntelligenceConfigReceipt> Append(Guid actor, int expected, Dictionary<string, JsonElement>? values,
        bool publish, int? target, CancellationToken ct)
    {
        await RequireAdmin(actor, ct);
        if (expected < 0) throw new ArgumentException("Phiên bản không hợp lệ.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var resource = "system-config:providers";
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Configuration busy',1;", ct);
        await RequireAdmin(actor, ct);
        var pointer = await db.Set<SystemConfigPointer>().SingleOrDefaultAsync(p => p.Kind == IntelligenceConfiguration.Kind, ct);
        if (pointer != null) await db.Entry(pointer).ReloadAsync(ct);
        if ((pointer?.Revision ?? 0) != expected) throw Conflict();
        IntelligenceOptions options;
        if (target.HasValue)
        {
            var previous = await db.Set<SystemConfigRevision>().AsNoTracking().SingleOrDefaultAsync(r =>
                r.Kind == IntelligenceConfiguration.Kind && r.Revision == target && r.State == "Published", ct)
                ?? throw new BusinessException(404, "Không tìm thấy phiên bản AI đã xuất bản.");
            options = configuration.Decode(previous);
        }
        else
        {
            var current = await configuration.Published().SingleOrDefaultAsync(ct);
            options = Normalize(values, configuration.Decode(current));
        }
        var json = configuration.Encode(options);
        var revision = new SystemConfigRevision {
            Kind = IntelligenceConfiguration.Kind,
            Revision = (await db.Set<SystemConfigRevision>().Where(r => r.Kind == IntelligenceConfiguration.Kind).MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1,
            ValuesJson = json, Hash = EvidencePolicies.Hash(IntelligenceConfiguration.Kind, json),
            State = publish ? "Published" : "Draft", ActorId = actor, RestoredFrom = target
        };
        db.Add(revision);
        await db.SaveChangesAsync(ct);
        if (publish)
        {
            if (pointer == null) db.Add(new SystemConfigPointer { Kind = IntelligenceConfiguration.Kind, Revision = revision.Revision });
            else pointer.Revision = revision.Revision;
        }
        db.BusinessAudit.Add(new BusinessAudit { ActorId = actor, Target = IntelligenceConfiguration.Kind,
            Action = publish ? target.HasValue ? "SystemConfigRolledBack" : "SystemConfigPublished" : "SystemConfigDrafted",
            Note = "revision=" + revision.Revision + "; hash=" + revision.Hash });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return new(revision.Revision, revision.State, revision.Hash, revision.RestoredFrom);
    }

    public static IntelligenceOptions Normalize(Dictionary<string, JsonElement>? values, IntelligenceOptions current)
    {
        if (values == null || values.Count != Keys.Length || values.Keys.Except(Keys, StringComparer.Ordinal).Any())
            throw new ArgumentException("Cần đầy đủ trường cấu hình AI hợp lệ.");
        string Text(string key) => values[key].ValueKind == JsonValueKind.String ? values[key].GetString()! : throw Invalid(key);
        bool Flag(string key) => values[key].ValueKind is JsonValueKind.True or JsonValueKind.False ? values[key].GetBoolean() : throw Invalid(key);
        int Number(string key) => values[key].ValueKind == JsonValueKind.Number && values[key].TryGetInt32(out var value) ? value : throw Invalid(key);
        var options = new IntelligenceOptions {
            Enabled = Flag("enabled"), MaxContextChars = Number("maxContextChars"), MaxOutputTokens = Number("maxOutputTokens"), TimeoutSeconds = Number("timeoutSeconds"),
            Extraction = new() { Provider = Text("extractionProvider"), Model = Text("extractionModel") },
            Embedding = new() { Provider = Text("embeddingProvider"), Model = Text("embeddingModel") },
            Jev = new() { Enabled = Flag("jevEnabled"), Model = Text("jevModel"), MinConfidence = values["jevMinConfidence"].ValueKind == JsonValueKind.Number &&
                values["jevMinConfidence"].TryGetDouble(out var confidence) ? confidence : throw Invalid("jevMinConfidence") }
        };
        string Secret(string prefix, string existing, bool sameProvider)
        {
            var mode = Text(prefix + "ApiKeyMode");
            var key = Text(prefix + "ApiKey");
            if (mode == "keep" && key.Length == 0 && sameProvider) return existing;
            if (mode == "clear" && key.Length == 0) return "";
            if (mode == "replace" && key.Length is >= 1 and <= 256 && key.All(c => c is >= '!' and <= '~')) return key;
            throw new ArgumentException("Chọn giữ, thay hoặc xóa khóa API hợp lệ. Khi đổi nhà cung cấp, cần thay hoặc xóa khóa.");
        }
        options.Extraction.ApiKey = Secret("extraction", current.Extraction.ApiKey, options.Extraction.Provider == current.Extraction.Provider);
        options.Embedding.ApiKey = Secret("embedding", current.Embedding.ApiKey, options.Embedding.Provider == current.Embedding.Provider);
        options.Jev.ApiKey = Secret("jev", current.Jev.ApiKey, true);
        try { options.Validate(); }
        catch (InvalidOperationException) { throw new ArgumentException("Mô hình, ngân sách hoặc ngưỡng AI nằm ngoài giới hạn cho phép."); }
        if (options.Enabled && !options.Ready) throw new ArgumentException("Cần cấu hình đủ mô hình và khóa API trước khi bật phân tích AI.");
        if ((options.Embedding.Model.Length > 0 || options.Embedding.ApiKey.Length > 0) && !options.Embedding.Configured)
            throw new ArgumentException("Mô hình vector và khóa API cần được cấu hình cùng nhau.");
        return options;
    }

    private static ArgumentException Invalid(string key) => new("Giá trị cấu hình không hợp lệ cho trường " + key);
    private static BusinessException Conflict() => new(409, "Cấu hình AI đã thay đổi. Hãy tải lại trước khi lưu.");
}

public static class IntelligenceConfigurationEndpoints
{
    public static void MapIntelligenceConfiguration(this WebApplication app)
    {
        app.MapPost("/api/admin/intelligence-config/validate", (HttpContext c, SystemConfigInput input, IntelligenceConfigurationService service, CancellationToken ct) =>
            service.Validate(BusinessEndpoints.UserId(c), input, ct));
        app.MapPost("/api/admin/intelligence-config/draft", (HttpContext c, SystemConfigInput input, IntelligenceConfigurationService service, CancellationToken ct) =>
            service.Save(BusinessEndpoints.UserId(c), input, false, ct));
        app.MapPost("/api/admin/intelligence-config/publish", (HttpContext c, SystemConfigInput input, IntelligenceConfigurationService service, CancellationToken ct) =>
            service.Save(BusinessEndpoints.UserId(c), input, true, ct));
        app.MapPost("/api/admin/intelligence-config/rollback", (HttpContext c, SystemConfigRollback input, IntelligenceConfigurationService service, CancellationToken ct) =>
            service.Rollback(BusinessEndpoints.UserId(c), input, ct));
    }
}

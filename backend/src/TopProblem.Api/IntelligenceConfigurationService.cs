using System.Data;
using System.Diagnostics;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record IntelligenceConfigReceipt(int Revision, string State, string Hash, int? RestoredFrom);
public sealed record IntelligenceProbeInput(Dictionary<string, JsonElement>? Values = null, bool ProbeEmbedding = true);

public sealed class IntelligenceConfigurationService(
    ProblemDbContext db,
    IntelligenceConfiguration configuration,
    IntelligenceTransport? transport = null)
{
    private static readonly string[] RequiredKeys =
    [
        "enabled", "extractionProvider", "extractionModel", "extractionApiKeyMode", "extractionApiKey",
        "embeddingProvider", "embeddingModel", "embeddingApiKeyMode", "embeddingApiKey",
        "jevEnabled", "jevModel", "jevMinConfidence", "jevApiKeyMode", "jevApiKey",
        "maxContextChars", "maxOutputTokens", "timeoutSeconds"
    ];

    private static readonly string[] OptionalKeys =
    [
        "extractionRegion", "embeddingRegion",
        "bedrockGuardrailId", "bedrockGuardrailVersion",
        "bedrockPromptCaching", "bedrockStructuredMode", "embeddingDimensions"
    ];

    private static readonly HashSet<string> AllAllowedKeys =
        RequiredKeys.Concat(OptionalKeys).ToHashSet(StringComparer.Ordinal);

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

        object[] providers =
        [
            new { value = "OpenAI", label = "OpenAI" },
            new { value = "Gemini", label = "Google Gemini" },
            new { value = "Bedrock", label = "Amazon Bedrock (Converse & Titan/Cohere)" }
        ];
        object[] bedrockModes =
        [
            new { value = "auto", label = "Tự động theo dòng model (Claude / Nova / Llama)" },
            new { value = "tool-strict", label = "Ép Tool Schema nghiêm ngặt (Claude / Cohere)" },
            new { value = "tool-any", label = "Tool Schema linh hoạt (Amazon Nova)" },
            new { value = "json-schema", label = "JSON Schema trực tiếp (Llama / DeepSeek / Mistral)" }
        ];
        object[] embedDims =
        [
            new { value = 0, label = "Mặc định của mô hình" },
            new { value = 1024, label = "1024 chiều (Titan v2 chuẩn)" },
            new { value = 512, label = "512 chiều (Titan v2 cân bằng)" },
            new { value = 256, label = "256 chiều (Titan v2 tiết kiệm bộ nhớ)" }
        ];

        return new("providers", "Kết nối & xử lý AI (OpenAI / Gemini / AWS Bedrock)",
            "Cấu hình áp dụng ngay cho yêu cầu mới. Hỗ trợ đầy đủ Amazon Bedrock (IAM Task Role, AWS Profile, AccessKey:SecretKey[:SessionToken] hoặc Bedrock Bearer Key, Cross-Region Inference Profile, Guardrails & Prompt Caching). Khóa bí mật được mã hóa trên SQL.",
            "NextOperation", "Available", revision?.Revision ?? 0, revision?.Hash ?? "", [
                new("enabled", "Bật phân tích bằng AI", "boolean", options.Enabled),
                new("extractionProvider", "Nhà cung cấp phân tích", "select", options.Extraction.Provider, Options: providers),
                new("extractionModel", "Mô hình / Inference Profile phân tích", "text", options.Extraction.Model, "VD Bedrock: apac.anthropic.claude-3-5-sonnet-20241022-v2:0 hoặc apac.amazon.nova-pro-v1:0."),
                new("extractionRegion", "AWS Region phân tích (Bedrock)", "text", options.Extraction.Region, "VD: ap-southeast-1 hoặc us-east-1. Để trống dùng AWS_REGION của máy chủ."),
                new("extractionApiKey", "Khóa API / AWS Credentials phân tích", "secret", !string.IsNullOrWhiteSpace(options.Extraction.ApiKey), "Với Bedrock: để trống/xóa để dùng IAM Role/AWS Profile, hoặc nhập AKIA...:Secret[:SessionToken], hoặc Bedrock API Key."),
                new("embeddingProvider", "Nhà cung cấp vector", "select", options.Embedding.Provider, Options: providers),
                new("embeddingModel", "Mô hình vector", "text", options.Embedding.Model, "VD Bedrock: amazon.titan-embed-text-v2:0 hoặc cohere.embed-multilingual-v3."),
                new("embeddingRegion", "AWS Region vector (Bedrock)", "text", options.Embedding.Region, "Để trống dùng chung AWS_REGION."),
                new("embeddingApiKey", "Khóa API / AWS Credentials vector", "secret", !string.IsNullOrWhiteSpace(options.Embedding.ApiKey)),
                new("embeddingDimensions", "Số chiều vector (Titan Text Embeddings v2)", "select", options.Bedrock.EmbeddingDimensions ?? 0, Options: embedDims),
                new("bedrockStructuredMode", "Chế độ ép JSON trên Bedrock Converse", "select", options.Bedrock.StructuredMode, Options: bedrockModes),
                new("bedrockPromptCaching", "Bật Bedrock Prompt Caching (tiết kiệm token hệ thống)", "boolean", options.Bedrock.PromptCaching, "Gắn cachePoint cho system prompt lớn trên Claude / Nova được hỗ trợ."),
                new("bedrockGuardrailId", "Amazon Bedrock Guardrail ID / ARN (tùy chọn)", "text", options.Bedrock.GuardrailId, "Để trống nếu không áp dụng bộ lọc an toàn Guardrail riêng."),
                new("bedrockGuardrailVersion", "Phiên bản Bedrock Guardrail", "text", options.Bedrock.GuardrailVersion, "VD: 1 hoặc DRAFT (bắt buộc khi có Guardrail ID)."),
                new("maxContextChars", "Ký tự ngữ cảnh tối đa", "number", options.MaxContextChars, "Ngân sách trích xuất cho mỗi bình luận.", 2000, 24000),
                new("maxOutputTokens", "Token trả lời tối đa", "number", options.MaxOutputTokens, "Ngân sách mỗi lượt gọi mô hình.", 500, 8000),
                new("timeoutSeconds", "Thời gian chờ AI (giây)", "number", options.TimeoutSeconds, Min: 5, Max: 180),
                new("jevEnabled", "Dùng bộ phân loại TypeSafe", "boolean", options.Jev.Enabled),
                new("jevModel", "Mô hình TypeSafe", "text", options.Jev.Model),
                new("jevMinConfidence", "Ngưỡng tin cậy TypeSafe", "number", options.Jev.MinConfidence, "Từ 0 đến 1. Kết quả dưới ngưỡng được báo cần kiểm tra.", 0, 1),
                new("jevApiKey", "Khóa API TypeSafe", "secret", !string.IsNullOrWhiteSpace(options.Jev.ApiKey))
            ], history.Cast<object>().ToArray());
    }

    public async Task<object> Validate(Guid actor, SystemConfigInput input, CancellationToken ct)
    {
        await RequireAdmin(actor, ct);
        var revision = await configuration.Published().SingleOrDefaultAsync(ct);
        if (input.ExpectedRevision != (revision?.Revision ?? 0)) throw Conflict();
        var options = Normalize(input.Values, configuration.Decode(revision));
        configuration.Encode(options);
        return new
        {
            Valid = true,
            Configured = options.Ready,
            VectorConfigured = options.VectorReady,
            ExtractionRegion = options.Extraction.Provider == "Bedrock" ? options.Extraction.EffectiveRegion : null,
            BedrockAuthMode = options.Extraction.Provider == "Bedrock" ? DescribeBedrockAuth(options.Extraction.ApiKey) : null
        };
    }

    public async Task<object> ProbeAsync(Guid actor, IntelligenceProbeInput input, CancellationToken ct)
    {
        await RequireAdmin(actor, ct);
        var currentRev = await configuration.Published().SingleOrDefaultAsync(ct);
        var current = configuration.Decode(currentRev);
        var target = input.Values is { Count: > 0 } ? Normalize(input.Values, current) : current;

        if (!target.Extraction.Configured)
            throw new ArgumentException("Chưa cấu hình đủ mô hình hoặc thông tin xác thực phân tích để kiểm tra kết nối.");

        var probeOptions = new IntelligenceOptions
        {
            Enabled = true,
            Extraction = target.Extraction,
            Embedding = target.Embedding,
            Bedrock = target.Bedrock,
            Jev = new() { Enabled = false },
            MaxContextChars = target.MaxContextChars,
            MaxOutputTokens = Math.Max(500, Math.Min(target.MaxOutputTokens, 800)),
            TimeoutSeconds = Math.Clamp(target.TimeoutSeconds, 8, 30)
        };

        var http = transport?.Client ?? new HttpClient { Timeout = TimeSpan.FromSeconds(30) };
        var provider = new AiProvider(http, probeOptions);

        object extractionResult;
        var sw = Stopwatch.StartNew();
        try
        {
            var sampleCatalog = new[]
            {
                new ResearchCatalogItem("probe:1", "Kiểm tra kết nối AI BrandTracker", "Khách hàng phản ánh đơn hàng giao chậm 5 ngày.", "fixture", "qc")
            };
            var selected = await provider.SelectAsync(
                new ResearchQuestion("Khách hàng phản ánh vấn đề giao hàng gì?", "feedback", "BrandTracker"),
                sampleCatalog,
                new ExtractionObserver(_ => Task.CompletedTask, (_, _, _) => Task.CompletedTask),
                ct);
            sw.Stop();
            extractionResult = new
            {
                ok = true,
                provider = probeOptions.Extraction.Provider,
                model = probeOptions.Extraction.Model,
                region = probeOptions.Extraction.Provider == "Bedrock" ? probeOptions.Extraction.EffectiveRegion : null,
                authMode = probeOptions.Extraction.Provider == "Bedrock" ? DescribeBedrockAuth(probeOptions.Extraction.ApiKey) : "api-key",
                latencyMs = sw.ElapsedMilliseconds,
                selectedCount = selected.Length
            };
        }
        catch (Exception ex)
        {
            sw.Stop();
            extractionResult = new
            {
                ok = false,
                provider = probeOptions.Extraction.Provider,
                model = probeOptions.Extraction.Model,
                region = probeOptions.Extraction.Provider == "Bedrock" ? probeOptions.Extraction.EffectiveRegion : null,
                authMode = probeOptions.Extraction.Provider == "Bedrock" ? DescribeBedrockAuth(probeOptions.Extraction.ApiKey) : "api-key",
                latencyMs = sw.ElapsedMilliseconds,
                error = ex is AnalysisException ae ? ae.Message : "ConnectionFailed"
            };
        }

        object? embeddingResult = null;
        if (input.ProbeEmbedding && probeOptions.Embedding.Configured)
        {
            var embSw = Stopwatch.StartNew();
            try
            {
                var vec = await provider.EmbedAsync("Kiểm tra kết nối vector thương hiệu", true, ct);
                embSw.Stop();
                embeddingResult = new
                {
                    ok = true,
                    provider = probeOptions.Embedding.Provider,
                    model = probeOptions.Embedding.Model,
                    region = probeOptions.Embedding.Provider == "Bedrock" ? probeOptions.Embedding.EffectiveRegion : null,
                    dimensions = vec.Length,
                    latencyMs = embSw.ElapsedMilliseconds
                };
            }
            catch (Exception ex)
            {
                embSw.Stop();
                embeddingResult = new
                {
                    ok = false,
                    provider = probeOptions.Embedding.Provider,
                    model = probeOptions.Embedding.Model,
                    region = probeOptions.Embedding.Provider == "Bedrock" ? probeOptions.Embedding.EffectiveRegion : null,
                    latencyMs = embSw.ElapsedMilliseconds,
                    error = ex is AnalysisException ae ? ae.Message : "EmbeddingConnectionFailed"
                };
            }
        }

        return new { extraction = extractionResult, embedding = embeddingResult };
    }

    public static object BedrockCatalog() => new
    {
        defaultRegion = "ap-southeast-1",
        regions = new[]
        {
            new { id = "ap-southeast-1", label = "Asia Pacific (Singapore) — Khuyến nghị cho Việt Nam" },
            new { id = "ap-northeast-1", label = "Asia Pacific (Tokyo)" },
            new { id = "us-east-1", label = "US East (N. Virginia)" },
            new { id = "us-west-2", label = "US West (Oregon)" },
            new { id = "eu-central-1", label = "Europe (Frankfurt)" }
        },
        authModes = new[]
        {
            new { id = "iam", label = "IAM Role tự động (ECS Task Role / Instance Profile / ~/.aws/credentials)", secretFormat = "Để trống hoặc đặt giá trị 'iam' / 'aws-profile:default'" },
            new { id = "sigv4-keys", label = "AWS Access Key tường minh (SigV4)", secretFormat = "AKIA...:SecretAccessKey hoặc ASIA...:SecretAccessKey:SessionToken" },
            new { id = "bearer", label = "Amazon Bedrock API Key (Bearer Token)", secretFormat = "Chuỗi Bedrock API Key không chứa dấu ':'" }
        },
        extractionModels = new[]
        {
            new { id = "apac.anthropic.claude-3-5-sonnet-20241022-v2:0", family = "Anthropic Claude", label = "Claude 3.5 Sonnet v2 (APAC Cross-Region Profile — Chính xác cao nhất)", supportsCaching = true, structuredMode = "tool-strict" },
            new { id = "apac.anthropic.claude-3-haiku-20240307-v1:0", family = "Anthropic Claude", label = "Claude 3 Haiku (APAC Profile — Tốc độ nhanh, chi phí thấp)", supportsCaching = false, structuredMode = "tool-strict" },
            new { id = "us.anthropic.claude-3-7-sonnet-20250219-v1:0", family = "Anthropic Claude", label = "Claude 3.7 Sonnet (US Cross-Region Profile)", supportsCaching = true, structuredMode = "tool-strict" },
            new { id = "apac.amazon.nova-pro-v1:0", family = "Amazon Nova", label = "Amazon Nova Pro (APAC Profile — Đa ngôn ngữ Việt/Anh tối ưu chi phí)", supportsCaching = true, structuredMode = "tool-any" },
            new { id = "apac.amazon.nova-lite-v1:0", family = "Amazon Nova", label = "Amazon Nova Lite (APAC Profile — Nhanh & siêu tiết kiệm)", supportsCaching = true, structuredMode = "tool-any" },
            new { id = "us.meta.llama3-3-70b-instruct-v1:0", family = "Meta Llama", label = "Llama 3.3 70B Instruct (US Profile)", supportsCaching = false, structuredMode = "json-schema" }
        },
        embeddingModels = new[]
        {
            new { id = "amazon.titan-embed-text-v2:0", label = "Amazon Titan Text Embeddings V2 (256 / 512 / 1024 chiều)", dimensions = new[] { 1024, 512, 256 } },
            new { id = "cohere.embed-multilingual-v3", label = "Cohere Embed Multilingual v3 (1024 chiều — Hỗ trợ tiếng Việt rất mạnh)", dimensions = new[] { 1024 } }
        }
    };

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
        var revision = new SystemConfigRevision
        {
            Kind = IntelligenceConfiguration.Kind,
            Revision = (await db.Set<SystemConfigRevision>().Where(r => r.Kind == IntelligenceConfiguration.Kind).MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1,
            ValuesJson = json,
            Hash = EvidencePolicies.Hash(IntelligenceConfiguration.Kind, json),
            State = publish ? "Published" : "Draft",
            ActorId = actor,
            RestoredFrom = target
        };
        db.Add(revision);
        await db.SaveChangesAsync(ct);
        if (publish)
        {
            if (pointer == null) db.Add(new SystemConfigPointer { Kind = IntelligenceConfiguration.Kind, Revision = revision.Revision });
            else pointer.Revision = revision.Revision;
        }
        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actor,
            Target = IntelligenceConfiguration.Kind,
            Action = publish ? target.HasValue ? "SystemConfigRolledBack" : "SystemConfigPublished" : "SystemConfigDrafted",
            Note = "revision=" + revision.Revision + "; hash=" + revision.Hash
        });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return new(revision.Revision, revision.State, revision.Hash, revision.RestoredFrom);
    }

    public static IntelligenceOptions Normalize(Dictionary<string, JsonElement>? values, IntelligenceOptions current)
    {
        if (values == null ||
            !RequiredKeys.All(values.ContainsKey) ||
            values.Keys.Except(AllAllowedKeys, StringComparer.Ordinal).Any())
        {
            throw new ArgumentException("Cần đầy đủ trường cấu hình AI hợp lệ.");
        }

        string Text(string key) => values[key].ValueKind == JsonValueKind.String ? values[key].GetString()! : throw Invalid(key);
        string OptText(string key, string fallback) => !values.TryGetValue(key, out var v) ? fallback
            : v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : throw Invalid(key);
        bool Flag(string key) => values[key].ValueKind is JsonValueKind.True or JsonValueKind.False ? values[key].GetBoolean() : throw Invalid(key);
        bool OptFlag(string key, bool fallback) => !values.TryGetValue(key, out var v) ? fallback
            : v.ValueKind is JsonValueKind.True or JsonValueKind.False ? v.GetBoolean() : throw Invalid(key);
        int Number(string key) => values[key].ValueKind == JsonValueKind.Number && values[key].TryGetInt32(out var value) ? value : throw Invalid(key);
        int? OptDims(string key, int? fallback)
        {
            if (!values.TryGetValue(key, out var v) || v.ValueKind == JsonValueKind.Null) return fallback;
            if (v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var d)) return d == 0 ? null : d;
            throw Invalid(key);
        }

        var extractionProvider = Text("extractionProvider");
        var embeddingProvider = Text("embeddingProvider");
        var options = new IntelligenceOptions
        {
            Enabled = Flag("enabled"),
            MaxContextChars = Number("maxContextChars"),
            MaxOutputTokens = Number("maxOutputTokens"),
            TimeoutSeconds = Number("timeoutSeconds"),
            Extraction = new()
            {
                Provider = extractionProvider,
                Model = Text("extractionModel").Trim(),
                Region = OptText("extractionRegion", extractionProvider == current.Extraction.Provider ? current.Extraction.Region : "")
            },
            Embedding = new()
            {
                Provider = embeddingProvider,
                Model = Text("embeddingModel").Trim(),
                Region = OptText("embeddingRegion", embeddingProvider == current.Embedding.Provider ? current.Embedding.Region : "")
            },
            Bedrock = new()
            {
                GuardrailId = OptText("bedrockGuardrailId", current.Bedrock.GuardrailId),
                GuardrailVersion = OptText("bedrockGuardrailVersion", current.Bedrock.GuardrailVersion),
                PromptCaching = OptFlag("bedrockPromptCaching", current.Bedrock.PromptCaching),
                StructuredMode = OptText("bedrockStructuredMode", current.Bedrock.StructuredMode),
                EmbeddingDimensions = OptDims("embeddingDimensions", current.Bedrock.EmbeddingDimensions)
            },
            Jev = new()
            {
                Enabled = Flag("jevEnabled"),
                Model = Text("jevModel"),
                MinConfidence = values["jevMinConfidence"].ValueKind == JsonValueKind.Number &&
                    values["jevMinConfidence"].TryGetDouble(out var confidence) ? confidence : throw Invalid("jevMinConfidence")
            }
        };

        string Secret(string prefix, string existing, bool sameProvider, string targetProvider)
        {
            var mode = Text(prefix + "ApiKeyMode");
            var key = Text(prefix + "ApiKey");
            if (mode == "keep" && key.Length == 0 && sameProvider) return existing;
            if (mode == "clear" && key.Length == 0) return "";
            if (mode == "iam" && targetProvider == "Bedrock" && key.Length == 0) return "iam";
            if (mode == "replace" && key.Length is >= 1 and <= 1500 && key.All(c => c is >= '!' and <= '~')) return key;
            throw new ArgumentException("Chọn giữ, thay hoặc xóa khóa API hợp lệ. Khi đổi nhà cung cấp, cần thay hoặc xóa khóa.");
        }

        options.Extraction.ApiKey = Secret("extraction", current.Extraction.ApiKey, options.Extraction.Provider == current.Extraction.Provider, options.Extraction.Provider);
        options.Embedding.ApiKey = Secret("embedding", current.Embedding.ApiKey, options.Embedding.Provider == current.Embedding.Provider, options.Embedding.Provider);
        options.Jev.ApiKey = Secret("jev", current.Jev.ApiKey, true, "TypeSafe");

        try { options.Validate(); }
        catch (InvalidOperationException) { throw new ArgumentException("Mô hình, vùng AWS Bedrock, Guardrail hoặc ngân sách AI nằm ngoài giới hạn cho phép."); }

        if (options.Enabled && !options.Ready)
            throw new ArgumentException("Cần cấu hình đủ mô hình và khóa API (hoặc IAM Role/AWS Credentials trên máy chủ cho Bedrock) trước khi bật phân tích AI.");
        if ((options.Embedding.Model.Length > 0 || options.Embedding.ApiKey.Length > 0) && !options.Embedding.Configured)
            throw new ArgumentException("Mô hình vector và thông tin xác thực cần được cấu hình cùng nhau.");
        return options;
    }

    private static string DescribeBedrockAuth(string? apiKey)
    {
        if (string.IsNullOrWhiteSpace(apiKey) || string.Equals(apiKey.Trim(), "iam", StringComparison.OrdinalIgnoreCase) || string.Equals(apiKey.Trim(), "aws-env", StringComparison.OrdinalIgnoreCase))
            return "iam-or-ambient";
        if (apiKey.Trim().StartsWith("aws-profile:", StringComparison.OrdinalIgnoreCase))
            return "aws-shared-profile";
        return apiKey.Contains(':', StringComparison.Ordinal) ? "sigv4-access-key" : "bedrock-bearer-token";
    }

    private static ArgumentException Invalid(string key) => new("Giá trị cấu hình không hợp lệ cho trường " + key);
    private static BusinessException Conflict() => new(409, "Cấu hình AI đã thay đổi. Hãy tải lại trước khi lưu.");
}

public static class IntelligenceConfigurationEndpoints
{
    public static void MapIntelligenceConfiguration(this WebApplication app)
    {
        app.MapGet("/api/admin/bedrock/catalog", async (HttpContext c, SystemConfigService sys, CancellationToken ct) =>
        {
            await sys.RequireAdmin(BusinessEndpoints.UserId(c), ct);
            return Results.Ok(IntelligenceConfigurationService.BedrockCatalog());
        });
        app.MapPost("/api/admin/intelligence-config/probe", (HttpContext c, IntelligenceProbeInput input, IntelligenceConfigurationService service, CancellationToken ct) =>
            service.ProbeAsync(BusinessEndpoints.UserId(c), input, ct));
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

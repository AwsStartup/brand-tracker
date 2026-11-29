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
            new { value = "OpenAI", label = "OpenAI (Web Platform — GPT-4.1 / GPT-4o / o4-mini & text-embedding-3)" },
            new { value = "Gemini", label = "Google Gemini (AI Studio — Gemini 2.5 Pro/Flash & gemini-embedding-001)" },
            new { value = "Bedrock", label = "Amazon Bedrock (Converse — Claude / Nova / Llama & Titan/Cohere)" }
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
            new { value = 3072, label = "3072 chiều (OpenAI 3-Large / Gemini Embedding 001 tối đa)" },
            new { value = 1536, label = "1536 chiều (OpenAI 3-Small chuẩn / Gemini rút gọn)" },
            new { value = 1024, label = "1024 chiều (Bedrock Titan v2 / Cohere v3 / OpenAI)" },
            new { value = 768, label = "768 chiều (Google Gemini chuẩn / OpenAI rút gọn)" },
            new { value = 512, label = "512 chiều (Titan v2 / OpenAI / Gemini cân bằng)" },
            new { value = 256, label = "256 chiều (Tiết kiệm bộ nhớ tối đa)" }
        ];

        static bool HasStoredSecretFlag(AiModelOptions m) =>
            !string.IsNullOrWhiteSpace(m.ApiKey) &&
            (m.Provider != "Bedrock" || !AwsSigV4.UsesAmbientCredentials(m.ApiKey));

        return new("providers", "Kết nối & xử lý AI (OpenAI / Gemini / AWS Bedrock)",
            "Cấu hình áp dụng ngay cho yêu cầu mới. Hỗ trợ đa nhà cung cấp độc lập cho Xử lý phân tích và Vector Embedding: OpenAI Web Platform (sk-proj-... / OPENAI_API_KEY), Google AI Studio / Gemini API (AIzaSy... / GEMINI_API_KEY), và Amazon Bedrock (IAM Role, SigV4, ABSK...). Khóa bí mật được mã hóa trên SQL.",
            "NextOperation", "Available", revision?.Revision ?? 0, revision?.Hash ?? "", [
                new("enabled", "Bật phân tích bằng AI", "boolean", options.Enabled),
                new("extractionProvider", "Nhà cung cấp phân tích", "select", options.Extraction.Provider, Options: providers),
                new("extractionModel", "Mô hình / Inference Profile phân tích", "text", options.Extraction.Model, "Chọn mô hình từ danh mục OpenAI, Google Gemini hoặc AWS Bedrock (hoặc nhập mã tùy chỉnh)."),
                new("extractionRegion", "AWS Region phân tích (Bedrock)", "text", options.Extraction.Region, "VD: ap-southeast-1 hoặc us-east-1. Để trống dùng AWS_REGION / ~/.aws/config của máy chủ."),
                new("extractionApiKey", "Khóa API / AWS Credentials phân tích", "secret", HasStoredSecretFlag(options.Extraction), "Nhập API Key trực tiếp từ OpenAI Platform (sk-...), Google AI Studio (AIza...), hoặc chọn IAM Role / khóa AWS cho Bedrock."),
                new("embeddingProvider", "Nhà cung cấp vector", "select", options.Embedding.Provider, Options: providers),
                new("embeddingModel", "Mô hình vector", "text", options.Embedding.Model, "Chọn mô hình Embedding của OpenAI, Google Gemini hoặc AWS Bedrock (có thể khác nhà cung cấp với mô hình phân tích)."),
                new("embeddingRegion", "AWS Region vector (Bedrock)", "text", options.Embedding.Region, "Để trống dùng chung AWS_REGION."),
                new("embeddingApiKey", "Khóa API / AWS Credentials vector", "secret", HasStoredSecretFlag(options.Embedding), "Nhập API Key cho mô hình Vector (hoặc dùng chung nhà cung cấp / biến môi trường)."),
                new("embeddingDimensions", "Số chiều vector (Embedding Dimensions)", "select", options.Bedrock.EmbeddingDimensions ?? 0, Options: embedDims),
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
            MaxOutputTokens = Math.Max(500, Math.Min(target.MaxOutputTokens, 2048)),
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
                model = probeOptions.Extraction.NormalizedModel,
                region = probeOptions.Extraction.Provider == "Bedrock" ? probeOptions.Extraction.EffectiveRegion : null,
                authMode = DescribeProviderAuth(probeOptions.Extraction),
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
                model = probeOptions.Extraction.NormalizedModel,
                region = probeOptions.Extraction.Provider == "Bedrock" ? probeOptions.Extraction.EffectiveRegion : null,
                authMode = DescribeProviderAuth(probeOptions.Extraction),
                latencyMs = sw.ElapsedMilliseconds,
                error = FormatProbeError(ex, probeOptions.Extraction, "ConnectionFailed")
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
                    model = probeOptions.Embedding.NormalizedModel,
                    region = probeOptions.Embedding.Provider == "Bedrock" ? probeOptions.Embedding.EffectiveRegion : null,
                    authMode = DescribeProviderAuth(probeOptions.Embedding),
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
                    model = probeOptions.Embedding.NormalizedModel,
                    region = probeOptions.Embedding.Provider == "Bedrock" ? probeOptions.Embedding.EffectiveRegion : null,
                    authMode = DescribeProviderAuth(probeOptions.Embedding),
                    latencyMs = embSw.ElapsedMilliseconds,
                    error = FormatProbeError(ex, probeOptions.Embedding, "EmbeddingConnectionFailed")
                };
            }
        }

        return new { extraction = extractionResult, embedding = embeddingResult };
    }

    private static string FormatProbeError(Exception ex, AiModelOptions cfg, string fallback)
    {
        if (ex is not AnalysisException ae) return fallback;
        var upstream = ae.Data["UpstreamErrorType"] as string;
        if (string.IsNullOrWhiteSpace(upstream)) return ae.Message;
        var hint = (cfg.Provider, upstream) switch
        {
            ("Bedrock", "UnrecognizedClientException") => "Token/Access Key AWS không hợp lệ hoặc đã hết hạn (kiểm tra AKIA.../ASIA... hoặc Bedrock API Key ABSK...).",
            ("Bedrock", "InvalidSignatureException") => "Chữ ký AWS SigV4 không khớp (kiểm tra SecretAccessKey hoặc đồng hồ hệ thống).",
            ("Bedrock", "AccessDeniedException") => "Tài khoản/IAM Role thiếu quyền bedrock:InvokeModel hoặc chưa bật quyền truy cập model trong vùng AWS này.",
            ("Bedrock", "ModelEndOfLife") => "Model Bedrock này đã ngừng vòng đời (End-of-Life). Hãy chuyển sang model đang hoạt động như global.anthropic.claude-sonnet-4-6, global.anthropic.claude-haiku-4-5-20251001-v1:0 hoặc apac.amazon.nova-pro-v1:0.",
            ("Bedrock", "InferenceProfileRequired") => "Model này yêu cầu mã Cross-Region Inference Profile (ví dụ thêm tiền tố global., apac. hoặc us. trước tên model).",
            ("Bedrock", "ValidationException" or "InvalidModelIdentifier") => "Mã model, vùng AWS Region hoặc tham số Guardrail không khớp trên Bedrock. Lưu ý: tại ap-southeast-1 (Singapore) hãy dùng cohere.embed-multilingual-v3 hoặc global.cohere.embed-v4:0 cho Embedding (Titan Embed v2 không khả dụng ở Singapore).",
            ("Bedrock", "ResourceNotFoundException") => "Không tìm thấy model hoặc Inference Profile tại vùng AWS đã chọn.",
            ("Bedrock", "ThrottlingException") => "Bedrock từ chối vì giới hạn token/lượt gọi (ThrottlingException / Too many tokens per day). Nếu tài khoản AWS mới hoặc hạn mức Service Quotas đang = 0, hãy gửi yêu cầu tăng quota trên AWS Service Quotas Console (Amazon Bedrock).",
            ("OpenAI", "invalid_api_key") => "OpenAI API Key không hợp lệ hoặc đã bị thu hồi (kiểm tra khóa sk-proj-... / sk-... trên platform.openai.com/api-keys).",
            ("OpenAI", "insufficient_quota" or "billing_not_active") => "Tài khoản OpenAI Platform đã hết hạn mức tín dụng (Credits/Billing); hãy nạp thêm trên platform.openai.com.",
            ("OpenAI", "model_not_found") => "Mã model OpenAI không tồn tại hoặc dự án chưa được cấp quyền truy cập model này.",
            ("OpenAI", "rate_limit_exceeded") => "Vượt giới hạn tốc độ gọi OpenAI API (Rate Limit); thử lại sau ít giây.",
            ("Gemini", "API_KEY_INVALID" or "UNAUTHENTICATED") => "Google Gemini API Key không hợp lệ (kiểm tra khóa AIzaSy... trên aistudio.google.com/apikey).",
            ("Gemini", "PERMISSION_DENIED") => "Khóa Gemini API bị giới hạn quyền, IP/Referrer hoặc chưa bật Generative Language API.",
            ("Gemini", "NOT_FOUND") => "Mã model Google Gemini không tồn tại trên nhánh API v1beta.",
            ("Gemini", "INVALID_ARGUMENT") => "Tham số yêu cầu hoặc số chiều Vector không tương thích với model Gemini đã chọn.",
            ("Gemini", "RESOURCE_EXHAUSTED") => "Vượt hạn mức gọi Google Gemini API (Quota / RPM); kiểm tra gói Free/Pay-as-you-go trên AI Studio.",
            _ => null
        };
        return hint == null ? $"{ae.Message} ({upstream})" : $"{ae.Message} ({upstream}) — {hint}";
    }

    public static object BedrockCatalog()
    {
        var bedrockExtraction = new[]
        {
            new { id = "global.anthropic.claude-sonnet-4-6", family = "Anthropic Claude", label = "Claude Sonnet 4.6 (Global Cross-Region — Chính xác cao nhất)", supportsCaching = true, structuredMode = "tool-strict", recommendedRegion = "ap-southeast-1" },
            new { id = "global.anthropic.claude-haiku-4-5-20251001-v1:0", family = "Anthropic Claude", label = "Claude Haiku 4.5 (Global Cross-Region — Nhanh & tiết kiệm)", supportsCaching = true, structuredMode = "tool-strict", recommendedRegion = "ap-southeast-1" },
            new { id = "apac.amazon.nova-pro-v1:0", family = "Amazon Nova", label = "Amazon Nova Pro (APAC — Đa ngôn ngữ Việt/Anh tối ưu chi phí)", supportsCaching = true, structuredMode = "tool-any", recommendedRegion = "ap-southeast-1" },
            new { id = "apac.amazon.nova-lite-v1:0", family = "Amazon Nova", label = "Amazon Nova Lite (APAC — Tốc độ nhanh & siêu tiết kiệm)", supportsCaching = true, structuredMode = "tool-any", recommendedRegion = "ap-southeast-1" },
            new { id = "global.amazon.nova-2-lite-v1:0", family = "Amazon Nova", label = "Amazon Nova 2 Lite (Global — Thế hệ mới)", supportsCaching = true, structuredMode = "tool-any", recommendedRegion = "ap-southeast-1" },
            new { id = "global.anthropic.claude-sonnet-4-5-20250929-v1:0", family = "Anthropic Claude", label = "Claude Sonnet 4.5 (Global Cross-Region)", supportsCaching = true, structuredMode = "tool-strict", recommendedRegion = "ap-southeast-1" },
            new { id = "us.anthropic.claude-sonnet-4-5-20250929-v1:0", family = "Anthropic Claude", label = "Claude Sonnet 4.5 (US Cross-Region — Yêu cầu us-east-1 / us-west-2)", supportsCaching = true, structuredMode = "tool-strict", recommendedRegion = "us-east-1" },
            new { id = "us.meta.llama3-3-70b-instruct-v1:0", family = "Meta Llama", label = "Llama 3.3 70B Instruct (US — Yêu cầu us-east-1 / us-west-2)", supportsCaching = false, structuredMode = "json-schema", recommendedRegion = "us-east-1" }
        };
        var bedrockEmbedding = new[]
        {
            new { id = "cohere.embed-multilingual-v3", label = "Cohere Embed Multilingual v3 (1024 chiều — Khả dụng tại ap-southeast-1, hỗ trợ tiếng Việt)", dimensions = new[] { 1024 } },
            new { id = "global.cohere.embed-v4:0", label = "Cohere Embed v4 (Global — 1536 / 1024 / 512 / 256 chiều, khả dụng tại ap-southeast-1)", dimensions = new[] { 1536, 1024, 512, 256 } },
            new { id = "amazon.titan-embed-text-v2:0", label = "Amazon Titan Text Embeddings V2 (1024 / 512 / 256 chiều — Yêu cầu us-east-1 / ap-northeast-1)", dimensions = new[] { 1024, 512, 256 } }
        };
        var openAiExtraction = new[]
        {
            new { id = "gpt-4.1-mini", family = "GPT-4.1", label = "GPT-4.1 Mini (Khuyến nghị — Cân bằng tốc độ, tiếng Việt & chi phí)" },
            new { id = "gpt-4.1", family = "GPT-4.1", label = "GPT-4.1 (Flagship — Phân tích chuyên sâu & trích dẫn chuẩn xác nhất)" },
            new { id = "gpt-4.1-nano", family = "GPT-4.1", label = "GPT-4.1 Nano (Siêu nhanh & tiết kiệm chi phí tối đa)" },
            new { id = "gpt-4o", family = "GPT-4o", label = "GPT-4o (Đa phương thức chuẩn doanh nghiệp, ổn định cao)" },
            new { id = "gpt-4o-mini", family = "GPT-4o", label = "GPT-4o Mini (Nhẹ, độ trễ thấp, tiết kiệm ngân sách)" },
            new { id = "o4-mini", family = "Reasoning", label = "o4-mini (Suy luận chuỗi sâu cho hội thoại đa chiều phức tạp)" }
        };
        var openAiEmbedding = new[]
        {
            new { id = "text-embedding-3-small", label = "text-embedding-3-small (Khuyến nghị — 1536 / 1024 / 768 / 512 / 256 chiều)", dimensions = new[] { 1536, 1024, 768, 512, 256 } },
            new { id = "text-embedding-3-large", label = "text-embedding-3-large (Độ chính xác ngữ nghĩa cao nhất — 3072 / 1536 / 1024 / 768 / 512 / 256 chiều)", dimensions = new[] { 3072, 1536, 1024, 768, 512, 256 } },
            new { id = "text-embedding-ada-002", label = "text-embedding-ada-002 (Legacy — Cố định 1536 chiều)", dimensions = new[] { 1536 } }
        };
        var geminiExtraction = new[]
        {
            new { id = "gemini-2.5-flash", family = "Gemini 2.5", label = "Gemini 2.5 Flash (Khuyến nghị — Nhanh, tiếng Việt tự nhiên, tối ưu chi phí)" },
            new { id = "gemini-2.5-pro", family = "Gemini 2.5", label = "Gemini 2.5 Pro (Suy luận chuyên sâu, tổng hợp đa nhánh hội thoại lớn)" },
            new { id = "gemini-2.5-flash-lite", family = "Gemini 2.5", label = "Gemini 2.5 Flash-Lite (Tốc độ phản hồi cực nhanh, chi phí siêu thấp)" },
            new { id = "gemini-2.0-flash", family = "Gemini 2.0", label = "Gemini 2.0 Flash (Ổn định, ép JSON Schema tốc độ cao)" }
        };
        var geminiEmbedding = new[]
        {
            new { id = "gemini-embedding-001", label = "gemini-embedding-001 (Khuyến nghị — Đa ngôn ngữ thế hệ mới, 3072 / 1536 / 768 / 512 / 256 chiều)", dimensions = new[] { 3072, 1536, 768, 512, 256 } },
            new { id = "text-embedding-004", label = "text-embedding-004 (Tiêu chuẩn 768 / 512 / 256 chiều, gọn nhẹ)", dimensions = new[] { 768, 512, 256 } }
        };

        return new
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
                new { id = "iam", label = "IAM Role / AWS Environment tự động", secretFormat = "Dùng ECS Task Role, Web Identity, ~/.aws/credentials hoặc biến AWS_BEARER_TOKEN_BEDROCK" },
                new { id = "sigv4-keys", label = "AWS Access Key tường minh (SigV4)", secretFormat = "AKIA...:SecretAccessKey hoặc ASIA...:SecretAccessKey:SessionToken" },
                new { id = "bearer", label = "Amazon Bedrock API Key (Bearer Token)", secretFormat = "Khóa Bedrock API Key (ABSK...) hoặc Bearer token" }
            },
            extractionModels = bedrockExtraction,
            embeddingModels = bedrockEmbedding,
            providerCatalogs = new
            {
                OpenAI = new
                {
                    provider = "OpenAI",
                    portalLabel = "OpenAI Web Platform (platform.openai.com/api-keys)",
                    keyPlaceholder = "Nhập OpenAI API Key từ platform.openai.com/api-keys (sk-proj-... hoặc sk-...)...",
                    envVarHint = "OPENAI_API_KEY",
                    defaultExtractionModel = "gpt-4.1-mini",
                    defaultEmbeddingModel = "text-embedding-3-small",
                    extractionModels = openAiExtraction,
                    embeddingModels = openAiEmbedding
                },
                Gemini = new
                {
                    provider = "Gemini",
                    portalLabel = "Google AI Studio / Gemini Web Platform (aistudio.google.com/apikey)",
                    keyPlaceholder = "Nhập Google Gemini API Key từ aistudio.google.com/apikey (AIzaSy...)...",
                    envVarHint = "GEMINI_API_KEY hoặc GOOGLE_API_KEY",
                    defaultExtractionModel = "gemini-2.5-flash",
                    defaultEmbeddingModel = "gemini-embedding-001",
                    extractionModels = geminiExtraction,
                    embeddingModels = geminiEmbedding
                },
                Bedrock = new
                {
                    provider = "Bedrock",
                    portalLabel = "Amazon Bedrock Console",
                    keyPlaceholder = "Nhập AKIA...:Secret[:SessionToken] hoặc Bedrock API Key (ABSK...)...",
                    envVarHint = "IAM Role / AWS_PROFILE / AWS_BEARER_TOKEN_BEDROCK",
                    defaultExtractionModel = "global.anthropic.claude-sonnet-4-6",
                    defaultEmbeddingModel = "cohere.embed-multilingual-v3",
                    extractionModels = bedrockExtraction,
                    embeddingModels = bedrockEmbedding
                }
            }
        };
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

        static string CleanModel(string provider, string rawModel)
        {
            var trimmed = rawModel.Trim();
            if (provider == "Gemini" && trimmed.StartsWith("models/", StringComparison.OrdinalIgnoreCase))
                return trimmed["models/".Length..].Trim();
            return trimmed;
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
                Model = CleanModel(extractionProvider, Text("extractionModel")),
                Region = OptText("extractionRegion", extractionProvider == current.Extraction.Provider ? current.Extraction.Region : "")
            },
            Embedding = new()
            {
                Provider = embeddingProvider,
                Model = CleanModel(embeddingProvider, Text("embeddingModel")),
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
                Model = Text("jevModel") is { Length: > 0 } jevModel
                    ? jevModel
                    : (!Flag("jevEnabled") ? (current.Jev.Model.Length > 0 ? current.Jev.Model : "jev-1.13.0") : ""),
                MinConfidence = values["jevMinConfidence"].ValueKind == JsonValueKind.Number &&
                    values["jevMinConfidence"].TryGetDouble(out var confidence) ? confidence : throw Invalid("jevMinConfidence")
            }
        };

        string Secret(string prefix, string existing, bool sameProvider, string targetProvider)
        {
            var mode = Text(prefix + "ApiKeyMode");
            var rawKey = Text(prefix + "ApiKey");
            if (rawKey.Any(c => c is '\r' or '\n' or '\0'))
                throw new ArgumentException("Khóa API không được chứa ký tự xuống dòng hoặc điều khiển.");
            var key = rawKey.Trim(' ', '\t');
            if (targetProvider is "Bedrock" or "OpenAI" or "Gemini" && key.Length > 0)
            {
                if (key.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                    key = key["Bearer ".Length..].Trim(' ', '\t');
                else if (key.StartsWith("bearer:", StringComparison.OrdinalIgnoreCase))
                    key = key["bearer:".Length..].Trim(' ', '\t');
            }
            if (mode == "keep" && key.Length == 0 && sameProvider) return existing;
            if (mode == "keep" && key.Length == 0 && !sameProvider && targetProvider == "Bedrock") return "iam";
            if (mode == "clear" && key.Length == 0) return "";
            if (mode == "iam" && targetProvider == "Bedrock" && key.Length == 0) return "iam";
            if (mode == "env" && targetProvider is "OpenAI" or "Gemini" && key.Length == 0) return "env";
            if ((mode == "replace" || (mode == "keep" && key.Length > 0)) && key.Length is >= 1 and <= 1500 && key.All(c => c is >= '!' and <= '~')) return key;
            throw new ArgumentException("Chọn giữ, thay hoặc xóa khóa API hợp lệ. Khi đổi nhà cung cấp sang OpenAI/Gemini, hãy nhập API Key trực tiếp (sk-... / AIza...) hoặc chọn biến môi trường.");
        }

        options.Extraction.ApiKey = Secret("extraction", current.Extraction.ApiKey, options.Extraction.Provider == current.Extraction.Provider, options.Extraction.Provider);
        options.Embedding.ApiKey = Secret("embedding", current.Embedding.ApiKey, options.Embedding.Provider == current.Embedding.Provider, options.Embedding.Provider);
        options.Jev.ApiKey = Secret("jev", current.Jev.ApiKey, true, "TypeSafe");

        try { options.Validate(); }
        catch (InvalidOperationException) { throw new ArgumentException("Mô hình, vùng AWS Bedrock, số chiều Vector, Guardrail hoặc ngân sách AI nằm ngoài giới hạn cho phép."); }

        ValidateBedrockRegionCompatibility(options.Extraction, "phân tích");
        ValidateBedrockRegionCompatibility(options.Embedding, "vector");
        ValidateEmbeddingDimensionsCompatibility(options.Embedding, options.Bedrock.EmbeddingDimensions);

        if (options.Enabled && !options.Ready)
        {
            if (AiModelOptions.UsesEnvironmentApiKey(options.Extraction.ApiKey))
                throw new ArgumentException($"Chưa tìm thấy biến môi trường {(options.Extraction.Provider == "OpenAI" ? "OPENAI_API_KEY" : "GEMINI_API_KEY / GOOGLE_API_KEY")} trên máy chủ. Hãy nhập trực tiếp khóa API Web Platform vào ô Khóa API.");
            throw new ArgumentException("Cần cấu hình đủ mô hình và khóa API (OpenAI sk-..., Google Gemini AIza..., hoặc IAM Role / AWS Credentials cho Bedrock) trước khi bật phân tích AI.");
        }
        if ((options.Embedding.Model.Length > 0 || (!string.IsNullOrEmpty(options.Embedding.ApiKey) && !AwsSigV4.UsesAmbientCredentials(options.Embedding.ApiKey) && !AiModelOptions.UsesEnvironmentApiKey(options.Embedding.ApiKey))) && !options.Embedding.Configured)
        {
            if (AiModelOptions.UsesEnvironmentApiKey(options.Embedding.ApiKey))
                throw new ArgumentException($"Chưa tìm thấy biến môi trường {(options.Embedding.Provider == "OpenAI" ? "OPENAI_API_KEY" : "GEMINI_API_KEY / GOOGLE_API_KEY")} cho mô hình Vector. Hãy nhập trực tiếp khóa API Web Platform.");
            throw new ArgumentException("Mô hình vector và thông tin xác thực cần được cấu hình cùng nhau.");
        }
        return options;
    }

    private static void ValidateEmbeddingDimensionsCompatibility(AiModelOptions embedding, int? dims)
    {
        if (dims == null || string.IsNullOrWhiteSpace(embedding.Model)) return;
        var model = embedding.NormalizedModel.ToLowerInvariant();
        if (embedding.Provider == "Bedrock")
        {
            if (model.StartsWith("cohere.", StringComparison.Ordinal) || model.Contains(".cohere.", StringComparison.Ordinal))
            {
                if (model.Contains("embed-v4", StringComparison.Ordinal))
                {
                    if (dims is not (256 or 512 or 1024 or 1536))
                        throw new ArgumentException("Mô hình Cohere Embed v4 hỗ trợ 256, 512, 1024 hoặc 1536 chiều — hoặc chọn 'Mặc định của mô hình'.");
                }
                else if (dims != 1024)
                {
                    throw new ArgumentException("Mô hình Cohere Embed v3 cố định 1024 chiều — hãy chọn 'Mặc định của mô hình' hoặc 1024.");
                }
            }
            else if (dims is not (256 or 512 or 1024))
            {
                throw new ArgumentException("Mô hình Bedrock Titan Text Embeddings v2 chỉ hỗ trợ 256, 512 hoặc 1024 chiều.");
            }
        }
        else if (embedding.Provider == "OpenAI")
        {
            if (model.Contains("ada-002", StringComparison.Ordinal) && dims != 1536)
                throw new ArgumentException("Mô hình OpenAI text-embedding-ada-002 cố định 1536 chiều — hãy chọn 'Mặc định của mô hình'.");
            if (model.Contains("3-small", StringComparison.Ordinal) && dims > 1536)
                throw new ArgumentException("Mô hình OpenAI text-embedding-3-small hỗ trợ tối đa 1536 chiều (256 / 512 / 768 / 1024 / 1536).");
        }
        else if (embedding.Provider == "Gemini")
        {
            if (model.Contains("text-embedding-004", StringComparison.Ordinal) && dims > 768)
                throw new ArgumentException("Mô hình Google Gemini text-embedding-004 hỗ trợ tối đa 768 chiều (256 / 512 / 768).");
        }
    }

    private static string DescribeProviderAuth(AiModelOptions cfg) => cfg.Provider switch
    {
        "Bedrock" => DescribeBedrockAuth(cfg.ApiKey),
        "OpenAI" => AiModelOptions.UsesEnvironmentApiKey(cfg.ApiKey) ? "env-openai-key" : "openai-api-key",
        "Gemini" => AiModelOptions.UsesEnvironmentApiKey(cfg.ApiKey) ? "env-gemini-key" : "gemini-api-key",
        _ => "api-key"
    };

    private static void ValidateBedrockRegionCompatibility(AiModelOptions modelOptions, string roleLabel)
    {
        if (modelOptions.Provider != "Bedrock" || string.IsNullOrWhiteSpace(modelOptions.Model)) return;
        var model = modelOptions.Model.Trim().ToLowerInvariant();
        var region = modelOptions.EffectiveRegion.Trim().ToLowerInvariant();
        if (model.StartsWith("apac.", StringComparison.Ordinal) && !region.StartsWith("ap-", StringComparison.Ordinal))
            throw new ArgumentException($"Inference Profile {roleLabel} '{modelOptions.Model}' (tiền tố apac.*) yêu cầu AWS Region Châu Á - Thái Bình Dương (ví dụ ap-southeast-1), hiện đang chọn '{modelOptions.EffectiveRegion}'.");
        if (model.StartsWith("us.", StringComparison.Ordinal) && !region.StartsWith("us-", StringComparison.Ordinal))
            throw new ArgumentException($"Inference Profile {roleLabel} '{modelOptions.Model}' (tiền tố us.*) yêu cầu AWS Region Hoa Kỳ (ví dụ us-east-1 hoặc us-west-2), hiện đang chọn '{modelOptions.EffectiveRegion}'.");
        if (model.StartsWith("eu.", StringComparison.Ordinal) && !region.StartsWith("eu-", StringComparison.Ordinal))
            throw new ArgumentException($"Inference Profile {roleLabel} '{modelOptions.Model}' (tiền tố eu.*) yêu cầu AWS Region Châu Âu (ví dụ eu-central-1), hiện đang chọn '{modelOptions.EffectiveRegion}'.");
        if (model.StartsWith("amazon.titan-embed-", StringComparison.Ordinal) && region == "ap-southeast-1")
            throw new ArgumentException("Mô hình Amazon Titan Text Embeddings không khả dụng tại vùng ap-southeast-1 (Singapore). Hãy chọn cohere.embed-multilingual-v3 hoặc global.cohere.embed-v4:0 cho ap-southeast-1, hoặc chuyển Embedding Region sang us-east-1 / ap-northeast-1.");
    }

    private static string DescribeBedrockAuth(string? apiKey)
    {
        if (AwsSigV4.UsesAmbientCredentials(apiKey))
        {
            if (apiKey != null && apiKey.Trim().StartsWith("aws-profile:", StringComparison.OrdinalIgnoreCase))
                return "aws-shared-profile";
            if (!AwsSigV4.HasCredentialSource(apiKey) && AwsSigV4.HasAmbientBearerToken())
                return "bedrock-bearer-token";
            return "iam-or-ambient";
        }
        return AwsSigV4.IsExplicitBearerToken(apiKey) ? "bedrock-bearer-token" : "sigv4-access-key";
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
            service.ProbeAsync(BusinessEndpoints.UserId(c), input, ct)).RequireRateLimiting("admin-probe");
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

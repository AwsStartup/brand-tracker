using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record PipelineSampleItem(string Id, string Text, string? ParentId = "post", string? Author = null, long? Likes = null);
public sealed record PipelinePreviewInput(
    Dictionary<string, JsonElement>? Values = null,
    string? BrandFocus = null,
    string PostTitle = "Thảo luận thương hiệu mẫu",
    PipelineSampleItem[]? Samples = null);

public static class AnalysisPipelineEndpoints
{
    private static readonly string[] AllowedKeys =
    [
        "filterPlaceholders", "filterGiveawaySpam", "filterAffiliatePromo", "minMeaningfulChars",
        "enforceApprovedBrandProfile", "retainAmbiguousBrandMentions",
        "semanticDedupeEnabled", "semanticDedupeCosineThreshold",
        "localSentimentEnabled", "polarityDeadzoneMargin", "minPolarizedConfidence",
        "clauseMixedSplittingEnabled", "negativePriorityBoost", "clauseMixedPriorityBoost",
        "skipPurePraiseInExtraction", "praiseSkipMinConfidence",
        "maxCandidatePosts", "maxSampledComments", "verifyCitationsStrict",
        "generatePlaybooks", "maxPlaybookActionsPerFinding"
    ];

    public static void MapAnalysisPipelineEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/pipeline-config", (HttpContext c, AnalysisPipelineConfigService service, CancellationToken ct) =>
            service.ReadGroupAsync(BusinessEndpoints.UserId(c), ct));

        app.MapPost("/api/admin/pipeline-config/validate", async (HttpContext c, SystemConfigInput input, AnalysisPipelineConfigService service, CancellationToken ct) =>
        {
            await service.RequireAdminAsync(BusinessEndpoints.UserId(c), ct);
            var normalized = Normalize(input.Values);
            return new { Valid = true, Values = normalized, Hash = EvidencePolicies.Hash(AnalysisPipelinePolicies.Kind, JsonSerializer.Serialize(normalized, Intelligence.Json)) };
        });

        app.MapPost("/api/admin/pipeline-config/draft", (HttpContext c, SystemConfigInput input, AnalysisPipelineConfigService service, CancellationToken ct) =>
            service.SaveAsync(BusinessEndpoints.UserId(c), input, false, ct));

        app.MapPost("/api/admin/pipeline-config/publish", (HttpContext c, SystemConfigInput input, AnalysisPipelineConfigService service, CancellationToken ct) =>
            service.SaveAsync(BusinessEndpoints.UserId(c), input, true, ct));

        app.MapPost("/api/admin/pipeline-config/rollback", (HttpContext c, SystemConfigRollback input, AnalysisPipelineConfigService service, CancellationToken ct) =>
            service.RollbackAsync(BusinessEndpoints.UserId(c), input, ct));

        app.MapPost("/api/admin/pipeline-config/preview", (HttpContext c, PipelinePreviewInput input, AnalysisPipelineConfigService service, CancellationToken ct) =>
            service.PreviewAsync(BusinessEndpoints.UserId(c), input, ct));
    }

    public static AnalysisPipelinePolicy Normalize(Dictionary<string, JsonElement>? values)
    {
        if (values == null || values.Count == 0 || values.Keys.Except(AllowedKeys, StringComparer.Ordinal).Any())
            throw new ArgumentException("Cần cung cấp các trường cấu hình phễu lọc & xử lý AI hợp lệ.");

        var d = AnalysisPipelinePolicy.Default;
        bool Flag(string k, bool fallback) => !values.TryGetValue(k, out var v) ? fallback
            : v.ValueKind is JsonValueKind.True or JsonValueKind.False ? v.GetBoolean()
            : throw new ArgumentException("Trường bật/tắt không hợp lệ: " + k);

        int Int(string k, int fallback) => !values.TryGetValue(k, out var v) ? fallback
            : v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n) ? n
            : throw new ArgumentException("Trường số nguyên không hợp lệ: " + k);

        double Num(string k, double fallback) => !values.TryGetValue(k, out var v) ? fallback
            : v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var n) && double.IsFinite(n) ? Math.Round(n, 4)
            : throw new ArgumentException("Trường số thực không hợp lệ: " + k);

        var policy = new AnalysisPipelinePolicy(
            FilterPlaceholders: Flag("filterPlaceholders", d.FilterPlaceholders),
            FilterGiveawaySpam: Flag("filterGiveawaySpam", d.FilterGiveawaySpam),
            FilterAffiliatePromo: Flag("filterAffiliatePromo", d.FilterAffiliatePromo),
            MinMeaningfulChars: Int("minMeaningfulChars", d.MinMeaningfulChars),
            EnforceApprovedBrandProfile: Flag("enforceApprovedBrandProfile", d.EnforceApprovedBrandProfile),
            RetainAmbiguousBrandMentions: Flag("retainAmbiguousBrandMentions", d.RetainAmbiguousBrandMentions),
            SemanticDedupeEnabled: Flag("semanticDedupeEnabled", d.SemanticDedupeEnabled),
            SemanticDedupeCosineThreshold: Num("semanticDedupeCosineThreshold", d.SemanticDedupeCosineThreshold),
            LocalSentimentEnabled: Flag("localSentimentEnabled", d.LocalSentimentEnabled),
            PolarityDeadzoneMargin: Num("polarityDeadzoneMargin", d.PolarityDeadzoneMargin),
            MinPolarizedConfidence: Num("minPolarizedConfidence", d.MinPolarizedConfidence),
            ClauseMixedSplittingEnabled: Flag("clauseMixedSplittingEnabled", d.ClauseMixedSplittingEnabled),
            NegativePriorityBoost: Int("negativePriorityBoost", d.NegativePriorityBoost),
            ClauseMixedPriorityBoost: Int("clauseMixedPriorityBoost", d.ClauseMixedPriorityBoost),
            SkipPurePraiseInExtraction: Flag("skipPurePraiseInExtraction", d.SkipPurePraiseInExtraction),
            PraiseSkipMinConfidence: Num("praiseSkipMinConfidence", d.PraiseSkipMinConfidence),
            MaxCandidatePosts: Int("maxCandidatePosts", d.MaxCandidatePosts),
            MaxSampledComments: Int("maxSampledComments", d.MaxSampledComments),
            VerifyCitationsStrict: Flag("verifyCitationsStrict", d.VerifyCitationsStrict),
            GeneratePlaybooks: Flag("generatePlaybooks", d.GeneratePlaybooks),
            MaxPlaybookActionsPerFinding: Int("maxPlaybookActionsPerFinding", d.MaxPlaybookActionsPerFinding));

        policy.Validate();
        return policy;
    }
}

public sealed class AnalysisPipelineConfigService(
    ProblemDbContext db,
    AnalysisPipelinePolicies policies,
    QualityPolicies qualityPolicies,
    SentimentHealth sentimentHealth,
    SemanticHealth semanticHealth,
    ILocalSentimentClassifier? localSentiment = null)
{
    public async Task RequireAdminAsync(Guid actor, CancellationToken ct)
    {
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == actor && u.Role == "Admin" && !u.Disabled, ct))
            throw new BusinessException(403, "Chỉ quản trị viên đang hoạt động được cấu hình phễu lọc và AI.");
    }

    public async Task<object> ReadGroupAsync(Guid actor, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var snap = await policies.ReadAsync(ct);
        var p = snap.Policy;
        var history = await db.Set<SystemConfigRevision>().AsNoTracking()
            .Where(r => r.Kind == AnalysisPipelinePolicies.Kind)
            .OrderByDescending(r => r.Revision).Take(50)
            .Select(r => (object)new { r.Revision, r.State, r.CreatedUtc, Actor = r.ActorId, r.Hash, r.RestoredFrom })
            .ToArrayAsync(ct);

        var group = new ConfigGroup(
            AnalysisPipelinePolicies.Kind,
            "Phễu lọc đa tầng Pre-AI & Xử lý Insight",
            "Điều chỉnh đầy đủ 5 tầng lọc trước khi gọi AI (Lọc nhiễu MXH -> Thực thể thương hiệu -> Gom trùng ngữ nghĩa -> Cảm xúc ONNX cục bộ -> Ngân sách tổng hợp & Playbook). Thay đổi có hiệu lực ngay cho lượt phân tích mới.",
            "NextOperation",
            "Available",
            snap.Revision,
            snap.Hash,
            [
                new("filterPlaceholders", "Tầng 1 · Lọc bình luận chấm hóng / xin giá", "boolean", p.FilterPlaceholders, "Loại các câu '.', 'hóng', 'ib giá' không mang thông tin vấn đề."),
                new("filterGiveawaySpam", "Tầng 1 · Lọc bình luận minigame / câu tương tác", "boolean", p.FilterGiveawaySpam, "Loại bình luận tag bạn bè, số may mắn, chia sẻ công khai."),
                new("filterAffiliatePromo", "Tầng 1 · Lọc link tiếp thị liên kết / spam quảng cáo", "boolean", p.FilterAffiliatePromo, "Loại link rút gọn affiliate và spam kéo nhóm."),
                new("minMeaningfulChars", "Tầng 1 · Số ký tự chữ/số tối thiểu", "number", p.MinMeaningfulChars, "Bình luận ngắn hơn ngưỡng (trừ câu đồng tình có ngữ cảnh cha) sẽ bỏ qua phân tích.", 1, 80),
                new("enforceApprovedBrandProfile", "Tầng 2 · Lọc sai đối tượng theo Hồ sơ Thương hiệu", "boolean", p.EnforceApprovedBrandProfile, "Tự động loại bình luận khớp từ khóa loại trừ của thương hiệu đã duyệt."),
                new("retainAmbiguousBrandMentions", "Tầng 2 · Giữ bình luận trùng tên mơ hồ kèm cờ cảnh báo", "boolean", p.RetainAmbiguousBrandMentions, "Khi tắt, các câu trùng tên chưa rõ thương hiệu sẽ bị loại trước khi gọi AI."),
                new("semanticDedupeEnabled", "Tầng 3 · Gom nhóm bình luận gần trùng ngữ nghĩa (E5)", "boolean", p.SemanticDedupeEnabled, "Gom seeding/copypasta biến thể câu chữ bằng vector 384 chiều."),
                new("semanticDedupeCosineThreshold", "Tầng 3 · Ngưỡng tương đồng Cosine gom trùng", "number", p.SemanticDedupeCosineThreshold, "Từ 0.80 đến 0.99 (mặc định 0.93).", 0, 1, Step: 0.01),
                new("localSentimentEnabled", "Tầng 4 · Bật mô hình cảm xúc ONNX INT8 cục bộ", "boolean", p.LocalSentimentEnabled, "Chấm 2 cực tính + vùng đệm trung tính + tách mệnh đề Mixed miễn phí trước AI."),
                new("polarityDeadzoneMargin", "Tầng 4 · Biên độ vùng đệm trung tính (Dead-zone)", "number", p.PolarityDeadzoneMargin, "Khoảng cách |Tích cực - Tiêu cực| tối thiểu để gán cực tính rõ (0.02 - 0.45).", 0, 1, Step: 0.01),
                new("minPolarizedConfidence", "Tầng 4 · Ngưỡng tự tin tối thiểu chốt cực tính", "number", p.MinPolarizedConfidence, "Dưới ngưỡng này bình luận được giữ ở Neutral/NeedsReview (0.35 - 0.95).", 0, 1, Step: 0.01),
                new("clauseMixedSplittingEnabled", "Tầng 4 · Tách mệnh đề đối lập phát hiện Khen/Chê đan xen", "boolean", p.ClauseMixedSplittingEnabled, "Tách câu qua 'nhưng', 'tuy nhiên', 'mà', 'but', 'however' để không bỏ sót vế chê."),
                new("negativePriorityBoost", "Tầng 4 · Điểm cộng ưu tiên bình luận Tiêu cực", "number", p.NegativePriorityBoost, "Cộng điểm ưu tiên đọc/trích xuất cho phản ánh tiêu cực (0 - 25).", 0, 25),
                new("clauseMixedPriorityBoost", "Tầng 4 · Điểm cộng ưu tiên bình luận Khen chê đan xen", "number", p.ClauseMixedPriorityBoost, "Cộng điểm ưu tiên cho câu vừa khen vừa góp ý lỗi (0 - 30).", 0, 30),
                new("skipPurePraiseInExtraction", "Tầng 4 · Tiết kiệm chi phí AI: Bỏ qua câu thuần khen khi trích xuất lỗi", "boolean", p.SkipPurePraiseInExtraction, "Không tốn lượt gọi LLM trích xuất vấn đề trên bình luận khen ngắn không có từ khóa lỗi."),
                new("praiseSkipMinConfidence", "Tầng 4 · Ngưỡng tự tin tối thiểu để bỏ qua câu thuần khen", "number", p.PraiseSkipMinConfidence, "Từ 0.50 đến 0.99 (mặc định 0.80).", 0, 1, Step: 0.01),
                new("maxCandidatePosts", "Tầng 5 · Số bài thảo luận tối đa chọn mỗi lượt tổng hợp", "number", p.MaxCandidatePosts, "Giới hạn số bài AI đọc sâu trong một lượt trả lời (1 - 8).", 1, 8),
                new("maxSampledComments", "Tầng 5 · Ngân sách bình luận mẫu đưa vào AI", "number", p.MaxSampledComments, "Tổng số bình luận ưu tiên đóng gói vào prompt tổng hợp (10 - 120).", 10, 120),
                new("verifyCitationsStrict", "Tầng 5 · Kiểm chứng chéo trích dẫn nguyên văn (VerifyAsync)", "boolean", p.VerifyCitationsStrict, "Bắt buộc AI kiểm toán độc lập loại bỏ kết luận không khớp trích dẫn gốc."),
                new("generatePlaybooks", "Tầng 5 · Tự động sinh Playbook giải pháp & hành động gợi ý", "boolean", p.GeneratePlaybooks, "Sinh danh sách hành động khắc phục, bộ phận phụ trách và chỉ số kiểm chứng cho CRM."),
                new("maxPlaybookActionsPerFinding", "Tầng 5 · Số hành động gợi ý tối đa mỗi phát hiện", "number", p.MaxPlaybookActionsPerFinding, "Từ 1 đến 5 hành động cụ thể trên mỗi vấn đề.", 1, 5)
            ],
            history);

        return new
        {
            Group = group,
            Policy = p,
            Runtime = new
            {
                LocalSentiment = await sentimentHealth.ReadAsync(ct),
                LocalSemantic = await semanticHealth.ReadAsync(ct)
            }
        };
    }

    public async Task<SystemConfigRevision> SaveAsync(Guid actor, SystemConfigInput input, bool publish, CancellationToken ct)
    {
        var policy = AnalysisPipelineEndpoints.Normalize(input.Values);
        var json = JsonSerializer.Serialize(policy, Intelligence.Json);
        return await AppendAsync(actor, input.ExpectedRevision, json, publish, null, ct);
    }

    public async Task<SystemConfigRevision> RollbackAsync(Guid actor, SystemConfigRollback input, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var prev = await db.Set<SystemConfigRevision>().AsNoTracking()
            .SingleOrDefaultAsync(r => r.Kind == AnalysisPipelinePolicies.Kind && r.Revision == input.TargetRevision && r.State == "Published", ct)
            ?? throw new BusinessException(404, "Không tìm thấy phiên bản cấu hình phễu lọc đã xuất bản.");
        var decoded = AnalysisPipelinePolicies.Decode(prev);
        var canonical = JsonSerializer.Serialize(decoded, Intelligence.Json);
        return await AppendAsync(actor, input.ExpectedRevision, canonical, true, input.TargetRevision, ct);
    }

    private async Task<SystemConfigRevision> AppendAsync(Guid actor, int expected, string json, bool publish, int? restoredFrom, CancellationToken ct)
    {
        if (expected < 0) throw new ArgumentException("Phiên bản không hợp lệ.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var resource = "system-config:" + AnalysisPipelinePolicies.Kind;
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Pipeline config busy',1;", ct);
        await RequireAdminAsync(actor, ct);
        var pointer = await db.Set<SystemConfigPointer>().SingleOrDefaultAsync(p => p.Kind == AnalysisPipelinePolicies.Kind, ct);
        if (pointer != null) await db.Entry(pointer).ReloadAsync(ct);
        if ((pointer?.Revision ?? 0) != expected)
            throw new BusinessException(409, "Cấu hình phễu lọc đã thay đổi. Hãy tải lại trước khi lưu.");

        var nextRev = (await db.Set<SystemConfigRevision>().Where(r => r.Kind == AnalysisPipelinePolicies.Kind).MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1;
        var revision = new SystemConfigRevision
        {
            Kind = AnalysisPipelinePolicies.Kind,
            Revision = nextRev,
            ValuesJson = json,
            Hash = EvidencePolicies.Hash(AnalysisPipelinePolicies.Kind, json),
            State = publish ? "Published" : "Draft",
            ActorId = actor,
            RestoredFrom = restoredFrom
        };
        db.Add(revision);
        await db.SaveChangesAsync(ct);
        if (publish)
        {
            if (pointer == null) db.Add(new SystemConfigPointer { Kind = AnalysisPipelinePolicies.Kind, Revision = nextRev });
            else pointer.Revision = nextRev;
        }
        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actor,
            Action = publish ? restoredFrom == null ? "PipelineConfigPublished" : "PipelineConfigRolledBack" : "PipelineConfigDrafted",
            Target = AnalysisPipelinePolicies.Kind,
            Note = $"revision={nextRev}; hash={revision.Hash}"
        });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return revision;
    }

    public async Task<object> PreviewAsync(Guid actor, PipelinePreviewInput input, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var samples = input.Samples ?? [];
        if (samples.Length is < 1 or > 50)
            throw new ArgumentException("Cần cung cấp từ 1 đến 50 bình luận mẫu để mô phỏng phễu lọc.");
        if (samples.Any(s => string.IsNullOrWhiteSpace(s.Id) || s.Id.Length > 80 || (s.Text?.Length ?? 0) > 2000))
            throw new ArgumentException("Mã mẫu tối đa 80 ký tự và nội dung mỗi bình luận tối đa 2.000 ký tự.");

        var candidatePolicy = input.Values is { Count: > 0 }
            ? AnalysisPipelineEndpoints.Normalize(input.Values)
            : (await policies.ReadAsync(ct)).Policy;
        var quality = qualityPolicies.Snapshot().Policy;
        var now = DateTime.UtcNow;

        var post = new Content
        {
            Id = "post",
            Kind = "Post",
            Source = "preview",
            Title = string.IsNullOrWhiteSpace(input.PostTitle) ? "Thảo luận mẫu" : input.PostTitle.Trim(),
            Body = "",
            Availability = "Available",
            ExpiresUtc = now.AddHours(24)
        };

        var commentRows = samples.Select(s => new Content
        {
            Id = s.Id.Trim(),
            PostId = "post",
            ParentId = string.IsNullOrWhiteSpace(s.ParentId) ? "post" : s.ParentId.Trim(),
            Kind = "Comment",
            Source = "preview",
            Author = string.IsNullOrWhiteSpace(s.Author) ? null : s.Author.Trim(),
            Body = s.Text ?? "",
            Score = s.Likes is { } l && l <= int.MaxValue ? (int)l : null,
            Availability = "Available",
            ExpiresUtc = now.AddHours(24)
        }).ToArray();

        var layer1Decisions = commentRows.ToDictionary(c => c.Id, c => SignalFilter.Evaluate(c, candidatePolicy), StringComparer.Ordinal);
        var keptAfterLayer1 = commentRows.Where(c => layer1Decisions[c.Id].Decision != "SkipAnalysis").ToArray();

        Dictionary<string, LocalSentimentHint>? rawSentiments = null;
        if (candidatePolicy.LocalSentimentEnabled && localSentiment != null && keptAfterLayer1.Length > 0)
        {
            try
            {
                var batch = await localSentiment.ClassifyAsync(
                    keptAfterLayer1.Select(c => new LocalSentimentItem(c.Id, c.Body ?? "")).ToArray(), ct);
                rawSentiments = batch.Results.ToDictionary(
                    r => r.Id,
                    r => new LocalSentimentHint(r.Sentiment, r.BinaryPolarity, r.NegativeScore, r.PositiveScore, r.MaxNegativeScore, r.Confidence, r.ClauseMixed, r.NeedsReview),
                    StringComparer.Ordinal);
            }
            catch
            {
                rawSentiments = null;
            }
        }

        var effectiveSentiments = PreAiFilterPipeline.ApplySentimentPolicy(rawSentiments, candidatePolicy);
        var report = CommentQuality.Assess(post, keptAfterLayer1, now, quality, effectiveSentiments, null, candidatePolicy);
        var assessmentMap = report.Comments.ToDictionary(a => a.ContentId, StringComparer.Ordinal);
        var selectedIds = CommentQuality.Select(report, Math.Min(candidatePolicy.MaxSampledComments, keptAfterLayer1.Length)).ToHashSet(StringComparer.Ordinal);

        var traceRows = commentRows.Select(c =>
        {
            var l1 = layer1Decisions[c.Id];
            assessmentMap.TryGetValue(c.Id, out var a);
            LocalSentimentHint? hint = null;
            effectiveSentiments?.TryGetValue(c.Id, out hint);
            var skipLlm = a != null && PreAiFilterPipeline.ShouldSkipProblemExtraction(c, hint, candidatePolicy);
            return new
            {
                c.Id,
                Preview = (c.Body ?? "").Length > 180 ? c.Body![..180] + "…" : c.Body ?? "",
                Layer1Decision = l1.Decision,
                Layer1Reasons = l1.Reasons,
                Sentiment = a?.Sentiment ?? "Skipped",
                BinaryPolarity = a?.BinaryPolarity,
                Confidence = a?.Confidence,
                ClauseMixed = hint?.ClauseMixed ?? false,
                NeedsReview = a?.NeedsReview ?? false,
                Priority = a?.Priority ?? 0,
                SelectedForSynthesis = selectedIds.Contains(c.Id),
                SkippedPaidExtraction = skipLlm
            };
        }).ToArray();

        return new
        {
            Policy = candidatePolicy,
            Summary = new
            {
                TotalSamples = commentRows.Length,
                PassedLayer1Hygiene = keptAfterLayer1.Length,
                FilteredNoise = commentRows.Length - keptAfterLayer1.Length,
                ScoredByLocalOnnx = effectiveSentiments?.Count ?? 0,
                SelectedForAi = selectedIds.Count,
                SkippedPurePraise = traceRows.Count(r => r.SkippedPaidExtraction)
            },
            Items = traceRows
        };
    }
}

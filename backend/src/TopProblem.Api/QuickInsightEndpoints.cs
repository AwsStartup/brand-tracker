using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record QuickThreadInsightInput(
    Guid? BrandId = null,
    string? Focus = null,
    string? Question = null,
    string? RequestKey = null);

public sealed record QuickBrandInsightInput(
    Guid? BrandId = null,
    string? Focus = null,
    string? Question = null,
    string? Source = null,
    string? RequestKey = null);

public sealed record ResolvedInsightTarget(
    string Focus,
    string ResolutionSource,
    Guid? BrandId = null,
    string? BrandName = null);

public static class QuickInsightEndpoints
{
    public static void MapQuickInsightEndpoints(this WebApplication app)
    {
        app.MapGet("/api/threads/{id}/latest-insight", async (
            string id,
            Guid? brandId,
            string? focus,
            HttpContext context,
            QuickInsightService service,
            BusinessOptions options,
            CancellationToken ct) =>
        {
            var actor = options.Enabled ? BusinessEndpoints.UserId(context) : (Guid?)null;
            var result = await service.ReadThreadLatestInsightAsync(id, actor, brandId, focus, ct);
            return result == null ? Results.NotFound() : Results.Ok(result);
        });

        app.MapPost("/api/threads/{id}/quick-insight", async (
            string id,
            QuickThreadInsightInput? input,
            HttpContext context,
            QuickInsightService service,
            BusinessOptions options,
            CancellationToken ct) =>
        {
            var actor = options.Enabled ? BusinessEndpoints.UserId(context) : (Guid?)null;
            var isAdmin = !options.Enabled || BusinessEndpoints.IsAdmin(context);
            var result = await service.RunThreadQuickInsightAsync(id, input ?? new(), actor, isAdmin, ct);
            return result == null ? Results.NotFound() : Results.Ok(result);
        });

        app.MapPost("/api/research/quick-insight", async (
            QuickBrandInsightInput? input,
            HttpContext context,
            QuickInsightService service,
            BusinessOptions options,
            CancellationToken ct) =>
        {
            var actor = options.Enabled ? BusinessEndpoints.UserId(context) : (Guid?)null;
            var isAdmin = !options.Enabled || BusinessEndpoints.IsAdmin(context);
            return Results.Ok(await service.RunBrandQuickInsightAsync(input ?? new(), actor, isAdmin, ct));
        });
    }
}

public sealed partial class QuickInsightService(
    ProblemDbContext db,
    ThreadIntelligence threadIntelligence,
    ResearchAnswerService answerService,
    ResearchAnswers researchAnswers,
    IntelligenceOptions intelligenceOptions,
    CommentQualityPolicy qualityPolicy,
    AnalysisPipelinePolicy pipelinePolicy,
    CorpusSentimentIndex? sentimentIndex = null)
{
    public async Task<object?> ReadThreadLatestInsightAsync(
        string postId,
        Guid? userId,
        Guid? brandId,
        string? explicitFocus,
        CancellationToken ct)
    {
        var rows = await threadIntelligence.RowsAsync(postId, ct);
        var now = DateTime.UtcNow;
        var post = rows.SingleOrDefault(c => c.Id == postId && c.Kind == "Post" && Intelligence.Available(c, now));
        if (post == null) return null;

        var target = await ResolveThreadTargetAsync(post, userId, brandId, explicitFocus, ct);
        var spotlight = await BuildLocalSpotlightAsync(post, rows, now, ct);
        var latestAnswer = await FindLatestFreshThreadAnswerAsync(postId, userId, ct);

        return new
        {
            PostId = post.Id,
            PostTitle = post.Title ?? "",
            Source = post.Source,
            IsSyntheticFixture = post.Source == "fixture",
            AiReady = intelligenceOptions.Ready && post.Source != "fixture",
            Target = target,
            LocalSpotlight = spotlight,
            LatestAiAnswer = latestAnswer
        };
    }

    public async Task<object?> RunThreadQuickInsightAsync(
        string postId,
        QuickThreadInsightInput input,
        Guid? userId,
        bool isAdmin,
        CancellationToken ct)
    {
        var rows = await threadIntelligence.RowsAsync(postId, ct);
        var now = DateTime.UtcNow;
        var post = rows.SingleOrDefault(c => c.Id == postId && c.Kind == "Post" && Intelligence.Available(c, now));
        if (post == null) return null;
        if (post.Source == "fixture")
            throw new BusinessException(409, "Bài mẫu thử nghiệm (fixture) chỉ dùng cho phễu lọc cục bộ; hãy chọn một bài viết thu thập thực tế để chạy tổng hợp AI.");

        var target = await ResolveThreadTargetAsync(post, userId, input.BrandId, input.Focus, ct);
        var qText = string.IsNullOrWhiteSpace(input.Question)
            ? $"Phân tích các vấn đề nổi bật của {target.Focus} trong bài thảo luận này, chỉ rõ khâu phát sinh lỗi, trích dẫn nguyên văn và gợi ý hành động khắc phục."
            : SanitizeSingleLine(input.Question, 480);

        var question = new ResearchQuestion(
            Q: qText,
            Mode: "feedback",
            Focus: target.Focus,
            PostIds: [post.Id]);

        var reqKey = string.IsNullOrWhiteSpace(input.RequestKey)
            ? "quick-thread:" + Guid.NewGuid().ToString("N")
            : input.RequestKey.Trim();

        var answer = await answerService.Answer(new ResearchAnswerRequest(question, reqKey), userId, isAdmin, ct);
        return new
        {
            PostId = post.Id,
            Target = target,
            Answer = answer
        };
    }

    public async Task<object> RunBrandQuickInsightAsync(
        QuickBrandInsightInput input,
        Guid? userId,
        bool isAdmin,
        CancellationToken ct)
    {
        var target = await ResolveCorpusTargetAsync(userId, input.BrandId, input.Focus, ct);
        var qText = string.IsNullOrWhiteSpace(input.Question)
            ? $"Người dùng đang phản ánh những vấn đề gì về {target.Focus}, lỗi nằm ở khâu nào và giải pháp ưu tiên cần xử lý ngay là gì?"
            : SanitizeSingleLine(input.Question, 480);

        var question = new ResearchQuestion(
            Q: qText,
            Mode: "feedback",
            Focus: target.Focus,
            Source: string.IsNullOrWhiteSpace(input.Source) ? null : input.Source.Trim());

        var reqKey = string.IsNullOrWhiteSpace(input.RequestKey)
            ? "quick-brand:" + Guid.NewGuid().ToString("N")
            : input.RequestKey.Trim();

        var answer = await answerService.Answer(new ResearchAnswerRequest(question, reqKey), userId, isAdmin, ct);
        return new
        {
            Target = target,
            Answer = answer
        };
    }

    private async Task<object> BuildLocalSpotlightAsync(
        Content post,
        IReadOnlyCollection<Content> rows,
        DateTime now,
        CancellationToken ct)
    {
        var liveComments = rows
            .Where(c => c.Kind == "Comment" && c.PostId == post.Id && c.Source == post.Source && Intelligence.Available(c, now))
            .ToArray();

        var skippedNoise = liveComments.Count(c => SignalFilter.Evaluate(c, pipelinePolicy).Decision == "SkipAnalysis");
        var rawSentiments = pipelinePolicy.LocalSentimentEnabled && sentimentIndex?.Enabled == true && liveComments.Length > 0
            ? await sentimentIndex.ReadOrClassifyAsync(liveComments.Take(400).ToArray(), ct)
            : null;
        var localSentiments = PreAiFilterPipeline.ApplySentimentPolicy(rawSentiments, pipelinePolicy);
        var report = CommentQuality.Assess(
            post,
            rows,
            now,
            qualityPolicy,
            localSentiments is { Count: > 0 } ? localSentiments : null,
            null,
            pipelinePolicy);

        var contentMap = rows.ToDictionary(c => c.Id, StringComparer.Ordinal);
        var negativeCount = report.Comments.Count(c => c.Sentiment is "Negative" or "NegativeCue");
        var mixedCount = report.Comments.Count(c => c.Sentiment is "Mixed" or "MixedCue");
        var positiveCount = report.Comments.Count(c => c.Sentiment is "Positive" or "PositiveCue");
        var neutralCount = report.Comments.Count(c => c.Sentiment == "Neutral");
        var painCandidateCount = report.Comments.Count(c => c.Roles.Contains("pain-candidate"));

        var complaintAssessments = report.Comments
            .Where(c => c.Sentiment is "Negative" or "Mixed" or "NegativeCue" or "MixedCue" ||
                (c.Sentiment == "Unknown" && c.Roles.Contains("pain-candidate")))
            .OrderByDescending(c => c.Priority)
            .ThenByDescending(c => c.NegativeScore ?? 0)
            .ThenBy(c => c.ContentId, StringComparer.Ordinal)
            .ToArray();

        var areaBuckets = complaintAssessments
            .Select(a =>
            {
                var body = contentMap.GetValueOrDefault(a.ContentId)?.Body ?? "";
                var area = RemediationPlaybookBuilder.InferImpactArea(body);
                return (Assessment: a, Body: body, Area: area);
            })
            .GroupBy(x => x.Area, StringComparer.Ordinal)
            .OrderByDescending(g => g.Count())
            .ThenBy(g => g.Key, StringComparer.Ordinal)
            .Take(3)
            .Select(g => new
            {
                ImpactArea = g.Key,
                AreaLabel = RemediationPlaybookBuilder.AreaLabel(g.Key),
                SuggestedOwnerRole = RemediationPlaybookBuilder.AreaOwner(g.Key),
                CommentCount = g.Count()
            })
            .ToArray();

        var topSignals = complaintAssessments
            .Take(4)
            .Select(a =>
            {
                var row = contentMap.GetValueOrDefault(a.ContentId);
                var body = row?.Body ?? "";
                var area = RemediationPlaybookBuilder.InferImpactArea(body);
                return new
                {
                    a.ContentId,
                    Author = row?.Author,
                    a.Sentiment,
                    a.Confidence,
                    a.Priority,
                    ImpactArea = area,
                    AreaLabel = RemediationPlaybookBuilder.AreaLabel(area),
                    Quote = ClipText(body, 280),
                    Permalink = row?.Permalink,
                    PublishedUtc = row?.CreatedUtc
                };
            })
            .ToArray();

        return new
        {
            SourceKind = "local-pre-ai-0-token",
            Label = "Điểm nóng phản ánh từ phễu lọc cục bộ (xem ngay · 0 token)",
            ObservedComments = report.Observed,
            KeptComments = Math.Max(0, report.Observed - skippedNoise),
            SkippedNoise = skippedNoise,
            LocalSentimentScored = report.LocalSentimentCount,
            NegativeCount = negativeCount,
            MixedCount = mixedCount,
            PositiveCount = positiveCount,
            NeutralCount = neutralCount,
            PainCandidateCount = painCandidateCount,
            SuspectedAreas = areaBuckets,
            TopSignals = topSignals
        };
    }

    private async Task<ResearchAnswer?> FindLatestFreshThreadAnswerAsync(
        string postId,
        Guid? userId,
        CancellationToken ct)
    {
        var owner = userId?.ToString("N") ?? "local-workspace";
        var now = DateTime.UtcNow;
        var needle = "|" + postId + "|";

        var candidates = await db.ResearchAnswerRuns.AsNoTracking()
            .Where(r => r.OwnerKey == owner && r.State == "Complete" && r.AnswerJson != null && r.ExpiresUtc > now && r.PostKeys.Contains(needle))
            .OrderByDescending(r => r.CreatedUtc)
            .Take(8)
            .ToArrayAsync(ct);

        if (candidates.Length == 0) return null;

        // Prefer single-post synthesis dedicated to this thread before multi-post corpus answers.
        var ordered = candidates
            .OrderByDescending(r =>
            {
                try
                {
                    var q = JsonSerializer.Deserialize<ResearchQuestion>(r.QuestionJson, Intelligence.Json);
                    return q?.PostIds is { Length: 1 } p && p[0] == postId;
                }
                catch
                {
                    return false;
                }
            })
            .ThenByDescending(r => r.CreatedUtc);

        foreach (var candidate in ordered)
        {
            if (!await researchAnswers.FreshAsync(candidate, ct)) continue;
            var parsed = JsonSerializer.Deserialize<ResearchAnswer>(candidate.AnswerJson!, Intelligence.Json);
            if (parsed != null)
                return ResearchReuse.Replay(parsed, candidate.Id, candidate.CachedFromId ?? candidate.Id, candidate.ExpiresUtc);
        }
        return null;
    }

    private async Task<ResolvedInsightTarget> ResolveThreadTargetAsync(
        Content post,
        Guid? userId,
        Guid? brandId,
        string? explicitFocus,
        CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(explicitFocus))
        {
            var clean = SanitizeFocus(explicitFocus);
            if (clean.Length > 0)
                return new ResolvedInsightTarget(clean, "explicit-focus");
        }

        var brands = userId.HasValue
            ? await db.Set<CrmBrand>().AsNoTracking()
                .Where(b => b.UserId == userId.Value)
                .OrderByDescending(b => b.UpdatedUtc)
                .ToArrayAsync(ct)
            : [];

        if (brandId.HasValue)
        {
            var picked = brands.FirstOrDefault(b => b.Id == brandId.Value)
                ?? throw new BusinessException(404, "Không tìm thấy thương hiệu đã chọn trong không gian làm việc của bạn.");
            return new ResolvedInsightTarget(SanitizeFocus(picked.Name), "selected-brand", picked.Id, picked.Name);
        }

        var haystack = $"{post.Topic} {post.Title} {post.Body}".ToLowerInvariant();
        foreach (var b in brands)
        {
            var name = SanitizeFocus(b.Name);
            if (name.Length >= 2 && haystack.Contains(name.ToLowerInvariant(), StringComparison.Ordinal))
                return new ResolvedInsightTarget(name, "matched-post-brand", b.Id, b.Name);
        }

        if (!string.IsNullOrWhiteSpace(post.Topic))
        {
            var topicFocus = SanitizeFocus(post.Topic);
            if (topicFocus.Length > 0)
            {
                var matchingBrand = brands.FirstOrDefault(b => string.Equals(SanitizeFocus(b.Name), topicFocus, StringComparison.OrdinalIgnoreCase));
                return new ResolvedInsightTarget(topicFocus, "post-topic", matchingBrand?.Id, matchingBrand?.Name);
            }
        }

        if (brands.Length > 0)
        {
            var primary = brands[0];
            return new ResolvedInsightTarget(SanitizeFocus(primary.Name), "primary-workspace-brand", primary.Id, primary.Name);
        }

        var fallback = SanitizeFocus(post.Title) is { Length: > 0 } t ? t
            : SanitizeFocus(post.Community) is { Length: > 0 } comm ? comm
            : "Thương hiệu đang khảo sát";
        return new ResolvedInsightTarget(fallback, "post-title-fallback");
    }

    private async Task<ResolvedInsightTarget> ResolveCorpusTargetAsync(
        Guid? userId,
        Guid? brandId,
        string? explicitFocus,
        CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(explicitFocus))
        {
            var clean = SanitizeFocus(explicitFocus);
            if (clean.Length > 0)
                return new ResolvedInsightTarget(clean, "explicit-focus");
        }

        var brands = userId.HasValue
            ? await db.Set<CrmBrand>().AsNoTracking()
                .Where(b => b.UserId == userId.Value)
                .OrderByDescending(b => b.UpdatedUtc)
                .ToArrayAsync(ct)
            : [];

        if (brandId.HasValue)
        {
            var picked = brands.FirstOrDefault(b => b.Id == brandId.Value)
                ?? throw new BusinessException(404, "Không tìm thấy thương hiệu đã chọn trong không gian làm việc của bạn.");
            return new ResolvedInsightTarget(SanitizeFocus(picked.Name), "selected-brand", picked.Id, picked.Name);
        }

        if (brands.Length > 0)
        {
            var primary = brands[0];
            return new ResolvedInsightTarget(SanitizeFocus(primary.Name), "primary-workspace-brand", primary.Id, primary.Name);
        }

        var now = DateTime.UtcNow;
        var recentTopic = await db.Contents.AsNoTracking()
            .Where(c => c.Kind == "Post" && c.Availability == "Available" && c.ExpiresUtc > now && c.Topic != null && c.Topic != "")
            .OrderByDescending(c => c.CreatedUtc)
            .Select(c => c.Topic)
            .FirstOrDefaultAsync(ct);

        if (!string.IsNullOrWhiteSpace(recentTopic))
        {
            var cleanTopic = SanitizeFocus(recentTopic);
            if (cleanTopic.Length > 0)
                return new ResolvedInsightTarget(cleanTopic, "recent-corpus-topic");
        }

        throw new ArgumentException("Hãy tạo Hồ sơ thương hiệu hoặc nhập tên thương hiệu cần kiểm tra để AI phân tích.");
    }

    private static string SanitizeFocus(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "";
        var cleaned = ControlOrWhitespace().Replace(raw, " ").Trim();
        return ClipText(cleaned, 80, addEllipsis: false);
    }

    private static string SanitizeSingleLine(string raw, int max)
    {
        var cleaned = ControlOrWhitespace().Replace(raw, " ").Trim();
        return ClipText(cleaned, max, addEllipsis: false);
    }

    private static string ClipText(string text, int max, bool addEllipsis = true)
    {
        if (text.Length <= max) return text;
        var cut = char.IsHighSurrogate(text[max - 1]) ? max - 1 : max;
        return addEllipsis ? text[..Math.Max(0, cut - 1)].TrimEnd() + "…" : text[..cut].TrimEnd();
    }

    [GeneratedRegex(@"[\p{Cc}\s]+")]
    private static partial Regex ControlOrWhitespace();
}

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

        app.MapGet("/api/insights/issue-radar", async (
            Guid? brandId,
            string? focus,
            string? source,
            int? days,
            HttpContext context,
            QuickInsightService service,
            BusinessOptions options,
            CancellationToken ct) =>
        {
            var actor = options.Enabled ? BusinessEndpoints.UserId(context) : (Guid?)null;
            return Results.Ok(await service.ReadCorpusIssueRadarAsync(actor, brandId, focus, source, days, ct));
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
        var spotlight = await BuildLocalSpotlightAsync(post, rows, target, userId, now, ct);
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

    public async Task<object> ReadCorpusIssueRadarAsync(
        Guid? userId,
        Guid? brandId,
        string? explicitFocus,
        string? source,
        int? days,
        CancellationToken ct)
    {
        if (days.HasValue && days.Value is < 1 or > 365)
            throw new ArgumentException("Khoảng thời gian khảo sát phải từ 1 đến 365 ngày.");

        var now = DateTime.UtcNow;
        ResolvedInsightTarget resolved;
        try
        {
            resolved = await ResolveCorpusTargetAsync(userId, brandId, explicitFocus, ct);
        }
        catch (ArgumentException)
        {
            resolved = new ResolvedInsightTarget("Kho hội thoại hiện có", "corpus-wide");
        }

        var postsQuery = db.Contents.AsNoTracking()
            .Where(c => c.Kind == "Post" && c.Availability == "Available" && c.ExpiresUtc > now);

        if (!string.IsNullOrWhiteSpace(source))
        {
            var src = source.Trim().ToLowerInvariant();
            postsQuery = postsQuery.Where(c => c.Source == src);
        }

        if (days.HasValue)
        {
            var cutoff = now.AddDays(-days.Value);
            postsQuery = postsQuery.Where(c => (c.CreatedUtc ?? c.RetrievedUtc) >= cutoff);
        }

        var candidatePosts = await postsQuery
            .OrderByDescending(c => c.RetrievedUtc)
            .ThenBy(c => c.Id)
            .Take(80)
            .ToArrayAsync(ct);

        // Prefer real collected posts over synthetic demo fixtures when real posts exist.
        if (candidatePosts.Any(p => p.Source != "fixture"))
            candidatePosts = candidatePosts.Where(p => p.Source != "fixture").ToArray();

        Content[] scopedPosts = candidatePosts;
        BrandIdentityDefinition? approvedProfile = null;
        var enforceProfile = false;
        if (resolved.ResolutionSource != "corpus-wide" && !string.IsNullOrWhiteSpace(resolved.Focus) && candidatePosts.Length > 0)
        {
            approvedProfile = await ResolveBrandIdentityProfileAsync(userId, resolved, ct);
            enforceProfile = approvedProfile != null && pipelinePolicy.EnforceApprovedBrandProfile;
            var terms = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { resolved.Focus };
            if (!string.IsNullOrWhiteSpace(resolved.BrandName)) terms.Add(resolved.BrandName);
            if (approvedProfile != null)
            {
                terms.Add(approvedProfile.CanonicalName);
                foreach (var al in approvedProfile.Aliases.Where(a => a.Status == "Approved" && !string.IsNullOrWhiteSpace(a.Value)))
                    terms.Add(al.Value);
            }
            var needles = terms.Where(t => t.Trim().Length >= 2).Select(t => t.Trim().ToLowerInvariant()).ToArray();
            if (needles.Length > 0)
            {
                var directMatches = candidatePosts.Where(p =>
                {
                    var hay = $"{p.Topic} {p.Title} {p.Body} {p.Community}".ToLowerInvariant();
                    var matchedNeedle = needles.Any(n => hay.Contains(n, StringComparison.Ordinal));
                    var matchedDomain = approvedProfile?.Domains is { Length: > 0 } doms &&
                        !string.IsNullOrWhiteSpace(p.Permalink) &&
                        doms.Any(d => p.Permalink.Contains(d, StringComparison.OrdinalIgnoreCase));
                    if (!matchedNeedle && !matchedDomain) return false;

                    if (enforceProfile)
                    {
                        var postDecision = SafeMatchBrandIdentity(approvedProfile!, $"{p.Title}\n{p.Body}".Trim(), p.Permalink);
                        if (postDecision.Status == "Unrelated" && postDecision.ExclusionMatches.Length > 0)
                            return false;
                        if (postDecision.Status == "Ambiguous" && !pipelinePolicy.RetainAmbiguousBrandMentions)
                            return false;
                    }
                    return true;
                }).ToArray();

                // Always union multi-brand comparison threads whose comments discuss the target brand (not only when directMatches is empty).
                var directIds = directMatches.Select(d => d.Id).ToHashSet(StringComparer.Ordinal);
                var remainingPosts = directMatches.Length >= 40
                    ? []
                    : candidatePosts.Where(p => !directIds.Contains(p.Id)).ToArray();

                if (remainingPosts.Length > 0)
                {
                    var remIds = remainingPosts.Select(p => p.Id).ToArray();
                    var candidateComments = await db.Contents.AsNoTracking()
                        .Where(c => c.Kind == "Comment" && c.PostId != null && remIds.Contains(c.PostId) && c.Availability == "Available" && c.ExpiresUtc > now && c.Body != null)
                        .Select(c => new { PostId = c.PostId!, Body = c.Body!, c.Permalink })
                        .Take(1200)
                        .ToListAsync(ct);

                    var postMap = remainingPosts.ToDictionary(p => p.Id, StringComparer.Ordinal);
                    var commentMatchPostIds = candidateComments
                        .Where(x =>
                        {
                            if (!needles.Any(n => x.Body.ToLowerInvariant().Contains(n, StringComparison.Ordinal)))
                                return false;
                            if (!enforceProfile) return true;
                            var parentPost = postMap.GetValueOrDefault(x.PostId);
                            var parentText = parentPost == null ? null : $"{parentPost.Title}\n{parentPost.Body}".Trim();
                            var dec = SafeMatchBrandIdentity(approvedProfile!, x.Body, x.Permalink, parentText, parentPost?.Permalink);
                            if (dec.Status == "Unrelated" && dec.ExclusionMatches.Length > 0) return false;
                            if (dec.Status == "Ambiguous" && !pipelinePolicy.RetainAmbiguousBrandMentions) return false;
                            return dec.Status == "Related" || dec.Status == "Ambiguous";
                        })
                        .Select(x => x.PostId)
                        .ToHashSet(StringComparer.Ordinal);

                    scopedPosts = directMatches
                        .Concat(remainingPosts.Where(p => commentMatchPostIds.Contains(p.Id)))
                        .ToArray();
                }
                else
                {
                    scopedPosts = directMatches;
                }
            }
        }

        scopedPosts = scopedPosts.Take(40).ToArray();
        var postIds = scopedPosts.Select(p => p.Id).ToArray();

        var comments = postIds.Length == 0
            ? []
            : await db.Contents.AsNoTracking()
                .Where(c => c.Kind == "Comment" && c.PostId != null && postIds.Contains(c.PostId) && c.Availability == "Available" && c.ExpiresUtc > now)
                .OrderByDescending(c => c.Score)
                .ThenBy(c => c.Id)
                .Take(1600)
                .ToArrayAsync(ct);

        HashSet<string>? suppressRootPostIds = null;
        if (enforceProfile && scopedPosts.Length > 0)
        {
            var groupedComments = comments
                .Where(c => c.PostId != null)
                .GroupBy(c => c.PostId!, StringComparer.Ordinal)
                .ToDictionary(g => g.Key, g => g.ToArray(), StringComparer.Ordinal);

            var prunedPosts = new List<Content>(scopedPosts.Length);
            var prunedComments = new List<Content>(comments.Length);
            suppressRootPostIds = new HashSet<string>(StringComparer.Ordinal);
            foreach (var p in scopedPosts)
            {
                var pComments = groupedComments.GetValueOrDefault(p.Id) ?? [];
                var keptComments = SafeFilterCommentsByBrandIdentity(approvedProfile!, p, pComments, pipelinePolicy, out _);
                var postDecision = SafeMatchBrandIdentity(approvedProfile!, $"{p.Title}\n{p.Body}".Trim(), p.Permalink);
                var postExcluded = postDecision.Status == "Unrelated" && postDecision.ExclusionMatches.Length > 0;

                if (postExcluded && keptComments.Length == 0)
                    continue;

                if (postExcluded)
                    suppressRootPostIds.Add(p.Id);

                prunedPosts.Add(p);
                prunedComments.AddRange(keptComments);
            }
            scopedPosts = prunedPosts.ToArray();
            comments = prunedComments.ToArray();
            postIds = scopedPosts.Select(p => p.Id).ToArray();
        }

        var allContentIds = postIds.Concat(comments.Select(c => c.Id)).Distinct(StringComparer.Ordinal).ToArray();
        Dictionary<string, LocalSentimentHint>? cachedHints = null;
        if (pipelinePolicy.LocalSentimentEnabled && allContentIds.Length > 0)
        {
            var stored = await db.Set<ContentSentimentAssessment>().AsNoTracking()
                .Where(s => s.Space == CorpusSentimentIndex.Space && allContentIds.Contains(s.ContentId))
                .ToArrayAsync(ct);
            if (stored.Length > 0)
            {
                var rawMap = stored.ToDictionary(
                    s => s.ContentId,
                    s => new LocalSentimentHint(s.Sentiment, s.BinaryPolarity, s.NegativeScore, s.PositiveScore, s.MaxNegativeScore, s.Confidence, s.ClauseMixed, s.NeedsReview),
                    StringComparer.Ordinal);
                var adjusted = PreAiFilterPipeline.ApplySentimentPolicy(rawMap, pipelinePolicy);
                cachedHints = adjusted?.ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal);
            }
        }

        var radar = PostIssueDiagnostics.BuildCorpusRadar(
            new ResolvedCorpusRadarTarget(resolved.Focus, resolved.ResolutionSource, resolved.BrandId, resolved.BrandName),
            scopedPosts,
            comments,
            cachedHints,
            qualityPolicy,
            pipelinePolicy,
            now,
            suppressRootPostIds);

        return new
        {
            AiReady = intelligenceOptions.Ready,
            AsOfUtc = now,
            radar.Target,
            radar.Summary,
            radar.AspectMatrix,
            radar.Issues,
            radar.HotspotPosts
        };
    }

    private async Task<object> BuildLocalSpotlightAsync(
        Content post,
        IReadOnlyCollection<Content> rows,
        ResolvedInsightTarget target,
        Guid? userId,
        DateTime now,
        CancellationToken ct)
    {
        var liveComments = rows
            .Where(c => c.Kind == "Comment" && c.PostId == post.Id && c.Source == post.Source && Intelligence.Available(c, now))
            .ToArray();

        var skippedNoise = liveComments.Count(c => SignalFilter.Evaluate(c, pipelinePolicy).Decision == "SkipAnalysis");
        var hygieneComments = liveComments.Where(c => SignalFilter.Evaluate(c, pipelinePolicy).Decision != "SkipAnalysis").ToArray();

        var approvedProfile = await ResolveBrandIdentityProfileAsync(userId, target, ct);
        var brandExcluded = 0;
        var keptComments = hygieneComments;
        var suppressRootPostFriction = false;
        if (approvedProfile != null && pipelinePolicy.EnforceApprovedBrandProfile)
        {
            keptComments = SafeFilterCommentsByBrandIdentity(approvedProfile, post, hygieneComments, pipelinePolicy, out brandExcluded);
            var postDecision = SafeMatchBrandIdentity(approvedProfile, $"{post.Title}\n{post.Body}".Trim(), post.Permalink);
            if (postDecision.Status == "Unrelated" && postDecision.ExclusionMatches.Length > 0)
                suppressRootPostFriction = true;
        }

        var classifyTargets = keptComments.Take(400).Append(post).ToArray();
        var rawSentiments = pipelinePolicy.LocalSentimentEnabled && sentimentIndex?.Enabled == true
            ? await sentimentIndex.ReadOrClassifyAsync(classifyTargets, ct)
            : null;
        var localSentiments = PreAiFilterPipeline.ApplySentimentPolicy(rawSentiments, pipelinePolicy);
        var scopedRows = keptComments.Prepend(post).ToArray();
        var report = CommentQuality.Assess(
            post,
            scopedRows,
            now,
            qualityPolicy,
            localSentiments is { Count: > 0 } ? localSentiments : null,
            null,
            pipelinePolicy);

        var contentMap = scopedRows.DistinctBy(c => c.Id).ToDictionary(c => c.Id, StringComparer.Ordinal);
        var diagnostics = PostIssueDiagnostics.AnalyzeThread(post, report, contentMap, localSentiments, suppressRootPostFriction);

        var negativeCount = report.Comments.Count(c => c.Sentiment is "Negative" or "NegativeCue");
        var mixedCount = report.Comments.Count(c => c.Sentiment is "Mixed" or "MixedCue");
        var positiveCount = report.Comments.Count(c => c.Sentiment is "Positive" or "PositiveCue");
        var neutralCount = report.Comments.Count(c => c.Sentiment == "Neutral");
        var painCandidateCount = report.Comments.Count(c => PostIssueDiagnostics.IsFrictionText(contentMap.GetValueOrDefault(c.ContentId)?.Body, c.Sentiment))
            + (diagnostics.PostHasIssueSignal ? 1 : 0);

        var complaintAssessments = report.Comments
            .Where(c => c.Sentiment is "Negative" or "Mixed" or "NegativeCue" or "MixedCue" ||
                (c.Sentiment == "Unknown" && PostIssueDiagnostics.IsFrictionText(contentMap.GetValueOrDefault(c.ContentId)?.Body, c.Sentiment)))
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

        if (areaBuckets.Length == 0 && diagnostics.DetectedIssues.Length > 0)
        {
            areaBuckets = diagnostics.DetectedIssues
                .Take(3)
                .Select(d => new
                {
                    d.ImpactArea,
                    d.AreaLabel,
                    d.SuggestedOwnerRole,
                    CommentCount = d.EvidenceCount
                })
                .ToArray();
        }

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

        if (topSignals.Length == 0 && diagnostics.DetectedIssues.Length > 0)
        {
            topSignals = diagnostics.DetectedIssues
                .SelectMany(d => d.Evidence.Select(ev => new
                {
                    ev.ContentId,
                    ev.Author,
                    Sentiment = "NegativeCue",
                    Confidence = (double?)null,
                    Priority = 90,
                    d.ImpactArea,
                    d.AreaLabel,
                    ev.Quote,
                    ev.Permalink,
                    ev.PublishedUtc
                }))
                .DistinctBy(x => x.ContentId)
                .Take(4)
                .ToArray();
        }

        return new
        {
            SourceKind = "local-pre-ai-0-token",
            Label = "Điểm nóng phản ánh từ phễu lọc cục bộ (xem ngay · 0 token)",
            ObservedComments = liveComments.Length,
            KeptComments = keptComments.Length,
            SkippedNoise = skippedNoise,
            BrandExcluded = brandExcluded,
            LocalSentimentScored = report.LocalSentimentCount,
            NegativeCount = negativeCount,
            MixedCount = mixedCount,
            PositiveCount = positiveCount,
            NeutralCount = neutralCount,
            PainCandidateCount = painCandidateCount,
            PostHasIssueSignal = diagnostics.PostHasIssueSignal,
            PostImpactArea = diagnostics.PostImpactArea,
            PostAreaLabel = diagnostics.PostAreaLabel,
            PostExcerpt = diagnostics.PostExcerpt,
            AspectBreakdown = diagnostics.AspectBreakdown,
            DetectedIssues = diagnostics.DetectedIssues,
            Workarounds = diagnostics.Workarounds,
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

    private async Task<BrandIdentityDefinition?> ResolveBrandIdentityProfileAsync(
        Guid? userId,
        ResolvedInsightTarget target,
        CancellationToken ct)
    {
        if (userId.HasValue && target.BrandId.HasValue)
        {
            var direct = await db.Set<BrandIdentityProfile>().AsNoTracking()
                .FirstOrDefaultAsync(p => p.Id == target.BrandId.Value && p.UserId == userId.Value, ct);
            if (direct != null)
            {
                try
                {
                    var parsed = JsonSerializer.Deserialize<BrandIdentityDefinition>(direct.DefinitionJson, Intelligence.Json);
                    if (parsed is { ReviewStatus: "Approved" })
                        return BrandIdentityRules.Validate(parsed);
                }
                catch
                {
                    // Fall through to focus-based resolution if malformed.
                }
            }
        }
        return await PreAiFilterPipeline.ResolveApprovedBrandProfileAsync(db, target.Focus, ct);
    }

    private static BrandIdentityDecision SafeMatchBrandIdentity(
        BrandIdentityDefinition profile,
        string? text,
        string? url,
        string? parentText = null,
        string? parentUrl = null)
    {
        var safeText = ClipForIdentity(text);
        var safeParent = ClipForIdentity(parentText);
        var safeUrl = SafeHttpUrl(url);
        var safeParentUrl = SafeHttpUrl(parentUrl);
        return BrandIdentityRules.Match(profile, safeText, safeUrl, safeParent, safeParentUrl);
    }

    private static Content[] SafeFilterCommentsByBrandIdentity(
        BrandIdentityDefinition profile,
        Content post,
        Content[] comments,
        AnalysisPipelinePolicy policy,
        out int excludedCount)
    {
        excludedCount = 0;
        if (!policy.EnforceApprovedBrandProfile || comments.Length == 0) return comments;

        var byId = comments.Append(post).DistinctBy(c => c.Id).ToDictionary(c => c.Id, StringComparer.Ordinal);
        var postText = ClipForIdentity($"{post.Title}\n{post.Body}".Trim());
        var postUrl = SafeHttpUrl(post.Permalink);
        var kept = new List<Content>(comments.Length);

        foreach (var c in comments)
        {
            var parent = c.ParentId != null && byId.TryGetValue(c.ParentId, out var p) ? p : post;
            var parentText = parent.Id == post.Id
                ? postText
                : ClipForIdentity($"{parent.Title}\n{parent.Body}\n{postText}".Trim());
            var parentUrl = parent.Id == post.Id ? postUrl : SafeHttpUrl(parent.Permalink);

            var decision = SafeMatchBrandIdentity(profile, c.Body, c.Permalink, parentText, parentUrl);
            if (decision.Status == "Unrelated" && decision.ExclusionMatches.Length > 0)
            {
                excludedCount++;
                continue;
            }
            if ((decision.Status == "Ambiguous" || decision.MultipleTargets) && !policy.RetainAmbiguousBrandMentions)
            {
                excludedCount++;
                continue;
            }
            kept.Add(c);
        }
        return kept.ToArray();
    }

    private static string ClipForIdentity(string? text)
    {
        if (string.IsNullOrEmpty(text)) return "";
        if (text.Length <= 10000) return text;
        var cut = char.IsHighSurrogate(text[9999]) ? 9999 : 10000;
        return text[..cut];
    }

    private static string? SafeHttpUrl(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        if (trimmed.Length > 2048 || !Uri.TryCreate(trimmed, UriKind.Absolute, out var uri)) return null;
        if (uri.Scheme is not ("http" or "https") || uri.UserInfo.Length != 0 || uri.Host.Length == 0) return null;
        return uri.AbsoluteUri;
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

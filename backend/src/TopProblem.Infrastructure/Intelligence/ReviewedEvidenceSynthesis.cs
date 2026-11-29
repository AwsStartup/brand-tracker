using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed partial class ResearchAnswers
{
    public static ResearchSource[] ReviewedSources(ReviewedEvidence evidence, CommentQualityPolicy? policy = null)
    {
        var sources = new List<ResearchSource>();
        var rows = evidence.Anchors.Concat(evidence.Context).Append(evidence.Post).DistinctBy(c => c.Id).ToArray();
        var anchors = evidence.Anchors.Select(c => c.Id).ToHashSet(StringComparer.Ordinal);
        var assessments = CommentQuality.Assess(evidence.Post, rows.Where(c => c.Kind == "Comment"), DateTime.UtcNow, policy).Comments.ToDictionary(a => a.ContentId);
        foreach (var c in rows)
            foreach (var field in new[] { "title", "body" })
            {
                var text = field == "title" ? c.Title : c.Body; if (string.IsNullOrWhiteSpace(text)) continue;
                var selection = anchors.Contains(c.Id) ? "human-approved-anchor" : "approved-context-only";
                sources.Add(new("s" + sources.Count, c.Id, evidence.Post.Id, field, text, c.Source, c.ParentId, c.Permalink, c.CreatedUtc, false,
                    assessments.GetValueOrDefault(c.Id), new(evidence.Post.Id, "complete", c.ParentId == null || rows.Any(p => p.Id == c.ParentId), [], selection)));
            }
        if (sources.Count == 0 || sources.Sum(s => s.Text.Length) > 26000 || sources.Count > 300) throw new AnalysisException("ReviewInputTooLarge");
        return sources.ToArray();
    }

    private async Task<ResearchAnswer> ExecuteReviewedAsync(ResearchAnswerRun run, ResearchPlan plan, CancellationToken ct)
    {
        var evidence = await ReviewSnapshots.Load(db, plan.Scope.ReviewSnapshotId!.Value, ct);
        var sources = ReviewedSources(evidence, qualityPolicy);
        await StoreDependencies(run, evidence.Anchors.Concat(evidence.Context).Append(evidence.Post), ct);
        // No retrieval, semantic encoder, catalog examples or model selection can inspect unapproved text.
        var observer = new ExtractionObserver(async token => {
            await ReviewSnapshots.Load(db, evidence.Snapshot.Id, token);
            var changed = await db.ResearchAnswerRuns.Where(r => r.Id == run.Id && r.State == "Running" && r.ExpiresUtc > DateTime.UtcNow && r.ProviderCalls < 2)
                .ExecuteUpdateAsync(p => p.SetProperty(r => r.ProviderCalls, r => r.ProviderCalls + 1), token);
            if (changed == 0) throw new AnalysisException("ResearchStopped");
        }, async (input, output, token) => await db.ResearchAnswerRuns.Where(r => r.Id == run.Id).ExecuteUpdateAsync(p => p
            .SetProperty(r => r.InputTokens, r => r.InputTokens + (input ?? 0)).SetProperty(r => r.OutputTokens, r => r.OutputTokens + (output ?? 0))
            .SetProperty(r => r.UsageIncomplete, r => r.UsageIncomplete || input == null || output == null), token));
        var draft = await model.SynthesizeAsync(plan.Scope, sources, observer, ct); ValidateDraft(draft, sources);
        var anchors = sources.Where(s => s.Branch?.Selection == "human-approved-anchor").Select(s => s.Id).ToHashSet(StringComparer.Ordinal);
        if (draft.Findings.Any(f => !f.Evidence.Any(q => anchors.Contains(q.SourceId)))) throw new AnalysisException("ReviewAnchorCitationRequired");
        var findings = Array.Empty<ResearchFinding>(); var overview = "Chưa có kết luận đủ bằng chứng trong tập đã duyệt.";
        if (draft.Findings.Length > 0)
        {
            var verification = await model.VerifyAsync(plan.Scope, sources, draft, observer, ct);
            if (verification.SupportedFindings == null || verification.SupportedFindings.Any(i => i < 0 || i >= draft.Findings.Length)) throw new AnalysisException("InvalidResearchVerification");
            var map = sources.ToDictionary(s => s.Id);
            ResearchCitation Cite(ResearchQuote q) { var s = map[q.SourceId]; return new(s.ContentId, s.PostId, q.Quote, s.Field, s.Source, s.Permalink, s.PublishedUtc, s.Branch); }
            findings = verification.SupportedFindings.Distinct().Order().Select(i => draft.Findings[i]).Select(f => new ResearchFinding(f.Title, f.Observation, f.Inference, f.Hypothesis, f.ValidationStep,
                f.Evidence.Select(Cite).ToArray(), f.CounterEvidence.Select(Cite).ToArray(), 1, ResearchBranches.Basis(f, sources),
                RemediationPlaybookBuilder.Build(f, sources))).ToArray();
            if (findings.Length > 0) overview = verification.OverviewSupported && findings.Length == draft.Findings.Length ? draft.Overview : $"Có {findings.Length} phát hiện có dẫn chứng trong tập đã duyệt.";
        }
        await ReviewSnapshots.Load(db, evidence.Snapshot.Id, ct);
        return await Finish(run, plan, findings, overview, new(1, 0, 1, evidence.Anchors.Length, evidence.Anchors.Length, evidence.Context.Length + 1, true, "human-reviewed-snapshot-not-full-corpus"), [
            "Chỉ đọc bình luận đã duyệt và ngữ cảnh được xác nhận trong bản chốt, không tìm bổ sung ngoài phạm vi.",
            "Nhãn người đánh giá là quyết định sàng lọc, không xác nhận lời cáo buộc hoặc tính đúng của nguồn.",
            "Ngữ cảnh chỉ giúp đọc đúng lời gốc; không gán trải nghiệm của câu cha cho người trả lời.",
            "Một hội thoại và mẫu được chọn không đại diện thị trường; liên kết, tương tác và cảm xúc không chứng minh nhân quả.",
            "Giải pháp là đề xuất cần thử nghiệm; kết quả đã kiểm tra bằng model và trích dẫn, chưa thay thế thẩm định con người."
        ], ct);
    }
}

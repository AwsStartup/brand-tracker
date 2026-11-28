using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Constructed only on the server, after owner and original-content checks.
public sealed record PreparedTopicEvidence(string Fingerprint, ResearchSource[] Sources, Content[] Dependencies,
    Guid[] AnswerIds, string[] Warnings);

public sealed partial class ResearchAnswers
{
    public async Task<ResearchAnswer> ExecuteTopicAsync(ResearchAnswerRun run, ResearchPlan plan, PreparedTopicEvidence prepared, CancellationToken ct)
    {
        if (prepared.Sources.Length == 0 || prepared.Sources.Sum(s => s.Text.Length) > 26000)
            throw new AnalysisException("ResearchInputBudget");
        await StoreDependencies(run, prepared.Dependencies, ct);
        var receipt = await db.ResearchAnswerRuns.AsNoTracking().SingleAsync(r => r.Id == run.Id, ct);
        if (!await FreshAsync(receipt, ct)) throw new AnalysisException("ResearchEvidenceChanged");
        var observer = new ExtractionObserver(async token =>
        {
            var changed = await db.ResearchAnswerRuns.Where(r => r.Id == run.Id && r.State == "Running" && r.ExpiresUtc > DateTime.UtcNow && r.ProviderCalls < 2)
                .ExecuteUpdateAsync(p => p.SetProperty(r => r.ProviderCalls, r => r.ProviderCalls + 1), token);
            if (changed == 0) throw new AnalysisException("ResearchStopped");
        }, async (input, output, token) => await db.ResearchAnswerRuns.Where(r => r.Id == run.Id).ExecuteUpdateAsync(p => p
            .SetProperty(r => r.InputTokens, r => r.InputTokens + (input ?? 0))
            .SetProperty(r => r.OutputTokens, r => r.OutputTokens + (output ?? 0))
            .SetProperty(r => r.UsageIncomplete, r => r.UsageIncomplete || input == null || output == null), token));

        var sources = prepared.Sources;
        var draft = await model.SynthesizeAsync(plan.Scope, sources, observer, ct);
        ValidateDraft(draft, sources);
        var findings = Array.Empty<ResearchFinding>();
        var overview = "Chưa có kết luận chung đủ bằng chứng từ các kết quả đã chọn.";
        if (draft.Findings.Length > 0)
        {
            var review = await model.VerifyAsync(plan.Scope, sources, draft, observer, ct);
            if (review.SupportedFindings == null || review.SupportedFindings.Any(i => i < 0 || i >= draft.Findings.Length))
                throw new AnalysisException("InvalidResearchVerification");
            var map = sources.ToDictionary(s => s.Id);
            ResearchCitation Cite(ResearchQuote quote)
            {
                var s = map[quote.SourceId];
                return new(s.ContentId, s.PostId, quote.Quote, s.Field, s.Source, s.Permalink, s.PublishedUtc, s.Branch);
            }
            findings = review.SupportedFindings.Distinct().Order().Select(i => draft.Findings[i]).Select(f => new ResearchFinding(
                f.Title, f.Observation, f.Inference, f.Hypothesis, f.ValidationStep, f.Evidence.Select(Cite).ToArray(),
                f.CounterEvidence.Select(Cite).ToArray(), f.Evidence.Select(q => map[q.SourceId].PostId).Distinct().Count(),
                ResearchBranches.Basis(f, sources),
                RemediationPlaybookBuilder.Build(f, sources))).ToArray();
            if (findings.Length > 0) overview = review.OverviewSupported && findings.Length == draft.Findings.Length ? draft.Overview :
                $"Có {findings.Length} phát hiện được kiểm tra từ tập trích dẫn đã chọn. Xem bằng chứng và giới hạn của từng phát hiện.";
        }
        var posts = sources.Select(s => s.PostId).Distinct().Count();
        var comments = prepared.Dependencies.Count(c => c.Kind == "Comment");
        var coverage = new ResearchCoverage(posts, posts, posts, comments, comments, prepared.Dependencies.Length,
            true, "selected-saved-evidence-not-full-threads-not-population");
        var gaps = prepared.Warnings.Concat(new[] {
            $"Tổng hợp từ {prepared.AnswerIds.Length} kết quả đã lưu; chỉ đọc trích dẫn và ngữ cảnh được đóng gói, không đọc lại toàn bộ hội thoại.",
            "Các kết quả cũ có thể trùng nguồn. Số lần một comment được trích dẫn không phải số xác nhận độc lập.",
            "Không suy ra xu hướng xã hội, tỷ lệ thị trường hoặc quan hệ nhân quả từ tập bằng chứng này.",
            "Kiểm tra bằng model và trích dẫn nguyên văn chưa thay thế thẩm định của con người."
        }).ToArray();
        return await Finish(run, plan, findings, overview, coverage, gaps, ct, new(prepared.AnswerIds, prepared.Fingerprint));
    }
}

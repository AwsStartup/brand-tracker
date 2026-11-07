using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

// Read-only export. Labels are deliberately unknown until a person reviews the sources.
public sealed class TopicEvaluationExport(ProblemDbContext db, ResearchHistory history)
{
    public async Task<byte[]> Read(Guid topicId, Guid answerId, Guid user, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        if (!await db.Set<ResearchTopic>().AnyAsync(t => t.Id == topicId && t.UserId == user, ct) ||
            !await db.Set<ResearchTopicAnswer>().AnyAsync(a => a.TopicId == topicId && a.RunId == answerId, ct))
            throw new BusinessException(404, "Không tìm thấy kết quả trong chủ đề này.");
        var synthesis = await Snapshot(answerId, user, ct);
        var basis = synthesis.Answer.TopicSynthesis;
        if (basis == null || basis.AnswerIds.Length is < 2 or > 5 ||
            basis.AnswerIds.Distinct().Count() != basis.AnswerIds.Length || string.IsNullOrWhiteSpace(basis.Fingerprint))
            throw new BusinessException(409, "Chỉ xuất đánh giá cho bản tổng hợp có 2–5 kết quả nguồn.");
        var sources = new List<(ResearchAnswer Answer, ContentDependency[] Dependencies)>();
        foreach (var id in basis.AnswerIds) sources.Add(await Snapshot(id, user, ct));
        var dependencies = sources.Append(synthesis).SelectMany(s => s.Dependencies).ToArray();
        var ids = dependencies.Select(d => d.Id).Distinct().ToArray();
        if (ids.Length is < 1 or > 1000)
            throw new BusinessException(409, "Bộ ngữ cảnh phải có 1–1.000 nội dung; không xuất một phần để chấm điểm.");
        var rows = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id)).OrderBy(c => c.Id).ToArrayAsync(ct);
        var byId = rows.ToDictionary(c => c.Id);
        if (dependencies.Any(d => !byId.TryGetValue(d.Id, out var c) || c.Availability != "Available" || ContentRevisions.Observation(c) != d.Hash))
            throw new BusinessException(409, "Ngữ cảnh đã thay đổi hoặc bị gỡ. Không thể xuất bản đánh giá cũ.");
        var all = sources.Select(s => s.Answer).Append(synthesis.Answer).ToArray();
        if (all.SelectMany(a => a.Findings).SelectMany(f => f.Evidence.Concat(f.CounterEvidence)).Any(c => !byId.ContainsKey(c.ContentId)))
            throw new BusinessException(409, "Thiếu ngữ cảnh gốc của trích dẫn; không thể xuất bộ đánh giá đầy đủ.");
        var caseId = "topic-" + answerId.ToString("N");
        var bytes = JsonSerializer.SerializeToUtf8Bytes(new {
            schema_version = 1, kind = "topic-evaluation-export", exported_utc = DateTime.UtcNow,
            context_scope = "stored-dependencies-not-full-threads-not-exact-model-prompt",
            labeling_status = "pending-human-review",
            limitations = new[] {
                "Only saved complete syntheses are exported; this sample cannot measure the failure rate of all attempts.",
                "Context contains full stored dependency text, which can be wider than the excerpts sent to the model.",
                "No answerability, relevance, sentiment or correctness label is inferred from model output.",
                "Local export contains source text and links. Review/redact before sharing; no automatic upload." },
            cases = new[] { new {
                id = caseId, question = synthesis.Answer.Plan.Scope.Q, slice = "pending", label_source = "pending",
                split = "development", group_ids = rows.Select(c => c.PostId ?? c.Id).Distinct().Order().ToArray(),
                answerable = (bool?)null, required_aspects = Array.Empty<string>(),
                judgments = rows.ToDictionary(c => c.Id, _ => (int?)null),
                context = rows.Select(c => new { id = c.Id, text = string.Join("\n", new[] { c.Title, c.Body }.Where(s => !string.IsNullOrEmpty(s))),
                    title = c.Title, body = c.Body, parent_id = c.ParentId, post_id = c.PostId, source = c.Source,
                    kind = c.Kind, score = c.Score, reported_comments = c.ReportedComments, permalink = c.Permalink,
                    published_utc = c.CreatedUtc, observation_hash = ContentRevisions.Observation(c), version = c.Version }).ToArray()
            } },
            pairs = new[] { new { id = caseId, provenance = "recorded-output", execution_status = "complete",
                source_answers = sources.Select(s => s.Answer).ToArray(), synthesis = synthesis.Answer } }
        }, Intelligence.Json);
        if (bytes.Length > 2_000_000) throw new BusinessException(409, "Bộ đánh giá vượt 2 MB; không cắt bỏ ngữ cảnh để xuất.");
        await tx.CommitAsync(ct);
        return bytes;
    }

    private async Task<(ResearchAnswer Answer, ContentDependency[] Dependencies)> Snapshot(Guid id, Guid user, CancellationToken ct)
    {
        await history.Read(id, user, false, ct); // Owner + historical freshness, never AI or quota.
        var owner = user.ToString("N");
        var run = await db.ResearchAnswerRuns.AsNoTracking().SingleAsync(r => r.Id == id && r.OwnerKey == owner, ct);
        var answer = JsonSerializer.Deserialize<ResearchAnswer>(run.AnswerJson!, Intelligence.Json)!;
        if (run.CachedFromId != null || answer.Id != id)
            throw new BusinessException(409, "Hãy xuất từ kết quả gốc đã lưu, không dùng bản sao cache làm mẫu độc lập.");
        return (answer, JsonSerializer.Deserialize<ContentDependency[]>(run.DependenciesJson, Intelligence.Json) ?? []);
    }
}

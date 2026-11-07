using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record TopicSynthesisInput(Guid[] AnswerIds, int Revision, string? Fingerprint = null, string? RequestKey = null);
public sealed record TopicSynthesisPreview(string Fingerprint, ResearchQuestion Question, int Results, int Contents,
    int Posts, int TextCharacters, int MaxCalls, int MaxOutputTokensPerCall, int MaxResearchCredits, string[] Warnings);

public sealed class TopicSynthesisService(ProblemDbContext db, ResearchHistory history, ResearchAnswerService service, IntelligenceOptions intelligence)
{
    public async Task<TopicSynthesisPreview> Preview(Guid topicId, Guid user, TopicSynthesisInput input, CancellationToken ct)
    {
        var (question, evidence) = await Prepare(topicId, user, input, ct);
        return new(evidence.Fingerprint, question, evidence.AnswerIds.Length, evidence.Dependencies.Length,
            evidence.Sources.Select(s => s.PostId).Distinct().Count(), evidence.Sources.Sum(s => s.Text.Length), 2,
            intelligence.MaxOutputTokens, 1, evidence.Warnings);
    }

    public async Task<ResearchAnswer> Run(Guid topicId, Guid user, bool admin, TopicSynthesisInput input, CancellationToken ct)
    {
        var (question, evidence) = await Prepare(topicId, user, input, ct);
        if (input.Fingerprint != evidence.Fingerprint)
            throw new BusinessException(409, "Phạm vi hoặc bằng chứng đã đổi. Hãy xem lại bản chuẩn bị trước khi tổng hợp.");
        if (string.IsNullOrWhiteSpace(input.RequestKey) || input.RequestKey.Length > 100)
            throw new ArgumentException("Thiếu mã yêu cầu tổng hợp hợp lệ.");
        return await service.Answer(new(question, "topic:" + input.RequestKey), user, admin, ct, evidence);
    }

    private async Task<(ResearchQuestion, PreparedTopicEvidence)> Prepare(Guid topicId, Guid user, TopicSynthesisInput input, CancellationToken ct)
    {
        if (input.AnswerIds == null || input.AnswerIds.Length is < 2 or > 5 || input.AnswerIds.Distinct().Count() != input.AnswerIds.Length)
            throw new ArgumentException("Chọn 2–5 kết quả khác nhau.");
        var topic = await db.Set<ResearchTopic>().AsNoTracking().SingleOrDefaultAsync(t => t.Id == topicId && t.UserId == user, ct)
            ?? throw new BusinessException(404, "Không tìm thấy chủ đề này.");
        if (topic.Revision != input.Revision) throw new BusinessException(409, "Chủ đề đã đổi. Hãy tải lại trước khi tổng hợp.");
        var links = await db.Set<ResearchTopicAnswer>().Where(l => l.TopicId == topicId && input.AnswerIds.Contains(l.RunId)).CountAsync(ct);
        if (links != input.AnswerIds.Length) throw new BusinessException(404, "Kết quả chưa thuộc chủ đề của bạn.");
        var saved = new List<ResearchAnswer>();
        foreach (var id in input.AnswerIds.Order()) saved.Add(await history.Read(id, user, false, ct));
        if (saved.Select(a => a.Cache?.SourceId ?? a.Id).Distinct().Count() != saved.Count)
            throw new ArgumentException("Các lựa chọn trùng kết quả gốc.");
        var citations = saved.SelectMany(a => a.Findings).SelectMany(f => f.Evidence.Concat(f.CounterEvidence))
            .DistinctBy(c => (c.Source, c.ContentId, c.Field, c.Quote)).OrderBy(c => c.Source, StringComparer.Ordinal)
            .ThenBy(c => c.ContentId, StringComparer.Ordinal).ThenBy(c => c.Field, StringComparer.Ordinal).ThenBy(c => c.Quote, StringComparer.Ordinal).ToArray();
        if (citations.Length == 0) throw new BusinessException(409, "Các kết quả chưa có bằng chứng để tổng hợp.");
        var ids = citations.Select(c => c.ContentId).Concat(citations.Select(c => c.PostId)).Distinct().ToArray();
        var rows = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id)).ToDictionaryAsync(c => c.Id, ct);
        var sources = new List<ResearchSource>(); var used = new Dictionary<string, Content>();
        var now = DateTime.UtcNow;
        foreach (var c in citations)
        {
            if (!rows.TryGetValue(c.ContentId, out var row) || !Intelligence.Available(row, now) || row.Source != c.Source ||
                (row.Kind == "Post" ? row.Id : row.PostId) != c.PostId || c.Field is not ("title" or "body") ||
                string.IsNullOrWhiteSpace(c.Quote) || c.Quote.Length > 500 || !((c.Field == "title" ? row.Title : row.Body) ?? "").Contains(c.Quote, StringComparison.Ordinal))
                throw new BusinessException(409, "Trích dẫn không còn khớp nội dung gốc. Hãy nghiên cứu lại bằng chứng.");
            used[row.Id] = row;
            sources.Add(new("s" + sources.Count, row.Id, c.PostId, c.Field, c.Quote, row.Source, row.ParentId, row.Permalink,
                row.CreatedUtc, true, Branch: row.Kind == "Comment" ? new(null, "partial-text", false, [], "saved-citation") : null));
        }
        // Fetch bounded ancestor context too. Partial paths never become complete merely because a parent was found.
        var frontier = used.Values.Where(c => c.Kind == "Comment").ToArray();
        for (var depth = 0; depth < 3 && frontier.Length > 0; depth++)
        {
            var parents = frontier.Select(c => c.ParentId).Where(id => id != null && !used.ContainsKey(id)).Distinct().ToArray();
            var found = await db.Contents.AsNoTracking().Where(c => parents.Contains(c.Id)).ToArrayAsync(ct);
            frontier = found.Where(p => Intelligence.Available(p, now) && frontier.Any(c => c.ParentId == p.Id && c.Source == p.Source &&
                (p.Kind == "Post" ? p.Id == c.PostId : p.Kind == "Comment" && p.PostId == c.PostId))).ToArray();
            foreach (var parent in frontier)
            {
                rows[parent.Id] = parent;
                if (parent.Kind == "Post") continue;
                used[parent.Id] = parent;
                if (string.IsNullOrWhiteSpace(parent.Body)) continue;
                var length = Math.Min(parent.Body.Length, 1000); if (length < parent.Body.Length && char.IsHighSurrogate(parent.Body[length - 1])) length--;
                sources.Add(new("s" + sources.Count, parent.Id, parent.PostId!, "body", parent.Body[..length], parent.Source,
                    parent.ParentId, parent.Permalink, parent.CreatedUtc, length < parent.Body.Length,
                    Branch: new(null, "partial-text", false, [], "saved-citation-parent")));
            }
        }
        // Original post text supplies bounded context. Missing parents remain explicitly incomplete.
        foreach (var postId in citations.Select(c => c.PostId).Distinct().Order(StringComparer.Ordinal))
        {
            if (!rows.TryGetValue(postId, out var post) || post.Kind != "Post" || !Intelligence.Available(post, now) ||
                !citations.Any(c => c.PostId == post.Id && c.Source == post.Source)) continue;
            used[post.Id] = post;
            foreach (var field in new[] { "title", "body" })
            {
                var text = field == "title" ? post.Title : post.Body;
                if (string.IsNullOrWhiteSpace(text) || sources.Any(s => s.ContentId == post.Id && s.Field == field && s.Text == text)) continue;
                var length = Math.Min(text.Length, 1000); if (length < text.Length && char.IsHighSurrogate(text[length - 1])) length--;
                sources.Add(new("s" + sources.Count, post.Id, post.Id, field, text[..length], post.Source, null, post.Permalink, post.CreatedUtc, length < text.Length));
            }
        }
        if (sources.Sum(s => s.Text.Length) > 26000 || sources.Count > 180)
            throw new BusinessException(409, "Tập bằng chứng vượt giới hạn 26.000 ký tự hoặc 180 đoạn. Chọn ít kết quả hơn để tổng hợp.");
        for (var i = 0; i < sources.Count; i++)
            if (sources[i].Branch is { } branch)
                sources[i] = sources[i] with { Branch = branch with { ParentIncluded = sources.Any(s => s.ContentId == sources[i].ParentId && s.Source == sources[i].Source) } };
        var question = new ResearchQuestion(topic.Question, topic.Mode, topic.Focus, PostIds: citations.Select(c => c.PostId).Distinct().Order(StringComparer.Ordinal).ToArray());
        var plan = ResearchPlanning.Plan(question);
        if (plan.Status != "ready") throw new BusinessException(409, plan.Message);
        var warnings = new List<string> { "Chỉ tổng hợp các trích dẫn đã lưu và ngữ cảnh bài gốc; ngữ cảnh reply có thể chưa đầy đủ. Phát biểu thiếu ngữ cảnh không được suy diễn." };
        if (saved.Select(a => JsonSerializer.Serialize(a.Plan.Scope, Intelligence.Json)).Distinct().Count() > 1)
            warnings.Add("Các kết quả khác câu hỏi hoặc phạm vi. Tổng hợp sẽ bám câu hỏi hiện tại của chủ đề, không coi chênh lệch là tăng trưởng.");
        var fingerprint = Intelligence.Hash(JsonSerializer.Serialize(new { Version = "topic-evidence-v1", topic.Id, topic.Revision, question,
            Provider = ResearchReuse.Key(question, intelligence),
            Runs = saved.Select(a => new { a.Id, a.AsOfUtc }), sources,
            Revisions = used.Values.OrderBy(c => c.Id, StringComparer.Ordinal).Select(c => new { c.Id, Hash = ContentRevisions.Observation(c) }) }, Intelligence.Json));
        return (question, new(fingerprint, sources.ToArray(), used.Values.ToArray(), input.AnswerIds.Order().ToArray(), warnings.ToArray()));
    }
}

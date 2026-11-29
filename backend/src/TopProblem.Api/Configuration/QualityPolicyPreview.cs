using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record QualitySample(string Id, string Text, string? ParentId = "post", long? Likes = null, string? Author = null);
public sealed record QualityPreviewInput(int ExpectedRevision, Dictionary<string, JsonElement> Values, string Title, QualitySample[] Samples, int Limit = 20);
public sealed record QualityPreviewRow(string Id, string Text, int BeforePriority, int AfterPriority, int BeforeRank, int AfterRank,
    bool BeforeSelected, bool AfterSelected, string[] Roles, bool ContextComplete);
public sealed record QualityPreviewResult(int Revision, string CurrentHash, string CandidateHash, int Observed,
    int SelectedBefore, int SelectedAfter, int Entered, int Left, QualityPreviewRow[] Rows, string Status = "heuristic-unvalidated");

public sealed class QualityPolicyPreview(SystemConfigService config, QualityPolicies policies)
{
    public async Task<QualityPreviewResult> Read(Guid actor, QualityPreviewInput input, CancellationToken ct)
    {
        await config.RequireAdmin(actor, ct);
        var snapshot = QualityPolicies.Decode(await policies.PublishedAsync(ct));
        if (input.ExpectedRevision != snapshot.Revision) throw new BusinessException(409, "Chính sách đã thay đổi. Hãy tải lại trước khi so sánh.");
        var candidate = JsonSerializer.Deserialize<CommentQualityPolicy>(SystemConfigService.Normalize("quality", input.Values), Intelligence.Json)!;
        if (input.Title == null || input.Title.Trim().Length is < 1 or > 300 || input.Limit is < 1 or > 50 ||
            input.Samples == null || input.Samples.Length is < 1 or > 100 || input.Samples.Any(s => s == null ||
                string.IsNullOrWhiteSpace(s.Id) || s.Id.Length > 80 || s.Id == "post" || string.IsNullOrWhiteSpace(s.Text) || s.Text.Length > 2000 ||
                s.ParentId?.Length > 80 || s.Author?.Length > 160 || s.Likes < 0) ||
            input.Samples.Select(s => s.Id).Distinct(StringComparer.Ordinal).Count() != input.Samples.Length || input.Samples.Sum(s => s.Text.Length) > 50000)
            throw new ArgumentException("Mẫu thử cần 1–100 bình luận, tối đa 2000 ký tự mỗi bình luận, tổng 50000 ký tự và chọn 1–50 kết quả.");
        var now = DateTime.UtcNow;
        var post = new Content { Id = "post", PostId = "post", Kind = "Post", Source = "preview", Title = input.Title.Trim(), ExpiresUtc = now.AddHours(1) };
        var comments = input.Samples.Select(s => new Content { Id = s.Id, PostId = "post", ParentId = s.ParentId,
            Kind = "Comment", Source = "preview", Body = s.Text, Author = s.Author, RawJson = JsonSerializer.Serialize(new { engagement = new EngagementInfo(now, new() { ["likes"] = new(s.Likes) }, []) }, Intelligence.Json), ExpiresUtc = post.ExpiresUtc }).ToArray();
        var before = CommentQuality.Assess(post, comments, now, snapshot.Policy);
        var after = CommentQuality.Assess(post, comments, now, candidate);
        var selectedBefore = CommentQuality.Select(before, input.Limit).ToHashSet(StringComparer.Ordinal);
        var selectedAfter = CommentQuality.Select(after, input.Limit).ToHashSet(StringComparer.Ordinal);
        var rankedBefore = before.Comments.OrderByDescending(c => c.Priority).ThenBy(c => c.ContentId, StringComparer.Ordinal)
            .Select((c, i) => (c, rank: i + 1)).ToDictionary(x => x.c.ContentId, StringComparer.Ordinal);
        var rankedAfter = after.Comments.OrderByDescending(c => c.Priority).ThenBy(c => c.ContentId, StringComparer.Ordinal).ToArray();
        var texts = input.Samples.ToDictionary(s => s.Id, s => s.Text, StringComparer.Ordinal);
        var rows = rankedAfter.Select((c, i) => new QualityPreviewRow(c.ContentId, texts[c.ContentId], rankedBefore[c.ContentId].c.Priority,
            c.Priority, rankedBefore[c.ContentId].rank, i + 1, selectedBefore.Contains(c.ContentId), selectedAfter.Contains(c.ContentId), c.Roles, c.ContextComplete)).ToArray();
        return new(snapshot.Revision, snapshot.Policy.Fingerprint(), candidate.Fingerprint(), comments.Length,
            selectedBefore.Count, selectedAfter.Count, selectedAfter.Except(selectedBefore).Count(), selectedBefore.Except(selectedAfter).Count(), rows);
    }
}

using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record FeedbackChange(string Id, int Revision, string SourceRevision, string Decision = "NeedsReview", string Relevance = "Uncertain", string Sentiment = "Unknown", string Intent = "Unknown", string Aspect = "", string[]? Tags = null, string Note = "");
public sealed record FeedbackBulkInput(Guid BrandId, string OperationKey, FeedbackChange[] Changes);
public sealed record FeedbackSnapshotInput(Guid BrandId, string PreviewHash, string[] ApprovedContextIds, string[]? AnchorIds = null);
public sealed record FeedbackLabelsInput(Guid BrandId, string[]? ContentIds);
public sealed record FeedbackPreview(string Hash, string PolicyHash, ReviewSnapshotItem[] Items, object[] Context, int Anchors, DateTime ExpiresUtc);

public static class FeedbackReviewEndpoints
{
    public static void MapFeedbackReviewEndpoints(this WebApplication app)
    {
        app.MapGet("/api/threads/{id}/review", (string id, Guid brandId, int? offset, HttpContext c, FeedbackReviewService service, CancellationToken ct) => service.Read(BusinessEndpoints.UserId(c), id, brandId, offset ?? 0, ct, Selected(c)));
        app.MapPut("/api/threads/{id}/review", (string id, FeedbackBulkInput input, HttpContext c, FeedbackReviewService service, CancellationToken ct) => service.Save(BusinessEndpoints.UserId(c), id, input, ct));
        app.MapPost("/api/threads/{id}/review/labels", (string id, FeedbackLabelsInput input, HttpContext c, FeedbackReviewService service, CancellationToken ct) => service.Labels(BusinessEndpoints.UserId(c), id, input, ct));
        app.MapGet("/api/threads/{id}/review/preview", (string id, Guid brandId, HttpContext c, FeedbackReviewService service, CancellationToken ct) => service.Preview(BusinessEndpoints.UserId(c), id, brandId, ct, Selected(c)));
        app.MapPost("/api/threads/{id}/review/snapshots", (string id, FeedbackSnapshotInput input, HttpContext c, FeedbackReviewService service, CancellationToken ct) => service.Snapshot(BusinessEndpoints.UserId(c), id, input, ct));
    }
    private static string[]? Selected(HttpContext context) => context.Request.Query.TryGetValue("contentId", out var ids)
        ? ids.Select(id => id ?? "").ToArray() : null;
}

public sealed class FeedbackReviewService(ProblemDbContext db, EvidencePolicies policies, CorpusSentimentIndex? sentimentIndex = null)
{
    private async Task<(Guid Workspace, CrmBrand Brand, string Stamp)> Scope(Guid actor, Guid brand, CancellationToken ct)
    {
        if (!db.RequireWorkspaceContent || db.ContentActorId != actor || db.ContentWorkspaceId == null || !await WorkspaceContentAccess.CurrentAsync(db, ct)) throw new BusinessException(403, "Không còn quyền truy cập không gian làm việc.");
        var workspace = db.ContentWorkspaceId.Value;
        var row = await db.Set<CrmBrand>().AsNoTracking().SingleOrDefaultAsync(b => b.Id == brand && b.UserId == actor && b.WorkspaceId == workspace, ct) ?? throw new BusinessException(404, "Không tìm thấy thương hiệu.");
        var stamp = await db.BusinessUsers.Where(u => u.Id == actor && !u.Disabled).Select(u => u.SecurityStamp).SingleAsync(ct);
        if (db.AuthenticatedActorStampHash != null && db.AuthenticatedActorStampHash != Intelligence.Hash(stamp)) throw new BusinessException(403, "Phiên truy cập đã thay đổi.");
        return (workspace, row, Intelligence.Hash(stamp));
    }
    private async Task<Content> Post(string id, CancellationToken ct) => await db.Contents.AsNoTracking().SingleOrDefaultAsync(c => c.Id == id && c.Kind == "Post" && c.Availability == "Available" && c.ExpiresUtc > DateTime.UtcNow, ct)
        ?? throw new BusinessException(404, "Bài viết không còn khả dụng.");
    private IQueryable<Content> Comments(Content post) => db.Contents.AsNoTracking().Where(c => c.PostId == post.Id && c.Source == post.Source && c.Kind == "Comment" && c.Availability == "Available" && c.ExpiresUtc > DateTime.UtcNow);
    private IQueryable<FeedbackAnnotation> Annotations(Guid workspace, Guid brand, string post) => db.Set<FeedbackAnnotation>().Where(a => a.WorkspaceId == workspace && a.BrandId == brand && a.PostId == post);

    public async Task<object> Labels(Guid actor, string postId, FeedbackLabelsInput input, CancellationToken ct)
    {
        var ids = FeedbackSelection.Normalize(input.ContentIds) ?? throw new ArgumentException("Cần chỉ rõ tập phản hồi trong đồ thị.");
        var scope = await Scope(actor, input.BrandId, ct); var post = await Post(postId, ct);
        var comments = await Comments(post).Where(c => ids.Contains(c.Id) && c.FilterDecision != "Purge").OrderBy(c => c.Id).ToArrayAsync(ct);
        if (comments.Length != ids.Length) throw new BusinessException(404, "Có phản hồi không thuộc bài viết hoặc không còn quyền đọc. Hãy tải lại đồ thị.");
        var labels = await Annotations(scope.Workspace, input.BrandId, postId).AsNoTracking().Where(a => ids.Contains(a.ContentId)).ToDictionaryAsync(a => a.ContentId, StringComparer.Ordinal, ct);
        var stale = comments.Count(c => labels.TryGetValue(c.Id, out var a) && a.SourceRevision != ContentRevisions.Observation(c));
        return new { BrandId = input.BrandId, BrandName = scope.Brand.Name, PostId = postId,
            Counts = new { Comments = comments.Length, Annotated = labels.Count, Fresh = labels.Count - stale, Stale = stale, Unreviewed = comments.Length - labels.Count },
            Rows = comments.Select(c => new { c.Id, c.PostId, Review = labels.TryGetValue(c.Id, out var a) ? new {
                a.Decision, a.Relevance, a.Sentiment, a.Intent, a.Aspect, Tags = JsonSerializer.Deserialize<string[]>(a.TagsJson)!, a.Revision, a.SourceRevision,
                Stale = a.SourceRevision != ContentRevisions.Observation(c), a.UpdatedUtc } : null }).ToArray() };
    }

    public async Task<object> Read(Guid actor, string postId, Guid brand, int offset, CancellationToken ct, string[]? contentIds = null)
    {
        if (offset < 0 || offset > 5000) throw new ArgumentException("Trang không hợp lệ.");
        contentIds = FeedbackSelection.Normalize(contentIds);
        var scope = await Scope(actor, brand, ct); var post = await Post(postId, ct);
        var all = Comments(post); var query = contentIds == null ? all : all.Where(c => contentIds.Contains(c.Id));
        var total = await query.CountAsync(ct);
        if (contentIds != null && total != contentIds.Length) throw new BusinessException(404, "Tập đã chọn có phản hồi không thuộc bài viết hoặc không còn quyền đọc. Hãy chọn lại.");
        var rows = await query.OrderBy(c => c.Id).Skip(offset).Take(50).ToArrayAsync(ct);
        var labels = Annotations(scope.Workspace, brand, postId).AsNoTracking(); if (contentIds != null) labels = labels.Where(a => contentIds.Contains(a.ContentId));
        var annotations = await labels.ToArrayAsync(ct); var map = annotations.ToDictionary(a => a.ContentId, StringComparer.Ordinal);
        var ids = annotations.Select(a => a.ContentId).ToArray();
        var revisions = await query.Where(c => ids.Contains(c.Id)).ToArrayAsync(ct);
        var fresh = revisions.Where(c => map[c.Id].SourceRevision == ContentRevisions.Observation(c)).Select(c => map[c.Id]).ToArray();
        var included = fresh.Count(a => a.Decision == "Include" && a.Relevance == "Relevant");
        var excluded = fresh.Count(a => a.Decision == "Exclude");
        var stale = revisions.Count(c => map[c.Id].SourceRevision != ContentRevisions.Observation(c));
        var suggestedMap = sentimentIndex != null ? await sentimentIndex.ReadOrClassifyAsync(rows, ct) : new Dictionary<string, LocalSentimentHint>(StringComparer.Ordinal);
        return new { BrandId = brand, BrandName = scope.Brand.Name, Total = total, AvailableComments = contentIds == null ? total : await all.CountAsync(ct), SelectionIds = contentIds, Offset = offset, Limit = 50,
            Counts = new { Included = included, Excluded = excluded, NeedsReview = total - included - excluded, Stale = stale },
            Rows = rows.Select(c => {
                map.TryGetValue(c.Id, out var a);
                suggestedMap.TryGetValue(c.Id, out var hint);
                return new {
                    c.Id, c.Author, Text = c.Body ?? "", Revision = a?.Revision ?? 0, SourceRevision = ContentRevisions.Observation(c),
                    Stale = a != null && a.SourceRevision != ContentRevisions.Observation(c),
                    Decision = a?.Decision ?? "NeedsReview", Relevance = a?.Relevance ?? "Uncertain",
                    Sentiment = a?.Sentiment ?? "Unknown", Intent = a?.Intent ?? "Unknown", Aspect = a?.Aspect ?? "",
                    Tags = JsonSerializer.Deserialize<string[]>(a?.TagsJson ?? "[]")!, Note = a?.Note ?? "",
                    Origin = a == null ? "source" : "human", ContextOnly = false,
                    SuggestedSentiment = hint?.Sentiment,
                    SuggestedBinaryPolarity = hint?.BinaryPolarity,
                    SuggestedConfidence = hint?.Confidence,
                    SuggestedClauseMixed = hint?.ClauseMixed,
                    SuggestedNeedsReview = hint?.NeedsReview
                };
            }).ToArray() };
    }

    public async Task<object> Save(Guid actor, string postId, FeedbackBulkInput input, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.OperationKey) || input.OperationKey.Length > 128 || input.OperationKey.Any(char.IsControl) || input.Changes == null || input.Changes.Length is < 1 or > 50 || input.Changes.Select(c => c.Id).Distinct(StringComparer.Ordinal).Count() != input.Changes.Length) throw new ArgumentException("Mỗi lượt lưu cần mã riêng và từ 1 đến 50 bình luận khác nhau.");
        foreach (var c in input.Changes) Validate(c);
        var requestHash = Intelligence.Hash(JsonSerializer.Serialize(new { postId, input.BrandId, input.Changes }, Intelligence.Json));
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var scope = await Scope(actor, input.BrandId, ct);
        await Lock(scope.Workspace, ct); var post = await Post(postId, ct);
        var receipt = await db.Set<FeedbackReviewReceipt>().AsNoTracking().SingleOrDefaultAsync(r => r.WorkspaceId == scope.Workspace && r.UserId == actor && r.OperationKey == input.OperationKey, ct);
        if (receipt != null) { if (receipt.RequestHash != requestHash) throw new BusinessException(409, "Mã lưu đã được dùng cho thay đổi khác."); await tx.CommitAsync(ct); return new { Replayed = true, Revisions = JsonSerializer.Deserialize<Dictionary<string, int>>(receipt.ResultJson)! }; }
        var ids = input.Changes.Select(c => c.Id).ToArray(); var rows = await Comments(post).Where(c => ids.Contains(c.Id)).ToArrayAsync(ct);
        if (rows.Length != ids.Length) throw new BusinessException(404, "Có bình luận không thuộc bài viết hoặc không còn quyền đọc.");
        var annotations = await Annotations(scope.Workspace, input.BrandId, postId).Where(a => ids.Contains(a.ContentId)).ToArrayAsync(ct);
        var result = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var change in input.Changes)
        {
            var content = rows.Single(c => c.Id == change.Id); var a = annotations.SingleOrDefault(a => a.ContentId == change.Id);
            if ((a?.Revision ?? 0) != change.Revision || ContentRevisions.Observation(content) != change.SourceRevision) throw new BusinessException(409, "Nội dung hoặc nhãn duyệt đã thay đổi. Hãy tải lại để xem bản mới trước khi lưu.");
            if (a == null) { a = new() { WorkspaceId = scope.Workspace, UserId = actor, BrandId = input.BrandId, ContentId = change.Id, PostId = postId }; db.Add(a); }
            else await db.Entry(a).ReloadAsync(ct);
            if (a.Revision != change.Revision) throw new BusinessException(409, "Nhãn duyệt đã thay đổi. Hãy tải lại.");
            a.Revision++; a.SourceRevision = change.SourceRevision; a.Decision = change.Decision; a.Relevance = change.Relevance; a.Sentiment = change.Sentiment; a.Intent = change.Intent;
            a.Aspect = change.Aspect.Trim(); a.TagsJson = JsonSerializer.Serialize((change.Tags ?? []).Select(t => t.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToArray()); a.Note = change.Note.Trim(); a.UpdatedUtc = DateTime.UtcNow;
            result[a.ContentId] = a.Revision;
        }
        db.Add(new FeedbackReviewReceipt { WorkspaceId = scope.Workspace, UserId = actor, OperationKey = input.OperationKey, RequestHash = requestHash, ResultJson = JsonSerializer.Serialize(result) });
        db.BusinessAudit.Add(new BusinessAudit { ActorId = actor, Action = "FeedbackReviewed", Target = input.BrandId.ToString(), Note = "post=" + Intelligence.Hash(postId) + "; count=" + result.Count });
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); return new { Replayed = false, Revisions = result };
    }

    public async Task<FeedbackPreview> Preview(Guid actor, string postId, Guid brand, CancellationToken ct, string[]? contentIds = null)
    {
        contentIds = FeedbackSelection.Normalize(contentIds);
        var scope = await Scope(actor, brand, ct); var post = await Post(postId, ct); var policy = await policies.Read(ct);
        var annotations = await Annotations(scope.Workspace, brand, postId).AsNoTracking().ToArrayAsync(ct); var map = annotations.ToDictionary(a => a.ContentId, StringComparer.Ordinal);
        var selected = contentIds ?? annotations.Where(a => a.Decision == "Include" && a.Relevance == "Relevant").Select(a => a.ContentId).ToArray();
        if (selected.Length == 0 || selected.Length > policy.Review.MaxAnchors) throw new BusinessException(409, "Cần từ 1 đến " + policy.Review.MaxAnchors + " bình luận đã duyệt phù hợp thương hiệu.");
        var anchors = await Comments(post).Where(c => selected.Contains(c.Id)).OrderBy(c => c.Id).ToArrayAsync(ct);
        if (anchors.Length != selected.Length) throw new BusinessException(contentIds == null ? 409 : 404, "Tập đã chọn có phản hồi không còn khả dụng trong bài viết này.");
        if (anchors.Any(c => !map.TryGetValue(c.Id, out var a) || a.Decision != "Include" || a.Relevance != "Relevant" || a.SourceRevision != ContentRevisions.Observation(c))) throw new BusinessException(409, "Cần duyệt và xác nhận phù hợp thương hiệu cho từng phản hồi đã chọn. Hãy tải lại nếu nguồn đã đổi.");
        var context = new Dictionary<string, Content>(StringComparer.Ordinal) { [post.Id] = post };
        foreach (var anchor in anchors)
        {
            var parent = anchor.ParentId; var seen = new HashSet<string>(StringComparer.Ordinal) { anchor.Id }; var depth = 0;
            while (!string.IsNullOrEmpty(parent) && parent != post.Id)
            {
                if (!seen.Add(parent) || ++depth > policy.Review.MaxParentDepth) throw new BusinessException(409, "Chuỗi ngữ cảnh có vòng lặp hoặc vượt độ sâu cho phép.");
                var row = await Comments(post).SingleOrDefaultAsync(c => c.Id == parent, ct) ?? throw new BusinessException(409, "Thiếu bình luận cha. Cần bổ sung ngữ cảnh trước khi tổng hợp.");
                if (map.TryGetValue(row.Id, out var label) && label.Decision == "Exclude") throw new BusinessException(409, "Bằng chứng đang phụ thuộc bình luận cha đã bị loại. Hãy kiểm tra lại chuỗi ngữ cảnh.");
                if (!selected.Contains(row.Id)) context[row.Id] = row;
                if (context.Count > 320) throw new BusinessException(409, "Phần ngữ cảnh vượt giới hạn an toàn. Hãy chọn ít bằng chứng hơn.");
                parent = row.ParentId;
            }
        }
        var items = anchors.Select(c => new ReviewSnapshotItem(c.Id, ContentRevisions.Observation(c), false)).Concat(context.Values.Select(c => new ReviewSnapshotItem(c.Id, ContentRevisions.Observation(c), true))).OrderBy(i => i.ContentId, StringComparer.Ordinal).ToArray();
        var annotationHash = await ReviewSnapshots.AnnotationHash(db, scope.Workspace, brand, postId, ct);
        var hash = Intelligence.Hash(JsonSerializer.Serialize(new { scope.Workspace, actor, brand, scope.Brand.Revision, scope.Stamp, policy.ReviewHash, annotationHash, AnchorScope = contentIds == null ? "included-in-post" : "explicit-selection", items }, Intelligence.Json));
        var expiry = anchors.Concat(context.Values).Select(c => c.ExpiresUtc).Append(DateTime.UtcNow.AddMinutes(policy.Review.SnapshotMinutes)).Min();
        return new(hash, policy.ReviewHash, items, context.Values.OrderBy(c => c.Id, StringComparer.Ordinal).Select(c => (object)new { c.Id, Text = c.Kind == "Post" ? (c.Title + "\n" + c.Body) : c.Body, c.Kind, ContextOnly = true }).ToArray(), anchors.Length, expiry);
    }

    public async Task<object> Snapshot(Guid actor, string postId, FeedbackSnapshotInput input, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var scope = await Scope(actor, input.BrandId, ct); await Lock(scope.Workspace, ct);
        var preview = await Preview(actor, postId, input.BrandId, ct, input.AnchorIds);
        var required = preview.Items.Where(i => i.ContextOnly).Select(i => i.ContentId).Order(StringComparer.Ordinal).ToArray();
        if (preview.Hash != input.PreviewHash || input.ApprovedContextIds == null || !required.SequenceEqual(input.ApprovedContextIds.Order(StringComparer.Ordinal), StringComparer.Ordinal)) throw new BusinessException(409, "Bản xem trước đã thay đổi hoặc chưa xác nhận đầy đủ ngữ cảnh.");
        var snapshot = new FeedbackReviewSnapshot { WorkspaceId = scope.Workspace, UserId = actor, BrandId = input.BrandId, BrandRevision = scope.Brand.Revision, BrandName = scope.Brand.Name,
            PostId = postId, ActorStampHash = scope.Stamp, PolicyHash = preview.PolicyHash, Fingerprint = preview.Hash, ItemsJson = JsonSerializer.Serialize(preview.Items, Intelligence.Json),
            AnnotationHash = await ReviewSnapshots.AnnotationHash(db, scope.Workspace, input.BrandId, postId, ct), ExpiresUtc = preview.ExpiresUtc };
        db.Add(snapshot); await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return new { snapshot.Id, snapshot.Fingerprint, snapshot.ExpiresUtc, preview.Anchors, Context = required.Length };
    }
    private Task Lock(Guid workspace, CancellationToken ct)
    {
        var resource = "workspace-content:" + workspace.ToString("N");
        return db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Review busy',1;", ct);
    }
    private static void Validate(FeedbackChange c)
    {
        bool Has(string? v, params string[] values) => v != null && values.Contains(v, StringComparer.Ordinal);
        if (string.IsNullOrWhiteSpace(c.Id) || c.Id.Length > 180 || c.Revision < 0 || c.SourceRevision?.Length != 64 || !Has(c.Decision,"Include","Exclude","NeedsReview") || !Has(c.Relevance,"Relevant","Irrelevant","Uncertain") || !Has(c.Sentiment,"Positive","Negative","Neutral","Mixed","Unknown") || !Has(c.Intent,"Praise","Complaint","Question","Suggestion","Warning","Unknown")) throw new ArgumentException("Nhãn hoặc phiên bản không hợp lệ.");
        if (c.Decision == "Include" && c.Relevance != "Relevant") throw new ArgumentException("Chỉ đưa vào phân tích khi đã xác nhận phù hợp thương hiệu.");
        if (c.Aspect == null || c.Note == null || c.Aspect.Length > 120 || c.Note.Length > 500 || c.Aspect.Any(char.IsControl) || c.Note.Any(ch => char.IsControl(ch) && ch != '\n') || c.Tags is { Length: > 8 } || (c.Tags ?? []).Any(t => string.IsNullOrWhiteSpace(t) || t.Length > 40 || t.Any(char.IsControl))) throw new ArgumentException("Khía cạnh, nhãn hoặc ghi chú vượt giới hạn.");
    }
}

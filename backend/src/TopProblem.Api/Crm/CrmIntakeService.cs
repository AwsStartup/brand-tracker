using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class CrmIntakeService(ProblemDbContext db)
{
    internal sealed record Scope(Guid Workspace, CrmBrand Brand, string Stamp);
    private sealed record Dependency(string Id, int Version, string Hash, int ReviewRevision, bool Missing);
    internal sealed record Loaded(CrmIntakeEvidence Evidence, string Url);

    internal async Task<Scope> Authorize(Guid actor, Guid brand, CancellationToken ct)
    {
        if (!db.RequireWorkspaceContent || db.ContentActorId != actor || db.ContentWorkspaceId == null ||
            !await WorkspaceContentAccess.CurrentAsync(db, ct)) throw new BusinessException(403, "Không còn quyền truy cập không gian làm việc.");
        var row = await db.Set<CrmBrand>().AsNoTracking().SingleOrDefaultAsync(x => x.Id == brand && x.UserId == actor && x.WorkspaceId == db.ContentWorkspaceId, ct)
            ?? throw new BusinessException(404, "Không tìm thấy thương hiệu.");
        var stamp = await db.BusinessUsers.Where(x => x.Id == actor && !x.Disabled).Select(x => x.SecurityStamp).SingleOrDefaultAsync(ct);
        if (stamp == null || db.AuthenticatedActorStampHash != null && db.AuthenticatedActorStampHash != Intelligence.Hash(stamp))
            throw new BusinessException(403, "Phiên truy cập đã thay đổi.");
        return new(db.ContentWorkspaceId.Value, row, Intelligence.Hash(stamp));
    }

    private static CrmIntakeSelection Normalize(CrmIntakeSelection input)
    {
        if (input == null || input.BrandId == Guid.Empty || string.IsNullOrWhiteSpace(input.PostId) || input.PostId.Length > 180 || input.PostId.Any(char.IsControl) ||
            input.ContentIds == null || input.ContentIds.Length is < 1 or > 20 ||
            input.ContentIds.Any(x => string.IsNullOrWhiteSpace(x) || x.Length > 180 || x.Any(char.IsControl)) ||
            input.ContentIds.Distinct(StringComparer.Ordinal).Count() != input.ContentIds.Length || input.ExistingCaseId == Guid.Empty)
            throw new ArgumentException("Chọn từ 1 đến 20 phản hồi khác nhau và thương hiệu hợp lệ.");
        return input with { ContentIds = input.ContentIds.Order(StringComparer.Ordinal).ToArray() };
    }

    private IQueryable<Content> Available() => db.Contents.AsNoTracking().Where(x => x.Availability == "Available" && x.FilterDecision != "Purge" && x.ExpiresUtc > DateTime.UtcNow);

    internal async Task<Loaded> Load(Guid actor, Scope scope, string postId, string contentId, CancellationToken ct)
    {
        var post = await Available().SingleOrDefaultAsync(x => x.Id == postId && x.Kind == "Post", ct)
            ?? throw new BusinessException(404, "Bài viết không còn khả dụng.");
        var content = await Available().SingleOrDefaultAsync(x => x.Id == contentId && x.Kind == "Comment" && x.PostId == postId && x.Source == post.Source, ct)
            ?? throw new BusinessException(404, "Phản hồi không còn khả dụng.");
        var annotation = await Annotation(content.Id);
        if (annotation == null || annotation.Decision != "Include" || annotation.Relevance != "Relevant" || annotation.SourceRevision != ContentRevisions.Observation(content) || string.IsNullOrWhiteSpace(content.Body))
            throw new BusinessException(409, "Phản hồi cần được duyệt lại và xác nhận phù hợp thương hiệu.");
        var dependencies = new List<Dependency> { Dep(post, 0), Dep(content, annotation.Revision) };
        var context = new List<CrmIntakeContext> { new(post.Id, Clip((post.Title ?? "") + "\n" + (post.Body ?? ""), 1000)) };
        var visited = new HashSet<string>(StringComparer.Ordinal) { content.Id, post.Id };
        var parent = content.ParentId; var incomplete = false;
        for (var depth = 0; !string.IsNullOrEmpty(parent) && parent != post.Id; depth++)
        {
            if (depth >= 6 || !visited.Add(parent)) { incomplete = true; break; }
            var row = await Available().SingleOrDefaultAsync(x => x.Id == parent && x.Kind == "Comment" && x.PostId == post.Id && x.Source == post.Source, ct);
            var label = row == null ? null : await Annotation(row.Id);
            if (row == null || label?.Decision == "Exclude")
            {
                dependencies.Add(new(parent, row?.Version ?? 0, row == null ? "" : ContentRevisions.Observation(row), label?.Revision ?? 0, true));
                incomplete = true; break;
            }
            dependencies.Add(Dep(row, label?.Revision ?? 0));
            context.Add(new(row.Id, Clip(row.Body ?? "", 500))); parent = row.ParentId;
        }
        var quote = Clip(content.Body!, 2000);
        return new(new(content.Id, content.Version, ContentRevisions.Observation(content), annotation.Revision, quote, quote.Length < content.Body!.Length,
            incomplete, context.ToArray(), JsonSerializer.Serialize(dependencies, Intelligence.Json)), content.Permalink ?? "");

        Task<FeedbackAnnotation?> Annotation(string id) => db.Set<FeedbackAnnotation>().AsNoTracking().SingleOrDefaultAsync(x => x.UserId == actor && x.WorkspaceId == scope.Workspace && x.BrandId == scope.Brand.Id && x.PostId == postId && x.ContentId == id, ct);
        static Dependency Dep(Content row, int review) => new(row.Id, row.Version, ContentRevisions.Observation(row), review, false);
    }

    internal static string Clip(string value, int max)
    {
        var length = Math.Min(max, value.Length);
        if (length > 0 && length < value.Length && char.IsHighSurrogate(value[length - 1]) && char.IsLowSurrogate(value[length])) length--;
        return value[..length];
    }

    public async Task<CrmIntakePreview> Preview(Guid actor, CrmIntakeSelection selection, CancellationToken ct)
    {
        selection = Normalize(selection);
        // A preview has the same consistent read/lock order as commit; no source quote is persisted.
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await Lock("crm-owner:" + actor.ToString("N"), ct);
        var workspace = db.ContentWorkspaceId ?? throw new BusinessException(403, "Không có không gian làm việc.");
        await Lock("workspace-content:" + workspace.ToString("N"), ct);
        var result = await Build(actor, selection, ct); await tx.CommitAsync(ct); return result;
    }

    private async Task<CrmIntakePreview> Build(Guid actor, CrmIntakeSelection selection, CancellationToken ct)
    {
        var scope = await Authorize(actor, selection.BrandId, ct);
        var evidence = new List<CrmIntakeEvidence>();
        foreach (var id in selection.ContentIds) evidence.Add((await Load(actor, scope, selection.PostId, id, ct)).Evidence);
        var matches = await (from source in db.Set<CrmEvidenceSource>().AsNoTracking()
            join issue in db.Set<CrmCase>().AsNoTracking() on source.CaseId equals issue.Id
            where source.UserId == actor && source.WorkspaceId == scope.Workspace && source.BrandId == selection.BrandId &&
                issue.UserId == actor && issue.BrandId == selection.BrandId && selection.ContentIds.Contains(source.ContentId)
            select new { issue.Id, issue.Title, issue.Stage, issue.Revision }).ToArrayAsync(ct);
        var duplicates = matches.GroupBy(x => x.Id).Select(g => new CrmIntakeCandidate(g.Key, g.First().Title, g.First().Stage, g.First().Revision, g.Count())).OrderBy(x => x.Id).ToArray();
        CrmIntakeCandidate? target = null;
        if (selection.ExistingCaseId is {} targetId)
        {
            var row = await db.Set<CrmCase>().AsNoTracking().SingleOrDefaultAsync(x => x.Id == targetId && x.UserId == actor && x.BrandId == selection.BrandId, ct)
                ?? throw new BusinessException(404, "Không tìm thấy vấn đề thuộc thương hiệu.");
            target = new(row.Id, row.Title, row.Stage, row.Revision, duplicates.FirstOrDefault(x => x.Id == targetId)?.MatchingEvidence ?? 0);
        }
        var hash = Intelligence.Hash(JsonSerializer.Serialize(new { Contract = "crm-reviewed-intake-v1", actor, scope.Workspace, scope.Stamp,
            Brand = scope.Brand.Id, scope.Brand.Revision, selection.PostId,
            Evidence = evidence.Select(x => new { x.ContentId, x.ContentVersion, x.SourceRevision, x.ReviewRevision, x.DependenciesJson, x.ContextIncomplete }), duplicates, target }, Intelligence.Json));
        return new(hash, selection.BrandId, scope.Brand.Name, selection.PostId, evidence.ToArray(), duplicates, target);
    }

    public async Task<CrmIntakeResult> Commit(Guid actor, Guid operationId, CrmIntakeInput input, CancellationToken ct)
    {
        if (operationId == Guid.Empty || input == null || input.PreviewHash?.Length != 64) throw new ArgumentException("Mã xác nhận không hợp lệ.");
        var selection = Normalize(input.Selection);
        input = input with { Selection = selection, Title = Text(input.Title, 160), Description = Text(input.Description, 4000, true),
            ActionTitle = Text(input.ActionTitle, 160), ActionNotes = Text(input.ActionNotes, 2000, true) };
        if (!new[] { "Low", "Normal", "High", "Critical" }.Contains(input.Priority)) throw new ArgumentException("Ưu tiên không hợp lệ.");
        if (selection.ExistingCaseId == null && input.Title.Length == 0) throw new ArgumentException("Cần tên vấn đề.");
        if (input.ActionTitle.Length == 0 && (input.ActionNotes.Length > 0 || input.ActionDueDate != null)) throw new ArgumentException("Cần tên hành động.");
        var requestHash = Intelligence.Hash(JsonSerializer.Serialize(input, Intelligence.Json));
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            await Lock("crm-owner:" + actor.ToString("N"), ct);
            var workspace = db.ContentWorkspaceId ?? throw new BusinessException(403, "Không có không gian làm việc.");
            await Lock("workspace-content:" + workspace.ToString("N"), ct);
            var scope = await Authorize(actor, selection.BrandId, ct);
            var old = await db.Set<CrmIntake>().AsNoTracking().SingleOrDefaultAsync(x => x.Id == operationId, ct);
            if (old != null)
            {
                if (old.UserId != actor || old.WorkspaceId != workspace) throw new BusinessException(404, "Không tìm thấy lượt chuyển.");
                if (old.RequestHash != requestHash) throw Conflict();
                await tx.CommitAsync(ct); return Result(old, true);
            }
            var preview = await Build(actor, selection, ct);
            if (preview.Hash != input.PreviewHash) throw Conflict();
            if (preview.Evidence.Any(x => x.ContextIncomplete) && !input.ConfirmContextGaps)
                throw new BusinessException(409, "Xác nhận phần ngữ cảnh còn thiếu trước khi chuyển.");
            if (preview.Duplicates.Any(x => x.Id != selection.ExistingCaseId) && !input.ConfirmDuplicate)
                throw new BusinessException(409, "Phản hồi đã được liên kết. Chọn ghép vào vấn đề cũ hoặc xác nhận tạo liên kết khác.");
            var created = selection.ExistingCaseId == null;
            CrmCase issue;
            if (created)
            {
                if (await db.Set<CrmCase>().AnyAsync(x => x.Id == operationId, ct) || await db.Set<CrmCase>().CountAsync(x => x.UserId == actor, ct) >= 2000) throw Conflict();
                issue = new() { Id = operationId, UserId = actor, BrandId = selection.BrandId, Title = input.Title, Description = input.Description, Priority = input.Priority };
                db.Add(issue); Log("BrandCaseCreated", "Tạo vấn đề từ phản hồi đã duyệt.");
            }
            else issue = await db.Set<CrmCase>().SingleAsync(x => x.Id == selection.ExistingCaseId && x.UserId == actor && x.BrandId == selection.BrandId, ct);
            var receipt = new CrmIntake { Id = operationId, UserId = actor, WorkspaceId = workspace, BrandId = selection.BrandId, CaseId = issue.Id, RequestHash = requestHash, PreviewHash = preview.Hash };
            db.Add(receipt);
            var sources = await db.Set<CrmEvidenceSource>().Where(x => x.CaseId == issue.Id && x.UserId == actor).ToDictionaryAsync(x => x.ContentId, StringComparer.Ordinal, ct);
            var added = preview.Evidence.Count(x => !sources.ContainsKey(x.ContentId));
            if (await db.Set<CrmEvidence>().CountAsync(x => x.UserId == actor && x.CaseId == issue.Id, ct) + added > 100) throw new BusinessException(409, "Mỗi vấn đề tối đa 100 nguồn bằng chứng.");
            foreach (var item in preview.Evidence)
            {
                if (!sources.TryGetValue(item.ContentId, out var source))
                {
                    var evidence = new CrmEvidence { Id = Guid.NewGuid(), UserId = actor, CaseId = issue.Id, Title = "Phản hồi đã duyệt", Note = "Liên kết nguồn được kiểm tra khi mở hồ sơ." };
                    db.Add(evidence);
                    source = new() { EvidenceId = evidence.Id, UserId = actor, CaseId = issue.Id, WorkspaceId = workspace, BrandId = selection.BrandId, ContentId = item.ContentId, PostId = selection.PostId };
                    db.Add(source); receipt.AddedEvidence++;
                }
                else if (source.SourceRevision == item.SourceRevision && source.ReviewRevision == item.ReviewRevision && source.DependenciesJson == item.DependenciesJson) continue;
                else receipt.RefreshedEvidence++;
                source.IntakeId = operationId; source.ContentVersion = item.ContentVersion; source.SourceRevision = item.SourceRevision;
                source.ReviewRevision = item.ReviewRevision; source.SpanStart = 0; source.SpanLength = item.Quote.Length;
                source.DependenciesJson = item.DependenciesJson; source.ContextIncomplete = item.ContextIncomplete; source.UpdatedUtc = DateTime.UtcNow;
            }
            if (input.ActionTitle.Length > 0)
            {
                if (issue.Stage == "Resolved") throw new BusinessException(409, "Mở lại vấn đề trước khi thêm hành động chưa hoàn thành.");
                if (await db.Set<CrmAction>().CountAsync(x => x.UserId == actor && x.CaseId == issue.Id, ct) >= 100) throw new BusinessException(409, "Mỗi vấn đề tối đa 100 hành động.");
                var action = new CrmAction { Id = Guid.NewGuid(), UserId = actor, CaseId = issue.Id, Title = input.ActionTitle, Notes = input.ActionNotes, DueDate = input.ActionDueDate };
                db.Add(action); receipt.ActionId = action.Id; Log("ActionCreated", action.Title);
            }
            if (receipt.AddedEvidence + receipt.RefreshedEvidence > 0) Log("ReviewedEvidenceLinked", $"Thêm {receipt.AddedEvidence}, cập nhật {receipt.RefreshedEvidence} liên kết phản hồi đã duyệt.");
            if (!created && (receipt.AddedEvidence + receipt.RefreshedEvidence > 0 || receipt.ActionId != null)) { issue.Revision++; issue.UpdatedUtc = DateTime.UtcNow; }
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); return Result(receipt, false);

            void Log(string kind, string summary) => db.Add(new CrmActivity { UserId = actor, CaseId = issue!.Id, Kind = kind, Summary = summary });
        }
        catch (DbUpdateException) { db.ChangeTracker.Clear(); throw Conflict(); }
        catch { db.ChangeTracker.Clear(); throw; }
    }

    private Task Lock(string resource, CancellationToken ct) => db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'CRM intake busy',1;", ct);
    private static CrmIntakeResult Result(CrmIntake receipt, bool replayed) => new(receipt.Id, receipt.CaseId, receipt.AddedEvidence, receipt.RefreshedEvidence, receipt.ActionId, replayed);
    private static BusinessException Conflict() => new(409, "Dữ liệu hoặc lựa chọn đã thay đổi. Xem trước lại trước khi xác nhận.");
    private static string Text(string? value, int max, bool multiline = false)
    {
        var text = value?.Trim() ?? "";
        if (text.Length > max || text.Any(c => char.IsControl(c) && !(multiline && c is '\n' or '\r' or '\t'))) throw new ArgumentException("Nội dung vượt giới hạn hoặc chứa ký tự không hợp lệ.");
        return text;
    }
}

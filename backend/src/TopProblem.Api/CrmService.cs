using System.Data;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class CrmService(ProblemDbContext db)
{
    private const string BusinessTimeZone = "Asia/Ho_Chi_Minh";
    private static readonly string[] Kinds = ["Business", "Product", "PublicPerson"];
    private static readonly string[] Stages = ["New", "InProgress", "Waiting", "Resolved"];
    private static readonly string[] Priorities = ["Low", "Normal", "High", "Critical"];
    private static readonly string[] Statuses = ["Todo", "InProgress", "Done"];
    private IQueryable<T> Owned<T>(Guid user) where T : class, ICrmOwned => db.Set<T>().Where(x => x.UserId == user);

    public Task<CrmBrandView[]> Brands(Guid user, CancellationToken ct) => BrandViews(user).OrderBy(x => x.Name).ThenBy(x => x.Id).ToArrayAsync(ct);

    private IQueryable<CrmBrandView> BrandViews(Guid user) => Owned<CrmBrand>(user).AsNoTracking().Select(x =>
        new CrmBrandView
        {
            Id = x.Id, Name = x.Name, Kind = x.Kind, Website = x.Website, Description = x.Description,
            Revision = x.Revision, CreatedUtc = x.CreatedUtc, UpdatedUtc = x.UpdatedUtc,
            OpenCases = db.Set<CrmCase>().Count(c => c.UserId == user && c.BrandId == x.Id && c.Stage != "Resolved")
        });

    private IQueryable<CrmCaseView> CaseViews(Guid user) =>
        from c in Owned<CrmCase>(user).AsNoTracking()
        join b in Owned<CrmBrand>(user).AsNoTracking() on c.BrandId equals b.Id
        select new CrmCaseView
        {
            Id = c.Id, BrandId = c.BrandId, BrandName = b.Name, BrandKind = b.Kind, Title = c.Title,
            Description = c.Description, Stage = c.Stage, Priority = c.Priority, DueDate = c.DueDate,
            Resolution = c.Resolution, Revision = c.Revision, CreatedUtc = c.CreatedUtc,
            UpdatedUtc = c.UpdatedUtc, ResolvedUtc = c.ResolvedUtc,
            ActionCount = db.Set<CrmAction>().Count(a => a.UserId == user && a.CaseId == c.Id),
            DoneActions = db.Set<CrmAction>().Count(a => a.UserId == user && a.CaseId == c.Id && a.Status == "Done"),
            EvidenceCount = db.Set<CrmEvidence>().Count(e => e.UserId == user && e.CaseId == c.Id)
        };

    public async Task<CrmCasePage> Cases(Guid user, string? q, Guid? brandId, string? stage, string? priority, string? sort, int offset, int limit, CancellationToken ct)
    {
        q = Text(q, 200, "Từ khóa");
        if (offset < 0 || offset > 2000 || limit is < 1 or > 100) throw new ArgumentException("Khoảng trang không hợp lệ; mỗi trang từ 1 đến 100 hồ sơ.");
        if (!string.IsNullOrEmpty(stage)) Choice(stage, Stages, "Trạng thái");
        if (!string.IsNullOrEmpty(priority)) Choice(priority, Priorities, "Ưu tiên");
        if (brandId.HasValue) await Find<CrmBrand>(brandId.Value, user, ct);
        sort = string.IsNullOrEmpty(sort) ? "updated_desc" : Choice(sort, ["updated_desc", "created_desc", "due_asc"], "Thứ tự");
        var rows = CaseViews(user);
        if (q.Length > 0) rows = rows.Where(x => x.Title.Contains(q) || x.Description.Contains(q) || x.BrandName.Contains(q));
        if (brandId.HasValue) rows = rows.Where(x => x.BrandId == brandId);
        if (!string.IsNullOrEmpty(stage)) rows = rows.Where(x => x.Stage == stage);
        if (!string.IsNullOrEmpty(priority)) rows = rows.Where(x => x.Priority == priority);
        var total = await rows.CountAsync(ct);
        rows = sort switch
        {
            "created_desc" => rows.OrderByDescending(x => x.CreatedUtc).ThenBy(x => x.Id),
            "due_asc" => rows.OrderBy(x => x.DueDate == null).ThenBy(x => x.DueDate).ThenBy(x => x.Id),
            _ => rows.OrderByDescending(x => x.UpdatedUtc).ThenBy(x => x.Id)
        };
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTime.UtcNow, BusinessTimeZone));
        var since = DateTime.UtcNow.AddDays(-30);
        var summary = new CrmSummary(await Owned<CrmCase>(user).CountAsync(x => x.Stage != "Resolved", ct),
            await Owned<CrmAction>(user).CountAsync(x => x.Status != "Done" && x.DueDate < today, ct),
            await Owned<CrmCase>(user).CountAsync(x => x.Stage == "Resolved" && x.ResolvedUtc >= since, ct),
            await Owned<CrmBrand>(user).CountAsync(ct), today, BusinessTimeZone);
        return new(await rows.Skip(offset).Take(limit).ToArrayAsync(ct), total, offset, limit, summary);
    }

    public async Task<CrmCaseDetail> Read(Guid id, Guid user, CancellationToken ct)
    {
        var record = await CaseViews(user).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw Missing();
        var brand = await BrandViews(user).SingleAsync(x => x.Id == record.BrandId, ct);
        var actions = await Owned<CrmAction>(user).AsNoTracking().Where(x => x.CaseId == id).OrderBy(x => x.CreatedUtc).ThenBy(x => x.Id).ToArrayAsync(ct);
        var evidence = await Owned<CrmEvidence>(user).AsNoTracking().Where(x => x.CaseId == id).OrderByDescending(x => x.CreatedUtc).ThenBy(x => x.Id).ToArrayAsync(ct);
        var actor = await db.BusinessUsers.Where(x => x.Id == user).Select(x => x.Name).SingleAsync(ct);
        var activity = await Owned<CrmActivity>(user).AsNoTracking().Where(x => x.CaseId == id)
            .OrderByDescending(x => x.CreatedUtc).ThenByDescending(x => x.Id).Take(200)
            .Select(x => new CrmActivityView(x.Id, x.CaseId, x.Kind, x.Summary, x.CreatedUtc, actor)).ToArrayAsync(ct);
        var sources = await new CrmSourceReader(db).Read(user, id, ct);
        return new(record, brand, actions.Select(ActionView).ToArray(), evidence.Select(x => EvidenceView(x) with { Source = sources.GetValueOrDefault(x.Id) }).ToArray(), activity);
    }

    public async Task<CrmBrandView> SaveBrand(Guid id, Guid user, CrmBrandInput input, CancellationToken ct)
    {
        Identity(id, input.Revision);
        var name = Text(input.Name, 120, "Tên thương hiệu", 1); var kind = Choice(input.Kind, Kinds, "Loại thương hiệu");
        var website = Url(input.Website); var description = Text(input.Description, 2000, "Mô tả", multiline: true);
        await Write(user, async () =>
        {
            var row = await Owned<CrmBrand>(user).SingleOrDefaultAsync(x => x.Id == id, ct);
            if (row == null)
            {
                await CanCreate<CrmBrand>(id, user, input.Revision, 200, ct);
                var workspace = await WorkspaceProvisioning.DefaultForCrm(db, user, ct);
                db.Add(new CrmBrand { Id = id, UserId = user, WorkspaceId = workspace, Name = name, Kind = kind, Website = website, Description = description });
                return;
            }
            if (row.Name == name && row.Kind == kind && row.Website == website && row.Description == description) return;
            Revision(row.Revision, input.Revision);
            row.Name = name; row.Kind = kind; row.Website = website; row.Description = description; row.Revision++; row.UpdatedUtc = DateTime.UtcNow;
        }, ct);
        return await BrandViews(user).SingleAsync(x => x.Id == id, ct);
    }

    public async Task<CrmCaseView> SaveCase(Guid id, Guid user, CrmCaseInput input, CancellationToken ct)
    {
        Identity(id, input.Revision);
        var title = Text(input.Title, 160, "Tên vấn đề", 1); var description = Text(input.Description, 4000, "Mô tả", multiline: true);
        var stage = Choice(input.Stage, Stages, "Trạng thái"); var priority = Choice(input.Priority, Priorities, "Ưu tiên");
        var resolution = Text(input.Resolution, 4000, "Kết quả xử lý", multiline: true);
        if (stage == "Resolved" && resolution.Length < 10) throw new ArgumentException("Ghi kết quả xử lý ít nhất 10 ký tự trước khi đóng vấn đề.");
        if (stage != "Resolved") resolution = "";
        await Write(user, async () =>
        {
            await Find<CrmBrand>(input.BrandId, user, ct);
            var row = await Owned<CrmCase>(user).SingleOrDefaultAsync(x => x.Id == id, ct);
            var created = row == null;
            if (row == null)
            {
                await CanCreate<CrmCase>(id, user, input.Revision, 2000, ct);
                row = new() { Id = id, UserId = user, BrandId = input.BrandId }; db.Add(row);
            }
            else
            {
                if (row.BrandId == input.BrandId && row.Title == title && row.Description == description && row.Stage == stage && row.Priority == priority && row.DueDate == input.DueDate && row.Resolution == resolution) return;
                Revision(row.Revision, input.Revision);
            }
            if (!created && row.BrandId != input.BrandId && await db.Set<CrmEvidenceSource>().AnyAsync(x => x.CaseId == id && x.UserId == user, ct))
                throw new BusinessException(409, "Vấn đề đã liên kết phản hồi phải giữ nguyên thương hiệu nguồn.");
            if (stage == "Resolved" && await Owned<CrmAction>(user).AnyAsync(x => x.CaseId == id && x.Status != "Done", ct))
                throw new BusinessException(409, "Hoàn thành các hành động đang mở trước khi đóng vấn đề.");
            var before = row.Stage;
            var eventKind = created ? "BrandCaseCreated" : before == "Resolved" && stage != "Resolved" ? "CaseReopened" : stage == "Resolved" && before != stage ? "CaseResolved" : before != stage ? "StageChanged" : "CaseUpdated";
            row.BrandId = input.BrandId; row.Title = title; row.Description = description; row.Stage = stage; row.Priority = priority;
            row.DueDate = input.DueDate; row.Resolution = resolution;
            row.ResolvedUtc = stage == "Resolved" ? row.ResolvedUtc ?? DateTime.UtcNow : null;
            if (!created) row.Revision++;
            row.UpdatedUtc = DateTime.UtcNow;
            Log(row, eventKind, stage == "Resolved" ? resolution : title);
        }, ct);
        return await CaseViews(user).SingleAsync(x => x.Id == id, ct);
    }

    public async Task<CrmActionView> SaveAction(Guid caseId, Guid id, Guid user, CrmActionInput input, CancellationToken ct)
    {
        Identity(id, input.Revision);
        var title = Text(input.Title, 160, "Tên hành động", 1); var notes = Text(input.Notes, 2000, "Ghi chú", multiline: true);
        var status = Choice(input.Status, Statuses, "Trạng thái hành động");
        CrmAction? saved = null;
        await Write(user, async () =>
        {
            var issue = await Find<CrmCase>(caseId, user, ct);
            var row = await Owned<CrmAction>(user).SingleOrDefaultAsync(x => x.Id == id && x.CaseId == caseId, ct);
            if (row != null && row.Title == title && row.Notes == notes && row.Status == status && row.DueDate == input.DueDate) { saved = row; return; }
            if (issue.Stage == "Resolved" && status != "Done") throw new BusinessException(409, "Mở lại vấn đề trước khi thêm hành động chưa hoàn thành.");
            var created = row == null;
            if (row == null)
            {
                await CanCreate<CrmAction>(id, user, input.Revision, null, ct);
                if (await Owned<CrmAction>(user).CountAsync(x => x.CaseId == caseId, ct) >= 100) throw Limit();
                row = new() { Id = id, UserId = user, CaseId = caseId }; db.Add(row);
            }
            else { Revision(row.Revision, input.Revision); row.Revision++; }
            var completed = row.Status != "Done" && status == "Done";
            row.Title = title; row.Notes = notes; row.Status = status; row.DueDate = input.DueDate;
            row.UpdatedUtc = DateTime.UtcNow; row.CompletedUtc = status == "Done" ? row.CompletedUtc ?? DateTime.UtcNow : null;
            Touch(issue); Log(issue, created ? "ActionCreated" : completed ? "ActionDone" : "ActionUpdated", title); saved = row;
        }, ct);
        return ActionView(saved!);
    }

    public async Task<CrmEvidenceView> SaveEvidence(Guid caseId, Guid id, Guid user, CrmEvidenceInput input, CancellationToken ct)
    {
        Identity(id, input.Revision);
        var title = Text(input.Title, 160, "Tên nguồn", 1); var url = Url(input.Url); var note = Text(input.Note, 4000, "Ghi chú bằng chứng", multiline: true);
        if (url.Length == 0 && note.Length < 10) throw new ArgumentException("Thêm URL nguồn hoặc ghi chú bằng chứng ít nhất 10 ký tự.");
        CrmEvidence? saved = null;
        await Write(user, async () =>
        {
            var issue = await Find<CrmCase>(caseId, user, ct);
            var row = await Owned<CrmEvidence>(user).SingleOrDefaultAsync(x => x.Id == id && x.CaseId == caseId, ct);
            if (row != null && row.Title == title && row.Url == url && row.Note == note) { saved = row; return; }
            var created = row == null;
            if (row == null)
            {
                await CanCreate<CrmEvidence>(id, user, input.Revision, null, ct);
                if (await Owned<CrmEvidence>(user).CountAsync(x => x.CaseId == caseId, ct) >= 100) throw Limit();
                row = new() { Id = id, UserId = user, CaseId = caseId }; db.Add(row);
            }
            else { Revision(row.Revision, input.Revision); row.Revision++; }
            row.Title = title; row.Url = url; row.Note = note; row.UpdatedUtc = DateTime.UtcNow;
            Touch(issue); Log(issue, created ? "EvidenceAdded" : "EvidenceUpdated", title); saved = row;
        }, ct);
        return EvidenceView(saved!);
    }

    public async Task<CrmActivityView> AddNote(Guid caseId, Guid id, Guid user, CrmNoteInput input, CancellationToken ct)
    {
        Identity(id, 0); var body = Text(input.Body, 2000, "Ghi chú", 1, true);
        CrmActivity? saved = null;
        await Write(user, async () =>
        {
            var issue = await Find<CrmCase>(caseId, user, ct);
            var row = await Owned<CrmActivity>(user).SingleOrDefaultAsync(x => x.Id == id && x.CaseId == caseId, ct);
            if (row != null)
            {
                if (row.Kind != "Note" || row.Summary != body) throw new BusinessException(409, "Mã ghi chú đã được sử dụng. Tạo ghi chú mới để giữ nguyên lịch sử.");
                saved = row; return;
            }
            await CanCreate<CrmActivity>(id, user, 0, null, ct);
            row = new() { Id = id, UserId = user, CaseId = caseId, Kind = "Note", Summary = body };
            db.Add(row); Touch(issue); saved = row;
        }, ct);
        var actor = await db.BusinessUsers.Where(x => x.Id == user).Select(x => x.Name).SingleAsync(ct);
        return new(saved!.Id, caseId, saved.Kind, saved.Summary, saved.CreatedUtc, actor);
    }

    private async Task Write(Guid user, Func<Task> mutation, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            // Serialize the parent/child decision, so resolution cannot race an unfinished action.
            var resource = "crm-owner:" + user.ToString("N");
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'CRM request busy',1;", ct);
            if (!await db.BusinessUsers.AnyAsync(x => x.Id == user && !x.Disabled, ct)) throw new BusinessException(401, "Vui lòng đăng nhập để tiếp tục.");
            await mutation(); await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct);
        }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear(); throw new BusinessException(409, "Hồ sơ đã thay đổi. Tải lại dữ liệu trước khi lưu.");
        }
        catch { db.ChangeTracker.Clear(); throw; }
    }

    private async Task<T> Find<T>(Guid id, Guid user, CancellationToken ct) where T : class, ICrmOwned =>
        await Owned<T>(user).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw Missing();
    private async Task CanCreate<T>(Guid id, Guid user, int revision, int? limit, CancellationToken ct) where T : class, ICrmOwned
    {
        if (revision != 0 || await db.Set<T>().AnyAsync(x => x.Id == id, ct)) throw Missing();
        if (limit.HasValue && await Owned<T>(user).CountAsync(ct) >= limit) throw Limit();
    }
    private void Log(CrmCase issue, string kind, string summary) => db.Add(new CrmActivity { UserId = issue.UserId, CaseId = issue.Id, Kind = kind, Summary = summary });
    private static void Touch(CrmCase issue) { issue.Revision++; issue.UpdatedUtc = DateTime.UtcNow; }
    private static void Identity(Guid id, int revision) { if (id == Guid.Empty || revision < 0) throw new ArgumentException("Mã hồ sơ hoặc phiên bản không hợp lệ."); }
    private static void Revision(int actual, int expected) { if (actual != expected) throw new BusinessException(409, "Hồ sơ đã thay đổi. Tải lại dữ liệu trước khi lưu."); }
    private static BusinessException Missing() => new(404, "Không tìm thấy hồ sơ CRM này.");
    private static BusinessException Limit() => new(409, "Đã đạt giới hạn hồ sơ CRM. Hãy sử dụng các hồ sơ hiện có.");
    private static string Choice(string? value, string[] choices, string label) => choices.Contains(value) ? value! : throw new ArgumentException(label + " không hợp lệ.");
    private static string Text(string? value, int max, string label, int min = 0, bool multiline = false)
    {
        var text = value?.Trim() ?? "";
        if (text.Length < min || text.Length > max || text.Any(c => char.IsControl(c) && !(multiline && c is '\n' or '\r' or '\t')))
            throw new ArgumentException($"{label} cần từ {min} đến {max} ký tự hợp lệ.");
        return text;
    }
    private static string Url(string? input)
    {
        var value = Text(input, 2048, "URL");
        if (value.Length > 0 && (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https") || string.IsNullOrEmpty(uri.Host) || uri.UserInfo.Length > 0))
            throw new ArgumentException("URL cần bắt đầu bằng https:// hoặc http:// và không chứa thông tin đăng nhập.");
        return value;
    }
    private static CrmActionView ActionView(CrmAction x) => new(x.Id, x.CaseId, x.Title, x.Notes, x.Status, x.DueDate, x.Revision, x.CreatedUtc, x.UpdatedUtc, x.CompletedUtc);
    private static CrmEvidenceView EvidenceView(CrmEvidence x) => new(x.Id, x.CaseId, x.Title, x.Url, x.Note, x.Revision, x.CreatedUtc, x.UpdatedUtc);
}

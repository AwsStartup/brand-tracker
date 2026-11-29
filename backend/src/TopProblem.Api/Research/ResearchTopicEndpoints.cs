using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public sealed record TopicInput(string Name, string Question, string Mode, string? Focus, int Revision = 0);
public sealed record TopicAnswerInput(Guid RunId);
public sealed record TopicResult(Guid Id, string Name, string Question, string Mode, string Focus,
    int Revision, DateTime CreatedUtc, DateTime UpdatedUtc, int SavedAnswers);
public sealed record TopicHistoryItem(Guid Id, string Question, string State, DateTime CreatedUtc, DateTime AddedUtc, bool CanOpen);

public sealed class ResearchTopicService(ProblemDbContext db, ResearchHistory history)
{
    private IQueryable<ResearchTopic> Owned(Guid user) => db.Set<ResearchTopic>().Where(x => x.UserId == user);
    private async Task<ResearchTopic> Find(Guid id, Guid user, CancellationToken ct) =>
        await Owned(user).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new BusinessException(404, "Không tìm thấy chủ đề này.");
    private static TopicResult Result(ResearchTopic row, int count) => new(row.Id, row.Name, row.Question, row.Mode, row.Focus, row.Revision, row.CreatedUtc, row.UpdatedUtc, count);
    public async Task<TopicResult[]> List(Guid user, CancellationToken ct) => await Owned(user).AsNoTracking()
        .OrderByDescending(x => x.UpdatedUtc).ThenBy(x => x.Id)
        .Select(x => new TopicResult(x.Id, x.Name, x.Question, x.Mode, x.Focus, x.Revision, x.CreatedUtc, x.UpdatedUtc,
            db.Set<ResearchTopicAnswer>().Count(a => a.TopicId == x.Id))).ToArrayAsync(ct);
    public async Task<TopicResult> Save(Guid id, Guid user, TopicInput input, CancellationToken ct)
    {
        var name = input.Name?.Trim() ?? ""; var question = input.Question?.Trim() ?? ""; var focus = input.Focus?.Trim() ?? "";
        if (id == Guid.Empty || name.Length is < 1 or > 120 || question.Length is < 5 or > 500 || focus.Length > 120 ||
            !ResearchPlanning.IsBrandScope(input.Mode, focus) || input.Revision < 0 || (name + question + focus).Any(char.IsControl))
            throw new ArgumentException("Điền tên tracker (1–120), câu hỏi (5–500) và tên thương hiệu, doanh nghiệp hoặc cá nhân có thương hiệu (1–120 ký tự). Mục tiêu phải là feedback.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await Lock(user, ct);
        var row = await Owned(user).SingleOrDefaultAsync(x => x.Id == id, ct);
        if (row == null)
        {
            if (input.Revision != 0 || await db.Set<ResearchTopic>().AnyAsync(x => x.Id == id, ct))
                throw new BusinessException(404, "Không tìm thấy chủ đề này.");
            if (await Owned(user).CountAsync(ct) >= 30) throw new BusinessException(409, "Mỗi tài khoản lưu tối đa 30 chủ đề.");
            row = new() { Id = id, UserId = user, Name = name, Question = question, Mode = input.Mode, Focus = focus };
            db.Add(row);
        }
        else if (row.Name != name || row.Question != question || row.Mode != input.Mode || row.Focus != focus)
        {
            if (row.Revision != input.Revision) throw new BusinessException(409, "Chủ đề đã được sửa ở nơi khác. Hãy cập nhật trước khi lưu.");
            row.Name = name; row.Question = question; row.Mode = input.Mode; row.Focus = focus;
            row.UpdatedUtc = DateTime.UtcNow; row.Revision++;
        }
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return Result(row, await db.Set<ResearchTopicAnswer>().CountAsync(x => x.TopicId == id, ct));
    }
    public async Task Attach(Guid id, Guid user, Guid runId, CancellationToken ct)
    {
        await Find(id, user, ct);
        var owner = user.ToString("N");
        var run = await db.ResearchAnswerRuns.AsNoTracking().SingleOrDefaultAsync(x => x.Id == runId && x.OwnerKey == owner, ct)
            ?? throw new BusinessException(404, "Không tìm thấy kết quả này.");
        var canonical = run.CachedFromId ?? run.Id;
        await history.Read(canonical, user, false, ct); // Same freshness/owner rules as history, no model call.
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await Lock(user, ct);
        var topic = await Find(id, user, ct);
        if (!await db.Set<ResearchTopicAnswer>().AnyAsync(x => x.TopicId == id && x.RunId == canonical, ct))
        {
            if (await db.Set<ResearchTopicAnswer>().CountAsync(x => x.TopicId == id, ct) >= 50)
                throw new BusinessException(409, "Chủ đề đã có 50 kết quả. Hãy tạo chủ đề cụ thể hơn.");
            db.Add(new ResearchTopicAnswer { TopicId = id, RunId = canonical });
            topic.UpdatedUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
    }
    public async Task<object> Read(Guid id, Guid user, CancellationToken ct)
    {
        var topic = await Find(id, user, ct); var owner = user.ToString("N");
        var rows = await (from link in db.Set<ResearchTopicAnswer>().AsNoTracking()
            join run in db.ResearchAnswerRuns.AsNoTracking() on link.RunId equals run.Id
            where link.TopicId == id && run.OwnerKey == owner
            orderby run.CreatedUtc descending, run.Id descending
            select new { run.Id, run.QuestionJson, run.State, run.CreatedUtc, link.AddedUtc, HasAnswer = run.AnswerJson != null }).ToArrayAsync(ct);
        var entries = rows.Select(r => new TopicHistoryItem(r.Id, Question(r.QuestionJson), r.State, r.CreatedUtc, r.AddedUtc, r.State == "Complete" && r.HasAnswer));
        return new { Topic = Result(topic, rows.Length), Entries = entries };
    }
    public async Task Delete(Guid id, Guid user, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await Lock(user, ct);
        var topic = await Owned(user).SingleOrDefaultAsync(x => x.Id == id, ct)
            ?? throw new BusinessException(404, "Không tìm thấy chủ đề này.");

        var runIds = await db.Set<TopicFollowCycle>().Where(c => c.TopicId == id).Select(c => c.RunId).ToArrayAsync(ct);
        if (runIds.Length > 0)
        {
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"business-usage:" + user},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Usage busy',1;", ct);
            var pending = await db.LiveResearchRuns.Where(r => runIds.Contains(r.Id) && (r.State == "Queued" || r.State == "Running")).ToArrayAsync(ct);
            foreach (var run in pending)
            {
                run.CancelRequested = true;
                if (run.State == "Queued")
                {
                    var changed = await db.LiveResearchRuns.Where(r => r.Id == run.Id && r.State == "Queued")
                        .ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Cancelled").SetProperty(r => r.CancelRequested, true), ct);
                    if (changed > 0 && run.UsageId is { } usage)
                        await db.BusinessUsage.Where(u => u.Id == usage).ExecuteUpdateAsync(p => p.SetProperty(u => u.Refunded, true), ct);
                }
            }
            await db.SaveChangesAsync(ct);
        }

        await db.Set<TopicFollowObservation>().Where(x => x.TopicId == id).ExecuteDeleteAsync(ct);
        await db.Set<TopicFollowCycle>().Where(x => x.TopicId == id).ExecuteDeleteAsync(ct);
        await db.Set<TopicFollow>().Where(x => x.TopicId == id).ExecuteDeleteAsync(ct);
        await db.Set<TopicWatchDraft>().Where(x => x.TopicId == id).ExecuteDeleteAsync(ct);
        await db.Set<ResearchTopicAnswer>().Where(x => x.TopicId == id).ExecuteDeleteAsync(ct);
        db.Remove(topic);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
    private static string Question(string json)
    {
        try { return JsonSerializer.Deserialize<ResearchQuestion>(json, Intelligence.Json)?.Q ?? "Kết quả đã lưu"; }
        catch (JsonException) { return "Kết quả đã lưu"; }
    }
    private Task Lock(Guid user, CancellationToken ct) => db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"research-topics:" + user},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Topic busy',1;", ct);
}

public static class ResearchTopicEndpoints
{
    public static void MapResearchTopicEndpoints(this WebApplication app)
    {
        const string root = "/api/account/research-topics";
        app.MapGet(root + "/{id:guid}/follow", (Guid id, Guid? before, string? filter, HttpContext c, TopicFollowService s, CancellationToken ct) => s.Read(id, BusinessEndpoints.UserId(c), ct, before, filter));
        app.MapPut(root + "/{id:guid}/follow", async (Guid id, TopicFollowInput input, HttpContext c, TopicFollowService s, CancellationToken ct) =>
        { await s.Set(id, BusinessEndpoints.UserId(c), input, ct); return Results.NoContent(); });
        app.MapPost(root + "/{id:guid}/follow/{run:guid}/read", async (Guid id, Guid run, HttpContext c, TopicFollowService s, CancellationToken ct) =>
        { await s.MarkRead(id, run, BusinessEndpoints.UserId(c), ct); return Results.NoContent(); });
        app.MapGet(root + "/{id:guid}/watch-draft", (Guid id, HttpContext c, TopicWatchService s, CancellationToken ct) => s.Read(id, BusinessEndpoints.UserId(c), ct));
        app.MapPut(root + "/{id:guid}/watch-draft", (Guid id, TopicWatchInput input, HttpContext c, TopicWatchService s, CancellationToken ct) => s.Save(id, BusinessEndpoints.UserId(c), input, ct));
        app.MapPost(root + "/{id:guid}/watch-draft/preview", (Guid id, TopicWatchInput input, HttpContext c, TopicWatchService s, CancellationToken ct) => s.Preview(id, BusinessEndpoints.UserId(c), input, ct));
        app.MapGet(root, (HttpContext c, ResearchTopicService service, CancellationToken ct) => service.List(BusinessEndpoints.UserId(c), ct));
        app.MapGet(root + "/{id:guid}", (Guid id, HttpContext c, ResearchTopicService service, CancellationToken ct) => service.Read(id, BusinessEndpoints.UserId(c), ct));
        app.MapGet(root + "/{id:guid}/answers/{answerId:guid}/evaluation", async (Guid id, Guid answerId, HttpContext c, TopicEvaluationExport service, CancellationToken ct) =>
            Results.File(await service.Read(id, answerId, BusinessEndpoints.UserId(c), ct), "application/json", $"topic-evaluation-{answerId:N}.json"));
        app.MapPut(root + "/{id:guid}", (Guid id, TopicInput input, HttpContext c, ResearchTopicService service, CancellationToken ct) => service.Save(id, BusinessEndpoints.UserId(c), input, ct));
        app.MapDelete(root + "/{id:guid}", async (Guid id, HttpContext c, ResearchTopicService service, CancellationToken ct) =>
        { await service.Delete(id, BusinessEndpoints.UserId(c), ct); return Results.NoContent(); });
        app.MapPost(root + "/{id:guid}/answers", async (Guid id, TopicAnswerInput input, HttpContext c, ResearchTopicService service, CancellationToken ct) =>
        { await service.Attach(id, BusinessEndpoints.UserId(c), input.RunId, ct); return Results.NoContent(); });
        app.MapPost(root + "/{id:guid}/synthesis/preview", (Guid id, TopicSynthesisInput input, HttpContext c, TopicSynthesisService service, CancellationToken ct) =>
            service.Preview(id, BusinessEndpoints.UserId(c), input, ct));
        app.MapPost(root + "/{id:guid}/synthesis", (Guid id, TopicSynthesisInput input, HttpContext c, TopicSynthesisService service, CancellationToken ct) =>
            service.Run(id, BusinessEndpoints.UserId(c), BusinessEndpoints.IsAdmin(c), input, ct));
    }
}

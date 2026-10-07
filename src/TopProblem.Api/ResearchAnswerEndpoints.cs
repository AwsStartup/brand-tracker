using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record ResearchAnswerRequest(ResearchQuestion Question, string RequestKey);

public static class ResearchAnswerEndpoints
{
    public static void MapResearchAnswerEndpoints(this WebApplication app)
    {
        app.MapPost("/api/research/plan", (ResearchQuestion request) => ResearchPlanning.Plan(request));
        app.MapPost("/api/research/answers", async (ResearchAnswerRequest request, HttpContext context,
            ResearchAnswerService service, BusinessOptions options, CancellationToken ct) =>
            await service.Answer(request, options.Enabled ? BusinessEndpoints.UserId(context) : null,
                !options.Enabled || BusinessEndpoints.IsAdmin(context), ct));
    }
}

public sealed class ResearchAnswerService(ProblemDbContext db, ResearchAnswers answers, BusinessService business,
    IntelligenceOptions intelligence)
{
    public async Task<ResearchAnswer> Answer(ResearchAnswerRequest request, Guid? userId, bool admin, CancellationToken ct)
    {
        if (request.Question == null || string.IsNullOrWhiteSpace(request.RequestKey) || request.RequestKey.Length > 128)
            throw new ArgumentException("Cần câu hỏi và mã yêu cầu hợp lệ.");
        var plan = ResearchPlanning.Plan(request.Question);
        if (plan.Status != "ready") return ResearchAnswers.ScopeAnswer(plan);
        if (!intelligence.Ready) throw new AnalysisException("AnalysisUnavailable");
        if (!admin && !userId.HasValue) throw new BusinessException(401, "Vui lòng đăng nhập.");
        var owner = userId?.ToString("N") ?? "local-workspace";
        var hash = Intelligence.Hash(ResearchAnswers.RequestHash(plan.Scope) + "/" + intelligence.Extraction.Provider + "/" +
            intelligence.Extraction.Model + "/" + intelligence.Extraction.Revision + "/" + intelligence.Embedding.Space);
        ResearchAnswerRun run;
        await using (var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            // Same lock namespace as ReserveSearch: legacy discovery and answers share the purchased allowance.
            var resource = "business-usage:" + (userId?.ToString() ?? owner);
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Research request busy',1;", ct);
            // Recover crashed/expired workers on demand, even when background maintenance is disabled.
            var expired = db.ResearchAnswerRuns.Where(r => r.OwnerKey == owner && r.State == "Running" && r.ExpiresUtc <= DateTime.UtcNow);
            var interruptedUsage = expired.Select(r => r.UsageId);
            await db.BusinessUsage.Where(u => interruptedUsage.Contains(u.Id)).ExecuteUpdateAsync(p => p.SetProperty(u => u.Refunded, true), ct);
            await expired.ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Stale").SetProperty(r => r.ErrorCode, "ResearchExpired")
                .SetProperty(r => r.AnswerJson, (string?)null).SetProperty(r => r.DependenciesJson, "[]"), ct);
            var existing = await db.ResearchAnswerRuns.AsNoTracking().SingleOrDefaultAsync(r => r.OwnerKey == owner && r.RequestKey == request.RequestKey, ct);
            if (existing != null)
            {
                var conflict = existing.RequestHash != hash ? "Mã yêu cầu đã dùng cho một phạm vi hoặc phiên bản khác. Chọn Tạo lượt mới để tiếp tục." :
                    existing.State == "Running" ? "Lượt nghiên cứu này đang chạy. Hãy chờ kết quả rồi thử lại cùng câu hỏi." :
                    existing.State != "Complete" || existing.AnswerJson == null || !await answers.FreshAsync(existing, ct)
                        ? "Lượt này đã dừng hoặc bằng chứng hết hiệu lực. Chọn Tạo lượt mới để nghiên cứu lại." : null;
                if (conflict != null)
                {
                    // Persist recovery before returning 409; throwing inside the transaction would undo the refund.
                    await tx.CommitAsync(ct);
                    throw new BusinessException(409, conflict);
                }
                var replay = JsonSerializer.Deserialize<ResearchAnswer>(existing.AnswerJson!, Intelligence.Json)!;
                await tx.CommitAsync(ct);
                return replay with { Replayed = true };
            }
            if (await db.ResearchAnswerRuns.AnyAsync(r => r.OwnerKey == owner && r.State == "Running" && r.ExpiresUtc > DateTime.UtcNow, ct))
                throw new BusinessException(409, "Bạn đang có một lượt nghiên cứu chạy. Hãy chờ hoàn tất trước khi bắt đầu lượt khác.");
            if (await db.ResearchAnswerRuns.CountAsync(r => r.OwnerKey == owner && r.CreatedUtc > DateTime.UtcNow.AddMinutes(-10), ct) >= 10)
                throw new BusinessException(429, "Đã đạt giới hạn bảo vệ chi phí: tối đa 10 lượt mới trong 10 phút.");
            run = new() { OwnerKey = owner, RequestKey = request.RequestKey, RequestHash = hash };
            if (!admin)
            {
                if (!await db.BusinessUsers.AnyAsync(u => u.Id == userId && !u.Disabled, ct))
                    throw new BusinessException(401, "Tài khoản không còn khả dụng.");
                var e = await business.Entitlements(userId!.Value, ct);
                if (e.Used >= e.Limit) throw new BusinessException(402, "Bạn đã dùng hết lượt nghiên cứu/tìm kiếm của kỳ này.");
                var usage = new BusinessUsage { UserId = userId.Value, OrderId = e.OrderId, PeriodStartUtc = e.Start };
                db.BusinessUsage.Add(usage); run.UsageId = usage.Id;
            }
            db.ResearchAnswerRuns.Add(run);
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        }
        try
        {
            var result = await answers.ExecuteAsync(run, plan, ct);
            return result;
        }
        catch
        {
            // Never automatically retry an uncertain provider call. The durable receipt makes a replay safe.
            await using var failed = await db.Database.BeginTransactionAsync(CancellationToken.None);
            await db.ResearchAnswerRuns.Where(r => r.Id == run.Id).ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Failed")
                .SetProperty(r => r.ErrorCode, "ResearchNotCompleted").SetProperty(r => r.AnswerJson, (string?)null)
                .SetProperty(r => r.UsageIncomplete, true), CancellationToken.None);
            if (run.UsageId.HasValue) await db.BusinessUsage.Where(u => u.Id == run.UsageId).ExecuteUpdateAsync(p => p.SetProperty(u => u.Refunded, true), CancellationToken.None);
            await failed.CommitAsync(CancellationToken.None);
            throw;
        }
    }
}

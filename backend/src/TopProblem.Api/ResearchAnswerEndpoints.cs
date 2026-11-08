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
        app.MapProcessingProgressEndpoints();
        app.MapPost("/api/research/plan", (ResearchQuestion request) => ResearchPlanning.Plan(request));
        app.MapGet("/api/research/history",async(int? offset,string? kind,HttpContext context,ResearchHistory history,BusinessOptions options,CancellationToken ct)=>
            await history.List(options.Enabled?BusinessEndpoints.UserId(context):null,!options.Enabled||BusinessEndpoints.IsAdmin(context),offset??0,kind??"all",ct));
        app.MapGet("/api/research/answers/{id:guid}",async(Guid id,HttpContext context,ResearchHistory history,BusinessOptions options,CancellationToken ct)=>
            await history.Read(id,options.Enabled?BusinessEndpoints.UserId(context):null,!options.Enabled||BusinessEndpoints.IsAdmin(context),ct));
        app.MapPost("/api/research/answers", async (ResearchAnswerRequest request, HttpContext context,
            ResearchAnswerService service, BusinessOptions options, CancellationToken ct) =>
            await service.Answer(request, options.Enabled ? BusinessEndpoints.UserId(context) : null,
                !options.Enabled || BusinessEndpoints.IsAdmin(context), ct));
    }
}

public sealed class ResearchAnswerService(ProblemDbContext db, ResearchAnswers answers, BusinessService business,
    IntelligenceOptions intelligence, LocalSemanticOptions? localSemantic=null, ResearchCostOptions? researchCosts=null,IProviderCallJournal? journal=null)
{
    // Scheduled collection has just re-observed its sources. An unchanged, exact corpus can
    // reuse its own successful answer beyond the ordinary 24-hour interactive cache window.
    // Never use the notification's bounded 500-comment fingerprint as an AI freshness check.
    public async Task<ResearchAnswer?> TryReuseFollow(ResearchAnswerRequest request, Guid liveId, Guid? userId, CancellationToken ct)
    {
        if (userId == null) return null;
        var owner = userId.Value.ToString("N");
        var topic = await (from c in db.Set<TopicFollowCycle>()
            join t in db.Set<ResearchTopic>() on c.TopicId equals t.Id
            join l in db.LiveResearchRuns on c.RunId equals l.Id
            where c.RunId == liveId && t.UserId == userId && l.OwnerKey == owner && l.State == "Running"
            select (Guid?)t.Id).SingleOrDefaultAsync(ct);
        if (topic == null) return null; // Manual live searches retain their existing TTL and billing behavior.
        if (request.RequestKey != "live-ai:" + liveId) throw new ArgumentException("Mã tổng hợp không khớp lượt theo dõi.");
        var plan = ResearchPlanning.Plan(request.Question);
        if (plan.Status != "ready") return null;
        var hash = ResearchReuse.Key(plan.Scope, intelligence, localSemantic);
        var candidate = await (from a in db.ResearchAnswerRuns.AsNoTracking()
            where a.OwnerKey == owner && a.RequestHash == hash && a.State == "Complete" && a.AnswerJson != null
                && db.Set<TopicFollowCycle>().Any(c => c.TopicId == topic && c.RunId != liveId &&
                    db.LiveResearchRuns.Any(l => l.Id == c.RunId && l.OwnerKey == owner && l.AnswerRunId == a.Id))
            orderby a.CreatedUtc descending
            select a.Id).FirstOrDefaultAsync(ct);
        if (candidate == Guid.Empty) return null;

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var resource = "business-usage:" + userId.Value;
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Research request busy',1;", ct);
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == userId && !u.Disabled, ct)) throw new BusinessException(401, "Tài khoản không còn khả dụng.");
        // Let Answer handle idempotent replays and conflicts; this path must never replace a receipt.
        if (await db.ResearchAnswerRuns.AnyAsync(a => a.OwnerKey == owner && a.RequestKey == request.RequestKey, ct)) return null;
        var cached = await db.ResearchAnswerRuns.AsNoTracking().SingleAsync(a => a.Id == candidate, ct);
        if (cached.State != "Complete" || cached.AnswerJson == null || cached.CorpusHash.Length == 0 ||
            cached.CorpusHash != await ResearchReuse.CorpusAsync(db, plan.Scope, ct) || !await answers.FreshAsync(cached, ct, historical: true)) return null;
        var dependencies = JsonSerializer.Deserialize<ContentDependency[]>(cached.DependenciesJson, Intelligence.Json)!;
        var ids = dependencies.Select(d => d.Id).ToArray();
        var expiry = await db.Contents.Where(c => ids.Contains(c.Id)).Select(c => (DateTime?)c.ExpiresUtc).MinAsync(ct);
        var end = DateTime.UtcNow.Add(ResearchReuse.Lifetime);
        if (expiry < end) end = expiry.Value;
        var originalId = cached.CachedFromId ?? cached.Id;
        var run = new ResearchAnswerRun { OwnerKey = owner, RequestKey = request.RequestKey, RequestHash = hash, State = "Complete",
            QuestionJson = cached.QuestionJson, CorpusHash = cached.CorpusHash, CachedFromId = originalId,
            DependenciesJson = cached.DependenciesJson, PostKeys = cached.PostKeys, ExpiresUtc = end };
        var replay = ResearchReuse.Replay(JsonSerializer.Deserialize<ResearchAnswer>(cached.AnswerJson, Intelligence.Json)!, run.Id, originalId, end);
        // Preserve AsOfUtc and original usage; the new receipt reports zero provider/embedding calls.
        run.AnswerJson = JsonSerializer.Serialize(replay, Intelligence.Json);
        db.ResearchAnswerRuns.Add(run); db.Add(ResearchCosting.Capture(run, intelligence.Extraction, researchCosts));
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return replay;
    }

    public async Task<ResearchAnswer> Answer(ResearchAnswerRequest request, Guid? userId, bool admin, CancellationToken ct, PreparedTopicEvidence? prepared = null)
    {
        if (request.Question == null || string.IsNullOrWhiteSpace(request.RequestKey) || request.RequestKey.Length > 128)
            throw new ArgumentException("Cần câu hỏi và mã yêu cầu hợp lệ.");
        var plan = ResearchPlanning.Plan(request.Question);
        ReviewedEvidence? reviewed = null;
        if(request.Question.ReviewSnapshotId is {} reviewId){
            if(prepared!=null)throw new ArgumentException("Không trộn bản chốt sàng lọc với tổng hợp kết quả cũ.");
            reviewed=await ReviewSnapshots.Load(db,reviewId,ct);
            if(userId!=reviewed.Snapshot.UserId || request.Question.PostIds is not {Length:1} || request.Question.PostIds[0]!=reviewed.Post.Id || request.Question.Focus!=reviewed.Snapshot.BrandName ||
                request.Question.Source!=null || request.Question.Community!=null || request.Question.From!=null || request.Question.To!=null)throw new ArgumentException("Phạm vi phải khớp thương hiệu và bài viết của bản chốt.");
            ResearchAnswers.ReviewedSources(reviewed); // Budget is checked before quota or provider calls.
        }
        if (plan.Status != "ready") return ResearchAnswers.ScopeAnswer(plan);
        if (!intelligence.Ready) throw new AnalysisException("AnalysisUnavailable");
        if (!admin && !userId.HasValue) throw new BusinessException(401, "Vui lòng đăng nhập.");
        var owner = userId?.ToString("N") ?? "local-workspace";
        var hash = ResearchReuse.Key(plan.Scope,intelligence,localSemantic);
        if(reviewed!=null)hash=Intelligence.Hash(hash+":reviewed-evidence-v1:"+reviewed.Snapshot.Fingerprint);
        if (prepared != null) hash = Intelligence.Hash(hash + ":topic-synthesis-v1:" + prepared.Fingerprint);
        ResearchAnswerRun run;
        await using (var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            // Same lock namespace as ReserveSearch: legacy discovery and answers share the purchased allowance.
            var resource = "business-usage:" + (userId?.ToString() ?? owner);
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Research request busy',1;", ct);
            if(reviewed!=null){
                var reviewLock="workspace-content:"+reviewed.Snapshot.WorkspaceId.ToString("N");
                await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={reviewLock},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Review busy',1;",ct);
                reviewed=await ReviewSnapshots.Load(db,reviewed.Snapshot.Id,ct);
            }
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
                return ResearchReuse.Replay(replay,existing.Id,existing.CachedFromId??existing.Id,existing.ExpiresUtc);
            }
            var cached=await db.ResearchAnswerRuns.AsNoTracking().Where(r=>r.OwnerKey==owner&&r.RequestHash==hash&&
                r.State=="Complete"&&r.AnswerJson!=null&&r.ExpiresUtc>DateTime.UtcNow&&r.CachedFromId==null)
                .OrderByDescending(r=>r.CreatedUtc).FirstOrDefaultAsync(ct);
            if(cached!=null&&await answers.FreshAsync(cached,ct)){
                var saved=JsonSerializer.Deserialize<ResearchAnswer>(cached.AnswerJson!,Intelligence.Json)!;
                run=new(){OwnerKey=owner,RequestKey=request.RequestKey,RequestHash=hash,State="Complete",
                    QuestionJson=cached.QuestionJson,CorpusHash=cached.CorpusHash,CachedFromId=cached.Id,
                    DependenciesJson=cached.DependenciesJson,PostKeys=cached.PostKeys,ExpiresUtc=cached.ExpiresUtc};
                var replay=ResearchReuse.Replay(saved,run.Id,cached.Id,cached.ExpiresUtc);
                run.AnswerJson=JsonSerializer.Serialize(replay,Intelligence.Json);
                db.ResearchAnswerRuns.Add(run);db.Add(ResearchCosting.Capture(run,intelligence.Extraction,researchCosts));
                await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return replay;
            }
            if (await db.ResearchAnswerRuns.AnyAsync(r => r.OwnerKey == owner && r.State == "Running" && r.ExpiresUtc > DateTime.UtcNow, ct))
                throw new BusinessException(409, "Bạn đang có một lượt nghiên cứu chạy. Hãy chờ hoàn tất trước khi bắt đầu lượt khác.");
            if (await db.ResearchAnswerRuns.CountAsync(r => r.OwnerKey == owner && r.CachedFromId==null && r.CreatedUtc > DateTime.UtcNow.AddMinutes(-10), ct) >= 10)
                throw new BusinessException(429, "Đã đạt giới hạn bảo vệ chi phí: tối đa 10 lượt mới trong 10 phút.");
            run = new() { OwnerKey = owner, RequestKey = request.RequestKey, RequestHash = hash,
                QuestionJson=JsonSerializer.Serialize(plan.Scope,Intelligence.Json),CorpusHash=reviewed?.Snapshot.Fingerprint??await ResearchReuse.CorpusAsync(db,plan.Scope,ct) };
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
            db.Add(ResearchCosting.Capture(run,intelligence.Extraction,researchCosts));
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        }
        try
        {
            using var tracking=new ProviderCallScope(run.Id,journal);
            var result = prepared == null ? await answers.ExecuteAsync(run, plan, ct) : await answers.ExecuteTopicAsync(run, plan, prepared, ct);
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

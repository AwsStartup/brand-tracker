using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public sealed record ResearchFeedbackInput(string Rating,string? Reason=null);
public sealed class ResearchFeedbackService(ProblemDbContext db,ResearchHistory history)
{
    public static readonly string[] Reasons=["Relevant","Actionable","OffTopic","Shallow","WeakEvidence","MissingContext"];
    private async Task<ResearchAnswerRun> Resolve(Guid id,Guid user,CancellationToken ct)
    {
        var owner=user.ToString("N");
        var run=await db.ResearchAnswerRuns.AsNoTracking().SingleOrDefaultAsync(r=>r.Id==id&&r.OwnerKey==owner,ct)
            ??throw new BusinessException(404,"Không tìm thấy kết quả nghiên cứu này.");
        if(run.CachedFromId is Guid root)run=await db.ResearchAnswerRuns.AsNoTracking().SingleOrDefaultAsync(r=>r.Id==root&&r.OwnerKey==owner&&r.CachedFromId==null,ct)
            ??throw new BusinessException(404,"Không tìm thấy kết quả nghiên cứu gốc.");
        return run;
    }
    public async Task<object> Read(Guid id,Guid user,CancellationToken ct)
    {
        var run=await Resolve(id,user,ct);var feedback=await db.Set<ResearchFeedback>().AsNoTracking().SingleOrDefaultAsync(f=>f.RunId==run.Id&&f.UserId==user,ct);
        return new{runId=run.Id,feedback?.Rating,feedback?.Reason,feedback?.UpdatedUtc};
    }
    public async Task Save(Guid id,Guid user,ResearchFeedbackInput input,CancellationToken ct)
    {
        if(input.Rating is not("Useful" or "Partial" or "NotUseful")||input.Reason!=null&&!Reasons.Contains(input.Reason))
            throw new ArgumentException("Chọn mức hữu ích và lý do hợp lệ.");
        // Same owner/freshness rules as opening history; no model, embedding or quota is used.
        await history.Read(id,user,false,ct);
        var run=await Resolve(id,user,ct);
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"research-feedback:"+run.Id},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Feedback busy',1;",ct);
        if(!await db.ResearchAnswerRuns.AnyAsync(r=>r.Id==run.Id&&r.State=="Complete"&&r.AnswerJson!=null,ct))
            throw new BusinessException(409,"Kết quả đã hết hiệu lực; hãy nghiên cứu lại trước khi đánh giá.");
        var row=await db.Set<ResearchFeedback>().SingleOrDefaultAsync(f=>f.RunId==run.Id,ct);
        if(row==null){row=new(){RunId=run.Id,UserId=user};db.Add(row);}
        if(row.Rating!=input.Rating||row.Reason!=input.Reason){row.Rating=input.Rating;row.Reason=input.Reason;row.UpdatedUtc=DateTime.UtcNow;}
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    public async Task Remove(Guid id,Guid user,CancellationToken ct)
    {
        var run=await Resolve(id,user,ct);
        await db.Set<ResearchFeedback>().Where(f=>f.RunId==run.Id&&f.UserId==user).ExecuteDeleteAsync(ct);
    }
}

using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record ResearchHistoryEntry(string Kind,Guid Id,string Question,string State,DateTime CreatedUtc,
    int Calls,int Embeddings,long InputTokens,long OutputTokens,bool Cached,Guid? CachedFromId=null,string? PostId=null,bool CanOpen=false,bool UsageIncomplete=false);
public sealed class ResearchHistory(ProblemDbContext db,ResearchAnswers answers)
{
    public async Task<object> List(Guid? user,bool admin,int offset,string kind,CancellationToken ct)
    {
        if(offset is <0 or >5000||kind is not ("all" or "answers" or "live" or "analyses"))throw new ArgumentException("Trang lịch sử không hợp lệ.");
        if(!admin&&!user.HasValue)throw new BusinessException(401,"Vui lòng đăng nhập.");
        const int size=20;var take=offset+size;var owner=LiveResearchService.Owner(user);var items=new List<ResearchHistoryEntry>();var total=0;
        if(kind is "all" or "answers"){
            var query=db.ResearchAnswerRuns.AsNoTracking().Where(r=>r.OwnerKey==owner);total+=await query.CountAsync(ct);
            var rows=await query.OrderByDescending(r=>r.CreatedUtc).ThenByDescending(r=>r.Id).Take(take)
                .Select(r=>new {r.Id,r.QuestionJson,r.State,r.CreatedUtc,r.ProviderCalls,r.EmbeddingRequests,r.InputTokens,r.OutputTokens,r.UsageIncomplete,r.CachedFromId,CanOpen=r.AnswerJson!=null}).ToArrayAsync(ct);
            foreach(var r in rows)items.Add(new("answers",r.Id,Question(r.QuestionJson),r.State,r.CreatedUtc,r.ProviderCalls,r.EmbeddingRequests,r.InputTokens,r.OutputTokens,
                r.CachedFromId!=null,r.CachedFromId,CanOpen:r.CanOpen&&r.State=="Complete",UsageIncomplete:r.UsageIncomplete));
        }
        if(kind is "all" or "live"){
            var query=db.LiveResearchRuns.AsNoTracking().Where(r=>r.OwnerKey==owner);total+=await query.CountAsync(ct);
            var rows=await query.OrderByDescending(r=>r.CreatedUtc).ThenByDescending(r=>r.Id).Take(take)
                .Select(r=>new {r.Id,r.RequestJson,r.State,r.CreatedUtc,r.ExpiresUtc}).ToArrayAsync(ct);
            foreach(var r in rows)items.Add(new("live",r.Id,Question(r.RequestJson),r.State,r.CreatedUtc,0,0,0,0,false,CanOpen:r.ExpiresUtc>DateTime.UtcNow));
        }
        if(admin&&(kind is "all" or "analyses")){
            var query=db.AnalysisRuns.AsNoTracking();total+=await query.CountAsync(ct);
            var rows=await query.OrderByDescending(r=>r.CreatedUtc).ThenByDescending(r=>r.Id).Take(take)
                .Select(r=>new {r.Id,r.PostId,r.State,r.CreatedUtc,r.ProviderCalls,r.EmbeddingCalls,r.InputTokens,r.OutputTokens,r.UsageIncomplete,r.Reused,r.Processed,
                    Title=db.Contents.Where(c=>c.Id==r.PostId).Select(c=>c.Title).FirstOrDefault()}).ToArrayAsync(ct);
            foreach(var r in rows)items.Add(new("analyses",r.Id,r.Title??r.PostId,r.State,r.CreatedUtc,r.ProviderCalls,r.EmbeddingCalls,r.InputTokens,r.OutputTokens,
                r.Reused>0&&r.Reused==r.Processed,PostId:r.PostId,CanOpen:r.State!="Obsolete",UsageIncomplete:r.UsageIncomplete));
        }
        return new {Items=items.OrderByDescending(r=>r.CreatedUtc).ThenByDescending(r=>r.Id).ThenBy(r=>r.Kind).Skip(offset).Take(size),
            Total=total,NextOffset=offset+size<total?(int?)(offset+size):null};
    }
    public async Task<ResearchAnswer> Read(Guid id,Guid? user,bool admin,CancellationToken ct)
    {
        if(!admin&&!user.HasValue)throw new BusinessException(401,"Vui lòng đăng nhập.");
        var owner=LiveResearchService.Owner(user);
        var run=await db.ResearchAnswerRuns.AsNoTracking().SingleOrDefaultAsync(r=>r.Id==id&&r.OwnerKey==owner,ct)
            ??throw new BusinessException(404,"Không tìm thấy lịch sử này.");
        if(run.State!="Complete"||run.AnswerJson==null||!await answers.FreshAsync(run,ct,historical:true))
            throw new BusinessException(409,"Bằng chứng đã thay đổi hoặc bị gỡ; chỉ giữ thông tin lượt chạy, không hiển thị kết luận cũ.");
        var answer=JsonSerializer.Deserialize<ResearchAnswer>(run.AnswerJson,Intelligence.Json)!;
        return ResearchReuse.Replay(answer,run.Id,run.CachedFromId??run.Id,run.ExpiresUtc,historical:true);
    }
    private static string Question(string json){
        try{using var doc=JsonDocument.Parse(json);return doc.RootElement.TryGetProperty("q",out var q)&&q.ValueKind==JsonValueKind.String?q.GetString()!:"Lượt nghiên cứu đã lưu";}
        catch(JsonException){return "Lượt nghiên cứu đã lưu";}
    }
}

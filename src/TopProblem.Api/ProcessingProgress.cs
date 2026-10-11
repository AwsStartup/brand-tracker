using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record ProcessingItem(string Id,string Kind,string Source,string Text,string State);
public sealed record ProcessingSnapshot(string State,string Stage,string Title,int Calls,int Embeddings,long Tokens,
    int Processed,int Selected,int Reused,DateTime StartedUtc,ProcessingItem[] Items,string? PostId=null,bool Cached=false);

// Read existing receipts and worker counters; polling never starts work or calls a model.
public static class ProcessingProgress
{
    public static void MapProcessingProgressEndpoints(this WebApplication app)
    {
        app.MapGet("/api/research/progress",async(string requestKey,HttpContext context,ProblemDbContext db,BusinessOptions options,CancellationToken ct)=>{
            context.Response.Headers.CacheControl="no-store";
            return await Answer(db,requestKey,options.Enabled?BusinessEndpoints.UserId(context):null,!options.Enabled||BusinessEndpoints.IsAdmin(context),ct);
        });
        app.MapGet("/api/analyses/{id:guid}/progress",async(Guid id,HttpContext context,ProblemDbContext db,BusinessOptions options,CancellationToken ct)=>{
            if(options.Enabled&&!BusinessEndpoints.IsAdmin(context))throw new BusinessException(403,"Chỉ quản trị viên được xem tiến độ trích xuất.");
            context.Response.Headers.CacheControl="no-store";
            return await Analysis(db,id,ct);
        });
    }
    public static async Task<ProcessingSnapshot> Answer(ProblemDbContext db,string requestKey,Guid? user,bool admin,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(requestKey)||requestKey.Length>128)throw new ArgumentException("Mã yêu cầu không hợp lệ.");
        if(!admin&&!user.HasValue)throw new BusinessException(401,"Vui lòng đăng nhập.");
        var run=await db.ResearchAnswerRuns.AsNoTracking().SingleOrDefaultAsync(r=>r.OwnerKey==LiveResearchService.Owner(user)&&r.RequestKey==requestKey,ct)
            ??throw new BusinessException(404,"Lượt nghiên cứu chưa có tiến độ.");
        var state=run.State=="Running"&&run.ExpiresUtc<=DateTime.UtcNow?"Stale":run.State;
        var stage=state=="Running"?run.ProviderCalls switch{0=>"retrieval",1=>"selection",2=>"synthesis",_=>"verification"}:
            state=="Complete"?(run.CachedFromId.HasValue?"cache":"complete"):"failed";
        if(state=="Running" && run.RequestKey.StartsWith("topic:",StringComparison.Ordinal))
            stage=run.ProviderCalls switch{0=>"retrieval",1=>"synthesis",_=>"verification"};
        var title=stage switch{"retrieval"=>"Truy hồi hội thoại phù hợp","selection"=>"Chọn bài & sàng lọc comment",
            "synthesis"=>"Tổng hợp từ bằng chứng","verification"=>"Kiểm chứng kết luận và trích dẫn",
            "cache"=>"Đã tìm thấy cache hợp lệ","complete"=>"Kết quả đã sẵn sàng",_=>"Lượt xử lý đã dừng"};
        var items=new List<ProcessingItem>();
        if(state=="Running"){
            var dependencies=JsonSerializer.Deserialize<ContentDependency[]>(run.DependenciesJson,Intelligence.Json)??[];
            var hashes=dependencies.ToDictionary(d=>d.Id,d=>d.Hash);var ids=hashes.Keys.ToArray();
            var scope=JsonSerializer.Deserialize<ResearchQuestion>(run.QuestionJson,Intelligence.Json);
            if(scope!=null){
                var now=DateTime.UtcNow;var posts=ResearchRetrieval.Posts(db,scope,now);
                var rows=await db.Contents.AsNoTracking().Where(c=>ids.Contains(c.Id)&&c.Availability=="Available"&&c.ExpiresUtc>now&&
                    posts.Any(p=>p.Id==(c.Kind=="Post"?c.Id:c.PostId)&&p.Source==c.Source)).ToArrayAsync(ct);
                var valid=rows.Where(c=>hashes[c.Id]==ContentRevisions.Observation(c)).ToArray();
                foreach(var c in valid.Where(c=>c.Kind=="Post").OrderBy(c=>c.Id).Take(3).Concat(valid.Where(c=>c.Kind=="Comment").OrderBy(c=>c.Id).Take(9)))
                    items.Add(new(c.Id,c.Kind,c.Source,Clip(c.Kind=="Post"?c.Title??c.Body:c.Body,240),"Context"));
            }
        }
        return new(state,stage,title,run.ProviderCalls,run.EmbeddingRequests,run.InputTokens+run.OutputTokens,0,0,0,DateTime.SpecifyKind(run.CreatedUtc,DateTimeKind.Utc),items.ToArray(),Cached:run.CachedFromId.HasValue);
    }
    public static async Task<ProcessingSnapshot> Analysis(ProblemDbContext db,Guid id,CancellationToken ct)
    {
        var run=await db.AnalysisRuns.AsNoTracking().SingleOrDefaultAsync(r=>r.Id==id,ct)??throw new BusinessException(404,"Không tìm thấy lượt phân tích.");
        var items=new List<ProcessingItem>();var post=await db.Contents.AsNoTracking().SingleOrDefaultAsync(c=>c.Id==run.PostId,ct);
        if(post!=null&&Intelligence.Available(post,DateTime.UtcNow)&&run.State is "Running" or "Queued"){
            var units=await db.AnalysisUnits.AsNoTracking().Where(u=>u.RunId==id)
                .OrderBy(u=>u.State=="Processing"?0:u.State=="Complete"?1:2).ThenBy(u=>u.AnchorId).Take(8)
                .Select(u=>new{u.AnchorId,u.State,u.DependenciesJson}).ToArrayAsync(ct);
            var ids=units.Select(u=>u.AnchorId).ToArray();var rows=await db.Contents.AsNoTracking().Where(c=>ids.Contains(c.Id)&&c.Source==post.Source&&
                (c.Id==post.Id||c.PostId==post.Id)&&c.Availability=="Available"&&c.ExpiresUtc>DateTime.UtcNow).ToDictionaryAsync(c=>c.Id,ct);
            foreach(var u in units){
                if(!rows.TryGetValue(u.AnchorId,out var c))continue;
                var own=(JsonSerializer.Deserialize<ContentDependency[]>(u.DependenciesJson,Intelligence.Json)??[]).FirstOrDefault(d=>d.Id==c.Id);
                if(own==null||own.Hash!=ContentRevisions.Evidence(c))continue;
                items.Add(new(c.Id,c.Kind,c.Source,Clip(c.Kind=="Post"?c.Title??c.Body:c.Body,240),u.State));
            }
        }
        var stage=run.State=="Queued"?"queued":run.State=="Running"?(run.CancelRequested?"stopping":"analysis"):
            run.State is "Complete" or "Partial"?"complete":"failed";
        return new(run.State,stage,stage switch{"queued"=>"Đã vào hàng đợi phân tích","analysis"=>"Trích xuất giá trị trong từng comment",
            "stopping"=>"Đang dừng sau phần đã xử lý","complete"=>"Đã xử lý xong phạm vi phân tích",_=>"Lượt phân tích đã dừng"},
            run.ProviderCalls,run.EmbeddingCalls,run.InputTokens+run.OutputTokens,run.Processed,run.Selected,run.Reused,DateTime.SpecifyKind(run.CreatedUtc,DateTimeKind.Utc),items.ToArray(),run.PostId);
    }
    private static string Clip(string? value,int length)
    {
        if(string.IsNullOrWhiteSpace(value))return "[Không có nội dung chữ]";
        if(value.Length<=length)return value;
        if(char.IsHighSurrogate(value[length-1]))length--;
        return value[..length]+"…";
    }
}

using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public static class DataRecoveryEndpoints
{
    public static void MapDataRecoveryEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/data-recovery",InventoryAsync);
        app.MapGet("/api/admin/data-recovery/preview",async(string snapshot,IRecoverySnapshotReader reader,CancellationToken ct)=>{
            var result=await reader.ReadAsync(snapshot,0,ct);return new{result.Database,result.Eligible};
        });
        app.MapPost("/api/admin/data-recovery/apply",async(RecoveryApplyRequest request,ContentRecovery recovery,HttpContext context,CancellationToken ct)=>
            await recovery.ApplyAsync(request,BusinessEndpoints.UserId(context),ct));
    }
    public static async Task<object> InventoryAsync(ProblemDbContext db,IRecoverySnapshotReader snapshots,ConversationSourceOptions sources,RedditOptions reddit,CancellationToken ct)
    {
        var missing=db.Contents.AsNoTracking().Where(c=>c.Availability=="Expired"&&c.Body==null);
        var bySource=await missing.GroupBy(c=>c.Source).Select(g=>new{source=g.Key,count=g.Count()}).ToArrayAsync(ct);
        var grouped=await missing.GroupBy(c=>new{c.Source,Root=c.Kind=="Post"?c.Id:c.PostId}).OrderByDescending(g=>g.Count()).ThenBy(g=>g.Key.Root)
            .Select(g=>new{g.Key.Source,g.Key.Root,Missing=g.Count()}).Take(51).ToArrayAsync(ct);
        var roots=grouped.Take(50).ToArray();var ids=roots.Where(r=>r.Root!=null).Select(r=>r.Root!).ToArray();
        var posts=await db.Contents.Where(c=>ids.Contains(c.Id)&&c.Kind=="Post").Select(c=>new{c.Id,c.Availability,c.Title,c.Source}).ToArrayAsync(ct);
        var counts=await db.Contents.Where(c=>c.Kind=="Comment"&&c.PostId!=null&&ids.Contains(c.PostId)).GroupBy(c=>c.PostId).Select(g=>new{PostId=g.Key,Count=g.Count()}).ToArrayAsync(ct);
        var copies=new List<object>();foreach(var name in await snapshots.ListAsync(ct)){
            try{copies.Add(new{database=name,eligible=(int?)(await snapshots.ReadAsync(name,0,ct)).Eligible,error=(string?)null});}
            catch(SourceException e){copies.Add(new{database=name,eligible=(int?)null,error=e.Code});}
        }
        var audit=await db.BusinessAudit.AsNoTracking().Where(a=>a.Action=="ContentRecoveryApplied").OrderByDescending(a=>a.Id)
            .Select(a=>new{a.Id,a.CreatedUtc,a.Note}).Take(20).ToArrayAsync(ct);
        return new{asOfUtc=DateTime.UtcNow,missingText=bySource.Sum(s=>s.count),bySource,snapshots=copies,truncated=grouped.Length>50,
            roots=roots.Select(r=>{var post=posts.FirstOrDefault(p=>p.Id==r.Root);var count=counts.FirstOrDefault(c=>c.PostId==r.Root)?.Count??0;
                var enabled=r.Source=="reddit"?reddit.IsConfigured:sources.IsEnabled(r.Source);
                var prefix=r.Source+(r.Source is "youtube" or "tiktok"?":v_":":t3_");
                var valid=r.Root!=null&&r.Root.StartsWith(prefix,StringComparison.Ordinal)&&r.Root.Length>prefix.Length&&r.Root.Length-prefix.Length<=32&&r.Root[prefix.Length..].All(c=>char.IsAsciiLetterOrDigit(c)||c is '_' or '-');
                var reason=post==null?"Không còn bài gốc trong kho":post.Availability is "Deleted" or "Removed" or "Suppressed"?"Bài đã bị gỡ hoặc ẩn":!enabled?"Nguồn chưa được bật":!valid?"Định danh chưa hỗ trợ":count>=5000?"Đã chạm giới hạn 5.000 comment":null;
                return new{postId=r.Root,source=r.Source,title=post?.Title,missing=r.Missing,canRecrawl=reason==null,reason};}),
            history=audit.Select(a=>{using var json=JsonDocument.Parse(a.Note);var result=json.RootElement.GetProperty("result").Deserialize<RecoveryApplyResult>(Intelligence.Json)!;return new{a.Id,a.CreatedUtc,result.Snapshot,result.Restored,result.Skipped,result.Remaining};})};
    }
}

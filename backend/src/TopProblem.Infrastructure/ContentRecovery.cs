using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
namespace TopProblem.Infrastructure;

public sealed record RecoveryApplyRequest(string Snapshot,string RequestKey,int Limit=100);
public sealed record RecoveryApplyResult(string Snapshot,int Restored,int Skipped,int Remaining,long AuditId,bool Replayed=false);
public sealed class ContentRecovery(ProblemDbContext db,ContentStore store,IRecoverySnapshotReader snapshots)
{
    private sealed record Receipt(string Hash,RecoveryApplyResult Result);
    public async Task<RecoveryApplyResult> ApplyAsync(RecoveryApplyRequest request,Guid actor,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(request.RequestKey)||request.RequestKey.Length>128||request.Limit is <1 or >200)throw new ArgumentException("Cần mã yêu cầu và giới hạn 1–200 nội dung.");
        var key="recovery:"+Intelligence.Hash(actor.ToString("N")+"\n"+request.RequestKey);var hash=Intelligence.Hash(request.Snapshot+"\n"+request.Limit);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        await db.Database.ExecuteSqlRawAsync("DECLARE @r int;EXEC @r=sp_getapplock @Resource='content-recovery-apply',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;IF @r<0 THROW 51001,'Recovery busy',1;",ct);
        var previous=await db.BusinessAudit.AsNoTracking().SingleOrDefaultAsync(a=>a.Action=="ContentRecoveryApplied"&&a.Target==key,ct);
        if(previous!=null){var receipt=JsonSerializer.Deserialize<Receipt>(previous.Note,Intelligence.Json)!;if(receipt.Hash!=hash)throw new SourceException("IdempotencyConflict");await tx.CommitAsync(ct);return receipt.Result with{AuditId=previous.Id,Replayed=true};}
        var snapshot=await snapshots.ReadAsync(request.Snapshot,request.Limit,ct);var restored=0;var skipped=0;
        foreach(var incoming in snapshot.Items){
            var current=await db.Contents.SingleOrDefaultAsync(c=>c.Id==incoming.Id,ct);
            if(!Matches(current,incoming)||await BlockedAsync(incoming,ct)){skipped++;continue;}
            incoming.Availability="Available";incoming.ExpiresUtc=ContentStoragePolicy.NoExpiry;
            incoming.ContentHash=RedditParser.Hash(incoming.Title,incoming.Body,incoming.ParentId,incoming.Author,incoming.Availability);SignalFilter.Apply(incoming);
            await store.UpsertAsync(incoming,ct);restored++;
        }
        await db.SaveChangesAsync(ct);
        var remaining=(await snapshots.ReadAsync(request.Snapshot,0,ct)).Eligible;
        var result=new RecoveryApplyResult(request.Snapshot,restored,skipped,remaining,0);
        var audit=new BusinessAudit{ActorId=actor,Action="ContentRecoveryApplied",Target=key,Note=JsonSerializer.Serialize(new Receipt(hash,result),Intelligence.Json)};db.BusinessAudit.Add(audit);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        return result with{AuditId=audit.Id};
    }
    private static bool Matches(Content? current,Content incoming)=>current!=null&&current.Availability=="Expired"&&current.Body==null&&incoming.Availability=="Available"&&
        current.Source==incoming.Source&&current.ExternalId==incoming.ExternalId&&current.Kind==incoming.Kind&&current.PostId==incoming.PostId&&current.ParentId==incoming.ParentId&&
        incoming.Source is ("reddit" or "reddit-archive" or "hackernews" or "youtube" or "tiktok" or "threads" or "facebook")&&
        (incoming.Kind=="Comment"?!string.IsNullOrWhiteSpace(incoming.Body):incoming.Kind=="Post"&&!string.IsNullOrWhiteSpace(incoming.Title+incoming.Body))&&
        incoming.Body?.Trim() is not("[deleted]" or "[removed]");
    private async Task<bool> BlockedAsync(Content item,CancellationToken ct)
    {
        if(item.Kind=="Comment"&&!await db.Contents.AnyAsync(p=>p.Id==item.PostId&&p.Kind=="Post"&&p.Availability!="Deleted"&&p.Availability!="Removed"&&p.Availability!="Suppressed",ct))return true;
        return item.Source is "reddit" or "reddit-archive"&&await db.Contents.AnyAsync(c=>c.ExternalId==item.ExternalId&&(c.Source=="reddit"||c.Source=="reddit-archive")&&(c.Availability=="Deleted"||c.Availability=="Removed"||c.Availability=="Suppressed"),ct);
    }
}

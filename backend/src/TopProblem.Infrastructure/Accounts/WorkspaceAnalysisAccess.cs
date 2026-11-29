using System.Data;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class WorkspaceAnalysisAccess
{
    public const string Revoked = "AnalysisAccessRevoked";
    public static string Key(ProblemDbContext db,string key) => !db.RequireWorkspaceContent ? key :
        "workspace:"+Intelligence.Hash(db.ContentWorkspaceId+":"+db.ContentActorId+":"+key);

    public static async Task<WorkspaceAnalysisScope?> CaptureAsync(ProblemDbContext db,CancellationToken ct)
    {
        if(!db.RequireWorkspaceContent)return null;
        if(db.ContentActorId is not {} user || db.ContentWorkspaceId is not {} workspace || await WorkspaceContentAccess.DefaultAsync(db,user,ct)!=workspace)
            throw new AnalysisException(Revoked);
        var stamp=await db.BusinessUsers.Where(u=>u.Id==user&&!u.Disabled).Select(u=>u.SecurityStamp).SingleAsync(ct);
        var stampHash=Intelligence.Hash(stamp);
        if(db.AuthenticatedActorStampHash is {} authenticated && authenticated!=stampHash)throw new AnalysisException(Revoked);
        return new(){WorkspaceId=workspace,UserId=user,ActorStampHash=stampHash};
    }

    public static async Task EnsureReplayAsync(ProblemDbContext db,WorkspaceAnalysisScope? scope,Guid runId,CancellationToken ct)
    {
        if(scope==null)return;
        var pinned=await db.Set<WorkspaceAnalysisScope>().AsNoTracking().SingleOrDefaultAsync(s=>s.AnalysisRunId==runId,ct);
        if(pinned==null || pinned.WorkspaceId!=scope.WorkspaceId || pinned.UserId!=scope.UserId || pinned.ActorStampHash!=scope.ActorStampHash)
            throw new AnalysisException(Revoked);
    }

    public static async Task EnsureAsync(ProblemDbContext db,WorkspaceAnalysisScope? scope,string postId,CancellationToken ct,bool publishing=false)
    {
        if(scope==null)return;
        if(publishing)
        {
            if(db.Database.CurrentTransaction==null)throw new InvalidOperationException("Publishing requires the analysis transaction.");
            var resource="workspace-content:"+scope.WorkspaceId.ToString("N");
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Analysis access busy',1;",ct);
        }
        if(db.ContentWorkspaceId!=scope.WorkspaceId || db.ContentActorId!=scope.UserId ||
            await WorkspaceContentAccess.DefaultAsync(db,scope.UserId,ct)!=scope.WorkspaceId)throw new AnalysisException(Revoked);
        var stamp=await db.BusinessUsers.AsNoTracking().Where(u=>u.Id==scope.UserId&&!u.Disabled).Select(u=>u.SecurityStamp).SingleOrDefaultAsync(ct);
        if(stamp==null || Intelligence.Hash(stamp)!=scope.ActorStampHash || !await db.Contents.AnyAsync(c=>c.Id==postId&&c.Kind=="Post",ct))
            throw new AnalysisException(Revoked);
    }

    // State/usage only. Content and result reads keep their workspace query filters.
    public static async Task CancelAsync(ProblemDbContext db,Guid id,string error,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        // Lock the run before its units, matching the publishing transaction's order.
        var control=await db.AnalysisRuns.FromSqlInterpolated($"SELECT * FROM AnalysisRuns WITH (UPDLOCK,HOLDLOCK) WHERE Id={id}")
            .IgnoreQueryFilters().AsNoTracking().SingleOrDefaultAsync(ct);
        if(control==null || control.State is not ("Queued" or "Running" or "Cancelled") || control.State=="Cancelled"&&control.ErrorCode!=error)
        { await tx.CommitAsync(ct); return; }
        var inflight=await db.AnalysisUnits.IgnoreQueryFilters().AnyAsync(u=>u.RunId==id&&u.State=="Processing",ct);
        var changed=await db.AnalysisRuns.IgnoreQueryFilters().Where(r=>r.Id==id&&(r.State=="Queued"||r.State=="Running"))
            .ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Cancelled").SetProperty(r=>r.CancelRequested,true)
                .SetProperty(r=>r.ErrorCode,error).SetProperty(r=>r.LeaseUntilUtc,(DateTime?)null).SetProperty(r=>r.UpdatedUtc,DateTime.UtcNow)
                .SetProperty(r=>r.UsageIncomplete,r=>r.UsageIncomplete || inflight && (r.ProviderCalls>0 || r.EmbeddingCalls>0)),ct);
        if(changed>0 || control.State=="Cancelled")await db.AnalysisUnits.IgnoreQueryFilters().Where(u=>u.RunId==id&&(u.State=="Pending"||u.State=="Processing"))
            .ExecuteUpdateAsync(p=>p.SetProperty(u=>u.State,"Cancelled").SetProperty(u=>u.ErrorCode,error),ct);
        await tx.CommitAsync(ct);
    }
}

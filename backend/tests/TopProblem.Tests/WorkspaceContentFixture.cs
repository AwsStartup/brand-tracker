using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

internal static class WorkspaceContentFixture
{
    // Test arrangement only: explicitly admit the caller-selected roots. Production
    // admission remains restricted to verified collector runs, never an HTTP ID list.
    public static async Task Grant(ProblemDbContext db, Guid user, params string[] roots)
    {
        var workspace=await WorkspaceProvisioning.DefaultForCrm(db,user,default);await db.SaveChangesAsync();
        var run=new LiveResearchRun {UserId=user,OwnerKey=user.ToString("N"),RequestKey="fixture:"+Guid.NewGuid(),State="Complete",PostIdsJson=JsonSerializer.Serialize(roots)};
        db.Add(run);await db.SaveChangesAsync();
        foreach(var root in roots){
            var post=await db.Contents.IgnoreQueryFilters().SingleAsync(c=>c.Id==root&&c.Kind=="Post");
            db.WorkspaceCollectionItems.Add(new(){WorkspaceId=workspace,RunId=run.Id,LiveRunId=run.Id,ContentId=root,UserId=user,OwnerKey=run.OwnerKey,Basis="ExplicitTestFixture"});
            db.WorkspaceContentGrants.Add(new(){WorkspaceId=workspace,ContentId=root,Source=post.Source,AdmissionRunId=run.Id});
        }
        await db.SaveChangesAsync();
    }
}

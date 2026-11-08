using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class OwnedAnalysisRecoveryTests
{
    private static ProblemDbContext Fresh(ProblemDbContext db)=>new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options);
    private static ThreadIntelligence Service(ProblemDbContext db,IProblemExtractor? extractor=null)
    {var model=new TestIntelligenceModel();return new(db,IntelligenceTests.Options(false),extractor??model,model);}
    private static async Task<BusinessUser> Seed(ProblemDbContext db)
    {
        var user=await new AccountService(db,new(db,new())).Register(new(Guid.NewGuid()+"@example.test","Owner","analysis-recovery-password-123"),default,"Admin");
        if(!await db.Contents.IgnoreQueryFilters().AnyAsync()) {db.AddRange(IntelligenceTests.Rows());await db.SaveChangesAsync();}
        await WorkspaceContentFixture.Grant(db,user.Id,"fixture:p");WorkspaceContentAccess.Bind(db,await WorkspaceContentAccess.DefaultAsync(db,user.Id,default),user.Id);return user;
    }

    [SqlFact]
    public async Task CancellingTheSameRunConcurrentlyDoesNotDeadlockOrChangeAnotherRun()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await Seed(f.Db);var one=await Service(f.Db).SubmitAsync("fixture:p",new(1),"one",default);
        var b=await Seed(f.Db);var two=await Service(f.Db).SubmitAsync("fixture:p",new(1),"two",default);
        async Task Cancel(){await using var db=Fresh(f.Db);await WorkspaceAnalysisAccess.CancelAsync(db,one.Id,WorkspaceAnalysisAccess.Revoked,default);}
        await Task.WhenAll(Cancel(),Cancel(),Cancel());
        Assert.Equal("Cancelled",await f.Db.AnalysisRuns.IgnoreQueryFilters().Where(r=>r.Id==one.Id).Select(r=>r.State).SingleAsync());
        Assert.Equal("Queued",await f.Db.AnalysisRuns.IgnoreQueryFilters().Where(r=>r.Id==two.Id).Select(r=>r.State).SingleAsync());
        Assert.All(await f.Db.AnalysisUnits.IgnoreQueryFilters().AsNoTracking().Where(u=>u.RunId==one.Id).ToArrayAsync(),u=>Assert.Equal("Cancelled",u.State));
    }

    [SqlFact]
    public async Task RevocationDoesNotGloballyObsoleteAnotherWorkspacesSamePostAnalysis()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await Seed(f.Db);var one=await Service(f.Db).SubmitAsync("fixture:p",new(1),"one",default);
        var b=await Seed(f.Db);var two=await Service(f.Db).SubmitAsync("fixture:p",new(1),"two",default);
        await f.Db.WorkspaceMemberships.Where(m=>m.UserId==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(m=>m.Status,"Revoked"));
        await using(var worker=Fresh(f.Db))await Service(worker).RunAsync(one.Id,default);
        Assert.Equal("Queued",await f.Db.AnalysisRuns.IgnoreQueryFilters().Where(r=>r.Id==two.Id).Select(r=>r.State).SingleAsync());
        await using(var worker=Fresh(f.Db))await Service(worker).RunAsync(two.Id,default);
        Assert.Equal("Partial",await f.Db.AnalysisRuns.IgnoreQueryFilters().Where(r=>r.Id==two.Id).Select(r=>r.State).SingleAsync());
        Assert.Equal("UnitBudget",await f.Db.AnalysisRuns.IgnoreQueryFilters().Where(r=>r.Id==two.Id).Select(r=>r.ErrorCode).SingleAsync());
    }

    private sealed class CancelDuringRequest(CancellationTokenSource shutdown) : IProblemExtractor
    {
        public Task<ExtractionResponse> ExtractAsync(ConversationContext context,CancellationToken ct)
        {shutdown.Cancel();ct.ThrowIfCancellationRequested();throw new InvalidOperationException();}
    }
    [SqlFact]
    public async Task ShutdownRestoresScopeAndRecoveryDoesNotRepeatAnInterruptedProviderCall()
    {
        await using var f=await SqlTestDb.CreateAsync();await Seed(f.Db);var run=await Service(f.Db).SubmitAsync("fixture:p",new(1),"shutdown",default);
        using var stop=new CancellationTokenSource();await using(var worker=Fresh(f.Db))
        {
            await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>Service(worker,new CancelDuringRequest(stop)).RunAsync(run.Id,stop.Token));
            Assert.False(worker.RequireWorkspaceContent);Assert.Null(worker.ContentWorkspaceId);Assert.Null(worker.ContentActorId);
        }
        var waiting=await f.Db.AnalysisRuns.IgnoreQueryFilters().AsNoTracking().SingleAsync();Assert.Equal("Running",waiting.State);Assert.True(waiting.LeaseUntilUtc<DateTime.UtcNow);
        var model=new TestIntelligenceModel();await using(var worker=Fresh(f.Db))await Service(worker,model).RunAsync(run.Id,default);
        Assert.Equal(0,model.Calls);var recovered=await f.Db.AnalysisRuns.IgnoreQueryFilters().AsNoTracking().SingleAsync();Assert.Equal("Partial",recovered.State);Assert.True(recovered.UsageIncomplete);
        Assert.Equal("AiCallInterrupted",await f.Db.AnalysisUnits.IgnoreQueryFilters().Select(u=>u.ErrorCode).SingleAsync());
    }
}

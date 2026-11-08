using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using TopProblem.Api;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class OwnedAnalysisReadRaceTests
{
    private sealed class RevokeBeforeRows(Func<Task> revoke) : DbCommandInterceptor
    {
        public bool Triggered;
        public override async ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command,CommandEventData eventData,
            InterceptionResult<DbDataReader> result,CancellationToken cancellationToken=default)
        {
            if(!Triggered&&command.CommandText.Contains("FROM [Contents] AS [c]",StringComparison.Ordinal)&&command.CommandText.Contains("ORDER BY [c].[Id]",StringComparison.Ordinal))
            {Triggered=true;await revoke();}
            return result;
        }
    }

    [SqlFact]
    public async Task RevocationBetweenAuthorizationAndContentReadCancelsWithoutLeavingRunningLease()
    {
        await using var f=await SqlTestDb.CreateAsync();
        var user=await new AccountService(f.Db,new(f.Db,new())).Register(new(Guid.NewGuid()+"@example.test","Owner","analysis-read-race-123"),default,"Admin");
        f.Db.AddRange(IntelligenceTests.Rows());await f.Db.SaveChangesAsync();await WorkspaceContentFixture.Grant(f.Db,user.Id,"fixture:p");
        WorkspaceContentAccess.Bind(f.Db,await WorkspaceContentAccess.DefaultAsync(f.Db,user.Id,default),user.Id);
        var model=new TestIntelligenceModel();var run=await new ThreadIntelligence(f.Db,IntelligenceTests.Options(false),model,model).SubmitAsync("fixture:p",new(2),"read-race",default);
        var interceptor=new RevokeBeforeRows(()=>f.Db.WorkspaceMemberships.Where(m=>m.UserId==user.Id).ExecuteUpdateAsync(p=>p.SetProperty(m=>m.Status,"Revoked")));
        await using var worker=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).AddInterceptors(interceptor).Options);
        await new ThreadIntelligence(worker,IntelligenceTests.Options(false),model,model).RunAsync(run.Id,default);
        Assert.True(interceptor.Triggered);Assert.Equal(0,model.Calls);
        var stored=await f.Db.AnalysisRuns.IgnoreQueryFilters().AsNoTracking().SingleAsync();Assert.Equal("Cancelled",stored.State);Assert.Null(stored.LeaseUntilUtc);
    }
}

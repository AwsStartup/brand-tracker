using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class OwnedAnalysisRegressionTests
{
    [SqlFact]
    public async Task SameSourceGrantDoesNotExposeAnotherAccountsNewAnalysis()
    {
        await using var f=await SqlTestDb.CreateAsync();
        var accounts=new AccountService(f.Db,new(f.Db,new()));
        var a=await accounts.Register(new(Guid.NewGuid()+"@example.test","A","analysis-regression-123"),default,"Admin");
        var b=await accounts.Register(new(Guid.NewGuid()+"@example.test","B","analysis-regression-123"),default,"Admin");
        f.Db.AddRange(IntelligenceTests.Rows());await f.Db.SaveChangesAsync();
        await WorkspaceContentFixture.Grant(f.Db,a.Id,"fixture:p");await WorkspaceContentFixture.Grant(f.Db,b.Id,"fixture:p");
        WorkspaceContentAccess.Bind(f.Db,await WorkspaceContentAccess.DefaultAsync(f.Db,a.Id,default),a.Id);
        var model=new TestIntelligenceModel();var run=await new ThreadIntelligence(f.Db,IntelligenceTests.Options(false),model,model).SubmitAsync("fixture:p",new(),"same-post",default);
        await using(var worker=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options))
            await new ThreadIntelligence(worker,IntelligenceTests.Options(false),model,model).RunAsync(run.Id,default);
        WorkspaceContentAccess.Bind(f.Db,await WorkspaceContentAccess.DefaultAsync(f.Db,b.Id,default),b.Id);
        Assert.Equal(2,await f.Db.Contents.CountAsync());
        Assert.Empty(await f.Db.AnalysisRuns.AsNoTracking().Where(r=>r.Id==run.Id).ToArrayAsync());
        Assert.Empty(await f.Db.ProblemMentions.ToArrayAsync());
    }
}

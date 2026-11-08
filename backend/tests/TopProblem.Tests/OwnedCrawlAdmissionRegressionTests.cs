using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class OwnedCrawlAdmissionRegressionTests
{
    [SqlFact]
    public async Task CollectedUrlIsVisibleToItsSubmittingAccountWithoutManualLegacyReview()
    {
        await using var f=await SqlTestDb.CreateAsync();
        var user=await new AccountService(f.Db,new(f.Db,new())).Register(new(Guid.NewGuid()+"@example.test","Importer","regression-password-123"),default,"Admin");
        WorkspaceContentAccess.Bind(f.Db,await WorkspaceContentAccess.DefaultAsync(f.Db,user.Id,default),user.Id);
        var result=await new AutoCrawlBatch(f.Db,new(),new()).SubmitAsync(new(["https://news.ycombinator.com/item?id=101"]),"visible-import",default);
        await using var worker=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
        await new SourceCollector(worker,new ContentStore(worker,new()),[new PublicFeed()],NullLogger<SourceCollector>.Instance).CollectAsync(result.RunIds[0],default);
        Assert.Equal(1,await f.Db.Contents.CountAsync());
        Assert.Single((await new Queries(f.Db,new()).SearchAsync(new(GroupThreads:true),default)).Items);
    }
    private sealed class PublicFeed : IConversationSource
    {
        public string Name=>"hackernews";
        public Task<SourcePage> FetchAsync(string id,string? cursor,RequestBudget budget,CancellationToken ct)
        {
            budget.Take(); return Task.FromResult(new SourcePage([new Content{Id="hackernews:t3_101",PostId="hackernews:t3_101",Source="hackernews",ExternalId="t3_101",Kind="Post",Title="Brand feedback",ExpiresUtc=DateTime.MaxValue}],null));
        }
    }
}

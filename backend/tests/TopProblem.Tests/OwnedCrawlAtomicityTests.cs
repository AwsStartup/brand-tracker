using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class OwnedCrawlAtomicityTests
{
    [SqlFact]
    public async Task FailedAdmissionRollsBackSourceContentAndCheckpoint()
    {
        await using var f=await SqlTestDb.CreateAsync();
        var user=await new AccountService(f.Db,new(f.Db,new())).Register(new(Guid.NewGuid()+"@example.test","Owner","atomicity-password-123"),default,"Admin");
        WorkspaceContentAccess.Bind(f.Db,await WorkspaceContentAccess.DefaultAsync(f.Db,user.Id,default),user.Id);
        var run=(await new CrawlBatch(f.Db).SubmitAsync(new(["https://www.reddit.com/comments/post"],Source:"reddit"),"atomic",default)).RunIds[0];
        // Deliberate database failure at the final permission write; source rows must not survive it.
        await f.Db.Database.ExecuteSqlRawAsync("CREATE TRIGGER FailAdmission ON WorkspaceContentGrants AFTER INSERT AS THROW 51050,'Test admission failure',1;");
        await using(var worker=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options))
            await Assert.ThrowsAsync<DbUpdateException>(()=>new ThreadCollector(worker,new ContentStore(worker),new PageClient(),NullLogger<ThreadCollector>.Instance).CollectAsync(run,default));
        Assert.Empty(await f.Db.Contents.IgnoreQueryFilters().ToArrayAsync()); Assert.Empty(await f.Db.WorkspaceCollectionItems.ToArrayAsync());
        Assert.False(await f.Db.CrawlRuns.Where(r=>r.Id==run).Select(r=>r.InitialFetched).SingleAsync());
        Assert.Equal("Failed",await f.Db.CrawlRuns.Where(r=>r.Id==run).Select(r=>r.State).SingleAsync());
    }

    [SqlFact]
    public async Task RedditCollectorAdmitsSuccessfulPageAndRevocationBlocksItsResume()
    {
        await using var f=await SqlTestDb.CreateAsync();
        var user=await new AccountService(f.Db,new(f.Db,new())).Register(new(Guid.NewGuid()+"@example.test","Owner","reddit-owner-password-123"),default,"Admin");
        WorkspaceContentAccess.Bind(f.Db,await WorkspaceContentAccess.DefaultAsync(f.Db,user.Id,default),user.Id);
        var run=(await new CrawlBatch(f.Db).SubmitAsync(new(["https://www.reddit.com/comments/post"],Source:"reddit"),"reddit",default)).RunIds[0];
        await using(var worker=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options))
            await new ThreadCollector(worker,new ContentStore(worker),new PageClient(),NullLogger<ThreadCollector>.Instance).CollectAsync(run,default);
        Assert.NotEmpty(await f.Db.Contents.ToArrayAsync()); Assert.Single(await f.Db.WorkspaceContentGrants.ToArrayAsync());
        await f.Db.WorkspaceMemberships.ExecuteUpdateAsync(p=>p.SetProperty(m=>m.Status,"Revoked"));
        await f.Db.CrawlRuns.Where(r=>r.Id==run).ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Queued"));
        var source=new DeniedReddit();
        await using(var worker=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options))
            await new ThreadCollector(worker,new ContentStore(worker),source,NullLogger<ThreadCollector>.Instance).CollectAsync(run,default);
        Assert.Equal(0,source.Calls); Assert.Empty(await f.Db.Contents.ToArrayAsync());
        Assert.Equal("Cancelled",await f.Db.CrawlRuns.Where(r=>r.Id==run).Select(r=>r.State).SingleAsync());
    }
    private sealed class DeniedReddit : IRedditClient
    {
        public int Calls;
        public Task<RedditPage> FetchThreadAsync(string id,RequestBudget budget,CancellationToken ct) { Calls++; throw new InvalidOperationException("Source must not be called"); }
        public Task<RedditPage> FetchMoreAsync(string id,IReadOnlyList<PendingItem> pending,RequestBudget budget,CancellationToken ct) { Calls++; throw new InvalidOperationException("Source must not be called"); }
    }
}

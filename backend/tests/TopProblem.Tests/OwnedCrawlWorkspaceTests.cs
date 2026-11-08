using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Hangfire;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class OwnedCrawlWorkspaceTests
{
    private const string Root = "hackernews:t3_101";
    private static readonly BatchCrawlRequest Input = new(["https://news.ycombinator.com/item?id=101"], Source: "hackernews");
    private static Task<BusinessUser> User(ProblemDbContext db) => new AccountService(db, new(db, new())).Register(
        new(Guid.NewGuid() + "@example.test", "Crawl owner", "owned-crawl-password-123"), default, "Admin");
    private static async Task Bind(ProblemDbContext db, Guid user) => WorkspaceContentAccess.Bind(db, await WorkspaceContentAccess.DefaultAsync(db, user, default), user);
    private static ProblemDbContext Fresh(ProblemDbContext db) => new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options);
    private static SourceCollector Collector(ProblemDbContext db, Feed feed) => new(db, new(db, new()), [feed], NullLogger<SourceCollector>.Instance);
    private static Content Row(string id, string kind) => new() { Id=id, PostId=Root, Source="hackernews", ExternalId=id.Split(':')[1], Kind=kind,
        Title=kind=="Post" ? "FPT Software feedback" : null, Body="Public feedback", RetrievedUtc=DateTime.UtcNow, ExpiresUtc=DateTime.MaxValue };
    private sealed class Feed(Func<int, Task>? duringFetch = null, bool twoPages = false) : IConversationSource
    {
        public string Name => "hackernews";
        public int Calls;
        public async Task<SourcePage> FetchAsync(string id, string? cursor, RequestBudget budget, CancellationToken ct)
        {
            Calls++; budget.Take(); if (duringFetch != null) await duringFetch(Calls);
            return cursor == null ? new([Row(Root,"Post"), Row("hackernews:201","Comment")], twoPages ? "next" : null)
                : new([Row("hackernews:202","Comment")], null);
        }
    }

    [SqlFact]
    public async Task UrlImportAutomaticallyAdmitsRealCrawlAndKeepsOtherWorkspaceEmpty()
    {
        await using var f=await SqlTestDb.CreateAsync(); var a=await User(f.Db); var b=await User(f.Db); await Bind(f.Db,a.Id);
        var result=await new AutoCrawlBatch(f.Db,new(),new()).SubmitAsync(Input,"url-import",default);
        Assert.Empty(await f.Db.WorkspaceContentGrants.ToArrayAsync());
        await using(var worker=Fresh(f.Db)) await Collector(worker,new()).CollectAsync(Assert.Single(result.RunIds),default);
        Assert.Equal(2,await f.Db.Contents.CountAsync()); Assert.Single((await new Queries(f.Db,new()).SearchAsync(new(GroupThreads:true),default)).Items);
        var item=await f.Db.WorkspaceCollectionItems.SingleAsync(); Assert.Equal(result.RunIds[0],item.OwnedCrawlId); Assert.Equal(item.RunId,item.CrawlRunId);
        Assert.Null(item.LiveRunId); Assert.Null(item.LegacyReviewId); Assert.Equal("OwnedCrawl",item.Basis);
        Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync()); Assert.Empty(await f.Db.WorkspaceLegacyReviews.ToArrayAsync());
        await Bind(f.Db,b.Id); Assert.Empty(await f.Db.Contents.ToArrayAsync()); Assert.Null(await new Queries(f.Db,new()).ThreadAsync(Root,default));
        Assert.Equal(2,await f.Db.Contents.IgnoreQueryFilters().CountAsync());
    }

    [SqlFact]
    public async Task SameKeyIsPrivateToWorkspaceAndConcurrentRetryCreatesOneScope()
    {
        await using var f=await SqlTestDb.CreateAsync(); var a=await User(f.Db); var b=await User(f.Db);
        async Task<BatchCrawlResult> Submit(Guid actor) { await using var db=Fresh(f.Db); await Bind(db,actor); return await new CrawlBatch(db).SubmitAsync(Input,"same-key",default); }
        var two=await Task.WhenAll(Submit(a.Id),Submit(a.Id)); Assert.Single(two,r=>!r.Replayed); Assert.Equal(two[0].RunIds,two[1].RunIds);
        var other=await Submit(b.Id); Assert.NotEqual(two[0].RunIds[0],other.RunIds[0]); Assert.Equal(2,await f.Db.Set<WorkspaceCrawlScope>().CountAsync());
        await Bind(f.Db,a.Id); Assert.Equal("IdempotencyConflict",(await Assert.ThrowsAsync<SourceException>(()=>new CrawlBatch(f.Db).SubmitAsync(Input with{MaxRequests=41},"same-key",default))).Code);
    }

    [SqlFact]
    public async Task RevokedQueuedJobMakesNoSourceRequestAndStaleSubmitCannotReplay()
    {
        foreach (var state in new[] { "Revoked", "Suspended", "Disabled" })
        {
        await using var f=await SqlTestDb.CreateAsync(); var a=await User(f.Db); await Bind(f.Db,a.Id);
        var result=await new AutoCrawlBatch(f.Db,new(),new()).SubmitAsync(Input,"before-revoke",default);
        if(state=="Disabled") await f.Db.BusinessUsers.Where(u=>u.Id==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Disabled,true));
        else await f.Db.WorkspaceMemberships.Where(m=>m.UserId==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(m=>m.Status,state));
        var feed=new Feed(); await using(var worker=Fresh(f.Db)) await Collector(worker,feed).CollectAsync(result.RunIds[0],default);
        Assert.Equal(0,feed.Calls); Assert.Empty(await f.Db.Contents.IgnoreQueryFilters().ToArrayAsync()); Assert.Empty(await f.Db.WorkspaceContentGrants.ToArrayAsync());
        Assert.Equal("Cancelled",await f.Db.CrawlRuns.Where(r=>r.Id==result.RunIds[0]).Select(r=>r.State).SingleAsync());
        Assert.Equal("WorkspaceUnavailable",(await Assert.ThrowsAsync<SourceException>(()=>new AutoCrawlBatch(f.Db,new(),new()).SubmitAsync(Input,"before-revoke",default))).Code);
        Assert.Single(await f.Db.CrawlRuns.ToArrayAsync());
        }
    }

    [SqlFact]
    public async Task MembershipRevokedDuringFetchRollsBackPageAndAdmissionTogether()
    {
        await using var f=await SqlTestDb.CreateAsync(); var a=await User(f.Db); await Bind(f.Db,a.Id);
        var run=(await new CrawlBatch(f.Db).SubmitAsync(Input,"inflight",default)).RunIds[0];
        var feed=new Feed(async _=> { await using var other=Fresh(f.Db); await other.WorkspaceMemberships.Where(m=>m.UserId==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(m=>m.Status,"Revoked")); });
        await using(var worker=Fresh(f.Db)) await Collector(worker,feed).CollectAsync(run,default);
        Assert.Equal(1,feed.Calls); Assert.Empty(await f.Db.Contents.IgnoreQueryFilters().ToArrayAsync()); Assert.Empty(await f.Db.WorkspaceCollectionItems.ToArrayAsync());
        Assert.False(await f.Db.CrawlRuns.Where(r=>r.Id==run).Select(r=>r.InitialFetched).SingleAsync());
    }

    [SqlFact]
    public async Task GrantRevokedDuringSecondPageKeepsCheckpointAndCannotReactivateThroughNewCrawl()
    {
        await using var f=await SqlTestDb.CreateAsync(); var a=await User(f.Db); await Bind(f.Db,a.Id);
        var run=(await new CrawlBatch(f.Db).SubmitAsync(Input,"multi-page",default)).RunIds[0];
        var feed=new Feed(async call=> { if(call==2) { await using var other=Fresh(f.Db); await other.WorkspaceContentGrants.ExecuteUpdateAsync(p=>p.SetProperty(g=>g.Status,"Revoked").SetProperty(g=>g.RevokedUtc,DateTime.UtcNow).SetProperty(g=>g.Revision,g=>g.Revision+1)); } },true);
        await using(var worker=Fresh(f.Db)) await Collector(worker,feed).CollectAsync(run,default);
        Assert.Equal(2,feed.Calls); Assert.Equal(2,await f.Db.Contents.IgnoreQueryFilters().CountAsync()); Assert.Empty(await f.Db.Contents.ToArrayAsync());
        Assert.Equal("next",await f.Db.CrawlRuns.Where(r=>r.Id==run).Select(r=>r.CursorJson).SingleAsync());
        Assert.Equal("Cancelled",await f.Db.CrawlRuns.Where(r=>r.Id==run).Select(r=>r.State).SingleAsync());
        var next=(await new CrawlBatch(f.Db).SubmitAsync(Input,"attempt-again",default)).RunIds[0]; var denied=new Feed();
        await using(var worker=Fresh(f.Db)) await Collector(worker,denied).CollectAsync(next,default);
        Assert.Equal(0,denied.Calls); Assert.Equal("Revoked",(await f.Db.WorkspaceContentGrants.AsNoTracking().SingleAsync()).Status);
        Assert.Single(await f.Db.WorkspaceCollectionItems.ToArrayAsync());
    }

    [SqlFact]
    public async Task RefreshRequiresExistingGrantAndRetainsOriginalAdmission()
    {
        await using var f=await SqlTestDb.CreateAsync(); var a=await User(f.Db); var b=await User(f.Db); await Bind(f.Db,a.Id);
        var run=(await new CrawlBatch(f.Db).SubmitAsync(Input,"first",default)).RunIds[0];
        await using(var worker=Fresh(f.Db)) await Collector(worker,new()).CollectAsync(run,default);
        await Bind(f.Db,b.Id); Assert.Equal("RefreshPostNotFound",(await Assert.ThrowsAsync<SourceException>(()=>new ThreadRefresh(f.Db,new(),new()).SubmitAsync(Root,new("refresh"),default))).Code);
        await Bind(f.Db,a.Id); var refresh=await new ThreadRefresh(f.Db,new(),new()).SubmitAsync(Root,new("refresh"),default);
        Assert.Equal(Root,(await f.Db.Set<WorkspaceCrawlScope>().SingleAsync(s=>s.CrawlRunId==refresh.Id)).RequiredContentId);
        Assert.True((await new ThreadRefresh(f.Db,new(),new()).SubmitAsync(Root,new("refresh"),default)).Replayed);
        await using(var worker=Fresh(f.Db)) await Collector(worker,new()).CollectAsync(refresh.Id,default);
        Assert.Equal(2,await f.Db.WorkspaceCollectionItems.CountAsync()); Assert.Equal(run,(await f.Db.WorkspaceContentGrants.SingleAsync()).AdmissionRunId);
        Assert.Single(await f.Db.BusinessAudit.Where(x=>x.Action=="WorkspaceContentAdmitted").ToArrayAsync());
    }

    [SqlFact]
    public async Task SystemCrawlKeepsLegacyReceiptAndRequiresExplicitReview()
    {
        await using var f=await SqlTestDb.CreateAsync(); var result=await new CrawlBatch(f.Db).SubmitAsync(Input,"system-key",default);
        await Collector(f.Db,new()).CollectAsync(result.RunIds[0],default);
        Assert.StartsWith("batch:"+RedditParser.Hash("system-key")+":",(await f.Db.CrawlRuns.SingleAsync()).IdempotencyKey);
        Assert.Empty(await f.Db.Set<WorkspaceCrawlScope>().ToArrayAsync()); Assert.Empty(await f.Db.WorkspaceContentGrants.ToArrayAsync());
        Assert.Equal(2,await f.Db.Contents.CountAsync());
    }

    [SqlFact]
    public async Task CompositeForeignKeysRejectForeignOwnerAndMigrationRollbackPreservesCanonicalData()
    {
        await using var f=await SqlTestDb.CreateAsync(); var a=await User(f.Db); var b=await User(f.Db); await Bind(f.Db,a.Id);
        var run=(await new CrawlBatch(f.Db).SubmitAsync(Input,"migration",default)).RunIds[0];
        await using(var worker=Fresh(f.Db)) await Collector(worker,new()).CollectAsync(run,default);
        var foreign=(await f.Db.Workspaces.SingleAsync(w=>w.OwnerUserId==b.Id)).Id;
        await Assert.ThrowsAsync<Microsoft.Data.SqlClient.SqlException>(()=>f.Db.Database.ExecuteSqlInterpolatedAsync($"UPDATE WorkspaceCrawlScopes SET WorkspaceId={foreign} WHERE CrawlRunId={run}"));
        await Assert.ThrowsAsync<Microsoft.Data.SqlClient.SqlException>(()=>f.Db.Database.ExecuteSqlInterpolatedAsync($"UPDATE WorkspaceCollectionItems SET WorkspaceId={foreign}, UserId={b.Id}, OwnerKey={b.Id.ToString("N")} WHERE OwnedCrawlId={run}"));
        var migrator=f.Db.GetService<IMigrator>(); await migrator.MigrateAsync("20261107155059_ReviewedLegacyContent"); await migrator.MigrateAsync();
        f.Db.ChangeTracker.Clear(); Assert.Equal(2,await f.Db.Contents.IgnoreQueryFilters().CountAsync()); Assert.Single(await f.Db.CrawlRuns.ToArrayAsync());
        Assert.Empty(await f.Db.Set<WorkspaceCrawlScope>().ToArrayAsync()); Assert.Empty(await f.Db.WorkspaceCollectionItems.ToArrayAsync()); Assert.Empty(await f.Db.WorkspaceContentGrants.ToArrayAsync());
    }

    [SqlFact]
    public async Task AuthenticatedApiPinsBatchAndSingleRedditOwnerWithoutGrantingBeforeFetch()
    {
        await using var f=await SqlTestDb.CreateAsync(); var a=await User(f.Db); var jobs=new LiveResearchTests.FakeJobs();
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b=>b.ConfigureServices(s=> {
            s.RemoveAll<IBackgroundJobClient>(); s.AddSingleton<IBackgroundJobClient>(jobs);
            s.RemoveAll<RedditOptions>(); s.AddSingleton(new RedditOptions{Enabled=true,AccessApproved=true,ClientId="fixture",ClientSecret="fixture",UserAgent="BrandTracker test"});
        }));
        using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")}); await Csrf(client);
        (await client.PostAsJsonAsync("/api/account/login",new LoginInput(a.Email,"owned-crawl-password-123"))).EnsureSuccessStatusCode(); await Csrf(client);
        client.DefaultRequestHeaders.Add("Idempotency-Key","http-key");
        (await client.PostAsJsonAsync("/api/crawl-import/submit",Input)).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/api/sources/hackernews/threads/batch",Input)).EnsureSuccessStatusCode();
        var reddit=new CrawlRequest("https://www.reddit.com/comments/abc123");
        Assert.Equal(HttpStatusCode.Accepted,(await client.PostAsJsonAsync("/api/reddit/threads/crawl",reddit)).StatusCode);
        Assert.Equal(HttpStatusCode.Accepted,(await client.PostAsJsonAsync("/api/reddit/threads/crawl",reddit)).StatusCode);
        Assert.Equal(3,jobs.Count); Assert.Equal(3,await f.Db.Set<WorkspaceCrawlScope>().CountAsync());
        Assert.All(await f.Db.Set<WorkspaceCrawlScope>().ToArrayAsync(),s=>Assert.Equal(a.Id,s.UserId)); Assert.Empty(await f.Db.WorkspaceContentGrants.ToArrayAsync());
    }
    private static async Task Csrf(HttpClient client) { var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf"); client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString()); }
}

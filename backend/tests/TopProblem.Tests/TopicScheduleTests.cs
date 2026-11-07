using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Hangfire;
using Hangfire.Common;
using Hangfire.States;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class ScheduledSqlTheoryAttribute:TheoryAttribute
{
    public ScheduledSqlTheoryAttribute(){if(string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("TOPPROBLEM_TEST_SQL")))Skip="Set TOPPROBLEM_TEST_SQL to run SQL integration tests.";}
}

public class TopicScheduleTests
{
    private static ScheduleRequest Topic(string source="youtube",string sort="relevance",string time="all")=>
        new("Tìm việc IT",source,Sort:sort,IntervalMinutes:60,MaxComments:50,Mode:"topic",Query:"  sinh viên IT tìm việc  ",TimeRange:time);

    [Fact] public void TopicValidationUsesActualPlatformCapabilities()
    {
        foreach(var source in SocialSearch.Platforms)CollectionSchedules.Validate(Topic(source));
        CollectionSchedules.Validate(Topic("reddit","recent","day"));
        CollectionSchedules.Validate(Topic("youtube","popular","week") with {IntervalMinutes=1440});
        foreach(var r in new[]{Topic() with {Query=" "},Topic() with {Query=new string('x',251)},Topic("hackernews"),
            Topic("facebook","recent"),Topic("threads",time:"day"),Topic() with {Community="startups"},Topic() with {Mode="invalid"}})
            Assert.Throws<ArgumentException>(()=>CollectionSchedules.Validate(r));
    }

    [ScheduledSqlTheory]
    [InlineData("youtube","https://www.youtube.com/watch?v=jNQXAC9IVRw","jNQXAC9IVRw")]
    [InlineData("facebook","https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/","3126358697558960")]
    [InlineData("threads","https://www.threads.com/@person/post/DGabcdeF123","DGabcdeF123")]
    [InlineData("tiktok","https://www.tiktok.com/@person/video/7410000000000000001","7410000000000000001")]
    [InlineData("reddit","https://www.reddit.com/r/startups/comments/abc123/test/","abc123")]
    public async Task DiscoveryUsesNativeQueryAndPreservesCanonicalUrlAndTopic(string source,string url,string id)
    {
        await using var f=await SqlTestDb.CreateAsync();var search=new FakeSearch {Urls=[url,url,"https://example.com/unsupported"]};
        var service=new CollectionSchedules(f.Db,new UnusedTrending(),new(),new(),search);
        var s=await service.CreateAsync(Topic(source),default);
        var tasks=await service.CheckAsync(s.Id,default);Assert.Single(tasks);
        var run=await f.Db.CrawlRuns.AsNoTracking().SingleAsync();
        Assert.Equal(source,run.Source);Assert.Equal(id,run.PostExternalId);Assert.Equal(url,run.SourceUrl);
        Assert.Equal("sinh viên IT tìm việc",run.Topic);Assert.Equal(50,run.MaxComments);
        Assert.Equal("sinh viên IT tìm việc",search.Query);Assert.Equal(20,search.Limit);
        Assert.Equal("relevance",search.Sort);Assert.Equal("all",search.Range);
        Assert.Empty(await service.CheckAsync(s.Id,default));Assert.Equal(1,search.Calls);
        Assert.Empty(await f.Db.AnalysisRuns.ToArrayAsync());Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact] public async Task LoginFailureIsVisibleAndDoesNotRetryEveryMinute()
    {
        await using var f=await SqlTestDb.CreateAsync();var search=new FakeSearch {Limitation="NativeSearchLoginRequired"};
        var service=new CollectionSchedules(f.Db,new UnusedTrending(),new(),new(),search);
        var s=await service.CreateAsync(Topic("facebook"),default);
        Assert.Empty(await service.CheckAsync(s.Id,default));Assert.Empty(await service.CheckAsync(s.Id,default));
        var c=await f.Db.CollectionChecks.AsNoTracking().SingleAsync();Assert.Equal("Failed",c.State);Assert.Equal(search.Limitation,c.ErrorCode);
        Assert.Empty(await f.Db.CrawlRuns.ToArrayAsync());Assert.Equal(1,search.Calls);
        var stored=await f.Db.CollectionSchedules.AsNoTracking().SingleAsync();Assert.Null(stored.LeaseUntilUtc);Assert.True(stored.NextRunUtc>DateTime.UtcNow.AddMinutes(59));
    }

    [SqlFact] public async Task ConcurrentChecksLeaseOnceAndSelectPlatformTopResult()
    {
        await using var f=await SqlTestDb.CreateAsync();var gate=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var entered=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var search=new FakeSearch{Urls=["https://www.youtube.com/watch?v=zNQXAC9IVRw","https://www.youtube.com/watch?v=aNQXAC9IVRw"],BeforeResult=async()=>{entered.SetResult();await gate.Task;}};
        var service=new CollectionSchedules(f.Db,new UnusedTrending(),new(),new(),search);
        var s=await service.CreateAsync(Topic() with {MaxPosts=1},default);var first=service.CheckAsync(s.Id,default);
        await entered.Task.WaitAsync(TimeSpan.FromSeconds(10));
        try{
            await using var other=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
            Assert.Empty(await new CollectionSchedules(other,new UnusedTrending(),new(),new(),search).CheckAsync(s.Id,default));
        }finally{gate.SetResult();}
        Assert.Single(await first);Assert.Equal(1,search.Calls);Assert.Single(await f.Db.CollectionChecks.ToArrayAsync());
        Assert.Equal("zNQXAC9IVRw",(await f.Db.CrawlRuns.AsNoTracking().SingleAsync()).PostExternalId);
    }

    [SqlFact] public async Task DiscoveryFailureStillRefreshesKnownFacebookGroupUsingStoredUrl()
    {
        await using var f=await SqlTestDb.CreateAsync();const string url="https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/";
        var search=new FakeSearch {Urls=[url]};var service=new CollectionSchedules(f.Db,new UnusedTrending(),new(),new(),search);
        var s=await service.CreateAsync(Topic("facebook"),default);await service.CheckAsync(s.Id,default);
        await f.Db.CrawlRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Complete").SetProperty(r=>r.UpdatedUtc,DateTime.UtcNow.AddHours(-2)));
        await f.Db.CollectionSchedules.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.NextRunUtc,DateTime.UtcNow.AddMinutes(-1)));
        search.Limitation="NativeSearchUnavailable";
        Assert.Single(await service.CheckAsync(s.Id,default));
        var run=await f.Db.CrawlRuns.AsNoTracking().OrderByDescending(r=>r.CreatedUtc).FirstAsync();Assert.Equal(url,run.SourceUrl);
        var check=await f.Db.CollectionChecks.AsNoTracking().OrderByDescending(c=>c.StartedUtc).FirstAsync();Assert.Equal("Partial",check.State);Assert.Equal(1,check.RefreshQueued);
    }

    [SqlFact] public async Task EditAndRunNowKeepScopeAndEnforceLeaseAndCooldown()
    {
        await using var f=await SqlTestDb.CreateAsync();var service=new CollectionSchedules(f.Db,new UnusedTrending(),new(),new(),new FakeSearch());
        var r=Topic();var s=await service.CreateAsync(r,default);
        Assert.Equal("ScheduleBusy",await service.RequestNowAsync(s.Id,default)); // already pending
        Assert.True(await service.UpdateAsync(s.Id,r with {IntervalMinutes=1440,MaxComments=100,Sort="popular",TimeRange="day"},default));
        var updated=await f.Db.CollectionSchedules.AsNoTracking().SingleAsync();Assert.True(updated.NextRunUtc>DateTime.UtcNow.AddHours(23));
        Assert.Equal("Queued",await service.RequestNowAsync(s.Id,default));Assert.Equal("ScheduleBusy",await service.RequestNowAsync(s.Id,default));
        await service.CheckAsync(s.Id,default);Assert.Equal("ScheduleBusy",await service.RequestNowAsync(s.Id,default));
        await Assert.ThrowsAsync<ArgumentException>(()=>service.UpdateAsync(s.Id,r with {Query="chủ đề khác"},default));
        await f.Db.CollectionSchedules.ExecuteUpdateAsync(p=>p.SetProperty(x=>x.LeaseUntilUtc,DateTime.UtcNow.AddMinutes(5)));
        var busy=await Assert.ThrowsAsync<SourceException>(()=>service.UpdateAsync(s.Id,r,default));Assert.Equal("ScheduleBusy",busy.Code);
        await service.SetEnabledAsync(s.Id,false,default);Assert.Equal("Paused",await service.RequestNowAsync(s.Id,default));
        Assert.Equal("NotFound",await service.RequestNowAsync(Guid.NewGuid(),default));
    }

    [SqlFact] public async Task SchedulerIsolatesBrokenScheduleAndUsesDedicatedQueue()
    {
        await using var f=await SqlTestDb.CreateAsync();
        f.Db.CollectionSchedules.AddRange(new CollectionSchedule{Name="broken",Source="unknown",NextRunUtc=DateTime.UtcNow.AddMinutes(-5)},
            new CollectionSchedule{Name="healthy",Source="youtube",Mode="topic",Query="IT",Sort="relevance",NextRunUtc=DateTime.UtcNow.AddMinutes(-4)});
        await f.Db.SaveChangesAsync();
        var services=new ServiceCollection();services.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(f.Db.Database.GetConnectionString()));
        services.AddSingleton<ITrendingPosts,UnusedTrending>();services.AddSingleton<ISocialSearch>(new FakeSearch{Urls=["https://www.youtube.com/watch?v=jNQXAC9IVRw"]});
        services.AddSingleton(new ConversationSourceOptions());services.AddSingleton(new RedditOptions());services.AddScoped<CollectionSchedules>();
        await using var provider=services.BuildServiceProvider();var jobs=new LiveResearchTests.FakeJobs();
        await new ScheduledCollectionJob(f.Db,provider.GetRequiredService<IServiceScopeFactory>(),jobs,NullLogger<ScheduledCollectionJob>.Instance).RunAsync(default);
        Assert.Equal(1,jobs.Count);Assert.Equal(2,await f.Db.CollectionChecks.CountAsync());
        Assert.Contains(await f.Db.CollectionChecks.AsNoTracking().ToArrayAsync(),c=>c.State=="Failed");
        var method=typeof(ScheduledCollectionJob).GetMethod("RunAsync")!;var attr=(QueueAttribute)Attribute.GetCustomAttribute(method,typeof(QueueAttribute))!;
        Assert.Equal("scheduler",attr.Queue);
    }

    [SqlFact] public async Task ScheduleHttpRequiresAdminAndCsrfAndReportsDisabledWorkers()
    {
        await using var f=await SqlTestDb.CreateAsync();var jobs=new LiveResearchTests.FakeJobs();
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b=>{
            b.UseEnvironment("Development");b.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{
                ["ConnectionStrings:TopProblem"]=f.Db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            b.ConfigureServices(s=>{
                s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(f.Db.Database.GetConnectionString()));
                s.RemoveAll<IBackgroundJobClient>();s.AddSingleton<IBackgroundJobClient>(jobs);
                s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true});
                s.RemoveAll<ISocialSearch>();s.AddSingleton<ISocialSearch>(new FakeSearch());
            });
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new("http://localhost")});
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/collection/status")).StatusCode);
        await Csrf(client);await client.PostAsJsonAsync("/api/account/register",new RegisterInput("scheduler@example.test","Tester","password-for-test-123"));await Csrf(client);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync("/api/collection/status")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync("/api/collection/schedules",Topic())).StatusCode);
        await f.Db.BusinessUsers.ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Role,"Admin"));
        var status=await client.GetFromJsonAsync<JsonElement>("/api/collection/status");Assert.Equal("Disabled",status.GetProperty("state").GetString());
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/collection/schedules",Topic())).StatusCode);
        await Csrf(client);var created=await client.PostAsJsonAsync("/api/collection/schedules",Topic());Assert.Equal(HttpStatusCode.Created,created.StatusCode);
        var row=(await created.Content.ReadFromJsonAsync<CollectionSchedule>())!;
        Assert.Equal(HttpStatusCode.NoContent,(await client.PutAsJsonAsync("/api/collection/schedules/"+row.Id,Topic() with {IntervalMinutes=1440})).StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable,(await client.PostAsJsonAsync("/api/collection/schedules/"+row.Id+"/run",new{})).StatusCode);
        Assert.Equal(0,jobs.Count);Assert.Empty(await f.Db.AnalysisRuns.ToArrayAsync());
    }
    private static async Task Csrf(HttpClient c){var json=await c.GetFromJsonAsync<JsonElement>("/api/account/csrf");c.DefaultRequestHeaders.Remove("X-CSRF-Token");c.DefaultRequestHeaders.Add("X-CSRF-Token",json.GetProperty("token").GetString());}
    private class UnusedTrending:ITrendingPosts{public Task<string[]> ListAsync(CollectionSchedule s,CancellationToken ct)=>throw new InvalidOperationException("Topic discovery must use native search.");}
    private sealed class FakeSearch:ISocialSearch
    {
        public string[] Urls=[];public string? Limitation,Query,Sort,Range;public int Calls,Limit;public Func<Task>? BeforeResult;
        public bool CanSearch(string source)=>true;
        public async Task<SocialSearchResult> SearchAsync(string source,string question,int limit,CancellationToken ct,string sort="relevance",string timeRange="all")
        {Calls++;Query=question;Limit=limit;Sort=sort;Range=timeRange;if(BeforeResult!=null)await BeforeResult();return new(Urls,Limitation);}
    }
}

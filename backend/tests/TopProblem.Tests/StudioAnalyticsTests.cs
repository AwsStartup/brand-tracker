using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Tests;

public class StudioAnalyticsTests
{
    private static readonly DateTime Now=new(2026,10,11,0,0,0,DateTimeKind.Utc);
    [SqlFact] public async Task AggregatesVietnamCalendarAndSeparatesInventoryFromActivityAndCustomerFeedback()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var member=new BusinessUser{Email="member@example.test",Name="Member",CreatedUtc=Now.AddDays(-1)};
        var admin=new BusinessUser{Email="admin@example.test",Name="Admin",Role="Admin",CreatedUtc=Now.AddDays(-1)};db.AddRange(member,admin);
        var post=new Content{Id="p",ExternalId="p",Kind="Post",Source="reddit-archive",RetrievedUtc=Now.AddHours(-6),ExpiresUtc=DateTime.MaxValue};
        db.AddRange(post,new Content{Id="c1",ExternalId="c1",Source="reddit-archive",Kind="Comment",PostId="p",ParentId="p",Score=0,RetrievedUtc=Now.AddHours(-8),ExpiresUtc=DateTime.MaxValue},
            new Content{Id="c2",ExternalId="c2",Source="reddit-archive",Kind="Comment",PostId="p",ParentId="c1",RetrievedUtc=Now.AddDays(-20),ExpiresUtc=DateTime.MaxValue},
            new Content{Id="gone",ExternalId="gone",Kind="Post",Availability="Removed",RetrievedUtc=Now.AddHours(-1),ExpiresUtc=DateTime.MaxValue},
            new Content{Id="expired",ExternalId="expired",Kind="Comment",ExpiresUtc=Now});
        ResearchAnswerRun Run(string key,string owner,string state="Complete",Guid? cache=null)=>new(){RequestKey=key,OwnerKey=owner,State=state,CachedFromId=cache,CreatedUtc=Now.AddHours(-6),QuestionJson="private question"};
        var original=Run("original",member.Id.ToString("N"));var unvoted=Run("unvoted",member.Id.ToString("N"));var cached=Run("cache",member.Id.ToString("N"),cache:original.Id);var adminRun=Run("admin",admin.Id.ToString("N"));var failed=Run("failed",member.Id.ToString("N"),"Failed");
        db.AddRange(original,unvoted,cached,adminRun,failed,new ResearchFeedback{RunId=original.Id,UserId=member.Id,Rating="Useful"},new ResearchFeedback{RunId=adminRun.Id,UserId=admin.Id,Rating="NotUseful"});
        var plan=new BusinessPlan{Name="Fixture",Description="Fixture",PriceVnd=100000,Published=true};db.Add(plan);
        db.AddRange(new BusinessOrder{UserId=member.Id,PlanId=plan.Id,Code="A",AmountVnd=80000,DiscountVnd=20000,PaidUtc=Now.AddHours(-6),State="Paid",StartsUtc=Now.AddDays(-1),EndsUtc=Now.AddDays(1)},
            new BusinessOrder{UserId=member.Id,PlanId=plan.Id,Code="B",AmountVnd=50000,PaidUtc=Now.AddHours(-8),State="Revoked"});
        db.Add(new CrawlRun{IdempotencyKey="crawl",PostExternalId="p",CreatedUtc=Now.AddHours(-1),State="Partial"});await db.SaveChangesAsync();
        var v=await StudioAnalytics.ReadAsync(db,7,Now,new(),new(),true,default);
        Assert.Equal("Asia/Ho_Chi_Minh",v.Timezone);Assert.Equal(new DateTime(2026,10,4,17,0,0),v.FromUtc);Assert.Equal(7,v.Daily.Length);
        Assert.Equal("2026-10-11",v.Daily[^1].Date);Assert.Equal(1,v.Daily[^1].Posts);Assert.Equal(0,v.Daily[^1].Comments);Assert.Equal(1,v.Daily[^2].Comments);
        Assert.Equal(1,v.StoredPosts);Assert.Equal(2,v.StoredComments);Assert.Equal(2,v.Unavailable);Assert.Contains(v.AvailabilityStates,s=>s.Name=="Removed"&&s.Count==1);Assert.Contains(v.AvailabilityStates,s=>s.Name=="ExpiredByClock"&&s.Count==1);Assert.Equal(1,v.Sources[0].Replies);Assert.Equal(1,v.Sources[0].ScoreKnown);
        Assert.Equal(5,v.Daily[^1].Answers);Assert.Equal(1,v.CachedAnswers);Assert.Equal(1,v.Daily[^1].Failed);
        Assert.Equal(2,v.Quality.Eligible);Assert.Equal(1,v.Quality.Rated);Assert.Equal(50,v.Quality.ResponsePercent);Assert.Equal(100,v.Quality.UsefulPercent);
        Assert.Equal(130000,v.CollectedVnd);Assert.Equal(20000,v.DiscountVnd);Assert.Equal(2,v.PaidOrders);Assert.Equal(1,v.ActivePaidAccounts);Assert.Equal(1,v.NewMembers);
        Assert.Equal(80000,v.Daily[^1].CollectedVnd);Assert.Equal(50000,v.Daily[^2].CollectedVnd);Assert.Equal("Partial",Assert.Single(v.CrawlStates).Name);
        Assert.DoesNotContain("private",JsonSerializer.Serialize(v));
    }
    [SqlFact] public async Task EmptyDataAndMissingUsageDoNotInventCostQualityOrLatency()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var empty=await StudioAnalytics.ReadAsync(db,30,Now,new(),new(),false,default);
        Assert.Null(empty.Quality.UsefulPercent);Assert.Null(empty.Quality.ResponsePercent);Assert.Null(empty.Ai.EstimatedVnd);Assert.Null(empty.Ai.P95Ms);Assert.Equal(30,empty.Daily.Length);Assert.All(empty.Daily,d=>Assert.Equal(0,d.Answers));
        var run=new ResearchAnswerRun{RequestKey="fixture",CreatedUtc=Now.AddHours(-1)};db.Add(run);
        db.AddRange(new ProviderCall{RunId=run.Id,StartedUtc=Now.AddHours(-1),Kind="Generation",State="Started",DurationMs=1},
            new ProviderCall{RunId=run.Id,StartedUtc=Now.AddHours(-1),Kind="Generation",State="ResponseReceived",DurationMs=5000},
            new ProviderCall{RunId=run.Id,StartedUtc=Now.AddHours(-1),Kind="EmbeddingCache",State="CacheHit",InputTokens=0,OutputTokens=0,DurationMs=0},
            new ProviderCall{RunId=run.Id,StartedUtc=Now.AddHours(1),Kind="Generation",State="ResponseReceived",DurationMs=999999});await db.SaveChangesAsync();
        var v=await StudioAnalytics.ReadAsync(db,7,Now,new(),new(),false,default);
        Assert.Equal(3,v.Ai.TotalCalls);Assert.Equal(1,v.Ai.KnownCostCalls);Assert.Equal(2,v.Ai.UnknownCostCalls);Assert.Equal(0,v.Ai.EstimatedVnd);Assert.Equal(1,v.Ai.UsageKnownCalls);Assert.Equal(5000,v.Ai.P50Ms);Assert.Equal(5000,v.Ai.P95Ms);
    }
    [Theory][InlineData(1)][InlineData(365)] public async Task OnlyBoundedWindowsAreAllowed(int days)
    {
        await Assert.ThrowsAsync<ArgumentException>(()=>StudioAnalytics.ReadAsync(null!,days,Now,new(),new(),false,default));
    }
    [SqlFact] public async Task CostSampleIsBoundedAndItsCoverageIsExplicit()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var run=new ResearchAnswerRun{RequestKey="fixture"};db.Add(run);await db.SaveChangesAsync();
        await db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO ProviderCall(Id,RunId,Provider,Model,Operation,Kind,State,StartedUtc) SELECT TOP(10001) NEWID(),{run.Id},'OpenAI','test','responses','Generation','Started',{Now.AddHours(-1)} FROM sys.all_objects a CROSS JOIN sys.all_objects b");
        var v=await StudioAnalytics.ReadAsync(db,7,Now,new(),new(),false,default);Assert.True(v.Ai.Truncated);Assert.Equal(10001,v.Ai.TotalCalls);Assert.Equal(10000,v.Ai.SampledCalls);Assert.Equal(10000,v.Ai.UnknownCostCalls);Assert.Null(v.Ai.EstimatedVnd);
    }
    [SqlFact] public async Task ApiIsAdminOnlyNoStoreAndReadOnly()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;
        await using var factory=new ApiTestFactory(db.Database.GetConnectionString()!).WithWebHostBuilder(b=>{
            b.UseEnvironment("Development");b.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{["ConnectionStrings:TopProblem"]=db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            b.ConfigureServices(s=>{s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(db.Database.GetConnectionString()));s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true});});
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new("http://localhost")});const string path="/api/admin/analytics/studio";
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync(path)).StatusCode);
        var csrf=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Add("X-CSRF-Token",csrf.GetProperty("token").GetString());
        (await client.PostAsJsonAsync("/api/account/register",new RegisterInput("analytics@example.test","Member","password-for-tests-123"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync(path)).StatusCode);await db.BusinessUsers.ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Role,"Admin"));
        var response=await client.GetAsync(path+"?days=90");response.EnsureSuccessStatusCode();Assert.True(response.Headers.CacheControl!.NoStore);
        var v=await response.Content.ReadFromJsonAsync<StudioAnalyticsView>();Assert.Equal(90,v!.Daily.Length);
        Assert.Equal(HttpStatusCode.BadRequest,(await client.GetAsync(path+"?days=10000")).StatusCode);
        Assert.Empty(await db.Set<ProviderCall>().ToArrayAsync());Assert.Empty(await db.ResearchAnswerRuns.ToArrayAsync());Assert.Empty(await db.BusinessUsage.ToArrayAsync());
    }
}

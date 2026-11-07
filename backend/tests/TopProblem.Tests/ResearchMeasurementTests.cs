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

public class ResearchMeasurementTests
{
    private static ResearchCostOptions Rates()=>new(){Rates=[new(){Provider="OpenAI",Model="test",Version="test-v1",EffectiveUtc=new(2026,1,1,0,0,0,DateTimeKind.Utc),InputVndPerMillion=1000000,OutputVndPerMillion=2000000}]};
    private static IntelligenceOptions IntelligenceOptions(){var o=IntelligenceTests.Options(false);o.Extraction.Provider="OpenAI";o.Extraction.Model="test";return o;}
    private static ResearchAnswers Answers(ProblemDbContext db,ResearchAnswerTests.FakeResearch model)=>new(db,model,new(db,IntelligenceOptions(),new TestIntelligenceModel()));
    private static ResearchAnswerService Service(ProblemDbContext db,ResearchAnswerTests.FakeResearch model,ResearchCostOptions rates)=>new(db,Answers(db,model),new(db,new(){FreeSearchLimit=10}),IntelligenceOptions(),researchCosts:rates);
    private static async Task<Guid> Seed(ProblemDbContext db){
        var user=new BusinessUser{Email=Guid.NewGuid()+"@example.test",Name="Tester"};db.Add(user);
        for(var i=1;i<=2;i++){
            var post="reddit-archive:t3_shop"+i;
            db.Contents.Add(new(){Id=post,PostId=post,ExternalId="t3_shop"+i,Source="reddit-archive",Kind="Post",Title="Vận hành cửa hàng nhỏ",Body="Kinh nghiệm xử lý đơn hàng.",ExpiresUtc=DateTime.MaxValue});
            db.Contents.Add(new(){Id="reddit-archive:t1_shop"+i,PostId=post,ParentId=post,ExternalId="t1_shop"+i,Source="reddit-archive",Kind="Comment",Body="Tôi phải chép lại đơn hàng từ tin nhắn vào sổ.",ExpiresUtc=DateTime.MaxValue});
        }await db.SaveChangesAsync();return user.Id;
    }
    private static ResearchAnswerRequest Request(string key)=>new(new("Khó khăn khi xử lý đơn hàng của cửa hàng nhỏ?",Focus:"Cửa hàng nhỏ"),key);
    [Fact] public void RatesAreFrozenAndMissingUsageIsNeverInvented(){
        var options=Rates();options.Validate();var run=new ResearchAnswerRun{State="Complete",ProviderCalls=3,InputTokens=30,OutputTokens=15};
        var snapshot=ResearchCosting.Capture(run,new(){Provider="OpenAI",Model="test",Revision="2"},options);
        options.Rates[0].InputVndPerMillion=9000000;Assert.Equal(60,ResearchCosting.Estimate(run,snapshot).EstimatedAiVnd);
        Assert.Equal("test-v1",snapshot.RateVersion);Assert.Equal("2",snapshot.ModelRevision);
        Assert.Null(ResearchCosting.Estimate(run,null).EstimatedAiVnd);run.UsageIncomplete=true;Assert.Null(ResearchCosting.Estimate(run,snapshot).EstimatedAiVnd);
        run.UsageIncomplete=false;run.State="Running";Assert.Null(ResearchCosting.Estimate(run,snapshot).EstimatedAiVnd);
        run.State="Complete";run.CachedFromId=Guid.NewGuid();run.ProviderCalls=0;run.InputTokens=0;run.OutputTokens=0;
        Assert.Equal(0,ResearchCosting.Estimate(run,null).EstimatedAiVnd);
        options.Rates[0].EffectiveUtc=DateTime.UtcNow.AddYears(1);Assert.Null(ResearchCosting.Capture(run,new(){Provider="OpenAI",Model="test"},options).RateVersion);
        options.Rates[0].InputVndPerMillion=-1;Assert.Throws<InvalidOperationException>(options.Validate);
    }
    [SqlFact] public async Task ReceiptCapturesRateAtomicallyAndCacheNeverRebills(){
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch();var rates=Rates();var service=Service(f.Db,model,rates);
        var answer=await service.Answer(Request("first"),user,false,default);rates.Rates[0].Version="test-v2";rates.Rates[0].InputVndPerMillion=9000000;
        var cache=await service.Answer(Request("cache"),user,false,default);await service.Answer(Request("cache"),user,false,default);
        var records=await f.Db.Set<ResearchCostSnapshot>().AsNoTracking().ToArrayAsync();Assert.Equal(2,records.Length);
        var original=await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync(r=>r.Id==answer.Id);
        Assert.Equal("test-v1",records.Single(r=>r.RunId==answer.Id).RateVersion);Assert.Equal(60,ResearchCosting.Estimate(original,records.Single(r=>r.RunId==answer.Id)).EstimatedAiVnd);
        Assert.True(cache.Replayed);Assert.Equal(3,model.Calls);Assert.Equal(1,await f.Db.BusinessUsage.CountAsync());
        var metrics=JsonSerializer.SerializeToElement(await ResearchMeasurementEndpoints.ReadMetrics(f.Db,default),Intelligence.Json);
        Assert.Equal(60,metrics.GetProperty("configuredRateEstimateVnd").GetDecimal());Assert.Equal(2,metrics.GetProperty("pricedRuns").GetInt32());
        Assert.Equal(1,metrics.GetProperty("quality").GetProperty("eligibleAnswers").GetInt32());
    }
    [SqlFact] public async Task FeedbackUpdatesCanonicalResultAndRejectsForeignOrChangedEvidence(){
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch();var service=Service(f.Db,model,Rates());
        var answer=await service.Answer(Request("first"),user,false,default);var cache=await service.Answer(Request("cache"),user,false,default);
        var feedback=new ResearchFeedbackService(f.Db,new(f.Db,Answers(f.Db,model)));
        await feedback.Save(answer.Id!.Value,user,new("Useful","Relevant"),default);
        var first=await f.Db.Set<ResearchFeedback>().AsNoTracking().SingleAsync();
        await feedback.Save(cache.Id!.Value,user,new("Useful","Relevant"),default);Assert.Equal(first.UpdatedUtc,(await f.Db.Set<ResearchFeedback>().AsNoTracking().SingleAsync()).UpdatedUtc);
        await feedback.Save(cache.Id.Value,user,new("Partial","MissingContext"),default);Assert.Single(await f.Db.Set<ResearchFeedback>().ToArrayAsync());
        Assert.Equal("Partial",JsonSerializer.SerializeToElement(await feedback.Read(answer.Id.Value,user,default),Intelligence.Json).GetProperty("rating").GetString());
        Assert.Equal(404,(await Assert.ThrowsAsync<BusinessException>(()=>feedback.Read(answer.Id.Value,Guid.NewGuid(),default))).Status);
        await Assert.ThrowsAsync<ArgumentException>(()=>feedback.Save(answer.Id.Value,user,new("Bogus"),default));
        await f.Db.Contents.Where(c=>c.Kind=="Comment").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Body,"Đã thay đổi nội dung"));
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>feedback.Save(answer.Id.Value,user,new("Useful"),default))).Status);
        await feedback.Remove(cache.Id.Value,user,default);Assert.Empty(await f.Db.Set<ResearchFeedback>().ToArrayAsync());Assert.Equal(3,model.Calls);Assert.Equal(1,await f.Db.BusinessUsage.CountAsync());
    }
    [SqlFact] public async Task FailureKeepsCostContextButUnknownUsageAndRefund(){
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch{FailSynthesis=true};
        await Assert.ThrowsAsync<AnalysisException>(()=>Service(f.Db,model,Rates()).Answer(Request("failed"),user,false,default));
        var run=await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync();var cost=await f.Db.Set<ResearchCostSnapshot>().SingleAsync();
        Assert.Equal("Failed",run.State);Assert.Null(ResearchCosting.Estimate(run,cost).EstimatedAiVnd);Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
        var data=JsonSerializer.SerializeToElement(await ResearchMeasurementEndpoints.ReadMetrics(f.Db,default),Intelligence.Json);
        Assert.Equal(JsonValueKind.Null,data.GetProperty("configuredRateEstimateVnd").ValueKind);Assert.Equal(1,data.GetProperty("refundedRuns").GetInt32());
    }
    [SqlFact] public async Task MetricsExcludeAdminAndStaleRatingsAndPreserveUnknownLegacyCosts(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var user=new BusinessUser{Email="member@example.test"};var admin=new BusinessUser{Email="admin@example.test",Role="Admin"};db.AddRange(user,admin);
        var memberRun=new ResearchAnswerRun{OwnerKey=user.Id.ToString("N"),RequestKey="m",State="Complete",ProviderCalls=1,InputTokens=100};
        var adminRun=new ResearchAnswerRun{OwnerKey=admin.Id.ToString("N"),RequestKey="a",State="Complete",ProviderCalls=1,InputTokens=200};
        var staleRun=new ResearchAnswerRun{OwnerKey=user.Id.ToString("N"),RequestKey="s",State="Stale",ProviderCalls=1,UsageIncomplete=true};db.AddRange(memberRun,adminRun,staleRun);
        db.AddRange(new ResearchFeedback{RunId=memberRun.Id,UserId=user.Id,Rating="Partial",Reason="Shallow"},new ResearchFeedback{RunId=adminRun.Id,UserId=admin.Id,Rating="Useful"},new ResearchFeedback{RunId=staleRun.Id,UserId=user.Id,Rating="Useful"});await db.SaveChangesAsync();
        var result=JsonSerializer.SerializeToElement(await ResearchMeasurementEndpoints.ReadMetrics(db,default),Intelligence.Json);var quality=result.GetProperty("quality");
        Assert.Equal(1,quality.GetProperty("eligibleAnswers").GetInt32());Assert.Equal(1,quality.GetProperty("ratedAnswers").GetInt32());Assert.Equal(2,quality.GetProperty("excludedRatings").GetInt32());
        Assert.Equal(0,quality.GetProperty("usefulAmongRatedPercent").GetDouble());Assert.Equal(3,result.GetProperty("unknownCostRuns").GetInt32());Assert.Equal(JsonValueKind.Null,result.GetProperty("configuredRateEstimateVnd").ValueKind);
    }
    [SqlFact] public async Task MeasurementApiRequiresOwnerCsrfAndAdminAndDoesNotSpendAllowance(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;
        await using var factory=new ApiTestFactory(db.Database.GetConnectionString()!).WithWebHostBuilder(b=>{
            b.UseEnvironment("Development");b.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{
                ["ConnectionStrings:TopProblem"]=db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            b.ConfigureServices(s=>{
                s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(db.Database.GetConnectionString()));s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true});
            });
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new("http://localhost")});
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/account/research-feedback/"+Guid.NewGuid())).StatusCode);
        await Csrf(client);(await client.PostAsJsonAsync("/api/account/register",new RegisterInput("measure@example.test","Tester","password-for-tests-123"))).EnsureSuccessStatusCode();await Csrf(client);
        var user=await db.BusinessUsers.SingleAsync();var run=new ResearchAnswerRun{OwnerKey=user.Id.ToString("N"),RequestKey="test",State="Complete"};
        var answer=ResearchAnswers.ScopeAnswer(ResearchPlanning.Plan(Request("one").Question)) with{Id=run.Id};run.AnswerJson=JsonSerializer.Serialize(answer,Intelligence.Json);db.Add(run);await db.SaveChangesAsync();
        var url="/api/account/research-feedback/"+run.Id;
        var response=await client.GetAsync(url);response.EnsureSuccessStatusCode();Assert.True(response.Headers.CacheControl!.NoStore);
        Assert.Equal(HttpStatusCode.NotFound,(await client.GetAsync("/api/account/research-feedback/"+Guid.NewGuid())).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync("/api/admin/business/research-metrics")).StatusCode);
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");Assert.Equal(HttpStatusCode.BadRequest,(await client.PutAsJsonAsync(url,new ResearchFeedbackInput("Useful"))).StatusCode);
        await Csrf(client);(await client.PutAsJsonAsync(url,new ResearchFeedbackInput("Useful","Relevant"))).EnsureSuccessStatusCode();
        (await client.DeleteAsync(url)).EnsureSuccessStatusCode();Assert.Empty(await db.Set<ResearchFeedback>().ToArrayAsync());Assert.Empty(await db.BusinessUsage.ToArrayAsync());
        await db.BusinessUsers.ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Role,"Admin"));(await client.GetAsync("/api/admin/business/research-metrics")).EnsureSuccessStatusCode();
    }
    private static async Task Csrf(HttpClient client){var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());}
}

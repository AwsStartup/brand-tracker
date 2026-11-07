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

public class ResearchHistoryApiTests
{
    [SqlFact] public async Task AuthenticatedHistoryReadAndAutomaticCacheDoNotChargeAndCannotReadAnotherOwner()
    {
        await using var f=await SqlTestDb.CreateAsync();var model=new ResearchAnswerTests.FakeResearch();
        for(var i=1;i<=2;i++){
            var post="reddit-archive:t3_shop"+i;
            f.Db.Contents.Add(new(){Id=post,PostId=post,ExternalId="t3_shop"+i,Source="reddit-archive",Kind="Post",Title="Vận hành cửa hàng nhỏ",Body="Kinh nghiệm xử lý đơn hàng.",ExpiresUtc=DateTime.MaxValue});
            f.Db.Contents.Add(new(){Id="reddit-archive:t1_shop"+i,PostId=post,ParentId=post,ExternalId="t1_shop"+i,Source="reddit-archive",Kind="Comment",Body="Tôi phải chép lại đơn hàng từ tin nhắn vào sổ.",ExpiresUtc=DateTime.MaxValue});
        }
        await f.Db.SaveChangesAsync();
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(builder=>{
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_,config)=>config.AddInMemoryCollection(new Dictionary<string,string?>{
                ["ConnectionStrings:TopProblem"]=f.Db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",
                ["Business:Enabled"]="true",["Intelligence:Enabled"]="false",["Logging:LogLevel:Default"]="Warning"}));
            builder.ConfigureServices(services=>{
                services.RemoveAll<DbContextOptions<ProblemDbContext>>();services.RemoveAll<ProblemDbContext>();
                services.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                services.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(f.Db.Database.GetConnectionString()));
                services.RemoveAll<BusinessOptions>();services.AddSingleton(new BusinessOptions{Enabled=true,FreeSearchLimit=1});
                services.RemoveAll<IntelligenceOptions>();services.AddSingleton(IntelligenceTests.Options(false));
                services.RemoveAll<IResearchSynthesizer>();services.AddSingleton<IResearchSynthesizer>(model);
            });
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,AllowAutoRedirect=false,BaseAddress=new("http://localhost")});
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/research/history")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/research/progress?requestKey=first")).StatusCode);
        await Register(client,"first-cache@example.test");
        var owner=await f.Db.BusinessUsers.SingleAsync(u=>u.Email=="first-cache@example.test");
        await WorkspaceContentFixture.Grant(f.Db,owner.Id,"reddit-archive:t3_shop1","reddit-archive:t3_shop2");
        var q=new ResearchQuestion("Khó khăn khi xử lý đơn hàng của cửa hàng nhỏ?",Focus:"Cửa hàng nhỏ");
        var response=await client.PostAsJsonAsync("/api/research/answers",new ResearchAnswerRequest(q,"first"));response.EnsureSuccessStatusCode();
        var original=(await response.Content.ReadFromJsonAsync<ResearchAnswer>())!;
        response=await client.PostAsJsonAsync("/api/research/answers",new ResearchAnswerRequest(q,"new-key"));response.EnsureSuccessStatusCode();
        var cached=(await response.Content.ReadFromJsonAsync<ResearchAnswer>())!;Assert.True(cached.Cache!.Hit);Assert.Equal(0,cached.Usage.Calls);
        var progressResponse=await client.GetAsync("/api/research/progress?requestKey=new-key");Assert.True(progressResponse.Headers.CacheControl!.NoStore);
        var progress=await progressResponse.Content.ReadFromJsonAsync<ProcessingSnapshot>();Assert.Equal("cache",progress!.Stage);Assert.Equal(0,progress.Calls);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync("/api/analyses/"+Guid.NewGuid()+"/progress")).StatusCode);
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        var history=await client.GetFromJsonAsync<JsonElement>("/api/research/history?kind=answers");Assert.Equal(2,history.GetProperty("total").GetInt32());
        var allHistory=await client.GetFromJsonAsync<JsonElement>("/api/research/history");Assert.Equal(3,allHistory.GetProperty("total").GetInt32());
        Assert.Equal(2,allHistory.GetProperty("items").EnumerateArray().Count(x=>x.GetProperty("kind").GetString()=="answers"));
        var saved=await client.GetFromJsonAsync<ResearchAnswer>("/api/research/answers/"+original.Id);Assert.True(saved!.Cache!.Historical);Assert.Equal(0,saved.Usage.InputTokens);
        Assert.Equal(HttpStatusCode.BadRequest,(await client.GetAsync("/api/research/history?offset=-1")).StatusCode);
        using var other=factory.CreateClient(new(){HandleCookies=true,AllowAutoRedirect=false,BaseAddress=new("http://localhost")});
        await Register(other,"other-cache@example.test");
        Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync("/api/research/answers/"+original.Id)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync("/api/research/progress?requestKey=first")).StatusCode);
        var empty=await other.GetFromJsonAsync<JsonElement>("/api/research/history");Assert.Equal(0,empty.GetProperty("total").GetInt32());
        Assert.Equal(3,model.Calls);Assert.Single(await f.Db.BusinessUsage.Where(u=>!u.Refunded).ToArrayAsync());
    }
    private static async Task Register(HttpClient client,string email)
    {
        var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());
        (await client.PostAsJsonAsync("/api/account/register",new RegisterInput(email,"Cache user","long-test-password-123"))).EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());
    }
}

using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Hangfire;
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
public class ThreadRefreshApiTests
{
    [SqlFact] public async Task RefreshRequiresAdminAndCsrfAndEnqueuesOnlyOncePerReceipt()
    {
        await using var f=await SqlTestDb.CreateAsync();var jobs=new LiveResearchTests.FakeJobs();
        f.Db.Contents.Add(new(){Id="hackernews:t3_101",PostId="hackernews:t3_101",Source="hackernews",Kind="Post",Body="Bài đã crawl",RetrievedUtc=DateTime.UtcNow,ExpiresUtc=DateTime.MaxValue});
        await f.Db.SaveChangesAsync();
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(builder=>{
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{
                ["ConnectionStrings:TopProblem"]=f.Db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            builder.ConfigureServices(s=>{
                s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(f.Db.Database.GetConnectionString()));
                s.RemoveAll<IBackgroundJobClient>();s.AddSingleton<IBackgroundJobClient>(jobs);
                s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true});
                s.RemoveAll<ConversationSourceOptions>();s.AddSingleton(new ConversationSourceOptions());
            });
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new Uri("http://localhost")});
        const string path="/api/threads/hackernews%3At3_101/refresh";
        var request=new ThreadRefreshRequest("http-refresh",5,4);
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.PostAsJsonAsync(path,request)).StatusCode);
        await Csrf(client);
        Assert.Equal(HttpStatusCode.OK,(await client.PostAsJsonAsync("/api/account/register",new RegisterInput("refresh-http@example.test","Researcher","password-for-test-123"))).StatusCode);
        await Csrf(client);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync(path,request)).StatusCode);
        await f.Db.BusinessUsers.ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Role,"Admin"));
        await WorkspaceContentFixture.Grant(f.Db,(await f.Db.BusinessUsers.SingleAsync()).Id,"hackernews:t3_101");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync(path,request)).StatusCode);
        await Csrf(client);
        var first=await client.PostAsJsonAsync(path,request);Assert.Equal(HttpStatusCode.Accepted,first.StatusCode);
        var receipt=(await first.Content.ReadFromJsonAsync<ThreadRefreshResult>())!;
        var retry=await client.PostAsJsonAsync(path,request);Assert.Equal(HttpStatusCode.Accepted,retry.StatusCode);
        var replay=(await retry.Content.ReadFromJsonAsync<ThreadRefreshResult>())!;
        Assert.Equal(receipt.Id,replay.Id);Assert.True(replay.Replayed);Assert.Equal(1,jobs.Count);
        Assert.Equal(HttpStatusCode.OK,(await client.GetAsync(first.Headers.Location)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await client.PostAsJsonAsync(path,request with {RequestKey="second"})).StatusCode);
        Assert.Single(await f.Db.CrawlRuns.ToArrayAsync());
    }
    private static async Task Csrf(HttpClient c)
    {
        var json=await c.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        c.DefaultRequestHeaders.Remove("X-CSRF-Token");c.DefaultRequestHeaders.Add("X-CSRF-Token",json.GetProperty("token").GetString());
    }
}

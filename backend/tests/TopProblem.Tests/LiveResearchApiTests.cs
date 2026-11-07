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
public class LiveResearchApiTests
{
    [SqlFact] public async Task LiveRoutesRequireAuthenticationAndCsrfAndNeverExposeAnotherOwner(){
        await using var f=await SqlTestDb.CreateAsync();var jobs=new LiveResearchTests.FakeJobs();
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(builder=>{
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{
                ["ConnectionStrings:TopProblem"]=f.Db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            builder.ConfigureServices(s=>{
                s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(f.Db.Database.GetConnectionString()));
                s.RemoveAll<IBackgroundJobClient>();s.AddSingleton<IBackgroundJobClient>(jobs);
                s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true,FreeSearchLimit=3});
                s.RemoveAll<LiveResearchOptions>();s.AddSingleton(new LiveResearchOptions());
            });
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new Uri("http://localhost")});
        var request=new LiveResearchRequest("FPT Internet",["youtube"],"http-key",Focus:"FPT Internet");
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/research/live/capabilities")).StatusCode);
        await Csrf(client);Assert.Equal(HttpStatusCode.OK,(await client.PostAsJsonAsync("/api/account/register",new RegisterInput("live-http@example.test","Researcher","password-for-test-123"))).StatusCode);
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/research/live",request)).StatusCode);
        await Csrf(client);var result=await client.PostAsJsonAsync("/api/research/live",request);Assert.Equal(HttpStatusCode.Accepted,result.StatusCode);
        var id=(await result.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK,(await client.GetAsync("/api/research/live/"+id)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await client.GetAsync("/api/research/live/"+Guid.NewGuid())).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,(await client.PostAsJsonAsync("/api/research/live/"+id+"/cancel",new{})).StatusCode);
        Assert.Equal(1,jobs.Count);Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
    }
    private static async Task Csrf(HttpClient c){var json=await c.GetFromJsonAsync<JsonElement>("/api/account/csrf");c.DefaultRequestHeaders.Remove("X-CSRF-Token");c.DefaultRequestHeaders.Add("X-CSRF-Token",json.GetProperty("token").GetString());}
}

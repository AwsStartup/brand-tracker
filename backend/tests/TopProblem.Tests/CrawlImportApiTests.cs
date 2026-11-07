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
public class CrawlImportApiTests
{
    [SqlFact] public async Task ImportAndPreviewAreReadOnlyAndSubmitKeepsAdminCsrfAndIdempotencyChecks()
    {
        await using var f=await SqlTestDb.CreateAsync();var jobs=new LiveResearchTests.FakeJobs();
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b=>{
            b.UseEnvironment("Development");b.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{
                ["ConnectionStrings:TopProblem"]=f.Db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            b.ConfigureServices(s=>{
                s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(f.Db.Database.GetConnectionString()));
                s.RemoveAll<IBackgroundJobClient>();s.AddSingleton<IBackgroundJobClient>(jobs);s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true});
                s.RemoveAll<ConversationSourceOptions>();s.AddSingleton(new ConversationSourceOptions());
            });
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new("http://localhost")});
        var request=new BatchCrawlRequest(["https://youtu.be/abcdefghijk","https://www.facebook.com/123"]);
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.PostAsJsonAsync("/api/crawl-import/preview",request)).StatusCode);
        await Csrf(client);(await client.PostAsJsonAsync("/api/account/register",new RegisterInput("import@example.test","Importer","password-for-test-123"))).EnsureSuccessStatusCode();await Csrf(client);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync("/api/crawl-import/submit",request)).StatusCode);
        await f.Db.BusinessUsers.Where(u=>u.Email=="import@example.test").ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Role,"Admin"));
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/crawl-import/preview",request)).StatusCode);await Csrf(client);
        var preview=await client.PostAsJsonAsync("/api/crawl-import/preview",request);preview.EnsureSuccessStatusCode();Assert.Equal(2,(await preview.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("ready").GetInt32());
        var template=await client.GetByteArrayAsync("/api/crawl-import/template");
        var imported=await client.PostAsync("/api/crawl-import/file?format=xlsx",new ByteArrayContent(template));imported.EnsureSuccessStatusCode();
        Assert.Equal(2,(await imported.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("urls").GetArrayLength());
        Assert.Equal(0,jobs.Count);Assert.Empty(await f.Db.CrawlRuns.ToArrayAsync());
        Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsync("/api/crawl-import/file?format=xlsx",new ByteArrayContent(new byte[1_000_001]))).StatusCode);
        client.DefaultRequestHeaders.Add("Idempotency-Key","mixed-import");
        Assert.Equal(HttpStatusCode.Accepted,(await client.PostAsJsonAsync("/api/crawl-import/submit",request)).StatusCode);
        var replay=await client.PostAsJsonAsync("/api/crawl-import/submit",request);replay.EnsureSuccessStatusCode();Assert.True((await replay.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("replayed").GetBoolean());
        Assert.Equal(2,jobs.Count);Assert.Equal(2,await f.Db.CrawlRuns.CountAsync());
    }
    private static async Task Csrf(HttpClient client){var value=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",value.GetProperty("token").GetString());}
}

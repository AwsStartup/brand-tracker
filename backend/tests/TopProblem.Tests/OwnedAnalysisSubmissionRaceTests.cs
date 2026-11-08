using System.Data.Common;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Hangfire;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TopProblem.Api;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class OwnedAnalysisSubmissionRaceTests
{
    private sealed class RotateBeforeCapture(Func<Task> rotate) : DbCommandInterceptor
    {
        public bool Triggered;
        public override async ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(DbCommand command,CommandEventData eventData,
            InterceptionResult<int> result,CancellationToken cancellationToken=default)
        {
            if(!Triggered&&command.Parameters.Cast<DbParameter>().Any(p=>p.Value is string value&&value.StartsWith("analysis-key:",StringComparison.Ordinal)))
            {Triggered=true;await rotate();}
            return result;
        }
    }

    [SqlFact]
    public async Task CredentialRotationAfterAuthenticationCannotAuthorizeARequestWithTheOldCookie()
    {
        await using var f=await SqlTestDb.CreateAsync();
        var user=await new AccountService(f.Db,new(f.Db,new())).Register(new(Guid.NewGuid()+"@example.test","Owner","submission-race-password-123"),default,"Admin");
        f.Db.AddRange(IntelligenceTests.Rows());await f.Db.SaveChangesAsync();await WorkspaceContentFixture.Grant(f.Db,user.Id,"fixture:p");
        var rotate=new RotateBeforeCapture(()=>f.Db.BusinessUsers.Where(u=>u.Id==user.Id).ExecuteUpdateAsync(p=>p.SetProperty(u=>u.SecurityStamp,"rotated-after-authentication")));
        var jobs=new LiveResearchTests.FakeJobs();
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b=>b.ConfigureServices(s=>{
            s.AddDbContext<ProblemDbContext>(o=>o.AddInterceptors(rotate));
            s.RemoveAll<IntelligenceOptions>();s.AddSingleton(IntelligenceTests.Options(false));
            s.RemoveAll<IBackgroundJobClient>();s.AddSingleton<IBackgroundJobClient>(jobs);
        }));
        using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});await Csrf(client);
        (await client.PostAsJsonAsync("/api/account/login",new LoginInput(user.Email,"submission-race-password-123"))).EnsureSuccessStatusCode();await Csrf(client);
        var response=await client.PostAsJsonAsync("/api/threads/fixture:p/analyses",new AnalyzeRequest(1));
        Assert.True(rotate.Triggered);Assert.Equal(HttpStatusCode.Conflict,response.StatusCode);Assert.Equal(0,jobs.Count);
        Assert.Empty(await f.Db.AnalysisRuns.ToArrayAsync());
    }
    private static async Task Csrf(HttpClient client){var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());}
}

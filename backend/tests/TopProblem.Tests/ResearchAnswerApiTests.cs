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

public class ResearchAnswerApiTests
{
    [SqlFact]
    public async Task ResearchRoutesRequireSessionAndCsrfAndScopeGuidanceDoesNotUseQuota()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var model = new ResearchAnswerTests.FakeResearch();
        await using var factory = new ApiTestFactory(fixture.Db.Database.GetConnectionString()!).WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:TopProblem"] = fixture.Db.Database.GetConnectionString(),
                ["Jobs:Enabled"] = "false", ["Database:AutoMigrate"] = "false", ["Business:Enabled"] = "true",
                ["Intelligence:Enabled"] = "false", ["Logging:LogLevel:Default"] = "Warning"
            }));
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<ProblemDbContext>>();
                services.RemoveAll<ProblemDbContext>();
                services.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                services.AddDbContext<ProblemDbContext>(options => options.UseSqlServer(fixture.Db.Database.GetConnectionString()));
                services.RemoveAll<BusinessOptions>(); services.AddSingleton(new BusinessOptions { Enabled = true, FreeSearchLimit = 2 });
                services.RemoveAll<IntelligenceOptions>(); services.AddSingleton(IntelligenceTests.Options(false));
                services.RemoveAll<IResearchSynthesizer>(); services.AddSingleton<IResearchSynthesizer>(model);
            });
        });
        using var client = factory.CreateClient(new() { HandleCookies = true, AllowAutoRedirect = false, BaseAddress = new Uri("http://localhost") });
        var question = new ResearchQuestion("ý tưởng kinh doanh");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/research/plan", question)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/research/answers", new ResearchAnswerRequest(question, "scope"))).StatusCode);
        await Csrf(client);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("research-http@example.test", "Research", "long-test-password-123"))).StatusCode);
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/research/answers", new ResearchAnswerRequest(question, "scope"))).StatusCode);
        await Csrf(client);
        var plan = await client.PostAsJsonAsync("/api/research/plan", question);
        Assert.Equal(HttpStatusCode.OK, plan.StatusCode);
        Assert.Equal("needs_scope", (await plan.Content.ReadFromJsonAsync<ResearchPlan>())!.Status);
        var guided = await client.PostAsJsonAsync("/api/research/answers", new ResearchAnswerRequest(question, "scope"));
        Assert.Equal(HttpStatusCode.OK, guided.StatusCode);
        Assert.Equal("needs_scope", (await guided.Content.ReadFromJsonAsync<ResearchAnswer>())!.Status);
        var empty = await client.PostAsJsonAsync("/api/research/answers", new ResearchAnswerRequest(new("Khó khăn của cửa hàng nhỏ?", Focus: "Cửa hàng nhỏ"), "empty"));
        Assert.Equal(HttpStatusCode.OK, empty.StatusCode);
        Assert.Equal("insufficient", (await empty.Content.ReadFromJsonAsync<ResearchAnswer>())!.Status);
        Assert.Equal(0, model.Calls);
        Assert.Equal(0, await fixture.Db.BusinessUsage.CountAsync(x => !x.Refunded));
        Assert.Single(await fixture.Db.ResearchAnswerRuns.ToArrayAsync());
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/research/plan", new ResearchQuestion("Q", Source: "fixture"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/collection/schedules", new ScheduleRequest("Unauthorized collection"))).StatusCode);
    }

    private static async Task Csrf(HttpClient client)
    {
        var json = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", json.GetProperty("token").GetString());
    }
}

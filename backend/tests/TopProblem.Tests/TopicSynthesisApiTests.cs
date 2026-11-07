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

public class TopicSynthesisApiTests
{
    [SqlFact] public async Task PreviewAndRunRequireSessionCsrfOwnerAndValidSelection()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        await using var factory = new ApiTestFactory(fixture.Db.Database.GetConnectionString()!).WithWebHostBuilder(builder => {
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?> {
                ["ConnectionStrings:TopProblem"] = fixture.Db.Database.GetConnectionString(), ["Jobs:Enabled"] = "false",
                ["Database:AutoMigrate"] = "false", ["Logging:LogLevel:Default"] = "Warning" }));
            builder.ConfigureServices(s => {
                s.RemoveAll<DbContextOptions<ProblemDbContext>>(); s.RemoveAll<ProblemDbContext>();
                s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(fixture.Db.Database.GetConnectionString()));
                s.RemoveAll<BusinessOptions>(); s.AddSingleton(new BusinessOptions { Enabled = true });
                s.RemoveAll<IResearchSynthesizer>(); s.AddSingleton<IResearchSynthesizer>(new ResearchAnswerTests.FakeResearch());
            });
        });
        using var client = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        var path = "/api/account/research-topics/" + Guid.NewGuid() + "/synthesis";
        var input = new TopicSynthesisInput([Guid.NewGuid(), Guid.NewGuid()], 1, "fingerprint", "request");
        foreach (var endpoint in new[] { path, path + "/preview" })
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync(endpoint, input)).StatusCode);
        await Csrf(client);
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("synthesis-http@example.test", "Research", "password-for-test-123"))).EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        foreach (var endpoint in new[] { path, path + "/preview" })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(endpoint, input)).StatusCode);
        await Csrf(client);
        foreach (var endpoint in new[] { path, path + "/preview" })
        {
            var response = await client.PostAsJsonAsync(endpoint, input);
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode); Assert.True(response.Headers.CacheControl!.NoStore);
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(endpoint, input with { AnswerIds = [] })).StatusCode);
        }
        Assert.Empty(await fixture.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await fixture.Db.ResearchAnswerRuns.ToArrayAsync());
    }
    private static async Task Csrf(HttpClient client)
    {
        var value = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", value.GetProperty("token").GetString());
    }
}

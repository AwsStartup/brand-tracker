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

public class TopicFollowApiTests
{
    [SqlFact] public async Task FollowEndpointsRequireSessionOwnerCsrfAndNeverStartFromGet()
    {
        await using var f = await SqlTestDb.CreateAsync();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b => {
            b.UseEnvironment("Development"); b.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?> {
                ["ConnectionStrings:TopProblem"] = f.Db.Database.GetConnectionString(), ["Jobs:Enabled"] = "false", ["Database:AutoMigrate"] = "false", ["Logging:LogLevel:Default"] = "Warning" }));
            b.ConfigureServices(s => {
                s.RemoveAll<DbContextOptions<ProblemDbContext>>(); s.RemoveAll<ProblemDbContext>();
                s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(f.Db.Database.GetConnectionString()));
                s.RemoveAll<BusinessOptions>(); s.AddSingleton(new BusinessOptions { Enabled = true });
            });
        });
        using var client = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        var topic = Guid.NewGuid(); var path = "/api/account/research-topics/" + topic; var input = new TopicFollowInput(true, false, 1, 1, 0); var notification = Guid.NewGuid();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(path + "/follow")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync(path + "/follow", input)).StatusCode);
        await Csrf(client); (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("follow-http@example.test", "Tester", "password-for-test-123"))).EnsureSuccessStatusCode(); await Csrf(client);
        foreach (var response in new[] { await client.GetAsync(path + "/follow"), await client.PutAsJsonAsync(path + "/follow", input), await client.PostAsJsonAsync(path + "/follow/" + notification + "/read", new {}) })
        { Assert.Equal(HttpStatusCode.NotFound, response.StatusCode); Assert.True(response.Headers.CacheControl!.NoStore); }
        (await client.PutAsJsonAsync(path, new TopicInput("FPT", "Người dùng FPT gặp khó khăn gì?", "feedback", "FPT"))).EnsureSuccessStatusCode();
        var read = await client.GetAsync(path + "/follow"); read.EnsureSuccessStatusCode(); Assert.True(read.Headers.CacheControl!.NoStore);
        Assert.Equal(JsonValueKind.Null, (await read.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("follow").ValueKind);
        foreach (var query in new[] { "?filter=invalid", "?before=invalid" })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync(path + "/follow" + query)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync(path + "/follow?before=" + Guid.NewGuid())).StatusCode);
        var filtered = await client.GetFromJsonAsync<JsonElement>(path + "/follow?filter=unread");
        Assert.Empty(filtered.GetProperty("cycles").EnumerateArray());
        Assert.Equal(JsonValueKind.Null, filtered.GetProperty("nextBefore").ValueKind);
        Assert.Equal("unread", filtered.GetProperty("filter").GetString());
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync(path + "/follow", input)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(path + "/follow/" + notification + "/read", new {})).StatusCode);
        await Csrf(client); Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.PutAsJsonAsync(path + "/follow", input)).StatusCode);
        Assert.Empty(await f.Db.Set<TopicFollow>().ToArrayAsync()); Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync()); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }
    private static async Task Csrf(HttpClient client)
    {
        var value = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", value.GetProperty("token").GetString());
    }
}

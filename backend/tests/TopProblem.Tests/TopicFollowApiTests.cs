using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Hangfire;
using Hangfire.Server;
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
                s.RemoveAll<LiveResearchOptions>();
                s.AddSingleton(new LiveResearchOptions { BrowserScript = Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N"), "search.cjs") });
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
        var offline = await read.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, offline.GetProperty("follow").ValueKind);
        Assert.False(offline.GetProperty("jobsEnabled").GetBoolean());
        Assert.Equal("WorkerOffline", offline.GetProperty("scheduler").GetProperty("state").GetString());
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

        var draftInput = new TopicWatchInput(new("FPT lỗi mạng", ["youtube", "facebook", "threads", "tiktok"],
            PublishedWindow: "last-6-months"), 1);
        (await client.PutAsJsonAsync(path + "/watch-draft", draftInput)).EnsureSuccessStatusCode();
        using var hangfire = factory.Services.GetRequiredService<JobStorage>().GetConnection();
        hangfire.AnnounceServer("test-worker", new ServerContext { WorkerCount = 1, Queues = ["scheduler"] });
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.PutAsJsonAsync(path + "/follow", input)).StatusCode);
        hangfire.AnnounceServer("test-worker", new ServerContext { WorkerCount = 1, Queues = ["scheduler", "default"] });

        var ready = await client.GetFromJsonAsync<JsonElement>(path + "/follow");
        Assert.True(ready.GetProperty("jobsEnabled").GetBoolean());
        Assert.Equal("Ready", ready.GetProperty("scheduler").GetProperty("state").GetString());
        var draft = await client.GetFromJsonAsync<JsonElement>(path + "/watch-draft");
        var youtube = Assert.Single(draft.GetProperty("platforms").EnumerateArray(), p => p.GetProperty("id").GetString() == "youtube");
        Assert.Equal("AnonymousUnverified", youtube.GetProperty("setup").GetString());
        var facebook = Assert.Single(draft.GetProperty("platforms").EnumerateArray(), p => p.GetProperty("id").GetString() == "facebook");
        Assert.Equal("PublicSearchUnverified", facebook.GetProperty("setup").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsJsonAsync(path + "/follow", input)).StatusCode);
        var active = await f.Db.Set<TopicFollow>().AsNoTracking().SingleAsync();
        Assert.True(active.Enabled);
        Assert.False(active.EmailEnabled);
        Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync());

        factory.Services.GetRequiredService<IRecurringJobManager>().RemoveIfExists("topic-follow");
        var missingSchedule = await client.GetFromJsonAsync<JsonElement>(path + "/follow");
        Assert.False(missingSchedule.GetProperty("jobsEnabled").GetBoolean());
        Assert.Equal("ScheduleUnavailable", missingSchedule.GetProperty("scheduler").GetProperty("state").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsJsonAsync(path + "/follow", input with { Enabled = false, Revision = active.Revision })).StatusCode);

        var actorId = await f.Db.Set<ResearchTopic>().Where(t => t.Id == topic).Select(t => t.UserId).SingleAsync();
        f.Db.AddRange(new SystemConfigPointer { Kind = AwsServiceHubRuntime.Kind, Revision = 1 },
            new SystemConfigRevision
            {
                Kind = AwsServiceHubRuntime.Kind, Revision = 1, State = "Published", ActorId = actorId,
                ValuesJson = JsonSerializer.Serialize(new AwsServiceHubStoredConfig { JobTopicFollowEnabled = false }, Intelligence.Json)
            });
        await f.Db.SaveChangesAsync();
        factory.Services.GetRequiredService<AwsServiceHubRuntime>().Invalidate();
        var disabled = await client.GetFromJsonAsync<JsonElement>(path + "/follow");
        Assert.False(disabled.GetProperty("jobsEnabled").GetBoolean());
        Assert.Equal("Disabled", disabled.GetProperty("scheduler").GetProperty("state").GetString());
    }
    private static async Task Csrf(HttpClient client)
    {
        var value = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", value.GetProperty("token").GetString());
    }
}

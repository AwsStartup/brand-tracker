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

public sealed class CrawlRecoveryApiTests
{
    [SqlFact]
    public async Task OperationalHistoryAndControlsRequireAdminCsrfAndExplicitBudgetAndExcludeLiveResume()
    {
        await using var f = await SqlTestDb.CreateAsync(); var jobs = new LiveResearchTests.FakeJobs();
        CrawlRun Run(string key, string state) => new() { Source = "hackernews", PostExternalId = "101", IdempotencyKey = key, RequestHash = "private-hash", Topic = "private-topic",
            State = state, MaxRequests = 2, RequestCount = 2, MaxComments = 10, ObservedComments = 3, InitialFetched = true, CursorJson = "committed-page" };
        var deferred = Run("deferred", "Queued"); deferred.NextAttemptUtc = DateTime.UtcNow.AddMinutes(5);
        var active = Run("active", "Running"); active.ExecutionToken = Guid.NewGuid(); active.ExecutionLeaseUntilUtc = DateTime.UtcNow.AddMinutes(1);
        var partial = Run("partial", "Partial"); partial.RecoveryAttempts = 3; partial.RecoveryReason = "SourceBusy";
        var live = Run("live:" + Guid.NewGuid() + ":hackernews:101", "Partial");
        f.Db.AddRange(deferred, active, partial, live); await f.Db.SaveChangesAsync();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b => {
            b.UseEnvironment("Development"); b.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?> {
                ["ConnectionStrings:TopProblem"] = f.Db.Database.GetConnectionString(), ["Jobs:Enabled"] = "false", ["Database:AutoMigrate"] = "false", ["Logging:LogLevel:Default"] = "Warning" }));
            b.ConfigureServices(s => {
                s.RemoveAll<DbContextOptions<ProblemDbContext>>(); s.RemoveAll<ProblemDbContext>(); s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(f.Db.Database.GetConnectionString()));
                s.RemoveAll<IBackgroundJobClient>(); s.AddSingleton<IBackgroundJobClient>(jobs);
                s.RemoveAll<BusinessOptions>(); s.AddSingleton(new BusinessOptions { Enabled = true });
                s.RemoveAll<ConversationSourceOptions>(); s.AddSingleton(new ConversationSourceOptions());
            });
        });
        using var client = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new Uri("http://localhost") });
        var path = "/api/runs/";
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(path)).StatusCode);
        await Csrf(client); (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("recovery-http@example.test", "Tester", "password-for-test-123"))).EnsureSuccessStatusCode();
        await Csrf(client);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync(path + partial.Id + "/resume", new ResumeRequest(20, 5))).StatusCode);
        await f.Db.BusinessUsers.ExecuteUpdateAsync(p => p.SetProperty(u => u.Role, "Admin"));
        var response = await client.GetAsync(path); response.EnsureSuccessStatusCode(); Assert.True(response.Headers.CacheControl!.NoStore);
        var history = await response.Content.ReadFromJsonAsync<JsonElement>(); Assert.Equal(4, history.GetArrayLength());
        var detail = await client.GetFromJsonAsync<JsonElement>(path + deferred.Id); Assert.Equal("Deferred", detail.GetProperty("state").GetString());
        Assert.Equal(2, detail.GetProperty("requestCount").GetInt32()); Assert.False(detail.TryGetProperty("executionToken", out _)); Assert.False(detail.TryGetProperty("topic", out _));
        Assert.DoesNotContain("private-hash", history.ToString()); Assert.DoesNotContain("private-topic", history.ToString());
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(path + deferred.Id + "/cancel", new { })).StatusCode);
        await Csrf(client);
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync(path + deferred.Id + "/cancel", new { })).StatusCode);
        var cancelled = await f.Db.CrawlRuns.AsNoTracking().SingleAsync(x => x.Id == deferred.Id); Assert.Equal("Cancelled", cancelled.State); Assert.Null(cancelled.NextAttemptUtc);
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync(path + active.Id + "/cancel", new { })).StatusCode);
        var stopping = await f.Db.CrawlRuns.AsNoTracking().SingleAsync(x => x.Id == active.Id); Assert.Equal("Running", stopping.State); Assert.True(stopping.CancelRequested);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync(path + partial.Id + "/resume", new ResumeRequest(20, 2))).StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync(path + partial.Id + "/resume", new ResumeRequest(20, 5))).StatusCode);
        var resumed = await f.Db.CrawlRuns.AsNoTracking().SingleAsync(x => x.Id == partial.Id);
        Assert.Equal("Queued", resumed.State); Assert.Equal(2, resumed.RequestCount); Assert.Equal(5, resumed.MaxRequests); Assert.Equal(3, resumed.ObservedComments); Assert.Equal("committed-page", resumed.CursorJson);
        Assert.Equal(0, resumed.RecoveryAttempts); Assert.Null(resumed.RecoveryReason); Assert.NotNull(resumed.RecoveryDeadlineUtc); Assert.Equal(1, jobs.Count);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync(path + partial.Id + "/resume", new ResumeRequest(20, 5))).StatusCode); Assert.Equal(1, jobs.Count);
        response = await client.PostAsJsonAsync(path + live.Id + "/resume", new ResumeRequest(20, 5)); Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("LiveResearchRequiresNewRun", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("error").GetString()); Assert.Equal(1, jobs.Count);
    }

    private static async Task Csrf(HttpClient client)
    {
        var json = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", json.GetProperty("token").GetString());
    }
}

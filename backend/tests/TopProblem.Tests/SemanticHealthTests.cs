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
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class SemanticHealthTests
{
    private static LocalSemanticOptions Options(bool enabled = true) => new() { Enabled = enabled, Token = new('t', 40) };
    private static HttpResponseMessage Ready() => new(HttpStatusCode.OK) { Content = JsonContent.Create(new { ready = true, model = CorpusSemanticIndex.Model }) };

    [Fact] public async Task DisabledDoesNotContactWorker()
    {
        var handler = new Handler((_, _) => throw new Exception("No worker request expected"));
        using var service = new SemanticHealth(new(handler), Options(false), TimeProvider.System);
        var result = await service.ReadAsync(default);
        Assert.False(result.Configured); Assert.False(result.Ready); Assert.Equal("Disabled", result.State);
        Assert.Equal(0, handler.Calls);
    }

    [Fact] public async Task AuthenticatedBoundedProbeIsSharedThenRefreshesAfterExpiry()
    {
        var clock = new Clock();
        var handler = new Handler((request, _) => {
            Assert.Equal(HttpMethod.Get, request.Method);
            Assert.Equal("http://127.0.0.1:5191/health", request.RequestUri!.AbsoluteUri);
            Assert.Equal(Options().Token, request.Headers.GetValues("X-Semantic-Token").Single());
            Assert.Null(request.Content);
            return Task.FromResult(Ready());
        });
        using var service = new SemanticHealth(new(handler), Options(), clock);
        var results = await Task.WhenAll(Enumerable.Range(0, 20).Select(_ => service.ReadAsync(default)));
        Assert.Equal(1, handler.Calls); Assert.All(results, r => Assert.True(r.Ready));
        Assert.All(results, r => Assert.Equal(clock.Now.AddSeconds(15), r.ValidUntilUtc));
        var json = JsonSerializer.Serialize(results[0]);
        Assert.DoesNotContain(Options().Token, json); Assert.DoesNotContain("127.0.0.1", json);
        Assert.Equal("worker-health-not-index-coverage", results[0].Scope);
        clock.Now = clock.Now.AddSeconds(16);
        await service.ReadAsync(default);
        Assert.Equal(2, handler.Calls);
    }

    [Theory]
    [InlineData(401, "private upstream error", "Unauthorized")]
    [InlineData(403, "private upstream error", "Unauthorized")]
    [InlineData(503, "private upstream error", "Unavailable")]
    [InlineData(302, "", "Unavailable")]
    [InlineData(200, "<html>login</html>", "InvalidResponse")]
    [InlineData(200, "{}", "InvalidResponse")]
    [InlineData(200, "{\"ready\":true,\"model\":\"other-model\"}", "ModelMismatch")]
    public async Task FailuresAreSanitizedAndNeverReady(int status, string body, string expected)
    {
        using var service = new SemanticHealth(new(new Handler((_, _) => Task.FromResult(new HttpResponseMessage((HttpStatusCode)status) { Content = new StringContent(body) }))), Options(), TimeProvider.System);
        var result = await service.ReadAsync(default);
        Assert.Equal(expected, result.State); Assert.False(result.Ready); Assert.True(result.Configured);
        Assert.DoesNotContain("private upstream", JsonSerializer.Serialize(result));
    }

    [Fact] public async Task StartingOversizedAndNetworkFailuresAreDistinct()
    {
        async Task<string> State(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond)
        {
            using var service = new SemanticHealth(new(new Handler(respond)), Options(), TimeProvider.System);
            return (await service.ReadAsync(default)).State;
        }
        Assert.Equal("Starting", await State((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(new { ready = false, model = CorpusSemanticIndex.Model }) })));
        Assert.Equal("InvalidResponse", await State((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(new string('x', 4097)) })));
        Assert.Equal("Unavailable", await State((_, _) => throw new HttpRequestException("secret details")));
    }

    [Fact] public async Task TimeoutIsBoundedAndCallerCancellationDoesNotPoisonCache()
    {
        var calls = 0;
        using var service = new SemanticHealth(new(new Handler(async (_, token) => {
            if (++calls <= 2) await Task.Delay(Timeout.InfiniteTimeSpan, token);
            return Ready();
        })), Options(), new Clock());
        using var cancel = new CancellationTokenSource(50);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.ReadAsync(cancel.Token));
        var timeout = await service.ReadAsync(default);
        Assert.Equal("Timeout", timeout.State); Assert.Equal(2, calls);
        Assert.Equal(timeout, await service.ReadAsync(default));
    }

    [SqlFact] public async Task StatusRequiresAccountAndDoesNotTurnSqlReadinessIntoSemanticReadiness()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var handler = new Handler((_, _) => throw new HttpRequestException("private-endpoint"));
        using var health = new SemanticHealth(new(handler), Options(), TimeProvider.System);
        await using var factory = new ApiTestFactory(fixture.Db.Database.GetConnectionString()!).WithWebHostBuilder(b => {
            b.UseEnvironment("Development");
            b.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?> {
                ["ConnectionStrings:TopProblem"] = fixture.Db.Database.GetConnectionString(), ["Jobs:Enabled"] = "false", ["Database:AutoMigrate"] = "false", ["Logging:LogLevel:Default"] = "Warning" }));
            b.ConfigureServices(s => {
                s.RemoveAll<DbContextOptions<ProblemDbContext>>(); s.RemoveAll<ProblemDbContext>();
                s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(fixture.Db.Database.GetConnectionString()));
                s.RemoveAll<BusinessOptions>(); s.AddSingleton(new BusinessOptions { Enabled = true });
                s.RemoveAll<SemanticHealth>(); s.AddSingleton(health);
            });
        });
        using var client = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/status")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/ready")).StatusCode);
        Assert.Equal(0, handler.Calls);
        var csrf = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf.GetProperty("token").GetString());
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("health@example.test", "Health", "safe-test-password-123"))).EnsureSuccessStatusCode();
        var response = await client.GetAsync("/api/status"); response.EnsureSuccessStatusCode();
        Assert.True(response.Headers.CacheControl!.NoStore);
        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Unavailable", payload.GetProperty("localSemantic").GetProperty("state").GetString());
        Assert.False(payload.GetProperty("localSemantic").GetProperty("ready").GetBoolean());
        Assert.Equal(1, handler.Calls);
        Assert.Empty(await fixture.Db.BusinessUsage.ToArrayAsync());
        Assert.Empty(await fixture.Db.ResearchAnswerRuns.ToArrayAsync());
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 10, 12, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }
    private sealed class Handler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond) : HttpMessageHandler
    {
        public int Calls { get; private set; }
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        { Calls++; return respond(request, cancellationToken); }
    }
}

using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class SourceGovernorContractTests
{
    [SqlFact]
    public async Task PolicyIsCapturedForActivePermitAndNextPermitReadsPublishedValues()
    {
        await using var f = await SqlTestDb.CreateAsync(); var db = f.Db;
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options;
        var governor = new SourceGovernor(() => new(options));
        var old = await governor.AcquireAsync("facebook", default);
        var admin = await new AccountService(db, new(db, new())).Register(new(Guid.NewGuid()+"@example.test", "Admin", "source-policy-password-123"), default, "Admin");
        var values = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new SourceGovernorPolicy(RateLimitCooldownSeconds:30), Intelligence.Json))!;
        await new SystemConfigService(db, new(db)).Save(admin.Id, "collection", new(0, values), true, default);
        old.Observe("RateLimited"); await old.DisposeAsync();
        await using (var next = await governor.AcquireAsync("tiktok", default)) next.Observe("RateLimited");
        var rows = await governor.ReadAsync(default);
        Assert.InRange((rows.Single(x => x.Source == "facebook").NotBeforeUtc!.Value - DateTime.UtcNow).TotalSeconds, 50, 61);
        Assert.InRange((rows.Single(x => x.Source == "tiktok").NotBeforeUtc!.Value - DateTime.UtcNow).TotalSeconds, 20, 31);
    }

    [SqlFact]
    public async Task HealthIsAdminOnlyAndCapabilityHintsDoNotExposeOperationalCounts()
    {
        await using var f = await SqlTestDb.CreateAsync();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!);
        using var client = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/collection/health")).StatusCode);
        var csrf = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf.GetProperty("token").GetString());
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("health-member@example.test", "Member", "source-health-password-123"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/collection/health")).StatusCode);
        var capabilities = await client.GetFromJsonAsync<JsonElement>("/api/research/live/capabilities");
        var gate = capabilities.GetProperty("platforms").EnumerateArray().Single(x => x.GetProperty("id").GetString() == "facebook").GetProperty("gate");
        Assert.Equal(new[]{"notBeforeUtc","reason","state"}, gate.EnumerateObject().Select(x => x.Name).Order().ToArray());
        var member = await f.Db.BusinessUsers.SingleAsync(x => x.Email == "health-member@example.test");
        await f.Db.BusinessUsers.Where(x => x.Id == member.Id).ExecuteUpdateAsync(p => p.SetProperty(x => x.Role, "Admin"));
        var snapshot = await client.GetFromJsonAsync<JsonElement>("/api/admin/collection/health");
        Assert.Equal(6, snapshot.GetProperty("rows").GetArrayLength());
        Assert.All(snapshot.GetProperty("rows").EnumerateArray(), row => Assert.Equal("Unobserved", row.GetProperty("state").GetString()));
        Assert.Empty(await f.Db.Set<SourceGateState>().ToArrayAsync());
    }
}

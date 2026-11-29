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

public class TopicWatchTests
{
    private static TopicWatchService Service(ProblemDbContext db) => new(db, new(db, new() { FreeSearchLimit = 5 }),
        new() { Enabled = false }, new(), new(), new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Jobs:Enabled"] = "false" }).Build());
    private static TopicWatchInput Input(int revision = 0) => new(new("  phí giao hàng  ", ["youtube", "facebook"]), 1, revision);
    private static async Task<ResearchTopic> Seed(ProblemDbContext db)
    {
        var user = new BusinessUser { Email = "watch@example.test" };
        var topic = new ResearchTopic { Id = Guid.NewGuid(), UserId = user.Id, Name = "Bán lẻ", Question = "Phí giao hàng ảnh hưởng gì?" };
        db.AddRange(user, topic); await db.SaveChangesAsync(); return topic;
    }
    private static async Task NoWork(ProblemDbContext db)
    {
        Assert.Empty(await db.LiveResearchRuns.ToArrayAsync()); Assert.Empty(await db.CrawlRuns.ToArrayAsync());
        Assert.Empty(await db.CollectionSchedules.ToArrayAsync()); Assert.Empty(await db.ResearchAnswerRuns.ToArrayAsync());
        Assert.Empty(await db.Set<ProviderCall>().ToArrayAsync()); Assert.Empty(await db.BusinessUsage.ToArrayAsync());
    }

    [Fact] public void InvalidPlansAreRejectedAndCanonicalizationIsStable()
    {
        var input = Input(); var p = input.Plan;
        var invalid = new TopicWatchInput[] { null!, input with { Plan = null! }, input with { TopicRevision = 0 }, input with { Revision = -1 },
            input with { Plan = p with { Query = "x" } }, input with { Plan = p with { Query = new string('x', 251) } },
            input with { Plan = p with { Query = "a\nb" } }, input with { Plan = p with { Platforms = null! } },
            input with { Plan = p with { Platforms = [] } }, input with { Plan = p with { Platforms = ["web"] } },
            input with { Plan = p with { Platforms = ["reddit", "reddit"] } }, input with { Plan = p with { Platforms = [null!] } },
            input with { Plan = p with { IntervalHours = 2 } }, input with { Plan = p with { CreditsPer30Days = 0 } },
            input with { Plan = p with { CreditsPer30Days = 3001 } }, input with { Plan = p with { PostsPerPlatform = 6 } },
            input with { Plan = p with { IncludeAi = true, CreditsPer30Days = 1 } } };
        foreach (var value in invalid) Assert.Throws<ArgumentException>(() => TopicWatchService.Validate(value));
        var clean = TopicWatchService.Validate(input); Assert.Equal("phí giao hàng", clean.Query); Assert.Equal(["facebook", "youtube"], clean.Platforms);
        Assert.Equal("  phí giao hàng  ", input.Plan.Query); Assert.Equal(["youtube", "facebook"], input.Plan.Platforms);
    }

    [SqlFact] public async Task PrivateDraftRoundTripsWithRevisionAndScopeProtectionWithoutWork()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Seed(f.Db); var s = Service(f.Db); var other = Guid.NewGuid();
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Read(t.Id, other, default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Save(t.Id, other, Input(), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Preview(t.Id, other, Input(), default))).Status);
        Assert.Empty(await f.Db.Set<TopicWatchDraft>().ToArrayAsync());
        var first = await s.Save(t.Id, t.UserId, Input(), default); Assert.Equal(1, first.Revision); Assert.False(first.ScopeChanged);
        var repeat = await s.Save(t.Id, t.UserId, Input(1), default); Assert.Equal(first.UpdatedUtc, repeat.UpdatedUtc); Assert.Equal(1, repeat.Revision);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => s.Save(t.Id, t.UserId, Input(), default))).Status);
        var changed = await s.Save(t.Id, t.UserId, Input(1) with { Plan = Input().Plan with { IntervalHours = 6 } }, default); Assert.Equal(2, changed.Revision);
        t.Revision++; await f.Db.SaveChangesAsync();
        var read = JsonSerializer.SerializeToElement(await s.Read(t.Id, t.UserId, default), Intelligence.Json);
        Assert.True(read.GetProperty("draft").GetProperty("scopeChanged").GetBoolean());
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => s.Save(t.Id, t.UserId, Input(2), default))).Status);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => s.Preview(t.Id, t.UserId, Input(), default))).Status);
        var rebased = await s.Save(t.Id, t.UserId, Input(2) with { TopicRevision = 2 }, default); Assert.Equal(3, rebased.Revision); Assert.False(rebased.ScopeChanged);
        Assert.Single(await f.Db.Set<TopicWatchDraft>().ToArrayAsync()); await NoWork(f.Db);
    }

    [SqlFact] public async Task ConcurrentEditorsCannotOverwriteTheWinner()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Seed(f.Db);
        await Service(f.Db).Save(t.Id, t.UserId, Input(), default);
        async Task<int> Edit(string query)
        {
            await using var db = new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
            try { await Service(db).Save(t.Id, t.UserId, Input(1) with { Plan = Input().Plan with { Query = query } }, default); return 200; }
            catch (BusinessException e) { return e.Status; }
        }
        var statuses = await Task.WhenAll(Edit("giao chậm"), Edit("phí cao")); Assert.Equal([200, 409], statuses.Order().ToArray());
        f.Db.ChangeTracker.Clear(); Assert.Equal(2, (await f.Db.Set<TopicWatchDraft>().SingleAsync()).Revision); await NoWork(f.Db);
    }

    [SqlFact] public async Task PreviewBoundsTheThirtyDayPlanWithoutReservingOrCallingProviders()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Seed(f.Db); var s = Service(f.Db);
        foreach (var (hours, budget, ai, cycles, funded, credits, posts) in new[] {
            (24, 30, false, 30, 30, 30, 120), (6, 30, false, 120, 30, 30, 120),
            (1, 31, true, 720, 15, 30, 60), (24, 3000, true, 30, 30, 60, 120) })
        {
            var preview = await s.Preview(t.Id, t.UserId, Input() with { Plan = Input().Plan with { IntervalHours = hours, CreditsPer30Days = budget, IncludeAi = ai, PostsPerPlatform = 2 } }, default);
            Assert.Equal("DraftOnly", preview.State); Assert.Equal(cycles, preview.ScheduledCycles30Days); Assert.Equal(funded, preview.BudgetedCycles30Days);
            Assert.Equal(credits, preview.CreditCeiling30Days); Assert.Equal(posts, preview.MaxPosts30Days); Assert.Equal(5, preview.CurrentCreditsRemaining);
            Assert.Equal(50, preview.MaxCommentsPerPost); Assert.Equal(6, preview.MaxRequestsPerPost);
            Assert.All(preview.Platforms, p => { Assert.False(p.Enabled); Assert.Equal("Disabled", p.Setup); });
            Assert.Contains(preview.Warnings, w => w.Contains("Tác vụ nền đang tắt")); Assert.Contains(preview.Warnings, w => w.Contains("vượt số lượt"));
        }
        Assert.Empty(await f.Db.Set<TopicWatchDraft>().ToArrayAsync()); await NoWork(f.Db);
    }

    [SqlFact] public async Task HttpRoutesRequireSessionCsrfOwnershipAndNoStore()
    {
        await using var f = await SqlTestDb.CreateAsync(); var foreign = await Seed(f.Db);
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
        var root = "/api/account/research-topics/"; var path = root + foreign.Id + "/watch-draft";
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync(path, Input())).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync(path + "/preview", Input())).StatusCode);
        await Csrf(client); (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("watch-http@example.test", "Tester", "password-for-test-123"))).EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync(path, Input())).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(path + "/preview", Input())).StatusCode);
        await Csrf(client);
        foreach (var response in new[] { await client.GetAsync(path), await client.PutAsJsonAsync(path, Input()), await client.PostAsJsonAsync(path + "/preview", Input()) })
        { Assert.Equal(HttpStatusCode.NotFound, response.StatusCode); Assert.True(response.Headers.CacheControl!.NoStore); }
        var id = Guid.NewGuid(); (await client.PutAsJsonAsync(root + id, new TopicInput("Giao hàng", "Người mua gặp khó khăn gì?", "feedback", "Bán lẻ"))).EnsureSuccessStatusCode();
        path = root + id + "/watch-draft";
        foreach (var response in new[] { await client.GetAsync(path), await client.PutAsJsonAsync(path, Input()), await client.PostAsJsonAsync(path + "/preview", Input()) })
        { response.EnsureSuccessStatusCode(); Assert.True(response.Headers.CacheControl!.NoStore); }
        var data = await client.GetFromJsonAsync<JsonElement>(path); Assert.Equal(1, data.GetProperty("draft").GetProperty("revision").GetInt32());
        Assert.Equal(HttpStatusCode.Conflict, (await client.PutAsJsonAsync(path, Input())).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(path + "/preview", Input() with { Plan = Input().Plan with { Platforms = ["web"] } })).StatusCode);
        await NoWork(f.Db);
    }
    private static async Task Csrf(HttpClient client)
    {
        var data = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", data.GetProperty("token").GetString());
    }
}

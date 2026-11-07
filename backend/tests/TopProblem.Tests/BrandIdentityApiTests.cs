using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class BrandIdentityApiTests
{
    private static BrandIdentityService Service(ProblemDbContext db) => new(db, new() { Enabled = false }, new(), new());
    private static async Task<(BusinessUser user, Guid brand)> Owner(ProblemDbContext db, string name = "Amazon Web Services")
    {
        var user = new BusinessUser { Email = Guid.NewGuid() + "@example.test", Name = "Identity fixture operator" };
        db.Add(user); await db.SaveChangesAsync();
        var brand = Guid.NewGuid(); await new CrmService(db).SaveBrand(brand, user.Id, new(name), default);
        return (user, brand);
    }
    [SqlFact]
    public async Task AdditiveMigrationCanRollbackAndReapplyWithoutChangingExistingCrmBrand()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db);
        var migrator = f.Db.GetService<IMigrator>();
        await migrator.MigrateAsync("20261107054813_NativeBrandCrm");
        Assert.Equal(brand, Assert.Single(await new CrmService(f.Db).Brands(user.Id, default)).Id);
        await migrator.MigrateAsync();
        var saved = await Service(f.Db).Save(brand, user.Id, new(BrandIdentityRulesTests.Aws()), default);
        Assert.Equal(1, saved.Revision); Assert.Single(await f.Db.Set<BrandIdentityVersion>().ToArrayAsync());
    }
    [SqlFact]
    public async Task ProfileAndAuditSurviveReloadAndReadPreviewDoNotWriteOrUseQuota()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db); var service = Service(f.Db);
        var empty = await service.Read(brand, user.Id, default); Assert.Equal(0, empty.Revision); Assert.Equal("Draft", empty.Definition.ReviewStatus);
        Assert.Empty(await f.Db.Set<BrandIdentityProfile>().ToArrayAsync());
        var preview = await service.Preview(brand, user.Id, new("AWS cloud", Draft: BrandIdentityRulesTests.Aws(), ExpectedRevision: 0), default);
        Assert.Equal("Related", preview.Decision.Status); Assert.True(preview.DraftPreview);
        Assert.Empty(await service.History(brand, user.Id, default));
        var saved = await service.Save(brand, user.Id, new(BrandIdentityRulesTests.Aws()), default);
        Assert.Equal(1, saved.Revision); Assert.NotNull(saved.ReviewedUtc); Assert.Equal(DateTimeKind.Utc, saved.UpdatedUtc!.Value.Kind);
        f.Db.ChangeTracker.Clear(); var loaded = await Service(f.Db).Read(brand, user.Id, default);
        Assert.Equal(saved.Definition.CanonicalName, loaded.Definition.CanonicalName); Assert.Equal(saved.Definition.Aliases, loaded.Definition.Aliases);
        Assert.Single(await f.Db.Set<BrandIdentityVersion>().ToArrayAsync());
        var history = Assert.Single(await service.History(brand, user.Id, default)); Assert.Equal(1, history.Revision); Assert.Equal(user.Name, history.ActorName);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync()); Assert.Empty(await f.Db.ResearchAnswerRuns.ToArrayAsync());
    }
    [SqlFact]
    public async Task ReplayedSaveIsIdempotentWhileStaleMutationCannotOverwriteCurrentProfile()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db); var s = Service(f.Db);
        var input = new BrandIdentityInput(BrandIdentityRulesTests.Aws());
        var first = await s.Save(brand, user.Id, input, default);
        var replay = await s.Save(brand, user.Id, input, default); Assert.Equal(first.Revision, replay.Revision);
        Assert.Single(await f.Db.Set<BrandIdentityVersion>().ToArrayAsync());
        var changed = input with { Revision = first.Revision, Definition = input.Definition with { ReviewStatus = "Draft", ContextTerms = ["cloud", "EC2", "Amazon", "billing", "RDS"] } };
        var second = await s.Save(brand, user.Id, changed, default); Assert.Equal(2, second.Revision); Assert.Null(second.ReviewedUtc);
        var error = await Assert.ThrowsAsync<BusinessException>(() => s.Save(brand, user.Id, input, default)); Assert.Equal(409, error.Status);
        var stillCurrent = await s.Read(brand, user.Id, default); Assert.Contains("RDS", stillCurrent.Definition.ContextTerms);
        Assert.Equal(2, await f.Db.Set<BrandIdentityVersion>().CountAsync());
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => s.Preview(brand, user.Id, new("AWS", ExpectedRevision: 1), default))).Status);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => s.Queries(brand, user.Id, new(ExpectedRevision: 1), default))).Status);
    }
    [SqlFact]
    public async Task EveryIdentityOperationIsOwnerIsolatedEvenForAdmin()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (a, brand) = await Owner(f.Db); var (b, _) = await Owner(f.Db, "FPT Software");
        b.Role = "Admin"; await f.Db.SaveChangesAsync(); var s = Service(f.Db);
        await s.Save(brand, a.Id, new(BrandIdentityRulesTests.Aws()), default);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Read(brand, b.Id, default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Save(brand, b.Id, new(BrandIdentityRulesTests.Software()), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.History(brand, b.Id, default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Preview(brand, b.Id, new("AWS cloud", Draft: BrandIdentityRulesTests.Aws()), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Queries(brand, b.Id, new(), default))).Status);
        Assert.Single(await f.Db.Set<BrandIdentityProfile>().ToArrayAsync()); Assert.Single(await f.Db.Set<BrandIdentityVersion>().ToArrayAsync());
    }
    [SqlFact]
    public async Task CompositeForeignKeysRejectProfileAndHistoryAttachedToAnotherOwner()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (a, brand) = await Owner(f.Db); var (b, _) = await Owner(f.Db);
        f.Db.Add(new BrandIdentityProfile { Id = brand, UserId = b.Id, DefinitionJson = "{}" });
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        var row = await Service(f.Db).Save(brand, a.Id, new(BrandIdentityRulesTests.Aws()), default);
        f.Db.Add(new BrandIdentityVersion { UserId = b.Id, BrandId = brand, Revision = row.Revision + 1, DefinitionJson = "{}" });
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        // Keep the SQL uniqueness assertion below independent of EF's alternate-key identity map.
        Assert.Single(await f.Db.Set<BrandIdentityVersion>().AsNoTracking().ToArrayAsync());
        f.Db.Add(new BrandIdentityVersion { UserId = a.Id, BrandId = brand, Revision = row.Revision, DefinitionJson = "{}" });
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        Assert.Single(await f.Db.Set<BrandIdentityVersion>().ToArrayAsync());
    }
    [SqlFact]
    public async Task ConcurrentChangedSavesHaveOneWinnerAndOneConflictWithoutDuplicateVersions()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db);
        await Service(f.Db).Save(brand, user.Id, new(BrandIdentityRulesTests.Aws()), default);
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task<int> Save(string context)
        {
            await using var db = new ProblemDbContext(options);
            try { return (await Service(db).Save(brand, user.Id, new(BrandIdentityRulesTests.Aws() with { ContextTerms = [context] }, 1), default)).Revision; }
            catch (BusinessException e) { return e.Status; }
        }
        var results = await Task.WhenAll(Save("EC2"), Save("cloud")); Assert.Contains(2, results); Assert.Contains(409, results);
        f.Db.ChangeTracker.Clear(); Assert.Equal(2, await f.Db.Set<BrandIdentityVersion>().CountAsync()); Assert.Equal(2, (await Service(f.Db).Read(brand, user.Id, default)).Revision);
    }
    [SqlFact]
    public async Task QueryPreviewHonorsSourceCapabilitiesLimitsAndDoesNotStartAnyCollection()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db); var s = Service(f.Db);
        await s.Save(brand, user.Id, new(BrandIdentityRulesTests.Aws()), default);
        var result = await s.Queries(brand, user.Id, new(MaxQueriesPerPlatform: 2, Sorts: new() { ["youtube"] = "popular" }, TimeRanges: new() { ["youtube"] = "week" }), default);
        Assert.Equal(6, result.Queries.Length); Assert.False(result.Executable); Assert.True(result.OmittedSeeds > 0);
        Assert.All(result.Queries, q => Assert.False(q.SourceEnabled));
        Assert.All(result.Queries.Where(q => q.Platform == "youtube"), q => { Assert.Equal("popular", q.Sort); Assert.Equal("week", q.TimeRange); });
        await Assert.ThrowsAsync<ArgumentException>(() => s.Queries(brand, user.Id, new(Sorts: new() { ["facebook"] = "recent" }), default));
        await Assert.ThrowsAsync<ArgumentException>(() => s.Queries(brand, user.Id, new(TimeRanges: new() { ["tiktok"] = "week" }), default));
        await Assert.ThrowsAsync<ArgumentException>(() => s.Queries(brand, user.Id, new(Platforms: ["unknown"]), default));
        await Assert.ThrowsAsync<ArgumentException>(() => s.Queries(brand, user.Id, new(MaxQueriesPerPlatform: 11), default));
        Assert.Single(await f.Db.Set<BrandIdentityVersion>().ToArrayAsync()); Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync()); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }
    [SqlFact]
    public async Task InvalidDefinitionDoesNotLeavePartialProfileOrAuditAndDisabledOwnerCannotWrite()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db); var s = Service(f.Db);
        await Assert.ThrowsAsync<ArgumentException>(() => s.Save(brand, user.Id, new(BrandIdentityRulesTests.Aws() with { Domains = ["https://aws.amazon.com"] }), default));
        Assert.Empty(await f.Db.Set<BrandIdentityProfile>().ToArrayAsync()); Assert.Empty(await f.Db.Set<BrandIdentityVersion>().ToArrayAsync());
        var actor = await f.Db.BusinessUsers.SingleAsync(x => x.Id == user.Id); actor.Disabled = true; await f.Db.SaveChangesAsync();
        Assert.Equal(401, (await Assert.ThrowsAsync<BusinessException>(() => s.Save(brand, user.Id, new(BrandIdentityRulesTests.Aws()), default))).Status);
        Assert.Empty(await f.Db.Set<BrandIdentityVersion>().ToArrayAsync());
    }
    [SqlFact]
    public async Task HttpRoutesRequireSessionCsrfAndOwnerAndReturnNoStoreUtcViews()
    {
        await using var f = await SqlTestDb.CreateAsync();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b => b.UseEnvironment("Development"));
        using var a = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        using var b = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        var brand = Guid.NewGuid(); var root = "/api/crm/brands/" + brand + "/identity";
        Assert.Equal(HttpStatusCode.Unauthorized, (await a.GetAsync(root)).StatusCode);
        await Register(a); await Register(b);
        (await a.PutAsJsonAsync("/api/crm/brands/" + brand, new CrmBrandInput("Amazon Web Services"))).EnsureSuccessStatusCode();
        var view = await a.GetAsync(root); view.EnsureSuccessStatusCode(); Assert.True(view.Headers.CacheControl!.NoStore);
        Assert.Equal(0, (await view.Content.ReadFromJsonAsync<BrandIdentityView>())!.Revision);
        var saved = await a.PutAsJsonAsync(root, new BrandIdentityInput(BrandIdentityRulesTests.Aws())); saved.EnsureSuccessStatusCode();
        var json = await saved.Content.ReadFromJsonAsync<JsonElement>(); Assert.EndsWith("Z", json.GetProperty("updatedUtc").GetString());
        (await a.PostAsJsonAsync(root + "/preview", new BrandIdentityPreviewInput("AWS cloud", ExpectedRevision: 1))).EnsureSuccessStatusCode();
        (await a.PostAsJsonAsync(root + "/queries", new BrandIdentityQueryInput(ExpectedRevision: 1))).EnsureSuccessStatusCode();
        Assert.Single((await a.GetFromJsonAsync<BrandIdentityHistory[]>(root + "/history"))!);
        foreach (var suffix in new[] { "", "/history" }) Assert.Equal(HttpStatusCode.NotFound, (await b.GetAsync(root + suffix)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await b.PutAsJsonAsync(root, new BrandIdentityInput(BrandIdentityRulesTests.Software()))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await b.PostAsJsonAsync(root + "/preview", new BrandIdentityPreviewInput("AWS"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await b.PostAsJsonAsync(root + "/queries", new BrandIdentityQueryInput())).StatusCode);
        a.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PutAsJsonAsync(root, new BrandIdentityInput(BrandIdentityRulesTests.Aws(), 1))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync(root + "/preview", new BrandIdentityPreviewInput("AWS cloud"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync(root + "/queries", new BrandIdentityQueryInput())).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await a.DeleteAsync(root)).StatusCode);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync());
    }
    [Theory]
    [InlineData("GET", "identity", true)]
    [InlineData("PUT", "identity", true)]
    [InlineData("GET", "identity/history", true)]
    [InlineData("POST", "identity/preview", true)]
    [InlineData("POST", "identity/queries", true)]
    [InlineData("DELETE", "identity", false)]
    [InlineData("PUT", "identity/history", false)]
    [InlineData("POST", "identity/execute", false)]
    public void MemberPolicyOnlyOpensExplicitIdentityOperations(string method, string suffix, bool expected) => Assert.Equal(expected, BusinessAccess.MemberRoute(method, "/api/crm/brands/" + Guid.NewGuid() + "/" + suffix));
    private static async Task Register(HttpClient client)
    {
        await Csrf(client);
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput(Guid.NewGuid() + "@example.test", "Identity tester", "fixture-password-123"))).EnsureSuccessStatusCode();
        await Csrf(client);
    }
    private static async Task Csrf(HttpClient client)
    {
        var token = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", token.GetProperty("token").GetString());
    }
}

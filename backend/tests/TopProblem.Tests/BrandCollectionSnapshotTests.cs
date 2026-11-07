using System.Data;
using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Hangfire;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class BrandCollectionSnapshotTests
{
    private static JsonElement Json(object value) => JsonSerializer.SerializeToElement(value, Intelligence.Json);
    private static string Serialized(object value) => JsonSerializer.Serialize(value, Intelligence.Json);
    private static LiveResearchRequest Request(Guid brand, string key = "identity-run") => new("[MÔ PHỎNG] Phản hồi về dịch vụ?", ["youtube"], key,
        Identity: new(brand, 1, 3), SearchLimit: 5, Sorts: new() { ["youtube"] = "popular" }, TimeRanges: new() { ["youtube"] = "week" });
    private static BrandIdentityService Profiles(ProblemDbContext db) => new(db, new(), new(), new());
    private static async Task<(Guid User, Guid Brand)> Owner(ProblemDbContext db)
    {
        var user = new BusinessUser { Email = Guid.NewGuid() + "@example.test", Name = "[MÔ PHỎNG] Owner" };
        db.Add(user); await db.SaveChangesAsync(); var brand = Guid.NewGuid();
        await new CrmService(db).SaveBrand(brand, user.Id, new("AWS"), default);
        await Profiles(db).Save(brand, user.Id, new(BrandIdentityRulesTests.Aws()), default);
        return (user.Id, brand);
    }
    private static (LiveResearchService Service, LiveResearchJob Job, LiveResearchTests.FakeJobs Jobs, LiveResearchTests.FakeSearch Search, NeverAi Ai) Setup(ProblemDbContext db, int quota = 5, bool empty = true)
    {
        var jobs = new LiveResearchTests.FakeJobs(); var search = new LiveResearchTests.FakeSearch { Empty = empty }; var ai = new NeverAi();
        var options = IntelligenceTests.Options(false); var business = new BusinessService(db, new() { FreeSearchLimit = quota });
        var answers = new ResearchAnswers(db, ai, new(db, options, new TestIntelligenceModel()));
        var synthesis = new ResearchAnswerService(db, answers, business, options);
        var collector = new SourceCollector(db, new(db), [new SyntheticSource()], NullLogger<SourceCollector>.Instance);
        var reddit = new ThreadCollector(db, new(db), new PageClient(), NullLogger<ThreadCollector>.Instance);
        return (new(db, business, jobs, new(), new(), new(), answers), new(db, search, collector, reddit, new(), new(), synthesis, business), jobs, search, ai);
    }
    [Fact]
    public void LegacyJsonAndRequestHashRemainByteCompatible()
    {
        var r = LiveResearchService.Validate(new("Câu hỏi", ["youtube"], "legacy", Focus: "AWS"));
        const string old = "{\"q\":\"Câu hỏi\",\"platforms\":[\"youtube\"],\"requestKey\":\"legacy\",\"synthesize\":false,\"postsPerPlatform\":1,\"seedUrls\":[],\"focus\":\"AWS\",\"searchQuery\":null,\"searchLimit\":10,\"sorts\":null}";
        // Serializer escaping is configuration-specific; parse the historical shape using that serializer.
        var expected = Serialized(JsonSerializer.Deserialize<JsonElement>(old));
        Assert.Equal(expected, Serialized(r)); Assert.Equal(Intelligence.Hash(expected), BrandCollectionSnapshots.InputHash(r));
        Assert.DoesNotContain("identity", Serialized(r));
    }
    [Theory]
    [InlineData("focus")][InlineData("query")][InlineData("urls")][InlineData("id")][InlineData("revision")][InlineData("index")][InlineData("negative")]
    public void IdentitySelectorRejectsRawScopeOverridesAndInvalidSelectors(string kind)
    {
        var request = Request(Guid.NewGuid());
        request = kind switch {
            "focus" => request with { Focus = "Another brand" }, "query" => request with { SearchQuery = "arbitrary" },
            "urls" => request with { SeedUrls = ["https://www.youtube.com/watch?v=abcdefghijk"] },
            "id" => request with { Identity = request.Identity! with { BrandId = Guid.Empty } },
            "revision" => request with { Identity = request.Identity! with { ProfileRevision = 0 } },
            "index" => request with { Identity = request.Identity! with { QueryIndex = 10 } },
            _ => request with { Identity = request.Identity! with { QueryIndex = -1 } }
        };
        Assert.Throws<ArgumentException>(() => BrandCollectionSnapshots.Normalize(request));
    }
    [SqlFact]
    public async Task CapturedAliasRunsUnchangedAfterProfileEditAndSurvivesLostAcknowledgement()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db); var setup = Setup(f.Db, empty: false);
        var request = Request(brand); var run = await setup.Service.Submit(request, user, false, default);
        var snapshot = await f.Db.Set<BrandCollectionSnapshot>().AsNoTracking().SingleAsync();
        Assert.Equal(run.Id, snapshot.Id); Assert.Equal(user.ToString("N"), snapshot.OwnerKey); Assert.Equal(DateTimeKind.Utc, snapshot.CreatedUtc.Kind);
        var original = snapshot.SnapshotJson; var plan = JsonSerializer.Deserialize<BrandCollectionPlan>(original, Intelligence.Json)!;
        Assert.Equal("AWS cloud", Assert.Single(plan.Queries).Query); Assert.DoesNotContain("Amazon Web Services", plan.Queries[0].Query);
        Assert.Equal(5, plan.SearchLimit); Assert.Equal(1, plan.PostsPerPlatform); Assert.Equal(Intelligence.Hash(original), snapshot.SnapshotHash);
        await Profiles(f.Db).Save(brand, user, new(BrandIdentityRulesTests.Aws() with { ReviewStatus = "Draft", ContextTerms = ["RDS"] }, 1), default);
        var again = await setup.Service.Submit(request, user, false, default); Assert.Equal(run.Id, again.Id);
        Assert.Single(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Single(await f.Db.Set<BrandCollectionSnapshot>().ToArrayAsync());
        await setup.Job.RunAsync(run.Id, default); await setup.Job.RunAsync(run.Id, default);
        Assert.Equal("AWS cloud", setup.Search.LastQuery); Assert.Equal("popular", setup.Search.LastSort); Assert.Equal("week", setup.Search.LastTimeRange);
        Assert.Equal(5, setup.Search.LastLimit); Assert.Equal(1, setup.Search.Calls); Assert.Equal(0, setup.Ai.Calls);
        Assert.Single(await f.Db.CrawlRuns.ToArrayAsync()); Assert.Equal("Amazon Web Services", (await f.Db.CrawlRuns.AsNoTracking().SingleAsync()).Topic);
        var crawl=await f.Db.CrawlRuns.AsNoTracking().SingleAsync(); Assert.Equal(plan.MaxCommentsPerPost,crawl.MaxComments); Assert.Equal(plan.MaxRequestsPerPost,crawl.MaxRequests);
        var response = Json(await setup.Service.Read(run.Id, user, default)); Assert.Equal("Complete", response.GetProperty("state").GetString());
        Assert.Equal(1, response.GetProperty("identity").GetProperty("profileRevision").GetInt32());
        Assert.Equal("AWS cloud", response.GetProperty("identity").GetProperty("queries")[0].GetProperty("query").GetString());
        Assert.Equal(original, (await f.Db.Set<BrandCollectionSnapshot>().AsNoTracking().SingleAsync()).SnapshotJson);
        Assert.False((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
    }
    [SqlFact]
    public async Task MissingDraftStaleAndUnapprovedQueriesLeaveNoRunSnapshotUsageOrJob()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db); var setup = Setup(f.Db);
        await Profiles(f.Db).Save(brand, user, new(BrandIdentityRulesTests.Aws() with { ReviewStatus = "Draft" }, 1), default);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => setup.Service.Submit(Request(brand), user, false, default))).Status);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => setup.Service.Submit(Request(brand) with { Identity = new(brand, 2) }, user, false, default))).Status);
        await Profiles(f.Db).Save(brand, user, new(BrandIdentityRulesTests.Aws() with { Aliases = [], CanonicalName = "AWS", ContextTerms = [] }, 2), default);
        await Assert.ThrowsAsync<ArgumentException>(() => setup.Service.Submit(Request(brand) with { Identity = new(brand, 3, 0) }, user, false, default));
        var missing = Guid.NewGuid(); await new CrmService(f.Db).SaveBrand(missing, user, new("[MÔ PHỎNG] Chưa cấu hình"), default);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => setup.Service.Submit(Request(missing), user, false, default))).Status);
        Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync()); Assert.Empty(await f.Db.Set<BrandCollectionSnapshot>().ToArrayAsync());
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Equal(0, setup.Jobs.Count);
    }
    [SqlFact]
    public async Task ForeignOwnerAndAdminCannotCreateReadOrCancelAnotherBrandsRun()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (a, brand) = await Owner(f.Db); var (b, _) = await Owner(f.Db); var setup = Setup(f.Db);
        foreach (var admin in new[] { false, true })
            Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => setup.Service.Submit(Request(brand), b, admin, default))).Status);
        Assert.Equal(401, (await Assert.ThrowsAsync<BusinessException>(() => setup.Service.Submit(Request(brand), null, true, default))).Status);
        var run = await setup.Service.Submit(Request(brand), a, false, default);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => setup.Service.Read(run.Id, b, default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => setup.Service.Cancel(run.Id, b, default))).Status);
        Assert.Single(await f.Db.Set<BrandCollectionSnapshot>().ToArrayAsync()); Assert.Single(await f.Db.BusinessUsage.ToArrayAsync());
    }
    [SqlFact]
    public async Task ChangedInputConflictsAndConcurrentSameInputReservesOneUsageAndSnapshot()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db);
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task<Guid> Submit() { await using var db = new ProblemDbContext(options); return (await Setup(db).Service.Submit(Request(brand), user, false, default)).Id; }
        var ids = await Task.WhenAll(Submit(), Submit()); Assert.Equal(ids[0], ids[1]);
        Assert.Single(await f.Db.LiveResearchRuns.ToArrayAsync()); Assert.Single(await f.Db.Set<BrandCollectionSnapshot>().ToArrayAsync()); Assert.Single(await f.Db.BusinessUsage.ToArrayAsync());
        var setup = Setup(f.Db);
        foreach (var changed in new[] { Request(brand) with { SearchLimit = 6 }, Request(brand) with { Identity = new(brand, 1, 0) }, Request(brand) with { Synthesize = true } })
            Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => setup.Service.Submit(changed, user, false, default))).Status);
    }
    [SqlFact]
    public async Task QuotaAndEnqueueFailureAreAtomicAndReplayable()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db);
        Assert.Equal(402, (await Assert.ThrowsAsync<BusinessException>(() => Setup(f.Db, 0).Service.Submit(Request(brand), user, false, default))).Status);
        Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync()); Assert.Empty(await f.Db.Set<BrandCollectionSnapshot>().ToArrayAsync()); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
        var options = IntelligenceTests.Options(false); var business = new BusinessService(f.Db, new() { FreeSearchLimit = 3 });
        var answers = new ResearchAnswers(f.Db, new NeverAi(), new(f.Db, options, new TestIntelligenceModel()));
        var broken = new LiveResearchService(f.Db, business, new BrokenJobs(), new(), new(), new(), answers);
        await Assert.ThrowsAsync<InvalidOperationException>(() => broken.Submit(Request(brand), user, false, default));
        var run = await Setup(f.Db).Service.Submit(Request(brand), user, false, default);
        Assert.Single(await f.Db.LiveResearchRuns.ToArrayAsync()); Assert.Single(await f.Db.Set<BrandCollectionSnapshot>().ToArrayAsync()); Assert.Single(await f.Db.BusinessUsage.ToArrayAsync());
        await Setup(f.Db).Service.Cancel(run.Id, user, default); Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
    }
    [SqlFact]
    public async Task SnapshotCannotBeUpdatedOrDeletedThroughSqlOrEntityTracking()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db); var run = await Setup(f.Db).Service.Submit(Request(brand), user, false, default);
        f.Db.ChangeTracker.Clear(); var snapshot = await f.Db.Set<BrandCollectionSnapshot>().SingleAsync(); snapshot.SnapshotJson = "{}";
        await Assert.ThrowsAsync<InvalidOperationException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        await Assert.ThrowsAnyAsync<Exception>(() => f.Db.Database.ExecuteSqlInterpolatedAsync($"UPDATE BrandCollectionSnapshots SET SnapshotJson=N'{{}}' WHERE Id={run.Id}"));
        await Assert.ThrowsAnyAsync<Exception>(() => f.Db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM BrandCollectionSnapshots WHERE Id={run.Id}"));
        Assert.Equal("AWS cloud", JsonSerializer.Deserialize<BrandCollectionPlan>((await f.Db.Set<BrandCollectionSnapshot>().SingleAsync()).SnapshotJson, Intelligence.Json)!.Queries[0].Query);
    }
    [SqlFact]
    public async Task InvalidOrMissingSnapshotRefundsBeforeAnySourceOrAiWithoutLegacyFallback()
    {
        await using var f = await SqlTestDb.CreateAsync();
        foreach (var kind in new[] { "missing", "query", "identity-removed", "json" }) {
            var (user, brand) = await Owner(f.Db); var setup = Setup(f.Db); LiveResearchRun run;
            if (kind == "missing") {
                var usage = new BusinessUsage { UserId = user }; var r = Request(brand, kind) with { Focus = "Amazon Web Services" };
                run = new() { OwnerKey = user.ToString("N"), UserId = user, RequestKey = kind, RequestHash = BrandCollectionSnapshots.InputHash(r), RequestJson = Serialized(r), UsageId = usage.Id };
                f.Db.AddRange(usage, run); await f.Db.SaveChangesAsync();
            } else {
                run = await setup.Service.Submit(Request(brand, kind), user, false, default);
                var r = JsonSerializer.Deserialize<LiveResearchRequest>(run.RequestJson, Intelligence.Json)!;
                var changed = kind == "identity-removed" ? Serialized(r with { Identity = null }) : kind == "json" ? "{" : Serialized(r with { SearchQuery = "other brand" });
                await f.Db.LiveResearchRuns.Where(x => x.Id == run.Id).ExecuteUpdateAsync(p => p.SetProperty(x => x.RequestJson, changed));
            }
            // A Hangfire job has a fresh scope; discard setup entities before simulating persisted input damage.
            f.Db.ChangeTracker.Clear(); await setup.Job.RunAsync(run.Id, default); f.Db.ChangeTracker.Clear();
            var row = await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync(x => x.Id == run.Id);
            Assert.Equal("Cancelled", row.State); Assert.Equal("BrandIdentitySnapshotInvalid", row.ErrorCode);
            Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync(x => x.Id == row.UsageId)).Refunded);
            Assert.Equal(0, setup.Search.Calls); Assert.Equal(0, setup.Ai.Calls); Assert.Empty(await f.Db.CrawlRuns.ToArrayAsync());
            Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>setup.Service.Read(run.Id,user,default))).Status);
        }
    }
    [SqlFact]
    public async Task SnapshotForeignKeysAndJsonConstraintsRejectCrossOwnerCrossBrandAndInvalidJson()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (a, brand) = await Owner(f.Db); var (b, other) = await Owner(f.Db);
        var run = await Setup(f.Db).Service.Submit(Request(brand), a, false, default);
        var snapshot = await f.Db.Set<BrandCollectionSnapshot>().AsNoTracking().SingleAsync();
        foreach (var kind in new[] { "owner", "brand", "revision", "json" }) {
            var id = Guid.NewGuid(); f.Db.Add(new LiveResearchRun { Id = id, OwnerKey = a.ToString("N"), UserId = a, RequestKey = kind }); await f.Db.SaveChangesAsync();
            f.Db.Add(new BrandCollectionSnapshot { Id = id, OwnerKey = a.ToString("N"), UserId = kind == "owner" ? b : a,
                BrandId = kind == "brand" ? other : brand, ProfileRevision = kind == "revision" ? 9 : 1,
                SnapshotJson = kind == "json" ? "{" : snapshot.SnapshotJson, SnapshotHash = snapshot.SnapshotHash, CreatedUtc = snapshot.CreatedUtc });
            await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        }
        Assert.Single(await f.Db.Set<BrandCollectionSnapshot>().ToArrayAsync());
    }
    [SqlFact]
    public async Task RollbackAndReapplyPreserveLegacyRunsBrandsAndIdentityVersions()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db);
        var setup = Setup(f.Db); var legacy = await setup.Service.Submit(new("[MÔ PHỎNG] Legacy", ["youtube"], "legacy", Focus: "AWS"), user, false, default);
        await setup.Service.Cancel(legacy.Id, user, default); f.Db.ChangeTracker.Clear();
        var migrator = f.Db.GetService<IMigrator>(); await migrator.MigrateAsync("20261107080527_BrandIdentityProfiles");
        Assert.Equal(legacy.Id, (await f.Db.LiveResearchRuns.SingleAsync()).Id); Assert.Equal(1, await f.Db.Set<BrandIdentityVersion>().CountAsync());
        await migrator.MigrateAsync();
        Assert.Equal(brand, Assert.Single(await new CrmService(f.Db).Brands(user, default)).Id);
        Assert.Equal(1, (await Profiles(f.Db).Read(brand, user, default)).Revision);
        var run = await setup.Service.Submit(Request(brand), user, false, default); Assert.Equal(run.Id, (await f.Db.Set<BrandCollectionSnapshot>().SingleAsync()).Id);
    }
    [SqlFact]
    public async Task IdentityHttpRequiresCsrfAndOwnerAndReturnsOnlyOwnedFrozenMetadata()
    {
        await using var f = await SqlTestDb.CreateAsync(); var jobs = new LiveResearchTests.FakeJobs();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b => {
            b.UseEnvironment("Development"); b.ConfigureServices(s => {
                s.RemoveAll<IBackgroundJobClient>(); s.AddSingleton<IBackgroundJobClient>(jobs);
                s.RemoveAll<LiveResearchOptions>(); s.AddSingleton(new LiveResearchOptions());
            });
        });
        using var a = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        using var b = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        var brand = Guid.NewGuid(); var request = Request(brand);
        Assert.Equal(HttpStatusCode.Unauthorized, (await a.PostAsJsonAsync("/api/research/live", request)).StatusCode);
        await Register(a); await Register(b);
        (await a.PutAsJsonAsync("/api/crm/brands/" + brand, new CrmBrandInput("AWS"))).EnsureSuccessStatusCode();
        (await a.PutAsJsonAsync("/api/crm/brands/" + brand + "/identity", new BrandIdentityInput(BrandIdentityRulesTests.Aws()))).EnsureSuccessStatusCode();
        a.DefaultRequestHeaders.Remove("X-CSRF-Token"); Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync("/api/research/live", request)).StatusCode); await Csrf(a);
        Assert.Equal(HttpStatusCode.NotFound, (await b.PostAsJsonAsync("/api/research/live", request)).StatusCode);
        var created = await a.PostAsJsonAsync("/api/research/live", request); Assert.Equal(HttpStatusCode.Accepted, created.StatusCode); Assert.True(created.Headers.CacheControl!.NoStore);
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var response = await a.GetFromJsonAsync<JsonElement>("/api/research/live/" + id); var captured = response.GetProperty("identity");
        Assert.Equal(brand, captured.GetProperty("brandId").GetGuid()); Assert.EndsWith("Z", captured.GetProperty("capturedUtc").GetString());
        Assert.Equal("AWS cloud", captured.GetProperty("queries")[0].GetProperty("query").GetString()); Assert.False(captured.TryGetProperty("definition", out _));
        Assert.Equal(HttpStatusCode.NotFound, (await b.GetAsync("/api/research/live/" + id)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await b.PostAsJsonAsync("/api/research/live/" + id + "/cancel", new { })).StatusCode);
        (await a.PostAsJsonAsync("/api/research/live/" + id + "/cancel", new { })).EnsureSuccessStatusCode();
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded); Assert.Equal(1, jobs.Count);
    }
    private static async Task Register(HttpClient client) {
        await Csrf(client); (await client.PostAsJsonAsync("/api/account/register", new RegisterInput(Guid.NewGuid() + "@example.test", "Snapshot tester", "fixture-password-123"))).EnsureSuccessStatusCode(); await Csrf(client);
    }
    private static async Task Csrf(HttpClient client) {
        var token = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf"); client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", token.GetProperty("token").GetString());
    }

    [Fact]
    public void CandidateAliasesAreNotExecutableAndDefaultFiltersNormalizeToOneInputHash()
    {
        var r = BrandCollectionSnapshots.Normalize(Request(Guid.NewGuid()) with { Platforms = ["youtube", "tiktok"], TimeRanges = null, Sorts = null });
        var defaults = BrandCollectionSnapshots.Normalize(r with { Platforms = ["tiktok", "youtube"], Sorts = new() { ["youtube"] = "relevance" }, TimeRanges = new() { ["youtube"] = "all" } });
        Assert.Equal(BrandCollectionSnapshots.InputHash(r), BrandCollectionSnapshots.InputHash(defaults));
        var candidate = BrandIdentityRulesTests.Aws() with { Aliases = [new("AWS", Status: "Candidate")] };
        Assert.Throws<ArgumentException>(() => BrandCollectionSnapshots.Compile(candidate, r with { Identity = r.Identity! with { QueryIndex = 1 } }, DateTime.UtcNow));
        var plan = BrandCollectionSnapshots.Compile(candidate, r with { Identity = r.Identity! with { QueryIndex = 0 } }, DateTime.UtcNow);
        Assert.Equal(2, plan.Queries.Length); Assert.All(plan.Queries, q => Assert.Equal("Amazon Web Services", q.Query));
        Assert.Throws<ArgumentException>(() => BrandCollectionSnapshots.Normalize(r with { TimeRanges = new() { ["tiktok"] = "week" } }));
    }
    [SqlFact]
    public async Task CaptureWaitsForProfileLockBeforeReadingBrandAndRejectsAnUpdatedRevision()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Owner(f.Db);
        var connection = f.Db.Database.GetConnectionString();
        await using var blocker = new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(connection, o => o.CommandTimeout(3)).Options);
        await using var tx = await blocker.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var resource = "crm-owner:" + user.ToString("N");
        await blocker.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction';");
        var observer = new OwnerLockObserver(resource);
        var pending = Task.Run(async () => {
            await using var db = new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(connection).AddInterceptors(observer).Options);
            try { await Setup(db).Service.Submit(Request(brand), user, false, default); return 202; }
            catch (BusinessException e) { return e.Status; }
        });
        try {
            await observer.Reached.Task.WaitAsync(TimeSpan.FromSeconds(10));
            // If Submit already held an S lock on the brand, this real UPDATE would block/time out.
            await blocker.Set<CrmBrand>().Where(b => b.Id == brand).ExecuteUpdateAsync(p => p.SetProperty(b => b.Description, "[MÔ PHỎNG] concurrent profile transaction"));
            var profile = await blocker.Set<BrandIdentityProfile>().SingleAsync(p => p.Id == brand);
            profile.Revision = 2; profile.UpdatedUtc = DateTime.UtcNow;
            blocker.Add(new BrandIdentityVersion { UserId = user, BrandId = brand, Revision = 2, DefinitionJson = profile.DefinitionJson, DefinitionHash = profile.DefinitionHash });
            await blocker.SaveChangesAsync(); await tx.CommitAsync();
            Assert.Equal(409, await pending.WaitAsync(TimeSpan.FromSeconds(15)));
        } finally { await tx.DisposeAsync(); await pending.WaitAsync(TimeSpan.FromSeconds(15)); }
        Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync()); Assert.Empty(await f.Db.Set<BrandCollectionSnapshot>().ToArrayAsync()); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }
    private sealed class OwnerLockObserver(string resource) : DbCommandInterceptor
    {
        public TaskCompletionSource Reached { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public override ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(DbCommand command, CommandEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default) {
            if (command.Parameters.Cast<DbParameter>().Any(p => p.Value is string text && text == resource)) Reached.TrySetResult();
            return ValueTask.FromResult(result);
        }
    }

    private sealed class BrokenJobs : IBackgroundJobClient
    {
        public string Create(Hangfire.Common.Job job, Hangfire.States.IState state) => throw new InvalidOperationException("[MÔ PHỎNG] queue ACK lost");
        public bool ChangeState(string jobId, Hangfire.States.IState state, string? expectedState) => false;
    }
    private sealed class NeverAi : IResearchSynthesizer
    {
        public int Calls;
        public Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver observer, CancellationToken ct) { Calls++; throw new InvalidOperationException("AI must not run"); }
        public Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver observer, CancellationToken ct) { Calls++; throw new InvalidOperationException("AI must not run"); }
        public Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] sources, ResearchDraft draft, ExtractionObserver observer, CancellationToken ct) { Calls++; throw new InvalidOperationException("AI must not run"); }
    }
    private sealed class SyntheticSource : IConversationSource
    {
        public string Name => "youtube";
        public Task<SourcePage> FetchAsync(string id, string? cursor, RequestBudget budget, CancellationToken ct) {
            budget.Take(); var key = SourceIds.PostKey(Name, id);
            return Task.FromResult(new SourcePage([new() { Id = key, PostId = key, ExternalId = "v_" + id, Kind = "Post", Source = Name, Title = "[MÔ PHỎNG] AWS cloud", ExpiresUtc = DateTime.UtcNow.AddHours(1) }], null));
        }
    }
}

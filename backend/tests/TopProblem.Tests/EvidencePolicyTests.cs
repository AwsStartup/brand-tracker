using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class EvidencePolicyTests
{
    private static Dictionary<string, JsonElement> Values(object value) => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(value))!;
    private static Dictionary<string, JsonElement> Graph(int max = 40) => Values(new { maxPrimaryNodes = max, defaultDimension = "3d", motion = "system", particles = true });
    private static SystemConfigService Service(ProblemDbContext db) => new(db, new(db));
    private static Task<BusinessUser> Account(ProblemDbContext db, string role = "Admin") => new AccountService(db, new(db, new())).Register(new(Guid.NewGuid()+"@example.test", "Config", "configuration-password-123"), default, role);

    [Fact]
    public void ValidationRejectsUnknownMissingWrongTypeAndUnsafeBoundsAndHashesCanonicalOrder()
    {
        Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("graph", Graph(161)));
        var missing = Graph(); missing.Remove("motion"); Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("graph", missing));
        var secret = Graph(); secret["apiKey"] = JsonSerializer.SerializeToElement("secret"); Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("graph", secret));
        var wrong = Graph(); wrong["particles"] = JsonSerializer.SerializeToElement("true"); Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("graph", wrong));
        var motion = Graph(); motion["motion"] = JsonSerializer.SerializeToElement("full"); Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("graph", motion));
        Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("providers", Graph()));
        var sorted = Graph().Reverse().ToDictionary(x => x.Key, x => x.Value);
        Assert.Equal(SystemConfigService.Normalize("graph", Graph()), SystemConfigService.Normalize("graph", sorted));
        Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("review", Values(new{maxAnchors=1,snapshotMinutes=120,maxParentDepth=12})));
    }

    [SqlFact]
    public async Task DraftDoesNotApplyPublishPinsHashAndRollbackAppendsAuditWithoutChangingHistory()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db); var service = Service(f.Db);
        Assert.Equal(80, (await new EvidencePolicies(f.Db).Read(default)).Graph.MaxPrimaryNodes);
        var draft = await service.Save(admin.Id, "graph", new(0, Graph()), false, default);
        Assert.Equal("Draft", draft.State); Assert.Equal(80, (await new EvidencePolicies(f.Db).Read(default)).Graph.MaxPrimaryNodes);
        var first = await service.Save(admin.Id, "graph", new(0, Graph()), true, default);
        var effective = await new EvidencePolicies(f.Db).Read(default); Assert.Equal(40, effective.Graph.MaxPrimaryNodes); Assert.Equal(first.Hash, effective.GraphHash);
        var second = await service.Save(admin.Id, "graph", new(first.Revision, Graph(120)), true, default);
        var rollback = await service.Rollback(admin.Id, "graph", new(second.Revision, first.Revision), default);
        Assert.True(rollback.Revision > second.Revision); Assert.Equal(first.Revision, rollback.RestoredFrom); Assert.Equal(first.Hash, rollback.Hash);
        Assert.Equal(40, (await new EvidencePolicies(f.Db).Read(default)).Graph.MaxPrimaryNodes);
        Assert.Equal(4, await f.Db.Set<SystemConfigRevision>().CountAsync());
        Assert.Single(await f.Db.BusinessAudit.Where(a => a.Action == "SystemConfigRolledBack").ToArrayAsync());
        Assert.Equal(DateTimeKind.Utc, (await f.Db.Set<SystemConfigRevision>().AsNoTracking().FirstAsync()).CreatedUtc.Kind);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await f.Db.CrawlRuns.ToArrayAsync());
    }

    [SqlFact]
    public async Task ConcurrentPublishesHaveExactlyOneWinnerAndStaleContextCannotOverwriteIt()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db);
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task<int> Publish(int max) { await using var db = new ProblemDbContext(options); try { await Service(db).Save(admin.Id, "graph", new(0, Graph(max)), true, default); return 200; } catch (BusinessException e) { return e.Status; } }
        Assert.Equal(new[]{200,409}, (await Task.WhenAll(Publish(40), Publish(60))).Order().ToArray());
        var pointer = await f.Db.Set<SystemConfigPointer>().SingleAsync();
        await using(var other = new ProblemDbContext(options)) await Service(other).Save(admin.Id, "graph", new(pointer.Revision, Graph(100)), true, default);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Save(admin.Id, "graph", new(pointer.Revision, Graph()), true, default))).Status);
        Assert.Equal(100, (await new EvidencePolicies(f.Db).Read(default)).Graph.MaxPrimaryNodes);
        Assert.Equal(2, await f.Db.Set<SystemConfigRevision>().CountAsync());
    }

    [SqlFact]
    public async Task OnlyActiveAdminCanWriteAndDraftCannotBeRollbackTarget()
    {
        await using var f = await SqlTestDb.CreateAsync(); var member = await Account(f.Db, "Member"); var admin = await Account(f.Db);
        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Save(member.Id, "graph", new(0, Graph()), true, default))).Status);
        var draft = await Service(f.Db).Save(admin.Id, "graph", new(0, Graph()), false, default);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Rollback(admin.Id, "graph", new(0, draft.Revision), default))).Status);
        await f.Db.BusinessUsers.Where(u => u.Id == admin.Id).ExecuteUpdateAsync(p => p.SetProperty(u => u.Disabled, true));
        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Save(admin.Id, "graph", new(0, Graph()), true, default))).Status);
        Assert.Empty(await f.Db.Set<SystemConfigPointer>().ToArrayAsync());
    }
}

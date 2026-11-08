using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class SourceGovernorSqlTests
{
    private static SourceGovernor Governor(ProblemDbContext db)
    {
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options;
        return new(() => new(options));
    }

    [SqlFact]
    public async Task TwoReplicasHaveOneLeaseAndRestartKeepsChallengePause()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var a = Governor(db); var b = Governor(db);
        async Task<SourcePermit?> Acquire(SourceGovernor governor) { try { return await governor.AcquireAsync("facebook", default); } catch (SourceException e) { Assert.Equal("SourceBusy", e.Code); return null; } }
        var winners = await Task.WhenAll(Acquire(a), Acquire(b)); var lease = Assert.Single(winners, x => x != null)!;
        lease.Observe("Challenge"); await lease.DisposeAsync(); await lease.DisposeAsync();
        var restarted = Governor(db);
        var error = await Assert.ThrowsAsync<SourceException>(() => restarted.AcquireAsync("facebook", default));
        Assert.Equal("SourceCoolingDown", error.Code); Assert.True(error.RetryAfterUtc > DateTime.UtcNow.AddMinutes(14));
        var row = (await restarted.ReadAsync(default)).Single(x => x.Source == "facebook");
        Assert.Equal(1, row.ObservedOperations); Assert.Equal(1, row.ChallengeOperations); Assert.Equal("Challenge", row.Reason);
        Assert.Equal(DateTimeKind.Utc, row.NotBeforeUtc!.Value.Kind);
        Assert.Empty(await db.Contents.ToArrayAsync()); Assert.Empty(await db.CrawlRuns.ToArrayAsync());
    }

    [SqlFact]
    public async Task StaleCompletionCannotOverwriteANewLeaseAndSourcesAreIndependent()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; var governor = Governor(db);
        var stale = await governor.AcquireAsync("youtube", default);
        await db.Set<SourceGateState>().Where(x => x.Source == "youtube").ExecuteUpdateAsync(p => p.SetProperty(x => x.LeaseUntilUtc, DateTime.UtcNow.AddMinutes(-1)));
        var current = await Governor(db).AcquireAsync("youtube", default);
        await using (var other = await governor.AcquireAsync("tiktok", default)) { }
        var token = await db.Set<SourceGateState>().AsNoTracking().Where(x => x.Source == "youtube").Select(x => x.LeaseToken).SingleAsync();
        stale.Observe("AccessDenied"); await stale.DisposeAsync();
        var row = await db.Set<SourceGateState>().AsNoTracking().SingleAsync(x => x.Source == "youtube");
        Assert.Equal(token, row.LeaseToken); Assert.Null(row.PauseUntilUtc); Assert.Equal(0, row.ObservedOperations);
        current.Observe("Success"); await current.DisposeAsync();
        row = await db.Set<SourceGateState>().AsNoTracking().SingleAsync(x => x.Source == "youtube");
        Assert.Null(row.LeaseToken); Assert.Equal(1, row.ObservedOperations); Assert.Equal(0, row.DeniedOperations);
    }

    [SqlFact]
    public async Task CancellationWhilePacingDoesNotReserveARequestOrEraseThePause()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        db.Add(new SourceGateState { Source = "facebook", NextAllowedUtc = DateTime.UtcNow.AddSeconds(15) }); await db.SaveChangesAsync();
        using var cancel = new CancellationTokenSource(TimeSpan.FromMilliseconds(250));
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => Governor(db).AcquireAsync("facebook", cancel.Token));
        var row = await db.Set<SourceGateState>().AsNoTracking().SingleAsync();
        Assert.Null(row.LeaseToken); Assert.Equal(0, row.ObservedOperations); Assert.True(row.NextAllowedUtc > DateTime.UtcNow);
    }

    [SqlFact]
    public async Task AdminPolicyDraftPublishRollbackAffectsNewPermitsAndKeepsExistingPause()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var admin = await new AccountService(db, new(db, new())).Register(new(Guid.NewGuid()+"@example.test", "Operator", "collection-policy-123"), default, "Admin");
        var member = await new AccountService(db, new(db, new())).Register(new(Guid.NewGuid()+"@example.test", "Member", "collection-policy-123"), default);
        var service = new SystemConfigService(db, new(db)); var governor = Governor(db);
        Dictionary<string, JsonElement> Values(int cooldown) => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new SourceGovernorPolicy(RateLimitCooldownSeconds:cooldown), Intelligence.Json))!;
        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => service.Save(member.Id, "collection", new(0, Values(120)), true, default))).Status);
        await service.Save(admin.Id, "collection", new(0, Values(120)), false, default);
        Assert.Equal(60, (await SourceGovernor.PolicyAsync(db, default)).RateLimitCooldownSeconds);
        var first = await service.Save(admin.Id, "collection", new(0, Values(120)), true, default);
        await using (var permit = await governor.AcquireAsync("facebook", default)) permit.Observe("RateLimited", DateTime.UtcNow.AddHours(1));
        var pause = (await governor.ReadAsync(default)).Single(x => x.Source == "facebook").NotBeforeUtc;
        var second = await service.Save(admin.Id, "collection", new(first.Revision, Values(30)), true, default);
        Assert.Equal(pause, (await Governor(db).ReadAsync(default)).Single(x => x.Source == "facebook").NotBeforeUtc);
        var rollback = await service.Rollback(admin.Id, "collection", new(second.Revision, first.Revision), default);
        Assert.Equal(120, (await SourceGovernor.PolicyAsync(db, default)).RateLimitCooldownSeconds);
        Assert.Equal(first.Hash, rollback.Hash);
        Assert.Empty(await db.BusinessUsage.ToArrayAsync()); Assert.Empty(await db.CrawlRuns.ToArrayAsync());
    }
}

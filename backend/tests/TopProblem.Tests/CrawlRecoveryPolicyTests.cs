using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class CrawlRecoveryPolicyTests
{
    private static Dictionary<string, JsonElement> Values(int attempts = 2, int minutes = 90, int batch = 7) =>
        JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new { maxAutomaticAttempts = attempts, windowMinutes = minutes, maintenanceBatchSize = batch }))!;
    private static SystemConfigService Service(ProblemDbContext db) => new(db, new(db));
    private static Task<BusinessUser> Account(ProblemDbContext db) => new AccountService(db, new(db, new())).Register(new(Guid.NewGuid()+"@example.test", "Recovery", "recovery-policy-password-123"), default, "Admin");
    private static CrawlRun Run(string key) => new() { IdempotencyKey = key, Source = "hackernews", PostExternalId = "101", MaxRequests = 5, MaxComments = 20 };
    private static async Task<SystemConfigRevision> Publish(ProblemDbContext db, Guid actor, int attempts = 2, int minutes = 90, int batch = 7)
    {
        var revision = await db.Set<SystemConfigPointer>().Where(p => p.Kind == "recovery").Select(p => (int?)p.Revision).SingleOrDefaultAsync() ?? 0;
        return await Service(db).Save(actor, "recovery", new(revision, Values(attempts, minutes, batch)), true, default);
    }

    [Fact]
    public void StrictBoundsTypesAndCanonicalOrdering()
    {
        foreach (var input in new[] { Values(-1), Values(6), Values(minutes:14), Values(minutes:1441), Values(batch:0), Values(batch:51) })
            Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("recovery", input));
        var missing = Values(); missing.Remove("windowMinutes");
        Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("recovery", missing));
        var extra = Values(); extra["secret"] = JsonSerializer.SerializeToElement("no");
        Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("recovery", extra));
        foreach (var invalid in new object[] { "2", 1.5, true }) {
            var wrong = Values(); wrong["maxAutomaticAttempts"] = JsonSerializer.SerializeToElement(invalid);
            Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("recovery", wrong));
        }
        Assert.Equal(SystemConfigService.Normalize("recovery", Values()), SystemConfigService.Normalize("recovery", Values().Reverse().ToDictionary(x=>x.Key,x=>x.Value)));
        Assert.Contains("\"maxAutomaticAttempts\":0", SystemConfigService.Normalize("recovery", Values(0,15,1)));
        SystemConfigService.Normalize("recovery", Values(5,1440,50));
    }

    [SqlFact]
    public async Task DraftPublishRollbackAndNewCyclePinsPolicyWithoutRewritingHistory()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db);
        Assert.Equal(new CrawlRecoveryPolicySnapshot(0,new()), await CrawlRecoveryPolicies.ReadAsync(f.Db, default));
        await Service(f.Db).Save(admin.Id,"recovery",new(0,Values()),false,default);
        Assert.Equal(0,(await CrawlRecoveryPolicies.ReadAsync(f.Db,default)).Revision);
        var first = await Publish(f.Db,admin.Id); var run = Run("new"); f.Db.Add(run); await f.Db.SaveChangesAsync();
        await using(var lease = await CrawlExecutionLease.AcquireAsync(f.Db,run.Id,default)) {
            Assert.NotNull(lease); Assert.Equal(first.Revision,run.RecoveryPolicyRevision); Assert.Equal(2,run.RecoveryMaxAttempts);
            Assert.Equal(90,run.RecoveryWindowMinutes); Assert.InRange(run.RecoveryDeadlineUtc!.Value-DateTime.UtcNow,TimeSpan.FromMinutes(89),TimeSpan.FromMinutes(91));
            await lease.FinishAsync(new CrawlRun { State="Complete" },0);
        }
        var second = await Publish(f.Db,admin.Id,0,15,1);
        var rollback = await Service(f.Db).Rollback(admin.Id,"recovery",new(second.Revision,first.Revision),default);
        Assert.True(rollback.Revision>second.Revision); Assert.Equal(first.Hash,rollback.Hash);
        Assert.Equal(new CrawlRecoveryPolicySnapshot(rollback.Revision,new(2,90,7)),await CrawlRecoveryPolicies.ReadAsync(f.Db,default));
        Assert.Equal(4,await f.Db.Set<SystemConfigRevision>().CountAsync());
        Assert.Single(await f.Db.BusinessAudit.Where(a=>a.Action=="SystemConfigRolledBack").ToArrayAsync());
        var saved=await f.Db.CrawlRuns.AsNoTracking().SingleAsync(); Assert.Equal(first.Revision,saved.RecoveryPolicyRevision);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact]
    public async Task DeferredAndLegacyCyclesKeepOriginalLimitsAndDeadlineAfterPublication()
    {
        await using var f=await SqlTestDb.CreateAsync(); var admin=await Account(f.Db); var first=await Publish(f.Db,admin.Id,2,90);
        var run=Run("pinned");f.Db.Add(run);await f.Db.SaveChangesAsync();
        await using(var lease=await CrawlExecutionLease.AcquireAsync(f.Db,run.Id,default)) {
            Assert.True(await lease!.DeferAsync(run,new SourceException("SourceBusy")));await lease.FinishAsync(run,0);
        }
        var deadline=run.RecoveryDeadlineUtc;await Publish(f.Db,admin.Id,0,15);
        await f.Db.CrawlRuns.Where(r=>r.Id==run.Id).ExecuteUpdateAsync(p=>p.SetProperty(r=>r.NextAttemptUtc,DateTime.UtcNow.AddSeconds(-1)));
        await using(var lease=await CrawlExecutionLease.AcquireAsync(f.Db,run.Id,default)) {
            Assert.NotNull(lease);Assert.Equal(first.Revision,run.RecoveryPolicyRevision);Assert.Equal(2,run.RecoveryMaxAttempts);Assert.Equal(deadline,run.RecoveryDeadlineUtc);
            Assert.True(await lease.DeferAsync(run,new SourceException("SourceBusy")));await lease.FinishAsync(run,0);
        }
        var legacy=Run("legacy");legacy.State="Running";legacy.ExecutionToken=Guid.NewGuid();legacy.ExecutionLeaseUntilUtc=DateTime.UtcNow.AddMinutes(-1);
        legacy.RecoveryDeadlineUtc=DateTime.UtcNow.AddHours(2);var original=legacy.RecoveryDeadlineUtc;f.Db.Add(legacy);await f.Db.SaveChangesAsync();
        await using(var lease=await CrawlExecutionLease.AcquireAsync(f.Db,legacy.Id,default)) {
            Assert.NotNull(lease);Assert.Equal(0,legacy.RecoveryPolicyRevision);Assert.Equal(3,legacy.RecoveryMaxAttempts);Assert.Equal(360,legacy.RecoveryWindowMinutes);
            Assert.Equal(original,legacy.RecoveryDeadlineUtc);Assert.Equal(1,legacy.RecoveryAttempts);await lease.FinishAsync(new CrawlRun {State="Complete"},0);
        }
    }

    [SqlFact]
    public async Task ZeroAllowsInitialWorkButPreventsDeferAndInterruptedShutdownContinuation()
    {
        await using var f=await SqlTestDb.CreateAsync();var admin=await Account(f.Db);await Publish(f.Db,admin.Id,0,15);
        var run=Run("zero");f.Db.Add(run);await f.Db.SaveChangesAsync();
        await using(var lease=await CrawlExecutionLease.AcquireAsync(f.Db,run.Id,default)) {
            Assert.NotNull(lease);await lease.ReserveRequestAsync(default);
            Assert.False(await lease.DeferAsync(run,new SourceException("SourceBusy")));Assert.Equal("CrawlRecoveryLimit",run.ErrorCode);
            await lease.FinishAsync(new CrawlRun {State="Queued"},1);
        }
        var saved=await f.Db.CrawlRuns.AsNoTracking().SingleAsync();Assert.Equal("Failed",saved.State);Assert.Equal("CrawlRecoveryLimit",saved.ErrorCode);Assert.Null(saved.NextAttemptUtc);Assert.Equal(1,saved.RequestCount);
        Assert.Null(await CrawlExecutionLease.AcquireAsync(f.Db,run.Id,default));
    }

    [SqlFact]
    public async Task PinnedAttemptCapAndDeadlinePreventShutdownRescheduling()
    {
        await using var f=await SqlTestDb.CreateAsync();var admin=await Account(f.Db);await Publish(f.Db,admin.Id,1,15);
        var run=Run("cap");f.Db.Add(run);await f.Db.SaveChangesAsync();
        await using(var lease=await CrawlExecutionLease.AcquireAsync(f.Db,run.Id,default)) {
            Assert.True(await lease!.DeferAsync(run,new SourceException("SourceBusy")));await lease.FinishAsync(run,0);
        }
        await f.Db.CrawlRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.NextAttemptUtc,DateTime.UtcNow.AddSeconds(-1)));
        await using(var lease=await CrawlExecutionLease.AcquireAsync(f.Db,run.Id,default)) {
            Assert.NotNull(lease);Assert.Equal(1,run.RecoveryAttempts);await lease.FinishAsync(new CrawlRun {State="Queued",InitialFetched=true},0);
        }
        var saved=await f.Db.CrawlRuns.AsNoTracking().SingleAsync();Assert.Equal("Partial",saved.State);Assert.Equal("CrawlRecoveryLimit",saved.ErrorCode);Assert.Null(saved.NextAttemptUtc);
        var late=Run("deadline");f.Db.Add(late);await f.Db.SaveChangesAsync();
        await using(var lease=await CrawlExecutionLease.AcquireAsync(f.Db,late.Id,default)) {
            await f.Db.CrawlRuns.Where(r=>r.Id==late.Id).ExecuteUpdateAsync(p=>p.SetProperty(r=>r.RecoveryDeadlineUtc,DateTime.UtcNow.AddSeconds(2)));
            await lease!.FinishAsync(new CrawlRun {State="Queued"},0);
        }
        saved=await f.Db.CrawlRuns.AsNoTracking().SingleAsync(r=>r.Id==late.Id);Assert.Equal("CrawlRecoveryDeadline",saved.ErrorCode);Assert.Null(saved.NextAttemptUtc);
    }

    [SqlFact]
    public async Task MaintenanceUsesCurrentBatchBoundAndSnapshotIsExclusiveReadOnlyAndExcludesLive()
    {
        await using var f=await SqlTestDb.CreateAsync();var admin=await Account(f.Db);var revision=await Publish(f.Db,admin.Id,batch:1);
        var now=DateTime.UtcNow;
        CrawlRun Add(string key,string state) {var r=Run(key);r.State=state;r.UpdatedUtc=now.AddMinutes(-3);f.Db.Add(r);return r;}
        Add("queued","Queued");Add("deferred","Queued").NextAttemptUtc=now.AddHours(1);Add("due","Queued").NextAttemptUtc=now.AddMinutes(-1);
        var running=Add("running","Running");running.ExecutionToken=Guid.NewGuid();running.ExecutionLeaseUntilUtc=now.AddHours(1);
        var expired=Add("expired","Running");expired.ExecutionToken=Guid.NewGuid();expired.ExecutionLeaseUntilUtc=now.AddMinutes(-1);
        Add("unknown","Running");Add("partial","Partial");Add("failed","Failed");Add("complete","Complete");Add("cancelled","Cancelled");Add("other","CustomState");
        Add("live:"+Guid.NewGuid(),"Complete").Source="youtube";await f.Db.SaveChangesAsync();
        var before=await f.Db.CrawlRuns.AsNoTracking().OrderBy(r=>r.Id).ToArrayAsync();var snapshot=await CrawlRecoveryPolicies.OperationsAsync(f.Db,default);
        Assert.Equal(revision.Revision,snapshot.PolicyRevision);Assert.Equal(DateTimeKind.Utc,snapshot.AsOfUtc.Kind);Assert.InRange(snapshot.AsOfUtc,now,DateTime.UtcNow.AddSeconds(1));
        var c=snapshot.Totals;Assert.Equal(11,c.Total);Assert.Equal(new RecoveryCounts(11,1,1,1,1,1,1,1,1,1,1,1),c);
        Assert.Equal(c.Total,c.Queued+c.Running+c.Deferred+c.Due+c.ExpiredLease+c.Unconfirmed+c.Partial+c.Failed+c.Complete+c.Cancelled+c.Other);
        Assert.Single(snapshot.Sources);Assert.Equal("hackernews",snapshot.Sources[0].Source);Assert.Equal(c,snapshot.Sources[0].Counts);
        Assert.Equal(JsonSerializer.Serialize(before),JsonSerializer.Serialize(await f.Db.CrawlRuns.AsNoTracking().OrderBy(r=>r.Id).ToArrayAsync()));
        var json=JsonSerializer.Serialize(snapshot,Intelligence.Json);Assert.DoesNotContain("executionToken",json);Assert.DoesNotContain("postExternalId",json);Assert.DoesNotContain("cursor",json);Assert.DoesNotContain("idempotency",json);
        Assert.Single(await CrawlRecovery.DueAsync(f.Db,default));
    }

    [SqlFact]
    public async Task HttpRequiresActiveAdminAndCsrfAndManualResumeCapturesPolicyWithSpentBudgetIntact()
    {
        await using var f=await SqlTestDb.CreateAsync();var jobs=new LiveResearchTests.FakeJobs();
        var run=Run("resume");run.State="Partial";run.CursorJson="committed";run.RequestCount=2;run.ObservedComments=3;run.RecoveryAttempts=3;
        f.Db.Add(run);await f.Db.SaveChangesAsync();
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b=>b.ConfigureServices(s=>{
            s.RemoveAll<IBackgroundJobClient>();s.AddSingleton<IBackgroundJobClient>(jobs);
            s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions {Enabled=true});
        }));
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new Uri("http://localhost")});
        const string path="/api/admin/collection/recovery";
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync(path)).StatusCode);
        await Csrf(client);(await client.PostAsJsonAsync("/api/account/register",new RegisterInput("recovery-policy@example.test","Tester","password-for-test-123"))).EnsureSuccessStatusCode();await Csrf(client);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync("/api/admin/system-config/recovery/publish",new SystemConfigInput(0,Values()))).StatusCode);
        await f.Db.BusinessUsers.ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Role,"Admin"));
        var response=await client.GetAsync(path);response.EnsureSuccessStatusCode();Assert.True(response.Headers.CacheControl!.NoStore);
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/admin/system-config/recovery/publish",new SystemConfigInput(0,Values()))).StatusCode);await Csrf(client);
        var revision=await Publish(f.Db,await f.Db.BusinessUsers.Select(u=>u.Id).SingleAsync(),0,30,2);
        response=await client.PostAsJsonAsync("/api/runs/"+run.Id+"/resume",new ResumeRequest(20,2));Assert.Equal(HttpStatusCode.Conflict,response.StatusCode);
        response=await client.PostAsJsonAsync("/api/runs/"+run.Id+"/resume",new ResumeRequest(20,4));Assert.Equal(HttpStatusCode.Accepted,response.StatusCode);
        var saved=await f.Db.CrawlRuns.AsNoTracking().SingleAsync();Assert.Equal(2,saved.RequestCount);Assert.Equal("committed",saved.CursorJson);Assert.Equal(3,saved.ObservedComments);
        Assert.Equal(revision.Revision,saved.RecoveryPolicyRevision);Assert.Equal(0,saved.RecoveryMaxAttempts);Assert.Equal(30,saved.RecoveryWindowMinutes);Assert.Equal(0,saved.RecoveryAttempts);Assert.Equal(1,jobs.Count);
        Assert.InRange(saved.RecoveryDeadlineUtc!.Value-DateTime.UtcNow,TimeSpan.FromMinutes(29),TimeSpan.FromMinutes(31));
        var groups=(await client.GetFromJsonAsync<JsonElement>("/api/admin/system-config")).GetProperty("groups");Assert.Equal(9,groups.GetArrayLength());
        Assert.Single(groups.EnumerateArray(),g=>g.GetProperty("kind").GetString()=="recovery");
        await f.Db.BusinessUsers.ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Disabled,true));
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync(path)).StatusCode);
    }

    [SqlFact]
    public async Task ActiveCycleIgnoresNewPublicationAndLivePinKeepsLegacyWindow()
    {
        await using var f=await SqlTestDb.CreateAsync();var admin=await Account(f.Db);var original=await Publish(f.Db,admin.Id,2,90);
        var run=Run("active-policy");f.Db.Add(run);await f.Db.SaveChangesAsync();
        await using(var lease=await CrawlExecutionLease.AcquireAsync(f.Db,run.Id,default)) {
            var deadline=run.RecoveryDeadlineUtc;await Publish(f.Db,admin.Id,0,15);
            Assert.True(await lease!.DeferAsync(run,new SourceException("SourceBusy")));
            await lease.FinishAsync(run,0);
            var saved=await f.Db.CrawlRuns.AsNoTracking().SingleAsync();Assert.Equal(original.Revision,saved.RecoveryPolicyRevision);Assert.Equal(2,saved.RecoveryMaxAttempts);Assert.Equal(deadline,saved.RecoveryDeadlineUtc);
        }
        var live=Run("live:"+Guid.NewGuid());var now=await CrawlRecoveryPolicies.NowAsync(f.Db,default);
        await CrawlRecoveryPolicies.PinAsync(f.Db,live,now,default);
        Assert.Equal(0,live.RecoveryPolicyRevision);Assert.Equal(3,live.RecoveryMaxAttempts);Assert.Equal(now.AddHours(6),live.RecoveryDeadlineUtc);
    }

    [SqlFact]
    public async Task EmptySnapshotContainsRealZerosAndDefaultRevisionWithoutWrites()
    {
        await using var f=await SqlTestDb.CreateAsync();var snapshot=await CrawlRecoveryPolicies.OperationsAsync(f.Db,default);
        Assert.Equal(new RecoveryCounts(0,0,0,0,0,0,0,0,0,0,0,0),snapshot.Totals);Assert.Empty(snapshot.Sources);Assert.Equal(0,snapshot.PolicyRevision);
        Assert.Equal(new CrawlRecoveryPolicy(),snapshot.Policy);Assert.Empty(f.Db.ChangeTracker.Entries());
    }

    private static async Task Csrf(HttpClient client) {
        var json=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",json.GetProperty("token").GetString());
    }
}

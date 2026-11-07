using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.DataProtection;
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

public class NotificationTests
{
    private static EmailOptions Options()=>new(){Enabled=true,Host="smtp.example.test",Username="test",Password="never-real",FromAddress="notify@example.test",PublicBaseUrl="https://problem.example.test"};
    private static readonly IDataProtectionProvider Protection=new EphemeralDataProtectionProvider();
    private static EmailPayload Read(EmailNotification n)=>JsonSerializer.Deserialize<EmailPayload>(Protection.CreateProtector("ProblemRadar.EmailPayload.v1").Unprotect(n.ProtectedPayload))!;
    private static async Task<BusinessUser> User(ProblemDbContext db,string role="Member"){
        var u=new BusinessUser{Email=Guid.NewGuid()+"@example.test",Name="Tester",Role=role};db.Add(u);await db.SaveChangesAsync();return u;
    }
    private static async Task Verify(NotificationService s,ProblemDbContext db,BusinessUser u){
        await s.RequestVerificationAsync(u,default);var n=await db.Set<EmailNotification>().OrderByDescending(n=>n.CreatedUtc).FirstAsync();
        var code=Regex.Match(Read(n).Text,@"\b\d{6}\b").Value;await s.VerifyAsync(u,code,default);
    }
    [Fact] public void ConfigurationRequiresTlsAuthenticatedSmtpAndTrustedHttpsBase(){
        var o=Options();Assert.True(o.Ready);o.Security="None";Assert.False(o.Ready);o.Security="StartTls";
        o.PublicBaseUrl="https://user:pass@example.test";Assert.False(o.Ready);o.PublicBaseUrl="http://example.test";Assert.False(o.Ready);
        o.PublicBaseUrl="https://example.test/#evil";Assert.False(o.Ready);o.PublicBaseUrl="https://example.test";o.Password="";Assert.False(o.Ready);
    }
    [SqlFact] public async Task VerificationIsEncryptedBoundedAndPreferencesRequireProof(){
        await using var f=await SqlTestDb.CreateAsync();var u=await User(f.Db);var s=new NotificationService(f.Db,Options(),Protection);
        await Assert.ThrowsAsync<BusinessException>(()=>s.SaveAsync(u,new(true,true,false),default));
        f.Db.ChangeTracker.Clear();await s.RequestVerificationAsync(u,default);
        var n=await f.Db.Set<EmailNotification>().AsNoTracking().SingleAsync();var code=Regex.Match(Read(n).Text,@"\b\d{6}\b").Value;
        Assert.Equal(6,code.Length);Assert.DoesNotContain(code,n.ProtectedPayload);Assert.DoesNotContain(u.Email,n.ProtectedPayload);
        Assert.Equal(429,(await Assert.ThrowsAsync<BusinessException>(()=>s.RequestVerificationAsync(u,default))).Status);
        for(var i=0;i<5;i++)await Assert.ThrowsAsync<BusinessException>(()=>s.VerifyAsync(u,"000000",default));
        await Assert.ThrowsAsync<BusinessException>(()=>s.VerifyAsync(u,code,default));
        Assert.Null((await f.Db.Set<NotificationPreference>().AsNoTracking().SingleAsync()).VerifiedUtc);
        await f.Db.Set<NotificationPreference>().ExecuteUpdateAsync(p=>p.SetProperty(x=>x.VerificationRequestedUtc,DateTime.UtcNow.AddMinutes(-3)));
        f.Db.ChangeTracker.Clear();await Verify(s,f.Db,u);await s.SaveAsync(u,new(true,true,false),default);
        Assert.Equal(403,(await Assert.ThrowsAsync<BusinessException>(()=>s.SaveAsync(u,new(true,true,true),default))).Status);
        var p=await f.Db.Set<NotificationPreference>().AsNoTracking().SingleAsync();Assert.True(p.Research);Assert.NotNull(p.VerifiedUtc);
    }
    [SqlFact] public async Task PlannerDeduplicatesPaidQuotaAndResearchButIgnoresCachedAndForeignAnswers(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var u=await User(db);var options=Options();var s=new NotificationService(db,options,Protection);
        await Verify(s,db,u);await s.SaveAsync(u,new(true,true,false),default);var now=DateTime.UtcNow;
        await db.Set<NotificationPreference>().ExecuteUpdateAsync(p=>p.SetProperty(x=>x.EnabledSinceUtc,now.AddDays(-1)));db.ChangeTracker.Clear();
        var plan=new BusinessPlan{Name="Founder",PriceVnd=399000,SearchLimit=5};db.Add(plan);
        var order=new BusinessOrder{UserId=u.Id,PlanId=plan.Id,Code="PRTEST",PlanName="Founder",State="Paid",PaidUtc=now,StartsUtc=now.AddDays(-28),EndsUtc=now.AddDays(2),SearchLimit=5,AmountVnd=399000};db.Add(order);
        db.AddRange(Enumerable.Range(0,4).Select(_=>new BusinessUsage{UserId=u.Id,OrderId=order.Id,PeriodStartUtc=order.StartsUtc!.Value}));
        db.ResearchAnswerRuns.Add(new(){OwnerKey=u.Id.ToString("N"),RequestKey="real",RequestHash="hash",State="Complete"});
        db.ResearchAnswerRuns.Add(new(){OwnerKey=u.Id.ToString("N"),RequestKey="cache",RequestHash="hash",State="Complete",CachedFromId=Guid.NewGuid()});
        db.ResearchAnswerRuns.Add(new(){OwnerKey=Guid.NewGuid().ToString("N"),RequestKey="foreign",RequestHash="hash",State="Complete"});
        await db.SaveChangesAsync();var planner=new NotificationPlanner(db,s,new(db,new(){FreeSearchLimit=5}),options);
        await planner.ScanAsync(u.Id,default);await planner.ScanAsync(u.Id,default);
        var rows=await db.Set<EmailNotification>().Where(n=>n.Category!="Verification").ToArrayAsync();Assert.Equal(4,rows.Length);
        Assert.Single(rows,n=>n.Category=="Research");Assert.Contains(rows,n=>n.EventKey=="paid:"+order.Id);Assert.Contains(rows,n=>n.EventKey=="expires:"+order.Id);
        Assert.All(rows,n=>Assert.DoesNotContain("<script",Read(n).Html));
    }
    [SqlFact] public async Task PlannerAdvancesPastAlreadyNotifiedBatch(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var u=await User(db);var s=new NotificationService(db,Options(),Protection);
        await Verify(s,db,u);await s.SaveAsync(u,new(false,true,false),default);
        for(var i=0;i<33;i++)db.ResearchAnswerRuns.Add(new(){OwnerKey=u.Id.ToString("N"),RequestKey="r"+i,RequestHash="hash",State="Complete"});await db.SaveChangesAsync();
        var planner=new NotificationPlanner(db,s,new(db,new()),Options());await planner.ScanAsync(u.Id,default);await planner.ScanAsync(u.Id,default);
        Assert.Equal(33,await db.Set<EmailNotification>().CountAsync(n=>n.Category=="Research"));
    }
    [SqlFact] public async Task DispatchLeaseSendsOnceAndRemovesSensitivePayload(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var u=await User(db);var s=new NotificationService(db,Options(),Protection);
        await s.RequestVerificationAsync(u,default);var n=await db.Set<EmailNotification>().AsNoTracking().SingleAsync();
        var entered=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);var gate=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var transport=new FakeTransport{Before=async()=>{entered.SetResult();await gate.Task;}};
        var first=new EmailDispatcher(db,s,transport,Options()).DeliverAsync(n.Id,default);await entered.Task.WaitAsync(TimeSpan.FromSeconds(10));
        try{
            await using var other=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options);
            Assert.False(await new EmailDispatcher(other,new(other,Options(),Protection),transport,Options()).DeliverAsync(n.Id,default));
        }finally{gate.SetResult();}
        Assert.True(await first);Assert.Equal(1,transport.Count);
        var row=await db.Set<EmailNotification>().AsNoTracking().SingleAsync();Assert.Equal("Sent",row.State);Assert.Equal("",row.ProtectedPayload);Assert.NotNull(row.SentUtc);
    }
    [SqlFact] public async Task RetryOnlySafeFailuresAndRespectOptOut(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var u=await User(db);var s=new NotificationService(db,Options(),Protection);
        await s.RequestVerificationAsync(u,default);var n=await db.Set<EmailNotification>().AsNoTracking().SingleAsync();var transport=new FakeTransport{Failure=new("SmtpConnectionFailed",true)};
        var dispatcher=new EmailDispatcher(db,s,transport,Options());Assert.False(await dispatcher.DeliverAsync(n.Id,default));
        var row=await db.Set<EmailNotification>().AsNoTracking().SingleAsync();Assert.Equal("Pending",row.State);Assert.True(row.NextAttemptUtc>DateTime.UtcNow.AddMinutes(1));
        await db.Set<EmailNotification>().ExecuteUpdateAsync(p=>p.SetProperty(x=>x.NextAttemptUtc,DateTime.UtcNow.AddMinutes(-1)));
        transport.Failure=new("SmtpAcceptanceUnknown",false);Assert.False(await dispatcher.DeliverAsync(n.Id,default));
        row=await db.Set<EmailNotification>().AsNoTracking().SingleAsync();Assert.Equal("Unknown",row.State);Assert.False(await dispatcher.DeliverAsync(n.Id,default));Assert.Equal(2,transport.Count);
        db.ChangeTracker.Clear();await db.Set<NotificationPreference>().ExecuteUpdateAsync(p=>p.SetProperty(x=>x.VerificationRequestedUtc,DateTime.UtcNow.AddMinutes(-3)));
        await Verify(s,db,u);await s.SaveAsync(u,new(false,true,false),default);
        db.ResearchAnswerRuns.Add(new(){OwnerKey=u.Id.ToString("N"),RequestKey="one",RequestHash="h",State="Complete"});await db.SaveChangesAsync();
        await new NotificationPlanner(db,s,new(db,new()),Options()).ScanAsync(u.Id,default);
        var research=await db.Set<EmailNotification>().AsNoTracking().SingleAsync(x=>x.Category=="Research");await s.SaveAsync(u,new(false,false,false),default);
        Assert.False(await dispatcher.DeliverAsync(research.Id,default));Assert.Equal(2,transport.Count);
        Assert.Equal("Cancelled",(await db.Set<EmailNotification>().AsNoTracking().SingleAsync(x=>x.Id==research.Id)).State);
    }
    [SqlFact] public async Task DisabledServiceNeverCallsTransportAndAccountHistoryIsIsolated(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var u=await User(db);var transport=new FakeTransport();var off=Options();off.Enabled=false;
        var s=new NotificationService(db,off,Protection);Assert.Equal(503,(await Assert.ThrowsAsync<BusinessException>(()=>s.RequestVerificationAsync(u,default))).Status);
        Assert.False(await new EmailDispatcher(db,s,transport,off).DeliverAsync(Guid.NewGuid(),default));Assert.Equal(0,transport.Count);
        await using var factory=new ApiTestFactory(db.Database.GetConnectionString()!).WithWebHostBuilder(b=>{
            b.UseEnvironment("Development");b.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{
                ["ConnectionStrings:TopProblem"]=db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            b.ConfigureServices(s=>{
                s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(db.Database.GetConnectionString()));s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true});
                s.RemoveAll<EmailOptions>();s.AddSingleton(off);s.RemoveAll<IEmailTransport>();s.AddSingleton<IEmailTransport>(transport);
            });
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new("http://localhost")});
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/account/notifications")).StatusCode);
        await Csrf(client);(await client.PostAsJsonAsync("/api/account/register",new RegisterInput("notifications@example.test","Tester","password-for-test-123"))).EnsureSuccessStatusCode();await Csrf(client);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync("/api/admin/notifications")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync("/api/admin/business/economics",new UnitEconomicsInput(149000,30))).StatusCode);
        var prefs=await client.GetFromJsonAsync<JsonElement>("/api/account/notifications");Assert.False(prefs.GetProperty("available").GetBoolean());
        db.Add(new EmailNotification{UserId=u.Id,Subject="foreign private subject",EventKey="foreign"});await db.SaveChangesAsync();
        Assert.Equal("[]",await client.GetStringAsync("/api/account/notifications/history"));
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");Assert.Equal(HttpStatusCode.BadRequest,(await client.PutAsJsonAsync("/api/account/notifications",new NotificationChoices(false,false,false))).StatusCode);
        await Csrf(client);Assert.Equal(HttpStatusCode.ServiceUnavailable,(await client.PostAsJsonAsync("/api/account/notifications/verify/request",new{})).StatusCode);
        await db.BusinessUsers.Where(x=>x.Email=="notifications@example.test").ExecuteUpdateAsync(p=>p.SetProperty(x=>x.Role,"Admin"));
        var health=await client.GetFromJsonAsync<JsonElement>("/api/admin/business/health");Assert.Equal(JsonValueKind.Null,health.GetProperty("measuredCostVnd").ValueKind);
        Assert.Equal(HttpStatusCode.OK,(await client.PostAsJsonAsync("/api/admin/business/economics",new UnitEconomicsInput(149000,30))).StatusCode);
    }
    [SqlFact] public async Task DailyDigestUsesVietnamCalendarAndDoesNotNotifyBeforeEight(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var u=await User(db,"Admin");var s=new NotificationService(db,Options(),Protection);
        await Verify(s,db,u);await s.SaveAsync(u,new(false,false,true),default);
        var midnight=new DateTime(2026,10,11,0,0,0,DateTimeKind.Utc);
        await db.Set<NotificationPreference>().ExecuteUpdateAsync(p=>p.SetProperty(x=>x.EnabledSinceUtc,midnight.AddDays(-3)));db.ChangeTracker.Clear();
        var clock=new TestClock{Now=new(midnight.AddMinutes(59))};var planner=new NotificationPlanner(db,s,new(db,new()),Options(),clock);
        await planner.ScanAsync(u.Id,default);Assert.False(await db.Set<EmailNotification>().AnyAsync(n=>n.Category=="CollectionDigest"));
        clock.Now=new(midnight.AddHours(1));await planner.ScanAsync(u.Id,default);await planner.ScanAsync(u.Id,default);
        var digest=await db.Set<EmailNotification>().AsNoTracking().SingleAsync(n=>n.Category=="CollectionDigest");
        Assert.Equal("digest:20261011",digest.EventKey);Assert.Contains("10/10/2026 (UTC+7)",Read(digest).Text);
        Assert.Contains("không phải số bài tải thành công",Read(digest).Text);
        clock.Now=new(midnight.AddDays(1).AddHours(1));await planner.ScanAsync(u.Id,default);
        Assert.Equal(2,await db.Set<EmailNotification>().CountAsync(n=>n.Category=="CollectionDigest"));
    }
    private sealed class TestClock:TimeProvider { public DateTimeOffset Now;public override DateTimeOffset GetUtcNow()=>Now; }
    private static async Task Csrf(HttpClient c){var json=await c.GetFromJsonAsync<JsonElement>("/api/account/csrf");c.DefaultRequestHeaders.Remove("X-CSRF-Token");c.DefaultRequestHeaders.Add("X-CSRF-Token",json.GetProperty("token").GetString());}
    private sealed class FakeTransport:IEmailTransport{
        public int Count;public EmailDeliveryException? Failure;public Func<Task>? Before;
        public async Task SendAsync(Guid id,string subject,EmailPayload payload,CancellationToken ct){Count++;if(Before!=null)await Before();if(Failure!=null)throw Failure;}
    }
}

public class BusinessEconomicsTests
{
    [Fact] public void DiscountsAndFullUtilizationExposeUnprofitablePlans(){
        var r=BusinessInsights.Calculate(new(149000,30,20,100,500,2,10000,70));
        Assert.Equal(119200,r.NetRevenueVnd);Assert.Equal(27384,r.VariableCostVnd);Assert.Equal(91816,r.ContributionVnd);Assert.Equal(77.03m,r.MarginPercent);Assert.Equal(779.2m,r.MaximumCostPerCreditVnd);Assert.True(r.MeetsTarget);
        var loss=BusinessInsights.Calculate(new(999000,300,40,100,3000,2,50000,70));Assert.True(loss.ContributionVnd<0);Assert.False(loss.MeetsTarget);
        Assert.Throws<ArgumentException>(()=>BusinessInsights.Calculate(new(1000,1,UtilizationPercent:0)));
        Assert.Throws<ArgumentException>(()=>BusinessInsights.Calculate(new(149000,30,DiscountPercent:100)));
    }
}

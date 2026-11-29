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
public sealed class BusinessTests
{
    private static BusinessOptions Options()=>new(){CheckoutEnabled=true,BankName="Test Bank",BankAccount="12345",BankAccountName="TEST",SePayWebhookKey=new string('k',40),FreeSearchLimit=2};
    private static async Task<(BusinessService service,BusinessUser user,BusinessPlan plan)> Seed(ProblemDbContext db)
    {
        var service=new BusinessService(db,Options());var user=await new AccountService(db,service).Register(new("member@example.test","Member","long-test-password-123"),default);
        var plan=new BusinessPlan{Name="Research",Description="Test",PriceVnd=99000,DurationDays=30,SearchLimit=3,Published=true};db.BusinessPlans.Add(plan);await db.SaveChangesAsync();return(service,user,plan);
    }
    private static SePayEvent Event(BusinessOrder order,long id=101)=>new(id,"12345","in",order.AmountVnd,order.Code,null,"FT"+id);
    [Fact] public void WebhookAuthenticationAndRoutePermissionsAreFailClosed()
    {
        var key=new string('k',40);Assert.True(BusinessService.CheckWebhookKey("Apikey "+key,key));Assert.False(BusinessService.CheckWebhookKey("Bearer "+key,key));Assert.False(BusinessService.CheckWebhookKey("Apikey ",""));
        Assert.False(BusinessAccess.MemberRoute("POST","/api/threads/hackernews:t3_1/analyses"));Assert.False(BusinessAccess.MemberRoute("GET","/api/admin/users"));
        Assert.False(BusinessAccess.MemberRoute("POST","/api/collection/schedules"));Assert.False(BusinessAccess.MemberRoute("GET","/api/runs"));
        Assert.True(BusinessAccess.MemberRoute("POST","/api/discovery/search"));Assert.True(BusinessAccess.MemberRoute("GET","/api/threads/hackernews:t3_1/intelligence"));
    }
    [SqlFact] public async Task PaymentIsAtomicIdempotentAndSnapshotsCommercialTerms()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var(s,u,p)=await Seed(db);
        var order=await s.CreateOrder(u.Id,p.Id,default);Assert.Equal(order.Id,(await s.CreateOrder(u.Id,p.Id,default)).Id);
        p.PriceVnd=500000;p.SearchLimit=50;await db.SaveChangesAsync();
        Assert.Equal("Applied",await s.Receive(Event(order),default));var end=order.EndsUtc;
        Assert.Equal("Duplicate",await s.Receive(Event(order),default));Assert.Equal(end,order.EndsUtc);
        var entitlement=await s.Entitlements(u.Id,default);Assert.Equal(3,entitlement.Limit);Assert.Equal(99000,order.AmountVnd);
        Assert.Single(await db.BusinessPayments.ToArrayAsync());Assert.Single(await db.BusinessAudit.Where(x=>x.Action=="PaymentApplied").ToArrayAsync());
        var renewal=await s.CreateOrder(u.Id,p.Id,default);await s.Receive(Event(renewal,102),default);
        Assert.Equal(end,renewal.StartsUtc);Assert.Equal(end!.Value.AddDays(30),renewal.EndsUtc);Assert.Equal(3,(await s.Entitlements(u.Id,default)).Limit);
    }
    [SqlFact] public async Task WrongAmountWrongAccountOutgoingAndExpiredNeverGrantAccess()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var(s,u,p)=await Seed(db);var order=await s.CreateOrder(u.Id,p.Id,default);
        Assert.Equal("Review",await s.Receive(Event(order) with{TransferAmount=1},default));
        Assert.Equal("Review",await s.Receive(Event(order,102) with{AccountNumber="wrong"},default));
        Assert.Equal("Review",await s.Receive(Event(order,103) with{TransferType="out"},default));
        Assert.Equal("Review",await s.Receive(Event(order,104) with{Content=order.Code+" PR0123456789"},default));
        order.ExpiresUtc=DateTime.UtcNow.AddMinutes(-1);await db.SaveChangesAsync();Assert.Equal("Review",await s.Receive(Event(order,105),default));
        Assert.Equal("Pending",order.State);Assert.Null(order.PaidUtc);Assert.Null((await s.Entitlements(u.Id,default)).OrderId);
        Assert.Equal(5,await db.BusinessPayments.CountAsync(x=>x.State=="Review"));
    }
    [SqlFact] public async Task CancelAndDisableProtectPurchasesAndRevocationRemovesAccess()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var(s,u,p)=await Seed(db);var order=await s.CreateOrder(u.Id,p.Id,default);
        await s.Cancel(u.Id,order.Id,default);Assert.Equal("Review",await s.Receive(Event(order),default));
        var next=await s.CreateOrder(u.Id,p.Id,default);u.Disabled=true;await db.SaveChangesAsync();Assert.Equal("Review",await s.Receive(Event(next,102),default));
        u.Disabled=false;await db.SaveChangesAsync();Assert.Equal("Applied",await s.Receive(Event(next,103),default));
        await s.Revoke(Guid.NewGuid(),next.Id,"Access revoked by support; refund handled outside system",default);Assert.Null((await s.Entitlements(u.Id,default)).OrderId);Assert.NotNull(next.PaidUtc);
    }
    [SqlFact] public async Task UsageLimitsAndRefundsAreEnforcedFromStoredPurchases()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var(s,u,p)=await Seed(db);
        var first=await s.ReserveSearch(u.Id,default);await s.ReserveSearch(u.Id,default);Assert.Equal(402,(await Assert.ThrowsAsync<BusinessException>(()=>s.ReserveSearch(u.Id,default))).Status);
        await s.RefundSearch(first);await s.RefundSearch(first);await s.ReserveSearch(u.Id,default);Assert.Equal(2,(await s.Entitlements(u.Id,default)).Used);
        var order=await s.CreateOrder(u.Id,p.Id,default);await s.Receive(Event(order),default);Assert.Equal(0,(await s.Entitlements(u.Id,default)).Used);
        await s.ReserveSearch(u.Id,default);order.EndsUtc=DateTime.UtcNow.AddSeconds(-1);await db.SaveChangesAsync();Assert.Null((await s.Entitlements(u.Id,default)).OrderId);Assert.Equal(2,(await s.Entitlements(u.Id,default)).Used);
    }
    [SqlFact] public async Task LoginLockoutPasswordStampAndSingleUseRecovery()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var(s,u,p)=await Seed(db);var accounts=new AccountService(db,s);
        for(var i=0;i<5;i++)await Assert.ThrowsAsync<BusinessException>(()=>accounts.Login(new(u.Email,"wrong password"),default));
        await Assert.ThrowsAsync<BusinessException>(()=>accounts.Login(new(u.Email,"long-test-password-123"),default));
        Assert.True(u.LockedUntilUtc>DateTime.UtcNow);var stamp=u.SecurityStamp;var token=await accounts.IssueReset(Guid.NewGuid(),u.Id,default);
        Assert.NotEqual(token,u.ResetHash);await accounts.Reset(new(u.Email,token,"replacement-password-456"),default);Assert.NotEqual(stamp,u.SecurityStamp);
        await Assert.ThrowsAsync<BusinessException>(()=>accounts.Reset(new(u.Email,token,"replacement-password-789"),default));
        Assert.Equal(u.Id,(await accounts.Login(new(u.Email,"replacement-password-456"),default)).Id);
    }
    [SqlFact] public async Task MemberCatalogExcludesLegacyAndDemoEvenForDirectQueries()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;
        db.Contents.AddRange(new Content{Id="fixture:t3_private",ExternalId="t3_private",Source="fixture",ExpiresUtc=DateTime.UtcNow.AddDays(1)},new Content{Id="hackernews:t3_1",ExternalId="t3_1",Source="hackernews",ExpiresUtc=DateTime.UtcNow.AddDays(1)});await db.SaveChangesAsync();
        db.PublicCatalogOnly=true;Assert.Single(await db.Contents.ToArrayAsync());Assert.Single(await db.Contents.FromSqlRaw("SELECT * FROM Contents").ToArrayAsync());
        db.PublicCatalogOnly=false;Assert.Equal(2,await db.Contents.CountAsync());
    }
    [SqlFact] public async Task HttpCookieCsrfAdminAndOrderIsolationAreEnforced()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var(s,u,p)=await Seed(fixture.Db);
        var own=await s.CreateOrder(u.Id,p.Id,default);
        await using var factory=new ApiTestFactory(fixture.Db.Database.GetConnectionString()!).WithWebHostBuilder(b=>
        {b.UseEnvironment("Development");b.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{
            ["ConnectionStrings:TopProblem"]=fixture.Db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",
            ["Business:Enabled"]="true",["Business:CheckoutEnabled"]="false",["Intelligence:Enabled"]="false",["Security:ApiKey"]="test-workspace-key",
            ["Logging:LogLevel:Default"]="Warning"}));
            b.ConfigureServices(services=>{
                services.RemoveAll<DbContextOptions<ProblemDbContext>>();services.RemoveAll<ProblemDbContext>();
                services.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                services.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(fixture.Db.Database.GetConnectionString()));
                services.RemoveAll<BusinessOptions>();services.AddSingleton(Options());
            });});
        using var client=factory.CreateClient(new(){HandleCookies=true,AllowAutoRedirect=false,BaseAddress=new Uri("http://localhost")});
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/admin/users")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/billing/subscription")).StatusCode);
        client.DefaultRequestHeaders.Add("X-Api-Key","test-workspace-key");Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/search")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/account/login",new LoginInput(u.Email,"long-test-password-123"))).StatusCode);
        await Csrf(client);var login=await client.PostAsJsonAsync("/api/account/register",new RegisterInput("other@example.test","Other","other-long-password-123"));Assert.Equal(HttpStatusCode.OK,login.StatusCode);
        await Csrf(client);Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync("/api/admin/users")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/discovery/search",new{q=new string('x',1000)})).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync("/api/collection/schedules",new ScheduleRequest("Not admin"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await client.GetAsync("/api/billing/orders/"+own.Id)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await client.PostAsJsonAsync("/api/billing/orders/"+own.Id+"/cancel",new{})).StatusCode);
        Assert.Equal(HttpStatusCode.OK,(await client.GetAsync("/api/billing/orders")).StatusCode);
        var beforePurchase=await client.GetFromJsonAsync<SubscriptionOverview>("/api/billing/subscription");
        Assert.Null(beforePurchase!.PendingOrder);Assert.Null(beforePurchase.ReservedPlanId);Assert.Empty(beforePurchase.Upcoming);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync("/api/admin/payments/101/preview?orderCode="+own.Code)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync("/api/admin/payments/101/apply",new ReconcileInput(own.Code,"Member must never grant access"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync($"/api/admin/users/{u.Id}/usage")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync($"/api/admin/users/{u.Id}/grant-plan",new AdminPlanGrant(Guid.NewGuid(),p.Id,"Requested by member"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync($"/api/admin/orders/{own.Id}/complete",new AdminPaymentConfirmation("FT-TEST","Requested by member"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync($"/api/admin/orders/{own.Id}/cancel",new NoteInput("Requested by member"))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.PostAsJsonAsync("/api/billing/sepay/webhook",Event(own))).StatusCode);
        client.DefaultRequestHeaders.Add("Authorization","Apikey "+Options().SePayWebhookKey);
        var payment=await client.PostAsJsonAsync("/api/billing/sepay/webhook",Event(own));Assert.Equal(HttpStatusCode.OK,payment.StatusCode);
        Assert.True((await payment.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("success").GetBoolean());
        Assert.Equal(HttpStatusCode.OK,(await client.PostAsJsonAsync("/api/billing/sepay/webhook",Event(own))).StatusCode);
        Assert.Single(await fixture.Db.BusinessPayments.ToArrayAsync());client.DefaultRequestHeaders.Remove("Authorization");
        // Full customer purchase -> authorized webhook -> account entitlement, without real money.
        var checkout=await client.PostAsJsonAsync("/api/billing/orders",new OrderInput(p.Id));Assert.Equal(HttpStatusCode.OK,checkout.StatusCode);
        var checkoutJson=await checkout.Content.ReadFromJsonAsync<JsonElement>();var checkoutId=checkoutJson.GetProperty("order").GetProperty("id").GetGuid();
        var customerOrder=await fixture.Db.BusinessOrders.SingleAsync(x=>x.Id==checkoutId);
        client.DefaultRequestHeaders.Add("Authorization","Apikey "+Options().SePayWebhookKey);
        Assert.Equal(HttpStatusCode.OK,(await client.PostAsJsonAsync("/api/billing/sepay/webhook",Event(customerOrder,202))).StatusCode);
        client.DefaultRequestHeaders.Remove("Authorization");
        var me=await client.GetFromJsonAsync<JsonElement>("/api/account/me");Assert.Equal(customerOrder.Id,me.GetProperty("entitlement").GetProperty("orderId").GetGuid());
        var subscription=await client.GetFromJsonAsync<SubscriptionOverview>("/api/billing/subscription");
        Assert.Equal(customerOrder.Id,subscription!.Current.OrderId);Assert.Equal(3,subscription.Remaining);
        var newUser=await fixture.Db.BusinessUsers.SingleAsync(x=>x.Email=="other@example.test");newUser.Disabled=true;await fixture.Db.SaveChangesAsync();
        Assert.Equal(0,await fixture.Db.BusinessUsage.CountAsync(x=>x.UserId==newUser.Id&&!x.Refunded));
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/billing/orders")).StatusCode);
    }
    [SqlFact] public async Task AdminCanCompleteCancelAndGrantWithoutDuplicatingPaymentOrPeriods()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var (service, user, plan) = await Seed(db);
        var actor = Guid.NewGuid();
        const string note = "Confirmed against bank statement";
        var paid = await service.CreateOrder(user.Id, plan.Id, default);
        await service.ResolvePendingOrder(actor, paid.Id, note, "EXT-1", default);
        await service.ResolvePendingOrder(actor, paid.Id, note, "ext-1", default);
        Assert.Equal("Paid", paid.State);
        Assert.Equal(paid.Id, (await service.Entitlements(user.Id, default)).OrderId);

        await service.ReserveSearch(user.Id, default);
        var usage = JsonSerializer.SerializeToElement(await new BillingQueries(db).Usage(user.Id, 1, default), Intelligence.Json);
        Assert.Equal(1, usage.GetProperty("total").GetInt32());
        Assert.Equal(plan.Name, usage.GetProperty("items")[0].GetProperty("planName").GetString());

        var pending = await service.CreateOrder(user.Id, plan.Id, default);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() =>
            service.ResolvePendingOrder(actor, pending.Id, note, "EXT-1", default))).Status);
        Assert.Equal("Review", await service.Receive(Event(pending, 333) with { ReferenceCode = "EXT-1" }, default));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() =>
            service.Reconcile(actor, 333, pending.Code, note, default))).Status);

        var upgrade = new BusinessPlan { Name = "Business Pro", PriceVnd = 299000, SearchLimit = 200, Published = true };
        db.Add(upgrade);
        await db.SaveChangesAsync();
        var grant = new AdminPlanGrant(Guid.NewGuid(), upgrade.Id, "Service upgrade approved by support");
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.GrantPlan(actor, user.Id, grant, default))).Status);

        await service.ResolvePendingOrder(actor, pending.Id, "Customer requested cancellation", null, default);
        Assert.Equal("Cancelled", pending.State);
        Assert.Null(pending.PaidUtc);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() =>
            service.ResolvePendingOrder(actor, pending.Id, note, "EXT-2", default))).Status);
        var granted = await service.GrantPlan(actor, user.Id, grant, default);
        Assert.Equal(granted.Id, (await service.GrantPlan(actor, user.Id, grant, default)).Id);
        Assert.Equal(paid.EndsUtc, granted.StartsUtc);
        Assert.Equal(0, granted.AmountVnd);
        Assert.Equal(upgrade.SearchLimit, granted.SearchLimit);
        Assert.Single(await db.BusinessAudit.Where(a => a.Action == "AdminOrderCompleted" && a.ActorId == actor).ToListAsync());
        Assert.Single(await db.BusinessAudit.Where(a => a.Action == "AdminOrderCancelled" && a.ActorId == actor).ToListAsync());
        Assert.Single(await db.BusinessAudit.Where(a => a.Action == "AdminPlanGranted" && a.ActorId == actor).ToListAsync());
    }

    [SqlFact] public async Task ConcurrentSearchesCannotOverspendTheLastCredit()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var(s,u,p)=await Seed(fixture.Db);await s.ReserveSearch(u.Id,default);
        async Task<bool> Reserve(){await using var db=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(fixture.Db.Database.GetConnectionString()).Options);
            try{await new BusinessService(db,Options()).ReserveSearch(u.Id,default);return true;}catch(BusinessException e)when(e.Status==402){return false;}}
        var results=await Task.WhenAll(Reserve(),Reserve(),Reserve());Assert.Single(results,x=>x);Assert.Equal(2,await fixture.Db.BusinessUsage.CountAsync(x=>!x.Refunded));
    }
    [SqlFact] public async Task SubscriptionSeparatesCurrentQuotaFromPrepaidRenewalsAndOtherUsers()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var(s,u,p)=await Seed(db);
        var current=await s.CreateOrder(u.Id,p.Id,default);await s.Receive(Event(current),default);
        var refunded=await s.ReserveSearch(u.Id,default);await s.ReserveSearch(u.Id,default);await s.RefundSearch(refunded);
        p.SearchLimit=100;await db.SaveChangesAsync();var renewal=await s.CreateOrder(u.Id,p.Id,default);await s.Receive(Event(renewal,102),default);
        var pending=await s.CreateOrder(u.Id,p.Id,default);
        var other=await new AccountService(db,s).Register(new("private@example.test","Private","other-long-password-123"),default);
        var otherOrder=await s.CreateOrder(other.Id,p.Id,default);await s.Receive(Event(otherOrder,103),default);
        var view=await s.Subscription(u.Id,default);
        Assert.Equal(3,view.Current.Limit);Assert.Equal(1,view.Current.Used);Assert.Equal(2,view.Remaining);
        Assert.Equal(current.Id,view.Current.OrderId);Assert.Equal(p.Id,view.ReservedPlanId);Assert.Equal(renewal.EndsUtc,view.PaidUntilUtc);
        Assert.Equal(1,view.UpcomingCount);Assert.Equal(renewal.Id,Assert.Single(view.Upcoming).Id);Assert.Equal(100,view.Upcoming[0].SearchLimit);
        Assert.Equal(current.EndsUtc,view.Upcoming[0].StartsUtc);Assert.Equal(pending.Id,view.PendingOrder!.Id);
        await s.Cancel(u.Id,pending.Id,default);Assert.Null((await s.Subscription(u.Id,default)).PendingOrder);
    }
    [SqlFact] public async Task SubscriptionExcludesRevokedExpiredOrdersAndPreservesFreeUsage()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var(s,u,p)=await Seed(db);
        await s.ReserveSearch(u.Id,default);await s.ReserveSearch(u.Id,default);
        var expired=await s.CreateOrder(u.Id,p.Id,default);expired.ExpiresUtc=DateTime.UtcNow.AddMinutes(-1);await db.SaveChangesAsync();
        var active=await s.CreateOrder(u.Id,p.Id,default);await s.Receive(Event(active),default);
        await s.Revoke(Guid.NewGuid(),active.Id,"Test revocation without any refund",default);
        var view=await s.Subscription(u.Id,default);
        Assert.Null(view.Current.OrderId);Assert.Equal(2,view.Current.Used);Assert.Equal(0,view.Remaining);
        Assert.Null(view.ReservedPlanId);Assert.Null(view.PaidUntilUtc);Assert.Null(view.PendingOrder);Assert.Empty(view.Upcoming);
        var zero=new BusinessService(db,new BusinessOptions{FreeSearchLimit=0});Assert.Equal(0,(await zero.Subscription(u.Id,default)).Remaining);
    }
    private static async Task Csrf(HttpClient client)
    {var json=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",json.GetProperty("token").GetString());}
}

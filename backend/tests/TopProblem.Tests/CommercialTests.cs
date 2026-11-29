using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class CommercialTests
{
    private static BusinessOptions Options()=>new(){CheckoutEnabled=true,BankName="Test",BankAccount="12345",BankAccountName="TEST",SePayWebhookKey=new string('k',40)};
    private static async Task<(BusinessUser User,BusinessPlan Plan,BusinessDiscount Discount)> Seed(ProblemDbContext db)
    {
        var u=new BusinessUser{Email="owner@test.example",Name="Owner"};
        var p=new BusinessPlan{Name="Founder",PriceVnd=399000,SearchLimit=100,Published=true};
        var d=new BusinessDiscount{Code="LAUNCH20",Name="Launch",Percent=20,MaxRedemptions=100,StartsUtc=DateTime.UtcNow.AddDays(-1),EndsUtc=DateTime.UtcNow.AddDays(2),Enabled=true};
        db.AddRange(u,p,d);await db.SaveChangesAsync();return(u,p,d);
    }
    private static SePayEvent Payment(BusinessOrder o,long id=1)=>new(id,"12345","in",o.AmountVnd,o.Code,null,"test");

    [SqlFact]
    public async Task DiscountSnapshotsPriceAndWebhookUsesFinalAmountWithoutReducingQuota()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var(u,p,d)=await Seed(db);var s=new BusinessService(db,Options());
        var order=await s.CreateOrder(u.Id,p.Id,default," launch20 ");
        Assert.Equal(399000,order.ListPriceVnd);Assert.Equal(79800,order.DiscountVnd);Assert.Equal(319200,order.AmountVnd);Assert.Equal(100,order.SearchLimit);
        Assert.Equal(order.Id,(await s.CreateOrder(u.Id,p.Id,default,"LAUNCH20")).Id);
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>s.CreateOrder(u.Id,p.Id,default))).Status);
        p.PriceVnd=500000;d.Enabled=false;await db.SaveChangesAsync();
        Assert.Equal("Review",await s.Receive(Payment(order) with{TransferAmount=399000},default));
        Assert.Equal("Applied",await s.Receive(Payment(order,2),default));Assert.Equal("Duplicate",await s.Receive(Payment(order,2),default));
        Assert.Equal(100,(await s.Entitlements(u.Id,default)).Limit);Assert.Equal(319200,order.AmountVnd);
    }

    [SqlFact]
    public async Task ReadOnlyQuoteDoesNotReserveButCancelledAndExpiredOrdersReleaseCapacity()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var(u,p,d)=await Seed(db);d.MaxRedemptions=1;
        var other=new BusinessUser{Email="second@test.example",Name="Second"};db.Add(other);await db.SaveChangesAsync();
        var pricing=new CommercialService(db);var s=new BusinessService(db,Options());
        await pricing.Quote(u.Id,p.Id,d.Code,default);await pricing.Quote(other.Id,p.Id,d.Code,default);Assert.Empty(await db.BusinessOrders.ToListAsync());
        var first=await s.CreateOrder(u.Id,p.Id,default,d.Code);
        await Assert.ThrowsAsync<BusinessException>(()=>s.CreateOrder(other.Id,p.Id,default,d.Code));
        await s.Cancel(u.Id,first.Id,default);var second=await s.CreateOrder(other.Id,p.Id,default,d.Code);
        second.ExpiresUtc=DateTime.UtcNow.AddSeconds(-1);await db.SaveChangesAsync();
        var replacement=await s.CreateOrder(u.Id,p.Id,default,d.Code);Assert.NotEqual(first.Id,replacement.Id);
        Assert.Equal("Review",await s.Receive(Payment(second),default));Assert.Null(second.PaidUtc);
    }

    [SqlFact]
    public async Task FirstPurchaseAndPerAccountRulesSurviveRevocation()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var(u,p,d)=await Seed(db);var s=new BusinessService(db,Options());
        var order=await s.CreateOrder(u.Id,p.Id,default,d.Code);await s.Receive(Payment(order),default);await s.Revoke(Guid.NewGuid(),order.Id,"Outside-bank refund handled separately",default);
        await Assert.ThrowsAsync<BusinessException>(()=>new CommercialService(db).Quote(u.Id,p.Id,d.Code,default));
        d.FirstPurchaseOnly=false;await db.SaveChangesAsync();
        await Assert.ThrowsAsync<BusinessException>(()=>s.CreateOrder(u.Id,p.Id,default,d.Code));
    }

    [SqlFact]
    public async Task AccountPlanDatesAndDisabledCodesAreEnforced()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var(u,p,d)=await Seed(db);var pricing=new CommercialService(db);
        d.Enabled=false;await db.SaveChangesAsync();await Assert.ThrowsAsync<BusinessException>(()=>pricing.Quote(u.Id,p.Id,d.Code,default));
        d.Enabled=true;d.StartsUtc=DateTime.UtcNow.AddHours(1);await db.SaveChangesAsync();await Assert.ThrowsAsync<BusinessException>(()=>pricing.Quote(u.Id,p.Id,d.Code,default));
        d.StartsUtc=DateTime.UtcNow.AddDays(-2);d.EndsUtc=DateTime.UtcNow.AddDays(-1);await db.SaveChangesAsync();await Assert.ThrowsAsync<BusinessException>(()=>pricing.Quote(u.Id,p.Id,d.Code,default));
        var other=new BusinessUser{Email="eligible@test.example"};var otherPlan=new BusinessPlan{Name="Other",PriceVnd=99000};db.AddRange(other,otherPlan);await db.SaveChangesAsync();
        d.EndsUtc=DateTime.UtcNow.AddDays(1);d.EligibleUserId=other.Id;await db.SaveChangesAsync();await Assert.ThrowsAsync<BusinessException>(()=>pricing.Quote(u.Id,p.Id,d.Code,default));
        d.EligibleUserId=u.Id;d.PlanId=otherPlan.Id;await db.SaveChangesAsync();await Assert.ThrowsAsync<BusinessException>(()=>pricing.Quote(u.Id,p.Id,d.Code,default));
        d.PlanId=p.Id;await db.SaveChangesAsync();Assert.Equal(319200,(await pricing.Quote(u.Id,p.Id,d.Code,default)).AmountVnd);
        p.Published=false;await db.SaveChangesAsync();await Assert.ThrowsAsync<BusinessException>(()=>pricing.Quote(u.Id,p.Id,d.Code,default));
    }

    [SqlFact]
    public async Task ConcurrentBuyersCannotReserveSameLastPromotionSlot()
    {
        await using var f=await SqlTestDb.CreateAsync();var(u,p,d)=await Seed(f.Db);d.MaxRedemptions=1;
        var other=new BusinessUser{Email="second@test.example"};f.Db.Add(other);await f.Db.SaveChangesAsync();
        async Task<bool> Buy(Guid user){await using var db=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
            try{await new BusinessService(db,Options()).CreateOrder(user,p.Id,default,d.Code);return true;}catch(BusinessException e)when(e.Status==409){return false;}}
        var results=await Task.WhenAll(Buy(u.Id),Buy(other.Id));Assert.Single(results,x=>x);Assert.Single(await f.Db.BusinessOrders.ToListAsync());
    }

    [SqlFact]
    public async Task TemplatesAreDraftIdempotentAndPreserveOperatorEdits()
    {
        await using var f=await SqlTestDb.CreateAsync();var service=new CommercialService(f.Db);var actor=Guid.NewGuid();
        Assert.Equal(3,await service.InstallDraftPlans(actor,default));Assert.All(await f.Db.BusinessPlans.ToListAsync(),x=>Assert.False(x.Published));
        var founder=await f.Db.BusinessPlans.SingleAsync(x=>x.Name=="Founder");founder.PriceVnd=450000;await f.Db.SaveChangesAsync();
        Assert.Equal(0,await service.InstallDraftPlans(actor,default));Assert.Equal(450000,founder.PriceVnd);
    }

    [SqlFact]
    public async Task CreateDiscountRequiresValidTermsAndExistingRecipientAndStartsDisabled()
    {
        await using var f=await SqlTestDb.CreateAsync();var(u,p,_)=await Seed(f.Db);var service=new CommercialService(f.Db);var now=DateTimeOffset.UtcNow;
        var input=new DiscountInput("student30_alex","Student",30,1,now,now.AddDays(30),EligibleEmail:u.Email,PlanId:p.Id);
        var d=await service.CreateDiscount(u.Id,input,default);Assert.False(d.Enabled);Assert.Equal(u.Id,d.EligibleUserId);Assert.Equal("STUDENT30_ALEX",d.Code);
        await Assert.ThrowsAsync<BusinessException>(()=>service.CreateDiscount(u.Id,input,default));
        await Assert.ThrowsAsync<ArgumentException>(()=>service.CreateDiscount(u.Id,input with{Code="BAD101",Percent=101},default));
        await Assert.ThrowsAsync<ArgumentException>(()=>service.CreateDiscount(u.Id,input with{Code="BAD0",Percent=0},default));
        var d100=await service.CreateDiscount(u.Id,input with{Code="VIP100",Percent=100},default);Assert.Equal(100,d100.Percent);
        await Assert.ThrowsAsync<ArgumentException>(()=>service.CreateDiscount(u.Id,input with{Code="NOUSER",EligibleEmail="missing@test.example"},default));
        await service.SetEnabled(u.Id,d.Id,true,default);Assert.True(d.Enabled);
        Assert.Equal(279300,(await service.Quote(u.Id,p.Id,d.Code,default)).AmountVnd);
        Assert.Equal(2,await f.Db.BusinessAudit.CountAsync(x=>x.Target==d.Code));
    }

    [SqlFact]
    public async Task HundredPercentDiscountQuotesZeroAndActivatesPlanImmediatelyWithoutPayment()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var(u,p,_)=await Seed(db);var pricing=new CommercialService(db);var now=DateTimeOffset.UtcNow;
        var smallPlan=new BusinessPlan{Name="Mini",PriceVnd=50000,SearchLimit=10,Published=true};db.BusinessPlans.Add(smallPlan);await db.SaveChangesAsync();
        var d99=await pricing.CreateDiscount(u.Id,new("NEAR99","Near Full",99,5,now.AddMinutes(-5),now.AddDays(5),PlanId:smallPlan.Id),default);
        await pricing.SetEnabled(u.Id,d99.Id,true,default);
        Assert.Equal(400,(await Assert.ThrowsAsync<BusinessException>(()=>pricing.Quote(u.Id,smallPlan.Id,d99.Code,default))).Status);

        var d100=await pricing.CreateDiscount(u.Id,new("FREE100","Free 100%",100,1,now.AddMinutes(-5),now.AddDays(5),EligibleEmail:u.Email,PlanId:p.Id),default);
        await pricing.SetEnabled(u.Id,d100.Id,true,default);
        var quote=await pricing.Quote(u.Id,p.Id,d100.Code,default);
        Assert.Equal(399000,quote.ListPriceVnd);Assert.Equal(399000,quote.DiscountVnd);Assert.Equal(0,quote.AmountVnd);

        // Even before payment gateways (SePay/VNPay) are configured, CheckoutEnabled=true allows instant 0-VND activation.
        var noGatewayOptions=new BusinessOptions{CheckoutEnabled=true};
        var s=new BusinessService(db,noGatewayOptions);
        var order=await s.CreateOrder(u.Id,p.Id,default,d100.Code);
        Assert.Equal("Paid",order.State);Assert.Equal(0,order.AmountVnd);Assert.Equal(399000,order.DiscountVnd);Assert.NotNull(order.PaidUtc);
        Assert.Equal(100,(await s.Entitlements(u.Id,default)).Limit);
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>s.CreateOrder(u.Id,p.Id,default,d100.Code))).Status);

        var other=new BusinessUser{Email="other@test.example"};db.Add(other);await db.SaveChangesAsync();
        await Assert.ThrowsAsync<BusinessException>(()=>s.CreateOrder(other.Id,p.Id,default,d100.Code));
    }

    [SqlFact]
    public async Task CouponExpiryBoundsOrderAndUnknownCodeNeverFallsBackToFullPrice()
    {
        await using var f=await SqlTestDb.CreateAsync();var(u,p,d)=await Seed(f.Db);d.EndsUtc=DateTime.UtcNow.AddMinutes(3);await f.Db.SaveChangesAsync();
        var s=new BusinessService(f.Db,Options());await Assert.ThrowsAsync<BusinessException>(()=>s.CreateOrder(u.Id,p.Id,default,"UNKNOWN"));
        Assert.Empty(await f.Db.BusinessOrders.ToListAsync());var order=await s.CreateOrder(u.Id,p.Id,default,d.Code);Assert.Equal(d.EndsUtc,order.ExpiresUtc);
    }

    [SqlFact]
    public async Task LateReconciliationCannotExceedCampaignCapacityAndStillHonorsStoredPrice()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var(u,p,d)=await Seed(db);d.MaxRedemptions=1;
        var other=new BusinessUser{Email="second@test.example"};db.Add(other);await db.SaveChangesAsync();var s=new BusinessService(db,Options());
        var old=await s.CreateOrder(u.Id,p.Id,default,d.Code);old.ExpiresUtc=DateTime.UtcNow.AddMinutes(-1);await db.SaveChangesAsync();
        await s.Receive(Payment(old),default);var reserved=await s.CreateOrder(other.Id,p.Id,default,d.Code);
        await Assert.ThrowsAsync<BusinessException>(()=>s.PreviewReconcile(1,old.Code,default));
        await Assert.ThrowsAsync<BusinessException>(()=>s.Reconcile(u.Id,1,old.Code,"Verified bank transfer",default));
        await s.Cancel(other.Id,reserved.Id,default);d.Enabled=false;await db.SaveChangesAsync();
        await s.Reconcile(u.Id,1,old.Code,"Verified bank transfer",default);
        Assert.Equal("Paid",old.State);Assert.Equal(319200,old.AmountVnd);
    }
}

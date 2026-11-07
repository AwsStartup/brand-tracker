using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;
public sealed class PaymentReconciliationTests
{
    private static BusinessOptions Options()=>new(){BankAccount="123456789",BankName="Test",BankAccountName="Test",SePayWebhookKey=new string('k',40),CheckoutEnabled=true};
    private static async Task<(BusinessService Service,BusinessOrder Order)> Seed(ProblemDbContext db)
    {
        var service=new BusinessService(db,Options());var user=await new AccountService(db,service).Register(new("checkout@example.test","Khách thử nghiệm","test-long-password-123"),default);
        var plan=new BusinessPlan{Name="Research",PriceVnd=200000,SearchLimit=10,Published=true};db.BusinessPlans.Add(plan);await db.SaveChangesAsync();
        return(service,await service.CreateOrder(user.Id,plan.Id,default));
    }
    private static SePayEvent Transfer(BusinessOrder o,long id=101)=>new(id,"123456789","in",o.AmountVnd,"chuyen khoan khong ma",null,"FT"+id);
    private static JsonElement Json(object result)=>JsonSerializer.SerializeToElement(result,new JsonSerializerOptions(JsonSerializerDefaults.Web));

    [SqlFact] public async Task UnmatchedIncomingTransferCanBePreviewedAndAppliedOnce()
    {
        await using var f=await SqlTestDb.CreateAsync();var(s,o)=await Seed(f.Db);await s.Receive(Transfer(o),default);
        var preview=Json(await s.PreviewReconcile(101,o.Code,default));Assert.Equal(o.Code,preview.GetProperty("orderCode").GetString());Assert.Equal("checkout@example.test",preview.GetProperty("customer").GetProperty("email").GetString());
        Assert.Equal("Pending",o.State);Assert.Equal("Review",(await f.Db.BusinessPayments.SingleAsync()).State);
        var actor=Guid.NewGuid();await s.Reconcile(actor,101,o.Code,"Đã đối chiếu khách hàng với chứng từ ngân hàng",default);
        var payment=await f.Db.BusinessPayments.SingleAsync();Assert.Equal("Applied",payment.State);Assert.Equal("UnknownOrder",payment.Reason);Assert.Equal(actor,payment.ResolvedBy);Assert.Equal("6789",payment.AccountSuffix);
        Assert.Equal(o.Id,(await s.Entitlements(o.UserId,default)).OrderId);var end=o.EndsUtc;
        await Assert.ThrowsAsync<BusinessException>(()=>s.Reconcile(actor,101,o.Code,"Gửi lại cùng yêu cầu đối soát",default));
        Assert.Equal("Duplicate",await s.Receive(Transfer(o),default));Assert.Equal(end,o.EndsUtc);Assert.Single(await f.Db.BusinessAudit.Where(x=>x.Action=="PaymentReconciled").ToListAsync());
    }
    [SqlFact] public async Task ExpiredPaymentNeedsExplicitReviewWhileWrongReceiverNeverGrants()
    {
        await using var f=await SqlTestDb.CreateAsync();var(s,o)=await Seed(f.Db);o.State="Expired";await f.Db.SaveChangesAsync();
        await s.Receive(Transfer(o) with{Content=o.Code},default);Assert.Equal("Expired",o.State);
        await s.Reconcile(Guid.NewGuid(),101,o.Code,"Khách thanh toán trễ, đã xác minh đúng đơn",default);Assert.Equal("Paid",o.State);
        var next=await s.CreateOrder(o.UserId,o.PlanId,default);
        await s.Receive(Transfer(next,102) with{AccountNumber="000",Content=next.Code},default);
        await Assert.ThrowsAsync<BusinessException>(()=>s.Reconcile(Guid.NewGuid(),102,next.Code,"Không được áp dụng tiền vào tài khoản khác",default));
        await s.Receive(Transfer(next,103) with{TransferType="out",Content=next.Code},default);
        await Assert.ThrowsAsync<BusinessException>(()=>s.Reconcile(Guid.NewGuid(),103,next.Code,"Không được áp dụng giao dịch chuyển ra",default));
        f.Db.BusinessPayments.Add(new(){Id=104,AmountVnd=next.AmountVnd,State="Review"});await f.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<BusinessException>(()=>s.Reconcile(Guid.NewGuid(),104,next.Code,"Bản ghi cũ thiếu xác minh tài khoản nhận",default));
        Assert.Equal("Pending",next.State);
    }
    [SqlFact] public async Task DifferentOrderMismatchDisabledCustomerAndClosedReviewAreRejected()
    {
        await using var f=await SqlTestDb.CreateAsync();var(s,o)=await Seed(f.Db);
        await s.Receive(Transfer(o) with{TransferAmount=1,Content=o.Code},default);
        await Assert.ThrowsAsync<BusinessException>(()=>s.Reconcile(Guid.NewGuid(),101,o.Code,"Số tiền thiếu không được tự bỏ qua",default));
        await s.Cancel(o.UserId,o.Id,default);var next=await s.CreateOrder(o.UserId,o.PlanId,default);
        await Assert.ThrowsAsync<BusinessException>(()=>s.Reconcile(Guid.NewGuid(),101,next.Code,"Không được chuyển giao dịch đã gắn đơn",default));
        await s.Receive(Transfer(next,102),default);var user=await f.Db.BusinessUsers.SingleAsync();user.Disabled=true;await f.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<BusinessException>(()=>s.Reconcile(Guid.NewGuid(),102,next.Code,"Không được cấp gói cho khách đang khóa",default));
        user.Disabled=false;await f.Db.SaveChangesAsync();await s.ReviewPayment(Guid.NewGuid(),102,"Đã xử lý với ngân hàng ngoài hệ thống",default);
        await Assert.ThrowsAsync<BusinessException>(()=>s.Reconcile(Guid.NewGuid(),102,next.Code,"Giao dịch đã đóng không được dùng lại",default));Assert.Equal("Pending",next.State);
    }
    [SqlFact] public async Task ConcurrentReviewAndApplyHaveExactlyOneWinner()
    {
        await using var f=await SqlTestDb.CreateAsync();var(s,o)=await Seed(f.Db);await s.Receive(Transfer(o),default);
        async Task<bool> Process(bool apply){await using var db=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
            var service=new BusinessService(db,Options());try{if(apply)await service.Reconcile(Guid.NewGuid(),101,o.Code,"Đối chiếu xong, cấp quyền cho khách",default);else await service.ReviewPayment(Guid.NewGuid(),101,"Đã xử lý hoàn tiền bên ngoài hệ thống",default);return true;}catch(BusinessException e)when(e.Status==409){return false;}}
        var results=await Task.WhenAll(Process(true),Process(false));Assert.Single(results,x=>x);
        f.Db.ChangeTracker.Clear();var p=await f.Db.BusinessPayments.SingleAsync();var order=await f.Db.BusinessOrders.SingleAsync();Assert.Equal(p.State=="Applied"?"Paid":"Pending",order.State);
        Assert.Single(await f.Db.BusinessAudit.Where(x=>x.Action=="PaymentReconciled"||x.Action=="PaymentReviewed").ToListAsync());
    }
    [SqlFact] public async Task AdminFiltersUseEffectiveExpirySearchCustomerAndBoundDates()
    {
        await using var f=await SqlTestDb.CreateAsync();var(s,o)=await Seed(f.Db);o.ExpiresUtc=DateTime.UtcNow.AddSeconds(-1);await f.Db.SaveChangesAsync();
        var q=new BillingQueries(f.Db);var result=Json(await q.Orders(new(Q:"checkout@example.test",State:"Expired",From:DateTime.UtcNow.Date,To:DateTime.UtcNow.Date.AddDays(1)),default));
        Assert.Equal(1,result.GetProperty("total").GetInt32());Assert.Equal("Expired",result.GetProperty("items")[0].GetProperty("state").GetString());
        Assert.Equal(0,Json(await q.Orders(new(State:"Pending"),default)).GetProperty("total").GetInt32());
        await s.Receive(Transfer(o),default);var payment=Json(await q.Payments(new(Q:"FT101",State:"Review"),default));Assert.Equal(1,payment.GetProperty("total").GetInt32());Assert.Equal(JsonValueKind.Null,payment.GetProperty("items")[0].GetProperty("orderCode").ValueKind);
        await s.Reconcile(Guid.NewGuid(),101,o.Code,"Đã xác minh chuyển khoản bị thiếu mã",default);
        payment=Json(await q.Payments(new(Q:"checkout@example.test",State:"Applied"),default));Assert.Equal(o.Code,payment.GetProperty("items")[0].GetProperty("orderCode").GetString());
        result=Json(await q.Orders(new(Q:o.Code,State:"Paid"),default));Assert.Equal(o.AmountVnd,result.GetProperty("confirmedGrossVnd").GetInt64());
        await Assert.ThrowsAsync<ArgumentException>(()=>q.Orders(new(State:"Unknown"),default));await Assert.ThrowsAsync<ArgumentException>(()=>q.Payments(new(From:DateTime.UtcNow.Date,To:DateTime.UtcNow.Date),default));
    }
}

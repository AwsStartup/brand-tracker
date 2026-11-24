using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class BusinessOptions
{
    public bool Enabled { get; set; } = true;
    public bool RegistrationEnabled { get; set; } = true;
    public int FreeSearchLimit { get; set; } = 5;
    public bool CheckoutEnabled { get; set; }
    public string BankName { get; set; } = "";
    public string BankAccount { get; set; } = "";
    public string BankAccountName { get; set; } = "";
    public string SePayWebhookKey { get; set; } = "";
    public bool PaymentReady => SePayWebhookKey.Length >= 32 && !string.IsNullOrWhiteSpace(BankAccount) && !string.IsNullOrWhiteSpace(BankName) && !string.IsNullOrWhiteSpace(BankAccountName);
}
public sealed class BusinessException(int status, string message) : Exception(message) { public int Status { get; } = status; }
public sealed record PlanInput(string Name, string Description, long PriceVnd, int DurationDays, int SearchLimit, bool Published);
public sealed record SePayEvent(long Id, string? AccountNumber, string? TransferType, decimal TransferAmount, string? Content, string? Code, string? ReferenceCode);
public sealed record Entitlement(string Plan, int Limit, int Used, DateTime Start, DateTime End, Guid? OrderId);
public sealed record SubscriptionPeriod(Guid Id, Guid PlanId, string Code, string PlanName, int SearchLimit, DateTime? StartsUtc, DateTime? EndsUtc);
public sealed record PendingPurchase(Guid Id, Guid PlanId, string Code, string PlanName, long AmountVnd, DateTime ExpiresUtc);
public sealed record SubscriptionOverview(Entitlement Current, int Remaining, Guid? ReservedPlanId, DateTime? PaidUntilUtc,
    int UpcomingCount, SubscriptionPeriod[] Upcoming, PendingPurchase? PendingOrder);

public sealed class BusinessService(ProblemDbContext db, BusinessOptions options, VnPayOptions? vnpay = null, AppEventBus? events = null)
{
    public bool CheckoutReady => options.CheckoutEnabled && (options.PaymentReady || vnpay?.Ready == true);
    public static bool CheckWebhookKey(string supplied, string expected) => expected.Length>=32 &&
        CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(supplied)),SHA256.HashData(Encoding.UTF8.GetBytes("Apikey "+expected)));
    public static void ValidatePlan(PlanInput p)
    {
        if(string.IsNullOrWhiteSpace(p.Name)||p.Name.Trim().Length>80||p.Description==null||p.Description.Length>1000||
            p.PriceVnd is < 1000 or > 100_000_000||p.DurationDays is < 1 or > 366||p.SearchLimit is < 1 or > 100_000)
            throw new ArgumentException("Tên gói, giá (1.000–100.000.000đ), thời hạn (1–366 ngày) hoặc hạn mức không hợp lệ.");
    }
    public void Audit(Guid? actor,string action,string target,string note="") => db.BusinessAudit.Add(new(){ActorId=actor,Action=action,Target=target,Note=note});
    private async Task Lock(string resource,CancellationToken ct)
    {
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Business transaction busy',1;",ct);
    }
    public async Task<BusinessOrder> CreateOrder(Guid userId,Guid planId,CancellationToken ct,string? discountCode=null)
    {
        if(!CheckoutReady)throw new BusinessException(503,"Thanh toán chưa mở. Vui lòng quay lại sau.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock("business-billing",ct);
        var user=await db.BusinessUsers.SingleAsync(x=>x.Id==userId,ct);
        if(user.Disabled)throw new BusinessException(403,"Tài khoản đã bị khóa.");
        var plan=await db.BusinessPlans.SingleOrDefaultAsync(x=>x.Id==planId&&x.Published,ct)??throw new BusinessException(404,"Gói chưa được mở bán.");
        var now=DateTime.UtcNow;
        if(await db.BusinessOrders.AnyAsync(x=>x.UserId==userId&&x.State=="Paid"&&x.EndsUtc>now&&x.PlanId!=planId,ct))
            throw new BusinessException(409,"Hãy chờ gói hiện tại hết hạn trước khi đổi sang gói khác.");
        var pending=await db.BusinessOrders.SingleOrDefaultAsync(x=>x.UserId==userId&&x.State=="Pending"&&x.ExpiresUtc>now,ct);
        discountCode=CommercialService.NormalizeCode(discountCode);
        if(pending!=null) {if(pending.PlanId!=planId||pending.DiscountCode!=discountCode)throw new BusinessException(409,"Bạn đang có đơn chờ thanh toán. Hãy tiếp tục đơn đó hoặc hủy trước khi đổi gói / mã ưu đãi.");await tx.CommitAsync(ct);return pending;}
        var price=await new CommercialService(db).Quote(userId,planId,discountCode,ct);
        var order=new BusinessOrder{UserId=userId,PlanId=plan.Id,PlanName=plan.Name,AmountVnd=price.AmountVnd,ListPriceVnd=price.ListPriceVnd,DiscountVnd=price.DiscountVnd,DiscountId=price.DiscountId,DiscountCode=price.DiscountCode,DurationDays=plan.DurationDays,SearchLimit=plan.SearchLimit,
            Code="PR"+Convert.ToHexString(RandomNumberGenerator.GetBytes(5))};
        if(price.DiscountEndsUtc is {} end&&end<order.ExpiresUtc)order.ExpiresUtc=end;
        db.BusinessOrders.Add(order);Audit(userId,"OrderCreated",order.Code);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return order;
    }
    public async Task Cancel(Guid userId,Guid orderId,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock("business-billing",ct);
        var order=await db.BusinessOrders.SingleOrDefaultAsync(x=>x.Id==orderId&&x.UserId==userId,ct)??throw new BusinessException(404,"Không tìm thấy đơn hàng.");
        if(order.State!="Pending")throw new BusinessException(409,"Chỉ hủy được đơn chưa thanh toán.");
        order.State="Cancelled";Audit(userId,"OrderCancelled",order.Code);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    public async Task<string> Receive(SePayEvent input,CancellationToken ct)
    {
        if(input.Id<=0||input.TransferAmount<=0||input.TransferAmount>long.MaxValue||decimal.Truncate(input.TransferAmount)!=input.TransferAmount||
            input.Content?.Length>4000||input.ReferenceCode?.Length>120||input.Code?.Length>100||input.AccountNumber?.Length>100||input.TransferType?.Length>8)
            throw new ArgumentException("Invalid payment payload.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock("business-billing",ct);
        if(await db.BusinessPayments.AnyAsync(x=>x.Id==input.Id,ct)){await tx.CommitAsync(ct);return "Duplicate";}
        var codes=Regex.Matches((input.Content??"")+" "+(input.Code??""),@"(?<![A-Z0-9])PR[A-F0-9]{10}(?![A-Z0-9])",RegexOptions.IgnoreCase)
            .Select(x=>x.Value.ToUpperInvariant()).Distinct().ToArray();
        var order=codes.Length==1?await db.BusinessOrders.SingleOrDefaultAsync(x=>x.Code==codes[0],ct):null;
        var account=input.AccountNumber??"";
        var payment=new BusinessPayment{Id=input.Id,OrderId=order?.Id,AmountVnd=(long)input.TransferAmount,Reference=input.ReferenceCode??"",
            ReceiverVerified=!string.IsNullOrWhiteSpace(options.BankAccount)&&input.AccountNumber==options.BankAccount,
            AccountSuffix=account.Length>4?account[^4..]:account,TransferType=input.TransferType??"",TransferContent=input.Content??""};
        db.BusinessPayments.Add(payment);
        payment.Reason=input.TransferType!="in"?"OutgoingTransfer":input.AccountNumber!=options.BankAccount?"WrongAccount":order==null?"UnknownOrder":
            order.State!="Pending"?"OrderNotPending":order.ExpiresUtc<DateTime.UtcNow?"ExpiredOrder":order.AmountVnd!=payment.AmountVnd?"AmountMismatch":"";
        if(payment.Reason.Length==0 && order!=null)
        {
            var now=DateTime.UtcNow;
            var existing=await db.BusinessOrders.Where(x=>x.UserId==order.UserId&&x.State=="Paid"&&x.EndsUtc>now).ToListAsync(ct);
            if(existing.Any(x=>x.PlanId!=order.PlanId))payment.Reason="DifferentActivePlan";
            else if(await db.BusinessUsers.AnyAsync(x=>x.Id==order.UserId&&x.Disabled,ct))payment.Reason="DisabledAccount";
            else
            {
                Activate(order,payment,existing,now);Audit(null,"PaymentApplied",order.Code,$"SePay {input.Id}");
            }
        }
        if(payment.State!="Applied")Audit(null,"PaymentNeedsReview",input.Id.ToString(),payment.Reason);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        if(payment.State=="Applied"&&order!=null)events?.Publish(order.UserId,"account","plans","orders");
        return payment.State;
    }
    private static void Activate(BusinessOrder order,BusinessPayment payment,IEnumerable<BusinessOrder> existing,DateTime now)
    {
        order.State="Paid";order.PaidUtc=now;order.StartsUtc=existing.Select(x=>x.EndsUtc!.Value).Append(now).Max();order.EndsUtc=order.StartsUtc.Value.AddDays(order.DurationDays);
        payment.OrderId=order.Id;payment.State="Applied";payment.ResolvedUtc=now;
    }
    private async Task<(BusinessPayment Payment,BusinessOrder Order,BusinessUser User,BusinessOrder[] Existing)> ReconcileCandidate(long paymentId,string code,CancellationToken ct)
    {
        if(code==null||!Regex.IsMatch(code,"^PR[A-F0-9]{10}$"))throw new ArgumentException("Mã đơn cần đúng dạng PR và 10 ký tự in hoa.");
        var payment=await db.BusinessPayments.SingleOrDefaultAsync(x=>x.Id==paymentId,ct)??throw new BusinessException(404,"Không tìm thấy giao dịch.");
        var order=await db.BusinessOrders.SingleOrDefaultAsync(x=>x.Code==code,ct)??throw new BusinessException(404,"Không tìm thấy đơn hàng.");
        if(payment.State!="Review")throw new BusinessException(409,"Giao dịch không còn chờ đối soát. Hãy tải lại danh sách.");
        if(!payment.ReceiverVerified||payment.TransferType!="in")throw new BusinessException(409,"Chưa xác minh tiền vào đúng tài khoản nhận. Không thể cấp quyền từ giao dịch này.");
        if(payment.OrderId!=null&&payment.OrderId!=order.Id)throw new BusinessException(409,"Giao dịch đã gắn với đơn khác; không được chuyển quyền sang khách hàng khác.");
        if(order.State is not ("Pending" or "Expired"))throw new BusinessException(409,"Chỉ khớp được đơn chờ thanh toán hoặc hết hạn; không khớp đơn đã hủy, trả tiền hoặc thu hồi.");
        if(order.AmountVnd!=payment.AmountVnd)throw new BusinessException(409,"Số tiền chưa khớp chính xác. Hãy xử lý khoản thiếu/thừa bên ngoài trước.");
        await new CommercialService(db).ValidateReconciliation(order,ct);
        var user=await db.BusinessUsers.SingleAsync(x=>x.Id==order.UserId,ct);if(user.Disabled)throw new BusinessException(409,"Tài khoản khách hàng đang bị khóa.");
        var now=DateTime.UtcNow;
        var existing=await db.BusinessOrders.Where(x=>x.UserId==order.UserId&&x.State=="Paid"&&x.EndsUtc>now).ToArrayAsync(ct);
        if(existing.Any(x=>x.PlanId!=order.PlanId))throw new BusinessException(409,"Khách hàng đang có gói khác còn hiệu lực. Chưa thể cấp thêm gói này.");
        return(payment,order,user,existing);
    }
    public async Task<object> PreviewReconcile(long paymentId,string code,CancellationToken ct)
    {
        var c=await ReconcileCandidate(paymentId,code,ct);var start=c.Existing.Select(x=>x.EndsUtc!.Value).Append(DateTime.UtcNow).Max();
        return new{paymentId=c.Payment.Id,orderId=c.Order.Id,orderCode=c.Order.Code,customer=new{c.User.Name,c.User.Email},c.Order.PlanName,c.Order.AmountVnd,c.Order.SearchLimit,
            expectedStartsUtc=start,expectedEndsUtc=start.AddDays(c.Order.DurationDays),c.Payment.AccountSuffix,c.Payment.Reference,c.Payment.TransferContent};
    }
    public async Task Reconcile(Guid actor,long paymentId,string code,string note,CancellationToken ct)
    {
        ValidateResolution(note);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock("business-billing",ct);
        var c=await ReconcileCandidate(paymentId,code,ct);var now=DateTime.UtcNow;
        Activate(c.Order,c.Payment,c.Existing,now);c.Payment.ResolvedBy=actor;c.Payment.ResolutionNote=note.Trim();
        Audit(actor,"PaymentReconciled",c.Order.Code,$"SePay {paymentId}: {note.Trim()}");await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    private static void ValidateResolution(string note)
    {if(string.IsNullOrWhiteSpace(note)||note.Trim().Length is < 10 or > 800)throw new ArgumentException("Ghi rõ căn cứ xử lý, từ 10 đến 800 ký tự.");}
    public async Task ReviewPayment(Guid actor,long paymentId,string note,CancellationToken ct)
    {
        ValidateResolution(note);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock("business-billing",ct);
        var payment=await db.BusinessPayments.SingleOrDefaultAsync(x=>x.Id==paymentId&&x.State=="Review",ct)??throw new BusinessException(409,"Giao dịch không còn chờ đối soát.");
        payment.State="Reviewed";payment.ResolvedBy=actor;payment.ResolvedUtc=DateTime.UtcNow;payment.ResolutionNote=note.Trim();
        Audit(actor,"PaymentReviewed",paymentId.ToString(),note.Trim());await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    public async Task<Entitlement> Entitlements(Guid userId,CancellationToken ct)
    {
        var now=DateTime.UtcNow;var active=await db.BusinessOrders.AsNoTracking().SingleOrDefaultAsync(x=>x.UserId==userId&&x.State=="Paid"&&x.StartsUtc<=now&&x.EndsUtc>now,ct);
        var start=active?.StartsUtc??new DateTime(now.Year,now.Month,1,0,0,0,DateTimeKind.Utc);
        var used=await db.BusinessUsage.CountAsync(x=>x.UserId==userId&&x.OrderId==(active==null?null:active.Id)&&x.PeriodStartUtc==start&&!x.Refunded,ct);
        return new(active?.PlanName??"Khám phá miễn phí",active?.SearchLimit??options.FreeSearchLimit,used,start,active?.EndsUtc??start.AddMonths(1),active?.Id);
    }
    public async Task<Guid> ReserveSearch(Guid userId,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock("business-usage:"+userId,ct);
        var user=await db.BusinessUsers.AsNoTracking().SingleAsync(x=>x.Id==userId,ct);if(user.Disabled)throw new BusinessException(403,"Tài khoản đã bị khóa.");
        var e=await Entitlements(userId,ct);if(e.Used>=e.Limit)throw new BusinessException(402,"Bạn đã dùng hết lượt tìm kiếm của kỳ này. Hãy xem gói dịch vụ.");
        var usage=new BusinessUsage{UserId=userId,OrderId=e.OrderId,PeriodStartUtc=e.Start};db.BusinessUsage.Add(usage);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return usage.Id;
    }
    public async Task<SubscriptionOverview> Subscription(Guid userId,CancellationToken ct)
    {
        var current=await Entitlements(userId,ct);var now=DateTime.UtcNow;
        var paid=db.BusinessOrders.AsNoTracking().Where(x=>x.UserId==userId&&x.State=="Paid"&&x.EndsUtc>now);
        var reservedPlan=await paid.OrderBy(x=>x.StartsUtc).Select(x=>(Guid?)x.PlanId).FirstOrDefaultAsync(ct);
        var paidUntil=await paid.MaxAsync(x=>x.EndsUtc,ct);
        var future=paid.Where(x=>x.StartsUtc>now);
        var upcoming=await future.OrderBy(x=>x.StartsUtc).ThenBy(x=>x.Id).Take(10)
            .Select(x=>new SubscriptionPeriod(x.Id,x.PlanId,x.Code,x.PlanName,x.SearchLimit,x.StartsUtc,x.EndsUtc)).ToArrayAsync(ct);
        var pending=await db.BusinessOrders.AsNoTracking().Where(x=>x.UserId==userId&&x.State=="Pending"&&x.ExpiresUtc>now)
            .Select(x=>new PendingPurchase(x.Id,x.PlanId,x.Code,x.PlanName,x.AmountVnd,x.ExpiresUtc)).SingleOrDefaultAsync(ct);
        return new(current,Math.Max(0,current.Limit-current.Used),reservedPlan,paidUntil,await future.CountAsync(ct),upcoming,pending);
    }
    public Task<int> RefundSearch(Guid id) => db.BusinessUsage.Where(x=>x.Id==id).ExecuteUpdateAsync(x=>x.SetProperty(u=>u.Refunded,true));
    public async Task Revoke(Guid actor,Guid id,string reason,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(reason)||reason.Length>1000)throw new ArgumentException("Cần lý do thu hồi (tối đa 1.000 ký tự).");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock("business-billing",ct);
        var order=await db.BusinessOrders.SingleOrDefaultAsync(x=>x.Id==id,ct)??throw new BusinessException(404,"Không tìm thấy đơn hàng.");
        if(order.State!="Paid")throw new BusinessException(409,"Đơn không có quyền sử dụng để thu hồi.");
        order.State="Revoked";order.ResolutionNote=reason;Audit(actor,"AccessRevoked",order.Code,reason);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
}

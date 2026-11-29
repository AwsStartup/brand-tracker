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
    public int OrderExpiryHours { get; set; } = 24;
    public bool CheckoutEnabled { get; set; }
    public string BankName { get; set; } = "";
    public string BankAccount { get; set; } = "";
    public string BankAccountName { get; set; } = "";
    public string SePayWebhookKey { get; set; } = "";
    public bool PaymentReady => SePayWebhookKey.Length >= 32 && !string.IsNullOrWhiteSpace(BankAccount) && !string.IsNullOrWhiteSpace(BankName) && !string.IsNullOrWhiteSpace(BankAccountName);
}
public sealed class BusinessException(int status, string message) : Exception(message) { public int Status { get; } = status; }
public sealed record PlanInput(string Name, string Description, long PriceVnd, int DurationDays, int SearchLimit, bool Published,
    string? PlanTier = null, int? IncludedSeats = null, int? MaxSeats = null, long? ExtraSeatPriceVnd = null);
public sealed record SeatQuoteInput(int SeatsToAdd);
public sealed record SeatQuote(Guid WorkspaceId, string WorkspaceName, Guid ActiveOrderId, Guid PlanId, string PlanName,
    int CurrentSeats, int IncludedSeats, int AddonSeats, int MaxSeats, int SeatsToAdd, long ExtraSeatPriceVnd,
    int RemainingDays, int PlanDurationDays, long AmountVnd, DateTime EndsUtc);
public sealed record SePayEvent(long Id, string? AccountNumber, string? TransferType, decimal TransferAmount, string? Content, string? Code, string? ReferenceCode);
public sealed record Entitlement(string Plan, int Limit, int Used, DateTime Start, DateTime End, Guid? OrderId);
public sealed record SubscriptionPeriod(Guid Id, Guid PlanId, string Code, string PlanName, int SearchLimit, DateTime? StartsUtc, DateTime? EndsUtc);
public sealed record PendingPurchase(Guid Id, Guid PlanId, string Code, string PlanName, long AmountVnd, DateTime ExpiresUtc);
public sealed record SubscriptionOverview(Entitlement Current, int Remaining, Guid? ReservedPlanId, DateTime? PaidUntilUtc,
    int UpcomingCount, SubscriptionPeriod[] Upcoming, PendingPurchase? PendingOrder);

public sealed partial class BusinessService(ProblemDbContext db, BusinessOptions options, VnPayOptions? vnpay = null, AppEventBus? events = null)
{
    public bool CheckoutReady => options.CheckoutEnabled && (options.PaymentReady || vnpay?.Ready == true);
    public static bool CheckWebhookKey(string supplied, string expected) => expected.Length>=32 &&
        CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(supplied)),SHA256.HashData(Encoding.UTF8.GetBytes("Apikey "+expected)));
    public static (string PlanTier, int IncludedSeats, int MaxSeats, long ExtraSeatPriceVnd) NormalizePlanSeats(PlanInput p)
    {
        var isBusiness = string.Equals(p.PlanTier?.Trim(), "Business", StringComparison.OrdinalIgnoreCase) || (p.IncludedSeats ?? 1) > 1;
        if (!isBusiness) return ("Personal", 1, 1, 0L);
        var included = p.IncludedSeats ?? 5;
        var max = p.MaxSeats ?? Math.Max(included, 50);
        var extra = p.ExtraSeatPriceVnd ?? 99000L;
        return ("Business", included, max, extra);
    }
    public static void ValidatePlan(PlanInput p)
    {
        if(string.IsNullOrWhiteSpace(p.Name)||p.Name.Trim().Length>80||p.Description==null||p.Description.Length>1000||
            p.PriceVnd is < 1000 or > 100_000_000||p.DurationDays is < 1 or > 366||p.SearchLimit is < 1 or > 100_000)
            throw new ArgumentException("Tên gói, giá (1.000–100.000.000đ), thời hạn (1–366 ngày) hoặc hạn mức không hợp lệ.");
        if(p.PlanTier != null && !string.Equals(p.PlanTier.Trim(), "Personal", StringComparison.OrdinalIgnoreCase) && !string.Equals(p.PlanTier.Trim(), "Business", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Loại gói chỉ hỗ trợ Personal hoặc Business.");
        var (tier, included, max, extra) = NormalizePlanSeats(p);
        if(tier == "Business" && (included is < 1 or > 1000 || max < included || max > 5000 || extra is < 0 or > 50_000_000))
            throw new ArgumentException("Thông số ghế gói Business không hợp lệ (số ghế mặc định 1–1.000, trần tối đa >= số ghế mặc định và <= 5.000, giá ghế mua thêm 0–50.000.000đ).");
    }
    public void Audit(Guid? actor,string action,string target,string note="") => db.BusinessAudit.Add(new(){ActorId=actor,Action=action,Target=target,Note=note});
    private async Task Lock(string resource,CancellationToken ct)
    {
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Business transaction busy',1;",ct);
    }
    public async Task<string> GetUsageLockResource(Guid? userId, CancellationToken ct)
    {
        if (userId is not { } actor) return "business-usage:local-workspace";
        var wsId = await WorkspaceContentAccess.DefaultAsync(db, actor, ct);
        return wsId.HasValue ? "business-usage:ws:" + wsId.Value.ToString("N") : "business-usage:" + actor;
    }
    public async Task<(Guid OwnerUserId, Guid? WorkspaceId, string Role, int? QuotaCapPerPeriod)> ResolveUsageScope(Guid userId, CancellationToken ct)
    {
        var wsId = await WorkspaceContentAccess.DefaultAsync(db, userId, ct);
        if (!wsId.HasValue) return (userId, null, "Owner", null);
        var ws = await db.Workspaces.AsNoTracking().SingleAsync(x => x.Id == wsId.Value, ct);
        var mem = await db.WorkspaceMemberships.AsNoTracking().SingleOrDefaultAsync(x => x.WorkspaceId == wsId.Value && x.UserId == userId && x.Status == "Active", ct);
        var role = mem?.Role ?? "Owner";
        return (ws.OwnerUserId, ws.Id, role, role == "Owner" ? null : mem?.QuotaCapPerPeriod);
    }
    public async Task<BusinessOrder> CreateOrder(Guid userId,Guid planId,CancellationToken ct,string? discountCode=null)
    {
        if(!options.CheckoutEnabled)throw new BusinessException(503,"Thanh toán chưa mở. Vui lòng quay lại sau.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock("business-billing",ct);
        var user=await db.BusinessUsers.SingleAsync(x=>x.Id==userId,ct);
        if(user.Disabled)throw new BusinessException(403,"Tài khoản đã bị khóa.");
        var ownedWs = await db.Workspaces.AsNoTracking().SingleOrDefaultAsync(x => x.OwnerUserId == userId, ct);
        if (user.ActiveWorkspaceId.HasValue && ownedWs?.Id != user.ActiveWorkspaceId.Value)
            throw new BusinessException(403, "Chỉ chủ sở hữu mới được mua hoặc gia hạn gói cho không gian làm việc này.");
        var plan=await db.BusinessPlans.SingleOrDefaultAsync(x=>x.Id==planId&&x.Published,ct)??throw new BusinessException(404,"Gói chưa được mở bán.");
        var now=DateTime.UtcNow;
        if(await db.BusinessOrders.AnyAsync(x=>x.UserId==userId&&x.OrderKind=="Subscription"&&x.State=="Paid"&&x.EndsUtc>now&&x.PlanId!=planId,ct))
            throw new BusinessException(409,"Hãy chờ gói hiện tại hết hạn trước khi đổi sang gói khác.");
        var pending=await db.BusinessOrders.SingleOrDefaultAsync(x=>x.UserId==userId&&x.State=="Pending"&&x.ExpiresUtc>now,ct);
        discountCode=CommercialService.NormalizeCode(discountCode);
        if(pending!=null) {if(pending.OrderKind!="Subscription"||pending.PlanId!=planId||pending.DiscountCode!=discountCode)throw new BusinessException(409,"Bạn đang có đơn chờ thanh toán. Hãy tiếp tục đơn đó hoặc hủy trước khi đổi gói / mã ưu đãi.");if(pending.AmountVnd>0&&!CheckoutReady)throw new BusinessException(503,"Thanh toán chưa mở. Vui lòng quay lại sau.");await tx.CommitAsync(ct);return pending;}
        var price=await new CommercialService(db).Quote(userId,planId,discountCode,ct);
        if(price.AmountVnd>0&&!CheckoutReady)throw new BusinessException(503,"Thanh toán chưa mở. Vui lòng quay lại sau.");
        var order=new BusinessOrder{UserId=userId,WorkspaceId=ownedWs?.Id,PlanId=plan.Id,OrderKind="Subscription",SeatsCount=Math.Max(1,plan.IncludedSeats),
            PlanName=plan.Name,AmountVnd=price.AmountVnd,ListPriceVnd=price.ListPriceVnd,DiscountVnd=price.DiscountVnd,DiscountId=price.DiscountId,DiscountCode=price.DiscountCode,DurationDays=plan.DurationDays,SearchLimit=plan.SearchLimit,
            ExpiresUtc=now.AddHours(Math.Clamp(options.OrderExpiryHours>0?options.OrderExpiryHours:24,1,168)),
            Code="PR"+Convert.ToHexString(RandomNumberGenerator.GetBytes(5))};
        if(price.DiscountEndsUtc is {} end&&end<order.ExpiresUtc)order.ExpiresUtc=end;
        if(price.AmountVnd==0)
        {
            var existingSubs=await db.BusinessOrders.Where(x=>x.UserId==userId&&x.OrderKind=="Subscription"&&x.State=="Paid"&&x.EndsUtc>now).ToListAsync(ct);
            ActivateOrderWindow(order,existingSubs,now);
            order.ResolutionNote=$"Kích hoạt miễn phí 100% qua mã ưu đãi {order.DiscountCode}";
            db.BusinessOrders.Add(order);Audit(userId,"OrderActivatedByDiscount",order.Code,$"100% discount {order.DiscountCode}");
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
            events?.Publish(order.UserId,"account","plans","orders","team");
            return order;
        }
        db.BusinessOrders.Add(order);Audit(userId,"OrderCreated",order.Code);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return order;
    }
    public async Task<SeatQuote> QuoteSeats(Guid userId, int seatsToAdd, CancellationToken ct)
    {
        if (seatsToAdd is < 1 or > 500) throw new ArgumentException("Số ghế mua thêm cần từ 1 đến 500 ghế.");
        var user = await db.BusinessUsers.AsNoTracking().SingleOrDefaultAsync(x => x.Id == userId && !x.Disabled, ct)
            ?? throw new BusinessException(403, "Tài khoản không khả dụng.");
        var ws = await db.Workspaces.AsNoTracking().SingleOrDefaultAsync(x => x.OwnerUserId == userId, ct)
            ?? throw new BusinessException(404, "Không tìm thấy không gian làm việc của bạn.");
        if (user.ActiveWorkspaceId.HasValue && user.ActiveWorkspaceId.Value != ws.Id)
            throw new BusinessException(403, "Chỉ chủ sở hữu không gian mới được mua thêm ghế thành viên.");
        var now = DateTime.UtcNow;
        var activeSub = await db.BusinessOrders.AsNoTracking()
            .SingleOrDefaultAsync(x => x.UserId == userId && x.OrderKind == "Subscription" && x.State == "Paid" && x.StartsUtc <= now && x.EndsUtc > now, ct)
            ?? throw new BusinessException(409, "Cần gói Business đang hoạt động trước khi mua thêm ghế thành viên.");
        var plan = await db.BusinessPlans.AsNoTracking().SingleAsync(x => x.Id == activeSub.PlanId, ct);
        var included = Math.Max(activeSub.SeatsCount, plan.IncludedSeats);
        var maxSeats = Math.Max(included, plan.MaxSeats);
        if (plan.PlanTier != "Business" && maxSeats <= 1)
            throw new BusinessException(409, "Gói cá nhân hiện tại không hỗ trợ mở rộng ghế. Hãy nâng cấp lên gói Business.");
        if (plan.ExtraSeatPriceVnd <= 0)
            throw new BusinessException(409, "Gói Business này chưa cấu hình đơn giá mua thêm ghế lẻ.");
        var addonSeats = await db.BusinessOrders.AsNoTracking()
            .Where(x => x.UserId == userId && x.OrderKind == "SeatAddon" && x.State == "Paid" && x.EndsUtc > now)
            .SumAsync(x => (int?)x.SeatsCount, ct) ?? 0;
        var currentSeats = included + addonSeats;
        if (currentSeats + seatsToAdd > maxSeats)
            throw new BusinessException(409, $"Vượt trần tối đa của gói ({currentSeats + seatsToAdd}/{maxSeats} ghế).");
        var remainingSeconds = Math.Max(3600.0, (activeSub.EndsUtc!.Value - now).TotalSeconds);
        var totalSeconds = Math.Max(86400.0, Math.Max(1, activeSub.DurationDays) * 86400.0);
        var ratio = Math.Min(1.0, remainingSeconds / totalSeconds);
        var rawVnd = (long)Math.Ceiling(seatsToAdd * plan.ExtraSeatPriceVnd * ratio);
        var amountVnd = Math.Max(1000L, ((rawVnd + 999L) / 1000L) * 1000L);
        var remDays = Math.Max(1, (int)Math.Ceiling(remainingSeconds / 86400.0));
        return new(ws.Id, ws.Name, activeSub.Id, plan.Id, plan.Name, currentSeats, included, addonSeats, maxSeats, seatsToAdd,
            plan.ExtraSeatPriceVnd, remDays, activeSub.DurationDays, amountVnd, activeSub.EndsUtc.Value);
    }
    public async Task<BusinessOrder> CreateSeatOrder(Guid userId, int seatsToAdd, CancellationToken ct)
    {
        if (!CheckoutReady) throw new BusinessException(503, "Thanh toán chưa mở. Vui lòng quay lại sau.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await Lock("business-billing", ct);
        var quote = await QuoteSeats(userId, seatsToAdd, ct);
        var now = DateTime.UtcNow;
        var pending = await db.BusinessOrders.SingleOrDefaultAsync(x => x.UserId == userId && x.State == "Pending" && x.ExpiresUtc > now, ct);
        if (pending != null)
        {
            if (pending.OrderKind == "SeatAddon" && pending.SeatsCount == seatsToAdd && pending.WorkspaceId == quote.WorkspaceId)
            {
                await tx.CommitAsync(ct);
                return pending;
            }
            throw new BusinessException(409, "Bạn đang có đơn chờ thanh toán. Hãy hoàn tất hoặc hủy đơn đó trước khi tạo đơn mua ghế mới.");
        }
        var order = new BusinessOrder
        {
            UserId = userId,
            WorkspaceId = quote.WorkspaceId,
            PlanId = quote.PlanId,
            OrderKind = "SeatAddon",
            SeatsCount = seatsToAdd,
            PlanName = $"{quote.PlanName} (+{seatsToAdd} ghế thành viên)",
            AmountVnd = quote.AmountVnd,
            ListPriceVnd = quote.AmountVnd,
            DiscountVnd = 0,
            DurationDays = quote.RemainingDays,
            SearchLimit = 0,
            Code = "PR" + Convert.ToHexString(RandomNumberGenerator.GetBytes(5))
        };
        if (quote.EndsUtc < order.ExpiresUtc) order.ExpiresUtc = quote.EndsUtc;
        db.BusinessOrders.Add(order);
        Audit(userId, "SeatAddonOrderCreated", order.Code, $"workspace={quote.WorkspaceId}; +{seatsToAdd} seats; amount={quote.AmountVnd}");
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return order;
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
            var existingSubs=existing.Where(x=>x.OrderKind=="Subscription").ToList();
            if(!string.IsNullOrWhiteSpace(payment.Reference)&&await WasConfirmedManually(payment.Reference,ct))payment.Reason="ReferenceAlreadyConfirmed";
            else if(order.OrderKind=="Subscription"&&existingSubs.Any(x=>x.PlanId!=order.PlanId))payment.Reason="DifferentActivePlan";
            else if(order.OrderKind=="SeatAddon"&&!existingSubs.Any(x=>x.PlanId==order.PlanId&&x.StartsUtc<=now&&x.EndsUtc>now))payment.Reason="DifferentActivePlan";
            else if(await db.BusinessUsers.AnyAsync(x=>x.Id==order.UserId&&x.Disabled,ct))payment.Reason="DisabledAccount";
            else
            {
                Activate(order,payment,existingSubs,now);Audit(null,"PaymentApplied",order.Code,$"SePay {input.Id}");
            }
        }
        if(payment.State!="Applied")Audit(null,"PaymentNeedsReview",input.Id.ToString(),payment.Reason);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        if(payment.State=="Applied"&&order!=null)events?.Publish(order.UserId,"account","plans","orders","team");
        return payment.State;
    }
    public static void ActivateOrderWindow(BusinessOrder order, IEnumerable<BusinessOrder> existingSubscriptions, DateTime now)
    {
        order.State = "Paid";
        order.PaidUtc = now;
        if (order.OrderKind == "SeatAddon")
        {
            var currentSub = existingSubscriptions.FirstOrDefault(x => x.StartsUtc <= now && x.EndsUtc > now);
            order.StartsUtc = now;
            order.EndsUtc = currentSub?.EndsUtc ?? now.AddDays(Math.Max(1, order.DurationDays));
        }
        else
        {
            order.StartsUtc = existingSubscriptions.Select(x => x.EndsUtc!.Value).Append(now).Max();
            order.EndsUtc = order.StartsUtc.Value.AddDays(order.DurationDays);
        }
    }
    private static void Activate(BusinessOrder order,BusinessPayment payment,IEnumerable<BusinessOrder> existing,DateTime now)
    {
        ActivateOrderWindow(order, existing, now);
        payment.OrderId=order.Id;payment.State="Applied";payment.ResolvedUtc=now;
    }
    private async Task<(BusinessPayment Payment,BusinessOrder Order,BusinessUser User,BusinessOrder[] Existing)> ReconcileCandidate(long paymentId,string code,CancellationToken ct)
    {
        if(code==null||!Regex.IsMatch(code,"^PR[A-F0-9]{10}$"))throw new ArgumentException("Mã đơn cần đúng dạng PR và 10 ký tự in hoa.");
        var payment=await db.BusinessPayments.SingleOrDefaultAsync(x=>x.Id==paymentId,ct)??throw new BusinessException(404,"Không tìm thấy giao dịch.");
        var order=await db.BusinessOrders.SingleOrDefaultAsync(x=>x.Code==code,ct)??throw new BusinessException(404,"Không tìm thấy đơn hàng.");
        if(payment.State!="Review")throw new BusinessException(409,"Giao dịch không còn chờ đối soát. Hãy tải lại danh sách.");
        if(!string.IsNullOrWhiteSpace(payment.Reference)&&await WasConfirmedManually(payment.Reference,ct))
            throw new BusinessException(409,"Mã giao dịch này đã được dùng để hoàn thành một đơn.");
        if(!payment.ReceiverVerified||payment.TransferType!="in")throw new BusinessException(409,"Chưa xác minh tiền vào đúng tài khoản nhận. Không thể cấp quyền từ giao dịch này.");
        if(payment.OrderId!=null&&payment.OrderId!=order.Id)throw new BusinessException(409,"Giao dịch đã gắn với đơn khác; không được chuyển quyền sang khách hàng khác.");
        if(order.State is not ("Pending" or "Expired"))throw new BusinessException(409,"Chỉ khớp được đơn chờ thanh toán hoặc hết hạn; không khớp đơn đã hủy, trả tiền hoặc thu hồi.");
        if(order.AmountVnd!=payment.AmountVnd)throw new BusinessException(409,"Số tiền chưa khớp chính xác. Hãy xử lý khoản thiếu/thừa bên ngoài trước.");
        await new CommercialService(db).ValidateReconciliation(order,ct);
        var user=await db.BusinessUsers.SingleAsync(x=>x.Id==order.UserId,ct);if(user.Disabled)throw new BusinessException(409,"Tài khoản khách hàng đang bị khóa.");
        var now=DateTime.UtcNow;
        var existing=await db.BusinessOrders.Where(x=>x.UserId==order.UserId&&x.OrderKind=="Subscription"&&x.State=="Paid"&&x.EndsUtc>now).ToArrayAsync(ct);
        if(order.OrderKind=="Subscription"&&existing.Any(x=>x.PlanId!=order.PlanId))throw new BusinessException(409,"Khách hàng đang có gói khác còn hiệu lực. Chưa thể cấp thêm gói này.");
        if(order.OrderKind=="SeatAddon"&&!existing.Any(x=>x.PlanId==order.PlanId&&x.StartsUtc<=now&&x.EndsUtc>now))throw new BusinessException(409,"Khách hàng không còn kỳ gói Business đang hoạt động để cộng ghế.");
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
        var (ownerId, wsId, role, quotaCap) = await ResolveUsageScope(userId, ct);
        var now=DateTime.UtcNow;
        var active=await db.BusinessOrders.AsNoTracking().SingleOrDefaultAsync(x=>x.UserId==ownerId&&x.OrderKind=="Subscription"&&x.State=="Paid"&&x.StartsUtc<=now&&x.EndsUtc>now,ct);
        var start=active?.StartsUtc??new DateTime(now.Year,now.Month,1,0,0,0,DateTimeKind.Utc);
        var end=active?.EndsUtc??start.AddMonths(1);
        var orderId=active?.Id;
        var poolLimit=active?.SearchLimit??options.FreeSearchLimit;
        var poolUsed=wsId.HasValue
            ? await db.BusinessUsage.CountAsync(x=>!x.Refunded&&x.PeriodStartUtc==start&&x.OrderId==orderId&&(x.WorkspaceId==wsId||(x.WorkspaceId==null&&x.UserId==ownerId)),ct)
            : await db.BusinessUsage.CountAsync(x=>x.UserId==ownerId&&x.OrderId==orderId&&x.PeriodStartUtc==start&&!x.Refunded,ct);
        if(role != "Owner" && quotaCap.HasValue && wsId.HasValue)
        {
            var memberUsed=await db.BusinessUsage.CountAsync(x=>x.UserId==userId&&x.WorkspaceId==wsId&&x.OrderId==orderId&&x.PeriodStartUtc==start&&!x.Refunded,ct);
            var effectiveLimit=Math.Min(poolLimit, quotaCap.Value);
            var effectiveRemaining=Math.Min(Math.Max(0, poolLimit - poolUsed), Math.Max(0, quotaCap.Value - memberUsed));
            var effectiveUsed=Math.Max(memberUsed, effectiveLimit - effectiveRemaining);
            return new((active?.PlanName??"Khám phá miễn phí")+" (Hạn mức thành viên)",effectiveLimit,effectiveUsed,start,end,orderId);
        }
        return new(active?.PlanName??"Khám phá miễn phí",poolLimit,poolUsed,start,end,orderId);
    }
    public async Task<BusinessUsage> ReserveWorkspaceUsageInCurrentTx(Guid userId, CancellationToken ct)
    {
        var user=await db.BusinessUsers.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==userId&&!x.Disabled,ct)
            ?? throw new BusinessException(403,"Tài khoản đã bị khóa.");
        var (ownerId, wsId, role, quotaCap) = await ResolveUsageScope(userId, ct);
        var now=DateTime.UtcNow;
        var active=await db.BusinessOrders.AsNoTracking().SingleOrDefaultAsync(x=>x.UserId==ownerId&&x.OrderKind=="Subscription"&&x.State=="Paid"&&x.StartsUtc<=now&&x.EndsUtc>now,ct);
        var start=active?.StartsUtc??new DateTime(now.Year,now.Month,1,0,0,0,DateTimeKind.Utc);
        var orderId=active?.Id;
        var poolLimit=active?.SearchLimit??options.FreeSearchLimit;
        var poolUsed=wsId.HasValue
            ? await db.BusinessUsage.CountAsync(x=>!x.Refunded&&x.PeriodStartUtc==start&&x.OrderId==orderId&&(x.WorkspaceId==wsId||(x.WorkspaceId==null&&x.UserId==ownerId)),ct)
            : await db.BusinessUsage.CountAsync(x=>x.UserId==ownerId&&x.OrderId==orderId&&x.PeriodStartUtc==start&&!x.Refunded,ct);
        if(poolUsed >= poolLimit)
            throw new BusinessException(402, role == "Owner"
                ? "Bạn đã dùng hết lượt tìm kiếm/nghiên cứu của kỳ này. Hãy xem gói dịch vụ."
                : "Không gian làm việc đã dùng hết bể hạn mức chung của kỳ này. Hãy báo chủ không gian gia hạn gói.");
        if(role != "Owner" && quotaCap.HasValue && wsId.HasValue)
        {
            var memberUsed=await db.BusinessUsage.CountAsync(x=>x.UserId==userId&&x.WorkspaceId==wsId&&x.OrderId==orderId&&x.PeriodStartUtc==start&&!x.Refunded,ct);
            if(memberUsed >= quotaCap.Value)
                throw new BusinessException(402, $"Bạn đã đạt trần hạn mức cá nhân ({memberUsed}/{quotaCap.Value} lượt) được phân bổ trong kỳ này.");
        }
        var usage=new BusinessUsage{UserId=userId,WorkspaceId=wsId,OrderId=orderId,PeriodStartUtc=start};
        db.BusinessUsage.Add(usage);
        return usage;
    }
    public async Task<Guid> ReserveSearch(Guid userId,CancellationToken ct)
    {
        var lockKey = await GetUsageLockResource(userId, ct);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock(lockKey,ct);
        var usage=await ReserveWorkspaceUsageInCurrentTx(userId,ct);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return usage.Id;
    }
    public async Task<SubscriptionOverview> Subscription(Guid userId,CancellationToken ct)
    {
        var (ownerId, _, role, _) = await ResolveUsageScope(userId, ct);
        var current=await Entitlements(userId,ct);var now=DateTime.UtcNow;
        var paid=db.BusinessOrders.AsNoTracking().Where(x=>x.UserId==ownerId&&x.OrderKind=="Subscription"&&x.State=="Paid"&&x.EndsUtc>now);
        var reservedPlan=await paid.OrderBy(x=>x.StartsUtc).Select(x=>(Guid?)x.PlanId).FirstOrDefaultAsync(ct);
        var paidUntil=await paid.MaxAsync(x=>x.EndsUtc,ct);
        var future=paid.Where(x=>x.StartsUtc>now);
        var upcoming=await future.OrderBy(x=>x.StartsUtc).ThenBy(x=>x.Id).Take(10)
            .Select(x=>new SubscriptionPeriod(x.Id,x.PlanId,x.Code,x.PlanName,x.SearchLimit,x.StartsUtc,x.EndsUtc)).ToArrayAsync(ct);
        var pending = role == "Owner"
            ? await db.BusinessOrders.AsNoTracking().Where(x=>x.UserId==userId&&x.State=="Pending"&&x.ExpiresUtc>now)
                .Select(x=>new PendingPurchase(x.Id,x.PlanId,x.Code,x.PlanName,x.AmountVnd,x.ExpiresUtc)).SingleOrDefaultAsync(ct)
            : null;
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

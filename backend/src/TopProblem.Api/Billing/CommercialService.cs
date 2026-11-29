using System.Data;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record DiscountInput(string Code,string Name,int Percent,int MaxRedemptions,DateTimeOffset StartsUtc,DateTimeOffset EndsUtc,
    bool FirstPurchaseOnly=true,Guid? PlanId=null,string? EligibleEmail=null);
public sealed record DiscountState(bool Enabled);
public sealed record PriceQuote(Guid PlanId,string PlanName,long ListPriceVnd,long DiscountVnd,long AmountVnd,string? DiscountCode,Guid? DiscountId,DateTime? DiscountEndsUtc);
public sealed record PlanProposal(Guid Id,string Name,string Audience,string Description,long PriceVnd,int DurationDays,int SearchLimit,bool Recommended=false,
    string PlanTier="Personal",int IncludedSeats=1,int MaxSeats=1,long ExtraSeatPriceVnd=0);

public sealed class CommercialService(ProblemDbContext db)
{
    public static IReadOnlyList<PlanProposal> Proposals { get; } = [
        new(new("939ce9bd-c782-4a55-855e-7e3ff399e001"),"Explorer","Sinh viên & người thử ý tưởng","Thu hẹp một lĩnh vực, tìm nỗi đau và đọc bằng chứng trước khi quyết định nghiên cứu tiếp.",149000,30,30),
        new(new("939ce9bd-c782-4a55-855e-7e3ff399e002"),"Founder","Founder & người xây sản phẩm","Đào sâu nhiều giả thuyết, đối chiếu nhu cầu và feedback trong một chu kỳ nghiên cứu.",399000,30,100,true),
        new(new("939ce9bd-c782-4a55-855e-7e3ff399e003"),"Research Pro","Người nghiên cứu thường xuyên","Hạn mức lớn hơn cho nghiên cứu thị trường và feedback doanh nghiệp. Một tài khoản cá nhân.",999000,30,300)
    ];

    public static PlanProposal BusinessTeamProposal { get; } =
        new(new("939ce9bd-c782-4a55-855e-7e3ff399e004"),"Business Team","Doanh nghiệp & đội ngũ xử lý vấn đề",
            "Không gian cộng tác từ 5 thành viên (hỗ trợ mua thêm ghế), dùng chung hạn mức nghiên cứu, phân quyền RBAC theo module và điều phối công việc trên Kanban nhóm.",
            1990000,30,500,false,"Business",5,50,99000);
    public static string? NormalizeCode(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var code=value.Trim().ToUpperInvariant();
        if(!Regex.IsMatch(code,"^[A-Z0-9][A-Z0-9_-]{2,31}$"))throw new ArgumentException("Mã ưu đãi gồm 3–32 ký tự chữ, số, gạch ngang hoặc gạch dưới.");
        return code;
    }
    // Read-only estimate. CreateOrder calls this again while holding business-billing's transaction lock.
    public async Task<PriceQuote> Quote(Guid userId,Guid planId,string? code,CancellationToken ct)
    {
        if(!await db.BusinessUsers.AnyAsync(x=>x.Id==userId&&!x.Disabled,ct))throw new BusinessException(403,"Tài khoản không khả dụng.");
        var plan=await db.BusinessPlans.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==planId&&x.Published,ct)??throw new BusinessException(404,"Gói chưa được mở bán.");
        code=NormalizeCode(code);
        if(code==null)return new(plan.Id,plan.Name,plan.PriceVnd,0,plan.PriceVnd,null,null,null);
        var now=DateTime.UtcNow;
        var discount=await db.Set<BusinessDiscount>().AsNoTracking().SingleOrDefaultAsync(x=>x.Code==code,ct);
        if(discount==null||!discount.Enabled||discount.StartsUtc>now||discount.EndsUtc<=now||
            discount.PlanId.HasValue&&discount.PlanId!=planId||discount.EligibleUserId.HasValue&&discount.EligibleUserId!=userId)
            throw new BusinessException(400,"Mã ưu đãi không khả dụng cho tài khoản hoặc gói này.");
        if(discount.FirstPurchaseOnly&&await db.BusinessOrders.AnyAsync(x=>x.UserId==userId&&x.PaidUtc!=null,ct))
            throw new BusinessException(409,"Ưu đãi chỉ áp dụng lần thanh toán đầu tiên.");
        var reservations=db.BusinessOrders.Where(x=>x.DiscountId==discount.Id&&(x.PaidUtc!=null||x.State=="Pending"&&x.ExpiresUtc>now));
        if(await reservations.AnyAsync(x=>x.UserId==userId,ct))throw new BusinessException(409,"Tài khoản đã dùng hoặc đang giữ chỗ mã này. Kiểm tra đơn đang chờ.");
        if(await reservations.CountAsync(ct)>=discount.MaxRedemptions)throw new BusinessException(409,"Ưu đãi đã hết lượt hoặc các lượt còn lại đang được giữ trong đơn chờ.");
        var reduction=plan.PriceVnd*discount.Percent/100;
        var finalAmount=plan.PriceVnd-reduction;
        if(finalAmount is >0 and <1000)throw new BusinessException(400,"Giá sau ưu đãi phải bằng 0đ hoặc từ 1.000đ.");
        return new(plan.Id,plan.Name,plan.PriceVnd,reduction,finalAmount,code,discount.Id,discount.EndsUtc);
    }
    public async Task<BusinessDiscount> CreateDiscount(Guid actor,DiscountInput input,CancellationToken ct)
    {
        var code=NormalizeCode(input.Code)??throw new ArgumentException("Cần mã ưu đãi.");
        if(string.IsNullOrWhiteSpace(input.Name)||input.Name.Length>100||input.Percent is <1 or >100||input.MaxRedemptions is <1 or >10000||
            input.EndsUtc<=input.StartsUtc||input.EndsUtc<=DateTimeOffset.UtcNow||input.EndsUtc-input.StartsUtc>TimeSpan.FromDays(366)||input.EligibleEmail?.Length>254)
            throw new ArgumentException("Kiểm tra tên, mức giảm 1–100%, số lượt 1–10.000 và thời gian không quá 366 ngày.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await BillingLock(ct);
        if(await db.Set<BusinessDiscount>().AnyAsync(x=>x.Code==code,ct))throw new BusinessException(409,"Mã ưu đãi đã tồn tại.");
        if(input.PlanId.HasValue&&!await db.BusinessPlans.AnyAsync(x=>x.Id==input.PlanId,ct))throw new ArgumentException("Không tìm thấy gói áp dụng.");
        Guid? eligible=null;
        if(!string.IsNullOrWhiteSpace(input.EligibleEmail)){
            var email=input.EligibleEmail.Trim().ToLowerInvariant();
            eligible=await db.BusinessUsers.Where(x=>x.Email==email&&!x.Disabled).Select(x=>(Guid?)x.Id).SingleOrDefaultAsync(ct)
                ??throw new ArgumentException("Email phải thuộc tài khoản đã đăng ký và đang hoạt động.");
        }
        var discount=new BusinessDiscount{Code=code,Name=input.Name.Trim(),Percent=input.Percent,MaxRedemptions=input.MaxRedemptions,
            StartsUtc=input.StartsUtc.UtcDateTime,EndsUtc=input.EndsUtc.UtcDateTime,FirstPurchaseOnly=input.FirstPurchaseOnly,PlanId=input.PlanId,EligibleUserId=eligible};
        db.Add(discount);db.BusinessAudit.Add(new(){ActorId=actor,Action="DiscountCreated",Target=code,Note=$"Draft; {input.Percent}%; max={input.MaxRedemptions}"});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return discount;
    }
    public async Task SetEnabled(Guid actor,Guid id,bool enabled,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await BillingLock(ct);
        var discount=await db.Set<BusinessDiscount>().SingleOrDefaultAsync(x=>x.Id==id,ct)??throw new BusinessException(404,"Không tìm thấy ưu đãi.");
        if(enabled&&discount.EndsUtc<=DateTime.UtcNow)throw new BusinessException(409,"Ưu đãi đã hết hạn.");
        discount.Enabled=enabled;db.BusinessAudit.Add(new(){ActorId=actor,Action="DiscountStateChanged",Target=discount.Code,Note=$"enabled={enabled}; existing orders preserved"});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    public async Task DeleteDiscount(Guid actor,Guid id,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await BillingLock(ct);
        var discount=await db.Set<BusinessDiscount>().SingleOrDefaultAsync(x=>x.Id==id,ct)??throw new BusinessException(404,"Không tìm thấy mã ưu đãi.");
        if(await db.BusinessOrders.AnyAsync(x=>x.DiscountId==id,ct))
            throw new BusinessException(409,"Mã ưu đãi đã gắn với đơn hàng — hãy gạt công tắc Tắt mã thay vì xóa.");
        db.Remove(discount);
        db.BusinessAudit.Add(new(){ActorId=actor,Action="DiscountDeleted",Target=discount.Code,Note=discount.Name});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    public async Task<int> InstallDraftPlans(Guid actor,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await BillingLock(ct);
        var created=0;
        foreach(var p in Proposals){
            if(await db.BusinessPlans.AnyAsync(x=>x.Id==p.Id,ct))continue;
            db.BusinessPlans.Add(new(){Id=p.Id,Name=p.Name,Description=p.Description,PriceVnd=p.PriceVnd,DurationDays=p.DurationDays,SearchLimit=p.SearchLimit});created++;
        }
        if(created>0)db.BusinessAudit.Add(new(){ActorId=actor,Action="PlanTemplatesInstalled",Target="vietnam-beta-2026",Note=$"{created} draft plans; existing plans unchanged"});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return created;
    }
    public async Task<BusinessPlan> InstallBusinessDraftPlan(Guid actor,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await BillingLock(ct);
        var b=BusinessTeamProposal;
        var existing=await db.BusinessPlans.SingleOrDefaultAsync(x=>x.Id==b.Id,ct);
        if(existing!=null){await tx.CommitAsync(ct);return existing;}
        var plan=new BusinessPlan{Id=b.Id,Name=b.Name,Description=b.Description,PriceVnd=b.PriceVnd,DurationDays=b.DurationDays,SearchLimit=b.SearchLimit,
            PlanTier=b.PlanTier,IncludedSeats=b.IncludedSeats,MaxSeats=b.MaxSeats,ExtraSeatPriceVnd=b.ExtraSeatPriceVnd};
        db.BusinessPlans.Add(plan);
        db.BusinessAudit.Add(new(){ActorId=actor,Action="BusinessPlanTemplateInstalled",Target=plan.Id.ToString(),Note=$"{plan.Name}; seats={plan.IncludedSeats}/{plan.MaxSeats}"});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return plan;
    }
    private Task BillingLock(CancellationToken ct)=>db.Database.ExecuteSqlRawAsync("DECLARE @r int; EXEC @r=sp_getapplock @Resource='business-billing', @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Business transaction busy',1;",ct);

    public async Task ValidateReconciliation(BusinessOrder order,CancellationToken ct)
    {
        if(order.DiscountId is not {} id)return;
        var discount=await db.Set<BusinessDiscount>().AsNoTracking().SingleAsync(x=>x.Id==id,ct);
        var now=DateTime.UtcNow;
        var others=db.BusinessOrders.Where(x=>x.Id!=order.Id&&x.DiscountId==id&&(x.PaidUtc!=null||x.State=="Pending"&&x.ExpiresUtc>now));
        if(await others.AnyAsync(x=>x.UserId==order.UserId,ct)||await others.CountAsync(ct)>=discount.MaxRedemptions)
            throw new BusinessException(409,"Lượt ưu đãi của đơn đã hết hạn đã được sử dụng hoặc giữ bởi đơn khác. Cần xử lý thanh toán bên ngoài.");
        if(discount.FirstPurchaseOnly&&await db.BusinessOrders.AnyAsync(x=>x.Id!=order.Id&&x.UserId==order.UserId&&x.PaidUtc!=null,ct))
            throw new BusinessException(409,"Khách đã thanh toán đơn khác; không còn đủ điều kiện ưu đãi lần mua đầu.");
        // The original order's price remains binding. Disabled/ended campaigns may still be reconciled,
        // but never at the expense of another reservation or a second redemption by the same user.
    }
}

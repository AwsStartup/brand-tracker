using Microsoft.EntityFrameworkCore;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record BillingFilter(string? Q=null,string? State=null,DateTime? From=null,DateTime? To=null,int Page=1);
public sealed class BillingQueries(ProblemDbContext db)
{
    public async Task<object> Usage(Guid userId, int page, CancellationToken ct)
    {
        const int pageSize = 10;
        if (page is < 1 or > 10000) throw new ArgumentException("Trang không hợp lệ.");
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == userId, ct))
            throw new BusinessException(404, "Không tìm thấy tài khoản.");

        var now = DateTime.UtcNow;
        var periods = await db.BusinessOrders.AsNoTracking()
            .Where(o => o.UserId == userId && o.OrderKind == "Subscription" && o.State == "Paid" && o.EndsUtc > now)
            .OrderBy(o => o.StartsUtc).ThenBy(o => o.Id).Take(10)
            .Select(o => new { o.PlanName, o.StartsUtc, o.EndsUtc, o.SearchLimit }).ToArrayAsync(ct);
        var query = db.BusinessUsage.AsNoTracking().Where(u => u.UserId == userId);
        var items = await query.OrderByDescending(u => u.CreatedUtc).ThenByDescending(u => u.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(u => new
            {
                u.Id, u.CreatedUtc, u.Refunded,
                PlanName = db.BusinessOrders.Where(o => o.Id == u.OrderId).Select(o => o.PlanName).FirstOrDefault(),
                Kind = db.LiveResearchRuns.Any(r => r.UsageId == u.Id) ? "Collection" :
                    db.ResearchAnswerRuns.Any(r => r.UsageId == u.Id) ? "Analysis" : "Usage"
            }).ToArrayAsync(ct);
        return new { items, periods, page, pageSize, total = await query.CountAsync(ct) };
    }

    private static void Validate(BillingFilter filter,string[] states)
    {
        if(filter.Q?.Length>120||filter.Page is <1 or >10000||(!string.IsNullOrEmpty(filter.State)&&!states.Contains(filter.State))||filter.From>=filter.To)
            throw new ArgumentException("Bộ lọc không hợp lệ: tối đa 120 ký tự, trạng thái hợp lệ, ngày bắt đầu trước ngày kết thúc (không bao gồm ngày kết thúc).");
    }
    public async Task<object> Orders(BillingFilter f,CancellationToken ct)
    {
        Validate(f,["Pending","Paid","Expired","Cancelled","Revoked"]);var now=DateTime.UtcNow;var term=f.Q?.Trim();
        var query=from o in db.BusinessOrders.AsNoTracking() join u in db.BusinessUsers on o.UserId equals u.Id
            select new {o.Id,o.Code,o.UserId,CustomerName=u.Name,CustomerEmail=u.Email,o.PlanName,o.AmountVnd,o.DurationDays,o.SearchLimit,o.CreatedUtc,o.ExpiresUtc,o.PaidUtc,o.StartsUtc,o.EndsUtc,o.ResolutionNote,
                State=o.State=="Pending"&&o.ExpiresUtc<=now?"Expired":o.State};
        if(!string.IsNullOrEmpty(term))query=query.Where(x=>x.Code.Contains(term)||x.CustomerEmail.Contains(term)||x.CustomerName.Contains(term));
        if(!string.IsNullOrEmpty(f.State))query=query.Where(x=>x.State==f.State);
        if(f.From.HasValue)query=query.Where(x=>x.CreatedUtc>=f.From);
        if(f.To.HasValue)query=query.Where(x=>x.CreatedUtc<f.To);
        var total=await query.CountAsync(ct);var paid=await query.Where(x=>x.PaidUtc!=null).SumAsync(x=>(long?)x.AmountVnd,ct)??0;
        return new{total,page=f.Page,pageSize=50,confirmedGrossVnd=paid,items=await query.OrderByDescending(x=>x.CreatedUtc).ThenBy(x=>x.Id).Skip((f.Page-1)*50).Take(50).ToListAsync(ct)};
    }
    public async Task<object> Payments(BillingFilter f,CancellationToken ct)
    {
        Validate(f,["Review","Reviewed","Applied"]);var term=f.Q?.Trim();var paymentId=long.TryParse(term,out var id)?id:-1;
        var query=from p in db.BusinessPayments.AsNoTracking()
            join order in db.BusinessOrders on p.OrderId equals order.Id into orders from order in orders.DefaultIfEmpty()
            join user in db.BusinessUsers on order.UserId equals user.Id into users from user in users.DefaultIfEmpty()
            join actor in db.BusinessUsers on p.ResolvedBy equals actor.Id into actors from actor in actors.DefaultIfEmpty()
            select new {p.Id,p.OrderId,OrderCode=order==null?null:order.Code,CustomerEmail=user==null?null:user.Email,CustomerName=user==null?null:user.Name,
                p.AmountVnd,p.State,p.Reason,p.Reference,p.ReceivedUtc,p.TransferContent,p.TransferType,p.ReceiverVerified,p.AccountSuffix,p.ResolvedUtc,p.ResolutionNote,
                ResolvedByName=actor==null?null:actor.Name};
        if(!string.IsNullOrEmpty(term))query=query.Where(x=>x.Id==paymentId||x.Reference.Contains(term)||(x.OrderCode!=null&&x.OrderCode.Contains(term))||(x.CustomerEmail!=null&&x.CustomerEmail.Contains(term))||x.TransferContent.Contains(term));
        if(!string.IsNullOrEmpty(f.State))query=query.Where(x=>x.State==f.State);
        if(f.From.HasValue)query=query.Where(x=>x.ReceivedUtc>=f.From);
        if(f.To.HasValue)query=query.Where(x=>x.ReceivedUtc<f.To);
        return new{total=await query.CountAsync(ct),page=f.Page,pageSize=50,items=await query.OrderByDescending(x=>x.ReceivedUtc).ThenByDescending(x=>x.Id).Skip((f.Page-1)*50).Take(50).ToListAsync(ct)};
    }
}

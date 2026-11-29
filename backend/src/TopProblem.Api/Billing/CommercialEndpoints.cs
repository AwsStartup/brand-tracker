using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class CommercialEndpoints
{
    public static void MapCommercialEndpoints(this WebApplication app)
    {
        app.MapBusinessInsights();
        app.MapPost("/api/billing/quote",(OrderInput input,HttpContext c,ProblemDbContext db,CancellationToken ct)=>
            new CommercialService(db).Quote(BusinessEndpoints.UserId(c),input.PlanId,input.DiscountCode,ct));
        app.MapPost("/api/admin/plan-templates",async(HttpContext c,ProblemDbContext db,CancellationToken ct)=>
            new{created=await new CommercialService(db).InstallDraftPlans(BusinessEndpoints.UserId(c),ct)});
        app.MapGet("/api/admin/discounts",async(ProblemDbContext db,CancellationToken ct)=>{
            var now=DateTime.UtcNow;
            return await db.Set<BusinessDiscount>().AsNoTracking().OrderByDescending(x=>x.EndsUtc).ThenBy(x=>x.Code).Take(200).Select(x=>new{
                x.Id,x.Code,x.Name,x.Percent,x.MaxRedemptions,x.StartsUtc,x.EndsUtc,x.Enabled,x.FirstPurchaseOnly,x.PlanId,
                eligibleEmail=db.BusinessUsers.Where(u=>u.Id==x.EligibleUserId).Select(u=>u.Email).FirstOrDefault(),
                paid=db.BusinessOrders.Count(o=>o.DiscountId==x.Id&&o.PaidUtc!=null),
                reserved=db.BusinessOrders.Count(o=>o.DiscountId==x.Id&&o.State=="Pending"&&o.ExpiresUtc>now)
            }).ToArrayAsync(ct);
        });
        app.MapPost("/api/admin/discounts",(DiscountInput input,HttpContext c,ProblemDbContext db,CancellationToken ct)=>
            new CommercialService(db).CreateDiscount(BusinessEndpoints.UserId(c),input,ct));
        app.MapPost("/api/admin/discounts/{id:guid}/state",async(Guid id,DiscountState input,HttpContext c,ProblemDbContext db,CancellationToken ct)=>{
            await new CommercialService(db).SetEnabled(BusinessEndpoints.UserId(c),id,input.Enabled,ct);return Results.NoContent();
        });
        app.MapDelete("/api/admin/discounts/{id:guid}",async(Guid id,HttpContext c,ProblemDbContext db,CancellationToken ct)=>{
            await new CommercialService(db).DeleteDiscount(BusinessEndpoints.UserId(c),id,ct);return Results.NoContent();
        });
    }
}

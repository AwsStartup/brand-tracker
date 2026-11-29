using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public sealed record UnitEconomicsInput(long PriceVnd,int Credits,int DiscountPercent=0,decimal UtilizationPercent=100,
    decimal CostPerCreditVnd=1000,decimal PaymentFeePercent=2,long SupportCostVnd=20000,decimal TargetMarginPercent=70);
public sealed record UnitEconomicsResult(long NetRevenueVnd,decimal VariableCostVnd,decimal ContributionVnd,decimal MarginPercent,
    decimal MaximumCostPerCreditVnd,bool MeetsTarget,string Basis="scenario-not-measured-profit");
public static class BusinessInsights
{
    public static UnitEconomicsResult Calculate(UnitEconomicsInput p)
    {
        if(p.PriceVnd is <1000 or >100000000||p.Credits is <1 or >100000||p.DiscountPercent is <0 or >40||
            p.UtilizationPercent is <=0 or >100||p.CostPerCreditVnd is <0 or >1000000||p.PaymentFeePercent is <0 or >20||
            p.SupportCostVnd is <0 or >100000000||p.TargetMarginPercent is <0 or >=100)
            throw new ArgumentException("Kiểm tra giá, lượt, giảm giá 0–40%, mức sử dụng 1–100% và các chi phí giả định.");
        var net=p.PriceVnd-p.PriceVnd*p.DiscountPercent/100;var used=p.Credits*p.UtilizationPercent/100;
        var fee=net*p.PaymentFeePercent/100;var cost=used*p.CostPerCreditVnd+fee+p.SupportCostVnd;
        var contribution=net-cost;var margin=contribution/net*100;
        var ceiling=(net*(1-p.TargetMarginPercent/100)-fee-p.SupportCostVnd)/used;
        return new(net,decimal.Round(cost,2),decimal.Round(contribution,2),decimal.Round(margin,2),decimal.Round(ceiling,2),margin>=p.TargetMarginPercent);
    }
    public static void MapBusinessInsights(this WebApplication app)
    {
        app.MapPost("/api/admin/business/economics",(UnitEconomicsInput input)=>Calculate(input));
        app.MapGet("/api/admin/business/health",async(ProblemDbContext db,BusinessOptions billing,EmailOptions email,IConfiguration config,CancellationToken ct)=>
        {
            var now=DateTime.UtcNow;var since=now.AddDays(-30);var paid=db.BusinessOrders.AsNoTracking().Where(o=>o.PaidUtc!=null);
            var customers=db.BusinessUsers.Where(u=>u.Role=="Member"&&!u.Disabled);
            var total=await customers.CountAsync(ct);var buyers=await customers.CountAsync(u=>paid.Any(o=>o.UserId==u.Id),ct);
            var newUsers=customers.Where(u=>u.CreatedUtc>=since);var registered=await newUsers.CountAsync(ct);
            var converted=await newUsers.CountAsync(u=>paid.Any(o=>o.UserId==u.Id),ct);
            var due=paid.Where(o=>o.State=="Paid"&&o.EndsUtc>=since&&o.EndsUtc<=now);
            var dueCount=await due.CountAsync(ct);
            var renewed=await due.CountAsync(o=>paid.Any(n=>n.Id!=o.Id&&n.UserId==o.UserId&&n.StartsUtc==o.EndsUtc&&n.State=="Paid"),ct);
            var orders=paid.Where(o=>o.PaidUtc>=since);var usage=db.BusinessUsage.Where(u=>u.CreatedUtc>=since);
            var answers=db.ResearchAnswerRuns.Where(r=>r.CreatedUtc>=since);
            return new {
                sinceUtc=since,asOfUtc=now,customers=total,payingCustomers=buyers,registered,converted,
                conversionPercent=registered==0?(double?)null:Math.Round(100d*converted/registered,1),
                renewalEligiblePeriods=dueCount,renewedPeriods=renewed,renewalPercent=dueCount==0?(double?)null:Math.Round(100d*renewed/dueCount,1),
                collectedVnd=await orders.SumAsync(o=>(long?)o.AmountVnd,ct)??0,discountVnd=await orders.SumAsync(o=>(long?)o.DiscountVnd,ct)??0,
                chargedActions=await usage.CountAsync(u=>!u.Refunded,ct),refundedActions=await usage.CountAsync(u=>u.Refunded,ct),
                answerRuns=await answers.CountAsync(ct),cachedAnswers=await answers.CountAsync(r=>r.CachedFromId!=null,ct),
                inputTokens=await answers.SumAsync(r=>(long?)r.InputTokens,ct)??0,outputTokens=await answers.SumAsync(r=>(long?)r.OutputTokens,ct)??0,
                incompleteUsage=await answers.CountAsync(r=>r.UsageIncomplete,ct),
                measuredCostVnd=(decimal?)null,costStatus="Chưa đủ telemetry chi phí AI, browser, nguồn và hỗ trợ; dùng mô phỏng để lập kế hoạch.",
                readiness=new{paymentConfigured=billing.PaymentReady,checkoutEnabled=billing.CheckoutEnabled,
                    emailReady=email.Ready,jobsEnabled=config.GetValue("Jobs:Enabled",true),
                    publishedPlans=await db.BusinessPlans.CountAsync(p=>p.Published,ct),privateWorkspaces=false,topUps=false,automaticRenewal=false}
            };
        });
    }
}

using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public static class ResearchMeasurementEndpoints
{
    public static void MapResearchMeasurementEndpoints(this WebApplication app)
    {
        app.MapGet("/api/account/research-feedback/{id:guid}",async(Guid id,HttpContext c,ResearchFeedbackService service,CancellationToken ct)=>
            await service.Read(id,BusinessEndpoints.UserId(c),ct));
        app.MapPut("/api/account/research-feedback/{id:guid}",async(Guid id,ResearchFeedbackInput input,HttpContext c,ResearchFeedbackService service,CancellationToken ct)=>
        {await service.Save(id,BusinessEndpoints.UserId(c),input,ct);return Results.NoContent();});
        app.MapDelete("/api/account/research-feedback/{id:guid}",async(Guid id,HttpContext c,ResearchFeedbackService service,CancellationToken ct)=>
        {await service.Remove(id,BusinessEndpoints.UserId(c),ct);return Results.NoContent();});
        app.MapGet("/api/admin/business/research-metrics",ReadMetrics);
    }
    public static async Task<object> ReadMetrics(ProblemDbContext db,CancellationToken ct)
    {
        var since=DateTime.UtcNow.AddDays(-30);
        // Explicit bounded window; no question/comment text, provider secrets or email addresses are loaded.
        var rows=await (from r in db.ResearchAnswerRuns.AsNoTracking().Where(r=>r.CreatedUtc>=since)
            join cost in db.Set<ResearchCostSnapshot>().AsNoTracking() on r.Id equals cost.RunId into costs
            from cost in costs.DefaultIfEmpty()
            orderby r.CreatedUtc descending,r.Id descending
            select new {Run=new ResearchAnswerRun{Id=r.Id,OwnerKey=r.OwnerKey,CreatedUtc=r.CreatedUtc,State=r.State,CachedFromId=r.CachedFromId,
                UsageId=r.UsageId,ProviderCalls=r.ProviderCalls,InputTokens=r.InputTokens,OutputTokens=r.OutputTokens,
                EmbeddingRequests=r.EmbeddingRequests,UsageIncomplete=r.UsageIncomplete},Cost=cost})
            .Take(10001).ToArrayAsync(ct);
        var truncated=rows.Length>10000;rows=rows.Take(10000).ToArray();
        var ids=rows.Select(x=>x.Run.Id).ToArray();
        var votes=await db.Set<ResearchFeedback>().AsNoTracking().Where(f=>ids.Contains(f.RunId)).ToArrayAsync(ct);
        var usageIds=rows.Where(x=>x.Run.UsageId!=null).Select(x=>x.Run.UsageId!.Value).ToArray();
        var refunds=await db.BusinessUsage.Where(u=>usageIds.Contains(u.Id)&&u.Refunded).Select(u=>u.Id).ToArrayAsync(ct);
        var owners=rows.Select(x=>x.Run.OwnerKey).Distinct().ToArray();
        var memberOwners=await db.BusinessUsers.Where(u=>u.Role=="Member"&&owners.Contains(u.Id.ToString().Replace("-","")))
            .Select(u=>u.Id).ToArrayAsync(ct);var members=memberOwners.Select(id=>id.ToString("N")).ToHashSet();
        var eligible=rows.Where(x=>x.Run.CachedFromId==null&&x.Run.State=="Complete"&&members.Contains(x.Run.OwnerKey)).Select(x=>x.Run.Id).ToHashSet();
        var eligibleVotes=votes.Where(v=>eligible.Contains(v.RunId)).ToArray();var useful=eligibleVotes.Count(v=>v.Rating=="Useful");
        var ledger=rows.Select(x=>new {x.Run.Id,x.Run.CreatedUtc,x.Run.State,x.Run.ProviderCalls,x.Run.InputTokens,x.Run.OutputTokens,
            x.Run.UsageIncomplete,x.Run.EmbeddingRequests,x.Run.CachedFromId,
            refunded=x.Run.UsageId!=null&&refunds.Contains(x.Run.UsageId.Value),x.Cost?.Provider,x.Cost?.Model,x.Cost?.RateVersion,
            estimate=ResearchCosting.Estimate(x.Run,x.Cost)}).ToArray();
        var priced=ledger.Where(x=>x.estimate.EstimatedAiVnd!=null).ToArray();
        return new {sinceUtc=since,sampledRuns=rows.Length,truncated,limit=10000,
            configuredRateEstimateVnd=priced.Length==0?(decimal?)null:priced.Sum(x=>x.estimate.EstimatedAiVnd!.Value),
            pricedRuns=priced.Length,unknownCostRuns=ledger.Length-priced.Length,
            inputTokens=ledger.Sum(x=>x.InputTokens),outputTokens=ledger.Sum(x=>x.OutputTokens),
            incompleteRuns=ledger.Count(x=>x.UsageIncomplete),embeddingRequests=ledger.Sum(x=>x.EmbeddingRequests),
            cacheRuns=ledger.Count(x=>x.CachedFromId!=null),refundedRuns=ledger.Count(x=>x.refunded),
            basis="configured-generation-token-rate-not-provider-invoice",
            excludedCosts=new[]{"EmbeddingTokens","ProviderCachedTokenDiscounts","BrowserAndSources","Storage","Support","Taxes"},
            quality=new{eligibleAnswers=eligible.Count,ratedAnswers=eligibleVotes.Length,usefulAnswers=useful,
                partialAnswers=eligibleVotes.Count(v=>v.Rating=="Partial"),notUsefulAnswers=eligibleVotes.Count(v=>v.Rating=="NotUseful"),
                responsePercent=eligible.Count==0?(double?)null:Math.Round(100d*eligibleVotes.Length/eligible.Count,1),
                usefulAmongRatedPercent=eligibleVotes.Length==0?(double?)null:Math.Round(100d*useful/eligibleVotes.Length,1),
                excludedRatings=votes.Length-eligibleVotes.Length,
                reasons=eligibleVotes.Where(v=>v.Reason!=null).GroupBy(v=>v.Reason).Select(g=>new{reason=g.Key,count=g.Count()}).ToArray()},
            items=ledger.Take(30)};
    }
}

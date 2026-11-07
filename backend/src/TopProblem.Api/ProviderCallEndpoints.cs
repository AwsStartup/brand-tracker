using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;
public static class ProviderCallEndpoints
{
    public static void MapProviderCallEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/business/provider-calls",Read);
    }
    public static async Task<object> Read(ProblemDbContext db,int? offset,string? kind,Guid? runId,CancellationToken ct)
    {
        var skip=offset??0;if(skip is <0 or >5000||kind is not(null or "all" or "Generation" or "Embedding" or "EmbeddingCache"))throw new ArgumentException("Bộ lọc nhật ký không hợp lệ.");
        var since=DateTime.UtcNow.AddDays(-30);var query=db.Set<ProviderCall>().AsNoTracking().Where(c=>c.StartedUtc>=since);
        if(kind is not(null or "all"))query=query.Where(c=>c.Kind==kind);if(runId.HasValue)query=query.Where(c=>c.RunId==runId);
        var total=await query.CountAsync(ct);var rows=await query.OrderByDescending(c=>c.StartedUtc).ThenByDescending(c=>c.Id).Skip(skip).Take(25).ToArrayAsync(ct);
        return new{sinceUtc=since,total,offset=skip,nextOffset=skip+25<total&&skip+25<=5000?(int?)(skip+25):null,
            capped=total>5025,basis="configured-full-input-rate-estimate-not-invoice",
            items=rows.Select(c=>new{c.Id,c.RunId,c.Provider,c.Model,c.ReturnedModel,c.Operation,c.Kind,c.State,c.ProviderState,
                c.StartedUtc,c.FinishedUtc,c.DurationMs,c.HttpStatus,c.RequestId,c.ResponseId,c.InputTokens,c.OutputTokens,c.TotalTokens,
                c.CachedInputTokens,c.ReasoningTokens,c.ErrorCode,c.RateVersion,estimatedVnd=ProviderCallCosts.Estimate(c)})};
    }
}

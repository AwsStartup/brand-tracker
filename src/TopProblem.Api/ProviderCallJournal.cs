using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public sealed class ProviderCallJournal(IServiceScopeFactory scopes,ResearchCostOptions options,ILogger<ProviderCallJournal> logger):IProviderCallJournal
{
    public async Task<Guid> StartAsync(Guid runId,string provider,string model,string operation,string kind,CancellationToken ct)
    {
        await using var scope=scopes.CreateAsyncScope();var db=scope.ServiceProvider.GetRequiredService<ProblemDbContext>();db.Database.SetCommandTimeout(5);
        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);timeout.CancelAfter(TimeSpan.FromSeconds(5));
        var now=DateTime.UtcNow;var rate=options.Rates.Where(r=>r.Provider==provider&&r.Model==model&&r.EffectiveUtc<=now).OrderByDescending(r=>r.EffectiveUtc).FirstOrDefault();
        var row=new ProviderCall{RunId=runId,Provider=provider,Model=model,Operation=operation,Kind=kind,StartedUtc=now,
            RateVersion=rate?.Version,InputVndPerMillion=rate?.InputVndPerMillion,OutputVndPerMillion=rate?.OutputVndPerMillion};
        try{db.Add(row);await db.SaveChangesAsync(timeout.Token);return row.Id;}
        catch(Exception e) when(!ct.IsCancellationRequested){logger.LogWarning("Provider journal could not start ({ErrorType})",e.GetType().Name);throw new AnalysisException("UsageJournalUnavailable");}
    }
    public async Task FinishAsync(Guid id,ProviderCallResult result)
    {
        // Once sent, a journal failure must not replace the provider result or cause another paid request.
        try{
            await using var scope=scopes.CreateAsyncScope();var db=scope.ServiceProvider.GetRequiredService<ProblemDbContext>();db.Database.SetCommandTimeout(5);
            using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(5));
            await db.Set<ProviderCall>().Where(c=>c.Id==id&&c.State=="Started").ExecuteUpdateAsync(p=>p
                .SetProperty(c=>c.State,result.State).SetProperty(c=>c.FinishedUtc,DateTime.UtcNow).SetProperty(c=>c.DurationMs,result.DurationMs)
                .SetProperty(c=>c.HttpStatus,result.HttpStatus).SetProperty(c=>c.RequestId,result.RequestId).SetProperty(c=>c.ResponseId,result.ResponseId)
                .SetProperty(c=>c.ReturnedModel,result.ReturnedModel).SetProperty(c=>c.ProviderState,result.ProviderState)
                .SetProperty(c=>c.InputTokens,result.InputTokens).SetProperty(c=>c.OutputTokens,result.OutputTokens)
                .SetProperty(c=>c.CachedInputTokens,result.CachedInputTokens).SetProperty(c=>c.ReasoningTokens,result.ReasoningTokens)
                .SetProperty(c=>c.TotalTokens,result.TotalTokens).SetProperty(c=>c.ErrorCode,result.ErrorCode),timeout.Token);
        }catch(Exception e){logger.LogWarning("Provider journal completion unavailable ({ErrorType}); started record retained",e.GetType().Name);}
    }
}
public static class ProviderCallCosts
{
    public static decimal? Estimate(ProviderCall call)
    {
        if(call.State=="CacheHit")return 0;
        if(call.State!="ResponseReceived"||call.InputTokens==null||call.OutputTokens==null||call.InputVndPerMillion==null)return null;
        long output=call.OutputTokens.Value;
        if(call.Kind=="Generation"){
            if(call.OutputVndPerMillion==null)return null;
            if(call.Provider=="Gemini"){
                if(call.TotalTokens!=call.InputTokens+output+(call.ReasoningTokens??0))return null;
                output+=call.ReasoningTokens??0;
            }
        }
        return decimal.Round((call.InputTokens.Value*call.InputVndPerMillion.Value+output*(call.OutputVndPerMillion??0))/1000000m,4);
    }
}

using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public sealed class ResearchCostOptions
{
    public ResearchTokenRate[] Rates {get;set;}=[];
    public void Validate()
    {
        if(Rates.Length>100||Rates.Any(r=>r.Provider is not("OpenAI" or "Gemini" or "Bedrock")||string.IsNullOrWhiteSpace(r.Model)||r.Model.Length>160||
            string.IsNullOrWhiteSpace(r.Version)||r.Version.Length>80||r.EffectiveUtc.Kind!=DateTimeKind.Utc||
            r.InputVndPerMillion is <0 or >1000000000||r.OutputVndPerMillion is <0 or >1000000000)||
            Rates.GroupBy(r=>(r.Provider,r.Model,r.EffectiveUtc)).Any(g=>g.Count()>1)||
            Rates.GroupBy(r=>(r.Provider,r.Model,r.Version)).Any(g=>g.Count()>1))
            throw new InvalidOperationException("ResearchCosts: use unique model/version/effective UTC rates and nonnegative VND per million tokens.");
    }
}
public sealed class ResearchTokenRate
{
    public string Provider {get;set;}="";
    public string Model {get;set;}="";
    public string Version {get;set;}="";
    public DateTime EffectiveUtc {get;set;}
    public decimal InputVndPerMillion {get;set;}
    public decimal OutputVndPerMillion {get;set;}
}
public sealed record ResearchCostEstimate(string Status,decimal? EstimatedAiVnd);
public static class ResearchCosting
{
    public static ResearchCostSnapshot Capture(ResearchAnswerRun run,AiModelOptions model,ResearchCostOptions? options)
    {
        var rate=options?.Rates.Where(r=>r.Provider==model.Provider&&r.Model==model.Model&&r.EffectiveUtc<=run.CreatedUtc)
            .OrderByDescending(r=>r.EffectiveUtc).FirstOrDefault();
        return new(){RunId=run.Id,Provider=model.Provider,Model=model.Model,ModelRevision=model.Revision,
            RateVersion=rate?.Version,RateEffectiveUtc=rate?.EffectiveUtc,
            InputVndPerMillion=rate?.InputVndPerMillion,OutputVndPerMillion=rate?.OutputVndPerMillion,CreatedUtc=run.CreatedUtc};
    }
    public static ResearchCostEstimate Estimate(ResearchAnswerRun run,ResearchCostSnapshot? snapshot)
    {
        if(run.State=="Running")return new("Running",null);
        if(run.CachedFromId!=null&&run.ProviderCalls==0&&run.InputTokens==0&&run.OutputTokens==0)return new("CacheNoNewGeneration",0);
        if(run.UsageIncomplete||run.State is "Failed" or "Stale"||run.InputTokens<0||run.OutputTokens<0)return new("UsageIncomplete",null);
        if(run.ProviderCalls==0&&run.InputTokens==0&&run.OutputTokens==0)return new("NoGeneration",0);
        if(snapshot?.InputVndPerMillion==null||snapshot.OutputVndPerMillion==null)return new("RateMissing",null);
        return new("Estimated",decimal.Round((run.InputTokens*snapshot.InputVndPerMillion.Value+
            run.OutputTokens*snapshot.OutputVndPerMillion.Value)/1000000m,4));
    }
}

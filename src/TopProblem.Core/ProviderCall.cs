namespace TopProblem.Core;

public sealed class ProviderCall
{
    public Guid Id {get;set;}=Guid.NewGuid();
    public Guid RunId {get;set;}
    public string Provider {get;set;}="";
    public string Model {get;set;}="";
    public string Operation {get;set;}="";
    public string Kind {get;set;}="";
    public string State {get;set;}="Started";
    public DateTime StartedUtc {get;set;}=DateTime.UtcNow;
    public DateTime? FinishedUtc {get;set;}
    public long? DurationMs {get;set;}
    public int? HttpStatus {get;set;}
    public string? RequestId {get;set;}
    public string? ResponseId {get;set;}
    public string? ReturnedModel {get;set;}
    public string? ProviderState {get;set;}
    public long? InputTokens {get;set;}
    public long? OutputTokens {get;set;}
    public long? CachedInputTokens {get;set;}
    public long? ReasoningTokens {get;set;}
    public long? TotalTokens {get;set;}
    public string? ErrorCode {get;set;}
    public string? RateVersion {get;set;}
    public decimal? InputVndPerMillion {get;set;}
    public decimal? OutputVndPerMillion {get;set;}
}
public sealed record ProviderCallResult(string State,long DurationMs,int? HttpStatus=null,string? RequestId=null,
    string? ResponseId=null,string? ReturnedModel=null,string? ProviderState=null,long? InputTokens=null,
    long? OutputTokens=null,long? CachedInputTokens=null,long? ReasoningTokens=null,long? TotalTokens=null,string? ErrorCode=null);
public interface IProviderCallJournal
{
    Task<Guid> StartAsync(Guid runId,string provider,string model,string operation,string kind,CancellationToken ct);
    Task FinishAsync(Guid id,ProviderCallResult result);
}
// Async-local ownership follows only the awaited research execution, never a process-wide current user.
public sealed class ProviderCallScope:IDisposable
{
    public sealed record Context(Guid RunId,IProviderCallJournal Journal);
    private static readonly AsyncLocal<Context?> slot=new();
    public static Context? Current=>slot.Value;
    private readonly Context? previous;
    public ProviderCallScope(Guid runId,IProviderCallJournal? journal){previous=slot.Value;slot.Value=journal==null?null:new(runId,journal);}
    public void Dispose()=>slot.Value=previous;
    public static async Task CacheHitAsync(string provider,string model,CancellationToken ct)
    {
        if(Current is not {} context)return;
        var id=await context.Journal.StartAsync(context.RunId,provider,model,"query-embedding-cache","EmbeddingCache",ct);
        await context.Journal.FinishAsync(id,new("CacheHit",0,InputTokens:0,OutputTokens:0,TotalTokens:0));
    }
}

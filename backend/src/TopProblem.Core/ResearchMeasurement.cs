namespace TopProblem.Core;

// Immutable pricing context captured when a receipt is created, never backfilled from current prices.
public sealed class ResearchCostSnapshot
{
    public Guid RunId {get;set;}
    public string Provider {get;set;}="";
    public string Model {get;set;}="";
    public string ModelRevision {get;set;}="";
    public string? RateVersion {get;set;}
    public DateTime? RateEffectiveUtc {get;set;}
    public decimal? InputVndPerMillion {get;set;}
    public decimal? OutputVndPerMillion {get;set;}
    public DateTime CreatedUtc {get;set;}=DateTime.UtcNow;
}
public sealed class ResearchFeedback
{
    public Guid RunId {get;set;}
    public Guid UserId {get;set;}
    public string Rating {get;set;}="";
    public string? Reason {get;set;}
    public DateTime CreatedUtc {get;set;}=DateTime.UtcNow;
    public DateTime UpdatedUtc {get;set;}=DateTime.UtcNow;
}

namespace TopProblem.Core;

// Derived evidence only. Source content retention is managed independently.
public sealed class ExtractionCache
{
    public string Id { get; set; } = "";
    public string AnchorId { get; set; } = "";
    public string PostId { get; set; } = "";
    public string ContextHash { get; set; } = "";
    public string ProfileHash { get; set; } = "";
    public string PayloadJson { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}
public sealed class ExtractionCacheDependency
{
    public string CacheId { get; set; } = "";
    public string ContentId { get; set; } = "";
}

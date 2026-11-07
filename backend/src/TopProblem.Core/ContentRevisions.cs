using System.Text.Json;

namespace TopProblem.Core;

// Separate source observations from the text/context consumed by extraction.
public static class ContentRevisions
{
    public static string Text(Content c) => Intelligence.Hash(JsonSerializer.Serialize(new { c.Title, c.Body }, Intelligence.Json));
    public static string Context(Content c) => Intelligence.Hash(JsonSerializer.Serialize(new {
        c.Id, c.Source, c.ExternalId, c.Kind, c.PostId, c.ParentId, c.Author,
        // SQL datetime2 drops DateTime.Kind. UTC instants must fingerprint identically before/after persistence.
        CreatedUtc = c.CreatedUtc is {} date ? DateTime.SpecifyKind(date, DateTimeKind.Unspecified) : (DateTime?)null,
        c.Permalink, c.Community, c.Availability, c.FilterDecision
    }, Intelligence.Json));
    public static string Payload(Content c) => Intelligence.Hash(Text(c) + Context(c));
    public static string Evidence(Content c) => Intelligence.Hash(Payload(c) + "/" + c.Version);
    public static string Observation(Content c) => Intelligence.Hash(JsonSerializer.Serialize(new {
        Evidence = Evidence(c), c.Score, c.ReportedComments, c.RawJson
    }, Intelligence.Json));
}

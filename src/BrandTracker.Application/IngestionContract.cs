using System.Text.Json;
using System.Text.Json.Serialization;
using BrandTracker.Domain;

namespace BrandTracker.Application;

public static class IngestionContract
{
    public const int MaxDocuments = 1000;
    public const int MaxBytes = 2 * 1024 * 1024;
    public static JsonSerializerOptions JsonOptions { get; } = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        RespectRequiredConstructorParameters = true,
        RespectNullableAnnotations = true,
        MaxDepth = 32,
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false) }
    };

    public static IngestionEnvelope Parse(ReadOnlySpan<byte> json)
    {
        if (json.Length > MaxBytes) throw new ArgumentException("Envelope exceeds 2 MiB.");
        var envelope = JsonSerializer.Deserialize<IngestionEnvelope>(json, JsonOptions)
            ?? throw new ArgumentException("Envelope is required.");
        Validate(envelope);
        return envelope;
    }

    public static ScopedIngestion Bind(ProcessingScope authorizedScope, IngestionEnvelope envelope)
    {
        authorizedScope.Validate();
        Validate(envelope);
        return new(authorizedScope, envelope);
    }

    public static void Validate(IngestionEnvelope envelope)
    {
        ArgumentNullException.ThrowIfNull(envelope);
        if (envelope.SchemaVersion != "1.0") throw new ArgumentException("Unsupported schema version.");
        ValidateWindow(envelope.Query);
        if (envelope.Target is null || !Enum.IsDefined(envelope.Target.Kind) || string.IsNullOrWhiteSpace(envelope.Target.Name) || envelope.Target.Name.Length > 200
            || envelope.Target.Aliases is null || envelope.Target.Aliases.Length > 20
            || envelope.Target.Aliases.Any(a => string.IsNullOrWhiteSpace(a) || a.Length > 200))
            throw new ArgumentException("Invalid target.");
        if (envelope.Documents is null || envelope.Documents.Length > MaxDocuments || envelope.Coverage is null
            || envelope.Coverage.Warnings is null || !Enum.IsDefined(envelope.Coverage.StopReason)
            || envelope.Coverage.Warnings.Any(w => w is null)) throw new ArgumentException("Invalid documents or coverage.");
        if (envelope.Coverage.PaginationComplete != (envelope.Coverage.StopReason == StopReason.Exhausted))
            throw new ArgumentException("Coverage stop reason is inconsistent.");
        var keys = new HashSet<(string, string)>();
        foreach (var document in envelope.Documents)
        {
            if (document is null || string.IsNullOrWhiteSpace(document.ExternalId) || document.ExternalId.Length > 128
                || string.IsNullOrWhiteSpace(document.RootPostId) || document.RootPostId.Length > 128
                || document.Platform != "reddit" || document.ContentRevision < 1 || document.Provenance is null
                || !Enum.IsDefined(document.Kind) || !Enum.IsDefined(document.ScoreAvailability)
                || !Enum.IsDefined(document.Provenance.Origin)
                || document.ParentExternalId is { } parentId && (string.IsNullOrWhiteSpace(parentId) || parentId.Length > 128))
                throw new ArgumentException("Invalid source identity/revision/provenance.");
            if (!keys.Add((document.Platform, document.ExternalId))) throw new ArgumentException("Duplicate document in envelope.");
            if (document.CommentsReported < 0 || document.Score.HasValue != (document.ScoreAvailability == MetricAvailability.Observed))
                throw new ArgumentException("Invalid metric availability/count; Reddit score itself may be negative.");
            if (document.Text?.Length > 100_000 || (document.IsDeleted && document.Text is not null))
                throw new ArgumentException("Invalid text/deletion state.");
            if (string.IsNullOrWhiteSpace(document.Provenance.ConnectorId) || document.Provenance.ObservedAtUtc.Offset != TimeSpan.Zero
                || document.PublishedAtUtc is { Offset: var offset } && offset != TimeSpan.Zero)
                throw new ArgumentException("Invalid provenance/timestamp.");
            if (document.Provenance.SourceUrl is { } url && (!Uri.TryCreate(url, UriKind.Absolute, out var uri)
                || uri.Scheme != "https" || uri.UserInfo.Length > 0 || !(uri.Host is "www.reddit.com" or "reddit.com")))
                throw new ArgumentException("Evidence URL must be HTTPS Reddit; it is never fetched by ingestion.");
            if (document.Provenance.Origin == DataOrigin.Synthetic && document.Provenance.SourceUrl is not null)
                throw new ArgumentException("Synthetic evidence must not pretend to have a live URL.");
            if (document.Kind == DocumentKind.Post && (document.RootPostId != document.ExternalId || document.ParentExternalId is not null))
                throw new ArgumentException("Invalid post root/parent.");
        }
        var documents = envelope.Documents.ToDictionary(d => d.ExternalId);
        foreach (var document in envelope.Documents.Where(d => d.Kind != DocumentKind.Post))
        {
            if (document.ParentExternalId is null) throw new ArgumentException("Comment/reply needs parent identity.");
            if (!documents.TryGetValue(document.ParentExternalId, out var parent))
            {
                if (!document.ContextMissing) throw new ArgumentException("Missing parent must be disclosed.");
                continue;
            }
            if (parent.RootPostId != document.RootPostId || (document.Kind == DocumentKind.Comment) != (parent.Kind == DocumentKind.Post))
                throw new ArgumentException("Parent kind/root mismatch.");
            var seen = new HashSet<string> { document.ExternalId };
            var current = document;
            while (current.ParentExternalId is { } id && documents.TryGetValue(id, out var ancestor))
            {
                if (!seen.Add(id)) throw new ArgumentException("Parent cycle.");
                current = ancestor;
            }
        }
    }

    public static void ValidateWindow(QueryWindow query)
    {
        if (query is null || string.IsNullOrWhiteSpace(query.Text) || query.Text.Length > 500
            || query.FromUtc.Offset != TimeSpan.Zero || query.ToUtc.Offset != TimeSpan.Zero || query.FromUtc >= query.ToUtc)
            throw new ArgumentException("A query and UTC [from,to) window are required.");
        if (query.Subreddit is { } subreddit && !System.Text.RegularExpressions.Regex.IsMatch(subreddit, "^[A-Za-z0-9_]{2,32}$"))
            throw new ArgumentException("Invalid subreddit.");
    }
}

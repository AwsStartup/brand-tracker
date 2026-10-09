namespace BrandTracker.Domain;

public enum EntityKind { Company, PublicFigure }
public enum DocumentKind { Post, Comment, Reply }
public enum DataOrigin { Synthetic, Import, Live, Archive }
public enum MetricAvailability { Observed, NotProvided }
public enum Sentiment { Positive, Negative, Neutral, Mixed, Unknown }
public enum StopReason { Exhausted, PageLimit, MoreChildren, DepthLimit, SourceFailure }

public sealed record TargetDefinition(string Name, EntityKind Kind, string[] Aliases);
public sealed record QueryWindow(string Text, string? Subreddit, DateTimeOffset FromUtc, DateTimeOffset ToUtc);
public sealed record Provenance(string ConnectorId, DataOrigin Origin, DateTimeOffset ObservedAtUtc, string? SourceUrl);
public sealed record SourceDocument(
    string Platform, string ExternalId, DocumentKind Kind, string RootPostId, string? ParentExternalId,
    string? Text, DateTimeOffset? PublishedAtUtc, int? Score, MetricAvailability ScoreAvailability,
    int? CommentsReported, bool ContextMissing, bool IsDeleted, int ContentRevision, Provenance Provenance);
public sealed record CollectionCoverage(bool PaginationComplete, StopReason StopReason, string[] Warnings);
public sealed record IngestionEnvelope(string SchemaVersion, TargetDefinition Target, QueryWindow Query,
    SourceDocument[] Documents, CollectionCoverage Coverage);

// Created by the authorized server boundary, never deserialized from an import envelope.
// This value is scope, not proof of authentication; membership enforcement belongs to BT-007.
public sealed record ProcessingScope(Guid TenantId, Guid BrandId, Guid RunId)
{
    public void Validate()
    {
        if (TenantId == Guid.Empty || BrandId == Guid.Empty || RunId == Guid.Empty)
            throw new ArgumentException("Tenant, brand and run must be nonempty server-assigned IDs.");
    }
}

public sealed record ScopedIngestion(ProcessingScope Scope, IngestionEnvelope Envelope);
public sealed record ClassificationInput(ProcessingScope Scope, TargetDefinition Target,
    SourceDocument Document, SourceDocument[] Context, string TaxonomyVersion);
public sealed record EvidenceSpan(string DocumentId, int ContentRevision, int Start, int Length);
public sealed record ClassificationResult(Sentiment Sentiment, bool? IsRelevant, bool NeedsReview,
    string[] Reasons, EvidenceSpan[] Evidence, string ClassifierVersion);

public sealed record EffectiveAnnotation(Guid TenantId, Guid BrandId, string Platform, string DocumentId,
    DocumentKind Kind, int Revision, string AnalysisVersion, DateTimeOffset? PublishedAtUtc,
    bool Relevant, bool PendingReview, bool Deleted, Sentiment Sentiment);
public sealed record MetricSnapshot(int Posts, int Classified, int Positive, int Negative, int Neutral,
    int Mixed, int Unknown, int PendingReview, decimal? PositiveShare, decimal? NegativeShare,
    string AnalysisVersion, DateTimeOffset FromUtc, DateTimeOffset ToUtc);

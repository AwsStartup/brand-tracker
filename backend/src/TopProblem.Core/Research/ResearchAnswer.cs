namespace TopProblem.Core;

// A durable request receipt. Replays never start another paid run, including after a restart.
public sealed class ResearchAnswerRun
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string OwnerKey { get; set; } = "";
    public string RequestKey { get; set; } = "";
    public string RequestHash { get; set; } = "";
    public string QuestionJson { get; set; } = "{}";
    public string CorpusHash { get; set; } = "";
    public Guid? CachedFromId { get; set; }
    public string State { get; set; } = "Running";
    public string? ErrorCode { get; set; }
    public Guid? UsageId { get; set; }
    public string PostKeys { get; set; } = "";
    public string DependenciesJson { get; set; } = "[]";
    public string? AnswerJson { get; set; }
    public int ProviderCalls { get; set; }
    public int EmbeddingRequests { get; set; }
    public long InputTokens { get; set; }
    public long OutputTokens { get; set; }
    public bool UsageIncomplete { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresUtc { get; set; } = DateTime.UtcNow.AddMinutes(10);
}

// Keep the existing feedback wire value; BrandTracker only creates brand-scoped research.
public sealed record ResearchQuestion(string Q, string Mode = "feedback", string? Focus = null,
    string? Source = null, string? Community = null, DateTime? From = null, DateTime? To = null, string[]? PostIds = null, Guid? ReviewSnapshotId = null);
public sealed record ResearchSuggestion(string Label, string Query, string Focus);
public sealed record ResearchPlan(string Status, string Message, ResearchQuestion Scope, ResearchSuggestion[] Suggestions);
public sealed record ResearchCatalogItem(string Id, string Title, string Excerpt, string Source, string? Community);
public sealed record ResearchSource(string Id, string ContentId, string PostId, string Field, string Text,
    string Source, string? ParentId, string? Permalink, DateTime? PublishedUtc, bool Truncated,
    CommentAssessment? Assessment = null, ResearchBranchContext? Branch = null);
public sealed record ResearchQuote(string SourceId, string Quote);
public sealed record ResearchFindingDraft(string Title, string Observation, string Inference, string Hypothesis,
    string ValidationStep, ResearchQuote[] Evidence, ResearchQuote[] CounterEvidence);
public sealed record ResearchDraft(string Overview, ResearchFindingDraft[] Findings);
public sealed record ResearchVerification(bool OverviewSupported, int[] SupportedFindings);
public sealed record ResearchCitation(string ContentId, string PostId, string Quote, string Field,
    string Source, string? Permalink, DateTime? PublishedUtc, ResearchBranchContext? Branch = null);
public sealed record ResearchPlaybookAction(string Title, string Notes, string SuggestedRole, string VerificationMetric);
public sealed record ResearchPlaybook(string RootCauseHypothesis, string ImpactArea, string SuggestedPriority,
    string SuggestedOwnerRole, int NegativeEvidenceCount, int CounterOrPositiveCount, ResearchPlaybookAction[] Actions);
public sealed record ResearchSentimentSummary(int AssessedComments, int LocalModelScored, int Negative, int Positive,
    int Mixed, int Neutral, int Unknown, int SkippedNoise = 0, int BrandExcluded = 0);
public sealed record ResearchFinding(string Title, string Observation, string Inference, string Hypothesis,
    string ValidationStep, ResearchCitation[] Evidence, ResearchCitation[] CounterEvidence, int Conversations,
    ResearchFindingBasis? Basis = null, ResearchPlaybook? Playbook = null);
public sealed record ResearchCoverage(int AvailablePosts, int CatalogPosts, int SelectedPosts,
    int AvailableComments, int SampledComments, int ContextContents, bool Truncated,
    string Scope = "bounded-local-corpus-not-population", ResearchRetrievalInfo? Retrieval = null,
    ResearchBranchCoverage? Branches = null, ResearchSentimentSummary? Sentiment = null);
public sealed record ResearchRetrievalInfo(string Mode, int LexicalPosts, int VectorMentions,
    int SemanticPosts, string? DegradedReason, int CandidateLimit = 24,
    int LocalDocuments = 0, int LocalAvailable = 0, string? LocalError = null);
public sealed record ResearchUsage(int Calls, long InputTokens, long OutputTokens, bool Incomplete, int EmbeddingRequests = 0);
public sealed record ResearchCache(bool Hit, Guid? SourceId, DateTime ExpiresUtc, ResearchUsage? OriginalUsage = null, bool Historical = false);
public sealed record TopicSynthesisBasis(Guid[] AnswerIds, string Fingerprint, string Method = "saved-original-citations-v1");
public sealed record ResearchAnswer(Guid? Id, string Status, string Overview, ResearchPlan Plan,
    ResearchFinding[] Findings, ResearchCoverage Coverage, string[] DataGaps, ResearchUsage Usage,
    DateTime AsOfUtc, bool Replayed = false,
    string Validation = "source-quotes-checked-model-reviewed-not-human-verified", ResearchCache? Cache = null, TopicSynthesisBasis? TopicSynthesis = null);

public interface IResearchSynthesizer
{
    Task<string[]> SelectAsync(ResearchQuestion question, ResearchCatalogItem[] catalog, ExtractionObserver observer, CancellationToken ct);
    Task<ResearchDraft> SynthesizeAsync(ResearchQuestion question, ResearchSource[] sources, ExtractionObserver observer, CancellationToken ct);
    Task<ResearchVerification> VerifyAsync(ResearchQuestion question, ResearchSource[] sources, ResearchDraft draft, ExtractionObserver observer, CancellationToken ct);
}

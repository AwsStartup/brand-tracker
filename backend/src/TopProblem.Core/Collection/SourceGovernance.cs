namespace TopProblem.Core;

public sealed record SourceGovernorPolicy(int RequestsPerMinute = 20, int RateLimitCooldownSeconds = 60,
    int AccessDeniedCooldownSeconds = 300, int ChallengeCooldownSeconds = 900);

// Operational state contains no workspace, query, URL, cookie or customer content.
public sealed class SourceGateState
{
    public string Source { get; set; } = "";
    public Guid? LeaseToken { get; set; }
    public DateTime? LeaseUntilUtc { get; set; }
    public DateTime? NextAllowedUtc { get; set; }
    public DateTime? PauseUntilUtc { get; set; }
    public string? PauseReason { get; set; }
    public DateTime? LastObservedUtc { get; set; }
    public string? LastOutcome { get; set; }
    public long ObservedOperations { get; set; }
    public long RateLimitedOperations { get; set; }
    public long DeniedOperations { get; set; }
    public long ChallengeOperations { get; set; }
}

public sealed record SourceGateSnapshot(string Source, string State, DateTime? NotBeforeUtc, string? Reason,
    DateTime? LastObservedUtc, string? LastOutcome, long ObservedOperations, long RateLimitedOperations,
    long DeniedOperations, long ChallengeOperations);

public interface ISourceGovernor
{
    Task<SourcePermit> AcquireAsync(string source, CancellationToken ct);
    Task<SourceGateSnapshot[]> ReadAsync(CancellationToken ct);
}

public abstract class SourcePermit : IAsyncDisposable
{
    public abstract void Observe(string outcome, DateTime? retryAfterUtc = null);
    public abstract ValueTask DisposeAsync();
}

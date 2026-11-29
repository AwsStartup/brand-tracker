namespace TopProblem.Core;

public sealed record CrawlRecoveryPolicy(int MaxAutomaticAttempts = 3, int WindowMinutes = 360, int MaintenanceBatchSize = 50);
public sealed record CrawlRecoveryPolicySnapshot(int Revision, CrawlRecoveryPolicy Policy);

// Mutually exclusive current-state counts, not event counters or worker health.
public sealed record RecoveryCounts(long Total, long Queued, long Running, long Deferred, long Due,
    long ExpiredLease, long Unconfirmed, long Partial, long Failed, long Complete, long Cancelled, long Other);
public sealed record RecoverySourceCounts(string Source, RecoveryCounts Counts);
public sealed record RecoveryOperationsSnapshot(DateTime AsOfUtc, int PolicyRevision, CrawlRecoveryPolicy Policy,
    RecoveryCounts Totals, RecoverySourceCounts[] Sources);

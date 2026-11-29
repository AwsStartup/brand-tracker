using Microsoft.EntityFrameworkCore;

namespace TopProblem.Infrastructure;

public sealed class ContentStorageOptions
{
    public bool AutoExpireContent { get; set; }
    // Zero keeps all observations. Source deletion and explicit suppression still apply.
    public int MetricRetentionHours { get; set; }
}

public static class ContentStoragePolicy
{
    public static readonly DateTime NoExpiry = DateTime.SpecifyKind(DateTime.MaxValue,DateTimeKind.Utc);

    public static Task<int> PreserveAvailableAsync(ProblemDbContext db,ContentStorageOptions options,CancellationToken ct)
        => options.AutoExpireContent ? Task.FromResult(0) : db.Contents
            .Where(c=>c.Availability=="Available"&&c.FilterDecision!="Purge"&&c.ExpiresUtc<NoExpiry)
            .ExecuteUpdateAsync(p=>p.SetProperty(c=>c.ExpiresUtc,NoExpiry),ct);
}

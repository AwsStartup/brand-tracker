using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class CrawlRecoveryModel
{
    public static void Configure(ModelBuilder b)
    {
        var run = b.Entity<CrawlRun>();
        run.Property(x => x.RecoveryReason).HasMaxLength(64);
        run.HasIndex(x => new { x.State, x.NextAttemptUtc, x.ExecutionLeaseUntilUtc });
        var utc = new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        foreach (var name in new[] { nameof(CrawlRun.ExecutionLeaseUntilUtc), nameof(CrawlRun.NextAttemptUtc), nameof(CrawlRun.RecoveryDeadlineUtc) })
            run.Property<DateTime?>(name).HasConversion(utc);
    }
}

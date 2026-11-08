using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class SourceGovernorModel
{
    public static void Configure(ModelBuilder b)
    {
        var row = b.Entity<SourceGateState>();
        row.ToTable("SourceGateStates"); row.HasKey(x => x.Source);
        row.Property(x => x.Source).HasMaxLength(32).UseCollation("Latin1_General_100_BIN2");
        row.Property(x => x.PauseReason).HasMaxLength(32);
        row.Property(x => x.LastOutcome).HasMaxLength(32);
        var utc = new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        foreach (var name in new[] { nameof(SourceGateState.LeaseUntilUtc), nameof(SourceGateState.NextAllowedUtc), nameof(SourceGateState.PauseUntilUtc), nameof(SourceGateState.LastObservedUtc) })
            row.Property<DateTime?>(name).HasConversion(utc);
    }
}

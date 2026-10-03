using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class ProblemDbContext(DbContextOptions<ProblemDbContext> options) : DbContext(options)
{
    public DbSet<Content> Contents => Set<Content>();
    public DbSet<CrawlRun> CrawlRuns => Set<CrawlRun>();
    public DbSet<MetricSnapshot> MetricSnapshots => Set<MetricSnapshot>();
    protected override void OnModelCreating(ModelBuilder b)
    {
        var c = b.Entity<Content>();
        c.HasKey(x => x.Id);
        c.Property(x => x.Id).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        c.Property(x => x.Id).Metadata.SetValueComparer(new ValueComparer<string>((a, b) => a == b, v => v.GetHashCode(), v => v));
        c.Property(x => x.Source).HasMaxLength(24);
        c.Property(x => x.ExternalId).HasMaxLength(128).UseCollation("Latin1_General_100_BIN2");
        c.Property(x => x.PostId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        c.Property(x => x.ParentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        c.Property(x => x.Kind).HasMaxLength(16);
        c.Property(x => x.Author).HasMaxLength(128);
        c.Property(x => x.Title).HasMaxLength(1000);
        c.Property(x => x.Community).HasMaxLength(128);
        c.Property(x => x.Permalink).HasMaxLength(2048);
        c.Property(x => x.Topic).HasMaxLength(250);
        c.Property(x => x.ContentHash).HasMaxLength(64);
        c.Property(x => x.Availability).HasMaxLength(24);
        c.Property(x => x.FilterDecision).HasMaxLength(24);
        c.HasIndex(x => new { x.Source, x.ExternalId }).IsUnique();
        c.HasIndex(x => new { x.PostId, x.ParentId });
        c.HasIndex(x => new { x.Source, x.CreatedUtc });
        c.HasIndex(x => new { x.Availability, x.ExpiresUtc });
        c.HasIndex(x => x.Community);
        // Missing legacy parents are intentional: only resolve after ingestion, never fabricate FKs.
        var r = b.Entity<CrawlRun>();
        r.HasKey(x => x.Id);
        r.Property(x => x.IdempotencyKey).HasMaxLength(128);
        r.Property(x => x.RequestHash).HasMaxLength(64);
        r.Property(x => x.PostExternalId).HasMaxLength(32).UseCollation("Latin1_General_100_BIN2");
        r.Property(x => x.Source).HasMaxLength(24).HasDefaultValue("reddit");
        r.Property(x => x.State).HasMaxLength(24);
        r.Property(x => x.ErrorCode).HasMaxLength(64);
        r.Property(x => x.Topic).HasMaxLength(250);
        r.HasIndex(x => x.IdempotencyKey).IsUnique();
        r.HasIndex(x => new { x.State, x.UpdatedUtc });
        var m = b.Entity<MetricSnapshot>();
        m.HasKey(x => x.Id);
        m.Property(x => x.ContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        m.Property(x => x.ContentId).Metadata.SetValueComparer(new ValueComparer<string>((a, b) => a == b, v => v.GetHashCode(), v => v));
        m.HasIndex(x => new { x.ContentId, x.ObservedUtc });
        m.HasOne<Content>().WithMany().HasForeignKey(x => x.ContentId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class ProblemDbFactory : IDesignTimeDbContextFactory<ProblemDbContext>
{
    public ProblemDbContext CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<ProblemDbContext>()
        .UseSqlServer(Environment.GetEnvironmentVariable("ConnectionStrings__TopProblem") ??
            "Server=.\\SQLEXPRESS01;Database=TopProblem;Integrated Security=True;TrustServerCertificate=True")
        .Options);
}

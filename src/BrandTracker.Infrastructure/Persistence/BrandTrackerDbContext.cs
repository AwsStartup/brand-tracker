using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;

namespace BrandTracker.Infrastructure.Persistence;

public sealed class DurableJob
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid BrandId { get; set; }
    public string Kind { get; set; } = "";
    public string IdempotencyKey { get; set; } = "";
    public string Payload { get; set; } = "{}";
    public string Status { get; set; } = "queued";
    public int Attempts { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset NextAttemptAt { get; set; }
    public Guid? LeaseToken { get; set; }
    public DateTimeOffset? LeaseExpiresAt { get; set; }
    public string? ErrorCode { get; set; }
}

public sealed class JobReceipt
{
    public Guid JobId { get; set; }
    public Guid TenantId { get; set; }
    public Guid BrandId { get; set; }
    public string Result { get; set; } = "{}";
}

public sealed class BrandTrackerDbContext(DbContextOptions<BrandTrackerDbContext> options) : DbContext(options), IDataProtectionKeyContext
{
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();
    public DbSet<DurableJob> Jobs => Set<DurableJob>();
    public DbSet<JobReceipt> JobReceipts => Set<JobReceipt>();
    public DbSet<RedditCollectionRun> RedditRuns => Set<RedditCollectionRun>();
    public DbSet<RedditStoredDocument> RedditDocuments => Set<RedditStoredDocument>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        var runs = modelBuilder.Entity<RedditCollectionRun>();
        runs.ToTable("reddit_runs");
        runs.HasKey(r => new { r.TenantId, r.BrandId, r.Id });
        runs.HasIndex(r => new { r.TenantId, r.BrandId, r.CreatedAt });
        runs.HasIndex(r => r.JobId).IsUnique();
        runs.Property(r => r.Url).HasMaxLength(256);
        runs.Property(r => r.PostId).HasMaxLength(32);
        runs.Property(r => r.Status).HasMaxLength(20);
        runs.Property(r => r.StopReason).HasMaxLength(100);
        runs.Property(r => r.Limits).HasColumnType("jsonb");
        runs.Property(r => r.Checkpoint).HasColumnType("jsonb");
        runs.HasOne<DurableJob>().WithOne().HasForeignKey<RedditCollectionRun>(r => new { r.JobId, r.TenantId, r.BrandId })
            .HasPrincipalKey<DurableJob>(j => new { j.Id, j.TenantId, j.BrandId });
        var documents = modelBuilder.Entity<RedditStoredDocument>();
        documents.ToTable("reddit_documents");
        documents.HasKey(d => new { d.TenantId, d.BrandId, d.RunId, d.ExternalId });
        documents.Property(d => d.ExternalId).HasMaxLength(40);
        documents.Property(d => d.RootPostId).HasMaxLength(40);
        documents.Property(d => d.ParentExternalId).HasMaxLength(40);
        documents.Property(d => d.Kind).HasMaxLength(20);
        documents.Property(d => d.Origin).HasMaxLength(20);
        documents.Property(d => d.Document).HasColumnType("jsonb");
        documents.HasIndex(d => new { d.TenantId, d.BrandId, d.RootPostId });
        documents.HasOne<RedditCollectionRun>().WithMany().HasForeignKey(d => new { d.TenantId, d.BrandId, d.RunId });
        var jobs = modelBuilder.Entity<DurableJob>();
        jobs.ToTable("jobs");
        jobs.HasKey(j => j.Id);
        jobs.HasAlternateKey(j => new { j.Id, j.TenantId, j.BrandId });
        jobs.HasIndex(j => new { j.TenantId, j.BrandId, j.Kind, j.IdempotencyKey }).IsUnique();
        jobs.HasIndex(j => new { j.Status, j.NextAttemptAt, j.LeaseExpiresAt });
        jobs.Property(j => j.Kind).HasMaxLength(80);
        jobs.Property(j => j.IdempotencyKey).HasMaxLength(200);
        jobs.Property(j => j.Payload).HasColumnType("jsonb");
        jobs.Property(j => j.Status).HasMaxLength(20);
        jobs.Property(j => j.ErrorCode).HasMaxLength(100);
        var receipts = modelBuilder.Entity<JobReceipt>();
        receipts.ToTable("job_receipts");
        receipts.HasKey(r => r.JobId);
        receipts.Property(r => r.Result).HasColumnType("jsonb");
        receipts.HasOne<DurableJob>().WithOne().HasForeignKey<JobReceipt>(r => new { r.JobId, r.TenantId, r.BrandId })
            .HasPrincipalKey<DurableJob>(j => new { j.Id, j.TenantId, j.BrandId });
    }
}

public sealed class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<BrandTrackerDbContext>
{
    public BrandTrackerDbContext CreateDbContext(string[] args)
    {
        // Placeholder only allows migration generation. Runtime connections must be supplied explicitly.
        var connection = Environment.GetEnvironmentVariable("BRANDTRACKER_DB")
            ?? "Host=localhost;Database=brandtracker;Username=brandtracker";
        return new(new DbContextOptionsBuilder<BrandTrackerDbContext>().UseNpgsql(connection).Options);
    }
}

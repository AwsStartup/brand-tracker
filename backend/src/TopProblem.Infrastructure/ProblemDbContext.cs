using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class ProblemDbContext(DbContextOptions<ProblemDbContext> options) : DbContext(options)
{
    public bool PublicCatalogOnly { get; set; }
    public bool RequireWorkspaceContent { get; set; }
    public Guid? ContentWorkspaceId { get; set; }
    public Guid? ContentActorId { get; set; }
    // Request authentication snapshot; workers use their persisted authority instead.
    public string? AuthenticatedActorStampHash { get; set; }
    public DbSet<WorkspaceCollectionItem> WorkspaceCollectionItems => Set<WorkspaceCollectionItem>();
    public DbSet<WorkspaceContentGrant> WorkspaceContentGrants => Set<WorkspaceContentGrant>();
    public DbSet<WorkspaceLegacyReview> WorkspaceLegacyReviews => Set<WorkspaceLegacyReview>();
    public DbSet<Workspace> Workspaces => Set<Workspace>();
    public DbSet<WorkspaceMembership> WorkspaceMemberships => Set<WorkspaceMembership>();
    public DbSet<WorkspaceMemberBrand> WorkspaceMemberBrands => Set<WorkspaceMemberBrand>();
    public DbSet<WorkspaceInvite> WorkspaceInvites => Set<WorkspaceInvite>();
    public DbSet<BusinessUser> BusinessUsers => Set<BusinessUser>();
    public DbSet<BusinessExternalLogin> BusinessExternalLogins => Set<BusinessExternalLogin>();
    public DbSet<BusinessPlan> BusinessPlans => Set<BusinessPlan>();
    public DbSet<BusinessOrder> BusinessOrders => Set<BusinessOrder>();
    public DbSet<BusinessPayment> BusinessPayments => Set<BusinessPayment>();
    public DbSet<BusinessUsage> BusinessUsage => Set<BusinessUsage>();
    public DbSet<BusinessAudit> BusinessAudit => Set<BusinessAudit>();
    public DbSet<Content> Contents => Set<Content>();
    public DbSet<CrawlRun> CrawlRuns => Set<CrawlRun>();
    public DbSet<MetricSnapshot> MetricSnapshots => Set<MetricSnapshot>();
    public DbSet<AnalysisRun> AnalysisRuns => Set<AnalysisRun>();
    public DbSet<AnalysisUnit> AnalysisUnits => Set<AnalysisUnit>();
    public DbSet<ProblemMention> ProblemMentions => Set<ProblemMention>();
    public DbSet<MentionEmbedding> MentionEmbeddings => Set<MentionEmbedding>();
    public DbSet<ResearchAudience> ResearchAudiences => Set<ResearchAudience>();
    public DbSet<CollectionSchedule> CollectionSchedules => Set<CollectionSchedule>();
    public DbSet<CollectionCheck> CollectionChecks => Set<CollectionCheck>();
    public DbSet<LiveResearchRun> LiveResearchRuns => Set<LiveResearchRun>();
    public DbSet<ResearchAnswerRun> ResearchAnswerRuns => Set<ResearchAnswerRun>();
    public DbSet<CrawlApiProviderRow> CrawlApiProviders => Set<CrawlApiProviderRow>();
    public DbSet<CrawlApiQuotaBucket> CrawlApiQuotaBuckets => Set<CrawlApiQuotaBucket>();
    public DbSet<CrawlSourceSessionRow> CrawlSourceSessions => Set<CrawlSourceSessionRow>();
    public DbSet<VnPayTransaction> VnPayTransactions => Set<VnPayTransaction>();
    public DbSet<StoredArtifact> StoredArtifacts => Set<StoredArtifact>();
    protected override void OnModelCreating(ModelBuilder b)
    {
        WorkspaceModel.Configure(b);
        CrmModel.Configure(b);
        CrmIntakeModel.Configure(b);
        CommercialPlatformModel.Configure(b);
        BrandIdentityModel.Configure(b);
        BrandCollectionModel.Configure(b);
        WorkspaceContentModel.Configure(b);
        WorkspaceAnalysisModel.Configure(b);
        EvidencePolicyModel.Configure(b);
        SourceGovernorModel.Configure(b);
        CrawlRecoveryModel.Configure(b);
        FeedbackReviewModel.Configure(b);
        ResearchTrace.Configure(b);
        ResearchTopicModel.Configure(b);
        NotificationModel.Configure(b);
        ResearchMeasurementModel.Configure(b);
        ProviderCallModel.Configure(b);
        var cache = b.Entity<ExtractionCache>();
        cache.HasKey(x => x.Id);
        cache.Property(x => x.Id).HasMaxLength(64);
        cache.Property(x => x.ContextHash).HasMaxLength(64);
        cache.Property(x => x.ProfileHash).HasMaxLength(64);
        cache.Property(x => x.AnchorId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        cache.Property(x => x.PostId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        cache.HasIndex(x => x.PostId);
        var dependency = b.Entity<ExtractionCacheDependency>();
        dependency.HasKey(x => new { x.CacheId, x.ContentId });
        dependency.Property(x => x.CacheId).HasMaxLength(64);
        dependency.Property(x => x.ContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        dependency.HasIndex(x => x.ContentId);
        dependency.HasOne<ExtractionCache>().WithMany().HasForeignKey(x => x.CacheId).OnDelete(DeleteBehavior.Cascade);
        var watch = b.Entity<ScheduledPost>();
        watch.HasKey(x => new { x.ScheduleId, x.ExternalId });
        watch.Property(x => x.ExternalId).HasMaxLength(128).UseCollation("Latin1_General_100_BIN2");
        watch.Property(x => x.StopReason).HasMaxLength(80);
        watch.HasIndex(x => new { x.ScheduleId, x.NextDueUtc });
        watch.HasOne<CollectionSchedule>().WithMany().HasForeignKey(x => x.ScheduleId).OnDelete(DeleteBehavior.Cascade);
        var corpus = b.Entity<CorpusEmbedding>();
        corpus.HasKey(x => new { x.ContentId, x.Space });
        corpus.Property(x => x.ContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        corpus.Property(x => x.Space).HasMaxLength(250);
        corpus.Property(x => x.DependencyHash).HasMaxLength(64);
        corpus.HasOne<Content>().WithMany().HasForeignKey(x => x.ContentId).OnDelete(DeleteBehavior.Cascade);
        var sentiment = b.Entity<ContentSentimentAssessment>();
        sentiment.HasKey(x => new { x.ContentId, x.Space });
        sentiment.Property(x => x.ContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        sentiment.Property(x => x.Space).HasMaxLength(250);
        sentiment.Property(x => x.DependencyHash).HasMaxLength(64);
        sentiment.Property(x => x.Language).HasMaxLength(16);
        sentiment.Property(x => x.Sentiment).HasMaxLength(16);
        sentiment.Property(x => x.BinaryPolarity).HasMaxLength(16);
        sentiment.HasIndex(x => new { x.Space, x.Sentiment });
        sentiment.HasOne<Content>().WithMany().HasForeignKey(x => x.ContentId).OnDelete(DeleteBehavior.Cascade);
        BusinessModel.Configure(b);
        var live=b.Entity<LiveResearchRun>();live.HasKey(x=>x.Id);
        live.Property(x=>x.OwnerKey).HasMaxLength(64);live.Property(x=>x.RequestKey).HasMaxLength(128);
        live.Property(x=>x.RequestHash).HasMaxLength(64);live.Property(x=>x.State).HasMaxLength(24);
        live.Property(x=>x.ErrorCode).HasMaxLength(200);live.HasIndex(x=>new{x.OwnerKey,x.RequestKey}).IsUnique();
        live.HasIndex(x=>new{x.State,x.CreatedUtc});
        var answer = b.Entity<ResearchAnswerRun>();
        answer.HasKey(x => x.Id);
        answer.Property(x => x.OwnerKey).HasMaxLength(64);
        answer.Property(x => x.RequestKey).HasMaxLength(128);
        answer.Property(x => x.RequestHash).HasMaxLength(64);
        answer.Property(x => x.QuestionJson).HasMaxLength(16000);
        answer.Property(x => x.CorpusHash).HasMaxLength(64);
        answer.Property(x => x.State).HasMaxLength(24);
        answer.Property(x => x.ErrorCode).HasMaxLength(64);
        answer.Property(x => x.PostKeys).HasMaxLength(8000);
        answer.HasIndex(x => new { x.OwnerKey, x.RequestKey }).IsUnique();
        answer.HasIndex(x => x.ExpiresUtc);
        answer.HasIndex(x => new { x.OwnerKey, x.RequestHash, x.CreatedUtc });
        var schedule = b.Entity<CollectionSchedule>();
        schedule.HasKey(x => x.Id);
        schedule.Property(x => x.Name).HasMaxLength(120);
        schedule.Property(x => x.Source).HasMaxLength(24);
        schedule.Property(x => x.Community).HasMaxLength(128);
        schedule.Property(x => x.Sort).HasMaxLength(16);
        schedule.Property(x => x.Mode).HasMaxLength(16);
        schedule.Property(x => x.Query).HasMaxLength(250);
        schedule.Property(x => x.TimeRange).HasMaxLength(16);
        schedule.HasIndex(x => new { x.Enabled, x.NextRunUtc });
        var check = b.Entity<CollectionCheck>();
        check.HasKey(x => x.Id);
        check.Property(x => x.State).HasMaxLength(24);
        check.Property(x => x.ErrorCode).HasMaxLength(64);
        check.HasIndex(x => new { x.ScheduleId, x.StartedUtc });
        check.HasOne<CollectionSchedule>().WithMany().HasForeignKey(x => x.ScheduleId).OnDelete(DeleteBehavior.Cascade);
        var audience = b.Entity<ResearchAudience>();
        audience.HasKey(x => x.Id);
        audience.Property(x => x.Name).HasMaxLength(120);
        audience.Property(x => x.MembersJson).HasMaxLength(40000);
        var c = b.Entity<Content>();
        c.HasQueryFilter(x => (!PublicCatalogOnly || x.Source == "reddit" || x.Source == "reddit-archive" || x.Source == "hackernews" || x.Source == "youtube" || x.Source == "tiktok" || x.Source == "threads" || x.Source == "facebook") &&
            (!RequireWorkspaceContent || WorkspaceContentGrants.Any(g => g.WorkspaceId == ContentWorkspaceId && g.ContentId == (x.Kind == "Post" ? x.Id : x.PostId) && g.Source == x.Source && g.Status == "Active") &&
                WorkspaceMemberships.Any(m => m.WorkspaceId == ContentWorkspaceId && m.UserId == ContentActorId && m.Status == "Active" && BusinessUsers.Any(u => u.Id == m.UserId && !u.Disabled))));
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
        r.Property(x => x.SourceUrl).HasMaxLength(2048);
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
        var a = b.Entity<AnalysisRun>();
        a.HasKey(x => x.Id);
        a.Property(x => x.PostId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        a.Property(x => x.IdempotencyKey).HasMaxLength(128);
        a.HasIndex(x => x.IdempotencyKey).IsUnique();
        a.HasIndex(x => new { x.PostId, x.CreatedUtc });
        a.HasIndex(x => new { x.State, x.LeaseUntilUtc });
        a.Property(x => x.RequestHash).HasMaxLength(64);
        a.Property(x => x.ContextHash).HasMaxLength(64);
        a.Property(x => x.Provider).HasMaxLength(20);
        a.Property(x => x.Model).HasMaxLength(160);
        a.Property(x => x.EmbeddingSpace).HasMaxLength(250);
        a.Property(x => x.PipelineVersion).HasMaxLength(200);
        a.Property(x => x.State).HasMaxLength(24);
        a.Property(x => x.ErrorCode).HasMaxLength(64);
        var u = b.Entity<AnalysisUnit>();
        u.HasKey(x => x.Id);
        u.Property(x => x.AnchorId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        u.Property(x => x.ContextHash).HasMaxLength(64);
        u.Property(x => x.State).HasMaxLength(24);
        u.Property(x => x.ErrorCode).HasMaxLength(64);
        u.HasIndex(x => new { x.RunId, x.AnchorId }).IsUnique();
        u.HasOne<AnalysisRun>().WithMany().HasForeignKey(x => x.RunId).OnDelete(DeleteBehavior.Cascade);
        var p = b.Entity<ProblemMention>();
        p.HasKey(x => x.Id);
        p.Property(x => x.Pain).HasMaxLength(700);
        p.Property(x => x.Category).HasMaxLength(32);
        p.Property(x => x.Industry).HasMaxLength(160);
        p.Property(x => x.Audience).HasMaxLength(300);
        p.Property(x => x.Job).HasMaxLength(500);
        p.Property(x => x.Stance).HasMaxLength(32);
        p.Property(x => x.Sentiment).HasMaxLength(16);
        p.HasOne<AnalysisUnit>().WithMany().HasForeignKey(x => x.UnitId).OnDelete(DeleteBehavior.Cascade);
        var v = b.Entity<MentionEmbedding>();
        v.HasKey(x => x.MentionId);
        v.Property(x => x.Space).HasMaxLength(250);
        v.HasIndex(x => x.Space);
        v.HasOne<ProblemMention>().WithOne().HasForeignKey<MentionEmbedding>(x => x.MentionId).OnDelete(DeleteBehavior.Cascade);
        // Derived records inherit the same source access boundary, including direct-ID reads.
        b.Entity<AnalysisRun>().HasQueryFilter(x => !RequireWorkspaceContent || Contents.Any(c => c.Id == x.PostId) &&
            (!Set<WorkspaceAnalysisScope>().Any(s => s.AnalysisRunId == x.Id) ||
                Set<WorkspaceAnalysisScope>().Any(s => s.AnalysisRunId == x.Id && s.WorkspaceId == ContentWorkspaceId && s.UserId == ContentActorId)));
        b.Entity<AnalysisUnit>().HasQueryFilter(x => !RequireWorkspaceContent || AnalysisRuns.Any(r => r.Id == x.RunId));
        b.Entity<ProblemMention>().HasQueryFilter(x => !RequireWorkspaceContent || AnalysisUnits.Any(u => u.Id == x.UnitId));
        b.Entity<MentionEmbedding>().HasQueryFilter(x => !RequireWorkspaceContent || ProblemMentions.Any(m => m.Id == x.MentionId));
        b.Entity<CorpusEmbedding>().HasQueryFilter(x => !RequireWorkspaceContent || Contents.Any(c => c.Id == x.ContentId));
        b.Entity<ContentSentimentAssessment>().HasQueryFilter(x => !RequireWorkspaceContent || Contents.Any(c => c.Id == x.ContentId));
        b.Entity<MetricSnapshot>().HasQueryFilter(x => !RequireWorkspaceContent || Contents.Any(c => c.Id == x.ContentId));
    }
}

public sealed class ProblemDbFactory : IDesignTimeDbContextFactory<ProblemDbContext>
{
    public ProblemDbContext CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<ProblemDbContext>()
        .UseSqlServer(Environment.GetEnvironmentVariable("ConnectionStrings__BrandTracker") ??
            Environment.GetEnvironmentVariable("ConnectionStrings__TopProblem") ??
            "Server=.\\SQLEXPRESS01;Database=BrandTracker;Integrated Security=True;TrustServerCertificate=True")
        .Options);
}

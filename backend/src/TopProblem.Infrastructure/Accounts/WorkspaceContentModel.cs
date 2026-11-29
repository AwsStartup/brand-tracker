using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class WorkspaceContentModel
{
    public static void Configure(ModelBuilder b)
    {
        var item = b.Entity<WorkspaceCollectionItem>();
        item.ToTable("WorkspaceCollectionItems", t => {
            t.HasCheckConstraint("CK_WorkspaceCollectionItems_Owner", "[OwnerKey]=LOWER(REPLACE(CONVERT(nvarchar(36),[UserId]),'-',''))");
            t.HasCheckConstraint("CK_WorkspaceCollectionItems_Origin", "([LiveRunId] IS NOT NULL AND [LiveRunId]=[RunId] AND [LegacyReviewId] IS NULL AND [OwnedCrawlId] IS NULL) OR ([LegacyReviewId] IS NOT NULL AND [LegacyReviewId]=[RunId] AND [LiveRunId] IS NULL AND [OwnedCrawlId] IS NULL) OR ([OwnedCrawlId] IS NOT NULL AND [OwnedCrawlId]=[RunId] AND [CrawlRunId] IS NOT NULL AND [OwnedCrawlId]=[CrawlRunId] AND [LiveRunId] IS NULL AND [LegacyReviewId] IS NULL)");
        });
        item.HasKey(x => new { x.WorkspaceId, x.RunId, x.ContentId });
        item.Property(x => x.ContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        item.Property(x => x.OwnerKey).HasMaxLength(64);
        item.Property(x => x.Basis).HasMaxLength(32);
        item.Property(x => x.ObservationHash).HasMaxLength(64);
        item.HasOne<Workspace>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.OwnerUserId }).OnDelete(DeleteBehavior.Restrict);
        item.HasOne<LiveResearchRun>().WithMany().HasForeignKey(x => new { x.LiveRunId, x.OwnerKey })
            .HasPrincipalKey(x => new { x.Id, x.OwnerKey }).OnDelete(DeleteBehavior.Restrict);
        item.HasOne<WorkspaceLegacyReview>().WithMany().HasForeignKey(x => new { x.LegacyReviewId, x.WorkspaceId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.WorkspaceId, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        item.HasOne<WorkspaceCrawlScope>().WithMany().HasForeignKey(x => new { x.OwnedCrawlId, x.WorkspaceId, x.UserId })
            .HasPrincipalKey(x => new { x.CrawlRunId, x.WorkspaceId, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        item.HasOne<Content>().WithMany().HasForeignKey(x => x.ContentId).OnDelete(DeleteBehavior.Cascade);
        item.HasOne<CrawlRun>().WithMany().HasForeignKey(x => x.CrawlRunId).OnDelete(DeleteBehavior.Restrict);

        var grant = b.Entity<WorkspaceContentGrant>();
        grant.ToTable("WorkspaceContentGrants", t => t.HasCheckConstraint("CK_WorkspaceContentGrants_State", "[Revision]>0 AND (([Status]='Active' AND [RevokedUtc] IS NULL) OR ([Status]='Revoked' AND [RevokedUtc] IS NOT NULL))"));
        grant.HasKey(x => new { x.WorkspaceId, x.ContentId });
        grant.Property(x => x.ContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        grant.Property(x => x.Source).HasMaxLength(24);
        grant.Property(x => x.Status).HasMaxLength(24);
        grant.Property(x => x.RevocationReason).HasMaxLength(500);
        grant.Property(x => x.Revision).IsConcurrencyToken();
        grant.HasIndex(x => new { x.WorkspaceId, x.Status, x.CreatedUtc });
        grant.HasOne<WorkspaceCollectionItem>().WithMany().HasForeignKey(x => new { x.WorkspaceId, RunId = x.AdmissionRunId, x.ContentId })
            .OnDelete(DeleteBehavior.Cascade);
        var review = b.Entity<WorkspaceLegacyReview>();
        review.HasKey(x => x.Id);
        review.HasAlternateKey(x => new { x.Id, x.WorkspaceId, x.UserId });
        review.Property(x => x.RequestHash).HasMaxLength(64);
        review.Property(x => x.Reason).HasMaxLength(500);
        review.HasOne<Workspace>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.OwnerUserId }).OnDelete(DeleteBehavior.Restrict);
        var utc = new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        review.Property(x => x.CreatedUtc).HasConversion(utc);
        var scope = b.Entity<WorkspaceCrawlScope>();
        scope.ToTable("WorkspaceCrawlScopes");
        scope.HasKey(x => x.CrawlRunId);
        scope.HasAlternateKey(x => new { x.CrawlRunId, x.WorkspaceId, x.UserId });
        scope.Property(x => x.RequiredContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        scope.HasOne<CrawlRun>().WithMany().HasForeignKey(x => x.CrawlRunId).OnDelete(DeleteBehavior.Restrict);
        scope.HasOne<Workspace>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.OwnerUserId }).OnDelete(DeleteBehavior.Restrict);
        scope.Property(x => x.CreatedUtc).HasConversion(utc);
        foreach (var entity in new[] { item.Metadata, grant.Metadata })
            foreach (var p in entity.GetProperties().Where(p => p.ClrType == typeof(DateTime) || p.ClrType == typeof(DateTime?))) p.SetValueConverter(utc);
    }
}

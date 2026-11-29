using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class FeedbackReviewModel
{
    public static void Configure(ModelBuilder b)
    {
        var annotation = b.Entity<FeedbackAnnotation>();
        annotation.ToTable("FeedbackAnnotations"); annotation.HasKey(x => new { x.WorkspaceId, x.BrandId, x.ContentId });
        annotation.Property(x => x.ContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        annotation.Property(x => x.PostId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        annotation.Property(x => x.SourceRevision).HasMaxLength(64);
        annotation.Property(x => x.Revision).IsConcurrencyToken();
        annotation.Property(x => x.Decision).HasMaxLength(16); annotation.Property(x => x.Relevance).HasMaxLength(16);
        annotation.Property(x => x.Sentiment).HasMaxLength(16); annotation.Property(x => x.Intent).HasMaxLength(16);
        annotation.Property(x => x.Aspect).HasMaxLength(120); annotation.Property(x => x.TagsJson).HasMaxLength(2400); annotation.Property(x => x.Note).HasMaxLength(500);
        annotation.HasIndex(x => new { x.WorkspaceId, x.BrandId, x.PostId });
        annotation.HasOne<Workspace>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.UserId }).HasPrincipalKey(x => new { x.Id, x.OwnerUserId }).OnDelete(DeleteBehavior.Restrict);
        annotation.HasOne<CrmBrand>().WithMany().HasForeignKey(x => new { x.BrandId, x.UserId }).HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        annotation.HasOne<Content>().WithMany().HasForeignKey(x => x.ContentId).OnDelete(DeleteBehavior.Cascade);
        var receipt = b.Entity<FeedbackReviewReceipt>();
        receipt.ToTable("FeedbackReviewReceipts"); receipt.HasKey(x => new { x.WorkspaceId, x.UserId, x.OperationKey });
        receipt.Property(x => x.OperationKey).HasMaxLength(128); receipt.Property(x => x.RequestHash).HasMaxLength(64);
        receipt.HasOne<Workspace>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.UserId }).HasPrincipalKey(x => new { x.Id, x.OwnerUserId }).OnDelete(DeleteBehavior.Restrict);
        var snapshot = b.Entity<FeedbackReviewSnapshot>();
        snapshot.ToTable("FeedbackReviewSnapshots"); snapshot.HasKey(x => x.Id);
        snapshot.Property(x => x.PostId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        snapshot.Property(x => x.BrandName).HasMaxLength(120);
        snapshot.Property(x => x.ActorStampHash).HasMaxLength(64); snapshot.Property(x => x.PolicyHash).HasMaxLength(64);
        snapshot.Property(x => x.Fingerprint).HasMaxLength(64); snapshot.Property(x => x.AnnotationHash).HasMaxLength(64);
        snapshot.HasIndex(x => x.ExpiresUtc);
        snapshot.HasOne<Workspace>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.UserId }).HasPrincipalKey(x => new { x.Id, x.OwnerUserId }).OnDelete(DeleteBehavior.Restrict);
        snapshot.HasOne<CrmBrand>().WithMany().HasForeignKey(x => new { x.BrandId, x.UserId }).HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        var utc = new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        foreach (var entity in new[] { annotation.Metadata, receipt.Metadata, snapshot.Metadata })
            foreach (var property in entity.GetProperties().Where(p => p.ClrType == typeof(DateTime))) property.SetValueConverter(utc);
    }
}

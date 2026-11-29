using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class CrmIntakeModel
{
    public static void Configure(ModelBuilder b)
    {
        var intake = b.Entity<CrmIntake>();
        intake.ToTable("CrmIntakes"); intake.HasKey(x => x.Id);
        intake.HasAlternateKey(x => new { x.Id, x.UserId });
        intake.HasAlternateKey(x => new { x.Id, x.UserId, x.WorkspaceId, x.BrandId, x.CaseId });
        intake.Property(x => x.RequestHash).HasMaxLength(64);
        intake.Property(x => x.PreviewHash).HasMaxLength(64);
        intake.HasIndex(x => new { x.UserId, x.CreatedUtc });
        intake.HasOne<CrmCase>().WithMany().HasForeignKey(x => new { x.CaseId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        intake.HasOne<CrmBrand>().WithMany().HasForeignKey(x => new { x.BrandId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        intake.HasOne<Workspace>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.OwnerUserId }).OnDelete(DeleteBehavior.Restrict);

        var source = b.Entity<CrmEvidenceSource>();
        source.ToTable("CrmEvidenceSources"); source.HasKey(x => x.EvidenceId);
        source.Property(x => x.ContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        source.Property(x => x.PostId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        source.Property(x => x.SourceRevision).HasMaxLength(64);
        source.Property(x => x.Field).HasMaxLength(24);
        source.Property(x => x.DependenciesJson).HasMaxLength(16000);
        source.HasIndex(x => new { x.CaseId, x.ContentId }).IsUnique();
        source.HasIndex(x => new { x.UserId, x.BrandId, x.ContentId });
        source.HasOne<CrmEvidence>().WithOne().HasForeignKey<CrmEvidenceSource>(x => new { x.EvidenceId, x.CaseId, x.UserId })
            .HasPrincipalKey<CrmEvidence>(x => new { x.Id, x.CaseId, x.UserId }).OnDelete(DeleteBehavior.Cascade);
        source.HasOne<CrmCase>().WithMany().HasForeignKey(x => new { x.CaseId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        source.HasOne<CrmBrand>().WithMany().HasForeignKey(x => new { x.BrandId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        source.HasOne<Workspace>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.OwnerUserId }).OnDelete(DeleteBehavior.Restrict);
        source.HasOne<CrmIntake>().WithMany().HasForeignKey(x => new { x.IntakeId, x.UserId, x.WorkspaceId, x.BrandId, x.CaseId })
            .HasPrincipalKey(x => new { x.Id, x.UserId, x.WorkspaceId, x.BrandId, x.CaseId }).OnDelete(DeleteBehavior.Restrict);
        // Deliberately no Content FK: deletion removes text, while the CRM audit reference survives.
        var utc = new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        intake.Property(x => x.CreatedUtc).HasConversion(utc);
        source.Property(x => x.CreatedUtc).HasConversion(utc); source.Property(x => x.UpdatedUtc).HasConversion(utc);
    }
}

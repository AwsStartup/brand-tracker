using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class CrmModel
{
    public static void Configure(ModelBuilder b)
    {
        var brand = b.Entity<CrmBrand>();
        Own(brand, "CrmBrands");
        brand.Property(x => x.Name).HasMaxLength(120);
        brand.Property(x => x.Kind).HasMaxLength(24);
        brand.Property(x => x.Website).HasMaxLength(2048);
        brand.Property(x => x.Description).HasMaxLength(2000);
        brand.Property(x => x.Revision).IsConcurrencyToken();
        brand.HasIndex(x => new { x.UserId, x.UpdatedUtc });
        brand.HasOne<Workspace>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.OwnerUserId }).OnDelete(DeleteBehavior.Restrict);

        var issue = b.Entity<CrmCase>();
        Own(issue, "CrmCases");
        issue.Property(x => x.IssueKey).HasMaxLength(24).HasDefaultValue("");
        issue.Property(x => x.Title).HasMaxLength(160);
        issue.Property(x => x.Description).HasMaxLength(4000);
        issue.Property(x => x.Stage).HasMaxLength(24);
        issue.Property(x => x.Priority).HasMaxLength(24);
        issue.Property(x => x.Resolution).HasMaxLength(4000);
        issue.Property(x => x.Revision).IsConcurrencyToken();
        issue.HasIndex(x => new { x.UserId, x.Stage, x.UpdatedUtc });
        issue.HasIndex(x => new { x.UserId, x.AssigneeUserId, x.Stage });
        issue.HasOne<CrmBrand>().WithMany().HasForeignKey(x => new { x.BrandId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);

        var action = b.Entity<CrmAction>();
        Own(action, "CrmActions");
        action.Property(x => x.Title).HasMaxLength(160);
        action.Property(x => x.Notes).HasMaxLength(2000);
        action.Property(x => x.Status).HasMaxLength(24);
        action.Property(x => x.Priority).HasMaxLength(24).HasDefaultValue("Normal");
        action.Property(x => x.SortOrder).HasDefaultValue(0);
        action.Property(x => x.Revision).IsConcurrencyToken();
        action.HasIndex(x => new { x.UserId, x.Status, x.DueDate });
        action.HasIndex(x => new { x.UserId, x.AssigneeUserId, x.Status, x.DueDate });
        action.HasOne<CrmCase>().WithMany().HasForeignKey(x => new { x.CaseId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);

        var evidence = b.Entity<CrmEvidence>();
        Own(evidence, "CrmEvidence");
        evidence.HasAlternateKey(x => new { x.Id, x.CaseId, x.UserId });
        evidence.Property(x => x.Title).HasMaxLength(160);
        evidence.Property(x => x.Url).HasMaxLength(2048);
        evidence.Property(x => x.Note).HasMaxLength(4000);
        evidence.Property(x => x.Revision).IsConcurrencyToken();
        evidence.HasOne<CrmCase>().WithMany().HasForeignKey(x => new { x.CaseId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);

        var activity = b.Entity<CrmActivity>();
        Own(activity, "CrmActivities");
        activity.Property(x => x.Kind).HasMaxLength(40);
        activity.Property(x => x.Summary).HasMaxLength(4000);
        activity.Property(x => x.MentionsJson).HasMaxLength(2000).HasDefaultValue("");
        activity.HasIndex(x => new { x.UserId, x.CaseId, x.CreatedUtc });
        activity.HasOne<CrmCase>().WithMany().HasForeignKey(x => new { x.CaseId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);

        // SQL datetime2 drops Kind; CRM timestamps must retain UTC on JSON round trips.
        var utc = new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        foreach (var entity in new[] { brand.Metadata, issue.Metadata, action.Metadata, evidence.Metadata, activity.Metadata })
            foreach (var property in entity.GetProperties().Where(p => p.ClrType == typeof(DateTime) || p.ClrType == typeof(DateTime?)))
                property.SetValueConverter(utc);
    }

    private static void Own<T>(EntityTypeBuilder<T> entity, string table) where T : class, ICrmOwned
    {
        entity.ToTable(table);
        entity.HasKey(x => x.Id);
        entity.HasAlternateKey(x => new { x.Id, x.UserId });
        entity.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

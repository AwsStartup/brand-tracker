using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class WorkspaceModel
{
    public static void Configure(ModelBuilder b)
    {
        var workspace = b.Entity<Workspace>();
        workspace.ToTable("Workspaces", t => t.HasCheckConstraint("CK_Workspaces_Values", "LEN(LTRIM(RTRIM([Name])))>0 AND [Revision]>0"));
        workspace.HasKey(x => x.Id);
        workspace.HasAlternateKey(x => new { x.Id, x.OwnerUserId });
        workspace.HasIndex(x => x.OwnerUserId).IsUnique();
        workspace.Property(x => x.Name).HasMaxLength(120);
        workspace.Property(x => x.IssueSequence).HasDefaultValue(0);
        workspace.Property(x => x.Revision).IsConcurrencyToken();
        workspace.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.OwnerUserId).OnDelete(DeleteBehavior.Restrict);

        var membership = b.Entity<WorkspaceMembership>();
        membership.ToTable("WorkspaceMemberships", t => {
            t.HasCheckConstraint("CK_WorkspaceMemberships_Role", "[Role] IN ('Owner','Manager','Analyst','Responder','Viewer')");
            t.HasCheckConstraint("CK_WorkspaceMemberships_Status", "[Status] IN ('Active','Suspended','Revoked') AND [Revision]>0");
        });
        membership.HasKey(x => new { x.WorkspaceId, x.UserId });
        membership.HasIndex(x => new { x.UserId, x.Status });
        membership.Property(x => x.Role).HasMaxLength(24);
        membership.Property(x => x.Status).HasMaxLength(24);
        membership.Property(x => x.PermissionsJson).HasMaxLength(1000).HasDefaultValue("");
        membership.Property(x => x.BrandScopeMode).HasMaxLength(16).HasDefaultValue("All");
        membership.Property(x => x.Revision).IsConcurrencyToken();
        membership.HasOne<Workspace>().WithMany().HasForeignKey(x => x.WorkspaceId).OnDelete(DeleteBehavior.Restrict);
        membership.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);

        var memberBrand = b.Entity<WorkspaceMemberBrand>();
        memberBrand.ToTable("WorkspaceMemberBrands");
        memberBrand.HasKey(x => new { x.WorkspaceId, x.UserId, x.BrandId });
        memberBrand.HasIndex(x => new { x.WorkspaceId, x.BrandId });
        memberBrand.HasOne<Workspace>().WithMany().HasForeignKey(x => x.WorkspaceId).OnDelete(DeleteBehavior.Restrict);
        memberBrand.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        memberBrand.HasOne<CrmBrand>().WithMany().HasForeignKey(x => x.BrandId).OnDelete(DeleteBehavior.Restrict);

        var invite = b.Entity<WorkspaceInvite>();
        invite.ToTable("WorkspaceInvites");
        invite.HasKey(x => x.Id);
        invite.Property(x => x.CodeHash).HasMaxLength(64);
        invite.HasIndex(x => x.CodeHash).IsUnique();
        invite.HasIndex(x => new { x.WorkspaceId, x.ExpiresUtc });
        invite.Property(x => x.Role).HasMaxLength(24);
        invite.Property(x => x.PermissionsJson).HasMaxLength(1000).HasDefaultValue("");
        invite.Property(x => x.BrandScopeMode).HasMaxLength(16).HasDefaultValue("All");
        invite.Property(x => x.BrandIdsJson).HasMaxLength(4000).HasDefaultValue("[]");
        invite.Property(x => x.Note).HasMaxLength(240).HasDefaultValue("");
        invite.HasOne<Workspace>().WithMany().HasForeignKey(x => x.WorkspaceId).OnDelete(DeleteBehavior.Restrict);
        invite.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.CreatedByUserId).OnDelete(DeleteBehavior.Restrict);

        var utc = new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        var utcNullable = new ValueConverter<DateTime?, DateTime?>(v => v, v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : null);
        foreach (var entity in new[] { workspace.Metadata, membership.Metadata, memberBrand.Metadata, invite.Metadata })
            foreach (var property in entity.GetProperties())
            {
                if (property.ClrType == typeof(DateTime)) property.SetValueConverter(utc);
                else if (property.ClrType == typeof(DateTime?)) property.SetValueConverter(utcNullable);
            }
    }
}

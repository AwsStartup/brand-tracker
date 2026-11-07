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
        workspace.Property(x => x.Revision).IsConcurrencyToken();
        workspace.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.OwnerUserId).OnDelete(DeleteBehavior.Restrict);

        var membership = b.Entity<WorkspaceMembership>();
        membership.ToTable("WorkspaceMemberships", t => {
            t.HasCheckConstraint("CK_WorkspaceMemberships_Role", "[Role] IN ('Owner','Analyst','Responder','Viewer')");
            t.HasCheckConstraint("CK_WorkspaceMemberships_Status", "[Status] IN ('Active','Suspended','Revoked') AND [Revision]>0");
        });
        membership.HasKey(x => new { x.WorkspaceId, x.UserId });
        membership.HasIndex(x => new { x.UserId, x.Status });
        membership.Property(x => x.Role).HasMaxLength(24);
        membership.Property(x => x.Status).HasMaxLength(24);
        membership.Property(x => x.Revision).IsConcurrencyToken();
        membership.HasOne<Workspace>().WithMany().HasForeignKey(x => x.WorkspaceId).OnDelete(DeleteBehavior.Restrict);
        membership.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);

        var utc = new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        foreach (var entity in new[] { workspace.Metadata, membership.Metadata })
            foreach (var property in entity.GetProperties().Where(p => p.ClrType == typeof(DateTime))) property.SetValueConverter(utc);
    }
}

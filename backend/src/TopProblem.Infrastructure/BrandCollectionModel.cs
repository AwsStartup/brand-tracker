using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class BrandCollectionModel
{
    public static void Configure(ModelBuilder b)
    {
        b.Entity<LiveResearchRun>().HasAlternateKey(x => new { x.Id, x.OwnerKey });
        b.Entity<BrandIdentityVersion>().HasAlternateKey(x => new { x.BrandId, x.UserId, x.Revision });
        var row = b.Entity<BrandCollectionSnapshot>();
        row.ToTable("BrandCollectionSnapshots", t => {
            t.UseSqlOutputClause(false);
            t.HasTrigger("TR_BrandCollectionSnapshots_Immutable");
            t.HasCheckConstraint("CK_BrandCollectionSnapshots_Json", "ISJSON([SnapshotJson])=1 AND DATALENGTH([SnapshotJson])<=262144");
            t.HasCheckConstraint("CK_BrandCollectionSnapshots_Owner", "[OwnerKey]=LOWER(REPLACE(CONVERT(nvarchar(36),[UserId]),'-','')) AND [ProfileRevision]>0");
        });
        row.HasKey(x => x.Id);
        row.Property(x => x.OwnerKey).HasMaxLength(64);
        row.Property(x => x.SnapshotHash).HasMaxLength(64);
        row.Property(x => x.CreatedUtc).HasConversion(new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc)));
        row.HasOne<LiveResearchRun>().WithOne().HasForeignKey<BrandCollectionSnapshot>(x => new { x.Id, x.OwnerKey })
            .HasPrincipalKey<LiveResearchRun>(x => new { x.Id, x.OwnerKey }).OnDelete(DeleteBehavior.Restrict);
        row.HasOne<BrandIdentityVersion>().WithMany().HasForeignKey(x => new { x.BrandId, x.UserId, x.ProfileRevision })
            .HasPrincipalKey(x => new { x.BrandId, x.UserId, x.Revision }).OnDelete(DeleteBehavior.Restrict);
        foreach (var property in row.Metadata.GetProperties()) property.SetAfterSaveBehavior(PropertySaveBehavior.Throw);
    }
}

using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class BrandIdentityModel
{
    public static void Configure(ModelBuilder b)
    {
        var profile = b.Entity<BrandIdentityProfile>();
        Own(profile, "BrandIdentityProfiles");
        profile.Property(x => x.DefinitionJson).IsRequired();
        profile.Property(x => x.DefinitionHash).HasMaxLength(64);
        profile.Property(x => x.Revision).IsConcurrencyToken();
        profile.HasOne<CrmBrand>().WithMany().HasForeignKey(x => new { x.Id, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        profile.ToTable("BrandIdentityProfiles", t => t.HasCheckConstraint("CK_BrandIdentityProfiles_Json", "ISJSON([DefinitionJson])=1 AND DATALENGTH([DefinitionJson])<=131072"));
        var version = b.Entity<BrandIdentityVersion>();
        Own(version, "BrandIdentityVersions");
        version.Property(x => x.DefinitionJson).IsRequired();
        version.Property(x => x.DefinitionHash).HasMaxLength(64);
        version.HasIndex(x => new { x.BrandId, x.UserId, x.Revision }).IsUnique();
        version.HasOne<BrandIdentityProfile>().WithMany().HasForeignKey(x => new { x.BrandId, x.UserId })
            .HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        version.ToTable("BrandIdentityVersions", t => t.HasCheckConstraint("CK_BrandIdentityVersions_Json", "ISJSON([DefinitionJson])=1 AND DATALENGTH([DefinitionJson])<=131072"));
        var utc = new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        foreach (var entity in new[] { profile.Metadata, version.Metadata })
            foreach (var p in entity.GetProperties().Where(p => p.ClrType == typeof(DateTime) || p.ClrType == typeof(DateTime?))) p.SetValueConverter(utc);
    }
    private static void Own<T>(EntityTypeBuilder<T> entity, string table) where T : class, ICrmOwned
    {
        entity.ToTable(table); entity.HasKey(x => x.Id); entity.HasAlternateKey(x => new { x.Id, x.UserId });
        entity.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

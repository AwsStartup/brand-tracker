using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class EvidencePolicyModel
{
    public static void Configure(ModelBuilder b)
    {
        var revision = b.Entity<SystemConfigRevision>();
        revision.ToTable("SystemConfigRevisions"); revision.HasKey(x => x.Id);
        revision.Property(x => x.Kind).HasMaxLength(32);
        revision.Property(x => x.Hash).HasMaxLength(64);
        revision.Property(x => x.ValuesJson).HasMaxLength(4000);
        revision.Property(x => x.State).HasMaxLength(16);
        revision.HasAlternateKey(x => new { x.Kind, x.Revision });
        revision.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.ActorId).OnDelete(DeleteBehavior.Restrict);
        revision.Property(x => x.CreatedUtc).HasConversion(new ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc)));
        var pointer = b.Entity<SystemConfigPointer>();
        pointer.ToTable("SystemConfigPointers"); pointer.HasKey(x => x.Kind);
        pointer.Property(x => x.Kind).HasMaxLength(32);
        pointer.Property(x => x.Revision).IsConcurrencyToken();
        pointer.HasOne<SystemConfigRevision>().WithMany().HasForeignKey(x => new { x.Kind, x.Revision })
            .HasPrincipalKey(x => new { x.Kind, x.Revision }).OnDelete(DeleteBehavior.Restrict);
    }
}

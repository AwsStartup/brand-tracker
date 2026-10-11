using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
namespace TopProblem.Infrastructure;
internal static class ProviderCallModel
{
    public static void Configure(ModelBuilder b)
    {
        var p=b.Entity<ProviderCall>();p.HasKey(x=>x.Id);p.HasIndex(x=>new{x.RunId,x.StartedUtc});p.HasIndex(x=>x.StartedUtc);
        p.HasOne<ResearchAnswerRun>().WithMany().HasForeignKey(x=>x.RunId).OnDelete(DeleteBehavior.Restrict);
        p.Property(x=>x.Provider).HasMaxLength(32);p.Property(x=>x.Model).HasMaxLength(160);
        p.Property(x=>x.Kind).HasMaxLength(24);p.Property(x=>x.Operation).HasMaxLength(64);p.Property(x=>x.State).HasMaxLength(32);
        p.Property(x=>x.RequestId).HasMaxLength(160);p.Property(x=>x.ResponseId).HasMaxLength(160);p.Property(x=>x.ReturnedModel).HasMaxLength(160);
        p.Property(x=>x.ProviderState).HasMaxLength(40);p.Property(x=>x.ErrorCode).HasMaxLength(64);p.Property(x=>x.RateVersion).HasMaxLength(80);
        p.Property(x=>x.InputVndPerMillion).HasPrecision(18,4);p.Property(x=>x.OutputVndPerMillion).HasPrecision(18,4);
    }
}

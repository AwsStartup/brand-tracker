using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
namespace TopProblem.Infrastructure;

internal static class ResearchMeasurementModel
{
    public static void Configure(ModelBuilder b)
    {
        var cost=b.Entity<ResearchCostSnapshot>();cost.HasKey(x=>x.RunId);
        cost.Property(x=>x.Provider).HasMaxLength(32);cost.Property(x=>x.Model).HasMaxLength(160);
        cost.Property(x=>x.ModelRevision).HasMaxLength(32);cost.Property(x=>x.RateVersion).HasMaxLength(80);
        cost.Property(x=>x.InputVndPerMillion).HasPrecision(18,4);cost.Property(x=>x.OutputVndPerMillion).HasPrecision(18,4);
        cost.HasOne<ResearchAnswerRun>().WithOne().HasForeignKey<ResearchCostSnapshot>(x=>x.RunId).OnDelete(DeleteBehavior.Restrict);
        var feedback=b.Entity<ResearchFeedback>();feedback.HasKey(x=>x.RunId);
        feedback.Property(x=>x.Rating).HasMaxLength(16);feedback.Property(x=>x.Reason).HasMaxLength(32);
        feedback.HasIndex(x=>x.UserId);feedback.HasIndex(x=>x.UpdatedUtc);
        feedback.HasOne<ResearchAnswerRun>().WithOne().HasForeignKey<ResearchFeedback>(x=>x.RunId).OnDelete(DeleteBehavior.Restrict);
        feedback.HasOne<BusinessUser>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

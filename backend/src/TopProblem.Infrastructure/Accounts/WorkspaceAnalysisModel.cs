using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class WorkspaceAnalysisModel
{
    public static void Configure(ModelBuilder b)
    {
        var scope=b.Entity<WorkspaceAnalysisScope>();
        scope.ToTable("WorkspaceAnalysisScopes");
        scope.HasKey(x=>x.AnalysisRunId);
        scope.Property(x=>x.ActorStampHash).HasMaxLength(64);
        scope.HasOne<AnalysisRun>().WithMany().HasForeignKey(x=>x.AnalysisRunId).OnDelete(DeleteBehavior.Cascade);
        scope.HasOne<Workspace>().WithMany().HasForeignKey(x=>new{x.WorkspaceId,x.UserId})
            .HasPrincipalKey(x=>new{x.Id,x.OwnerUserId}).OnDelete(DeleteBehavior.Restrict);
        scope.Property(x=>x.CreatedUtc).HasConversion(new ValueConverter<DateTime,DateTime>(v=>v,v=>DateTime.SpecifyKind(v,DateTimeKind.Utc)));
    }
}

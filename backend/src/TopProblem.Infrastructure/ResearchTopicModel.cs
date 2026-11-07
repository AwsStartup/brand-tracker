using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
namespace TopProblem.Infrastructure;

internal static class ResearchTopicModel
{
    public static void Configure(ModelBuilder b)
    {
        var topic = b.Entity<ResearchTopic>();
        topic.HasKey(x => x.Id);
        topic.Property(x => x.Name).HasMaxLength(120);
        topic.Property(x => x.Question).HasMaxLength(500);
        topic.Property(x => x.Mode).HasMaxLength(16);
        topic.Property(x => x.Focus).HasMaxLength(160);
        topic.Property(x => x.Revision).IsConcurrencyToken();
        topic.HasIndex(x => new { x.UserId, x.UpdatedUtc });
        topic.HasOne<BusinessUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        var link = b.Entity<ResearchTopicAnswer>();
        link.HasKey(x => new { x.TopicId, x.RunId });
        link.HasOne<ResearchTopic>().WithMany().HasForeignKey(x => x.TopicId).OnDelete(DeleteBehavior.Cascade);
        link.HasOne<ResearchAnswerRun>().WithMany().HasForeignKey(x => x.RunId).OnDelete(DeleteBehavior.Restrict);
        var watch = b.Entity<TopicWatchDraft>();
        watch.HasKey(x => x.TopicId);
        watch.Property(x => x.PlanJson).HasMaxLength(4000);
        watch.Property(x => x.Revision).IsConcurrencyToken();
        watch.HasOne<ResearchTopic>().WithOne().HasForeignKey<TopicWatchDraft>(x => x.TopicId).OnDelete(DeleteBehavior.Restrict);
        var follow = b.Entity<TopicFollow>();
        follow.HasKey(x => x.TopicId); follow.Property(x => x.PlanJson).HasMaxLength(4000);
        follow.Property(x => x.Status).HasMaxLength(40); follow.Property(x => x.Revision).IsConcurrencyToken();
        follow.HasIndex(x => new { x.Enabled, x.NextRunUtc });
        follow.HasOne<ResearchTopic>().WithOne().HasForeignKey<TopicFollow>(x => x.TopicId).OnDelete(DeleteBehavior.Restrict);
        var cycle = b.Entity<TopicFollowCycle>(); cycle.HasKey(x => x.RunId);
        cycle.Property(x => x.State).HasMaxLength(40); cycle.Property(x => x.PostIdsJson).HasMaxLength(4000);
        cycle.HasIndex(x => new { x.TopicId, x.CreatedUtc }); cycle.HasIndex(x => new { x.CompletedUtc, x.CreatedUtc });
        cycle.HasOne<TopicFollow>().WithMany().HasForeignKey(x => x.TopicId).OnDelete(DeleteBehavior.Restrict);
        cycle.HasOne<LiveResearchRun>().WithOne().HasForeignKey<TopicFollowCycle>(x => x.RunId).OnDelete(DeleteBehavior.Restrict);
        var observation = b.Entity<TopicFollowObservation>(); observation.HasKey(x => new { x.TopicId, x.PostId });
        observation.Property(x => x.PostId).HasMaxLength(100); observation.Property(x => x.Fingerprint).HasMaxLength(64);
        observation.HasOne<TopicFollow>().WithMany().HasForeignKey(x => x.TopicId).OnDelete(DeleteBehavior.Restrict);
    }
}

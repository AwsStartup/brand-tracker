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
    }
}

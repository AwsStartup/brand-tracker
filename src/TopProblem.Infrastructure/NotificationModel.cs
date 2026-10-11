using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
namespace TopProblem.Infrastructure;

internal static class NotificationModel
{
    public static void Configure(ModelBuilder b)
    {
        var p=b.Entity<NotificationPreference>();p.HasKey(x=>x.UserId);
        p.Property(x=>x.Email).HasMaxLength(254);p.Property(x=>x.VerificationHash).HasMaxLength(64);
        p.HasIndex(x=>x.LastScannedUtc);p.HasOne<BusinessUser>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict);
        var n=b.Entity<EmailNotification>();n.HasKey(x=>x.Id);
        n.Property(x=>x.EventKey).HasMaxLength(180);n.Property(x=>x.Category).HasMaxLength(24);
        n.Property(x=>x.Subject).HasMaxLength(200);n.Property(x=>x.State).HasMaxLength(24);n.Property(x=>x.ErrorCode).HasMaxLength(80);
        n.HasIndex(x=>new{x.UserId,x.EventKey}).IsUnique();n.HasIndex(x=>new{x.State,x.NextAttemptUtc});
        n.HasOne<BusinessUser>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

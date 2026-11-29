using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
namespace TopProblem.Infrastructure;

internal static class BusinessModel
{
    public static void Configure(ModelBuilder b)
    {
        var u=b.Entity<BusinessUser>(); u.HasKey(x=>x.Id);u.Property(x=>x.Email).HasMaxLength(254);u.HasIndex(x=>x.Email).IsUnique();
        u.Property(x=>x.Name).HasMaxLength(120);u.Property(x=>x.PasswordHash).HasMaxLength(600);u.Property(x=>x.SecurityStamp).HasMaxLength(64);u.Property(x=>x.Role).HasMaxLength(16);
        u.Property(x=>x.ResetHash).HasMaxLength(64);
        var p=b.Entity<BusinessPlan>();p.HasKey(x=>x.Id);p.Property(x=>x.Name).HasMaxLength(80);p.Property(x=>x.Description).HasMaxLength(1000);
        p.Property(x=>x.PlanTier).HasMaxLength(24).HasDefaultValue("Personal");
        p.Property(x=>x.IncludedSeats).HasDefaultValue(1);
        p.Property(x=>x.MaxSeats).HasDefaultValue(1);
        p.Property(x=>x.ExtraSeatPriceVnd).HasDefaultValue(0L);
        var o=b.Entity<BusinessOrder>();o.HasKey(x=>x.Id);o.Property(x=>x.Code).HasMaxLength(20);o.HasIndex(x=>x.Code).IsUnique();
        o.Property(x=>x.PlanName).HasMaxLength(80);o.Property(x=>x.State).HasMaxLength(24);o.Property(x=>x.ResolutionNote).HasMaxLength(1000);
        o.Property(x=>x.OrderKind).HasMaxLength(24).HasDefaultValue("Subscription");
        o.Property(x=>x.SeatsCount).HasDefaultValue(1);
        o.HasIndex(x=>new{x.UserId,x.State,x.EndsUtc});o.HasIndex(x=>new{x.WorkspaceId,x.State,x.EndsUtc});
        o.HasOne<BusinessUser>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict);
        o.HasOne<BusinessPlan>().WithMany().HasForeignKey(x=>x.PlanId).OnDelete(DeleteBehavior.Restrict);
        o.Property(x=>x.DiscountCode).HasMaxLength(32);
        o.HasIndex(x=>new{x.DiscountId,x.UserId,x.State});
        o.HasOne<BusinessDiscount>().WithMany().HasForeignKey(x=>x.DiscountId).OnDelete(DeleteBehavior.Restrict);
        var discount=b.Entity<BusinessDiscount>();discount.HasKey(x=>x.Id);
        discount.Property(x=>x.Code).HasMaxLength(32);discount.HasIndex(x=>x.Code).IsUnique();discount.Property(x=>x.Name).HasMaxLength(100);
        discount.HasOne<BusinessPlan>().WithMany().HasForeignKey(x=>x.PlanId).OnDelete(DeleteBehavior.Restrict);
        discount.HasOne<BusinessUser>().WithMany().HasForeignKey(x=>x.EligibleUserId).OnDelete(DeleteBehavior.Restrict);
        var pay=b.Entity<BusinessPayment>();pay.HasKey(x=>x.Id);pay.Property(x=>x.Id).ValueGeneratedNever();pay.Property(x=>x.Reference).HasMaxLength(120);
        pay.Property(x=>x.State).HasMaxLength(24);pay.Property(x=>x.Reason).HasMaxLength(1000);
        pay.Property(x=>x.TransferType).HasMaxLength(8);pay.Property(x=>x.TransferContent).HasMaxLength(4000);
        pay.Property(x=>x.AccountSuffix).HasMaxLength(4);pay.Property(x=>x.ResolutionNote).HasMaxLength(800);
        pay.HasOne<BusinessOrder>().WithMany().HasForeignKey(x=>x.OrderId).OnDelete(DeleteBehavior.Restrict);
        var usage=b.Entity<BusinessUsage>();usage.HasKey(x=>x.Id);usage.HasIndex(x=>new{x.UserId,x.PeriodStartUtc,x.OrderId});
        usage.HasIndex(x=>new{x.WorkspaceId,x.PeriodStartUtc,x.OrderId});
        usage.HasOne<BusinessUser>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict);
        var audit=b.Entity<BusinessAudit>();audit.HasKey(x=>x.Id);audit.Property(x=>x.Action).HasMaxLength(80);audit.Property(x=>x.Target).HasMaxLength(120);audit.Property(x=>x.Note).HasMaxLength(1000);
        var ext=b.Entity<BusinessExternalLogin>();
        ext.HasKey(x=>x.Id);
        ext.Property(x=>x.Provider).HasMaxLength(24);
        ext.Property(x=>x.ProviderSubject).HasMaxLength(160);
        ext.Property(x=>x.Email).HasMaxLength(254);
        ext.Property(x=>x.DisplayName).HasMaxLength(120);
        ext.Property(x=>x.AvatarUrl).HasMaxLength(512);
        ext.HasIndex(x=>new{x.Provider,x.ProviderSubject}).IsUnique();
        ext.HasIndex(x=>new{x.UserId,x.Provider}).IsUnique();
        ext.HasOne<BusinessUser>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

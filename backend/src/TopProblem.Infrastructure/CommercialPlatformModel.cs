using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

internal static class CommercialPlatformModel
{
    public static void Configure(ModelBuilder b)
    {
        var api = b.Entity<CrawlApiProviderRow>();
        api.ToTable("CrawlApiProviders");
        api.HasKey(x => x.ProviderId);
        api.Property(x => x.ProviderId).HasMaxLength(40);
        api.Property(x => x.EncryptedSecretsJson).HasMaxLength(8000);
        api.Property(x => x.KeyHint).HasMaxLength(32);
        api.Property(x => x.LastProbeState).HasMaxLength(32);
        api.Property(x => x.LastProbeMessage).HasMaxLength(500);

        var quota = b.Entity<CrawlApiQuotaBucket>();
        quota.ToTable("CrawlApiQuotaBuckets");
        quota.HasKey(x => new { x.ProviderId, x.PeriodKind, x.PeriodKey });
        quota.Property(x => x.ProviderId).HasMaxLength(40);
        quota.Property(x => x.PeriodKind).HasMaxLength(12);
        quota.Property(x => x.PeriodKey).HasMaxLength(16);
        quota.HasIndex(x => new { x.PeriodKind, x.PeriodKey });

        var session = b.Entity<CrawlSourceSessionRow>();
        session.ToTable("CrawlSourceSessions");
        session.HasKey(x => x.Source);
        session.Property(x => x.Source).HasMaxLength(24);
        session.Property(x => x.EncryptedPayload).HasMaxLength(160000);
        session.Property(x => x.AccountHint).HasMaxLength(120);
        session.Property(x => x.UserAgent).HasMaxLength(1024);
        session.Property(x => x.Status).HasMaxLength(24);
        session.Property(x => x.FreezeReason).HasMaxLength(80);

        var vnpay = b.Entity<VnPayTransaction>();
        vnpay.ToTable("VnPayTransactions");
        vnpay.HasKey(x => x.Id);
        vnpay.Property(x => x.TxnRef).HasMaxLength(40);
        vnpay.HasIndex(x => x.TxnRef).IsUnique();
        vnpay.HasIndex(x => new { x.OrderId, x.State });
        vnpay.Property(x => x.VnpTransactionNo).HasMaxLength(64);
        vnpay.Property(x => x.BankCode).HasMaxLength(32);
        vnpay.Property(x => x.CardType).HasMaxLength(32);
        vnpay.Property(x => x.ResponseCode).HasMaxLength(16);
        vnpay.Property(x => x.TransactionStatus).HasMaxLength(16);
        vnpay.Property(x => x.PayDate).HasMaxLength(20);
        vnpay.Property(x => x.State).HasMaxLength(24);
        vnpay.Property(x => x.ClientIp).HasMaxLength(64);
        vnpay.HasOne<BusinessOrder>().WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Restrict);

        var artifact = b.Entity<StoredArtifact>();
        artifact.ToTable("StoredArtifacts");
        artifact.HasKey(x => x.Id);
        artifact.Property(x => x.Kind).HasMaxLength(32);
        artifact.Property(x => x.ContentId).HasMaxLength(180).UseCollation("Latin1_General_100_BIN2");
        artifact.Property(x => x.StorageBackend).HasMaxLength(16);
        artifact.Property(x => x.ObjectKey).HasMaxLength(512);
        artifact.HasIndex(x => x.ObjectKey).IsUnique();
        artifact.HasIndex(x => new { x.WorkspaceId, x.Kind, x.CreatedUtc });
        artifact.Property(x => x.ContentType).HasMaxLength(120);
        artifact.Property(x => x.Sha256).HasMaxLength(64);
    }
}

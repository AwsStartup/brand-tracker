namespace TopProblem.Core;

public sealed class NotificationPreference
{
    public Guid UserId { get; set; }
    public string Email { get; set; } = "";
    public DateTime? VerifiedUtc { get; set; }
    public string? VerificationHash { get; set; }
    public DateTime? VerificationExpiresUtc { get; set; }
    public DateTime? VerificationRequestedUtc { get; set; }
    public int VerificationAttempts { get; set; }
    public bool Billing { get; set; }
    public bool Research { get; set; }
    public bool CollectionDigest { get; set; }
    public DateTime EnabledSinceUtc { get; set; } = DateTime.UtcNow;
    public DateTime LastScannedUtc { get; set; } = DateTime.UnixEpoch;
}

public sealed class EmailNotification
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string EventKey { get; set; } = "";
    public string Category { get; set; } = "";
    public string Subject { get; set; } = "";
    public string ProtectedPayload { get; set; } = "";
    public string State { get; set; } = "Pending";
    public int Attempts { get; set; }
    public string? ErrorCode { get; set; }
    public Guid? LeaseToken { get; set; }
    public DateTime? LeaseUntilUtc { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime NextAttemptUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresUtc { get; set; } = DateTime.UtcNow.AddDays(2);
    public DateTime? SentUtc { get; set; }
}

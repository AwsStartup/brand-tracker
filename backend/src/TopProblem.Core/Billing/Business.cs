namespace TopProblem.Core;

public sealed class BusinessUser
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Email { get; set; } = "";
    public string Name { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string SecurityStamp { get; set; } = Guid.NewGuid().ToString("N");
    public string Role { get; set; } = "Member";
    public bool Disabled { get; set; }
    public int FailedLogins { get; set; }
    public DateTime? LockedUntilUtc { get; set; }
    public string? ResetHash { get; set; }
    public DateTime? ResetExpiresUtc { get; set; }
    public Guid? ActiveWorkspaceId { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}
public sealed class BusinessPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string Description { get; set; } = "";
    public long PriceVnd { get; set; }
    public int DurationDays { get; set; } = 30;
    public int SearchLimit { get; set; } = 100;
    public bool Published { get; set; }
    public string PlanTier { get; set; } = "Personal"; // Personal | Business
    public int IncludedSeats { get; set; } = 1;
    public int MaxSeats { get; set; } = 1;
    public long ExtraSeatPriceVnd { get; set; }
}
// Commercial terms are snapshotted. Changing a plan never rewrites a customer's purchase.
public sealed class BusinessOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid? WorkspaceId { get; set; }
    public Guid PlanId { get; set; }
    public string OrderKind { get; set; } = "Subscription"; // Subscription | SeatAddon
    public int SeatsCount { get; set; } = 1;
    public string Code { get; set; } = "";
    public string PlanName { get; set; } = "";
    public long AmountVnd { get; set; }
    public long? ListPriceVnd { get; set; }
    public long DiscountVnd { get; set; }
    public Guid? DiscountId { get; set; }
    public string? DiscountCode { get; set; }
    public int DurationDays { get; set; }
    public int SearchLimit { get; set; }
    public string State { get; set; } = "Pending";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresUtc { get; set; } = DateTime.UtcNow.AddMinutes(30);
    public DateTime? PaidUtc { get; set; }
    public DateTime? StartsUtc { get; set; }
    public DateTime? EndsUtc { get; set; }
    public string? ResolutionNote { get; set; }
}
public sealed class BusinessPayment
{
    public long Id { get; set; }
    public Guid? OrderId { get; set; }
    public long AmountVnd { get; set; }
    public string Reference { get; set; } = "";
    public string State { get; set; } = "Review";
    public string Reason { get; set; } = "";
    public bool ReceiverVerified { get; set; }
    public string TransferType { get; set; } = "";
    public string TransferContent { get; set; } = "";
    public string AccountSuffix { get; set; } = "";
    public Guid? ResolvedBy { get; set; }
    public DateTime? ResolvedUtc { get; set; }
    public string? ResolutionNote { get; set; }
    public DateTime ReceivedUtc { get; set; } = DateTime.UtcNow;
}
public sealed class BusinessUsage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid? WorkspaceId { get; set; }
    public Guid? OrderId { get; set; }
    public DateTime PeriodStartUtc { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public bool Refunded { get; set; }
}
public sealed class BusinessAudit
{
    public long Id { get; set; }
    public Guid? ActorId { get; set; }
    public string Action { get; set; } = "";
    public string Target { get; set; } = "";
    public string Note { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class BusinessDiscount
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public int Percent { get; set; }
    public int MaxRedemptions { get; set; }
    public DateTime StartsUtc { get; set; }
    public DateTime EndsUtc { get; set; }
    public bool Enabled { get; set; }
    public bool FirstPurchaseOnly { get; set; } = true;
    public Guid? PlanId { get; set; }
    public Guid? EligibleUserId { get; set; }
}

public sealed class BusinessExternalLogin
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string Provider { get; set; } = ""; // google | github
    public string ProviderSubject { get; set; } = "";
    public string Email { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string? AvatarUrl { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime LastLoginUtc { get; set; } = DateTime.UtcNow;
}

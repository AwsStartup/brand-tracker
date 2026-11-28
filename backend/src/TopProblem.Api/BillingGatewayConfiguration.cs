using System.Data;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record BillingGatewayStoredPayload(
    bool CheckoutEnabled,
    string BankName,
    string BankAccount,
    string BankAccountName,
    string? EncryptedSePayWebhookKey,
    string? SePayKeyHint,
    bool VnPayEnabled,
    string VnPayTmnCode,
    string? EncryptedVnPayHashSecret,
    string? VnPaySecretHint,
    string VnPayPaymentUrl,
    string VnPayReturnUrl);

public sealed record BillingGatewayUpdateInput(
    bool CheckoutEnabled,
    string? BankName,
    string? BankAccount,
    string? BankAccountName,
    string? SePayWebhookKey,
    bool ClearSePayWebhookKey,
    bool VnPayEnabled,
    string? VnPayTmnCode,
    string? VnPayHashSecret,
    bool ClearVnPayHashSecret,
    string? VnPayPaymentUrl,
    string? VnPayReturnUrl);

public sealed record BillingGatewayStatusDto(
    bool CheckoutEnabled,
    bool SePayReady,
    string BankName,
    string BankAccount,
    string BankAccountName,
    bool HasSePayWebhookKey,
    string? SePayKeyHint,
    bool VnPayEnabled,
    bool VnPayReady,
    string VnPayTmnCode,
    bool HasVnPayHashSecret,
    string? VnPaySecretHint,
    string VnPayPaymentUrl,
    string VnPayReturnUrl,
    int PublishedPlansCount,
    int Revision);

public sealed class BillingGatewayConfiguration(
    ProblemDbContext db,
    BusinessOptions defaultBusiness,
    VnPayOptions defaultVnPay,
    ISecretCipher? cipher = null)
{
    public const string Kind = "billing-gateways";
    private const string Purpose = "BrandTracker.BillingGateways.v1";
    private (BusinessOptions Business, VnPayOptions VnPay, int Revision, BillingGatewayStoredPayload? Stored)? cached;

    public void InvalidateCache() => cached = null;

    public (BusinessOptions Business, VnPayOptions VnPay) Resolve()
    {
        var state = LoadSnapshot();
        return (state.Business, state.VnPay);
    }

    public async Task<BillingGatewayStatusDto> ReadStatusAsync(CancellationToken ct)
    {
        var state = LoadSnapshot();
        var publishedPlans = await db.BusinessPlans.AsNoTracking().CountAsync(x => x.Published, ct);
        var b = state.Business;
        var v = state.VnPay;
        return new BillingGatewayStatusDto(
            CheckoutEnabled: b.CheckoutEnabled,
            SePayReady: b.PaymentReady,
            BankName: b.BankName,
            BankAccount: b.BankAccount,
            BankAccountName: b.BankAccountName,
            HasSePayWebhookKey: !string.IsNullOrWhiteSpace(b.SePayWebhookKey),
            SePayKeyHint: state.Stored?.SePayKeyHint ?? Mask(b.SePayWebhookKey),
            VnPayEnabled: v.Enabled,
            VnPayReady: v.Ready,
            VnPayTmnCode: v.TmnCode,
            HasVnPayHashSecret: !string.IsNullOrWhiteSpace(v.HashSecret),
            VnPaySecretHint: state.Stored?.VnPaySecretHint ?? Mask(v.HashSecret),
            VnPayPaymentUrl: v.PaymentUrl,
            VnPayReturnUrl: v.ReturnUrl,
            PublishedPlansCount: publishedPlans,
            Revision: state.Revision);
    }

    public async Task<BillingGatewayStatusDto> SaveAsync(Guid actorId, BillingGatewayUpdateInput input, CancellationToken ct)
    {
        if (cipher == null)
            throw new BusinessException(503, "Kho mã hóa cấu hình thanh toán chưa sẵn sàng.");

        var paymentUrl = string.IsNullOrWhiteSpace(input.VnPayPaymentUrl)
            ? "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"
            : input.VnPayPaymentUrl.Trim();

        if (!Uri.TryCreate(paymentUrl, UriKind.Absolute, out var pUri) || pUri.Scheme != Uri.UriSchemeHttps)
            throw new ArgumentException("URL cổng thanh toán VNPay bắt buộc dùng giao thức HTTPS.");

        var returnUrl = (input.VnPayReturnUrl ?? "").Trim();
        if (returnUrl.Length > 0 && (!Uri.TryCreate(returnUrl, UriKind.Absolute, out var rUri) || rUri.Scheme is not ("https" or "http")))
            throw new ArgumentException("Return URL của VNPay không hợp lệ.");

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"system-config:billing-gateways"}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Billing config busy',1;",
            ct);

        var current = LoadSnapshot();
        var sepayPlain = input.ClearSePayWebhookKey
            ? ""
            : !string.IsNullOrWhiteSpace(input.SePayWebhookKey)
                ? input.SePayWebhookKey.Trim()
                : current.Business.SePayWebhookKey;

        if (sepayPlain.Length > 0 && sepayPlain.Length < 32)
            throw new ArgumentException("SePay Webhook Key cần tối thiểu 32 ký tự để đảm bảo an toàn xác thực.");

        var vnpayPlain = input.ClearVnPayHashSecret
            ? ""
            : !string.IsNullOrWhiteSpace(input.VnPayHashSecret)
                ? input.VnPayHashSecret.Trim()
                : current.VnPay.HashSecret;

        if (vnpayPlain.Length > 0 && vnpayPlain.Length < 16)
            throw new ArgumentException("VNPay HashSecret cần tối thiểu 16 ký tự.");

        var payload = new BillingGatewayStoredPayload(
            CheckoutEnabled: input.CheckoutEnabled,
            BankName: Clip(input.BankName, 80),
            BankAccount: Clip(input.BankAccount, 40),
            BankAccountName: Clip(input.BankAccountName, 120),
            EncryptedSePayWebhookKey: string.IsNullOrEmpty(sepayPlain) ? null : cipher.Protect(Purpose, sepayPlain),
            SePayKeyHint: Mask(sepayPlain),
            VnPayEnabled: input.VnPayEnabled,
            VnPayTmnCode: Clip(input.VnPayTmnCode, 32),
            EncryptedVnPayHashSecret: string.IsNullOrEmpty(vnpayPlain) ? null : cipher.Protect(Purpose, vnpayPlain),
            VnPaySecretHint: Mask(vnpayPlain),
            VnPayPaymentUrl: paymentUrl,
            VnPayReturnUrl: Clip(returnUrl, 240));

        var json = JsonSerializer.Serialize(payload, Intelligence.Json);
        var nextRev = (await db.Set<SystemConfigRevision>().Where(r => r.Kind == Kind).MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1;
        var revisionRow = new SystemConfigRevision
        {
            Kind = Kind,
            Revision = nextRev,
            ValuesJson = json,
            Hash = EvidencePolicies.Hash(Kind, json),
            State = "Published",
            ActorId = actorId
        };
        db.Add(revisionRow);

        var pointer = await db.Set<SystemConfigPointer>().SingleOrDefaultAsync(p => p.Kind == Kind, ct);
        if (pointer == null) db.Add(new SystemConfigPointer { Kind = Kind, Revision = nextRev });
        else pointer.Revision = nextRev;

        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actorId,
            Action = "BillingGatewayUpdated",
            Target = Kind,
            Note = $"rev={nextRev}; checkout={payload.CheckoutEnabled}; vnpay={payload.VnPayEnabled}; bank={payload.BankName}"
        });

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        cached = null;
        return await ReadStatusAsync(ct);
    }

    private (BusinessOptions Business, VnPayOptions VnPay, int Revision, BillingGatewayStoredPayload? Stored) LoadSnapshot()
    {
        if (cached.HasValue) return cached.Value;
        try
        {
            var revRows = (
                from p in db.Set<SystemConfigPointer>().AsNoTracking()
                join r in db.Set<SystemConfigRevision>().AsNoTracking()
                    on new { p.Kind, p.Revision } equals new { r.Kind, r.Revision }
                where p.Kind == Kind || p.Kind == "commercial-policy"
                select r).ToList();

            var rev = revRows.SingleOrDefault(x => x.Kind == Kind);
            var commRev = revRows.SingleOrDefault(x => x.Kind == "commercial-policy");
            var comm = commRev == null ? null : JsonSerializer.Deserialize<CommercialPolicySettings>(commRev.ValuesJson, Intelligence.Json);

            var regEnabled = comm?.RegistrationEnabled ?? defaultBusiness.RegistrationEnabled;
            var freeLimit = comm?.FreeSearchLimit ?? defaultBusiness.FreeSearchLimit;
            var orderHours = comm?.OrderExpiryHours ?? (defaultBusiness.OrderExpiryHours > 0 ? defaultBusiness.OrderExpiryHours : 24);

            if (rev == null)
            {
                var baseBusiness = comm == null ? defaultBusiness : new BusinessOptions
                {
                    Enabled = defaultBusiness.Enabled,
                    RegistrationEnabled = regEnabled,
                    FreeSearchLimit = freeLimit,
                    OrderExpiryHours = orderHours,
                    CheckoutEnabled = defaultBusiness.CheckoutEnabled,
                    BankName = defaultBusiness.BankName,
                    BankAccount = defaultBusiness.BankAccount,
                    BankAccountName = defaultBusiness.BankAccountName,
                    SePayWebhookKey = defaultBusiness.SePayWebhookKey
                };
                cached = (baseBusiness, defaultVnPay, 0, null);
                return cached.Value;
            }

            var stored = JsonSerializer.Deserialize<BillingGatewayStoredPayload>(rev.ValuesJson, Intelligence.Json);
            if (stored == null)
            {
                cached = (defaultBusiness, defaultVnPay, 0, null);
                return cached.Value;
            }

            var sepaySecret = UnprotectOrEmpty(stored.EncryptedSePayWebhookKey);
            var vnpaySecret = UnprotectOrEmpty(stored.EncryptedVnPayHashSecret);

            var business = new BusinessOptions
            {
                Enabled = defaultBusiness.Enabled,
                RegistrationEnabled = regEnabled,
                FreeSearchLimit = freeLimit,
                OrderExpiryHours = orderHours,
                CheckoutEnabled = stored.CheckoutEnabled,
                BankName = stored.BankName,
                BankAccount = stored.BankAccount,
                BankAccountName = stored.BankAccountName,
                SePayWebhookKey = sepaySecret
            };
            var vnpay = new VnPayOptions
            {
                Enabled = stored.VnPayEnabled,
                TmnCode = stored.VnPayTmnCode,
                HashSecret = vnpaySecret,
                PaymentUrl = string.IsNullOrWhiteSpace(stored.VnPayPaymentUrl) ? defaultVnPay.PaymentUrl : stored.VnPayPaymentUrl,
                ReturnUrl = stored.VnPayReturnUrl,
                Version = defaultVnPay.Version,
                CurrCode = defaultVnPay.CurrCode,
                Locale = defaultVnPay.Locale
            };

            cached = (business, vnpay, rev.Revision, stored);
            return cached.Value;
        }
        catch
        {
            return (defaultBusiness, defaultVnPay, 0, null);
        }
    }

    private string UnprotectOrEmpty(string? encrypted)
    {
        if (string.IsNullOrWhiteSpace(encrypted) || cipher == null) return "";
        try { return cipher.Unprotect(Purpose, encrypted); }
        catch (CryptographicException) { return ""; }
    }

    private static string Clip(string? s, int max) =>
        string.IsNullOrWhiteSpace(s) ? "" : s.Trim().Length <= max ? s.Trim() : s.Trim()[..max];

    private static string? Mask(string? s) =>
        string.IsNullOrWhiteSpace(s) ? null : s.Length <= 8 ? new string('•', s.Length) : $"{s[..4]}••••{s[^4..]}";
}

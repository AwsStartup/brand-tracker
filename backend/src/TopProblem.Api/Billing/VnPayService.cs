using System.Data;
using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class VnPayOptions
{
    public bool Enabled { get; set; }
    public string TmnCode { get; set; } = "";
    public string HashSecret { get; set; } = "";
    public string PaymentUrl { get; set; } = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
    public string ReturnUrl { get; set; } = "";
    public string Version { get; set; } = "2.1.0";
    public string CurrCode { get; set; } = "VND";
    public string Locale { get; set; } = "vn";

    public bool Ready =>
        Enabled &&
        TmnCode.Trim().Length >= 4 &&
        HashSecret.Trim().Length >= 16 &&
        Uri.TryCreate(PaymentUrl, UriKind.Absolute, out var uri) &&
        uri.Scheme == Uri.UriSchemeHttps;
}

public static class VietQrHelper
{
    private static readonly Dictionary<string, string> BankSlugMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["vietcombank"] = "VCB",
        ["vcb"] = "VCB",
        ["techcombank"] = "TCB",
        ["tcb"] = "TCB",
        ["mbbank"] = "MB",
        ["mb bank"] = "MB",
        ["mb"] = "MB",
        ["acb"] = "ACB",
        ["bidv"] = "BIDV",
        ["vietinbank"] = "ICB",
        ["icb"] = "ICB",
        ["ctg"] = "ICB",
        ["vpbank"] = "VPB",
        ["vpb"] = "VPB",
        ["tpbank"] = "TPB",
        ["tpb"] = "TPB",
        ["sacombank"] = "STB",
        ["stb"] = "STB",
        ["agribank"] = "VBA",
        ["hdbank"] = "HDB",
        ["vib"] = "VIB",
        ["ocb"] = "OCB",
        ["msb"] = "MSB",
        ["shb"] = "SHB",
        ["seabank"] = "SEAB",
        ["eximbank"] = "EIB"
    };

    public static string? BuildUrl(BusinessOptions options, BusinessOrder order)
    {
        if (string.IsNullOrWhiteSpace(options.BankName) || string.IsNullOrWhiteSpace(options.BankAccount) || order.AmountVnd <= 0)
            return null;

        var rawBank = options.BankName.Trim();
        if (!BankSlugMap.TryGetValue(rawBank, out var bankCode))
        {
            var compact = Regex.Replace(rawBank, @"[^A-Za-z0-9]", "");
            if (string.IsNullOrWhiteSpace(compact)) return null;
            bankCode = BankSlugMap.TryGetValue(compact, out var mapped) ? mapped : compact.ToUpperInvariant();
        }

        var account = Uri.EscapeDataString(options.BankAccount.Trim());
        var info = Uri.EscapeDataString(order.Code);
        var accountName = Uri.EscapeDataString((options.BankAccountName ?? "").Trim());
        return $"https://img.vietqr.io/image/{bankCode}-{account}-compact2.png?amount={order.AmountVnd}&addInfo={info}&accountName={accountName}";
    }
}

public sealed record VnPayCallbackResult(string RspCode, string Message, Guid? OrderId, string Outcome);

public sealed class VnPayService(ProblemDbContext db, VnPayOptions options, AppEventBus? events = null)
{
    private static readonly TimeSpan VietnamOffset = TimeSpan.FromHours(7);

    public async Task<(string PaymentUrl, string TxnRef)> CreatePaymentUrlAsync(
        Guid userId,
        Guid orderId,
        string clientIp,
        string publicBaseUrl,
        CancellationToken ct)
    {
        if (!options.Ready)
            throw new BusinessException(503, "Cổng thanh toán VNPay chưa được kích hoạt.");

        var order = await db.BusinessOrders.SingleOrDefaultAsync(x => x.Id == orderId && x.UserId == userId, ct)
            ?? throw new BusinessException(404, "Không tìm thấy đơn hàng.");

        var nowUtc = DateTime.UtcNow;
        if (order.State != "Pending" || order.ExpiresUtc <= nowUtc)
            throw new BusinessException(409, "Đơn hàng không còn trong trạng thái chờ thanh toán.");
        if (order.AmountVnd <= 0)
            throw new BusinessException(409, "Đơn hàng miễn phí 0đ không cần thanh toán qua cổng VNPay.");

        var suffix = Convert.ToHexString(RandomNumberGenerator.GetBytes(3));
        var txnRef = $"{order.Code}-{suffix}";
        var normalizedIp = NormalizeClientIp(clientIp);
        var returnUrl = !string.IsNullOrWhiteSpace(options.ReturnUrl)
            ? options.ReturnUrl.Trim()
            : $"{publicBaseUrl.TrimEnd('/')}/api/billing/vnpay/return";

        var createVn = new DateTimeOffset(nowUtc, TimeSpan.Zero).ToOffset(VietnamOffset);
        var expireVn = new DateTimeOffset(DateTime.SpecifyKind(order.ExpiresUtc, DateTimeKind.Utc), TimeSpan.Zero).ToOffset(VietnamOffset);
        if (expireVn <= createVn.AddMinutes(2))
            expireVn = createVn.AddMinutes(15);

        var parameters = new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["vnp_Amount"] = (order.AmountVnd * 100L).ToString(CultureInfo.InvariantCulture),
            ["vnp_Command"] = "pay",
            ["vnp_CreateDate"] = createVn.ToString("yyyyMMddHHmmss", CultureInfo.InvariantCulture),
            ["vnp_CurrCode"] = string.IsNullOrWhiteSpace(options.CurrCode) ? "VND" : options.CurrCode.Trim(),
            ["vnp_ExpireDate"] = expireVn.ToString("yyyyMMddHHmmss", CultureInfo.InvariantCulture),
            ["vnp_IpAddr"] = normalizedIp,
            ["vnp_Locale"] = string.IsNullOrWhiteSpace(options.Locale) ? "vn" : options.Locale.Trim(),
            ["vnp_OrderInfo"] = $"Thanh toan goi {order.Code}",
            ["vnp_OrderType"] = "other",
            ["vnp_ReturnUrl"] = returnUrl,
            ["vnp_TmnCode"] = options.TmnCode.Trim(),
            ["vnp_TxnRef"] = txnRef,
            ["vnp_Version"] = string.IsNullOrWhiteSpace(options.Version) ? "2.1.0" : options.Version.Trim()
        };

        var query = BuildSignedQuery(parameters, options.HashSecret.Trim());
        db.VnPayTransactions.Add(new VnPayTransaction
        {
            OrderId = order.Id,
            TxnRef = txnRef,
            AmountVnd = order.AmountVnd,
            State = "Pending",
            ClientIp = normalizedIp,
            CreatedUtc = nowUtc
        });
        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = userId,
            Action = "VnPayRedirectCreated",
            Target = order.Code,
            Note = txnRef
        });
        await db.SaveChangesAsync(ct);

        var separator = options.PaymentUrl.Contains('?', StringComparison.Ordinal) ? "&" : "?";
        return ($"{options.PaymentUrl.Trim()}{separator}{query}", txnRef);
    }

    public bool VerifySignature(IReadOnlyDictionary<string, string> queryParameters)
    {
        if (!options.Ready) return false;
        if (!queryParameters.TryGetValue("vnp_SecureHash", out var suppliedHash) || string.IsNullOrWhiteSpace(suppliedHash))
            return false;

        var sorted = new SortedDictionary<string, string>(StringComparer.Ordinal);
        foreach (var (key, value) in queryParameters)
        {
            if (!key.StartsWith("vnp_", StringComparison.Ordinal)) continue;
            if (key is "vnp_SecureHash" or "vnp_SecureHashType") continue;
            if (string.IsNullOrEmpty(value)) continue;
            sorted[key] = value;
        }

        if (sorted.Count == 0) return false;
        var signData = BuildSignData(sorted);
        var expectedHex = ComputeHmacSha512Hex(options.HashSecret.Trim(), signData);
        var suppliedNormalized = suppliedHash.Trim().ToLowerInvariant();
        if (suppliedNormalized.Length != expectedHex.Length) return false;

        return CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(suppliedNormalized),
            Encoding.ASCII.GetBytes(expectedHex));
    }

    public async Task<VnPayCallbackResult> ProcessCallbackAsync(
        IReadOnlyDictionary<string, string> query,
        CancellationToken ct)
    {
        if (!options.Ready)
            return new("99", "VNPay gateway not enabled", null, "disabled");

        if (!VerifySignature(query))
            return new("97", "Invalid signature", null, "invalid_signature");

        if (!query.TryGetValue("vnp_TxnRef", out var txnRef) || string.IsNullOrWhiteSpace(txnRef) || txnRef.Length > 64)
            return new("01", "Order not found", null, "missing_order");

        if (!query.TryGetValue("vnp_TmnCode", out var tmnCode) || !string.Equals(tmnCode.Trim(), options.TmnCode.Trim(), StringComparison.OrdinalIgnoreCase))
            return new("97", "Invalid terminal code", null, "invalid_tmn");

        if (!query.TryGetValue("vnp_Amount", out var rawAmount) || !long.TryParse(rawAmount, NumberStyles.None, CultureInfo.InvariantCulture, out var vnpAmount) || vnpAmount <= 0)
            return new("04", "Invalid amount", null, "invalid_amount");

        var responseCode = query.GetValueOrDefault("vnp_ResponseCode") ?? "";
        var transactionStatus = query.GetValueOrDefault("vnp_TransactionStatus") ?? "";
        var transactionNo = Clip(query.GetValueOrDefault("vnp_TransactionNo"), 64);
        var bankCode = Clip(query.GetValueOrDefault("vnp_BankCode"), 32);
        var cardType = Clip(query.GetValueOrDefault("vnp_CardType"), 32);
        var payDate = Clip(query.GetValueOrDefault("vnp_PayDate"), 20);

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"business-billing"}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Business transaction busy',1;",
            ct);

        var record = await db.VnPayTransactions.SingleOrDefaultAsync(x => x.TxnRef == txnRef, ct);
        BusinessOrder? order = null;
        if (record != null)
        {
            order = await db.BusinessOrders.SingleOrDefaultAsync(x => x.Id == record.OrderId, ct);
        }
        else
        {
            var codeMatch = Regex.Match(txnRef, @"^(PR[A-F0-9]{10})(?:-[A-Z0-9]+)?$", RegexOptions.IgnoreCase);
            if (codeMatch.Success)
            {
                var orderCode = codeMatch.Groups[1].Value.ToUpperInvariant();
                order = await db.BusinessOrders.SingleOrDefaultAsync(x => x.Code == orderCode, ct);
                if (order != null)
                {
                    record = new VnPayTransaction
                    {
                        OrderId = order.Id,
                        TxnRef = txnRef,
                        AmountVnd = order.AmountVnd,
                        State = "Pending"
                    };
                    db.VnPayTransactions.Add(record);
                }
            }
        }

        if (order == null || record == null)
        {
            await tx.CommitAsync(ct);
            return new("01", "Order not found", null, "not_found");
        }

        if (order.AmountVnd * 100L != vnpAmount)
        {
            await tx.CommitAsync(ct);
            return new("04", "Invalid amount", order.Id, "invalid_amount");
        }

        if (record.State == "Applied" || order.State == "Paid")
        {
            await tx.CommitAsync(ct);
            return new("02", "Order already confirmed", order.Id, "paid");
        }

        if (record.State is "Failed" or "Review")
        {
            await tx.CommitAsync(ct);
            return new("02", "Order already confirmed", order.Id, record.State.ToLowerInvariant());
        }

        var nowUtc = DateTime.UtcNow;
        record.VnpTransactionNo = transactionNo;
        record.BankCode = bankCode;
        record.CardType = cardType;
        record.ResponseCode = Clip(responseCode, 16);
        record.TransactionStatus = Clip(transactionStatus, 16);
        record.PayDate = payDate;
        record.CompletedUtc = nowUtc;

        Guid? notifyUserId = null;
        string outcome;

        if (responseCode == "00" && transactionStatus == "00")
        {
            var existing = await db.BusinessOrders.Where(x => x.UserId == order.UserId && x.OrderKind == "Subscription" && x.State == "Paid" && x.EndsUtc > nowUtc).ToListAsync(ct);
            var userDisabled = await db.BusinessUsers.AnyAsync(x => x.Id == order.UserId && x.Disabled, ct);
            var planConflict = order.OrderKind == "Subscription"
                ? existing.Any(x => x.PlanId != order.PlanId)
                : !existing.Any(x => x.PlanId == order.PlanId && x.StartsUtc <= nowUtc && x.EndsUtc > nowUtc);
            if (order.State != "Pending" || planConflict || userDisabled)
            {
                record.State = "Review";
                db.BusinessAudit.Add(new BusinessAudit
                {
                    Action = "VnPayNeedsReview",
                    Target = order.Code,
                    Note = $"VNPay {txnRef} ({transactionNo ?? "no-tx"}) on state={order.State}"
                });
                outcome = "review";
            }
            else
            {
                BusinessService.ActivateOrderWindow(order, existing, nowUtc);
                record.State = "Applied";
                db.BusinessAudit.Add(new BusinessAudit
                {
                    Action = "PaymentApplied",
                    Target = order.Code,
                    Note = $"VNPay {transactionNo ?? txnRef}"
                });
                notifyUserId = order.UserId;
                outcome = "paid";
            }
        }
        else
        {
            record.State = "Failed";
            db.BusinessAudit.Add(new BusinessAudit
            {
                Action = "VnPayPaymentFailed",
                Target = order.Code,
                Note = $"VNPay {txnRef}: code={responseCode}, status={transactionStatus}"
            });
            outcome = responseCode == "24" ? "cancelled" : "failed";
        }

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        if (notifyUserId.HasValue)
            events?.Publish(notifyUserId.Value, "account", "plans", "orders");

        return new("00", "Confirm Success", order.Id, outcome);
    }

    public static string BuildSignedQuery(SortedDictionary<string, string> parameters, string hashSecret)
    {
        var signData = BuildSignData(parameters);
        var secureHash = ComputeHmacSha512Hex(hashSecret, signData);
        return $"{signData}&vnp_SecureHash={secureHash}";
    }

    public static string BuildSignData(SortedDictionary<string, string> parameters) =>
        string.Join("&", parameters.Where(kv => !string.IsNullOrEmpty(kv.Value)).Select(kv => $"{VnPayEncode(kv.Key)}={VnPayEncode(kv.Value)}"));

    public static string ComputeHmacSha512Hex(string secret, string data) =>
        Convert.ToHexStringLower(HMACSHA512.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(data)));

    public static string VnPayEncode(string value) =>
        WebUtility.UrlEncode(value) ?? "";

    private static string NormalizeClientIp(string? ip)
    {
        if (string.IsNullOrWhiteSpace(ip)) return "127.0.0.1";
        if (IPAddress.TryParse(ip.Trim(), out var parsed))
        {
            if (parsed.IsIPv4MappedToIPv6) return parsed.MapToIPv4().ToString();
            if (parsed.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork) return parsed.ToString();
            return "127.0.0.1";
        }
        return "127.0.0.1";
    }

    private static string? Clip(string? s, int max) =>
        string.IsNullOrWhiteSpace(s) ? null : s.Trim().Length <= max ? s.Trim() : s.Trim()[..max];
}

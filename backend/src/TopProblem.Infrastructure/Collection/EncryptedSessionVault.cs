using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record SessionCookieItem(
    string Name,
    string Value,
    string Domain,
    string Path = "/",
    double Expires = -1,
    bool HttpOnly = true,
    bool Secure = true,
    string SameSite = "Lax");

public sealed record EncryptedSessionEnvelope(
    SessionCookieItem[] Cookies,
    string? MsToken = null,
    string? ProxyUrl = null,
    string? UserAgent = null);

public sealed record CrawlSessionImportInput(
    bool Enabled,
    string? RawCookies = null,
    string? MsToken = null,
    string? ProxyUrl = null,
    string? UserAgent = null,
    string? AccountHint = null);

public sealed record CrawlSessionStatusView(
    string Source,
    bool Enabled,
    string Status, // Missing | Active | Frozen | Expired
    string? AccountHint,
    int CookieCount,
    bool HasProxy,
    bool HasMsToken,
    string? UserAgent,
    DateTime? EarliestExpiryUtc,
    string? FreezeReason,
    DateTime? FrozenUtc,
    DateTime? LastVerifiedUtc,
    long Revision,
    DateTime? UpdatedUtc);

public sealed class EncryptedSessionVault(Func<ProblemDbContext> createDb, ISecretCipher cipher, LiveResearchOptions liveOptions, TimeProvider? clock = null)
{
    public static readonly string[] SupportedSources = ["facebook", "tiktok", "threads", "reddit", "youtube"];
    private const string Purpose = "BrandTracker.CrawlSessionVault.v1";
    private DateTime Now => (clock ?? TimeProvider.System).GetUtcNow().UtcDateTime;

    public async Task<CrawlSessionStatusView[]> ListAsync(CancellationToken ct)
    {
        await using var db = createDb();
        var rows = await db.CrawlSourceSessions.AsNoTracking().ToDictionaryAsync(x => x.Source, ct);
        var now = Now;
        return SupportedSources.Select(source =>
        {
            if (!rows.TryGetValue(source, out var r))
                return new CrawlSessionStatusView(source, false, "Missing", null, 0, false, false, null, null, null, null, null, 0, null);
            var status = r.Status == "Active" && r.EarliestExpiryUtc is { } exp && exp <= now ? "Expired" : r.Status;
            return new CrawlSessionStatusView(source, r.Enabled, status, r.AccountHint, r.CookieCount, r.HasProxy,
                r.HasMsToken, r.UserAgent, r.EarliestExpiryUtc, r.FreezeReason, r.FrozenUtc, r.LastVerifiedUtc, r.Revision, r.UpdatedUtc);
        }).ToArray();
    }

    public async Task<CrawlSessionStatusView> ImportAsync(Guid actor, string source, CrawlSessionImportInput input, CancellationToken ct)
    {
        if (!SupportedSources.Contains(source, StringComparer.Ordinal))
            throw new ArgumentException("Nguồn không hỗ trợ lưu phiên cookie.");

        await using var db = createDb();
        var row = await db.CrawlSourceSessions.SingleOrDefaultAsync(x => x.Source == source, ct);
        var existing = ReadEnvelope(row?.EncryptedPayload);

        var cookies = !string.IsNullOrWhiteSpace(input.RawCookies)
            ? ParseAndValidateCookies(source, input.RawCookies, Now)
            : existing?.Cookies ?? [];

        if (input.Enabled && cookies.Length == 0)
            throw new ArgumentException("Cần cung cấp dữ liệu cookie hợp lệ (JSON storageState hoặc Netscape cookies.txt) trước khi bật phiên.");

        var proxy = input.ProxyUrl != null ? ValidateProxyUrl(input.ProxyUrl) : existing?.ProxyUrl;
        var ua = input.UserAgent != null ? ValidateUserAgent(input.UserAgent) : existing?.UserAgent;
        var msToken = !string.IsNullOrWhiteSpace(input.MsToken)
            ? input.MsToken.Trim()
            : cookies.FirstOrDefault(c => c.Name == "msToken" && !string.IsNullOrWhiteSpace(c.Value))?.Value ?? existing?.MsToken;

        if (cookies.Length > 0) EnsureRequiredAuthCookies(source, cookies);

        var envelope = new EncryptedSessionEnvelope(cookies, msToken, proxy, ua);
        var protectedPayload = cookies.Length == 0 ? null : cipher.Protect(Purpose, JsonSerializer.Serialize(envelope, Intelligence.Json));
        var expiries = cookies.Where(c => c.Expires > 0).Select(c => DateTimeOffset.FromUnixTimeSeconds((long)c.Expires).UtcDateTime).ToArray();

        if (row == null)
        {
            row = new CrawlSourceSessionRow { Source = source };
            db.CrawlSourceSessions.Add(row);
        }

        row.Enabled = input.Enabled && cookies.Length > 0;
        row.EncryptedPayload = protectedPayload;
        row.AccountHint = Clip(input.AccountHint ?? InferAccountHint(source, cookies), 120);
        row.CookieCount = cookies.Length;
        row.HasProxy = !string.IsNullOrWhiteSpace(proxy);
        row.HasMsToken = !string.IsNullOrWhiteSpace(msToken);
        row.UserAgent = ua;
        row.EarliestExpiryUtc = expiries.Length > 0 ? expiries.Min() : null;
        row.Status = cookies.Length == 0 ? "Missing" : row.Enabled ? "Active" : "Disabled";
        row.FreezeReason = null;
        row.FrozenUtc = null;
        row.Revision++;
        row.UpdatedBy = actor;
        row.UpdatedUtc = Now;

        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actor,
            Action = "CrawlSessionImported",
            Target = source,
            Note = $"enabled={row.Enabled}; cookies={row.CookieCount}; proxy={row.HasProxy}; revision={row.Revision}"
        });
        await db.SaveChangesAsync(ct);
        await SyncSourceToRuntimeAsync(source, row, envelope);
        return (await ListAsync(ct)).Single(x => x.Source == source);
    }

    public async Task DeleteAsync(Guid actor, string source, CancellationToken ct)
    {
        if (!SupportedSources.Contains(source, StringComparer.Ordinal))
            throw new ArgumentException("Nguồn không hợp lệ.");
        await using var db = createDb();
        var row = await db.CrawlSourceSessions.SingleOrDefaultAsync(x => x.Source == source, ct);
        if (row != null)
        {
            row.Enabled = false;
            row.EncryptedPayload = null;
            row.CookieCount = 0;
            row.HasProxy = false;
            row.HasMsToken = false;
            row.Status = "Missing";
            row.FreezeReason = null;
            row.Revision++;
            row.UpdatedBy = actor;
            row.UpdatedUtc = Now;
            db.BusinessAudit.Add(new BusinessAudit { ActorId = actor, Action = "CrawlSessionDeleted", Target = source, Note = "Purged encrypted session" });
            await db.SaveChangesAsync(ct);
        }
        RemoveRuntimeFile(source);
    }

    // Automatically freezes a session when platform challenge/login/expiry occurs; NEVER attempts to solve CAPTCHAs.
    public async Task FreezeOnPlatformBlockAsync(string source, string errorCode, CancellationToken ct = default)
    {
        if (!SupportedSources.Contains(source, StringComparer.Ordinal)) return;
        if (errorCode is not ("NativeSearchChallenge" or "NativeSearchLoginRequired" or "NativeSessionExpired" or "NativeSessionInvalid"))
            return;

        await using var db = createDb();
        var row = await db.CrawlSourceSessions.SingleOrDefaultAsync(x => x.Source == source, ct);
        if (row == null || row.Status == "Missing") return;
        row.Status = errorCode == "NativeSessionExpired" ? "Expired" : "Frozen";
        row.Enabled = false;
        row.FreezeReason = errorCode;
        row.FrozenUtc = Now;
        row.Revision++;
        row.UpdatedUtc = Now;
        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = null,
            Action = "CrawlSessionAutoFrozen",
            Target = source,
            Note = $"Auto-frozen on {errorCode}; operator re-authentication required."
        });
        await db.SaveChangesAsync(ct);
        RemoveRuntimeFile(source);
    }

    // Materializes encrypted SQL sessions to restricted runtime state on container startup or worker refresh,
    // and purges runtime session files when a source is disabled, frozen, or past cookie expiry.
    public async Task SyncAllToRuntimeAsync(CancellationToken ct = default)
    {
        await using var db = createDb();
        var now = Now;
        var rows = await db.CrawlSourceSessions.ToListAsync(ct);
        var dirty = false;
        foreach (var source in SupportedSources)
        {
            var row = rows.FirstOrDefault(x => x.Source == source);
            if (row == null || row.Status == "Missing")
            {
                continue; // Preserve local CLI session only when DB vault has no managed record
            }
            if (row.Status == "Active" && row.EarliestExpiryUtc is { } exp && exp <= now)
            {
                row.Status = "Expired";
                row.Enabled = false;
                row.FreezeReason = "NativeSessionExpired";
                row.FrozenUtc = now;
                row.Revision++;
                row.UpdatedUtc = now;
                dirty = true;
                RemoveRuntimeFile(source);
                continue;
            }
            if (!row.Enabled || row.Status != "Active" || string.IsNullOrWhiteSpace(row.EncryptedPayload))
            {
                RemoveRuntimeFile(source);
                continue;
            }
            var env = ReadEnvelope(row.EncryptedPayload);
            if (env != null) await SyncSourceToRuntimeAsync(source, row, env);
            else RemoveRuntimeFile(source);
        }
        if (dirty) await db.SaveChangesAsync(ct);
    }

    private async Task SyncSourceToRuntimeAsync(string source, CrawlSourceSessionRow row, EncryptedSessionEnvelope env)
    {
        if (!row.Enabled || row.Status != "Active" || env.Cookies.Length == 0)
        {
            RemoveRuntimeFile(source);
            return;
        }
        var targetPath = liveOptions.SessionPath(source);
        var dir = Path.GetDirectoryName(targetPath)!;
        Directory.CreateDirectory(dir);
        var storageState = new Dictionary<string, object?>
        {
            ["cookies"] = env.Cookies.Select(c => new
            {
                name = c.Name,
                value = c.Value,
                domain = c.Domain,
                path = c.Path,
                expires = c.Expires,
                httpOnly = c.HttpOnly,
                secure = true,
                sameSite = c.SameSite
            }).ToArray(),
            ["origins"] = Array.Empty<object>()
        };
        if (!string.IsNullOrWhiteSpace(env.UserAgent)) storageState["userAgent"] = env.UserAgent;
        if (!string.IsNullOrWhiteSpace(env.ProxyUrl)) storageState["proxyUrl"] = env.ProxyUrl;

        var temp = targetPath + ".tmp";
        await File.WriteAllTextAsync(temp, JsonSerializer.Serialize(storageState, Intelligence.Json), new UTF8Encoding(false));
        if (!OperatingSystem.IsWindows())
        {
            try { File.SetUnixFileMode(temp, UnixFileMode.UserRead | UnixFileMode.UserWrite); } catch { }
        }
        File.Move(temp, targetPath, overwrite: true);
    }

    private void RemoveRuntimeFile(string source)
    {
        try
        {
            var p = liveOptions.SessionPath(source);
            if (File.Exists(p)) File.Delete(p);
        }
        catch { }
    }

    public static SessionCookieItem[] ParseAndValidateCookies(string source, string raw, DateTime nowUtc)
    {
        if (raw.Length > 800_000) throw new ArgumentException("Dữ liệu cookie vượt giới hạn 800 KB.");
        var allowedDomains = AllowedDomains(source);
        var unixNow = new DateTimeOffset(nowUtc).ToUnixTimeSeconds();
        var items = new List<SessionCookieItem>();

        var trimmed = raw.Trim();
        if (trimmed.StartsWith('{') || trimmed.StartsWith('['))
        {
            using var doc = JsonDocument.Parse(trimmed);
            var arr = doc.RootElement.ValueKind == JsonValueKind.Array
                ? doc.RootElement
                : doc.RootElement.TryGetProperty("cookies", out var cProp) && cProp.ValueKind == JsonValueKind.Array
                    ? cProp
                    : throw new ArgumentException("JSON cookie cần là mảng hoặc object có trường 'cookies'.");

            foreach (var el in arr.EnumerateArray())
            {
                var domain = (el.TryGetProperty("domain", out var d) ? d.GetString() : null) ?? "";
                if (!allowedDomains.Contains(domain.TrimStart('.').ToLowerInvariant())) continue;
                var name = el.TryGetProperty("name", out var n) ? n.GetString() : null;
                var val = el.TryGetProperty("value", out var v) ? v.GetString() : null;
                if (string.IsNullOrWhiteSpace(name) || val == null || name.Any(char.IsControl) || val.Any(char.IsControl)) continue;
                var exp = el.TryGetProperty("expires", out var e1) && e1.TryGetDouble(out var d1) ? d1
                    : el.TryGetProperty("expirationDate", out var e2) && e2.TryGetDouble(out var d2) ? d2 : -1;
                if (exp > 0 && exp <= unixNow) continue;
                var path = el.TryGetProperty("path", out var p) && p.GetString() is { Length: > 0 } pv && pv.StartsWith('/') ? pv : "/";
                var httpOnly = !el.TryGetProperty("httpOnly", out var ho) || ho.ValueKind != JsonValueKind.False;
                var sameSite = el.TryGetProperty("sameSite", out var ss) && ss.GetString() is "Strict" or "Lax" or "None" ? ss.GetString()! : "Lax";
                items.Add(new SessionCookieItem(name, val, domain.StartsWith('.') ? domain : "." + domain.TrimStart('.'), path, exp, httpOnly, true, sameSite));
            }
        }
        else
        {
            foreach (var line in trimmed.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries))
            {
                if (line.StartsWith("# ") || line == "#") continue;
                var actual = line.StartsWith("#HttpOnly_", StringComparison.OrdinalIgnoreCase) ? line[10..] : line;
                var parts = actual.Split('\t');
                if (parts.Length < 7) continue;
                var domain = parts[0].Trim();
                if (!allowedDomains.Contains(domain.TrimStart('.').ToLowerInvariant())) continue;
                var path = parts[2].StartsWith('/') ? parts[2] : "/";
                var exp = double.TryParse(parts[4], out var parsedExp) && parsedExp > 0 ? parsedExp : -1;
                if (exp > 0 && exp <= unixNow) continue;
                var name = parts[5].Trim();
                var val = parts[6].Trim();
                if (string.IsNullOrWhiteSpace(name)) continue;
                items.Add(new SessionCookieItem(name, val, domain.StartsWith('.') ? domain : "." + domain.TrimStart('.'), path, exp, line.StartsWith("#HttpOnly_", StringComparison.OrdinalIgnoreCase), true, "Lax"));
            }
        }

        if (items.Count is 0 or > 500)
            throw new ArgumentException($"Không tìm thấy cookie còn hạn hợp lệ thuộc tên miền của {source}.");
        return items.ToArray();
    }

    private static void EnsureRequiredAuthCookies(string source, SessionCookieItem[] cookies)
    {
        bool Has(string name) => cookies.Any(c => c.Name == name && !string.IsNullOrWhiteSpace(c.Value));
        var valid = source switch
        {
            "facebook" => Has("c_user") && Has("xs"),
            "threads" => Has("sessionid"),
            "tiktok" => Has("sessionid") || Has("sessionid_ss") || Has("msToken"),
            _ => cookies.Length > 0
        };
        if (!valid)
            throw new ArgumentException(source switch
            {
                "facebook" => "Bộ cookie Facebook thiếu khóa phiên xác thực ('c_user' và 'xs').",
                "threads" => "Bộ cookie Threads thiếu khóa phiên xác thực ('sessionid').",
                "tiktok" => "Bộ cookie TikTok cần có 'sessionid', 'sessionid_ss' hoặc 'msToken'.",
                _ => "Bộ cookie chưa đủ trường xác thực."
            });
    }

    public static string? ValidateProxyUrl(string raw)
    {
        var trimmed = raw.Trim();
        if (trimmed.Length == 0) return null;
        if (trimmed.Length > 512 || !Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https" or "socks5") || uri.IsLoopback)
            throw new ArgumentException("Proxy URL phải dùng http/https/socks5 hợp lệ và không trỏ vào loopback nội bộ.");
        if (IPAddress.TryParse(uri.Host, out var ip))
        {
            var bytes = ip.GetAddressBytes();
            if (IPAddress.IsLoopback(ip) || (ip.AddressFamily == AddressFamily.InterNetwork && (bytes[0] == 10 || bytes[0] == 127 || (bytes[0] == 169 && bytes[1] == 254) || (bytes[0] == 172 && bytes[1] is >= 16 and <= 31) || (bytes[0] == 192 && bytes[1] == 168))))
                throw new ArgumentException("Không cho phép cấu hình Proxy trỏ vào dải IP nội bộ / metadata server (SSRF protection).");
        }
        else if (uri.Host.EndsWith(".internal", StringComparison.OrdinalIgnoreCase) || uri.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Host proxy không hợp lệ.");
        }
        return trimmed;
    }

    private static string? ValidateUserAgent(string raw)
    {
        var trimmed = raw.Trim();
        if (trimmed.Length == 0) return null;
        if (trimmed.Length > 512 || trimmed.Any(char.IsControl))
            throw new ArgumentException("User-Agent không hợp lệ.");
        return trimmed;
    }

    private static HashSet<string> AllowedDomains(string source) => source switch
    {
        "facebook" => ["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com"],
        "threads" => ["threads.com", "www.threads.com", "threads.net", "www.threads.net"],
        "tiktok" => ["tiktok.com", "www.tiktok.com", "m.tiktok.com"],
        "reddit" => ["reddit.com", "www.reddit.com"],
        "youtube" => ["youtube.com", "www.youtube.com"],
        _ => []
    };

    private static string? InferAccountHint(string source, SessionCookieItem[] cookies)
    {
        if (source == "facebook" && cookies.FirstOrDefault(c => c.Name == "c_user")?.Value is { Length: > 2 } uid)
            return "FB UID ••" + uid[^Math.Min(4, uid.Length)..];
        return $"{source.ToUpperInvariant()} ({cookies.Length} cookies)";
    }

    private EncryptedSessionEnvelope? ReadEnvelope(string? encrypted)
    {
        if (string.IsNullOrWhiteSpace(encrypted)) return null;
        try { return JsonSerializer.Deserialize<EncryptedSessionEnvelope>(cipher.Unprotect(Purpose, encrypted), Intelligence.Json); }
        catch (CryptographicException) { return null; }
    }

    private static string? Clip(string? s, int max) => string.IsNullOrWhiteSpace(s) ? null : (s.Length <= max ? s : s[..max]);
}

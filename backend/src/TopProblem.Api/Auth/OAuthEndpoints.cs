using System.Data;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class OAuthTransport : IDisposable
{
    public HttpClient Client { get; }
    public OAuthTransport(HttpMessageHandler? handler = null)
    {
        Client = handler != null
            ? new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(20) }
            : new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
            {
                Timeout = TimeSpan.FromSeconds(20),
                MaxResponseContentBufferSize = 512_000
            };
    }
    public void Dispose() => Client.Dispose();
}

public sealed record OAuthStatePayload(
    string Provider,
    string State,
    string CodeVerifier,
    string ReturnUrl,
    Guid? LinkUserId,
    DateTimeOffset ExpiresUtc);

public sealed record VerifiedExternalIdentity(
    string Provider,
    string Subject,
    string Email,
    string DisplayName,
    string? AvatarUrl);

public static class OAuthEndpoints
{
    private const string CookieName = "__bt_oauth_state";
    private const string StatePurpose = "BrandTracker.OAuthState.v1";
    private static readonly PasswordHasher<BusinessUser> RandomHasher = new();

    public static void MapOAuthEndpoints(this WebApplication app)
    {
        app.MapGet("/api/account/oauth/providers", (
            BusinessOptions businessOptions,
            BillingGatewayConfiguration billingCfg,
            OAuthGatewayConfiguration oauthCfg) =>
        {
            var (effBiz, _) = billingCfg.Resolve();
            return Results.Ok(oauthCfg.ReadPublicProviders(businessOptions.Enabled, effBiz.RegistrationEnabled));
        });

        app.MapGet("/api/account/oauth/{provider}/start", (
            string provider,
            string? returnUrl,
            string? mode,
            HttpContext c,
            BusinessOptions businessOptions,
            OAuthGatewayConfiguration oauthCfg,
            IDataProtectionProvider dp) =>
        {
            if (!businessOptions.Enabled) throw new BusinessException(503, "Chế độ tài khoản chưa bật.");
            var normProvider = NormalizeProvider(provider);
            var eff = oauthCfg.Resolve();
            var cfg = normProvider == "google" ? eff.Google : eff.GitHub;
            if (!cfg.Ready)
                return Results.Redirect(AppendQuery(NormalizeReturnUrl(returnUrl, "/sign-in"), "oauthError", "provider_not_configured"));

            Guid? linkUserId = null;
            if (string.Equals(mode, "link", StringComparison.OrdinalIgnoreCase))
            {
                if (c.Items["business-user"] is not BusinessUser currentUser || currentUser.Disabled)
                    throw new BusinessException(401, "Vui lòng đăng nhập trước khi liên kết tài khoản mạng xã hội.");
                linkUserId = currentUser.Id;
            }

            var safeReturn = NormalizeReturnUrl(returnUrl, linkUserId.HasValue ? "/account" : "/dashboard");
            var state = Base64Url(RandomNumberGenerator.GetBytes(32));
            var verifier = Base64Url(RandomNumberGenerator.GetBytes(32));
            var challenge = Base64Url(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));
            var callbackUri = $"{oauthCfg.ResolveBaseUrl(c)}/api/account/oauth/{normProvider}/callback";

            var protector = dp.CreateProtector(StatePurpose);
            var payload = new OAuthStatePayload(normProvider, state, verifier, safeReturn, linkUserId, DateTimeOffset.UtcNow.AddMinutes(10));
            var cookieVal = protector.Protect(JsonSerializer.Serialize(payload, Intelligence.Json));

            c.Response.Cookies.Append(CookieName, cookieVal, new CookieOptions
            {
                HttpOnly = true,
                SameSite = SameSiteMode.Lax,
                Secure = c.Request.IsHttps,
                MaxAge = TimeSpan.FromMinutes(10),
                IsEssential = true,
                Path = "/api/account/oauth"
            });

            var authUrl = normProvider == "google"
                ? "https://accounts.google.com/o/oauth2/v2/auth" +
                  $"?client_id={Uri.EscapeDataString(cfg.ClientId)}" +
                  $"&redirect_uri={Uri.EscapeDataString(callbackUri)}" +
                  "&response_type=code" +
                  $"&scope={Uri.EscapeDataString("openid email profile")}" +
                  $"&state={Uri.EscapeDataString(state)}" +
                  $"&code_challenge={Uri.EscapeDataString(challenge)}" +
                  "&code_challenge_method=S256" +
                  "&prompt=select_account"
                : "https://github.com/login/oauth/authorize" +
                  $"?client_id={Uri.EscapeDataString(cfg.ClientId)}" +
                  $"&redirect_uri={Uri.EscapeDataString(callbackUri)}" +
                  $"&scope={Uri.EscapeDataString("read:user user:email")}" +
                  $"&state={Uri.EscapeDataString(state)}" +
                  $"&code_challenge={Uri.EscapeDataString(challenge)}" +
                  "&code_challenge_method=S256";

            return Results.Redirect(authUrl);
        }).RequireRateLimiting("accounts");

        app.MapGet("/api/account/oauth/{provider}/callback", async (
            string provider,
            string? code,
            string? state,
            string? error,
            HttpContext c,
            BusinessOptions businessOptions,
            BillingGatewayConfiguration billingCfg,
            OAuthGatewayConfiguration oauthCfg,
            OAuthTransport transport,
            IDataProtectionProvider dp,
            ProblemDbContext db,
            BusinessService business,
            CancellationToken ct) =>
        {
            if (!businessOptions.Enabled) throw new BusinessException(503, "Chế độ tài khoản chưa bật.");
            var normProvider = NormalizeProvider(provider);
            var rawCookie = c.Request.Cookies[CookieName];
            c.Response.Cookies.Delete(CookieName, new CookieOptions { Path = "/api/account/oauth", Secure = c.Request.IsHttps, HttpOnly = true, SameSite = SameSiteMode.Lax });

            OAuthStatePayload? statePayload = null;
            if (!string.IsNullOrEmpty(rawCookie))
            {
                try
                {
                    var json = dp.CreateProtector(StatePurpose).Unprotect(rawCookie);
                    statePayload = JsonSerializer.Deserialize<OAuthStatePayload>(json, Intelligence.Json);
                }
                catch { statePayload = null; }
            }

            var fallbackErrorTarget = statePayload?.LinkUserId != null ? "/account" : "/sign-in";
            if (!string.IsNullOrEmpty(error))
                return Results.Redirect(AppendQuery(fallbackErrorTarget, "oauthError", "access_denied"));

            if (statePayload == null ||
                statePayload.ExpiresUtc <= DateTimeOffset.UtcNow ||
                statePayload.Provider != normProvider ||
                string.IsNullOrEmpty(state) ||
                !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(statePayload.State), Encoding.UTF8.GetBytes(state)) ||
                string.IsNullOrWhiteSpace(code) || code.Length > 1024)
            {
                return Results.Redirect(AppendQuery(fallbackErrorTarget, "oauthError", "invalid_state"));
            }

            var eff = oauthCfg.Resolve();
            var cfg = normProvider == "google" ? eff.Google : eff.GitHub;
            if (!cfg.Ready)
                return Results.Redirect(AppendQuery(fallbackErrorTarget, "oauthError", "provider_not_configured"));

            var callbackUri = $"{oauthCfg.ResolveBaseUrl(c)}/api/account/oauth/{normProvider}/callback";
            VerifiedExternalIdentity identity;
            try
            {
                identity = normProvider == "google"
                    ? await ExchangeGoogleAsync(transport.Client, cfg, code, statePayload.CodeVerifier, callbackUri, ct)
                    : await ExchangeGitHubAsync(transport.Client, cfg, code, statePayload.CodeVerifier, callbackUri, ct);
            }
            catch (BusinessException be)
            {
                return Results.Redirect(AppendQuery(fallbackErrorTarget, "oauthError", be.Message));
            }
            catch
            {
                return Results.Redirect(AppendQuery(fallbackErrorTarget, "oauthError", "exchange_failed"));
            }

            var normEmail = AccountService.Email(identity.Email);
            var (effBiz, _) = billingCfg.Resolve();

            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var lockResource = "account:" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(normEmail)));
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"DECLARE @r int; EXEC @r=sp_getapplock @Resource={lockResource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Account busy',1;", ct);

            var existingLink = await db.BusinessExternalLogins
                .SingleOrDefaultAsync(x => x.Provider == normProvider && x.ProviderSubject == identity.Subject, ct);

            if (statePayload.LinkUserId is { } linkUid)
            {
                var currentUser = await db.BusinessUsers.SingleOrDefaultAsync(u => u.Id == linkUid && !u.Disabled, ct);
                if (currentUser == null)
                    return Results.Redirect("/sign-in?oauthError=account_unavailable");
                if (existingLink != null && existingLink.UserId != linkUid)
                    return Results.Redirect(AppendQuery(statePayload.ReturnUrl, "oauthError", "already_linked_elsewhere"));

                var userProviderSlot = await db.BusinessExternalLogins
                    .SingleOrDefaultAsync(x => x.UserId == linkUid && x.Provider == normProvider, ct);
                if (userProviderSlot == null)
                {
                    db.BusinessExternalLogins.Add(new BusinessExternalLogin
                    {
                        UserId = linkUid,
                        Provider = normProvider,
                        ProviderSubject = identity.Subject,
                        Email = normEmail,
                        DisplayName = ClipName(identity.DisplayName, normEmail),
                        AvatarUrl = ClipAvatar(identity.AvatarUrl)
                    });
                }
                else
                {
                    userProviderSlot.ProviderSubject = identity.Subject;
                    userProviderSlot.Email = normEmail;
                    userProviderSlot.DisplayName = ClipName(identity.DisplayName, normEmail);
                    userProviderSlot.AvatarUrl = ClipAvatar(identity.AvatarUrl);
                    userProviderSlot.LastLoginUtc = DateTime.UtcNow;
                }
                business.Audit(linkUid, "ExternalLoginLinked", $"{normProvider}:{identity.Subject}", normEmail);
                await db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
                return Results.Redirect(AppendQuery(statePayload.ReturnUrl, "oauthLinked", normProvider));
            }

            BusinessUser? user;
            if (existingLink != null)
            {
                user = await db.BusinessUsers.SingleOrDefaultAsync(u => u.Id == existingLink.UserId, ct);
                if (user == null || user.Disabled)
                    return Results.Redirect("/sign-in?oauthError=account_disabled");
                existingLink.Email = normEmail;
                existingLink.DisplayName = ClipName(identity.DisplayName, normEmail);
                existingLink.AvatarUrl = ClipAvatar(identity.AvatarUrl);
                existingLink.LastLoginUtc = DateTime.UtcNow;
                user.FailedLogins = 0;
                user.LockedUntilUtc = null;
                business.Audit(user.Id, "ExternalLogin", $"{normProvider}:{identity.Subject}");
            }
            else
            {
                user = await db.BusinessUsers.SingleOrDefaultAsync(u => u.Email == normEmail, ct);
                if (user != null)
                {
                    if (user.Disabled)
                        return Results.Redirect("/sign-in?oauthError=account_disabled");
                    var existingProviderForUser = await db.BusinessExternalLogins
                        .SingleOrDefaultAsync(x => x.UserId == user.Id && x.Provider == normProvider, ct);
                    if (existingProviderForUser != null)
                        return Results.Redirect("/sign-in?oauthError=provider_conflict");

                    db.BusinessExternalLogins.Add(new BusinessExternalLogin
                    {
                        UserId = user.Id,
                        Provider = normProvider,
                        ProviderSubject = identity.Subject,
                        Email = normEmail,
                        DisplayName = ClipName(identity.DisplayName, normEmail),
                        AvatarUrl = ClipAvatar(identity.AvatarUrl)
                    });
                    user.FailedLogins = 0;
                    user.LockedUntilUtc = null;
                    business.Audit(user.Id, "ExternalLoginAutoLinked", $"{normProvider}:{identity.Subject}", normEmail);
                }
                else
                {
                    if (!effBiz.RegistrationEnabled)
                        return Results.Redirect("/sign-in?oauthError=registration_closed");

                    user = new BusinessUser
                    {
                        Email = normEmail,
                        Name = ClipName(identity.DisplayName, normEmail),
                        Role = "Member"
                    };
                    user.PasswordHash = RandomHasher.HashPassword(user, Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)));
                    db.BusinessUsers.Add(user);
                    WorkspaceProvisioning.AddDefault(db, user);
                    db.BusinessExternalLogins.Add(new BusinessExternalLogin
                    {
                        UserId = user.Id,
                        Provider = normProvider,
                        ProviderSubject = identity.Subject,
                        Email = normEmail,
                        DisplayName = user.Name,
                        AvatarUrl = ClipAvatar(identity.AvatarUrl)
                    });
                    business.Audit(user.Id, "ExternalAccountCreated", $"{normProvider}:{identity.Subject}", normEmail);
                }
            }

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            await AccountService.SignIn(c, user);
            return Results.Redirect(statePayload.ReturnUrl);
        }).RequireRateLimiting("accounts");

        app.MapGet("/api/account/external-logins", async (HttpContext c, ProblemDbContext db, CancellationToken ct) =>
        {
            var uid = BusinessEndpoints.UserId(c);
            var rows = await db.BusinessExternalLogins.AsNoTracking()
                .Where(x => x.UserId == uid)
                .OrderBy(x => x.Provider)
                .Select(x => new { x.Provider, x.Email, x.DisplayName, x.AvatarUrl, x.CreatedUtc, x.LastLoginUtc })
                .ToArrayAsync(ct);
            return Results.Ok(new { items = rows });
        });

        app.MapDelete("/api/account/external-logins/{provider}", async (
            string provider,
            HttpContext c,
            ProblemDbContext db,
            BusinessService business,
            CancellationToken ct) =>
        {
            var normProvider = NormalizeProvider(provider);
            var uid = BusinessEndpoints.UserId(c);
            var row = await db.BusinessExternalLogins.SingleOrDefaultAsync(x => x.UserId == uid && x.Provider == normProvider, ct);
            if (row == null) return Results.NotFound();
            db.BusinessExternalLogins.Remove(row);
            business.Audit(uid, "ExternalLoginUnlinked", normProvider, row.Email);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        app.MapGet("/api/admin/oauth-gateways", (HttpContext c, OAuthGatewayConfiguration cfg) =>
            Results.Ok(cfg.ReadStatus(c)));

        app.MapPut("/api/admin/oauth-gateways", async (
            OAuthGatewayUpdateInput input,
            HttpContext c,
            OAuthGatewayConfiguration cfg,
            CancellationToken ct) =>
            Results.Ok(await cfg.SaveAsync(BusinessEndpoints.UserId(c), input, c, ct)));
    }

    private static async Task<VerifiedExternalIdentity> ExchangeGoogleAsync(
        HttpClient http, OAuthProviderOptions cfg, string code, string codeVerifier, string redirectUri, CancellationToken ct)
    {
        using var tokenReq = new HttpRequestMessage(HttpMethod.Post, "https://oauth2.googleapis.com/token")
        {
            Content = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["client_id"] = cfg.ClientId,
                ["client_secret"] = cfg.ClientSecret,
                ["code"] = code,
                ["code_verifier"] = codeVerifier,
                ["grant_type"] = "authorization_code",
                ["redirect_uri"] = redirectUri
            })
        };
        tokenReq.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        using var tokenResp = await http.SendAsync(tokenReq, ct);
        if (!tokenResp.IsSuccessStatusCode) throw new BusinessException(400, "token_exchange_failed");
        using var tokenDoc = JsonDocument.Parse(await tokenResp.Content.ReadAsStringAsync(ct));
        var accessToken = tokenDoc.RootElement.TryGetProperty("access_token", out var at) ? at.GetString() : null;
        if (string.IsNullOrWhiteSpace(accessToken)) throw new BusinessException(400, "token_exchange_failed");

        using var userReq = new HttpRequestMessage(HttpMethod.Get, "https://openidconnect.googleapis.com/v1/userinfo");
        userReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        using var userResp = await http.SendAsync(userReq, ct);
        if (!userResp.IsSuccessStatusCode) throw new BusinessException(400, "userinfo_failed");
        using var userDoc = JsonDocument.Parse(await userResp.Content.ReadAsStringAsync(ct));
        var root = userDoc.RootElement;

        var sub = root.TryGetProperty("sub", out var s) ? s.GetString() : null;
        var email = root.TryGetProperty("email", out var em) ? em.GetString() : null;
        var verified = root.TryGetProperty("email_verified", out var ev) &&
                       (ev.ValueKind == JsonValueKind.True || (ev.ValueKind == JsonValueKind.String && string.Equals(ev.GetString(), "true", StringComparison.OrdinalIgnoreCase)));
        if (string.IsNullOrWhiteSpace(sub) || string.IsNullOrWhiteSpace(email) || !verified)
            throw new BusinessException(400, "unverified_email");

        var name = root.TryGetProperty("name", out var n) ? n.GetString() : null;
        var picture = root.TryGetProperty("picture", out var pic) ? pic.GetString() : null;
        return new VerifiedExternalIdentity("google", sub.Trim(), email.Trim(), name ?? email, picture);
    }

    private static async Task<VerifiedExternalIdentity> ExchangeGitHubAsync(
        HttpClient http, OAuthProviderOptions cfg, string code, string codeVerifier, string redirectUri, CancellationToken ct)
    {
        using var tokenReq = new HttpRequestMessage(HttpMethod.Post, "https://github.com/login/oauth/access_token")
        {
            Content = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["client_id"] = cfg.ClientId,
                ["client_secret"] = cfg.ClientSecret,
                ["code"] = code,
                ["code_verifier"] = codeVerifier,
                ["redirect_uri"] = redirectUri
            })
        };
        tokenReq.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        tokenReq.Headers.UserAgent.ParseAdd("BrandTracker-OAuth/1.0");
        using var tokenResp = await http.SendAsync(tokenReq, ct);
        if (!tokenResp.IsSuccessStatusCode) throw new BusinessException(400, "token_exchange_failed");
        using var tokenDoc = JsonDocument.Parse(await tokenResp.Content.ReadAsStringAsync(ct));
        var accessToken = tokenDoc.RootElement.TryGetProperty("access_token", out var at) ? at.GetString() : null;
        if (string.IsNullOrWhiteSpace(accessToken)) throw new BusinessException(400, "token_exchange_failed");

        using var userReq = new HttpRequestMessage(HttpMethod.Get, "https://api.github.com/user");
        userReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        userReq.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
        userReq.Headers.UserAgent.ParseAdd("BrandTracker-OAuth/1.0");
        using var userResp = await http.SendAsync(userReq, ct);
        if (!userResp.IsSuccessStatusCode) throw new BusinessException(400, "userinfo_failed");
        using var userDoc = JsonDocument.Parse(await userResp.Content.ReadAsStringAsync(ct));
        var uRoot = userDoc.RootElement;

        var idStr = uRoot.TryGetProperty("id", out var idProp)
            ? (idProp.ValueKind == JsonValueKind.Number ? idProp.GetInt64().ToString() : idProp.GetString())
            : null;
        if (string.IsNullOrWhiteSpace(idStr)) throw new BusinessException(400, "userinfo_failed");

        var displayName = (uRoot.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String ? n.GetString() : null)
                          ?? (uRoot.TryGetProperty("login", out var l) && l.ValueKind == JsonValueKind.String ? l.GetString() : null)
                          ?? "GitHub User";
        var avatar = uRoot.TryGetProperty("avatar_url", out var av) && av.ValueKind == JsonValueKind.String ? av.GetString() : null;

        using var emailsReq = new HttpRequestMessage(HttpMethod.Get, "https://api.github.com/user/emails");
        emailsReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        emailsReq.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
        emailsReq.Headers.UserAgent.ParseAdd("BrandTracker-OAuth/1.0");
        using var emailsResp = await http.SendAsync(emailsReq, ct);
        if (!emailsResp.IsSuccessStatusCode) throw new BusinessException(400, "email_verification_failed");
        using var emailsDoc = JsonDocument.Parse(await emailsResp.Content.ReadAsStringAsync(ct));
        if (emailsDoc.RootElement.ValueKind != JsonValueKind.Array)
            throw new BusinessException(400, "email_verification_failed");

        string? verifiedPrimary = null;
        string? verifiedFallback = null;
        foreach (var item in emailsDoc.RootElement.EnumerateArray())
        {
            var isVerified = item.TryGetProperty("verified", out var vp) && vp.ValueKind == JsonValueKind.True;
            if (!isVerified) continue;
            var addr = item.TryGetProperty("email", out var ep) && ep.ValueKind == JsonValueKind.String ? ep.GetString() : null;
            if (string.IsNullOrWhiteSpace(addr)) continue;
            var isPrimary = item.TryGetProperty("primary", out var pp) && pp.ValueKind == JsonValueKind.True;
            if (isPrimary) { verifiedPrimary = addr.Trim(); break; }
            verifiedFallback ??= addr.Trim();
        }

        var chosenEmail = verifiedPrimary ?? verifiedFallback;
        if (string.IsNullOrWhiteSpace(chosenEmail))
            throw new BusinessException(400, "unverified_email");

        return new VerifiedExternalIdentity("github", idStr.Trim(), chosenEmail, displayName, avatar);
    }

    internal static string NormalizeProvider(string? provider) =>
        provider?.Trim().ToLowerInvariant() switch
        {
            "google" => "google",
            "github" => "github",
            _ => throw new ArgumentException("Nhà cung cấp OAuth không được hỗ trợ (chỉ hỗ trợ google hoặc github).")
        };

    internal static string NormalizeReturnUrl(string? url, string fallback)
    {
        if (string.IsNullOrWhiteSpace(url)) return fallback;
        var trimmed = url.Trim();
        if (trimmed.Length > 240 || !trimmed.StartsWith('/') || trimmed.StartsWith("//", StringComparison.Ordinal) ||
            trimmed.StartsWith("/\\", StringComparison.Ordinal) || trimmed.Any(char.IsControl))
        {
            return fallback;
        }
        return trimmed;
    }

    private static string AppendQuery(string path, string key, string value)
    {
        var sep = path.Contains('?', StringComparison.Ordinal) ? "&" : "?";
        return $"{path}{sep}{Uri.EscapeDataString(key)}={Uri.EscapeDataString(value)}";
    }

    private static string ClipName(string? name, string fallbackEmail)
    {
        var clean = (name ?? "").Trim();
        if (clean.Length == 0) clean = fallbackEmail.Split('@')[0];
        return clean.Length <= 120 ? clean : clean[..120];
    }

    private static string? ClipAvatar(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        var clean = url.Trim();
        if (clean.Length > 512 || !Uri.TryCreate(clean, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps)
            return null;
        return clean;
    }

    private static string Base64Url(ReadOnlySpan<byte> bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}

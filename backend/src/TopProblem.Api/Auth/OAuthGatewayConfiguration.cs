using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class OAuthProviderOptions
{
    public bool Enabled { get; set; }
    public string ClientId { get; set; } = "";
    public string ClientSecret { get; set; } = "";
    public bool Ready => Enabled && !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(ClientSecret);
}

public sealed class OAuthOptions
{
    public string PublicBaseUrl { get; set; } = "";
    public OAuthProviderOptions Google { get; set; } = new();
    public OAuthProviderOptions GitHub { get; set; } = new();
}

public sealed record OAuthGatewayStoredPayload(
    string PublicBaseUrl,
    bool GoogleEnabled,
    string GoogleClientId,
    string? EncryptedGoogleClientSecret,
    string? GoogleSecretHint,
    bool GitHubEnabled,
    string GitHubClientId,
    string? EncryptedGitHubClientSecret,
    string? GitHubSecretHint);

public sealed record OAuthGatewayUpdateInput(
    string? PublicBaseUrl,
    bool GoogleEnabled,
    string? GoogleClientId,
    string? GoogleClientSecret,
    bool ClearGoogleClientSecret,
    bool GitHubEnabled,
    string? GitHubClientId,
    string? GitHubClientSecret,
    bool ClearGitHubClientSecret);

public sealed record OAuthGatewayStatusDto(
    string PublicBaseUrl,
    bool GoogleEnabled,
    bool GoogleReady,
    string GoogleClientId,
    bool HasGoogleClientSecret,
    string? GoogleSecretHint,
    string GoogleCallbackUrl,
    bool GitHubEnabled,
    bool GitHubReady,
    string GitHubClientId,
    bool HasGitHubClientSecret,
    string? GitHubSecretHint,
    string GitHubCallbackUrl,
    int Revision);

public sealed class OAuthGatewayConfiguration(
    ProblemDbContext db,
    OAuthOptions defaults,
    ISecretCipher? cipher = null)
{
    public const string Kind = "oauth-gateways";
    private const string Purpose = "BrandTracker.OAuthGateways.v1";
    private (OAuthOptions Effective, int Revision, OAuthGatewayStoredPayload? Stored)? cached;

    public void InvalidateCache() => cached = null;

    public OAuthOptions Resolve() => LoadSnapshot().Effective;

    public string ResolveBaseUrl(HttpContext context)
    {
        var configured = Resolve().PublicBaseUrl;
        if (!string.IsNullOrWhiteSpace(configured)) return configured.TrimEnd('/');
        return $"{context.Request.Scheme}://{context.Request.Host}";
    }

    public object ReadPublicProviders(bool businessEnabled, bool registrationEnabled)
    {
        var eff = Resolve();
        return new
        {
            enabled = businessEnabled,
            registrationEnabled,
            google = new { enabled = businessEnabled && eff.Google.Ready, label = "Google" },
            github = new { enabled = businessEnabled && eff.GitHub.Ready, label = "GitHub" }
        };
    }

    public OAuthGatewayStatusDto ReadStatus(HttpContext context)
    {
        var state = LoadSnapshot();
        var eff = state.Effective;
        var baseUrl = ResolveBaseUrl(context);
        return new OAuthGatewayStatusDto(
            PublicBaseUrl: eff.PublicBaseUrl,
            GoogleEnabled: eff.Google.Enabled,
            GoogleReady: eff.Google.Ready,
            GoogleClientId: eff.Google.ClientId,
            HasGoogleClientSecret: !string.IsNullOrWhiteSpace(eff.Google.ClientSecret),
            GoogleSecretHint: state.Stored?.GoogleSecretHint ?? Mask(eff.Google.ClientSecret),
            GoogleCallbackUrl: $"{baseUrl}/api/account/oauth/google/callback",
            GitHubEnabled: eff.GitHub.Enabled,
            GitHubReady: eff.GitHub.Ready,
            GitHubClientId: eff.GitHub.ClientId,
            HasGitHubClientSecret: !string.IsNullOrWhiteSpace(eff.GitHub.ClientSecret),
            GitHubSecretHint: state.Stored?.GitHubSecretHint ?? Mask(eff.GitHub.ClientSecret),
            GitHubCallbackUrl: $"{baseUrl}/api/account/oauth/github/callback",
            Revision: state.Revision);
    }

    public async Task<OAuthGatewayStatusDto> SaveAsync(Guid actorId, OAuthGatewayUpdateInput input, HttpContext context, CancellationToken ct)
    {
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == actorId && u.Role == "Admin" && !u.Disabled, ct))
            throw new BusinessException(403, "Chỉ quản trị viên đang hoạt động được cấu hình đăng nhập OAuth.");
        if (cipher == null)
            throw new BusinessException(503, "Kho mã hóa cấu hình OAuth chưa sẵn sàng.");

        var baseUrl = (input.PublicBaseUrl ?? "").Trim().TrimEnd('/');
        if (baseUrl.Length > 0 && (!Uri.TryCreate(baseUrl, UriKind.Absolute, out var bUri) || bUri.Scheme is not ("https" or "http") || !string.IsNullOrEmpty(bUri.Query)))
            throw new ArgumentException("Public Base URL của OAuth phải là địa chỉ HTTP(S) hợp lệ không chứa query.");

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"system-config:oauth-gateways"}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'OAuth config busy',1;", ct);

        var current = LoadSnapshot();
        var googleId = Clip(input.GoogleClientId, 200);
        var githubId = Clip(input.GitHubClientId, 200);

        var googleSecret = input.ClearGoogleClientSecret
            ? ""
            : !string.IsNullOrWhiteSpace(input.GoogleClientSecret)
                ? input.GoogleClientSecret.Trim()
                : current.Effective.Google.ClientSecret;

        var githubSecret = input.ClearGitHubClientSecret
            ? ""
            : !string.IsNullOrWhiteSpace(input.GitHubClientSecret)
                ? input.GitHubClientSecret.Trim()
                : current.Effective.GitHub.ClientSecret;

        if (googleSecret.Length > 512 || githubSecret.Length > 512 || googleSecret.Any(char.IsControl) || githubSecret.Any(char.IsControl))
            throw new ArgumentException("Client Secret OAuth không hợp lệ hoặc vượt quá độ dài cho phép.");

        if (input.GoogleEnabled && (string.IsNullOrWhiteSpace(googleId) || string.IsNullOrWhiteSpace(googleSecret)))
            throw new ArgumentException("Cần nhập đủ Google Client ID và Client Secret trước khi bật đăng nhập Google.");

        if (input.GitHubEnabled && (string.IsNullOrWhiteSpace(githubId) || string.IsNullOrWhiteSpace(githubSecret)))
            throw new ArgumentException("Cần nhập đủ GitHub Client ID và Client Secret trước khi bật đăng nhập GitHub.");

        var payload = new OAuthGatewayStoredPayload(
            PublicBaseUrl: Clip(baseUrl, 240),
            GoogleEnabled: input.GoogleEnabled,
            GoogleClientId: googleId,
            EncryptedGoogleClientSecret: string.IsNullOrEmpty(googleSecret) ? null : cipher.Protect(Purpose, googleSecret),
            GoogleSecretHint: Mask(googleSecret),
            GitHubEnabled: input.GitHubEnabled,
            GitHubClientId: githubId,
            EncryptedGitHubClientSecret: string.IsNullOrEmpty(githubSecret) ? null : cipher.Protect(Purpose, githubSecret),
            GitHubSecretHint: Mask(githubSecret));

        var json = JsonSerializer.Serialize(payload, Intelligence.Json);
        var nextRev = (await db.Set<SystemConfigRevision>().Where(r => r.Kind == Kind).MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1;
        db.Add(new SystemConfigRevision
        {
            Kind = Kind,
            Revision = nextRev,
            ValuesJson = json,
            Hash = EvidencePolicies.Hash(Kind, json),
            State = "Published",
            ActorId = actorId
        });

        var pointer = await db.Set<SystemConfigPointer>().SingleOrDefaultAsync(p => p.Kind == Kind, ct);
        if (pointer == null) db.Add(new SystemConfigPointer { Kind = Kind, Revision = nextRev });
        else pointer.Revision = nextRev;

        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actorId,
            Action = "OAuthGatewayUpdated",
            Target = Kind,
            Note = $"rev={nextRev}; google={payload.GoogleEnabled}; github={payload.GitHubEnabled}"
        });

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        cached = null;
        return ReadStatus(context);
    }

    private (OAuthOptions Effective, int Revision, OAuthGatewayStoredPayload? Stored) LoadSnapshot()
    {
        if (cached.HasValue) return cached.Value;
        try
        {
            var rev = (
                from p in db.Set<SystemConfigPointer>().AsNoTracking()
                join r in db.Set<SystemConfigRevision>().AsNoTracking()
                    on new { p.Kind, p.Revision } equals new { r.Kind, r.Revision }
                where p.Kind == Kind
                select r).SingleOrDefault();

            if (rev == null)
            {
                cached = (CloneDefaults(), 0, null);
                return cached.Value;
            }

            var stored = JsonSerializer.Deserialize<OAuthGatewayStoredPayload>(rev.ValuesJson, Intelligence.Json);
            if (stored == null)
            {
                cached = (CloneDefaults(), 0, null);
                return cached.Value;
            }

            var googleSecret = !string.IsNullOrEmpty(stored.EncryptedGoogleClientSecret) && cipher != null
                ? cipher.Unprotect(Purpose, stored.EncryptedGoogleClientSecret)
                : "";
            var githubSecret = !string.IsNullOrEmpty(stored.EncryptedGitHubClientSecret) && cipher != null
                ? cipher.Unprotect(Purpose, stored.EncryptedGitHubClientSecret)
                : "";

            var eff = new OAuthOptions
            {
                PublicBaseUrl = stored.PublicBaseUrl,
                Google = new OAuthProviderOptions
                {
                    Enabled = stored.GoogleEnabled,
                    ClientId = stored.GoogleClientId,
                    ClientSecret = googleSecret
                },
                GitHub = new OAuthProviderOptions
                {
                    Enabled = stored.GitHubEnabled,
                    ClientId = stored.GitHubClientId,
                    ClientSecret = githubSecret
                }
            };
            cached = (eff, rev.Revision, stored);
            return cached.Value;
        }
        catch
        {
            cached = (CloneDefaults(), 0, null);
            return cached.Value;
        }
    }

    private OAuthOptions CloneDefaults() => new()
    {
        PublicBaseUrl = defaults.PublicBaseUrl,
        Google = new OAuthProviderOptions
        {
            Enabled = defaults.Google.Enabled,
            ClientId = defaults.Google.ClientId,
            ClientSecret = defaults.Google.ClientSecret
        },
        GitHub = new OAuthProviderOptions
        {
            Enabled = defaults.GitHub.Enabled,
            ClientId = defaults.GitHub.ClientId,
            ClientSecret = defaults.GitHub.ClientSecret
        }
    };

    private static string Clip(string? value, int max)
    {
        var s = (value ?? "").Trim();
        return s.Length <= max ? s : s[..max];
    }

    private static string? Mask(string? secret)
    {
        if (string.IsNullOrWhiteSpace(secret)) return null;
        var s = secret.Trim();
        return s.Length <= 8 ? "••••••••" : s[..4] + "••••" + s[^4..];
    }
}

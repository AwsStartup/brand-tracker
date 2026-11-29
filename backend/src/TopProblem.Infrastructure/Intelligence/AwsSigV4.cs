using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Amazon.Runtime;

namespace TopProblem.Infrastructure;

public sealed record AwsCredentials(string AccessKeyId, string SecretAccessKey, string? SessionToken = null);

public static class AwsSigV4
{
    private static readonly Lazy<GenericContainerCredentials> ContainerRole = new(() => new());

    public static bool UsesAmbientCredentials(string? setting) =>
        string.IsNullOrWhiteSpace(setting) || string.Equals(setting.Trim(), "iam", StringComparison.OrdinalIgnoreCase)
        || string.Equals(setting.Trim(), "aws-env", StringComparison.OrdinalIgnoreCase)
        || setting.Trim().StartsWith("aws-profile:", StringComparison.OrdinalIgnoreCase);

    public static bool IsExplicitBearerToken(string? setting)
    {
        if (string.IsNullOrWhiteSpace(setting)) return false;
        var trimmed = setting.Trim();
        if (UsesAmbientCredentials(trimmed)) return false;
        if (trimmed.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ||
            trimmed.StartsWith("bearer:", StringComparison.OrdinalIgnoreCase) ||
            trimmed.StartsWith("ABSK", StringComparison.Ordinal))
        {
            return true;
        }
        return !trimmed.Contains(':', StringComparison.Ordinal);
    }

    public static string? NormalizeSecretInput(string? raw, bool isBedrock = false)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "";
        var trimmed = raw.Trim();
        if (isBedrock && trimmed.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            trimmed = trimmed["Bearer ".Length..].Trim();
        else if (isBedrock && trimmed.StartsWith("bearer:", StringComparison.OrdinalIgnoreCase))
            trimmed = trimmed["bearer:".Length..].Trim();
        return trimmed;
    }

    public static bool HasAmbientBearerToken() =>
        !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AWS_BEARER_TOKEN_BEDROCK"));

    public static string? ResolveBearerToken(string? setting)
    {
        if (!string.IsNullOrWhiteSpace(setting))
        {
            var trimmed = setting.Trim();
            if (trimmed.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                trimmed = trimmed["Bearer ".Length..].Trim();
            else if (trimmed.StartsWith("bearer:", StringComparison.OrdinalIgnoreCase))
                trimmed = trimmed["bearer:".Length..].Trim();

            if (!UsesAmbientCredentials(trimmed))
            {
                if (trimmed.StartsWith("ABSK", StringComparison.Ordinal) || !trimmed.Contains(':', StringComparison.Ordinal))
                    return trimmed.Length > 0 ? trimmed : null;
                return null;
            }
        }

        var envBearer = Environment.GetEnvironmentVariable("AWS_BEARER_TOKEN_BEDROCK")?.Trim();
        if (!string.IsNullOrWhiteSpace(envBearer))
        {
            if (envBearer.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                envBearer = envBearer["Bearer ".Length..].Trim();
            return envBearer.Length > 0 ? envBearer : null;
        }
        return null;
    }

    public static bool HasBedrockAuthSource(string? setting) =>
        UsesAmbientCredentials(setting)
            ? HasCredentialSource(setting) || HasAmbientBearerToken()
            : HasCredentialSource(setting) || ResolveBearerToken(setting) != null;

    private static bool HasContainerRole(string? setting) =>
        UsesAmbientCredentials(setting) && (!string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AWS_CONTAINER_CREDENTIALS_RELATIVE_URI"))
            || !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AWS_CONTAINER_CREDENTIALS_FULL_URI")));

    private static bool HasWebIdentityRole(string? setting)
    {
        if (!UsesAmbientCredentials(setting)) return false;
        var tokenFile = Environment.GetEnvironmentVariable("AWS_WEB_IDENTITY_TOKEN_FILE")?.Trim();
        var roleArn = Environment.GetEnvironmentVariable("AWS_ROLE_ARN")?.Trim();
        return !string.IsNullOrWhiteSpace(tokenFile) && !string.IsNullOrWhiteSpace(roleArn) && File.Exists(tokenFile);
    }

    public static bool HasCredentialSource(string? setting) =>
        ResolveCredentials(setting) != null || HasContainerRole(setting) || HasWebIdentityRole(setting) || ResolveSharedProfileCredentials(setting) != null;

    public static async Task<AwsCredentials?> ResolveCredentialsAsync(string? setting, CancellationToken ct)
    {
        var credentials = ResolveCredentials(setting);
        if (credentials != null) return credentials;
        if (HasContainerRole(setting))
        {
            // Keep the SDK provider alive to share its cache and refresh the task's temporary credentials.
            var role = await ContainerRole.Value.GetCredentialsAsync().WaitAsync(ct);
            return new AwsCredentials(role.AccessKey, role.SecretKey, role.Token);
        }
        if (HasWebIdentityRole(setting))
        {
            var webId = AssumeRoleWithWebIdentityCredentials.FromEnvironmentVariables();
            var imm = await webId.GetCredentialsAsync().WaitAsync(ct);
            return new AwsCredentials(imm.AccessKey, imm.SecretKey, imm.Token);
        }
        return ResolveSharedProfileCredentials(setting);
    }

    public static string? ResolveSharedConfigRegion(string? setting = null)
    {
        var profile = setting != null && setting.Trim().StartsWith("aws-profile:", StringComparison.OrdinalIgnoreCase)
            ? setting.Trim()["aws-profile:".Length..].Trim()
            : Environment.GetEnvironmentVariable("AWS_PROFILE")?.Trim();
        if (string.IsNullOrWhiteSpace(profile)) profile = "default";

        var configFile = Environment.GetEnvironmentVariable("AWS_CONFIG_FILE");
        if (string.IsNullOrWhiteSpace(configFile))
        {
            var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (string.IsNullOrWhiteSpace(home)) return null;
            configFile = Path.Combine(home, ".aws", "config");
        }
        if (!File.Exists(configFile)) return null;

        try
        {
            string? currentSection = null;
            var profileSection = string.Equals(profile, "default", StringComparison.OrdinalIgnoreCase) ? "default" : "profile " + profile;
            foreach (var rawLine in File.ReadLines(configFile))
            {
                var line = rawLine.Trim();
                if (line.Length == 0 || line[0] is '#' or ';') continue;
                if (line[0] == '[' && line[^1] == ']')
                {
                    currentSection = line[1..^1].Trim();
                    continue;
                }
                if (!string.Equals(currentSection, profileSection, StringComparison.OrdinalIgnoreCase) &&
                    !string.Equals(currentSection, profile, StringComparison.OrdinalIgnoreCase))
                    continue;
                var eq = line.IndexOf('=');
                if (eq <= 0) continue;
                if (string.Equals(line[..eq].Trim(), "region", StringComparison.OrdinalIgnoreCase))
                {
                    var val = line[(eq + 1)..].Trim();
                    if (val.Length is >= 2 and <= 40 && val.All(c => char.IsAsciiLetterOrDigit(c) || c == '-'))
                        return val;
                }
            }
        }
        catch { }
        return null;
    }

    private static AwsCredentials? ResolveSharedProfileCredentials(string? setting)
    {
        if (!UsesAmbientCredentials(setting)) return null;
        var profile = setting != null && setting.Trim().StartsWith("aws-profile:", StringComparison.OrdinalIgnoreCase)
            ? setting.Trim()["aws-profile:".Length..].Trim()
            : Environment.GetEnvironmentVariable("AWS_PROFILE")?.Trim();
        if (string.IsNullOrWhiteSpace(profile)) profile = "default";

        var sharedFile = Environment.GetEnvironmentVariable("AWS_SHARED_CREDENTIALS_FILE");
        if (string.IsNullOrWhiteSpace(sharedFile))
        {
            var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (string.IsNullOrWhiteSpace(home)) return null;
            sharedFile = Path.Combine(home, ".aws", "credentials");
        }
        if (!File.Exists(sharedFile)) return null;

        try
        {
            string? currentSection = null;
            string? accessKey = null, secretKey = null, sessionToken = null;
            foreach (var rawLine in File.ReadLines(sharedFile))
            {
                var line = rawLine.Trim();
                if (line.Length == 0 || line[0] is '#' or ';') continue;
                if (line[0] == '[' && line[^1] == ']')
                {
                    currentSection = line[1..^1].Trim();
                    continue;
                }
                if (!string.Equals(currentSection, profile, StringComparison.OrdinalIgnoreCase)) continue;
                var eq = line.IndexOf('=');
                if (eq <= 0) continue;
                var key = line[..eq].Trim();
                var val = line[(eq + 1)..].Trim();
                if (string.Equals(key, "aws_access_key_id", StringComparison.OrdinalIgnoreCase)) accessKey = val;
                else if (string.Equals(key, "aws_secret_access_key", StringComparison.OrdinalIgnoreCase)) secretKey = val;
                else if (string.Equals(key, "aws_session_token", StringComparison.OrdinalIgnoreCase)) sessionToken = val;
            }
            if (!string.IsNullOrWhiteSpace(accessKey) && !string.IsNullOrWhiteSpace(secretKey))
                return new AwsCredentials(accessKey, secretKey, string.IsNullOrWhiteSpace(sessionToken) ? null : sessionToken);
        }
        catch { }
        return null;
    }

    public static AwsCredentials? ResolveCredentials(string? configuredSecret)
    {
        if (!string.IsNullOrWhiteSpace(configuredSecret))
        {
            var trimmed = configuredSecret.Trim();
            if (!IsExplicitBearerToken(trimmed) && !UsesAmbientCredentials(trimmed) && trimmed.Contains(':', StringComparison.Ordinal))
            {
                var parts = trimmed.Split(':', 3);
                if (parts.Length >= 2 && !string.IsNullOrWhiteSpace(parts[0]) && !string.IsNullOrWhiteSpace(parts[1]))
                    return new AwsCredentials(parts[0].Trim(), parts[1].Trim(), parts.Length == 3 && !string.IsNullOrWhiteSpace(parts[2]) ? parts[2].Trim() : null);
            }
            if (!UsesAmbientCredentials(trimmed)) return null;
        }

        var accessKey = Environment.GetEnvironmentVariable("AWS_ACCESS_KEY_ID");
        var secretKey = Environment.GetEnvironmentVariable("AWS_SECRET_ACCESS_KEY");
        var sessionToken = Environment.GetEnvironmentVariable("AWS_SESSION_TOKEN");
        if (!string.IsNullOrWhiteSpace(accessKey) && !string.IsNullOrWhiteSpace(secretKey))
            return new AwsCredentials(accessKey.Trim(), secretKey.Trim(), string.IsNullOrWhiteSpace(sessionToken) ? null : sessionToken.Trim());
        return null;
    }

    public static void SignRequest(
        HttpRequestMessage request,
        ReadOnlySpan<byte> payload,
        AwsCredentials credentials,
        string region,
        string service,
        DateTimeOffset? timestampUtc = null)
    {
        var uri = request.RequestUri ?? throw new InvalidOperationException("RequestUri is required for SigV4 signing.");
        var now = (timestampUtc ?? DateTimeOffset.UtcNow).ToUniversalTime();
        var amzDate = now.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);
        var dateStamp = now.ToString("yyyyMMdd", CultureInfo.InvariantCulture);
        var payloadHash = Hex(SHA256.HashData(payload));
        var host = uri.IsDefaultPort ? uri.Host : $"{uri.Host}:{uri.Port}";

        request.Headers.Host = host;
        request.Headers.Remove("x-amz-date");
        request.Headers.TryAddWithoutValidation("x-amz-date", amzDate);
        request.Headers.Remove("x-amz-content-sha256");
        request.Headers.TryAddWithoutValidation("x-amz-content-sha256", payloadHash);

        var headers = new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["host"] = host,
            ["x-amz-content-sha256"] = payloadHash,
            ["x-amz-date"] = amzDate
        };

        if (!string.IsNullOrWhiteSpace(credentials.SessionToken))
        {
            request.Headers.Remove("x-amz-security-token");
            request.Headers.TryAddWithoutValidation("x-amz-security-token", credentials.SessionToken);
            headers["x-amz-security-token"] = credentials.SessionToken.Trim();
        }

        foreach (var header in request.Headers)
        {
            var lower = header.Key.ToLowerInvariant();
            if (lower.StartsWith("x-amz-", StringComparison.Ordinal) && !headers.ContainsKey(lower))
            {
                headers[lower] = string.Join(",", header.Value.Select(v => v.Trim()));
            }
        }

        var doubleEncode = !string.Equals(service, "s3", StringComparison.OrdinalIgnoreCase);
        var canonicalUri = CanonicalizePath(uri, doubleEncode);
        var canonicalQuery = CanonicalizeQuery(uri.Query);
        var canonicalHeaders = string.Concat(headers.Select(h => $"{h.Key}:{h.Value}\n"));
        var signedHeaders = string.Join(";", headers.Keys);

        var canonicalRequest = string.Join("\n",
            request.Method.Method.ToUpperInvariant(),
            canonicalUri,
            canonicalQuery,
            canonicalHeaders,
            signedHeaders,
            payloadHash);

        var credentialScope = $"{dateStamp}/{region}/{service}/aws4_request";
        var stringToSign = string.Join("\n",
            "AWS4-HMAC-SHA256",
            amzDate,
            credentialScope,
            Hex(SHA256.HashData(Encoding.UTF8.GetBytes(canonicalRequest))));

        var signingKey = GetSignatureKey(credentials.SecretAccessKey, dateStamp, region, service);
        var signature = Hex(HMACSHA256.HashData(signingKey, Encoding.UTF8.GetBytes(stringToSign)));

        request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue(
            "AWS4-HMAC-SHA256",
            $"Credential={credentials.AccessKeyId}/{credentialScope}, SignedHeaders={signedHeaders}, Signature={signature}");
    }

    public static string CanonicalizePath(Uri uri, bool doubleEncode = false)
    {
        // Preserve escaped '%2F' inside single path segments (such as Bedrock Inference Profile ARNs)
        // and apply AWS SigV4 double-encoding on all services except Amazon S3.
        var raw = ExtractRawEscapedPath(uri);
        if (string.IsNullOrEmpty(raw)) return "/";
        var segments = raw.Split('/');
        for (var i = 0; i < segments.Length; i++)
        {
            var singleEncoded = UriEncodeRfc3986(Uri.UnescapeDataString(segments[i]));
            segments[i] = doubleEncode ? UriEncodeRfc3986(singleEncoded) : singleEncoded;
        }
        return string.Join("/", segments);
    }

    private static string ExtractRawEscapedPath(Uri uri)
    {
        var original = uri.OriginalString;
        if (!string.IsNullOrEmpty(original))
        {
            var schemeIdx = original.IndexOf("://", StringComparison.Ordinal);
            if (schemeIdx > 0)
            {
                var pathStart = original.IndexOf('/', schemeIdx + 3);
                if (pathStart < 0) return "/";
                var queryOrFrag = original.IndexOfAny(['?', '#'], pathStart);
                return queryOrFrag >= 0 ? original[pathStart..queryOrFrag] : original[pathStart..];
            }
        }
        return uri.AbsolutePath;
    }

    private static string CanonicalizeQuery(string query)
    {
        if (string.IsNullOrEmpty(query) || query == "?") return "";
        var trimmed = query.StartsWith('?') ? query[1..] : query;
        var pairs = new List<(string Key, string Value)>();
        foreach (var part in trimmed.Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var eq = part.IndexOf('=');
            var rawKey = eq >= 0 ? part[..eq] : part;
            var rawVal = eq >= 0 ? part[(eq + 1)..] : "";
            pairs.Add((
                UriEncodeRfc3986(Uri.UnescapeDataString(rawKey.Replace('+', ' '))),
                UriEncodeRfc3986(Uri.UnescapeDataString(rawVal.Replace('+', ' ')))));
        }

        pairs.Sort((a, b) =>
        {
            var c = string.CompareOrdinal(a.Key, b.Key);
            return c != 0 ? c : string.CompareOrdinal(a.Value, b.Value);
        });
        return string.Join("&", pairs.Select(p => $"{p.Key}={p.Value}"));
    }

    public static string UriEncodeRfc3986(string value)
    {
        var sb = new StringBuilder(value.Length * 2);
        foreach (var b in Encoding.UTF8.GetBytes(value))
        {
            var ch = (char)b;
            if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch is '-' or '_' or '.' or '~')
                sb.Append(ch);
            else
                sb.Append('%').Append(b.ToString("X2", CultureInfo.InvariantCulture));
        }
        return sb.ToString();
    }

    private static byte[] GetSignatureKey(string secretKey, string dateStamp, string region, string service)
    {
        var kSecret = Encoding.UTF8.GetBytes("AWS4" + secretKey);
        var kDate = HMACSHA256.HashData(kSecret, Encoding.UTF8.GetBytes(dateStamp));
        var kRegion = HMACSHA256.HashData(kDate, Encoding.UTF8.GetBytes(region));
        var kService = HMACSHA256.HashData(kRegion, Encoding.UTF8.GetBytes(service));
        return HMACSHA256.HashData(kService, Encoding.UTF8.GetBytes("aws4_request"));
    }

    public static string Hex(ReadOnlySpan<byte> bytes) => Convert.ToHexStringLower(bytes);
}

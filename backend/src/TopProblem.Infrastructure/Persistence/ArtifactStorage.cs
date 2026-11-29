using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class ArtifactStorageOptions
{
    public bool Enabled { get; set; } = true;
    public string Provider { get; set; } = "Local"; // Local | S3
    public string LocalDirectory { get; set; } = "artifacts/object-store";
    public string Bucket { get; set; } = "";
    public string Region { get; set; } = "ap-southeast-1";
    public string Prefix { get; set; } = "brandtracker";
    public string EndpointUrl { get; set; } = "";
    public string KmsKeyArn { get; set; } = "";
    public string Credentials { get; set; } = "";
    public bool ArchiveExports { get; set; }
    public int DefaultRetentionDays { get; set; } = 90;

    public bool IsS3 => string.Equals(Provider, "S3", StringComparison.OrdinalIgnoreCase);

    public bool Ready =>
        Enabled && (
            !IsS3
                ? !string.IsNullOrWhiteSpace(LocalDirectory)
                : !string.IsNullOrWhiteSpace(Bucket) &&
                  !string.IsNullOrWhiteSpace(Region) &&
                  AwsSigV4.HasCredentialSource(Credentials));

    public void Validate()
    {
        if (Provider is not ("Local" or "S3" or "local" or "s3"))
            throw new InvalidOperationException("ArtifactStorage:Provider must be Local or S3.");
        if (IsS3 && Enabled && (string.IsNullOrWhiteSpace(Bucket) || Bucket.Length > 63))
            throw new InvalidOperationException("ArtifactStorage:Bucket must be configured when Provider is S3.");
    }
}

public interface IRuntimeArtifactOptionsProvider
{
    ArtifactStorageOptions Resolve();
}

public sealed record ArtifactWriteRequest(
    string Kind,
    string LogicalName,
    byte[] Content,
    string ContentType = "application/json",
    Guid? WorkspaceId = null,
    Guid? OwnerUserId = null,
    string? ContentId = null,
    DateTime? ExpiresUtc = null);

public interface IArtifactStore
{
    Task<StoredArtifact> PutAsync(ArtifactWriteRequest request, CancellationToken ct);
    Task<(StoredArtifact Metadata, byte[] Content)> ReadAsync(Guid artifactId, Guid? actorUserId, bool isAdmin, CancellationToken ct);
    Task DeleteAsync(Guid artifactId, CancellationToken ct);
}

public static class ArtifactKeyRules
{
    private static readonly Regex SafeSegment = new(@"^[A-Za-z0-9_\-\.]{1,120}$", RegexOptions.Compiled);

    public static string BuildObjectKey(string prefix, string kind, Guid id, string logicalName)
    {
        var cleanPrefix = string.IsNullOrWhiteSpace(prefix) ? "brandtracker" : Regex.Replace(prefix.Trim('/'), @"[^A-Za-z0-9_\-\/]", "");
        var cleanKind = SafeSegment.IsMatch(kind) ? kind.ToLowerInvariant() : "artifact";
        var safeName = Regex.Replace(Path.GetFileName(logicalName ?? "payload.bin"), @"[^A-Za-z0-9_\-\.]", "_");
        if (string.IsNullOrWhiteSpace(safeName) || safeName is "." or "..") safeName = "payload.bin";
        if (safeName.Length > 80) safeName = safeName[^80..];
        var now = DateTime.UtcNow;
        return $"{cleanPrefix}/{cleanKind}/{now:yyyy/MM}/{id:N}-{safeName}";
    }

    public static void EnsureSafeObjectKey(string key)
    {
        if (string.IsNullOrWhiteSpace(key) || key.Length > 250 || key.Contains("..", StringComparison.Ordinal) || key.StartsWith('/') || key.Contains('\\'))
            throw new ArgumentException("Invalid artifact object key.");
    }
}

public sealed class LocalArtifactStore(ProblemDbContext db, ArtifactStorageOptions options, string contentRootPath) : IArtifactStore
{
    private string RootDirectory => Path.GetFullPath(options.LocalDirectory, contentRootPath);

    public async Task<StoredArtifact> PutAsync(ArtifactWriteRequest request, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.Content.Length > 25_000_000)
            throw new ArgumentException("Artifact exceeds maximum allowed size (25 MB).");

        var artifactId = Guid.NewGuid();
        var objectKey = ArtifactKeyRules.BuildObjectKey(options.Prefix, request.Kind, artifactId, request.LogicalName);
        ArtifactKeyRules.EnsureSafeObjectKey(objectKey);

        var root = RootDirectory;
        var fullPath = Path.GetFullPath(Path.Combine(root, objectKey.Replace('/', Path.DirectorySeparatorChar)));
        if (!fullPath.StartsWith(root, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Artifact path escaped configured root directory.");

        Directory.CreateDirectory(Path.GetDirectoryName(fullPath)!);
        await File.WriteAllBytesAsync(fullPath, request.Content, ct);

        var row = new StoredArtifact
        {
            Id = artifactId,
            WorkspaceId = request.WorkspaceId,
            OwnerUserId = request.OwnerUserId,
            Kind = request.Kind,
            ContentId = request.ContentId,
            StorageBackend = "Local",
            ObjectKey = objectKey,
            ContentType = string.IsNullOrWhiteSpace(request.ContentType) ? "application/octet-stream" : request.ContentType,
            ByteLength = request.Content.Length,
            Sha256 = AwsSigV4.Hex(SHA256.HashData(request.Content)),
            CreatedUtc = DateTime.UtcNow,
            ExpiresUtc = request.ExpiresUtc
        };

        db.StoredArtifacts.Add(row);
        await db.SaveChangesAsync(ct);
        return row;
    }

    public async Task<(StoredArtifact Metadata, byte[] Content)> ReadAsync(Guid artifactId, Guid? actorUserId, bool isAdmin, CancellationToken ct)
    {
        var row = await AuthorizeReadAsync(db, artifactId, actorUserId, isAdmin, ct);
        ArtifactKeyRules.EnsureSafeObjectKey(row.ObjectKey);

        var root = RootDirectory;
        var fullPath = Path.GetFullPath(Path.Combine(root, row.ObjectKey.Replace('/', Path.DirectorySeparatorChar)));
        if (!fullPath.StartsWith(root, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
            throw new AnalysisException("ArtifactNotFound");

        var bytes = await File.ReadAllBytesAsync(fullPath, ct);
        return (row, bytes);
    }

    public async Task DeleteAsync(Guid artifactId, CancellationToken ct)
    {
        var row = await db.StoredArtifacts.SingleOrDefaultAsync(x => x.Id == artifactId, ct);
        if (row == null || row.PurgedUtc != null) return;
        ArtifactKeyRules.EnsureSafeObjectKey(row.ObjectKey);

        var root = RootDirectory;
        var fullPath = Path.GetFullPath(Path.Combine(root, row.ObjectKey.Replace('/', Path.DirectorySeparatorChar)));
        if (fullPath.StartsWith(root, StringComparison.OrdinalIgnoreCase) && File.Exists(fullPath))
            File.Delete(fullPath);

        row.PurgedUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    internal static async Task<StoredArtifact> AuthorizeReadAsync(
        ProblemDbContext db,
        Guid artifactId,
        Guid? actorUserId,
        bool isAdmin,
        CancellationToken ct)
    {
        var row = await db.StoredArtifacts.AsNoTracking().SingleOrDefaultAsync(x => x.Id == artifactId && x.PurgedUtc == null, ct)
            ?? throw new AnalysisException("ArtifactNotFound");

        // Preserve strict per-user ownership: personal/CRM artifacts belong exclusively to OwnerUserId.
        if (row.OwnerUserId.HasValue)
        {
            if (!actorUserId.HasValue || row.OwnerUserId.Value != actorUserId.Value)
                throw new AnalysisException("ArtifactForbidden");
        }
        else if (!isAdmin)
        {
            throw new AnalysisException("ArtifactForbidden");
        }

        return row;
    }
}

public sealed class S3CompatibleArtifactStore(ProblemDbContext db, HttpClient http, ArtifactStorageOptions options) : IArtifactStore
{
    public async Task<StoredArtifact> PutAsync(ArtifactWriteRequest request, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.Content.Length > 25_000_000)
            throw new ArgumentException("Artifact exceeds maximum allowed size (25 MB).");

        var creds = await AwsSigV4.ResolveCredentialsAsync(options.Credentials, ct)
            ?? throw new InvalidOperationException("AWS credentials are required for S3 artifact storage.");

        var artifactId = Guid.NewGuid();
        var objectKey = ArtifactKeyRules.BuildObjectKey(options.Prefix, request.Kind, artifactId, request.LogicalName);
        ArtifactKeyRules.EnsureSafeObjectKey(objectKey);

        var url = BuildObjectUri(objectKey);
        using var req = new HttpRequestMessage(HttpMethod.Put, url)
        {
            Content = new ByteArrayContent(request.Content)
        };
        req.Content.Headers.ContentType = new MediaTypeHeaderValue(
            string.IsNullOrWhiteSpace(request.ContentType) ? "application/octet-stream" : request.ContentType);
        if (!string.IsNullOrWhiteSpace(options.KmsKeyArn))
        {
            req.Headers.TryAddWithoutValidation("x-amz-server-side-encryption", "aws:kms");
            req.Headers.TryAddWithoutValidation("x-amz-server-side-encryption-aws-kms-key-id", options.KmsKeyArn.Trim());
        }

        AwsSigV4.SignRequest(req, request.Content, creds, options.Region.Trim(), "s3");
        using var resp = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!resp.IsSuccessStatusCode)
            throw new AnalysisException($"ArtifactS3Http{(int)resp.StatusCode}");

        var row = new StoredArtifact
        {
            Id = artifactId,
            WorkspaceId = request.WorkspaceId,
            OwnerUserId = request.OwnerUserId,
            Kind = request.Kind,
            ContentId = request.ContentId,
            StorageBackend = "S3",
            ObjectKey = objectKey,
            ContentType = string.IsNullOrWhiteSpace(request.ContentType) ? "application/octet-stream" : request.ContentType,
            ByteLength = request.Content.Length,
            Sha256 = AwsSigV4.Hex(SHA256.HashData(request.Content)),
            CreatedUtc = DateTime.UtcNow,
            ExpiresUtc = request.ExpiresUtc
        };

        db.StoredArtifacts.Add(row);
        await db.SaveChangesAsync(ct);
        return row;
    }

    public async Task<(StoredArtifact Metadata, byte[] Content)> ReadAsync(Guid artifactId, Guid? actorUserId, bool isAdmin, CancellationToken ct)
    {
        var row = await LocalArtifactStore.AuthorizeReadAsync(db, artifactId, actorUserId, isAdmin, ct);
        ArtifactKeyRules.EnsureSafeObjectKey(row.ObjectKey);

        var creds = await AwsSigV4.ResolveCredentialsAsync(options.Credentials, ct)
            ?? throw new InvalidOperationException("AWS credentials are required for S3 artifact storage.");

        using var req = new HttpRequestMessage(HttpMethod.Get, BuildObjectUri(row.ObjectKey));
        AwsSigV4.SignRequest(req, [], creds, options.Region.Trim(), "s3");
        using var resp = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
        if (resp.StatusCode == System.Net.HttpStatusCode.NotFound)
            throw new AnalysisException("ArtifactNotFound");
        if (!resp.IsSuccessStatusCode)
            throw new AnalysisException($"ArtifactS3Http{(int)resp.StatusCode}");

        var bytes = await resp.Content.ReadAsByteArrayAsync(ct);
        return (row, bytes);
    }

    public async Task DeleteAsync(Guid artifactId, CancellationToken ct)
    {
        var row = await db.StoredArtifacts.SingleOrDefaultAsync(x => x.Id == artifactId, ct);
        if (row == null || row.PurgedUtc != null) return;
        ArtifactKeyRules.EnsureSafeObjectKey(row.ObjectKey);

        var creds = await AwsSigV4.ResolveCredentialsAsync(options.Credentials, ct)
            ?? throw new InvalidOperationException("AWS credentials are required for S3 artifact storage.");

        using var req = new HttpRequestMessage(HttpMethod.Delete, BuildObjectUri(row.ObjectKey));
        AwsSigV4.SignRequest(req, [], creds, options.Region.Trim(), "s3");
        using var resp = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!resp.IsSuccessStatusCode && resp.StatusCode != System.Net.HttpStatusCode.NotFound)
            throw new AnalysisException($"ArtifactS3Http{(int)resp.StatusCode}");

        row.PurgedUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    private Uri BuildObjectUri(string objectKey)
    {
        var encodedKey = string.Join("/", objectKey.Split('/').Select(AwsSigV4.UriEncodeRfc3986));
        if (!string.IsNullOrWhiteSpace(options.EndpointUrl))
            return new Uri($"{options.EndpointUrl.TrimEnd('/')}/{AwsSigV4.UriEncodeRfc3986(options.Bucket.Trim())}/{encodedKey}");
        return new Uri($"https://{options.Bucket.Trim()}.s3.{options.Region.Trim()}.amazonaws.com/{encodedKey}");
    }
}

public sealed class RuntimeArtifactStore(
    ProblemDbContext db,
    HttpClient http,
    ArtifactStorageOptions fallbackOptions,
    string contentRootPath,
    IRuntimeArtifactOptionsProvider? runtimeProvider = null) : IArtifactStore
{
    private IArtifactStore ResolveBackend(out ArtifactStorageOptions eff)
    {
        eff = runtimeProvider?.Resolve() ?? fallbackOptions;
        return eff.IsS3
            ? new S3CompatibleArtifactStore(db, http, eff)
            : new LocalArtifactStore(db, eff, contentRootPath);
    }

    public Task<StoredArtifact> PutAsync(ArtifactWriteRequest request, CancellationToken ct)
    {
        var store = ResolveBackend(out var eff);
        if (!eff.Enabled)
            throw new AnalysisException("ArtifactStorageDisabled");
        var withExpiry = request.ExpiresUtc.HasValue || eff.DefaultRetentionDays <= 0
            ? request
            : request with { ExpiresUtc = DateTime.UtcNow.AddDays(eff.DefaultRetentionDays) };
        return store.PutAsync(withExpiry, ct);
    }

    public async Task<(StoredArtifact Metadata, byte[] Content)> ReadAsync(Guid artifactId, Guid? actorUserId, bool isAdmin, CancellationToken ct)
    {
        var row = await db.StoredArtifacts.AsNoTracking().SingleOrDefaultAsync(x => x.Id == artifactId && x.PurgedUtc == null, ct)
            ?? throw new AnalysisException("ArtifactNotFound");
        var eff = runtimeProvider?.Resolve() ?? fallbackOptions;
        IArtifactStore store = string.Equals(row.StorageBackend, "S3", StringComparison.OrdinalIgnoreCase)
            ? new S3CompatibleArtifactStore(db, http, eff)
            : new LocalArtifactStore(db, eff, contentRootPath);
        return await store.ReadAsync(artifactId, actorUserId, isAdmin, ct);
    }

    public async Task DeleteAsync(Guid artifactId, CancellationToken ct)
    {
        var row = await db.StoredArtifacts.AsNoTracking().SingleOrDefaultAsync(x => x.Id == artifactId && x.PurgedUtc == null, ct);
        if (row == null) return;
        var eff = runtimeProvider?.Resolve() ?? fallbackOptions;
        IArtifactStore store = string.Equals(row.StorageBackend, "S3", StringComparison.OrdinalIgnoreCase)
            ? new S3CompatibleArtifactStore(db, http, eff)
            : new LocalArtifactStore(db, eff, contentRootPath);
        await store.DeleteAsync(artifactId, ct);
    }
}

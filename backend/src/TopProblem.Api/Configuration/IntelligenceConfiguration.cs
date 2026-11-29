using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public interface IAiBudgetGuardrail
{
    bool IsHardStopped(ProblemDbContext db);
}

public sealed record IntelligenceDefaults(IntelligenceOptions Options);

// One snapshot per request/worker scope. Published settings never mutate an active provider.
public sealed class IntelligenceConfiguration(ProblemDbContext db, IntelligenceDefaults defaults, IDataProtectionProvider protection,
    QualityPolicies? qualityPolicies = null, AnalysisPipelinePolicies? pipelinePolicies = null, IAiBudgetGuardrail? budgetGuard = null)
{
    public const string Kind = "providers";
    private readonly IDataProtector protector = protection.CreateProtector("BrandTracker.IntelligenceConfiguration.v1");
    private IntelligenceOptions? snapshot;

    public IntelligenceOptions Snapshot()
    {
        if (snapshot != null) return snapshot;
        var revision = Published().SingleOrDefault();
        var options = Decode(revision);
        options.Quality = qualityPolicies?.Snapshot().Policy ?? new();
        options.Pipeline = pipelinePolicies?.Snapshot().Policy ?? AnalysisPipelinePolicy.Default;
        if (revision != null)
        {
            // Provider spaces and research reuse keys must change with a published policy.
            options.Extraction.Revision = "config-" + revision.Revision;
            options.Embedding.Revision = "config-" + revision.Revision;
        }
        if (options.Enabled && budgetGuard?.IsHardStopped(db) == true)
        {
            options.Enabled = false;
        }
        snapshot = options;
        return snapshot;
    }

    public IQueryable<SystemConfigRevision> Published() =>
        from pointer in db.Set<SystemConfigPointer>().AsNoTracking()
        join revision in db.Set<SystemConfigRevision>().AsNoTracking()
            on new { pointer.Kind, pointer.Revision } equals new { revision.Kind, revision.Revision }
        where pointer.Kind == Kind
        select revision;

    public IntelligenceOptions Decode(SystemConfigRevision? revision)
    {
        if (revision == null) return Clone(defaults.Options);
        try
        {
            var envelope = JsonSerializer.Deserialize<EncryptedIntelligence>(revision.ValuesJson, Intelligence.Json)
                ?? throw new JsonException();
            var options = JsonSerializer.Deserialize<IntelligenceOptions>(protector.Unprotect(envelope.Payload), Intelligence.Json)
                ?? throw new JsonException();
            options.Validate();
            return options;
        }
        catch (Exception e) when (e is CryptographicException or JsonException or InvalidOperationException or ArgumentException)
        {
            throw new BusinessException(503, "Chưa đọc được cấu hình AI đã mã hóa. Kiểm tra kho khóa bảo vệ của hệ thống.");
        }
    }

    public string Encode(IntelligenceOptions options)
    {
        var json = JsonSerializer.Serialize(new EncryptedIntelligence(protector.Protect(JsonSerializer.Serialize(options, Intelligence.Json))), Intelligence.Json);
        if (json.Length > 4000) throw new ArgumentException("Cấu hình AI vượt dung lượng lưu trữ cho phép.");
        return json;
    }

    private static IntelligenceOptions Clone(IntelligenceOptions options) =>
        JsonSerializer.Deserialize<IntelligenceOptions>(JsonSerializer.Serialize(options, Intelligence.Json), Intelligence.Json)!;
    private sealed record EncryptedIntelligence(string Payload);
}

public static class IntelligenceConfigurationRegistration
{
    public static void AddRuntimeIntelligence(this IServiceCollection services, IntelligenceOptions defaults)
    {
        services.AddSingleton(new IntelligenceDefaults(defaults));
        services.AddScoped<QualityPolicies>();
        services.AddScoped(sp => sp.GetRequiredService<QualityPolicies>().Snapshot().Policy);
        services.AddScoped<AnalysisPipelinePolicies>();
        services.AddScoped(sp => sp.GetRequiredService<AnalysisPipelinePolicies>().Snapshot().Policy);
        services.AddScoped<IntelligenceConfiguration>();
        services.AddScoped<IntelligenceConfigurationService>();
        services.AddScoped(sp => sp.GetRequiredService<IntelligenceConfiguration>().Snapshot());
        services.AddSingleton(_ => new SharedQueryEmbeddingCache());
        services.AddSingleton(_ => new IntelligenceTransport());
        services.AddScoped(sp => new AiProvider(sp.GetRequiredService<IntelligenceTransport>().Client,
            sp.GetRequiredService<IntelligenceOptions>()));
        services.AddScoped<IProblemExtractor>(sp => sp.GetRequiredService<AiProvider>());
        services.AddScoped<IResearchSynthesizer>(sp => sp.GetRequiredService<AiProvider>());
        services.AddScoped<IEmbeddingProvider>(sp => new CachedQueryEmbeddingProvider(
            sp.GetRequiredService<AiProvider>(), sp.GetRequiredService<IntelligenceOptions>(),
            sp.GetRequiredService<SharedQueryEmbeddingCache>()));
    }
}

public sealed class IntelligenceTransport : IDisposable
{
    public HttpClient Client { get; } = new(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
    { Timeout = Timeout.InfiniteTimeSpan };
    public void Dispose() => Client.Dispose();
}

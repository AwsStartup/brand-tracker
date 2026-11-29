using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record FeatureCatalogSnapshot(
    FeatureCatalogDocument Document,
    int Revision,
    string Hash);

public sealed class FeatureCatalogPolicies(ProblemDbContext db)
{
    public const string Kind = "ui-feature-catalog";
    private FeatureCatalogSnapshot? cached;

    public FeatureCatalogSnapshot Snapshot()
    {
        if (cached != null) return cached;
        var row = PublishedQuery().SingleOrDefault();
        var doc = Decode(row);
        var json = JsonSerializer.Serialize(FeatureCatalog.ToStoredState(doc), Intelligence.Json);
        return cached = new(doc, row?.Revision ?? 0, row?.Hash ?? EvidencePolicies.Hash(Kind, json));
    }

    public async Task<FeatureCatalogSnapshot> ReadAsync(CancellationToken ct)
    {
        if (cached != null) return cached;
        var row = await PublishedQuery().SingleOrDefaultAsync(ct);
        var doc = Decode(row);
        var json = JsonSerializer.Serialize(FeatureCatalog.ToStoredState(doc), Intelligence.Json);
        return cached = new(doc, row?.Revision ?? 0, row?.Hash ?? EvidencePolicies.Hash(Kind, json));
    }

    public void Invalidate() => cached = null;

    public IQueryable<SystemConfigRevision> PublishedQuery() =>
        from pointer in db.Set<SystemConfigPointer>().AsNoTracking()
        join revision in db.Set<SystemConfigRevision>().AsNoTracking()
            on new { pointer.Kind, pointer.Revision } equals new { revision.Kind, revision.Revision }
        where pointer.Kind == Kind
        select revision;

    public static FeatureCatalogDocument Decode(SystemConfigRevision? revision)
    {
        if (revision == null || string.IsNullOrWhiteSpace(revision.ValuesJson))
            return FeatureCatalog.Default;
        try
        {
            var stored = JsonSerializer.Deserialize<FeatureCatalogStoredState>(revision.ValuesJson, Intelligence.Json);
            if (stored == null) return FeatureCatalog.Default;
            return FeatureCatalog.MergeWithDefaults(stored.ModePolicy, stored.Items, strictValidation: false);
        }
        catch
        {
            return FeatureCatalog.Default;
        }
    }
}

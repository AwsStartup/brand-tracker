using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record AnalysisPipelineSnapshot(AnalysisPipelinePolicy Policy, int Revision, string Hash);

public sealed class AnalysisPipelinePolicies(ProblemDbContext db)
{
    public const string Kind = "analysis-pipeline";
    private AnalysisPipelineSnapshot? cached;

    public AnalysisPipelineSnapshot Snapshot()
    {
        if (cached != null) return cached;
        var row = PublishedQuery().SingleOrDefault();
        var policy = Decode(row);
        var json = JsonSerializer.Serialize(policy, Intelligence.Json);
        return cached = new(policy, row?.Revision ?? 0, row?.Hash ?? EvidencePolicies.Hash(Kind, json));
    }

    public async Task<AnalysisPipelineSnapshot> ReadAsync(CancellationToken ct)
    {
        if (cached != null) return cached;
        var row = await PublishedQuery().SingleOrDefaultAsync(ct);
        var policy = Decode(row);
        var json = JsonSerializer.Serialize(policy, Intelligence.Json);
        return cached = new(policy, row?.Revision ?? 0, row?.Hash ?? EvidencePolicies.Hash(Kind, json));
    }

    public IQueryable<SystemConfigRevision> PublishedQuery() =>
        from pointer in db.Set<SystemConfigPointer>().AsNoTracking()
        join revision in db.Set<SystemConfigRevision>().AsNoTracking()
            on new { pointer.Kind, pointer.Revision } equals new { revision.Kind, revision.Revision }
        where pointer.Kind == Kind
        select revision;

    public static AnalysisPipelinePolicy Decode(SystemConfigRevision? revision)
    {
        if (revision == null || string.IsNullOrWhiteSpace(revision.ValuesJson))
            return AnalysisPipelinePolicy.Default;
        try
        {
            var parsed = JsonSerializer.Deserialize<AnalysisPipelinePolicy>(revision.ValuesJson, Intelligence.Json);
            if (parsed == null) return AnalysisPipelinePolicy.Default;
            parsed.Validate();
            return parsed;
        }
        catch
        {
            return AnalysisPipelinePolicy.Default;
        }
    }
}

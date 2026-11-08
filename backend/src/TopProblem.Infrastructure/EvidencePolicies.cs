using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Read per operation, never a singleton cache: a published pointer is effective for the next operation.
public sealed class EvidencePolicies(ProblemDbContext db)
{
    public static string Hash(string kind, string values) => Intelligence.Hash("evidence-policy-v1:" + kind + ":" + values);
    public async Task<EffectiveEvidencePolicy> Read(CancellationToken ct)
    {
        var rows = await (from p in db.Set<SystemConfigPointer>().AsNoTracking()
                          join r in db.Set<SystemConfigRevision>().AsNoTracking() on new { p.Kind, p.Revision } equals new { r.Kind, r.Revision }
                          select r).ToArrayAsync(ct);
        var graph = rows.SingleOrDefault(r => r.Kind == "graph"); var review = rows.SingleOrDefault(r => r.Kind == "review");
        var g = graph == null ? new GraphPolicy() : JsonSerializer.Deserialize<GraphPolicy>(graph.ValuesJson, Intelligence.Json)!;
        var f = review == null ? new ReviewPolicy() : JsonSerializer.Deserialize<ReviewPolicy>(review.ValuesJson, Intelligence.Json)!;
        return new(g, f, graph?.Hash ?? Hash("graph", JsonSerializer.Serialize(g, Intelligence.Json)),
            review?.Hash ?? Hash("review", JsonSerializer.Serialize(f, Intelligence.Json)));
    }
}

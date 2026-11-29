using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record QualityPolicySnapshot(int Revision, CommentQualityPolicy Policy);

// Captured once per operation scope, including the policy retained by each assessment report.
public sealed class QualityPolicies(ProblemDbContext db)
{
    private QualityPolicySnapshot? snapshot;
    public QualityPolicySnapshot Snapshot() => snapshot ??= Decode(Published().SingleOrDefault());
    public Task<SystemConfigRevision?> PublishedAsync(CancellationToken ct) => Published().SingleOrDefaultAsync(ct);
    private IQueryable<SystemConfigRevision> Published() =>
        from pointer in db.Set<SystemConfigPointer>().AsNoTracking()
        join revision in db.Set<SystemConfigRevision>().AsNoTracking()
            on new { pointer.Kind, pointer.Revision } equals new { revision.Kind, revision.Revision }
        where pointer.Kind == "quality"
        select revision;
    public static QualityPolicySnapshot Decode(SystemConfigRevision? revision)
    {
        var policy = revision == null ? new CommentQualityPolicy() : JsonSerializer.Deserialize<CommentQualityPolicy>(revision.ValuesJson, Intelligence.Json)
            ?? throw new InvalidOperationException("Quality policy missing.");
        policy.Validate();
        return new(revision?.Revision ?? 0, policy);
    }
}

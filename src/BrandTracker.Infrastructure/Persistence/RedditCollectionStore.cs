using System.Text.Json;
using BrandTracker.Application;
using BrandTracker.Domain;
using BrandTracker.Infrastructure.Jobs;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;

namespace BrandTracker.Infrastructure.Persistence;

public sealed class RedditCollectionStore(NpgsqlDataSource source) : IRedditCollectionStore
{
    public const string JobKind = "reddit.thread.v1";
    public BrandTrackerDbContext CreateDb() => new(new DbContextOptionsBuilder<BrandTrackerDbContext>().UseNpgsql(source).Options);
    public static string Json<T>(T value) => JsonSerializer.Serialize(value, IngestionContract.JsonOptions);
    public static T Parse<T>(string value) => JsonSerializer.Deserialize<T>(value, IngestionContract.JsonOptions)
        ?? throw new InvalidOperationException("Invalid persisted payload.");

    public async Task<Guid> SubmitAsync(ProcessingScope scope, string url, ThreadLimits limits, CancellationToken cancellationToken)
    {
        scope.Validate(); limits.Validate();
        var post = RedditPostUrl.Parse(url);
        await using var db = CreateDb();
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var job = await new PostgresJobQueue(source).EnqueueAsync(scope, JobKind, scope.RunId.ToString(),
            Json(new { runId = scope.RunId, postId = post.PostId, limits }), cancellationToken,
            (NpgsqlConnection)db.Database.GetDbConnection(), (NpgsqlTransaction)transaction.GetDbTransaction());
        if (!await db.RedditRuns.AnyAsync(r => r.TenantId == scope.TenantId && r.BrandId == scope.BrandId && r.Id == scope.RunId, cancellationToken))
        {
            db.RedditRuns.Add(new() { Id = scope.RunId, TenantId = scope.TenantId, BrandId = scope.BrandId, JobId = job,
                Url = post.CanonicalUrl, PostId = post.PostId, Limits = Json(limits), Checkpoint = Json(ThreadCheckpoint.Empty),
                CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
            await db.SaveChangesAsync(cancellationToken);
        }
        await transaction.CommitAsync(cancellationToken);
        return scope.RunId;
    }

    public async Task<CollectionRunView[]> ListAsync(Guid tenantId, Guid brandId, CancellationToken cancellationToken)
    {
        await using var db = CreateDb();
        var runs = await db.RedditRuns.AsNoTracking().Where(r => r.TenantId == tenantId && r.BrandId == brandId)
            .OrderByDescending(r => r.CreatedAt).Take(50).ToArrayAsync(cancellationToken);
        var result = new List<CollectionRunView>();
        foreach (var run in runs) result.Add(await ViewAsync(db, run, cancellationToken));
        return result.ToArray();
    }

    public async Task<CollectionRunData?> ReadAsync(Guid tenantId, Guid brandId, Guid runId, CancellationToken cancellationToken)
    {
        await using var db = CreateDb();
        var run = await db.RedditRuns.AsNoTracking().SingleOrDefaultAsync(r => r.TenantId == tenantId && r.BrandId == brandId && r.Id == runId, cancellationToken);
        if (run is null) return null;
        var rows = await db.RedditDocuments.AsNoTracking().Where(d => d.TenantId == tenantId && d.BrandId == brandId && d.RunId == runId)
            .OrderBy(d => d.ExternalId).ToArrayAsync(cancellationToken);
        var documents = rows.Select(d => Parse<SourceDocument>(d.Document)).ToArray();
        var ids = documents.Select(d => d.ExternalId).ToHashSet();
        documents = documents.Select(d => d with { ContextMissing = d.ParentExternalId is { } parent && !ids.Contains(parent) }).ToArray();
        return new(await ViewAsync(db, run, cancellationToken), documents);
    }

    private static async Task<CollectionRunView> ViewAsync(BrandTrackerDbContext db, RedditCollectionRun run, CancellationToken ct)
    {
        var job = await db.Jobs.AsNoTracking().SingleAsync(j => j.Id == run.JobId && j.TenantId == run.TenantId && j.BrandId == run.BrandId, ct);
        var groups = await db.RedditDocuments.Where(d => d.TenantId == run.TenantId && d.BrandId == run.BrandId && d.RunId == run.Id)
            .GroupBy(d => new { d.Kind, d.Origin }).Select(g => new { g.Key.Kind, g.Key.Origin, Count = g.Count() }).ToArrayAsync(ct);
        return new(run.Id, run.Url, run.PostId, job.Status == "dead" ? run.Status == "blocked" ? "blocked" : "failed" : job.Status == "running" ? "running" : run.Status,
            job.Status == "dead" ? job.ErrorCode : run.StopReason, groups.Sum(g => g.Count),
            groups.Where(g => g.Kind == "Post").Sum(g => g.Count), groups.Where(g => g.Kind == "Comment").Sum(g => g.Count),
            groups.Where(g => g.Kind == "Reply").Sum(g => g.Count), Parse<ThreadCheckpoint>(run.Checkpoint).Requests, run.CreatedAt,
            groups.Length == 0 ? "NoData" : string.Join(',', groups.Select(g => g.Origin).Distinct()));
    }

    public async Task<RedditCollectionRun?> LoadAsync(JobLease lease, CancellationToken ct)
    {
        await using var db = CreateDb();
        return await db.RedditRuns.AsNoTracking().SingleOrDefaultAsync(r => r.JobId == lease.Id && r.TenantId == lease.TenantId && r.BrandId == lease.BrandId, ct);
    }

    // Lock the job before any document or checkpoint write. Expired/stale owners cannot commit.
    public async Task<bool> SaveAsync(JobLease lease, ThreadBatch batch, CancellationToken ct)
    {
        await using var db = CreateDb();
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var jobs = await db.Jobs.FromSqlInterpolated($"SELECT * FROM jobs WHERE \"Id\"={lease.Id} AND \"TenantId\"={lease.TenantId} AND \"BrandId\"={lease.BrandId} AND \"LeaseToken\"={lease.Token} AND \"Status\"='running' AND \"LeaseExpiresAt\">clock_timestamp() FOR UPDATE").ToListAsync(ct);
        if (jobs.Count != 1) return false;
        var run = await db.RedditRuns.SingleAsync(r => r.JobId == lease.Id && r.TenantId == lease.TenantId && r.BrandId == lease.BrandId, ct);
        var previous = Parse<ThreadCheckpoint>(run.Checkpoint);
        if (batch.Checkpoint.Version != previous.Version || batch.Checkpoint.Requests < previous.Requests) throw new InvalidOperationException("Checkpoint regression.");
        foreach (var document in batch.Documents)
        {
            if (document.Platform != "reddit" || document.RootPostId != "t3_" + run.PostId) throw new InvalidOperationException("Document scope mismatch.");
            var row = await db.RedditDocuments.FindAsync([run.TenantId, run.BrandId, run.Id, document.ExternalId], ct);
            if (row is null)
            {
                row = new() { TenantId = run.TenantId, BrandId = run.BrandId, RunId = run.Id, ExternalId = document.ExternalId };
                db.RedditDocuments.Add(row);
            }
            row.RootPostId = document.RootPostId; row.ParentExternalId = document.ParentExternalId;
            row.Kind = document.Kind.ToString(); row.Origin = document.Provenance.Origin.ToString(); row.Document = Json(document);
        }
        run.Checkpoint = Json(batch.Checkpoint); run.UpdatedAt = DateTimeOffset.UtcNow;
        run.Status = batch.Finished ? batch.StopReason == "Exhausted" ? "complete" : "partial" : "running";
        run.StopReason = batch.StopReason;
        if (batch.Finished)
        {
            var job = jobs[0]; job.Status = "succeeded"; job.LeaseToken = null; job.LeaseExpiresAt = null; job.ErrorCode = null;
            db.JobReceipts.Add(new() { JobId = job.Id, TenantId = job.TenantId, BrandId = job.BrandId, Result = Json(new { runId = run.Id, run.Status, run.StopReason }) });
        }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return true;
    }

    public async Task<bool> StopAsync(JobLease lease, string code, bool retry, TimeSpan delay, CancellationToken ct)
    {
        await using var db = CreateDb();
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var jobs = await db.Jobs.FromSqlInterpolated($"SELECT * FROM jobs WHERE \"Id\"={lease.Id} AND \"TenantId\"={lease.TenantId} AND \"BrandId\"={lease.BrandId} AND \"LeaseToken\"={lease.Token} AND \"Status\"='running' AND \"LeaseExpiresAt\">clock_timestamp() FOR UPDATE").ToListAsync(ct);
        if (jobs.Count != 1) return false;
        var job = jobs[0];
        var run = await db.RedditRuns.SingleAsync(r => r.JobId == lease.Id && r.TenantId == lease.TenantId && r.BrandId == lease.BrandId, ct);
        var again = retry && lease.Attempt < PostgresJobQueue.MaxAttempts;
        run.Status = again ? "waiting" : code == "AccessDenied" ? "blocked" : "failed";
        run.StopReason = code; run.UpdatedAt = DateTimeOffset.UtcNow;
        job.Status = again ? "queued" : "dead"; job.ErrorCode = code;
        job.NextAttemptAt = DateTimeOffset.UtcNow + TimeSpan.FromSeconds(Math.Clamp(delay.TotalSeconds, 1, 86400));
        job.LeaseToken = null; job.LeaseExpiresAt = null;
        await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct); return true;
    }
}

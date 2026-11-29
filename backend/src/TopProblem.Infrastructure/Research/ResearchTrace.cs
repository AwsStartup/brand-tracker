using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class ResearchTraceRow
{
    public Guid RunId { get; set; }
    public string PayloadJson { get; set; } = "{}";
    public DateTime UpdatedUtc { get; set; }
}

public sealed record TracePost(string Id, int Version, string Hash, int? LexicalRank, int? MentionRank,
    int? LocalRank, double FusionScore, int? FusionRank, int? CatalogRank, string Decision);
public sealed record TraceSeed(string Id, string PostId, int Version, string Hash, int Rank, string[] Paths);
public sealed record TraceQuality(int Specificity, int Experience, int Reasoning, int Actionability,
    string BranchId, int ReplyCount, int DuplicateCount, long? EngagementCount, double? EngagementPercentile,
    string[] Reasons, string Method);
public sealed record TraceComment(string Id, string PostId, int Version, string Hash, int Priority,
    string[] Roles, bool ContextComplete, int? SelectionRank, string Decision, TraceQuality? Quality = null);
public sealed record TracePacked(string Id, string PostId, int Version, string Hash, string Field,
    int Characters, bool Truncated, string Role);
public sealed record ResearchTraceData(int SchemaVersion, string Method, string Stage, DateTime CapturedUtc,
    ResearchRetrievalInfo Retrieval, int AvailablePosts, TracePost[] Posts, TraceSeed[] Seeds,
    TraceComment[] Comments, TracePacked[] Packed, int AvailableComments = 0, bool PoolLimited = false,
    string Scope = "bounded-candidates-not-entire-corpus-not-relevance-labels", int RecheckedExcludedPosts = 0,
    string CommentMethod = CommentQuality.Version, string AnswerMethod = ResearchAnswers.Version, TraceSeed[]? CatalogExamples = null);

public static class ResearchTrace
{
    public const string Method = "retrieval-trace-v1";
    public const int MaxBytes = 8_000_000;
    public static void Configure(ModelBuilder builder)
    {
        var row = builder.Entity<ResearchTraceRow>();
        row.HasKey(x => x.RunId);
        row.HasOne<ResearchAnswerRun>().WithOne().HasForeignKey<ResearchTraceRow>(x => x.RunId).OnDelete(DeleteBehavior.Restrict);
    }

    public static async Task SaveAsync(ProblemDbContext db, Guid runId, ResearchTraceData data, CancellationToken ct)
    {
        if (data.Posts.Length > 240 || data.Seeds.Length > 144 || data.Comments.Length > 9000 || data.Packed.Length > 1000 || data.CatalogExamples?.Length > 96)
            throw new AnalysisException("ResearchTraceLimit");
        var bytes = JsonSerializer.SerializeToUtf8Bytes(data, Intelligence.Json);
        if (bytes.Length > MaxBytes) throw new AnalysisException("ResearchTraceLimit");
        var json = System.Text.Encoding.UTF8.GetString(bytes);
        var now = DateTime.UtcNow;
        var changed = await db.Set<ResearchTraceRow>().Where(x => x.RunId == runId)
            .ExecuteUpdateAsync(p => p.SetProperty(x => x.PayloadJson, json).SetProperty(x => x.UpdatedUtc, now), ct);
        if (changed == 0)
        {
            var row = new ResearchTraceRow { RunId = runId, PayloadJson = json, UpdatedUtc = now };
            db.Add(row);
            await db.SaveChangesAsync(ct);
            db.Entry(row).State = EntityState.Detached;
        }
    }
}

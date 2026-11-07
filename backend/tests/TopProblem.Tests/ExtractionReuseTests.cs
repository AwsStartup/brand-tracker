using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ExtractionReuseTests
{
    private static Content Post() => new() { Id = "hackernews:p", PostId = "hackernews:p", ExternalId = "p", Source = "hackernews", Kind = "Post",
        Title = "Kinh nghiệm vận hành cửa hàng", Body = "Tôi mất hai giờ mỗi ngày để đối soát đơn hàng thủ công.", ExpiresUtc = DateTime.MaxValue,
        CreatedUtc = new(2026, 10, 1, 0, 0, 0, DateTimeKind.Utc) };
    private static Content Comment(string id, string? parent = null) => new() { Id = "hackernews:" + id, ExternalId = id, PostId = "hackernews:p",
        ParentId = parent ?? "hackernews:p", Source = "hackernews", Kind = "Comment", Author = "person-" + id,
        Body = "Tôi mất ba giờ mỗi tuần vì phải nhập lại các đơn hàng vào sổ.", ExpiresUtc = DateTime.MaxValue, CreatedUtc = Post().CreatedUtc };
    private static async Task Seed(ProblemDbContext db)
    { db.Contents.AddRange(Post(), Comment("a"), Comment("b"), Comment("child", "hackernews:a")); await db.SaveChangesAsync(); db.ChangeTracker.Clear(); }
    private static async Task<AnalysisRun> Analyze(ProblemDbContext db, Model model, IntelligenceOptions? options = null)
    {
        var service = new ThreadIntelligence(db, options ?? IntelligenceTests.Options(), model, model);
        var run = await service.SubmitAsync(Post().Id, new(100), Guid.NewGuid().ToString(), default);
        await service.RunAsync(run.Id, default);
        return await db.AnalysisRuns.AsNoTracking().SingleAsync(r => r.Id == run.Id);
    }
    private static async Task Save(ProblemDbContext db, Content row)
    { db.ChangeTracker.Clear(); await using var tx = await db.Database.BeginTransactionAsync(); await new ContentStore(db).UpsertAsync(row, default); await db.SaveChangesAsync(); await tx.CommitAsync(); db.ChangeTracker.Clear(); }

    [SqlFact] public async Task NewReplyReusesOldUnitsAndVectorsAcrossDbContexts()
    {
        await using var f = await SqlTestDb.CreateAsync(); await Seed(f.Db); var first = new Model(); var initial = await Analyze(f.Db, first);
        Assert.True(initial.Processed > 0); Assert.Equal(initial.Processed, first.Calls);
        Assert.Equal(initial.Processed, await f.Db.Set<ExtractionCache>().CountAsync());
        await Save(f.Db, Comment("new", "hackernews:a"));
        Assert.Empty(await f.Db.ProblemMentions.ToArrayAsync()); // Whole-thread presentation remains invalidated.
        await using var restarted = new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
        var second = new Model(); var next = await Analyze(restarted, second);
        Assert.Equal(initial.Processed, next.Reused); Assert.Equal(1, second.Calls); Assert.Equal(1, second.Embeddings);
        Assert.Equal(1, next.ProviderCalls); Assert.Equal(1, next.EmbeddingCalls); Assert.Equal(next.Processed, next.Reused + 1);
        Assert.Equal(10, next.InputTokens); Assert.Equal("Complete", next.State);
        Assert.Equal(next.Processed, await restarted.ProblemMentions.CountAsync());
    }

    [SqlFact] public async Task EditingParentDropsOnlyDependentCacheWhilePostEditDropsAll()
    {
        await using var f = await SqlTestDb.CreateAsync(); await Seed(f.Db); await Analyze(f.Db, new());
        var a = Comment("a"); a.Body += " Đã thay đổi cách đối soát."; await Save(f.Db, a);
        Assert.DoesNotContain(await f.Db.Set<ExtractionCache>().ToArrayAsync(), c => c.AnchorId is "hackernews:a" or "hackernews:child");
        Assert.Contains(await f.Db.Set<ExtractionCache>().ToArrayAsync(), c => c.AnchorId == "hackernews:b");
        var model = new Model(); var next = await Analyze(f.Db, model);
        Assert.Equal(2, model.Calls); Assert.Equal(next.Processed - 2, next.Reused);
        var post = Post(); post.Body += " Ngữ cảnh bài thay đổi."; await Save(f.Db, post);
        Assert.Empty(await f.Db.Set<ExtractionCache>().ToArrayAsync()); Assert.Empty(await f.Db.Set<ExtractionCacheDependency>().ToArrayAsync());
    }

    [SqlFact] public async Task MetricsKeepCacheButModelRevisionForcesFreshExtraction()
    {
        await using var f = await SqlTestDb.CreateAsync(); await Seed(f.Db); var first = await Analyze(f.Db, new());
        var a = Comment("a"); a.Score = 99; a.RawJson = "{\"likes\":99}"; await Save(f.Db, a);
        var model = new Model(); var second = await Analyze(f.Db, model);
        Assert.Equal(0, model.Calls); Assert.Equal(first.Processed, second.Reused);
        var options = IntelligenceTests.Options(); options.Extraction.Revision = "next";
        var changed = new Model(); var third = await Analyze(f.Db, changed, options);
        Assert.Equal(0, third.Reused); Assert.Equal(third.Processed, changed.Calls);
    }

    [SqlFact] public async Task SuppressionAndExpiryRemoveCopiedTextAndDescendantCache()
    {
        await using var f = await SqlTestDb.CreateAsync(); await Seed(f.Db); await Analyze(f.Db, new());
        await new ContentStore(f.Db).SuppressAsync("hackernews:a", default);
        Assert.DoesNotContain(await f.Db.Set<ExtractionCache>().ToArrayAsync(), c => c.AnchorId is "hackernews:a" or "hackernews:child");
        Assert.False(await f.Db.Set<ExtractionCacheDependency>().AnyAsync(d => d.ContentId == "hackernews:a"));
        await f.Db.Contents.Where(c => c.Id == "hackernews:b").ExecuteUpdateAsync(p => p.SetProperty(c => c.ExpiresUtc, DateTime.UtcNow.AddSeconds(-1)));
        await new ContentStore(f.Db).PurgeExpiredAsync(default);
        Assert.False(await f.Db.Set<ExtractionCache>().AnyAsync(c => c.AnchorId == "hackernews:b"));
    }

    [SqlFact] public async Task InvalidEvidenceIncompleteContextAndEmbeddingFailureAreNotCached()
    {
        await using var f = await SqlTestDb.CreateAsync(); await Seed(f.Db);
        var invalid = new Model { Invalid = true }; await Analyze(f.Db, invalid);
        Assert.Empty(await f.Db.Set<ExtractionCache>().ToArrayAsync());
        var failure = new Model { EmbeddingFailure = true }; await Analyze(f.Db, failure);
        Assert.Empty(await f.Db.Set<ExtractionCache>().ToArrayAsync());
        await Save(f.Db, Comment("orphan", "hackernews:missing")); await Analyze(f.Db, new());
        Assert.False(await f.Db.Set<ExtractionCache>().AnyAsync(c => c.AnchorId == "hackernews:orphan"));
        Assert.True(await f.Db.Set<ExtractionCache>().AnyAsync());
    }

    [SqlFact] public async Task NegativeResultIsReusedAndCorruptPayloadCannotPublishQuotes()
    {
        await using var f = await SqlTestDb.CreateAsync(); await Seed(f.Db); var first = await Analyze(f.Db, new Model { Empty = true });
        var next = new Model(); var second = await Analyze(f.Db, next);
        Assert.Equal(first.Processed, second.Reused); Assert.Equal(0, next.Calls); Assert.Empty(await f.Db.ProblemMentions.ToArrayAsync());
        await f.Db.Set<ExtractionCache>().ExecuteUpdateAsync(p => p.SetProperty(c => c.PayloadJson, "{broken"));
        var fallback = new Model(); var third = await Analyze(f.Db, fallback);
        Assert.Equal(0, third.Reused); Assert.Equal(third.Processed, fallback.Calls);
        var repaired = new Model(); var fourth = await Analyze(f.Db, repaired);
        Assert.Equal(third.Processed, fourth.Reused); Assert.Equal(0, repaired.Calls);
    }

    [SqlFact] public async Task CacheReadRechecksCurrentSourceEvenWithOldInMemoryContext()
    {
        await using var f = await SqlTestDb.CreateAsync(); await Seed(f.Db); var run = await Analyze(f.Db, new());
        var rows = await f.Db.Contents.AsNoTracking().ToDictionaryAsync(c => c.Id);
        var context = Intelligence.Context(rows["hackernews:a"], rows[Post().Id], rows, DateTime.UtcNow, 12000);
        Assert.NotNull(await ExtractionReuse.ReadAsync(f.Db, run, context, default));
        await f.Db.Contents.Where(c => c.Id == Post().Id).ExecuteUpdateAsync(p => p.SetProperty(c => c.Body, "Changed outside the normal content store."));
        Assert.Null(await ExtractionReuse.ReadAsync(f.Db, run, context, default));
    }

    [SqlFact] public async Task MutationDuringProviderCannotStoreCacheAndCancelledRunNeverUsesCache()
    {
        await using var f = await SqlTestDb.CreateAsync(); await Seed(f.Db);
        var race = new Model { Before = () => new ContentStore(f.Db).SuppressAsync(Post().Id, default) };
        await Analyze(f.Db, race); Assert.Empty(await f.Db.Set<ExtractionCache>().ToArrayAsync());
        // A different isolated corpus with a valid cache for cancellation recovery.
        await using var other = await SqlTestDb.CreateAsync(); await Seed(other.Db); await Analyze(other.Db, new());
        var model = new Model(); var service = new ThreadIntelligence(other.Db, IntelligenceTests.Options(), model, model);
        var run = await service.SubmitAsync(Post().Id, new(100), "cancel-cache", default);
        await other.Db.AnalysisRuns.Where(r => r.Id == run.Id).ExecuteUpdateAsync(p => p.SetProperty(r => r.CancelRequested, true));
        await service.RunAsync(run.Id, default);
        var stopped = await other.Db.AnalysisRuns.AsNoTracking().SingleAsync(r => r.Id == run.Id);
        Assert.Equal("Cancelled", stopped.State); Assert.Equal(0, stopped.Reused); Assert.Equal(0, model.Calls);
    }

    private sealed class Model : IProblemExtractor, IEmbeddingProvider
    {
        public int Calls, Embeddings; public bool Invalid, Empty, EmbeddingFailure; public Func<Task>? Before;
        public async Task<ExtractionResponse> ExtractAsync(ConversationContext context, CancellationToken token)
        {
            Calls++; if (Before != null) await Before(); if (Empty) return new(new([]), 10, 5);
            var anchor = context.Parts.Single(p => p.Id == context.AnchorId);
            return new(new([new("Nhập đơn thủ công", "Workflow", null, null, null, "ReportsProblem", "Unknown", null,
                [new(anchor.Id, "body", Invalid ? "Fabricated quote" : anchor.Body!)], [])]), 10, 5);
        }
        public Task<float[]> EmbedAsync(string text, bool query, CancellationToken token)
        { Embeddings++; return EmbeddingFailure ? Task.FromException<float[]>(new AnalysisException("AiHttp429")) : Task.FromResult(new float[] { 1, 0 }); }
    }
}

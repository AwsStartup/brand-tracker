using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class SourceRefreshTests
{
    private const string PostId = "youtube:v_jNQXAC9IVRw";

    [SqlFact]
    public async Task FullStorageStillRefreshesPostAndReplyAcrossPagesAndRecordsHistory()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        await SeedAsync(db);
        var source = new RefreshSource(new SourcePage([Item("post", 20)], "comments"),
            new([Item("parent", 30), Item("reply", 40)], null));
        var run = await RunAsync(db, source);
        Assert.Equal("Complete", run.State);
        Assert.Equal(2, run.RequestCount);
        Assert.Equal(2, run.ObservedComments);
        db.ChangeTracker.Clear();
        var rows = await db.Contents.ToListAsync();
        Assert.Equal(3, rows.Count);
        Assert.Equal(40, Engagement.From(rows.Single(c => c.Id == "youtube:c_reply"))!.Metrics["likes"].Count);
        Assert.Equal("youtube:c_parent", rows.Single(c => c.Id == "youtube:c_reply").ParentId);
        Assert.Equal(20, Engagement.From(rows.Single(c => c.Id == PostId))!.Metrics["likes"].Count);
        Assert.Equal(6, await db.MetricSnapshots.CountAsync());
        var reader = await new ConversationReader(db).ReadAsync(PostId, 0, 50, null, default);
        Assert.Equal(40, reader!.Comments.Single(c => c.Comment.Id == "youtube:c_reply").Comment.Engagement!.Metrics["likes"].Count);
    }

    [SqlFact]
    public async Task OverflowRefreshesKnownRowsEvenAfterNewRowsAndKeepsResumeCursor()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        await SeedAsync(db);
        var source = new RefreshSource(new SourcePage([Item("post", 20)], "comments"),
            new([Item("new", 10), Item("reply", 40), Item("parent", 30)], "next"));
        var run = await RunAsync(db, source);
        Assert.Equal("Partial", run.State);
        Assert.Equal("CommentBudget", run.ErrorCode);
        Assert.Equal("comments", run.CursorJson);
        Assert.NotEqual("[]", run.PendingJson);
        Assert.Equal(3, await db.Contents.CountAsync());
        Assert.Equal(40, (await db.Contents.SingleAsync(c => c.Id == "youtube:c_reply")).Score);
        Assert.False(await db.Contents.AnyAsync(c => c.Id == "youtube:c_new"));

        // Increasing the cap resumes the partly consumed page rather than skipping its new row.
        run.State = "Queued";
        run.MaxComments = 3;
        await db.SaveChangesAsync();
        var resume = new RefreshSource(new SourcePage([Item("new", 11), Item("reply", 41)], null));
        await new SourceCollector(db, new(db), [resume], NullLogger<SourceCollector>.Instance).CollectAsync(run.Id, default);
        Assert.Equal("comments", Assert.Single(resume.Cursors));
        Assert.Equal("Complete", run.State);
        Assert.Equal(4, await db.Contents.CountAsync());
        Assert.Equal(3, run.RequestCount);
    }

    [SqlFact]
    public async Task RefreshStopsAtRequestBudgetAndKeepsNextPage()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        await SeedAsync(db);
        var source = new RefreshSource(new SourcePage([Item("post", 20)], "comments"), new([Item("reply", 40)], null));
        var run = await RunAsync(db, source, maxRequests: 1);
        Assert.Equal("Partial", run.State);
        Assert.Equal("RequestBudget", run.ErrorCode);
        Assert.Equal("comments", run.CursorJson);
        Assert.Equal(1, run.RequestCount);
        Assert.Single(source.Cursors);
        Assert.Equal(4, await db.MetricSnapshots.CountAsync());
        Assert.Equal(1, (await db.Contents.SingleAsync(c => c.Id == "youtube:c_reply")).Score);
    }

    [SqlFact]
    public async Task CancelledRefreshDoesNotFetchOrWriteAnObservation()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        await SeedAsync(db);
        var source = new RefreshSource(new SourcePage([Item("post", 20)], null));
        var run = await RunAsync(db, source, cancelled: true);
        Assert.Equal("Cancelled", run.State);
        Assert.Empty(source.Cursors);
        Assert.Equal(3, await db.MetricSnapshots.CountAsync());
    }

    [SqlFact]
    public async Task RefreshStillRequiresMatchingInitialPost()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        await SeedAsync(db);
        var source = new RefreshSource(new SourcePage([Item("reply", 40)], null));
        var run = await RunAsync(db, source);
        Assert.Equal("Failed", run.State);
        Assert.Equal("SourcePostMissing", run.ErrorCode);
        Assert.Equal(3, await db.MetricSnapshots.CountAsync());
    }

    [SqlFact]
    public async Task RefreshAtCapPreservesSuppressionAndSourceCoverageWarning()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        await SeedAsync(db);
        await new ContentStore(db).SuppressAsync("youtube:c_reply", default);
        db.ChangeTracker.Clear();
        var source = new RefreshSource(new SourcePage([Item("post", 20), Item("reply", 40)], "pending", "RepliesUnverified"));
        var run = await RunAsync(db, source);
        Assert.Equal("Partial", run.State);
        Assert.Equal("RepliesUnverified", run.ErrorCode);
        Assert.Equal("pending", run.CursorJson);
        var reply = await db.Contents.SingleAsync(c => c.Id == "youtube:c_reply");
        Assert.Equal("Suppressed", reply.Availability);
        Assert.Null(reply.Body);
        Assert.False(await db.MetricSnapshots.AnyAsync(c => c.ContentId == reply.Id));
    }

    private static async Task SeedAsync(ProblemDbContext db)
    {
        var store = new ContentStore(db);
        foreach (var id in new[] { "post", "parent", "reply" }) await store.UpsertAsync(Item(id, 1), default);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
    }

    private static async Task<CrawlRun> RunAsync(ProblemDbContext db, RefreshSource source, int maxRequests = 4, bool cancelled = false)
    {
        var run = new CrawlRun { Source = "youtube", PostExternalId = "jNQXAC9IVRw", IdempotencyKey = Guid.NewGuid().ToString(),
            RequestHash = "refresh", MaxComments = 2, MaxRequests = maxRequests, CancelRequested = cancelled };
        db.CrawlRuns.Add(run);
        await db.SaveChangesAsync();
        await new SourceCollector(db, new(db), [source], NullLogger<SourceCollector>.Instance).CollectAsync(run.Id, default);
        return run;
    }

    private static Content Item(string id, int likes)
    {
        var now = DateTime.UtcNow;
        var content = new Content { Source = "youtube", Id = id == "post" ? PostId : "youtube:c_" + id,
            ExternalId = id == "post" ? "v_jNQXAC9IVRw" : "c_" + id, PostId = PostId, Kind = id == "post" ? "Post" : "Comment",
            ParentId = id == "post" ? null : id == "reply" ? "youtube:c_parent" : PostId,
            Body = "Original " + id, Score = likes, RetrievedUtc = now, ExpiresUtc = now.AddHours(1), ContentHash = id };
        Engagement.Capture(content, JsonSerializer.SerializeToElement(new { likeCount = likes }));
        return content;
    }

    private sealed class RefreshSource(params SourcePage[] pages) : IConversationSource
    {
        public string Name => "youtube";
        public List<string?> Cursors { get; } = [];
        public Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token)
        {
            budget.Take();
            Cursors.Add(cursor);
            return Task.FromResult(pages[Cursors.Count - 1]);
        }
    }
}

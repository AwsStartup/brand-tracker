using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ThreadRefreshTests
{
    private static Content Row(string id, string? parent = null, int score = 1) => new()
    {
        Id = id, Source = "hackernews", ExternalId = id.Split(':')[1], PostId = "hackernews:t3_101",
        Kind = parent == null ? "Post" : "Comment", ParentId = parent, Body = "Nội dung " + id,
        Score = score, RetrievedUtc = DateTime.UtcNow, ExpiresUtc = DateTime.MaxValue
    };
    private static async Task Seed(ProblemDbContext db)
    {
        db.Contents.AddRange(Row("hackernews:t3_101"), Row("hackernews:201", "hackernews:t3_101"), Row("hackernews:203", "hackernews:t3_101"));
        await db.SaveChangesAsync();
    }
    private sealed class Feed : IConversationSource
    {
        public string Name => "hackernews";
        public List<string?> Cursors = [];
        public Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken ct)
        {
            budget.Take(); Cursors.Add(cursor);
            return Task.FromResult(new SourcePage([Row("hackernews:t3_101"), Row("hackernews:201", "hackernews:t3_101", 9), Row("hackernews:202", "hackernews:201")], null));
        }
    }

    [SqlFact] public async Task FreshScanAddsReplyUpdatesScoreAndKeepsMissingOldCommentsWithoutAi()
    {
        await using var f = await SqlTestDb.CreateAsync(); var db = f.Db; await Seed(db);
        db.CrawlRuns.Add(new() { Source="hackernews", PostExternalId="101", State="Partial", IdempotencyKey="old", InitialFetched=true, CursorJson="old-cursor", RequestCount=40 });
        await db.SaveChangesAsync();
        var result = await new ThreadRefresh(db, new(), new()).SubmitAsync("hackernews:t3_101", new("new", 1, 4), default);
        Assert.Equal(3, result.MaxComments); Assert.Equal(4, result.MaxRequests);
        var run = await db.CrawlRuns.SingleAsync(r => r.Id == result.Id);
        Assert.False(run.InitialFetched); Assert.Null(run.CursorJson); Assert.Equal(0, run.RequestCount);
        var feed = new Feed();
        await new SourceCollector(db, new ContentStore(db, new()), [feed], NullLogger<SourceCollector>.Instance).CollectAsync(result.Id, default);
        db.ChangeTracker.Clear(); Assert.Null(Assert.Single(feed.Cursors));
        Assert.Equal(4, await db.Contents.CountAsync());
        Assert.Equal("hackernews:201", (await db.Contents.SingleAsync(c => c.Id == "hackernews:202")).ParentId);
        Assert.Equal(9, (await db.Contents.SingleAsync(c => c.Id == "hackernews:201")).Score);
        Assert.Equal("Available", (await db.Contents.SingleAsync(c => c.Id == "hackernews:203")).Availability);
        Assert.Equal("Complete", (await db.CrawlRuns.SingleAsync(r => r.Id == result.Id)).State);
        Assert.Empty(await db.AnalysisRuns.ToArrayAsync()); Assert.Empty(await db.ResearchAnswerRuns.ToArrayAsync());
        Assert.All(await db.Contents.ToArrayAsync(), c => Assert.Equal(DateTime.MaxValue, c.ExpiresUtc));
    }

    [SqlFact] public async Task RetryReplaysSameReceiptEvenAfterStoredCountChangesAndRejectsActiveDuplicate()
    {
        await using var f = await SqlTestDb.CreateAsync(); var db = f.Db; await Seed(db);
        var service = new ThreadRefresh(db, new(), new()); var request = new ThreadRefreshRequest("retry", 2, 5);
        var first = await service.SubmitAsync("hackernews:t3_101", request, default);
        db.Contents.Add(Row("hackernews:202", "hackernews:201")); await db.SaveChangesAsync();
        var replay = await service.SubmitAsync("hackernews:t3_101", request, default);
        Assert.True(replay.Replayed); Assert.Equal(first.Id, replay.Id); Assert.Equal(first.MaxComments, replay.MaxComments);
        Assert.Equal("IdempotencyConflict", (await Assert.ThrowsAsync<SourceException>(() => service.SubmitAsync("hackernews:t3_101", request with { MaxNewComments=3 }, default))).Code);
        Assert.Equal("ThreadCollectionActive", (await Assert.ThrowsAsync<SourceException>(() => service.SubmitAsync("hackernews:t3_101", request with { RequestKey="another" }, default))).Code);
        Assert.Single(await db.CrawlRuns.ToArrayAsync());
    }

    [SqlFact] public async Task PreservesFacebookGroupUrlAndTopic()
    {
        await using var f = await SqlTestDb.CreateAsync(); var db = f.Db;
        const string url="https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/";
        db.Contents.Add(new() { Id="facebook:t3_3126358697558960", PostId="facebook:t3_3126358697558960", Source="facebook", Kind="Post", Topic="Feedback", Permalink="https://www.facebook.com/3126358697558960", RetrievedUtc=DateTime.UtcNow, ExpiresUtc=DateTime.MaxValue });
        db.CrawlRuns.Add(new() { Source="facebook", PostExternalId="3126358697558960", SourceUrl=url, State="Complete", IdempotencyKey="initial" }); await db.SaveChangesAsync();
        var result=await new ThreadRefresh(db,new(),new()).SubmitAsync("facebook:t3_3126358697558960",new("refresh"),default);
        var run=await db.CrawlRuns.SingleAsync(r=>r.Id==result.Id);
        Assert.Equal(url,run.SourceUrl); Assert.Equal("Feedback",run.Topic); Assert.Equal("3126358697558960",run.PostExternalId);
    }

    [SqlFact] public async Task DisabledMissingAndSuppressedPostsCannotQueueAndInvalidBudgetIsRejected()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;await Seed(db);
        var service=new ThreadRefresh(db,new(){HackerNewsEnabled=false},new());
        Assert.Equal("SourceDisabled",(await Assert.ThrowsAsync<SourceException>(()=>service.SubmitAsync("hackernews:t3_101",new("disabled"),default))).Code);
        service=new(db,new(),new());
        Assert.Equal("RefreshPostNotFound",(await Assert.ThrowsAsync<SourceException>(()=>service.SubmitAsync("hackernews:t3_999",new("missing"),default))).Code);
        await db.Contents.Where(c=>c.Kind=="Post").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Availability,"Suppressed"));
        Assert.Equal("RefreshPostUnavailable",(await Assert.ThrowsAsync<SourceException>(()=>service.SubmitAsync("hackernews:t3_101",new("suppressed"),default))).Code);
        await Assert.ThrowsAsync<ArgumentException>(()=>service.SubmitAsync("hackernews:t3_101",new("invalid",0),default));
        Assert.Empty(await db.CrawlRuns.ToArrayAsync());
        Assert.False(TopProblem.Api.BusinessAccess.MemberRoute("POST","/api/threads/hackernews:t3_101/refresh"));
    }
}

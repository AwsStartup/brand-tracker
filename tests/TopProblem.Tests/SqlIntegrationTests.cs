using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class SqlFactAttribute : FactAttribute
{
    public SqlFactAttribute() { if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("TOPPROBLEM_TEST_SQL"))) Skip="Set TOPPROBLEM_TEST_SQL to a SQL Server connection; tests create an isolated database."; }
}

public class SqlIntegrationTests
{
    [SqlFact]
    public async Task BulkSubmissionDeduplicatesUrlsAndReplaysAtomically()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var batches = new CrawlBatch(fixture.Db);
        var request = new BatchCrawlRequest(["https://redd.it/abc", "https://www.reddit.com/comments/abc/title/", "https://redd.it/def"], "test", 10, 2);
        var first = await batches.SubmitAsync(request, "test-batch", default);
        var second = await batches.SubmitAsync(request, "test-batch", default);
        Assert.Equal(2, first.Submitted); Assert.Equal(1, first.DuplicatesRemoved);
        Assert.Equal(first.RunIds, second.RunIds); Assert.True(second.Replayed);
        Assert.Equal(2, await fixture.Db.CrawlRuns.CountAsync());
        var ex = await Assert.ThrowsAsync<SourceException>(() => batches.SubmitAsync(request with { MaxRequests = 3 }, "test-batch", default));
        Assert.Equal("IdempotencyConflict", ex.Code);
        Assert.Equal(2, await fixture.Db.CrawlRuns.CountAsync());
    }
    [SqlFact]
    public async Task InvalidUrlRejectsWholeBatchWithoutCreatingJobs()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        await Assert.ThrowsAsync<ArgumentException>(() => new CrawlBatch(fixture.Db).SubmitAsync(
            new(["https://redd.it/abc", "https://malicious.test/comments/def/"]), "invalid", default));
        Assert.Empty(await fixture.Db.CrawlRuns.ToListAsync());
    }
    [SqlFact]
    public async Task PublicCrawlCheckpointsAndKeepsRepliesAcrossResume()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var handler = new ScriptedHandler(RedditClientTests.Json(FakeReddit.Initial), RedditClientTests.Json(FakeReddit.More));
        var client = RedditClientTests.PublicClient(handler, new());
        var run = new CrawlRun { PostExternalId = "post", IdempotencyKey = "public-crawl", RequestHash = "hash", MaxRequests = 1 };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var collector = new ThreadCollector(db, new ContentStore(db), client, NullLogger<ThreadCollector>.Instance);
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Partial", run.State); Assert.Equal("RequestBudget", run.ErrorCode);
        run.State = "Queued"; run.MaxRequests = 2; await db.SaveChangesAsync();
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Complete", run.State);
        var thread = await new Queries(db, new()).ThreadAsync("reddit:t3_post", default);
        Assert.Equal(3, thread!.Metrics.MaxDepth); Assert.Equal(3, thread.Metrics.Comments);
        Assert.All(handler.Authorization, Assert.Null);
    }
    [SqlFact]
    public async Task FailedPageRollsBackContentAndCheckpointButRecordsConsumedRequest()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var run = new CrawlRun { PostExternalId = "post", IdempotencyKey = "rollback", RequestHash = "hash" };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var collector = new ThreadCollector(db, new ContentStore(db), new InvalidPageClient(), NullLogger<ThreadCollector>.Instance);
        await collector.CollectAsync(run.Id, default);
        db.ChangeTracker.Clear();
        Assert.Empty(await db.Contents.ToListAsync());
        Assert.Empty(await db.MetricSnapshots.ToListAsync());
        var persisted = await db.CrawlRuns.SingleAsync();
        Assert.Equal("Failed", persisted.State);
        Assert.Equal("CrossThreadPayload", persisted.ErrorCode);
        Assert.Equal(1, persisted.RequestCount);
        Assert.False(persisted.InitialFetched);
    }

    [SqlFact]
    public async Task ExplicitResumeRetriesSourceItemsThatWerePreviouslyOmitted()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var run = new CrawlRun { PostExternalId = "post", IdempotencyKey = "unresolved", RequestHash = "hash",
            State = "Queued", InitialFetched = true, UnavailableJson = "[\"c\"]" };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        await new ThreadCollector(db, new ContentStore(db), new PageClient(), NullLogger<ThreadCollector>.Instance).CollectAsync(run.Id, default);
        Assert.Equal("Complete", run.State);
        Assert.Equal("[]", run.UnavailableJson);
        Assert.True(await db.Contents.AnyAsync(c => c.Id == "reddit:t1_c"));
    }

    [SqlFact]
    public async Task MetricHistoryExpiresEvenWhenCurrentContentWasRefreshed()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; var store = new ContentStore(db);
        foreach (var c in DemoData.Create(DateTime.UtcNow)) await store.UpsertAsync(c, default);
        await db.SaveChangesAsync();
        await db.MetricSnapshots.ExecuteUpdateAsync(p => p.SetProperty(m => m.ObservedUtc, DateTime.UtcNow.AddDays(-2)));
        await store.PurgeExpiredAsync(default);
        Assert.Empty(await db.MetricSnapshots.ToListAsync());
        Assert.Contains(await db.Contents.ToListAsync(), c => c.Body != null);
    }

    [SqlFact]
    public async Task CrawlCheckpointsResumeWithoutDuplicateAndSearchPreservesContext()
    {
        await using var fixture=await SqlTestDb.CreateAsync(); var db=fixture.Db;
        var handler=new ScriptedHandler(RedditClientTests.Token(),RedditClientTests.Json(FakeReddit.Initial),RedditClientTests.Json(FakeReddit.More));
        var client=RedditClientTests.Client(handler,new RecordingDelay()); var store=new ContentStore(db);
        var run=new CrawlRun{PostExternalId="post",IdempotencyKey="crawl-test",RequestHash="hash",MaxRequests=1,MaxComments=100};
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var collector=new ThreadCollector(db,store,client,NullLogger<ThreadCollector>.Instance);
        await collector.CollectAsync(run.Id,default);
        Assert.Equal("Partial",run.State); Assert.Equal("RequestBudget",run.ErrorCode);
        Assert.Equal(3,await db.Contents.CountAsync()); Assert.Contains("c",run.PendingJson);
        run.State="Queued";run.MaxRequests=3; await db.SaveChangesAsync();
        await collector.CollectAsync(run.Id,default);
        Assert.Equal("Complete",run.State); Assert.Equal(4,await db.Contents.CountAsync());
        await collector.CollectAsync(run.Id,default);
        Assert.Equal(4,await db.Contents.CountAsync()); Assert.Equal(3,handler.Urls.Count);
        var queries=new Queries(db,new());
        var search=await queries.SearchAsync(new("different station"),default);
        Assert.Single(search.Items);Assert.Equal("Charging queues",search.Items[0].Title);Assert.True(search.Items[0].ContextAvailable);
        var thread=await queries.ThreadAsync("reddit:t3_post",default);
        Assert.Equal(3,thread!.Metrics.MaxDepth);Assert.Equal(2,thread.Metrics.KnownParticipants);
    }

    [SqlFact]
    public async Task CommentBudgetLeavesPendingContentForResume()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;
        var client=new PageClient();var store=new ContentStore(db);
        var run=new CrawlRun{PostExternalId="post",IdempotencyKey="budget",RequestHash="hash",MaxRequests=10,MaxComments=1};
        db.CrawlRuns.Add(run);await db.SaveChangesAsync();
        var collector=new ThreadCollector(db,store,client,NullLogger<ThreadCollector>.Instance);
        await collector.CollectAsync(run.Id,default);
        Assert.Equal("Partial",run.State);Assert.Equal(1,run.ObservedComments);Assert.Contains("b",run.PendingJson);
        run.State="Queued";run.MaxComments=10;await db.SaveChangesAsync();
        await collector.CollectAsync(run.Id,default);
        Assert.Equal("Complete",run.State);Assert.Equal(3,run.ObservedComments);
    }

    [SqlFact]
    public async Task ExpiryAndSuppressionRemoveTextRawMetricsAndSearchWithoutResurrection()
    {
        await using var fixture=await SqlTestDb.CreateAsync(); var db=fixture.Db;var store=new ContentStore(db);
        var contents=DemoData.Create(DateTime.UtcNow);
        foreach(var c in contents)await store.UpsertAsync(c,default);await db.SaveChangesAsync();
        Assert.True(await store.SuppressAsync("fixture:t1_a",default));db.ChangeTracker.Clear();
        await store.UpsertAsync(contents.Single(c=>c.Id=="fixture:t1_a"),default);await db.SaveChangesAsync();db.ChangeTracker.Clear();
        var suppressed=await db.Contents.SingleAsync(c=>c.Id=="fixture:t1_a");Assert.Null(suppressed.Body);Assert.Null(suppressed.RawJson);
        Assert.Equal("Suppressed",suppressed.Availability);Assert.False(await db.MetricSnapshots.AnyAsync(m=>m.ContentId==suppressed.Id));
        var queries=new Queries(db,new());Assert.Empty((await queries.SearchAsync(new("Monday"),default)).Items);
        await db.Contents.Where(c=>c.Id=="fixture:t1_c").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.ExpiresUtc,DateTime.UtcNow.AddMinutes(-1)));
        Assert.Empty((await queries.SearchAsync(new("paid"),default)).Items);await store.PurgeExpiredAsync(default);db.ChangeTracker.Clear();
        Assert.Null((await db.Contents.SingleAsync(c=>c.Id=="fixture:t1_c")).Body);
    }

    [SqlFact]
    public async Task LegacyImportIsIdempotentAndDoesNotAttachOrphanToPreviousPost()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var store=new ContentStore(db);
        const string data="{\"id\":\"post\",\"title\":\"Legacy topic\"}\n{\"id\":\"a\",\"body\":\"searchable orphan\"}";
        for(var i=0;i<2;i++){foreach(var c in LegacyImporter.Parse(data,DateTime.UtcNow).Contents)await store.UpsertAsync(c,default);await db.SaveChangesAsync();}
        Assert.Equal(2,await db.Contents.CountAsync());var result=await new Queries(db,new()).SearchAsync(new("orphan"),default);
        Assert.Single(result.Items);Assert.Null(result.Items[0].PostId);Assert.False(result.Items[0].ContextAvailable);
    }
}

internal sealed class InvalidPageClient : IRedditClient
{
    public Task<RedditPage> FetchThreadAsync(string id, RequestBudget budget, CancellationToken token)
    {
        budget.Take();
        Content[] rows = [new() { Id = "reddit:t3_post", ExternalId = "t3_post", Kind = "Post", PostId = "reddit:t3_post" },
            new() { Id = "reddit:t1_bad", ExternalId = "t1_bad", PostId = "reddit:t3_other" }];
        return Task.FromResult(new RedditPage(rows, []));
    }
    public Task<RedditPage> FetchMoreAsync(string id, IReadOnlyList<PendingItem> items, RequestBudget budget, CancellationToken token) => throw new NotSupportedException();
}

internal sealed class PageClient : IRedditClient
{
    private static RedditPage Page(string json){using var doc=System.Text.Json.JsonDocument.Parse(json);return RedditParser.Parse(doc.RootElement,"post",DateTime.UtcNow,24);}
    public Task<RedditPage> FetchThreadAsync(string id,RequestBudget budget,CancellationToken token){budget.Take();return Task.FromResult(Page(FakeReddit.Initial));}
    public Task<RedditPage> FetchMoreAsync(string id,IReadOnlyList<PendingItem> items,RequestBudget budget,CancellationToken token)
    {
        budget.Take();var all=Page(FakeReddit.Initial).Contents.Concat(Page(FakeReddit.More).Contents).Where(c=>items.Any(i=>c.ExternalId=="t1_"+i.Id)).ToArray();
        return Task.FromResult(new RedditPage(all,[]));
    }
}

internal sealed class SqlTestDb(ProblemDbContext db,string databaseName) : IAsyncDisposable
{
    public ProblemDbContext Db=>db;
    public static async Task<SqlTestDb> CreateAsync()
    {
        var name="TopProblemTest_"+Guid.NewGuid().ToString("N");
        var cs=new SqlConnectionStringBuilder(Environment.GetEnvironmentVariable("TOPPROBLEM_TEST_SQL")){InitialCatalog=name};
        var db=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(cs.ConnectionString).Options);
        try { await db.Database.MigrateAsync(); return new(db,name); }
        catch
        {
            // The name was generated above; never leave a disposable DB behind when migration fails.
            if (db.Database.GetDbConnection().Database == name) await db.Database.EnsureDeletedAsync();
            await db.DisposeAsync(); throw;
        }
    }
    public async ValueTask DisposeAsync()
    {
        if(!databaseName.StartsWith("TopProblemTest_",StringComparison.Ordinal)||db.Database.GetDbConnection().Database!=databaseName)
            throw new InvalidOperationException("Refusing cleanup outside the isolated test database.");
        await db.Database.EnsureDeletedAsync();await db.DisposeAsync();
    }
}

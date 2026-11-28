using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class GatewayDisabledResumeTests
{
    private sealed class Native : IRedditClient, IConversationSource
    {
        public string Name=>"youtube";
        public Task<RedditPage> FetchThreadAsync(string id,RequestBudget budget,CancellationToken ct)=>throw new InvalidOperationException("Must not call native for tool cursor");
        public Task<RedditPage> FetchMoreAsync(string id,IReadOnlyList<PendingItem> items,RequestBudget budget,CancellationToken ct)=>throw new InvalidOperationException("Must not call native for tool cursor");
        public Task<SourcePage> FetchAsync(string id,string? cursor,RequestBudget budget,CancellationToken ct)=>throw new InvalidOperationException("Must not call native for tool cursor");
    }

    [SqlFact]
    public async Task DisabledGatewayLeavesRedditAndSourceCursorsIntactForRecovery()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var native=new Native();
        var reddit=new CrawlRun { PostExternalId="post",IdempotencyKey="disabled-reddit",RequestHash="test",InitialFetched=true,
            PendingJson="[{\"Id\":\"pinned\",\"Kind\":\"gateway-page\"}]" };
        var youtube=new CrawlRun { Source="youtube",PostExternalId="jNQXAC9IVRw",IdempotencyKey="disabled-youtube",RequestHash="test",InitialFetched=true,
            CursorJson="bt-gateway-v1:original-cursor",PendingJson="[{\"Id\":\"page\",\"Kind\":\"cursor\"}]" };
        db.CrawlRuns.AddRange(reddit,youtube);await db.SaveChangesAsync();
        await new ThreadCollector(db,new ContentStore(db),native,NullLogger<ThreadCollector>.Instance).CollectAsync(reddit.Id,default);
        await new SourceCollector(db,new ContentStore(db),[native],NullLogger<SourceCollector>.Instance).CollectAsync(youtube.Id,default);
        var saved=await db.CrawlRuns.AsNoTracking().ToListAsync();
        Assert.All(saved,run=> { Assert.Equal("Queued",run.State); Assert.Equal("GatewayUnavailable",run.ErrorCode); Assert.Equal(0,run.RequestCount); Assert.NotNull(run.NextAttemptUtc); });
        Assert.Contains("gateway-page",saved.Single(x=>x.Id==reddit.Id).PendingJson);
        Assert.Equal("bt-gateway-v1:original-cursor",saved.Single(x=>x.Id==youtube.Id).CursorJson);
    }
}

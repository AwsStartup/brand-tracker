using TopProblem.Core;
using TopProblem.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace TopProblem.Tests;

public class DiscoveryLayerTests
{
    [SqlFact]
    public async Task ContextFiltersInheritPostMetadataAndKeepUnknownExperienceDistinct()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await IntelligenceTests.Seed(db);
        await db.Contents.Where(c => c.Id == "fixture:p").ExecuteUpdateAsync(p => p.SetProperty(c => c.Topic, "Công nghệ").SetProperty(c => c.Community, "developers"));
        var model = new TestIntelligenceModel(); var options = IntelligenceTests.Options();
        var service = new ThreadIntelligence(db, options, model, model);
        var run = await service.SubmitAsync("fixture:p", new(20), "context-layers", default); await service.RunAsync(run.Id, default);
        var counter = new CountingEmbedding();
        var discovery = new ProblemDiscovery(db, service, options, counter, new SqlExactVectorStore(db));
        var request = new DiscoveryRequest("coding", Topic:" Công nghệ ", Community:"developers", Kind:"Comment", Experience:"self", ContextComplete:true);
        var result = await discovery.SearchAsync(request, default); var card = Assert.Single(result.Items).Problem;
        Assert.Equal("Công nghệ", card.Topic); Assert.Equal("developers", card.Community); Assert.True(card.ContextComplete);
        Assert.Equal("Comment", card.Kind); Assert.Equal(1, result.Overview!.Conversations); Assert.Equal(1, result.Overview.Mentions);
        Assert.Equal("returned-results-only", result.Overview.Scope);
        foreach (var excluded in new[] { request with {Topic="Tài chính"}, request with {Community="other"}, request with {Kind="Post"},
            request with {Experience="other"}, request with {Experience="unknown"}, request with {ContextComplete=false} })
            Assert.Empty((await discovery.SearchAsync(excluded, default)).Items);
        Assert.Equal(1, counter.Calls);
        await db.ProblemMentions.ExecuteUpdateAsync(p => p.SetProperty(c => c.SelfReported, (bool?)null));
        Assert.Empty((await discovery.SearchAsync(request, default)).Items);
        Assert.Single((await discovery.SearchAsync(request with {Experience="unknown"}, default)).Items);
        await db.Contents.Where(c => c.Id == "fixture:p").ExecuteUpdateAsync(p => p.SetProperty(c => c.ExpiresUtc, DateTime.UtcNow.AddMinutes(-1)));
        var calls = counter.Calls;
        Assert.Empty((await discovery.SearchAsync(request with {Experience=null}, default)).Items);
        Assert.Equal(calls, counter.Calls);
        await Assert.ThrowsAsync<ArgumentException>(()=>discovery.SearchAsync(request with {Experience="yes"}, default));
        await Assert.ThrowsAsync<ArgumentException>(()=>discovery.SearchAsync(request with {Kind="Reply"}, default));
        await Assert.ThrowsAsync<ArgumentException>(()=>discovery.SearchAsync(request with {Topic=new string('x',251)}, default));
    }

    [SqlFact]
    public async Task MetadataChangedDuringEmbeddingCannotLeakThroughOriginalFilter()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await IntelligenceTests.Seed(db);
        await db.Contents.Where(c => c.Id == "fixture:p").ExecuteUpdateAsync(p => p.SetProperty(c => c.Topic, "IT"));
        var model = new TestIntelligenceModel(); var options = IntelligenceTests.Options(); var service = new ThreadIntelligence(db, options, model, model);
        var run = await service.SubmitAsync("fixture:p", new(20), "metadata-race", default); await service.RunAsync(run.Id, default);
        var embedding = new CallbackEmbedding(async () => { await db.Contents.Where(c => c.Id == "fixture:p").ExecuteUpdateAsync(p => p.SetProperty(c => c.Topic, "Finance")); });
        var discovery = new ProblemDiscovery(db, service, options, embedding, new SqlExactVectorStore(db));
        var result = await discovery.SearchAsync(new("coding", Topic:"IT"), default);
        Assert.Empty(result.Items); Assert.Equal(0, result.Overview!.Mentions);
    }

    [Fact]
    public async Task ConcurrentQueryMissesShareOneCallAndWaitingCancellationDoesNotCancelOthers()
    {
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var calls = 0;
        var provider = new CallbackEmbedding(async () => { Interlocked.Increment(ref calls); started.SetResult(); await release.Task; });
        using var cache = new CachedQueryEmbeddingProvider(provider, IntelligenceTests.Options());
        var first = cache.EmbedAsync("same", true, default); await started.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var others = Enumerable.Range(0, 12).Select(_ => cache.EmbedAsync("same", true, default)).ToArray();
        using var cancel = new CancellationTokenSource(); var cancelled = cache.EmbedAsync("same", true, cancel.Token); cancel.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => cancelled);
        release.SetResult(); await Task.WhenAll(others.Append(first)); Assert.Equal(1, calls);
        var vector = await first; vector[0] = 99; Assert.All(others, t => Assert.Equal(1, t.Result[0]));
    }

    [Fact]
    public void OverviewCountsMentionsNotClaimsOrDuplicateSourceThreads()
    {
        ProblemCard Card(string post, params ClaimView[] claims) => new(Guid.NewGuid(),post,"anchor","reddit","pain","Workflow",null,null,null,
            "ReportsProblem","Negative",null,null,null,[],claims,Topic:"IT");
        var overview = ProblemDiscovery.Overview([Card("reddit:p",new("Need","a",[]),new("Need","b",[])),Card("reddit-archive:p")]);
        Assert.Equal(2,overview.Mentions); Assert.Equal(1,overview.Conversations);
        Assert.Equal(1,Assert.Single(overview.ClaimKinds).Count); Assert.Equal(2,Assert.Single(overview.Topics).Count);
    }

    private sealed class CallbackEmbedding(Func<Task> callback) : IEmbeddingProvider
    {
        public async Task<float[]> EmbedAsync(string text, bool query, CancellationToken token) { await callback(); return [1,0]; }
    }
    [SqlFact]
    public async Task FiltersApplyTogetherBeforeRankingAndEmbedding()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); await IntelligenceTests.Seed(fixture.Db);
        var model = new TestIntelligenceModel(); var service = new ThreadIntelligence(fixture.Db, IntelligenceTests.Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(20), "layers", default); await service.RunAsync(run.Id, default);
        var counter = new CountingEmbedding();
        var discovery = new ProblemDiscovery(fixture.Db, service, IntelligenceTests.Options(), counter, new SqlExactVectorStore(fixture.Db));
        var valid = new DiscoveryRequest("coding", Category:"Workflow", Stance:"ReportsProblem", Sentiment:"Negative");
        Assert.Single((await discovery.SearchAsync(valid, default)).Items); Assert.Equal(1, counter.Calls);
        Assert.Empty((await discovery.SearchAsync(valid with { Category="Cost" }, default)).Items);
        Assert.Empty((await discovery.SearchAsync(valid with { Stance="Contradicts" }, default)).Items);
        Assert.Empty((await discovery.SearchAsync(valid with { Sentiment="Positive" }, default)).Items);
        Assert.Empty((await discovery.SearchAsync(valid with { ClaimKind="Need" }, default)).Items);
        Assert.Equal(1, counter.Calls); // Empty scopes cost no query embedding calls.
        await Assert.ThrowsAsync<ArgumentException>(() => discovery.SearchAsync(valid with { Category="invented" }, default));
    }

    [Fact]
    public async Task QueryCacheReusesVectorsButNotDocumentEmbeddingsAndSeparatesModels()
    {
        var options = IntelligenceTests.Options(); var inner = new CountingEmbedding();
        using var cache = new CachedQueryEmbeddingProvider(inner, options);
        var first = await cache.EmbedAsync("same question", true, default); first[0] = 99;
        Assert.Equal(1, (await cache.EmbedAsync("same question", true, default))[0]); Assert.Equal(1, inner.Calls);
        await cache.EmbedAsync("same question", false, default); await cache.EmbedAsync("same question", false, default);
        Assert.Equal(3, inner.Calls);
        options.Embedding.Revision = "2"; await cache.EmbedAsync("same question", true, default); Assert.Equal(4, inner.Calls);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => cache.EmbedAsync("same question", true, new CancellationToken(true)));
    }

    [Fact]
    public async Task FailedQueryIsNotCached()
    {
        var inner = new CountingEmbedding { Fail = true }; using var cache = new CachedQueryEmbeddingProvider(inner, IntelligenceTests.Options());
        await Assert.ThrowsAsync<AnalysisException>(() => cache.EmbedAsync("q", true, default));
        inner.Fail = false; await cache.EmbedAsync("q", true, default); Assert.Equal(2, inner.Calls);
    }
    private sealed class CountingEmbedding : IEmbeddingProvider
    {
        public int Calls; public bool Fail;
        public Task<float[]> EmbedAsync(string text, bool query, CancellationToken token)
        { Calls++; return Fail ? Task.FromException<float[]>(new AnalysisException("AiHttp429")) : Task.FromResult<float[]>([1,0]); }
    }
}

using System.Net;
using System.Text;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class LocalSemanticSqlTheoryAttribute : TheoryAttribute
{
    public LocalSemanticSqlTheoryAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("TOPPROBLEM_TEST_SQL")))
            Skip = "Set TOPPROBLEM_TEST_SQL to run SQL integration tests.";
    }
}

public sealed class LocalSemanticTests
{
    private static Content Post(string id, int days = 0, string source = "facebook") => new() {
        Id = source + ":" + id, ExternalId = id, PostId = source + ":" + id, Source = source, Kind = "Post",
        Title = "Trao đổi", Body = "Bài viết gốc", CreatedUtc = DateTime.UtcNow.AddDays(-days), ExpiresUtc = DateTime.UtcNow.AddHours(1)
    };
    private static Content Comment(Content post, string id, string body) => new() {
        Id = post.Source + ":" + id, ExternalId = id, PostId = post.Id, ParentId = post.Id, Source = post.Source,
        Kind = "Comment", Body = body, Score = -1, CreatedUtc = post.CreatedUtc, ExpiresUtc = post.ExpiresUtc
    };
    private sealed class Ranker : ILocalSemanticRanker
    {
        public LocalSemanticDocument[] Documents = []; public string Query = "";
        public Func<Task>? During; public string[] Hits = []; public Exception? Error;
        public async Task<LocalSemanticResult> RankAsync(string query, LocalSemanticDocument[] documents, CancellationToken ct)
        {
            Query = query; Documents = documents;
            if (During != null) await During();
            if (Error != null) throw Error;
            return new("fixture-only", Hits.Select((id, i) => new LocalSemanticHit(id, .9 - i * .01)).ToArray(), documents.Length, 0);
        }
    }
    private sealed class NoPaidEmbedding : IEmbeddingProvider
    {
        public Task<float[]> EmbedAsync(string text, bool query, CancellationToken ct) => throw new Exception("Local retrieval must not call paid embedding");
    }
    private static LocalSemanticRetrieval Local(Ranker ranker, int limit = 512) => new(new() { Enabled = true, MaxDocuments = limit }, ranker);

    [SqlFact] public async Task RawVietnameseCommentWithoutMentionsPromotesOldPostAndKeepsEvidence()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var old = Post("old", 100); var comment = Comment(old, "target", "mik ko dùng đc dù đã trả 5$ 😢");
        f.Db.Contents.AddRange(Enumerable.Range(0, 32).Select(i => Post("recent" + i, i)));
        f.Db.Contents.AddRange(old, comment); await f.Db.SaveChangesAsync();
        var ranker = new Ranker { Hits = [comment.Id] };
        var result = await new ResearchRetrieval(f.Db, IntelligenceTests.Options(), new NoPaidEmbedding(), Local(ranker))
            .RetrieveAsync(new("Trục trặc sau khi thanh toán dịch vụ", Focus:"Phần mềm"), _ => throw new Exception("No paid request"), default);
        Assert.Equal(old.Id, result.Posts[0].Id); Assert.Contains(result.Seeds, c => c.Id == comment.Id);
        Assert.Equal("hybrid-local-semantic-rrf", result.Info.Mode); Assert.Equal(34, result.Info.LocalDocuments);
        Assert.Empty(await f.Db.ProblemMentions.ToArrayAsync());
        var input = ranker.Documents.Single(d => d.Id == comment.Id).Text;
        Assert.Contains("mình không dùng được", input); Assert.Contains("Ngữ cảnh bài viết", input);
        Assert.Equal(comment.Body, (await f.Db.Contents.AsNoTracking().SingleAsync(c => c.Id == comment.Id)).Body);
    }

    [SqlFact] public async Task ScopeExpiryDeletedAndForeignContextNeverReachLocalModel()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var p = Post("in"); p.Community = "cloud";
        var foreign = Post("foreign", source:"fixture"); foreign.Body = "FOREIGN SECRET";
        var c = Comment(p, "child", "mik cần hỗ trợ"); c.ParentId = foreign.Id;
        var deleted = Comment(p, "deleted", "DELETED SECRET"); deleted.Availability = "Deleted";
        var expired = Post("expired"); expired.ExpiresUtc = DateTime.UtcNow.AddSeconds(-1);
        f.Db.Contents.AddRange(p, c, foreign, deleted, expired, Post("other")); await f.Db.SaveChangesAsync();
        var ranker = new Ranker { Hits = [c.Id] };
        var result = await Local(ranker).RetrieveAsync(f.Db, new("Hỗ trợ", Source:"facebook", Community:"cloud"), default);
        Assert.Equal(2, result.Available);
        Assert.DoesNotContain(ranker.Documents, d => d.Text.Contains("SECRET"));
        Assert.Single(result.Seeds); Assert.Equal(c.Id, result.Seeds[0].Id);
    }

    [LocalSemanticSqlTheory]
    [InlineData("edit")]
    [InlineData("delete")]
    [InlineData("expire-parent")]
    public async Task ChangedSourceOrContextDuringInferenceIsRejected(string change)
    {
        await using var f = await SqlTestDb.CreateAsync(); var post = Post("p"); var c = Comment(post, "c", "Nội dung");
        f.Db.Contents.AddRange(post, c); await f.Db.SaveChangesAsync();
        var ranker = new Ranker { Hits = [c.Id], During = async () => {
            if (change == "edit") await f.Db.Contents.Where(x => x.Id == c.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.Body, "Đã sửa"));
            if (change == "delete") await f.Db.Contents.Where(x => x.Id == c.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.Availability, "Deleted"));
            if (change == "expire-parent") await f.Db.Contents.Where(x => x.Id == post.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.ExpiresUtc, DateTime.UtcNow.AddSeconds(-1)));
        } };
        Assert.Empty((await Local(ranker).RetrieveAsync(f.Db, new("Nội dung"), default)).Seeds);
    }

    [SqlFact] public async Task WindowAndWorkerFailureAreExplicitAndCancellationPropagates()
    {
        await using var f = await SqlTestDb.CreateAsync(); var p = Post("p"); f.Db.Contents.Add(p);
        f.Db.Contents.AddRange(Enumerable.Range(0, 30).Select(i => Comment(p, "c"+i, "Comment "+i))); await f.Db.SaveChangesAsync();
        var ranker = new Ranker { Error = new HttpRequestException() };
        var result = await Local(ranker, 24).RetrieveAsync(f.Db, new("Câu hỏi"), default);
        Assert.Equal(24, result.Documents); Assert.Equal(31, result.Available); Assert.Equal("LocalSemanticUnavailable", result.Error);
        ranker.Error = new OperationCanceledException();
        Assert.Equal("LocalSemanticTimeout", (await Local(ranker).RetrieveAsync(f.Db, new("Câu hỏi"), default)).Error);
        using var cancelled = new CancellationTokenSource(); cancelled.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => Local(ranker).RetrieveAsync(f.Db, new("Câu hỏi"), cancelled.Token));
    }

    [SqlFact] public async Task ExpiryDuringLocalInferenceCannotReturnThroughLexicalOrRecentFallback()
    {
        await using var f = await SqlTestDb.CreateAsync(); var p = Post("p"); p.Title = "AWS";
        f.Db.Contents.Add(p); await f.Db.SaveChangesAsync();
        var ranker = new Ranker { Hits = [p.Id], During = async () => {
            await f.Db.Contents.Where(c => c.Id == p.Id).ExecuteUpdateAsync(s => s.SetProperty(c => c.ExpiresUtc, DateTime.UtcNow.AddSeconds(-1)));
        } };
        var result = await new ResearchRetrieval(f.Db, IntelligenceTests.Options(false), new NoPaidEmbedding(), Local(ranker))
            .RetrieveAsync(new("AWS"), _ => Task.CompletedTask, default);
        Assert.Empty(result.Posts); Assert.Empty(result.Seeds);
    }

    [Theory]
    [InlineData("https://example.com")]
    [InlineData("http://localhost:5191")]
    [InlineData("http://127.0.0.1:5191/?x=1")]
    public void WorkerOnlyAcceptsExplicitLoopbackConfiguration(string endpoint) =>
        Assert.Throws<InvalidOperationException>(() => new LocalSemanticOptions { Enabled=true, Token=new string('a',32), Endpoint=endpoint }.Validate());

    private sealed class Handler(string body) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) => Task.FromResult(
            new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") });
    }
    [Theory]
    [InlineData("{\"model\":\"x\",\"hits\":[{\"id\":\"foreign\",\"score\":0.9}],\"encoded\":1,\"cacheHits\":0}")]
    [InlineData("{\"model\":\"x\",\"hits\":[{\"id\":\"c\",\"score\":2}],\"encoded\":1,\"cacheHits\":0}")]
    public async Task WorkerCannotInjectForeignIdsOrInvalidScores(string body)
    {
        var client = new LocalSemanticClient(new(new Handler(body)), new() { Token = new string('a',32) });
        await Assert.ThrowsAsync<AnalysisException>(() => client.RankAsync("q", [new("c", "text", 9999999999)], default));
    }
}

using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchRetrievalTests
{
    private static Content Post(string id, int age, string title = "Chuyện thường ngày", string source = "hackernews") => new()
    {
        Id = source + ":" + id, ExternalId = id, PostId = source + ":" + id, Kind = "Post", Source = source,
        Title = title, Body = "Mọi người cùng trao đổi.", CreatedUtc = DateTime.UtcNow.AddDays(-age), ExpiresUtc = DateTime.UtcNow.AddHours(1)
    };
    private static Content Comment(Content post, string id, string body, int score = 0) => new()
    {
        Id = post.Source + ":" + id, ExternalId = id, PostId = post.Id, ParentId = post.Id, Kind = "Comment", Source = post.Source,
        Body = body, Score = score, CreatedUtc = post.CreatedUtc, ExpiresUtc = post.ExpiresUtc
    };
    private static async Task<Content> Corpus(ProblemDbContext db)
    {
        for (var i = 0; i < 32; i++) db.Contents.Add(Post("recent" + i, i));
        var old = Post("old", 100); db.Contents.Add(old); await db.SaveChangesAsync(); return old;
    }
    private sealed class Embeddings : IEmbeddingProvider
    {
        public int Calls; public bool Fail;
        public Task<float[]> EmbedAsync(string text, bool query, CancellationToken token)
        { Calls++; return Fail ? Task.FromException<float[]>(new AnalysisException("AiHttp429")) : Task.FromResult(new float[] { 1, 0 }); }
    }
    private static async Task Vector(ProblemDbContext db, Content post, Content comment, IntelligenceOptions options)
    {
        var rows = await db.Contents.AsNoTracking().Where(c => c.Id == post.Id || c.PostId == post.Id).ToArrayAsync();
        var run = new AnalysisRun { PostId = post.Id, IdempotencyKey = Guid.NewGuid().ToString(), State = "Complete",
            ContextHash = Intelligence.ThreadHash(rows, DateTime.UtcNow), EmbeddingSpace = options.Embedding.Space };
        var unit = new AnalysisUnit { RunId = run.Id, AnchorId = comment.Id, State = "Processed" };
        var mention = new ProblemMention { UnitId = unit.Id, Pain = "Chi phí vận hành" };
        db.AnalysisRuns.Add(run); db.AnalysisUnits.Add(unit); db.ProblemMentions.Add(mention);
        db.MentionEmbeddings.Add(new() { MentionId = mention.Id, Space = options.Embedding.Space, Dimensions = 2, Vector = VectorMath.Encode([1, 0]) });
        await db.SaveChangesAsync();
    }

    [SqlFact] public async Task OldLowScoreReplyBeyondLatest24IsRetrievedAndExcerptKeepsItsValue()
    {
        await using var f = await SqlTestDb.CreateAsync(); var old = await Corpus(f.Db);
        var comment = Comment(old, "rare", new string('x', 1100) + " AWS tính phí truyền dữ liệu quá khó dự báo.", -3);
        f.Db.Contents.Add(comment); await f.Db.SaveChangesAsync();
        var embeddings = new Embeddings(); var q = new ResearchQuestion("Chi phí AWS", "feedback", "AWS");
        var result = await new ResearchRetrieval(f.Db, IntelligenceTests.Options(false), embeddings).RetrieveAsync(q, _ => throw new Exception("Must not embed"), default);
        Assert.Equal(old.Id, result.Posts[0].Id); Assert.Contains(result.Seeds, c => c.Id == comment.Id);
        Assert.Equal(33, result.AvailablePosts); Assert.Equal(24, result.Posts.Length); Assert.Equal(1, result.Info.LexicalPosts);
        Assert.Equal("EmbeddingNotConfigured", result.Info.DegradedReason); Assert.Equal(0, embeddings.Calls);
        var excerpt = ResearchRetrieval.Excerpt(comment.Body, q, 220);
        Assert.Contains("AWS tính phí", excerpt); Assert.Contains(excerpt, comment.Body!);
    }
    [SqlFact] public async Task SemanticMatchWithoutQueryWordsPromotesOldThreadAndHonorsDateScope()
    {
        await using var f = await SqlTestDb.CreateAsync(); var old = await Corpus(f.Db);
        var comment = Comment(old, "semantic", "The monthly invoice doubled after traffic increased.");
        f.Db.Contents.Add(comment); await f.Db.SaveChangesAsync(); var options = IntelligenceTests.Options(); await Vector(f.Db, old, comment, options);
        var model = new Embeddings(); var requests = 0; var retrieval = new ResearchRetrieval(f.Db, options, model);
        var question = new ResearchQuestion("Áp lực ngân sách điện toán", Focus: "Hạ tầng");
        var result = await retrieval.RetrieveAsync(question, _ => { requests++; return Task.CompletedTask; }, default);
        Assert.Equal("hybrid-corpus-rrf", result.Info.Mode); Assert.Equal(old.Id, result.Posts[0].Id); Assert.Equal(1, result.Info.SemanticPosts);
        Assert.Contains(result.Seeds, c => c.Id == comment.Id); Assert.Equal(1, requests); Assert.Equal(1, model.Calls);
        var filtered = await retrieval.RetrieveAsync(question with { From = DateTime.UtcNow.AddDays(-40) }, _ => throw new Exception("Outside scope must not embed"), default);
        Assert.DoesNotContain(filtered.Posts, p => p.Id == old.Id); Assert.Equal(0, filtered.Info.VectorMentions);
    }
    [SqlFact] public async Task StaleVectorsNeverPromoteChangedEvidenceAndEmbeddingFailureDegradesExplicitly()
    {
        await using var f = await SqlTestDb.CreateAsync(); var old = await Corpus(f.Db);
        var c = Comment(old, "semantic", "Invoice doubled."); f.Db.Contents.Add(c); await f.Db.SaveChangesAsync();
        var options = IntelligenceTests.Options(); await Vector(f.Db, old, c, options);
        await f.Db.Contents.Where(x => x.Id == c.Id).ExecuteUpdateAsync(p => p.SetProperty(x => x.Body, "Changed source"));
        var q = new ResearchQuestion("Áp lực ngân sách", Focus: "Hạ tầng"); var model = new Embeddings();
        var retrieval = new ResearchRetrieval(f.Db, options, model);
        var result = await retrieval.RetrieveAsync(q, _ => Task.CompletedTask, default);
        Assert.DoesNotContain(result.Posts, p => p.Id == old.Id); Assert.Equal("NoFreshSemanticMatches", result.Info.DegradedReason);
        model.Fail = true; result = await retrieval.RetrieveAsync(q, _ => Task.CompletedTask, default);
        Assert.Equal("SemanticRetrievalUnavailable", result.Info.DegradedReason); Assert.Equal("lexical-corpus-with-recency", result.Info.Mode);
    }
    [SqlFact] public async Task RawRetrievalRespectsSourceCommunityExpiryAndWholeWordBoundaries()
    {
        await using var f = await SqlTestDb.CreateAsync(); var old = await Corpus(f.Db);
        old.Title = "AWS"; old.Community = "cloud";
        var excluded = Post("excluded", 90, "AWS", "fixture");
        var expired = Post("expired", 91, "AWS"); expired.ExpiresUtc = DateTime.UtcNow.AddMinutes(-1);
        var suppressed = Post("suppressed", 92, "AWS"); suppressed.Availability = "Suppressed";
        var unrelated = Post("draws", 93, "draws bit wait");
        f.Db.Contents.AddRange(excluded, expired, suppressed, unrelated); await f.Db.SaveChangesAsync();
        var retrieval = new ResearchRetrieval(f.Db, IntelligenceTests.Options(false), new Embeddings());
        var result = await retrieval.RetrieveAsync(new("AWS", Focus: "AWS", Community: "cloud"), _ => Task.CompletedTask, default);
        Assert.Equal(old.Id, Assert.Single(result.Posts).Id);
        result = await retrieval.RetrieveAsync(new("AWS", Focus: "AWS"), _ => Task.CompletedTask, default);
        Assert.Equal(1, result.Info.LexicalPosts);
        Assert.DoesNotContain(result.Posts, p => p.Id == excluded.Id || p.Id == expired.Id || p.Id == suppressed.Id);
        var shortTerm = await retrieval.RetrieveAsync(new("IT", Focus: "IT"), _ => Task.CompletedTask, default);
        Assert.Equal(0, shortTerm.Info.LexicalPosts);
    }

    [SqlFact] public async Task ResearchReceiptAccountsForEmbeddingAndReplayNeverEmbedsAgain()
    {
        await using var f = await SqlTestDb.CreateAsync(); var post = await Corpus(f.Db);
        var c = Comment(post, "billing", "Unexpected charges after traffic increased.");
        f.Db.Contents.Add(c); var user = new BusinessUser { Email = "retrieval@example.test", Name = "Researcher" };
        f.Db.BusinessUsers.Add(user); await f.Db.SaveChangesAsync(); var options = IntelligenceTests.Options(); await Vector(f.Db, post, c, options);
        var embeddings = new Embeddings(); var synthesis = new ResearchAnswerTests.FakeResearch { SelectNone = true };
        var service = new ResearchAnswerService(f.Db, new(f.Db, synthesis, new(f.Db, options, embeddings)),
            new(f.Db, new BusinessOptions { FreeSearchLimit = 2 }), options);
        var request = new ResearchAnswerRequest(new("Áp lực ngân sách", Focus: "Hạ tầng"), "retrieval-receipt");
        var first = await service.Answer(request, user.Id, false, default);
        var replay = await service.Answer(request, user.Id, false, default);
        Assert.Equal(1, first.Usage.EmbeddingRequests); Assert.Equal(1, first.Usage.Calls);
        Assert.True(replay.Replayed); Assert.Equal(1, embeddings.Calls); Assert.Equal(1, synthesis.Calls);
        Assert.Equal(1, (await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync()).EmbeddingRequests);
        Assert.Single(await f.Db.BusinessUsage.Where(x => !x.Refunded).ToArrayAsync());
    }

    [SqlFact] public async Task RetrievedLowScoreReplyActuallyReachesSynthesisAndStoredCitation()
    {
        await using var f = await SqlTestDb.CreateAsync(); var old = await Corpus(f.Db);
        for (var i = 0; i < 40; i++)
        {
            var filler = Comment(old, "filler" + i, "Một góc nhìn khác.", 100);
            filler.CreatedUtc = old.CreatedUtc!.Value.AddMinutes(i); f.Db.Contents.Add(filler);
        }
        var target = Comment(old, "target", new string('x', 1200) + " AWS tính phí truyền dữ liệu khó dự báo.", -5);
        target.CreatedUtc = old.CreatedUtc!.Value.AddMinutes(20); f.Db.Contents.Add(target);
        await f.Db.SaveChangesAsync(); var model = new CapturingSynthesis(old.Id, target.Id);
        var options = IntelligenceTests.Options(false);
        var service = new ResearchAnswerService(f.Db, new(f.Db, model, new(f.Db, options, new Embeddings())), new(f.Db, new()), options);
        var answer = await service.Answer(new(new("Chi phí AWS", "feedback", "AWS"), "deep-reply"), null, true, default);
        Assert.Equal("limited", answer.Status);
        Assert.Contains("AWS tính phí", model.Catalog.Single(c => c.Id == old.Id).Excerpt);
        Assert.Contains(model.Sources, s => s.ContentId == target.Id && s.Text.Contains("AWS tính phí"));
        Assert.Equal(target.Id, Assert.Single(Assert.Single(answer.Findings).Evidence).ContentId);
        Assert.Equal(0, answer.Usage.EmbeddingRequests); Assert.Equal(3, answer.Usage.Calls);
    }

    private sealed class CapturingSynthesis(string postId, string targetId) : IResearchSynthesizer
    {
        public ResearchCatalogItem[] Catalog = []; public ResearchSource[] Sources = [];
        private static async Task Call(ExtractionObserver observer, CancellationToken ct)
        { await observer.BeforeRequest(ct); await observer.RecordUsage(100, 20, ct); }
        public async Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver observer, CancellationToken ct)
        { await Call(observer, ct); Catalog = catalog; return [postId]; }
        public async Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver observer, CancellationToken ct)
        {
            await Call(observer, ct); Sources = sources;
            var target = sources.Single(s => s.ContentId == targetId && s.Field == "body");
            return new("Khó dự báo chi phí truyền dữ liệu.", [new("Dự báo chi phí", "Một người dùng phản ánh khó dự báo phí.",
                "Có thể thiếu khả năng dự báo theo lưu lượng.", "Thử dự báo trước khi triển khai.", "Đối chiếu hóa đơn và phỏng vấn.",
                [new(target.Id, "AWS tính phí truyền dữ liệu khó dự báo.")], [])]);
        }
        public async Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] sources, ResearchDraft draft, ExtractionObserver observer, CancellationToken ct)
        { await Call(observer, ct); return new(true, [0]); }
    }
}

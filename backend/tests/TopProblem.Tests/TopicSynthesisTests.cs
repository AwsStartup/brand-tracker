using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class TopicSynthesisTests
{
    private static TopicSynthesisService Service(ProblemDbContext db, IResearchSynthesizer model, int limit = 3)
    {
        var options = IntelligenceTests.Options(false);
        var answers = new ResearchAnswers(db, model, new(db, options, new TestIntelligenceModel()));
        return new(db, new(db, answers), new(db, answers, new(db, new BusinessOptions { FreeSearchLimit = limit }), options), options);
    }
    private static async Task<(Guid User, Guid Topic, TopicSynthesisInput Input)> Seed(ProblemDbContext db)
    {
        var user = new BusinessUser { Email = "topic-synthesis@example.test" };
        var topic = new ResearchTopic { UserId = user.Id, Name = "Cửa hàng", Question = "Khó khăn khi xử lý đơn hàng?", Focus = "Cửa hàng nhỏ", Mode = "feedback" };
        db.AddRange(user, topic); var runs = new List<Guid>();
        for (var i = 1; i <= 2; i++)
        {
            var post = new Content { Id = "reddit-archive:t3_shop" + i, ExternalId = "t3_shop" + i, Source = "reddit-archive", Kind = "Post", Title = "Quản lý đơn", Body = "Trao đổi về vận hành cửa hàng", ExpiresUtc = DateTime.UtcNow.AddDays(2) };
            post.PostId = post.Id;
            var comment = new Content { Id = "reddit-archive:t1_shop" + i, ExternalId = "t1_shop" + i, PostId = post.Id, ParentId = post.Id, Source = post.Source, Kind = "Comment", Body = "Tôi phải chép đơn từ tin nhắn sang sổ.", ExpiresUtc = post.ExpiresUtc };
            db.AddRange(post, comment);
            var run = new ResearchAnswerRun { OwnerKey = user.Id.ToString("N"), RequestKey = "seed-" + i, State = "Complete" };
            var citation = new ResearchCitation(comment.Id, post.Id, comment.Body, "body", post.Source, null, null);
            var finding = new ResearchFinding("Nhập đơn", "Người viết phải chép đơn", "SUY LUẬN CŨ KHÔNG ĐƯỢC ĐƯA VÀO NGUỒN", "", "Kiểm chứng", [citation], [citation], 1);
            var answer = new ResearchAnswer(run.Id, "limited", "Kết quả cũ", ResearchPlanning.Plan(new(topic.Question, Focus: topic.Focus)), [finding], new(1,1,1,1,1,2,false), [], new(2,10,5,false), DateTime.UtcNow);
            run.AnswerJson = JsonSerializer.Serialize(answer, Intelligence.Json);
            run.QuestionJson = JsonSerializer.Serialize(answer.Plan.Scope, Intelligence.Json);
            run.DependenciesJson = JsonSerializer.Serialize(new[] { new ContentDependency(comment.Id, comment.Version, ContentRevisions.Observation(comment)) }, Intelligence.Json);
            db.Add(run); db.Add(new ResearchTopicAnswer { TopicId = topic.Id, RunId = run.Id }); runs.Add(run.Id);
        }
        await db.SaveChangesAsync(); return (user.Id, topic.Id, new(runs.ToArray(), 1));
    }

    [SqlFact] public async Task PreviewIsDeterministicAndFreeAndSynthesisUsesTwoCallsWithReplayAndHistory()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db); var model = new ResearchAnswerTests.FakeResearch(); var service = Service(f.Db, model);
        var preview = await service.Preview(seed.Topic, seed.User, seed.Input, default);
        var reverse = await service.Preview(seed.Topic, seed.User, seed.Input with { AnswerIds = seed.Input.AnswerIds.Reverse().ToArray() }, default);
        Assert.Equal(preview.Fingerprint, reverse.Fingerprint); Assert.Equal(4, preview.Contents); Assert.Equal(2, preview.Posts); Assert.Equal(2, preview.MaxCalls);
        Assert.Equal(0, model.Calls); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
        var input = seed.Input with { Fingerprint = preview.Fingerprint, RequestKey = "one" };
        var result = await service.Run(seed.Topic, seed.User, false, input, default);
        Assert.Equal(2, model.Calls); Assert.Equal(2, result.Usage.Calls); Assert.Equal(0, result.Usage.EmbeddingRequests);
        Assert.Equal(2, Assert.Single(result.Findings).Evidence.Length); Assert.Equal(2, result.TopicSynthesis!.AnswerIds.Length);
        var replay = await service.Run(seed.Topic, seed.User, false, input, default);
        var cached = await service.Run(seed.Topic, seed.User, false, input with { RequestKey = "two" }, default);
        Assert.True(replay.Replayed); Assert.True(cached.Cache!.Hit); Assert.Equal(0, cached.Usage.Calls); Assert.Equal(result.Id, cached.Cache.SourceId);
        Assert.Equal(2, model.Calls); Assert.Single(await f.Db.BusinessUsage.Where(u => !u.Refunded).ToArrayAsync());
        var options = IntelligenceTests.Options(false); var history = new ResearchHistory(f.Db, new(f.Db, model, new(f.Db, options, new TestIntelligenceModel())));
        Assert.Equal(preview.Fingerprint, (await history.Read(result.Id!.Value, seed.User, false, default)).TopicSynthesis!.Fingerprint);
    }

    [SqlFact] public async Task OwnerLinksRevisionAndFingerprintAreRequiredBeforeCharging()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db); var model = new ResearchAnswerTests.FakeResearch(); var service = Service(f.Db, model);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Preview(seed.Topic, Guid.NewGuid(), seed.Input, default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Preview(seed.Topic, seed.User, seed.Input with { AnswerIds = [seed.Input.AnswerIds[0], Guid.NewGuid()] }, default))).Status);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Preview(seed.Topic, seed.User, seed.Input with { Revision = 9 }, default))).Status);
        await Assert.ThrowsAsync<ArgumentException>(() => service.Preview(seed.Topic, seed.User, seed.Input with { AnswerIds = [seed.Input.AnswerIds[0], seed.Input.AnswerIds[0]] }, default));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Run(seed.Topic, seed.User, false, seed.Input with { Fingerprint = "forged", RequestKey = "a" }, default))).Status);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Equal(0, model.Calls);
    }

    [SqlFact] public async Task StaleOriginalAndChangedPostContextInvalidatePreviewBeforeModel()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db); var model = new ResearchAnswerTests.FakeResearch(); var service = Service(f.Db, model);
        var preview = await service.Preview(seed.Topic, seed.User, seed.Input, default);
        await f.Db.Contents.Where(c => c.Kind == "Post").ExecuteUpdateAsync(p => p.SetProperty(c => c.Body, "Ngữ cảnh mới"));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Run(seed.Topic, seed.User, false, seed.Input with { Fingerprint = preview.Fingerprint, RequestKey = "changed" }, default))).Status);
        await f.Db.Contents.Where(c => c.Id == "reddit-archive:t1_shop1").ExecuteUpdateAsync(p => p.SetProperty(c => c.Body, "Bình luận đã sửa"));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Preview(seed.Topic, seed.User, seed.Input, default))).Status);
        Assert.Equal(0, model.Calls); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact] public async Task FailureRefundsAndSameReceiptNeverRetriesPaidCalls()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db); var model = new ResearchAnswerTests.FakeResearch { FailSynthesis = true }; var service = Service(f.Db, model);
        var p = await service.Preview(seed.Topic, seed.User, seed.Input, default); var input = seed.Input with { Fingerprint = p.Fingerprint, RequestKey = "fail" };
        await Assert.ThrowsAsync<AnalysisException>(() => service.Run(seed.Topic, seed.User, false, input, default));
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Run(seed.Topic, seed.User, false, input, default))).Status); Assert.Equal(1, model.Calls);
    }

    [SqlFact] public async Task ExhaustedQuotaAndSemanticRejectionDoNotCreateUnsupportedConclusions()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db); var model = new ResearchAnswerTests.FakeResearch { RejectFindings = true }; var service = Service(f.Db, model, 0);
        var p = await service.Preview(seed.Topic, seed.User, seed.Input, default); var input = seed.Input with { Fingerprint = p.Fingerprint, RequestKey = "quota" };
        Assert.Equal(402, (await Assert.ThrowsAsync<BusinessException>(() => service.Run(seed.Topic, seed.User, false, input, default))).Status); Assert.Equal(0, model.Calls);
        var result = await Service(f.Db, model).Run(seed.Topic, seed.User, false, input, default);
        Assert.Equal("insufficient", result.Status); Assert.Empty(result.Findings); Assert.DoesNotContain("Thiếu phối hợp", result.Overview);
    }

    [SqlFact] public async Task InFlightDuplicateCannotStartAnotherCallAndEvidenceMutationCannotPublish()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db); var model = new ResearchAnswerTests.FakeResearch(); var service = Service(f.Db, model);
        var p = await service.Preview(seed.Topic, seed.User, seed.Input, default); var input = seed.Input with { Fingerprint = p.Fingerprint, RequestKey = "parallel" };
        model.BeforeVerify = async () => {
            await using var db = new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
            Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(db, new ResearchAnswerTests.FakeResearch()).Run(seed.Topic, seed.User, false, input, default))).Status);
            await db.Contents.Where(c => c.Kind == "Post").ExecuteUpdateAsync(p => p.SetProperty(c => c.Body, "Changed during model call"));
        };
        await Assert.ThrowsAsync<AnalysisException>(() => service.Run(seed.Topic, seed.User, false, input, default));
        Assert.Equal(2, model.Calls); Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
        Assert.Null((await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync(r => r.RequestKey == "topic:parallel")).AnswerJson);
    }

    [SqlFact] public async Task OnlyOriginalSourcesReachModelAndFabricatedCitationCannotPublish()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db); var model = new SourceSpy { Fabricate = true }; var service = Service(f.Db, model);
        var p = await service.Preview(seed.Topic, seed.User, seed.Input, default);
        await Assert.ThrowsAsync<AnalysisException>(() => service.Run(seed.Topic, seed.User, false, seed.Input with { Fingerprint = p.Fingerprint, RequestKey = "fabricate" }, default));
        Assert.DoesNotContain(model.Sources, s => s.Text.Contains("SUY LUẬN CŨ"));
        Assert.Equal(2, model.Sources.Count(s => s.ContentId.StartsWith("reddit-archive:t1_shop")));
        Assert.All(model.Sources.Where(s => s.ParentId != null), s => Assert.Equal("partial-text", s.Branch!.Status));
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded); Assert.Equal(1, model.Inner.Calls);
    }

    [SqlFact] public async Task ForgedQuoteOrEmptyEvidenceIsRejectedBeforeQuotaReservation()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db); var model = new ResearchAnswerTests.FakeResearch(); var service = Service(f.Db, model);
        var run = await f.Db.ResearchAnswerRuns.SingleAsync(r => r.Id == seed.Input.AnswerIds[0]);
        var answer = JsonSerializer.Deserialize<ResearchAnswer>(run.AnswerJson!, Intelligence.Json)!;
        var finding = answer.Findings[0]; run.AnswerJson = JsonSerializer.Serialize(answer with { Findings = [finding with { Evidence = [finding.Evidence[0] with { Field = "title", Quote = "Không có trong gốc" }] }] }, Intelligence.Json);
        await f.Db.SaveChangesAsync();
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Preview(seed.Topic, seed.User, seed.Input, default))).Status);
        foreach (var row in await f.Db.ResearchAnswerRuns.ToArrayAsync()) row.AnswerJson = JsonSerializer.Serialize(answer with { Id = row.Id, Findings = [] }, Intelligence.Json);
        await f.Db.SaveChangesAsync();
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Preview(seed.Topic, seed.User, seed.Input, default))).Status);
        Assert.Equal(0, model.Calls); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact] public async Task OversizedEvidenceIsRejectedBeforeAnyModelCallOrQuota()
    {
        await using var f = await SqlTestDb.CreateAsync(); var seed = await Seed(f.Db); var model = new ResearchAnswerTests.FakeResearch(); var service = Service(f.Db, model);
        var runs = await f.Db.ResearchAnswerRuns.ToArrayAsync();
        for (var r = 0; r < runs.Length; r++)
        {
            var answer = JsonSerializer.Deserialize<ResearchAnswer>(runs[r].AnswerJson!, Intelligence.Json)!;
            var first = answer.Findings[0].Evidence[0]; var content = await f.Db.Contents.SingleAsync(c => c.Id == first.ContentId);
            var quotes = Enumerable.Range(0,28).Select(i => $"{r}:{i:D2} " + new string((char)('a' + i % 20), 495)).ToArray();
            content.Body = string.Join("\n", quotes);
            var findings = Enumerable.Range(0,4).Select(i => answer.Findings[0] with {
                Evidence = quotes.Skip(i*7).Take(4).Select(q => first with { Quote = q }).ToArray(),
                CounterEvidence = quotes.Skip(i*7+4).Take(3).Select(q => first with { Quote = q }).ToArray()
            }).ToArray();
            runs[r].AnswerJson = JsonSerializer.Serialize(answer with { Findings = findings }, Intelligence.Json);
            runs[r].DependenciesJson = JsonSerializer.Serialize(new[] { new ContentDependency(content.Id, content.Version, ContentRevisions.Observation(content)) }, Intelligence.Json);
        }
        await f.Db.SaveChangesAsync();
        var error = await Assert.ThrowsAsync<BusinessException>(() => service.Preview(seed.Topic, seed.User, seed.Input, default));
        Assert.Equal(409, error.Status); Assert.Contains("26.000", error.Message); Assert.Equal(0, model.Calls); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    private sealed class SourceSpy : IResearchSynthesizer
    {
        public ResearchAnswerTests.FakeResearch Inner = new(); public ResearchSource[] Sources = []; public bool Fabricate;
        public Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] c, ExtractionObserver o, CancellationToken ct) => throw new InvalidOperationException("Topic synthesis must not select or embed again");
        public async Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] s, ExtractionObserver o, CancellationToken ct)
        {
            Sources = s; var draft = await Inner.SynthesizeAsync(q, s, o, ct);
            return !Fabricate ? draft : draft with { Findings = [draft.Findings[0] with { Evidence = [new(s[0].Id, "FABRICATED")] }] };
        }
        public Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] s, ResearchDraft d, ExtractionObserver o, CancellationToken ct) => Inner.VerifyAsync(q,s,d,o,ct);
    }
}

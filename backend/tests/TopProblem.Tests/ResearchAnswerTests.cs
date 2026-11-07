using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchAnswerTests
{
    private static readonly ResearchQuestion Question = new("Khó khăn khi xử lý đơn hàng của cửa hàng nhỏ?", Focus: "Cửa hàng nhỏ");
    private static ResearchAnswerRequest Request(string key = "request-one") => new(Question, key);
    private static BusinessOptions BusinessOptions(int limit = 3) => new() { FreeSearchLimit = limit };
    private static ResearchAnswerService Service(ProblemDbContext db, FakeResearch model, int limit = 3) =>
        new(db, new(db, model, new(db, IntelligenceTests.Options(false), new TestIntelligenceModel())), new(db, BusinessOptions(limit)), IntelligenceTests.Options(false));

    private static async Task<Guid> Seed(ProblemDbContext db)
    {
        var now = DateTime.UtcNow;
        var user = new BusinessUser { Email = "research@example.test", Name = "Researcher" };
        db.BusinessUsers.Add(user);
        for (var i = 1; i <= 2; i++)
        {
            var id = "reddit-archive:t3_shop" + i;
            db.Contents.Add(new() { Id = id, PostId = id, ExternalId = "t3_shop" + i, Source = "reddit-archive", Kind = "Post",
                Title = "Vận hành cửa hàng nhỏ", Body = "Kinh nghiệm xử lý đơn hàng.", CreatedUtc = now.AddDays(-i), ExpiresUtc = now.AddHours(1) });
            db.Contents.Add(new() { Id = "reddit-archive:t1_shop" + i, PostId = id, ParentId = id, ExternalId = "t1_shop" + i, Source = "reddit-archive", Kind = "Comment",
                Body = i == 1 ? "Tôi phải chép đơn từ tin nhắn sang sổ." : "Khách đổi số lượng mà nhân viên không biết.", CreatedUtc = now.AddDays(-i), ExpiresUtc = now.AddHours(1) });
        }
        db.Contents.Add(new() { Id = "reddit-archive:t1_counter", ExternalId = "t1_counter", PostId = "reddit-archive:t3_shop1", ParentId = "reddit-archive:t1_shop1",
            Source = "reddit-archive", Kind = "Comment", Body = "Bên tôi dùng biểu mẫu chung là đủ.", CreatedUtc = now, ExpiresUtc = now.AddHours(1) });
        await db.SaveChangesAsync(); return user.Id;
    }

    [Theory]
    [InlineData("ý tưởng kinh doanh")]
    [InlineData("tình hình it hiện nay")]
    [InlineData("Ý TƯỞNG STARTUP?")]
    public void BroadQuestionsAskForScopeWithoutAi(string query)
    {
        var plan = ResearchPlanning.Plan(new(query)); Assert.Equal("needs_scope", plan.Status); Assert.NotEmpty(plan.Suggestions);
    }
    [Fact] public void FeedbackRequiresSpecificEntityAndYearDoesNotBecomeDateFilter()
    {
        Assert.Equal("needs_scope", ResearchPlanning.Plan(new("Feedback FPT", "feedback")).Status);
        Assert.Equal("ready", ResearchPlanning.Plan(new("Feedback AWS", "feedback", "AWS")).Status);
        var plan = ResearchPlanning.Plan(new("Phản hồi về FPT Internet trong năm 2027", Focus: "FPT Internet"));
        Assert.Equal("ready", plan.Status); Assert.Null(plan.Scope.From); Assert.Null(plan.Scope.To);
        Assert.Throws<ArgumentException>(() => ResearchPlanning.Plan(new("Q", Source: "fixture")));
    }
    [Fact] public void CitationValidationRejectsFabricationAndInvalidIds()
    {
        ResearchSource[] sources = [new("s1", "c", "p", "body", "Tôi mất một giờ nhập đơn.", "reddit", "p", null, null, false)];
        ResearchDraft Draft(ResearchQuote quote) => new("Có khó khăn", [new("Nhập đơn", "Người viết mất thời gian nhập đơn", "", "", "Phỏng vấn", [quote], [])]);
        ResearchAnswers.ValidateDraft(Draft(new("s1", "một giờ nhập đơn")), sources);
        Assert.Throws<AnalysisException>(() => ResearchAnswers.ValidateDraft(Draft(new("s1", "hai giờ")), sources));
        Assert.Throws<AnalysisException>(() => ResearchAnswers.ValidateDraft(Draft(new("missing", "một giờ")), sources));
    }

    [SqlFact] public async Task RawCommentsSynthesizeAcrossThreadsWithoutLegacyMentionsAndReplayDoesNotCharge()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var model = new FakeResearch(); var service = Service(f.Db, model);
        var answer = await service.Answer(Request(), user, false, default);
        Assert.Equal("limited", answer.Status); Assert.Empty(await f.Db.ProblemMentions.ToArrayAsync());
        var finding = Assert.Single(answer.Findings); Assert.Equal(2, finding.Conversations); Assert.Equal(2, finding.Evidence.Length); Assert.Single(finding.CounterEvidence);
        Assert.Equal(3, answer.Coverage.SampledComments); Assert.Equal(3, answer.Usage.Calls); Assert.Equal(30, answer.Usage.InputTokens);
        Assert.NotEmpty(finding.Inference); Assert.NotEmpty(finding.Hypothesis);
        var replay = await service.Answer(Request(), user, false, default);
        Assert.True(replay.Replayed); Assert.Equal(answer.Id, replay.Id); Assert.Equal(3, model.Calls);
        Assert.Single(await f.Db.BusinessUsage.Where(u => !u.Refunded).ToArrayAsync());
    }
    [SqlFact] public async Task OwnerIsolationAndQuotaApplyToAnswers()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var other = new BusinessUser { Email = "other@example.test", Name = "Other" };
        f.Db.BusinessUsers.Add(other); await f.Db.SaveChangesAsync(); var model = new FakeResearch(); var service = Service(f.Db, model, 1);
        var a = await service.Answer(Request(), user, false, default);
        var b = await service.Answer(Request(), other.Id, false, default); Assert.NotEqual(a.Id, b.Id); Assert.False(b.Replayed);
        var error = await Assert.ThrowsAsync<BusinessException>(() => service.Answer(new(Question with {Q="Cửa hàng nhỏ gặp khó khăn gì khi giao hàng?"},"new-key"), user, false, default));
        Assert.Equal(402, error.Status); Assert.Equal(6, model.Calls);
    }
    [SqlFact] public async Task SourceSuppressionPurgesStoredAnswerAndStopsReplay()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var model = new FakeResearch(); var service = Service(f.Db, model);
        var answer = await service.Answer(Request(), user, false, default);
        await new ContentStore(f.Db).SuppressAsync("reddit-archive:t1_shop1", default);
        var receipt = await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync(r => r.Id == answer.Id);
        Assert.Equal("Stale", receipt.State); Assert.Null(receipt.AnswerJson); Assert.Equal("[]", receipt.DependenciesJson);
        await Assert.ThrowsAsync<BusinessException>(() => service.Answer(Request(), user, false, default)); Assert.Equal(3, model.Calls);
    }
    [SqlFact] public async Task EditDuringVerificationCannotPublishStaleEvidenceAndRefundsFailure()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var model = new FakeResearch();
        model.BeforeVerify = async () => await f.Db.Contents.Where(c => c.Id == "reddit-archive:t1_shop1").ExecuteUpdateAsync(p => p.SetProperty(c => c.Body, "Nội dung thay đổi."));
        await Assert.ThrowsAsync<AnalysisException>(() => Service(f.Db, model).Answer(Request(), user, false, default));
        Assert.Null((await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync()).AnswerJson);
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
    }
    [SqlFact] public async Task IrrelevantSelectionDoesNotGenerateAnAnswer()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var model = new FakeResearch { SelectNone = true };
        var result = await Service(f.Db, model).Answer(Request(), user, false, default);
        Assert.Equal("insufficient", result.Status); Assert.Empty(result.Findings); Assert.Equal(1, model.Calls);
    }
    [SqlFact] public async Task SemanticReviewCanRejectAllFindingsEvenWhenQuotesMatch()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var model = new FakeResearch { RejectFindings = true };
        var result = await Service(f.Db, model).Answer(Request(), user, false, default);
        Assert.Equal("insufficient", result.Status); Assert.Empty(result.Findings); Assert.DoesNotContain("Thiếu phối hợp", result.Overview);
    }
    [SqlFact] public async Task FailedProviderIsRefundedButReceiptNeverRebillsOnRetry()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var model = new FakeResearch { FailSynthesis = true }; var service = Service(f.Db, model);
        await Assert.ThrowsAsync<AnalysisException>(() => service.Answer(Request(), user, false, default));
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
        await Assert.ThrowsAsync<BusinessException>(() => service.Answer(Request(), user, false, default)); Assert.Equal(2, model.Calls);
    }
    [SqlFact] public async Task EmptyCorpusAndScopeGuidanceDoNotSpendAllowance()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var model = new FakeResearch(); var service = Service(f.Db, model);
        var scope = await service.Answer(new(new("ý tưởng kinh doanh"), "scope"), user, false, default);
        Assert.Equal("needs_scope", scope.Status); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
        var empty = await service.Answer(new(Question with { Source = "youtube" }, "empty"), user, false, default);
        Assert.Equal("insufficient", empty.Status); Assert.Equal(0, model.Calls);
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
    }
    [SqlFact] public async Task ExpiredAndInterruptedResearchIsClearedAndInterruptedAllowanceRefunded()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var model = new FakeResearch(); var service = Service(f.Db, model);
        await service.Answer(Request(), user, false, default);
        await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Running").SetProperty(r => r.ExpiresUtc, DateTime.UtcNow.AddMinutes(-1)));
        await new ContentStore(f.Db).PurgeExpiredAsync(default);
        var receipt = await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync(); Assert.Null(receipt.AnswerJson); Assert.Equal("Stale", receipt.State);
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
    }
    [SqlFact] public async Task InFlightDuplicateCannotStartSecondProviderRun()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db); var model = new FakeResearch();
        model.BeforeVerify = async () => {
            await using var db = new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
            var error = await Assert.ThrowsAsync<BusinessException>(() => Service(db, new FakeResearch()).Answer(Request(), user, false, default));
            Assert.Equal(409, error.Status);
        };
        await Service(f.Db, model).Answer(Request(), user, false, default);
        Assert.Equal(3, model.Calls); Assert.Single(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact] public async Task SuppressionRefundsInterruptedResearchEvenIfWorkerNeverReturns()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Seed(f.Db);
        await Service(f.Db, new FakeResearch()).Answer(Request(), user, false, default);
        await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Running"));
        await new ContentStore(f.Db).SuppressAsync("reddit-archive:t1_shop1", default);
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
        var receipt = await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync();
        Assert.Equal("Stale", receipt.State); Assert.Null(receipt.AnswerJson);
    }

    internal sealed class FakeResearch : IResearchSynthesizer
    {
        public int Calls; public bool SelectNone, RejectFindings, FailSynthesis; public Func<Task>? BeforeVerify;
        private async Task Call(ExtractionObserver observer, CancellationToken ct) { await observer.BeforeRequest(ct); Calls++; await observer.RecordUsage(10, 5, ct); }
        public async Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver observer, CancellationToken ct)
        { await Call(observer, ct); return SelectNone ? [] : catalog.Select(c => c.Id).Take(4).ToArray(); }
        public async Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver observer, CancellationToken ct)
        {
            await Call(observer, ct); if (FailSynthesis) throw new AnalysisException("AiTransportFailure");
            var support = sources.Where(s => s.ContentId is "reddit-archive:t1_shop1" or "reddit-archive:t1_shop2").Select(s => new ResearchQuote(s.Id, s.Text)).ToArray();
            var counter = sources.Where(s => s.ContentId == "reddit-archive:t1_counter").Select(s => new ResearchQuote(s.Id, s.Text)).ToArray();
            return new("Thiếu phối hợp khi xử lý thay đổi đơn hàng.", [new("Chia sẻ trạng thái đơn hàng", "Có người phản ánh nhập lại và bỏ sót thay đổi đơn.",
                "Có thể khó khăn nằm ở việc phối hợp.", "Thử một luồng xác nhận thay đổi đơn đơn giản.", "Phỏng vấn và đo số thay đổi bị bỏ sót.", support, counter)]);
        }
        public async Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] sources, ResearchDraft draft, ExtractionObserver observer, CancellationToken ct)
        { await Call(observer, ct); if (BeforeVerify != null) await BeforeVerify(); return new(!RejectFindings, RejectFindings ? [] : [0]); }
    }
}

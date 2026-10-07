using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchRegressionTests
{
    private static ResearchAnswerService Service(ProblemDbContext db, Capture model, int limit = 1)
    {
        var options = IntelligenceTests.Options(false);
        return new(db, new(db, model, new(db, options, new TestIntelligenceModel())),
            new(db, new BusinessOptions { FreeSearchLimit = limit }), options);
    }
    private static Content Post(string id) => new()
    {
        Id = "hackernews:" + id, ExternalId = id, PostId = "hackernews:" + id, Kind = "Post", Source = "hackernews",
        Title = "Chi phí AWS", Body = "Trao đổi về sử dụng dịch vụ.", CreatedUtc = DateTime.UtcNow, ExpiresUtc = DateTime.UtcNow.AddHours(1)
    };
    private static Content Comment(Content post, string id, string text, string? parent = null) => new()
    {
        Id = "hackernews:" + id, ExternalId = id, PostId = post.Id, ParentId = parent ?? post.Id, Kind = "Comment", Source = "hackernews",
        Body = text, CreatedUtc = DateTime.UtcNow, ExpiresUtc = DateTime.UtcNow.AddHours(1)
    };
    private static ResearchAnswerRequest Request(string key = "same-request") => new(new("Chi phí AWS", "feedback", "AWS"), key);

    [Fact] public void UnaccentedQueryFindsOriginalVietnameseExcerptAndPreservesExactText()
    {
        var text = new string('x', 800) + " Tôi mất nhiều thời gian đối soát đơn hàng mỗi tối.";
        var result = ResearchRetrieval.Excerpt(text, new("doi soat don hang", Focus: "doi soat"), 120);
        Assert.Contains("đối soát đơn hàng", result); Assert.Contains(result, text);
    }
    [Fact] public void DecomposedVietnameseExcerptRetainsOriginalCombiningMarks()
    {
        var text = new string('x', 800) + " Tôi mất thời gian đối soát đơn hàng.".Normalize(System.Text.NormalizationForm.FormD);
        var result = ResearchRetrieval.Excerpt(text, new("doi soat", Focus: "đối soát"), 100);
        Assert.Contains("đối soát".Normalize(System.Text.NormalizationForm.FormD), result); Assert.Contains(result, text);
    }
    [SqlFact] public async Task ExpiredRequestReleasesQuotaOnRetryWithoutMaintenanceJob()
    {
        await using var f = await SqlTestDb.CreateAsync(); var post = Post("post"); f.Db.Contents.Add(post);
        var user = new BusinessUser { Email = "expired-research@example.test", Name = "Research" }; f.Db.BusinessUsers.Add(user);
        await f.Db.SaveChangesAsync(); var model = new Capture(); var service = Service(f.Db, model);
        await service.Answer(Request(), user.Id, false, default);
        await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Running").SetProperty(r => r.ExpiresUtc, DateTime.UtcNow.AddMinutes(-1)));
        var error = await Assert.ThrowsAsync<BusinessException>(() => service.Answer(Request(), user.Id, false, default));
        Assert.Equal(409, error.Status); Assert.DoesNotContain("đang chạy", error.Message);
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
        Assert.Equal("Stale", (await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync()).State);
        await service.Answer(Request("replacement"), user.Id, false, default);
        Assert.Single(await f.Db.BusinessUsage.Where(u => !u.Refunded).ToArrayAsync());
    }
    [SqlFact] public async Task FreshRequestReclaimsExpiredReservationBeforeQuotaCheck()
    {
        await using var f = await SqlTestDb.CreateAsync(); f.Db.Contents.Add(Post("post"));
        var user = new BusinessUser { Email = "new-research@example.test", Name = "Research" }; f.Db.BusinessUsers.Add(user);
        await f.Db.SaveChangesAsync(); var service = Service(f.Db, new());
        await service.Answer(Request(), user.Id, false, default);
        await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Running").SetProperty(r => r.ExpiresUtc, DateTime.UtcNow.AddMinutes(-1)));
        await service.Answer(Request("replacement"), user.Id, false, default);
        Assert.Single(await f.Db.BusinessUsage.Where(u => !u.Refunded).ToArrayAsync());
    }
    [SqlFact] public async Task SamplingCannotReintroduceForeignSourceComment()
    {
        await using var f = await SqlTestDb.CreateAsync(); var post = Post("post");
        f.Db.Contents.AddRange(post, Comment(post, "valid", "AWS dễ quản lý."));
        var wrong = Comment(post, "wrong", "SECRET WRONG SOURCE"); wrong.Id = "fixture:wrong"; wrong.Source = "fixture"; wrong.Score = 999;
        f.Db.Contents.Add(wrong); await f.Db.SaveChangesAsync(); var model = new Capture();
        var answer = await Service(f.Db, model).Answer(Request(), null, true, default);
        Assert.DoesNotContain(model.Catalog, c => c.Excerpt.Contains("SECRET WRONG SOURCE"));
        Assert.DoesNotContain(model.Sources, c => c.Source == "fixture");
        Assert.Equal(1, answer.Coverage.AvailableComments);
    }
    [SqlFact] public async Task ParentFromAnotherSelectedThreadCannotBecomeReplyContext()
    {
        await using var f = await SqlTestDb.CreateAsync(); var a = Post("a"); var b = Post("b");
        var foreign = Comment(b, "foreign", "AWS hoàn toàn bình thường.");
        var child = Comment(a, "child", "Tôi không đồng ý.", foreign.Id);
        f.Db.Contents.AddRange(a, b, foreign, child); await f.Db.SaveChangesAsync(); var model = new Capture();
        await Service(f.Db, model).Answer(Request(), null, true, default);
        Assert.Null(model.Sources.Single(s => s.ContentId == child.Id).ParentId);
    }
    [SqlFact] public async Task AnchorAlreadyUsedAsParentRetainsFullAnchorExcerptBudget()
    {
        await using var f = await SqlTestDb.CreateAsync(); var post = Post("post");
        var parent = Comment(post, "z-parent", "AWS " + new string('x', 800));
        var child = Comment(post, "a-child", "AWS phản hồi.", parent.Id); child.Score = 100;
        f.Db.Contents.AddRange(post, parent, child); await f.Db.SaveChangesAsync(); var model = new Capture();
        await Service(f.Db, model).Answer(Request(), null, true, default);
        Assert.Equal(650, model.Sources.Single(s => s.ContentId == parent.Id).Text.Length);
    }

    [SqlFact] public async Task EmptyAnswerAndRefundCommitTogetherBeforeApiReturns()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var user = new BusinessUser { Email = "atomic-refund@example.test", Name = "Research" }; f.Db.BusinessUsers.Add(user);
        var usage = new BusinessUsage { UserId = user.Id, PeriodStartUtc = DateTime.UtcNow };
        var run = new ResearchAnswerRun { OwnerKey = user.Id.ToString("N"), RequestKey = "empty", UsageId = usage.Id };
        f.Db.BusinessUsage.Add(usage); f.Db.ResearchAnswerRuns.Add(run); await f.Db.SaveChangesAsync();
        var options = IntelligenceTests.Options(false);
        var answers = new ResearchAnswers(f.Db, new Capture(), new(f.Db, options, new TestIntelligenceModel()));
        var result = await answers.ExecuteAsync(run, ResearchPlanning.Plan(Request().Question), default);
        Assert.Equal(0, result.Usage.Calls);
        Assert.Equal("Complete", (await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync()).State);
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
    }

    private sealed class Capture : IResearchSynthesizer
    {
        public ResearchCatalogItem[] Catalog = []; public ResearchSource[] Sources = [];
        private static async Task Call(ExtractionObserver observer, CancellationToken ct)
        { await observer.BeforeRequest(ct); await observer.RecordUsage(1, 1, ct); }
        public async Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver observer, CancellationToken ct)
        { await Call(observer, ct); Catalog = catalog; return catalog.Take(4).Select(c => c.Id).ToArray(); }
        public async Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver observer, CancellationToken ct)
        { await Call(observer, ct); Sources = sources; return new("", []); }
        public Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] sources, ResearchDraft draft, ExtractionObserver observer, CancellationToken ct)
            => throw new InvalidOperationException("Empty findings must not need verification");
    }
}

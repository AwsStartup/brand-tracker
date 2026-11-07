using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchBranchTests
{
    private static Content Post(string key = "p") => new() { Id = "hackernews:" + key, PostId = "hackernews:" + key,
        ExternalId = key, Source = "hackernews", Kind = "Post", Title = "Chi phí AWS", Body = "Kinh nghiệm giảm chi phí AWS.",
        ExpiresUtc = DateTime.UtcNow.AddDays(1), CreatedUtc = DateTime.UtcNow };
    private static Content Comment(Content post, string key, string body, string? parent = null, string? author = "tester") => new() {
        Id = "hackernews:" + key, PostId = post.Id, ParentId = parent ?? post.Id, ExternalId = key, Source = post.Source,
        Kind = "Comment", Body = body, Author = author, ExpiresUtc = post.ExpiresUtc, CreatedUtc = post.CreatedUtc };
    private static ResearchSource Source(Content c, CommentAssessment? assessment = null, bool truncated = false) => new(
        c.Id, c.Id, c.PostId!, "body", c.Body!, c.Source, c.ParentId, null, c.CreatedUtc, truncated, assessment);

    [Fact] public void ShortUnclassifiedReplySurvivesCompetitionFromHighPriorityIndependentComments()
    {
        var post = Post(); var root = Comment(post, "root", "Tôi mất 3 giờ mỗi ngày vì chi phí AWS tăng.");
        var reply = Comment(post, "reply", "Ổn rồi bạn.", root.Id);
        var rows = new[] { post, root, reply, Comment(post, "aaa-uncertain", "Theo dõi thêm.") }.Concat(Enumerable.Range(0, 60).Select(i =>
            Comment(post, "other" + i, $"Tôi mất {i + 1} giờ mỗi ngày vì phải xử lý lỗi AWS thủ công."))).ToDictionary(c => c.Id);
        var quality = CommentQuality.Assess(post, rows.Values, DateTime.UtcNow);
        Assert.DoesNotContain(reply.Id, CommentQuality.Select(quality, 24, [root.Id]));
        var picks = ResearchBranches.Select(quality, rows, 24, [root.Id]);
        Assert.Equal(24, picks.Length); Assert.Equal(24, picks.DistinctBy(p => p.ContentId).Count());
        Assert.Equal("connected-reply", Assert.Single(picks, p => p.ContentId == reply.Id).Selection);
        Assert.True(Array.FindIndex(picks, p => p.ContentId == root.Id) < Array.FindIndex(picks, p => p.ContentId == reply.Id));
        Assert.Equal(picks, ResearchBranches.Select(quality, rows.Reverse().ToDictionary(x => x.Key, x => x.Value), 24, [root.Id]));
        Assert.Empty(ResearchBranches.Select(quality, rows, 0));
    }

    [Fact] public void ActualPackedAncestorsDetermineContextNotAssessmentFlag()
    {
        var post = Post(); var root = Comment(post, "root", "Chi phí tăng"); var child = Comment(post, "child", "Đúng rồi", root.Id);
        var map = new[] { post, root, child }.ToDictionary(c => c.Id);
        var quality = CommentQuality.Assess(post, map.Values, DateTime.UtcNow);
        var source = Source(child, quality.Comments.Single(c => c.ContentId == child.Id));
        Assert.True(source.Assessment!.ContextComplete);
        ResearchSource Annotate(params ResearchSource[] s) => ResearchBranches.Annotate(s, map, new Dictionary<string, string>()).Single(x => x.ContentId == child.Id);
        var partial = Annotate(Source(post), source);
        Assert.Equal(root.Id, partial.Branch!.RootId); Assert.Equal("outside-sample", partial.Branch.Status); Assert.False(partial.Branch.ParentIncluded);
        Assert.Equal("partial-text", Annotate(Source(post), Source(root, truncated: true), source).Branch!.Status);
        var complete = Annotate(Source(post), Source(root), source);
        Assert.Equal("complete", complete.Branch!.Status); Assert.True(complete.Branch.ParentIncluded);
        Assert.Equal([root.Id, post.Id], complete.Branch.AncestorIds);
    }

    [Fact] public void ForeignParentsCyclesAndDepthLimitDoNotInventRoots()
    {
        var post = Post(); var other = Post("other"); var foreign = Comment(other, "foreign", "Other thread");
        var broken = Comment(post, "broken", "Đúng", foreign.Id);
        var a = Comment(post, "a", "a", "hackernews:b"); var b = Comment(post, "b", "b", a.Id);
        var rows = new List<Content> { post, other, foreign, broken, a, b }; var parent = post.Id;
        for (var i = 0; i < 15; i++) { var c = Comment(post, "deep" + i, "reply", parent); rows.Add(c); parent = c.Id; }
        var annotated = ResearchBranches.Annotate(rows.Select(c => Source(c)).ToArray(), rows.ToDictionary(c => c.Id), new Dictionary<string, string>());
        foreach (var (id, status) in new[] { (broken.Id, "missing-parent"), (a.Id, "cycle"), (parent, "depth-limit") }) {
            var branch = annotated.Single(s => s.ContentId == id).Branch!;
            Assert.Equal(status, branch.Status); Assert.Null(branch.RootId);
        }
        var coverage = ResearchBranches.Coverage(annotated, rows.ToDictionary(c => c.Id), true);
        Assert.True(coverage.ScanLimited); Assert.True(coverage.UnresolvedComments >= 3);
        Assert.DoesNotContain(coverage.Samples, s => s.RootId == broken.Id || s.RootId == a.Id);
    }

    [Fact] public void BasisCountsDistinctCommentsAndKeepsUnknownAuthorsUnknown()
    {
        var post = Post(); var a = Comment(post, "a", "Tôi mất 3 giờ nhập thủ công", author: "same");
        var b = Comment(post, "b", a.Body!, a.Id, "same"); var c = Comment(post, "c", "Bên tôi đã xử lý được", a.Id, "[deleted]");
        var rows = new[] { post, a, b, c }.ToDictionary(x => x.Id); var q = CommentQuality.Assess(post, rows.Values, DateTime.UtcNow);
        var sources = ResearchBranches.Annotate(rows.Values.Select(x => Source(x, q.Comments.SingleOrDefault(s => s.ContentId == x.Id))).ToArray(), rows, new Dictionary<string, string>());
        var finding = new ResearchFindingDraft("Task", "Observation", "", "", "",
            [new(a.Id, a.Body!), new(a.Id, "3 giờ"), new(b.Id, b.Body!), new(post.Id, post.Body!)], [new(c.Id, c.Body!)]);
        var basis = ResearchBranches.Basis(finding, sources);
        Assert.Equal(2, basis.SupportingComments); Assert.Equal(1, basis.CounterComments); Assert.Equal(3, basis.CitedComments);
        Assert.Equal(1, basis.CitedPosts); Assert.Equal(1, basis.Branches); Assert.Equal(1, basis.KnownAuthorHandles);
        Assert.Equal(1, basis.UnknownAuthorComments); Assert.Equal(1, basis.RepeatedTextComments); Assert.Equal(0, basis.IncompleteContextComments);
        var coverage = ResearchBranches.Coverage(sources, rows, false);
        Assert.Equal(1, coverage.InspectedBranches); Assert.Equal(3, Assert.Single(coverage.Samples).SampledComments);
    }

    [SqlFact] public async Task BranchProvenancePersistsReplaysAndInvalidatesOnReplyChanges()
    {
        await using var f = await SqlTestDb.CreateAsync(); var post = Post();
        var root = Comment(post, "root", "AWS tốn thêm 2 giờ đối soát hóa đơn.");
        var reply = Comment(post, "reply", "Bên tôi đã xử lý bằng cảnh báo ngân sách.", root.Id, "second");
        f.Db.Contents.AddRange(post, root, reply); await f.Db.SaveChangesAsync();
        var model = new Capture(); var options = IntelligenceTests.Options(false);
        var service = new ResearchAnswerService(f.Db, new(f.Db, model, new(f.Db, options, new TestIntelligenceModel())), new(f.Db, new BusinessOptions()), options);
        var request = new ResearchAnswerRequest(new("Chi phí AWS", "feedback", "AWS", PostIds: [post.Id]), "branch-test");
        var answer = await service.Answer(request, null, true, default);
        Assert.Equal(3, answer.Usage.Calls); Assert.Equal(1, answer.Coverage.Branches!.SampledBranches);
        var finding = Assert.Single(answer.Findings); Assert.Equal(2, finding.Basis!.CitedComments);
        Assert.Equal(root.Id, Assert.Single(finding.CounterEvidence).Branch!.RootId);
        var replay = await service.Answer(request, null, true, default);
        Assert.True(replay.Replayed); Assert.Equal(finding.Basis, replay.Findings[0].Basis); Assert.Equal(3, model.Calls);
        Assert.Contains("branches", (await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync()).AnswerJson!);
        f.Db.ChangeTracker.Clear(); reply.Body = "Tôi đã sửa lại lời phản hồi.";
        await new ContentStore(f.Db).UpsertAsync(reply, default);
        await f.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<BusinessException>(() => service.Answer(request, null, true, default)); Assert.Equal(3, model.Calls);
    }

    [SqlFact] public async Task MultiPostPackingStaysWithinTextBudgetAndReportsIncompletePaths()
    {
        await using var f = await SqlTestDb.CreateAsync();
        for (var p = 0; p < 4; p++) {
            var post = Post("p" + p); f.Db.Contents.Add(post); var parent = post.Id;
            for (var i = 0; i < 40; i++) {
                var c = Comment(post, $"p{p}c{i:00}", "AWS Tôi mất 3 giờ vì phải nhập thủ công. " + new string('x', 800), parent);
                f.Db.Contents.Add(c); parent = c.Id;
            }
        }
        await f.Db.SaveChangesAsync(); var model = new Capture { Empty = true }; var options = IntelligenceTests.Options(false);
        var service = new ResearchAnswerService(f.Db, new(f.Db, model, new(f.Db, options, new TestIntelligenceModel())), new(f.Db, new BusinessOptions()), options);
        var answer = await service.Answer(new(new("Chi phí AWS", "feedback", "AWS"), "bounded"), null, true, default);
        Assert.True(model.Sources.Sum(s => s.Text.Length) <= 26000); Assert.Equal(4, answer.Coverage.SelectedPosts);
        Assert.Equal(4, model.Sources.Where(s => s.ContentId != s.PostId).Select(s => s.PostId).Distinct().Count());
        Assert.True(answer.Coverage.Truncated); Assert.True(answer.Coverage.Branches!.IncompleteSampledComments > 0);
        Assert.Equal(2, model.Calls);
    }

    [Theory] [InlineData("OpenAI")] [InlineData("Gemini")]
    public async Task ProviderSynthesisAndAuditReceiveActualBranchStatus(string provider)
    {
        var options = IntelligenceTests.Options(false); options.Extraction.Provider = provider;
        var handler = new SequenceAiHandler(provider, """{"overview":"","findings":[]}""", """{"overviewSupported":false,"supportedFindings":[]}""");
        var model = new AiProvider(new(handler), options); var post = Post(); var child = Comment(post, "c", "Đúng", "missing");
        var sources = ResearchBranches.Annotate([Source(child)], new[] { post, child }.ToDictionary(c => c.Id), new Dictionary<string, string>());
        var observer = new ExtractionObserver(_ => Task.CompletedTask, (_, _, _) => Task.CompletedTask);
        var draft = await model.SynthesizeAsync(new("Chi phí AWS"), sources, observer, default);
        await model.VerifyAsync(new("Chi phí AWS"), sources, draft, observer, default);
        Assert.All(handler.Bodies, body => { Assert.Contains("missing-parent", body); Assert.Contains("branch", body); });
    }

    private sealed class Capture : IResearchSynthesizer
    {
        public int Calls; public bool Empty; public ResearchSource[] Sources = [];
        private async Task Call(ExtractionObserver o, CancellationToken ct) { await o.BeforeRequest(ct); Calls++; await o.RecordUsage(1, 1, ct); }
        public async Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver o, CancellationToken ct)
        { await Call(o, ct); return catalog.Take(4).Select(c => c.Id).ToArray(); }
        public async Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver o, CancellationToken ct)
        {
            await Call(o, ct); Sources = sources; if (Empty) return new("", []);
            var a = sources.Single(s => s.ContentId == "hackernews:root"); var b = sources.Single(s => s.ContentId == "hackernews:reply");
            return new("Cần đối soát, có người đã xử lý bằng cảnh báo.", [new("Đối soát", "Người viết báo tốn thời gian", "", "", "Phỏng vấn",
                [new(a.Id, a.Text)], [new(b.Id, b.Text)])]);
        }
        public async Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] sources, ResearchDraft draft, ExtractionObserver o, CancellationToken ct)
        { await Call(o, ct); return new(true, [0]); }
    }
}

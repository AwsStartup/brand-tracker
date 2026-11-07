using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class CommentQualityTests
{
    private static Content Post() => new() { Id = "hackernews:p", ExternalId = "p", PostId = "hackernews:p", Kind = "Post", Source = "hackernews",
        Title = "Chi phí AWS cho doanh nghiệp", Body = "Trao đổi về trải nghiệm và cách xử lý", ExpiresUtc = DateTime.UtcNow.AddHours(1) };
    private static Content Comment(string id, string text, int? score = null, string? parent = null) => new() {
        Id = "hackernews:" + id, ExternalId = id, PostId = "hackernews:p", ParentId = parent ?? "hackernews:p", Source = "hackernews",
        Kind = "Comment", Body = text, Score = score, ExpiresUtc = DateTime.UtcNow.AddHours(1) };
    private static CommentQualityReport Assess(params Content[] comments) => CommentQuality.Assess(Post(), comments, DateTime.UtcNow);

    [Fact] public void ConcreteLowReactionExperienceOutranksViralNoise()
    {
        var report = Assess(Comment("experience", "Tôi mất 3 giờ vì lỗi thanh toán, đã thử đổi thẻ nhưng vẫn thất bại", 0), Comment("viral", "haha", 1000000));
        var useful = report.Comments.Single(c => c.ContentId.EndsWith("experience"));
        Assert.True(useful.Priority > report.Comments.Single(c => c.ContentId.EndsWith("viral")).Priority);
        Assert.Contains("experience-candidate", useful.Roles); Assert.Null(useful.Confidence);
        Assert.All(report.Comments, c => Assert.Equal("Unknown", c.Authenticity));
    }
    [Fact] public void ShortRepliesPreserveAncestryAndDoNotInheritExperiences()
    {
        var report = Assess(Comment("a", "Tôi mất 3 giờ vì lỗi AWS"), Comment("b", "Mình cũng vậy", parent:"hackernews:a"), Comment("c", "Không đồng ý", parent:"hackernews:b"));
        var reply = report.Comments.Single(c => c.ContentId == "hackernews:b");
        Assert.Equal("Uncertain", reply.Value); Assert.Equal(1, reply.Experience);
        Assert.Contains("agreement-context-required", reply.Roles); Assert.True(reply.ContextComplete);
        Assert.Equal(new[] { "hackernews:b", "hackernews:a" }, report.Comments.Single(c => c.ContentId == "hackernews:c").Ancestors);
    }
    [Fact] public void CyclesForeignParentsAndDeletedCommentsAreNotTrusted()
    {
        var deleted = Comment("deleted", "SECRET"); deleted.Availability = "Deleted";
        var foreign = Comment("foreign", "Foreign", parent:"hackernews:p"); foreign.Source = "facebook";
        var report = Assess(deleted, foreign, Comment("cycle", "yes", parent:"hackernews:cycle"), Comment("child", "yes", parent:foreign.Id));
        Assert.Equal(2, report.Observed); Assert.Equal(2, report.ContextMissing);
        Assert.All(report.Comments, c => Assert.Empty(c.Ancestors));
        var post = Post(); post.ExpiresUtc = DateTime.UtcNow.AddMinutes(-1);
        Assert.Empty(CommentQuality.Assess(post, [Comment("x", "live")], DateTime.UtcNow).Comments);
    }
    [Fact] public void MissingMetricsAreUnknownAndMagnitudeCannotDominatePriority()
    {
        var report = Assess(Comment("unknown", "Tôi mất 3 giờ vì lỗi"), Comment("zero", "Tôi mất 3 giờ vì lỗi", 0), Comment("million", "Tôi mất 3 giờ vì lỗi", 1000000));
        var unknown = report.Comments.Single(c => c.ContentId.EndsWith("unknown"));
        Assert.Null(unknown.EngagementCount); Assert.Null(unknown.EngagementPercentile);
        Assert.InRange(report.Comments.Max(c => c.Priority) - report.Comments.Min(c => c.Priority), 0, 5);
    }
    [Fact] public void SamplingRetainsCounterpointsSolutionsAndUnknownsDespiteDuplicateFlood()
    {
        var rows = Enumerable.Range(0, 100).Select(i => Comment("spam" + i, "Tôi mất 3 giờ vì lỗi thanh toán, đã thử đổi thẻ", 999)).ToList();
        rows.AddRange([Comment("counter", "Không đồng ý, bên mình thanh toán được"), Comment("solution", "Chuyển sang thẻ khác là giải quyết được"), Comment("uncertain", "Mã xác thực cũ mới là nguyên nhân")]);
        var report = Assess(rows.ToArray()); var selected = CommentQuality.Select(report, 6);
        Assert.Contains("hackernews:counter", selected); Assert.Contains("hackernews:solution", selected); Assert.Contains("hackernews:uncertain", selected);
        Assert.Equal(100, report.RepeatedComments);
        Assert.Equal(selected, CommentQuality.Select(Assess(rows.AsEnumerable().Reverse().ToArray()), 6));
    }
    [Theory]
    [InlineData("Không hài lòng", "Unknown")]
    [InlineData("Không tệ", "Unknown")]
    [InlineData("Thông tin tài khoản", "Unknown")]
    [InlineData("Rất hữu ích", "PositiveCue")]
    [InlineData("Tôi thất vọng", "NegativeCue")]
    public void SentimentIsCueOrAbstentionNotForcedNeutral(string text, string expected)
        => Assert.Equal(expected, Assess(Comment("x", text)).Comments[0].Sentiment);

    [Fact] public void ReactionUpdatesInvalidateAssessmentDependentRevisions()
    {
        var c = Comment("x", "AWS", 1); var before = Intelligence.Revision(c); c.Score = 2;
        Assert.NotEqual(before, Intelligence.Revision(c)); before = Intelligence.Revision(c);
        c.RawJson = "{\"engagement\":{\"metrics\":{\"likes\":{\"count\":4}}}}";
        Assert.NotEqual(before, Intelligence.Revision(c));
    }
    [Fact] public void MemberCanReadQualityButCannotStartUnmeteredAnalysis()
    {
        Assert.True(BusinessAccess.MemberRoute("GET", "/api/threads/hackernews:p/comment-quality"));
        Assert.False(BusinessAccess.MemberRoute("POST", "/api/threads/hackernews:p/comment-quality"));
        Assert.False(BusinessAccess.MemberRoute("POST", "/api/threads/hackernews:p/analyses"));
    }
    [SqlFact] public async Task ResearchReceivesQualityAndMultiHopContextWithoutExtraProviderCalls()
    {
        await using var f = await SqlTestDb.CreateAsync(); var post = Post();
        f.Db.Contents.AddRange(post, Comment("a", "Tôi mất 3 giờ vì lỗi AWS"), Comment("b", "Đã thử chuyển sang AWS khác", parent:"hackernews:a"),
            Comment("c", "Không đồng ý vì cần kiểm tra tài khoản", parent:"hackernews:b"));
        await f.Db.SaveChangesAsync(); var model = new Capture(); var options = IntelligenceTests.Options(false);
        var run = new ResearchAnswerRun { RequestKey = "quality", OwnerKey = "test", RequestHash = "test" };
        f.Db.ResearchAnswerRuns.Add(run); await f.Db.SaveChangesAsync();
        var result = await new ResearchAnswers(f.Db, model, new(f.Db, options, new TestIntelligenceModel())).ExecuteAsync(run,
            ResearchPlanning.Plan(new("Chi phí AWS có vấn đề gì?", "feedback", "AWS", PostIds:[post.Id])), default);
        Assert.Equal(2, result.Usage.Calls); Assert.Equal(3, result.Coverage.SampledComments);
        Assert.All(model.Sources.Where(s => s.ContentId != post.Id), s => Assert.NotNull(s.Assessment));
        Assert.Equal("hackernews:b", model.Sources.Single(s => s.ContentId == "hackernews:c").ParentId);
        Assert.Contains(model.Sources, s => s.ContentId == "hackernews:a");
        var saved = await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync();
        Assert.Equal("Complete", saved.State);
    }
    private sealed class Capture : IResearchSynthesizer
    {
        public ResearchSource[] Sources = [];
        private static async Task Call(ExtractionObserver o, CancellationToken ct) { await o.BeforeRequest(ct); await o.RecordUsage(1, 1, ct); }
        public async Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver o, CancellationToken ct)
        { await Call(o, ct); return catalog.Select(c => c.Id).ToArray(); }
        public async Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver o, CancellationToken ct)
        { await Call(o, ct); Sources = sources; return new("", []); }
        public Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] s, ResearchDraft d, ExtractionObserver o, CancellationToken ct)
            => throw new InvalidOperationException();
    }
}

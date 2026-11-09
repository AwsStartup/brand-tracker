using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class QualityPolicyTests
{
    private static Dictionary<string, JsonElement> Values(CommentQualityPolicy? policy = null) =>
        JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(policy ?? new(), Intelligence.Json))!;
    private static SystemConfigService Config(ProblemDbContext db) => new(db, new(db));
    private static Task<BusinessUser> Account(ProblemDbContext db, string role = "Admin") =>
        new AccountService(db, new(db, new())).Register(new(Guid.NewGuid() + "@example.test", "Quality", "quality-config-password-123"), default, role);
    private static Content Post() => new() { Id = "post", ExternalId = "post", PostId = "post", Source = "preview", Kind = "Post", Title = "AWS cost", ExpiresUtc = DateTime.UtcNow.AddHours(1) };
    private static Content Comment(string id, string text, string? author = null) => new() {
        Id = id, ExternalId = id, PostId = "post", ParentId = "post", Source = "preview", Kind = "Comment", Body = text, Author = author, ExpiresUtc = DateTime.UtcNow.AddHours(1) };

    [Fact]
    public void DefaultScoresAndSelectionRemainDeterministicWhileCustomPolicyChangesOnlyWeights()
    {
        var comments = new[] { Comment("a", "Tôi mất 3 giờ vì lỗi thanh toán, đã thử đổi thẻ nhưng vẫn thất bại"), Comment("b", "haha"), Comment("c", "Tôi mất 3 giờ vì lỗi thanh toán, đã thử đổi thẻ nhưng vẫn thất bại") };
        var report = CommentQuality.Assess(Post(), comments, DateTime.UtcNow);
        foreach (var c in report.Comments)
        {
            var expected = (int)Math.Round(10 * c.Specificity + 10 * c.Experience + 10 * c.Reasoning + 7.5 * c.Actionability + (c.ContextComplete ? 10 : 0));
            Assert.Equal(expected, c.Priority); Assert.Equal(CommentQuality.Version, c.Method);
            Assert.Null(c.EngagementCount); Assert.Null(c.EngagementPercentile);
        }
        var custom = new CommentQualityPolicy(SpecificityWeight: 0, ExperienceWeight: 0, ReasoningWeight: 0, ActionabilityWeight: 0, ContextWeight: 0, EngagementWeight: 0);
        var changed = CommentQuality.Assess(Post(), comments, DateTime.UtcNow, custom);
        Assert.All(changed.Comments, c => Assert.Equal(0, c.Priority));
        Assert.Equal(custom.Fingerprint(), changed.PolicyHash); Assert.NotEqual(report.Version, changed.Version);
        Assert.Equal(report.Comments.Select(c => c.Roles), changed.Comments.Select(c => c.Roles));
        Assert.Equal(CommentQuality.Select(changed, 3), CommentQuality.Select(CommentQuality.Assess(Post(), comments.Reverse(), DateTime.UtcNow, custom), 3));
        Assert.All(changed.Comments, c => { Assert.Equal("Unknown", c.Authenticity); Assert.Null(c.Confidence); });
    }

    [Fact]
    public void DiversityUsesReportPolicyAndAlwaysKeepsEmptyTextOut()
    {
        CommentAssessment Row(string id, int priority, string duplicate) => new(id, id, null, priority, "Candidate", "Unknown", "Unknown", [], 1, 0, 0, 0, true, [], 0, null, null, duplicate, 1, []);
        var rows = new[] { Row("a", 100, "dup"), Row("b", 90, "dup"), Row("c", 80, "other"), Row("empty", 1000, "empty") with { Value = "NoText" } };
        var report = new CommentQualityReport("post", CommentQuality.Version, 4, 3, 0, 2, 3, rows);
        Assert.Equal(new[] { "a", "c" }, CommentQuality.Select(report, 2));
        Assert.Equal(new[] { "a", "b" }, CommentQuality.Select(report with { Policy = new(DuplicatePenalty: 0) }, 2));
    }

    [Fact]
    public void ValidationRejectsUnknownMissingNonNumberRangeAndNonHalfSteps()
    {
        var values = Values(); values.Remove("seedBonus"); Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("quality", values));
        values = Values(); values["extra"] = JsonSerializer.SerializeToElement(1); Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("quality", values));
        foreach (var value in new object[] { "NaN", -1, 30.5, 0.1, double.MaxValue })
        {
            values = Values(); values["specificityWeight"] = JsonSerializer.SerializeToElement(value);
            Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("quality", values));
        }
        Assert.Throws<ArgumentException>(() => new CommentQualityPolicy(EngagementWeight: double.NaN).Validate());
        var reversed = Values().Reverse().ToDictionary(x => x.Key, x => x.Value);
        Assert.Equal(SystemConfigService.Normalize("quality", Values()), SystemConfigService.Normalize("quality", reversed));
    }

    [SqlFact]
    public async Task DraftPublishAndRollbackKeepOldSnapshotsAndExposeActualFields()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db); var config = Config(f.Db);
        var reader = new QualityPolicies(f.Db); var initial = reader.Snapshot();
        var draft = await config.Save(admin.Id, "quality", new(0, Values(new(DuplicatePenalty: 0))), false, default);
        Assert.Equal(0, new QualityPolicies(f.Db).Snapshot().Revision);
        var first = await config.Save(admin.Id, "quality", new(0, Values(new(DuplicatePenalty: 0))), true, default);
        Assert.Equal(65, reader.Snapshot().Policy.DuplicatePenalty);
        Assert.Same(initial, reader.Snapshot());
        Assert.Equal(0, new QualityPolicies(f.Db).Snapshot().Policy.DuplicatePenalty);
        var second = await config.Save(admin.Id, "quality", new(first.Revision, Values()), true, default);
        var restored = await config.Rollback(admin.Id, "quality", new(second.Revision, first.Revision), default);
        Assert.Equal(0, new QualityPolicies(f.Db).Snapshot().Policy.DuplicatePenalty);
        Assert.Equal(first.Revision, restored.RestoredFrom);
        using var catalogue = JsonDocument.Parse(JsonSerializer.Serialize(await config.List(admin.Id, default), Intelligence.Json));
        var group = catalogue.RootElement.GetProperty("groups").EnumerateArray().Single(g => g.GetProperty("kind").GetString() == "quality");
        Assert.Equal("Available", group.GetProperty("status").GetString()); Assert.Equal(10, group.GetProperty("fields").GetArrayLength());
        Assert.All(group.GetProperty("fields").EnumerateArray(), field => Assert.Equal(0.5, field.GetProperty("step").GetDouble()));
        Assert.Equal(4, group.GetProperty("history").GetArrayLength()); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact]
    public async Task ScopedRuntimeAndReuseFingerprintChangeTogetherWithoutChangingEmbeddingSpace()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db);
        var services = new ServiceCollection(); services.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(f.Db.Database.GetConnectionString()));
        services.AddSingleton<IDataProtectionProvider>(new EphemeralDataProtectionProvider()); services.AddRuntimeIntelligence(new());
        using var provider = services.BuildServiceProvider(new ServiceProviderOptions { ValidateScopes = true, ValidateOnBuild = true });
        using var old = provider.CreateScope(); var before = old.ServiceProvider.GetRequiredService<IntelligenceOptions>();
        var beforeKey = ResearchReuse.Key(new("AWS"), before);
        await Config(f.Db).Save(admin.Id, "quality", new(0, Values(new(ExperienceWeight: 30))), true, default);
        using var next = provider.CreateScope(); var after = next.ServiceProvider.GetRequiredService<IntelligenceOptions>();
        Assert.Same(after.Quality, next.ServiceProvider.GetRequiredService<CommentQualityPolicy>());
        Assert.NotEqual(beforeKey, ResearchReuse.Key(new("AWS"), after)); Assert.Equal(beforeKey, ResearchReuse.Key(new("AWS"), before));
        Assert.Equal(before.Embedding.Space, after.Embedding.Space);
        var graph = ConversationGraph.Build(Post(), [Comment("a", "Tôi mất 3 giờ vì lỗi AWS")], [], "Ready", policy: after.Quality);
        Assert.Equal(after.Quality.Method(), graph.RankingVersion);
        Assert.Equal(graph.RankingVersion, GraphObservations.MergePosts([graph], 1).RankingVersion);
        Assert.Equal(after.Quality.Method(), CommentQuality.Assess(Post(), [Comment("a", "Tôi mất 3 giờ vì lỗi AWS")], DateTime.UtcNow, after.Quality).Version);
    }

    [SqlFact]
    public async Task PreviewIsAdminOnlyBoundedReadOnlyAndUsesCurrentAndCandidateWithUnknownMetrics()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db); var member = await Account(f.Db, "Member");
        var preview = new QualityPolicyPreview(Config(f.Db), new(f.Db));
        var input = new QualityPreviewInput(0, Values(new(ContextWeight: 0)), "AWS", [new("a", "haha"), new("b", "Tôi mất 3 giờ vì lỗi AWS", "missing")], 1);
        var result = await preview.Read(admin.Id, input, default);
        Assert.Equal(2, result.Observed); Assert.NotEqual(result.CurrentHash, result.CandidateHash);
        Assert.False(result.Rows.Single(r => r.Id == "b").ContextComplete);
        Assert.Equal(10, result.Rows.Single(r => r.Id == "a").BeforePriority); Assert.Equal(0, result.Rows.Single(r => r.Id == "a").AfterPriority);
        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => preview.Read(member.Id, input, default))).Status);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => preview.Read(admin.Id, input with { ExpectedRevision = 9 }, default))).Status);
        await Assert.ThrowsAsync<ArgumentException>(() => preview.Read(admin.Id, input with { Samples = [new("x", "one"), new("x", "two")] }, default));
        await Assert.ThrowsAsync<ArgumentException>(() => preview.Read(admin.Id, input with { Limit = 51 }, default));
        var cyclic = await preview.Read(admin.Id, input with { Samples = [new("a", "hello", "b"), new("b", "world", "a")] }, default);
        Assert.All(cyclic.Rows, r => Assert.False(r.ContextComplete));
        Assert.Empty(await f.Db.Set<SystemConfigRevision>().ToArrayAsync()); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
        Assert.Empty(await f.Db.Contents.ToArrayAsync());
        await f.Db.BusinessUsers.Where(u => u.Id == admin.Id).ExecuteUpdateAsync(p => p.SetProperty(u => u.Disabled, true));
        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => preview.Read(admin.Id, input, default))).Status);
    }

    [SqlFact]
    public async Task LegacySubmissionFingerprintFitsSqlWithCustomPolicyAndJev()
    {
        await using var f = await SqlTestDb.CreateAsync();
        f.Db.Contents.AddRange(Post(), Comment("a", "Tôi mất 3 giờ vì lỗi AWS"));
        await f.Db.SaveChangesAsync();
        var options = new IntelligenceOptions { Enabled = true, Quality = new(ExperienceWeight: 30),
            Extraction = new() { Model = "test", ApiKey = "synthetic", Revision = new string('r', 32) },
            Jev = new() { Enabled = true, ApiKey = "synthetic" } };
        var model = new TestIntelligenceModel();
        var intelligence = new ThreadIntelligence(f.Db, options, model, model);
        var run = await intelligence.SubmitAsync("post", new(2), "quality-sql-fingerprint", default);
        Assert.True(run.PipelineVersion.Length <= 200);
        Assert.Contains("-extractive/", run.PipelineVersion);
        Assert.NotEmpty(await f.Db.AnalysisUnits.ToArrayAsync());
    }

    [SqlFact]
    public async Task ConcurrentPublishesHaveOneWinnerAndStaleRevisionCannotOverwrite()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db);
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task<int> Publish(double value) {
            await using var db = new ProblemDbContext(options);
            try { await Config(db).Save(admin.Id, "quality", new(0, Values(new(SeedBonus: value))), true, default); return 200; }
            catch (BusinessException e) { return e.Status; }
        }
        Assert.Equal(new[] { 200, 409 }, (await Task.WhenAll(Publish(5), Publish(15))).Order().ToArray());
        Assert.Single(await f.Db.Set<SystemConfigRevision>().ToArrayAsync());
    }
}

using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class BrandTrackerScopeTests
{
    [Theory]
    [InlineData("startup")]
    [InlineData("general")]
    [InlineData("unknown")]
    public void RetiredModesAreRejectedEvenWhenPostIdsAndBrandAreProvided(string mode)
    {
        Assert.Throws<ArgumentException>(() => ResearchPlanning.Plan(new(
            "Theo dõi vấn đề", mode, "FPT Internet", PostIds: ["youtube:v_abcdefghijk"])));
    }

    [Theory]
    [InlineData("AWS")]
    [InlineData("FPT Internet")]
    [InlineData("Minh An — @minhan.creator (nhân vật mô phỏng)")]
    public void ProductBusinessAndPublicPersonalBrandUseTheSameScope(string target)
    {
        var plan = ResearchPlanning.Plan(new("Phản hồi về dịch vụ và cách cải thiện?", Focus: "  " + target + "  "));
        Assert.Equal("ready", plan.Status);
        Assert.Equal(target, plan.Scope.Focus);
        Assert.Equal("feedback", plan.Scope.Mode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task MissingBrandStopsBeforeAiDatabaseOrQuota(string? focus)
    {
        // Null dependencies intentionally fail if scope validation touches a provider or storage.
        var service = new ResearchAnswerService(null!, null!, null!, new());
        var answer = await service.Answer(new(new("Đang gặp vấn đề gì?", Focus: focus), "scope-only"), null, false, default);
        Assert.Equal("needs_scope", answer.Status);
        Assert.Equal(0, answer.Usage.Calls);
        Assert.Empty(answer.Findings);
        Assert.Null(answer.Id);
    }

    [Fact]
    public void LiveCollectionRequiresBrandEvenWithoutAiAndTrimsValidBrand()
    {
        var request = new LiveResearchRequest("Phản hồi?", ["youtube"], "scope");
        Assert.Throws<ArgumentException>(() => LiveResearchService.Validate(request));
        Assert.Throws<ArgumentException>(() => LiveResearchService.Validate(request with { Focus = "A\nB" }));
        Assert.Throws<ArgumentException>(() => LiveResearchService.Validate(request with { Focus = new string('a', 121) }));
        Assert.Equal("FPT Internet", LiveResearchService.Validate(request with { Focus = "  FPT Internet  " }).Focus);
    }

    [Fact]
    public void NativeQueryKeepsBrandWhenKeywordsAreGenericOrAtTheLengthLimit()
    {
        Assert.Equal("AWS chi phí", ResearchPlanning.BrandSearchQuery(" AWS ", "chi phí"));
        Assert.Equal("aws chi phí", ResearchPlanning.BrandSearchQuery("AWS", "aws chi phí"));
        var result = ResearchPlanning.BrandSearchQuery("FPT Internet", new string('x', 650));
        Assert.StartsWith("FPT Internet ", result);
        Assert.Equal(650, result.Length);
    }
}

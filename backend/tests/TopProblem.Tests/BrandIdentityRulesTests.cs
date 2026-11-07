using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class BrandIdentityRulesTests
{
    internal static BrandIdentityDefinition Aws() => new()
    {
        CanonicalName = "Amazon Web Services", ReviewStatus = "Approved",
        Aliases = [new("AWS", RequiresContext: true, Status: "Approved"), new("S3", "Product", true, "Approved"), new("Lambda", "Product", true, "Approved")],
        ContextTerms = ["cloud", "EC2", "billing", "Amazon"], Exclusions = ["American Welding Society", "tổ chức hàn"], Domains = ["aws.amazon.com"]
    };
    internal static BrandIdentityDefinition Software() => new()
    {
        CanonicalName = "FPT Software", ReviewStatus = "Approved", Aliases = [new("FSoft", Status: "Approved"), new("FPT", RequiresContext: true)],
        ContextTerms = ["outsourcing"], Exclusions = ["FPT Telecom", "FPT University", "FPT IS"], Domains = ["fptsoftware.com"]
    };
    internal static BrandIdentityDefinition University() => new()
    {
        CanonicalName = "FPT University", ReviewStatus = "Approved", Aliases = [new("Đại học FPT", Status: "Approved"), new("FPTU", Status: "Approved"), new("FPT", RequiresContext: true)],
        ContextTerms = ["học phí", "tuyển sinh"], Exclusions = ["FPT Software", "FPT Polytechnic", "Greenwich"], Domains = ["daihoc.fpt.edu.vn"]
    };
    [Theory]
    [InlineData("Amazon Web Services có tài liệu mới.", "Related")]
    [InlineData("AWS EC2 và chi phí cloud trong bài mô phỏng.", "Related")]
    [InlineData("AWS là tên tổ chức hàn.", "Unrelated")]
    [InlineData("Mình thấy chữ AWS.", "Ambiguous")]
    [InlineData("Lambda và S3 trong một ký hiệu nội bộ.", "Ambiguous")]
    [InlineData("S3 cloud có thể là dịch vụ tương thích ở nhà cung cấp khác.", "Ambiguous")]
    [InlineData("draws cloud là một chuỗi thử nghiệm.", "Unrelated")]
    [InlineData("awscloud một từ viết liền trong mẫu.", "Unrelated")]
    [InlineData("https://aws.amazon.com.example.test/a", "Unrelated")]
    [InlineData("https://example.test/Amazon-Web-Services", "Unrelated")]
    [InlineData("https://docs.aws.amazon.com/", "Related")]
    public void AwsChallengeSamplesRespectContextAndUrlBoundaries(string sample, string expected) => Assert.Equal(expected, BrandIdentityRules.Match(Aws(), sample).Status);

    [Theory]
    [InlineData("Tài liệu FPT Software.", "Related")]
    [InlineData("FSOFT trong mô phỏng dịch vụ CNTT.", "Related")]
    [InlineData("FPT có nhiều mảng.", "Ambiguous")]
    [InlineData("Đăng ký Internet FPT Telecom.", "Unrelated")]
    [InlineData("FPT IS cung cấp phần mềm.", "Unrelated")]
    [InlineData("So sánh FPT Software và FPT University.", "Related")]
    public void SoftwareDoesNotTreatCandidateParentCompanyAsConfirmedUnit(string sample, string expected) => Assert.Equal(expected, BrandIdentityRules.Match(Software(), sample).Status);

    [Theory]
    [InlineData("Trường Đại học FPT.", "Related")]
    [InlineData("dai hoc fpt có thông tin tuyển sinh.", "Related")]
    [InlineData("FPTU đăng thông tin tuyển sinh.", "Related")]
    [InlineData("Sinh viên FPT chia sẻ.", "Ambiguous")]
    [InlineData("FPT Polytechnic trong bài mô phỏng.", "Unrelated")]
    [InlineData("FPT Software có bài giới thiệu.", "Unrelated")]
    public void UniversityRequiresAnActualUniversityIdentity(string sample, string expected) => Assert.Equal(expected, BrandIdentityRules.Match(University(), sample).Status);

    [Fact]
    public void MultiBrandPostIsRelatedButGenericReplyIsNotAssignedToEveryBrand()
    {
        const string parent = "So sánh FPT Software và FPT University.";
        var post = BrandIdentityRules.Match(Software(), parent);
        Assert.Equal("Related", post.Status); Assert.True(post.MultipleTargets);
        var reply = BrandIdentityRules.Match(Software(), "Ở đó thế nào?", parentText: parent);
        Assert.Equal("Ambiguous", reply.Status); Assert.False(reply.Inherited);
        var explicitReply = BrandIdentityRules.Match(Software(), "FPT Software trong mẫu này.", parentText: parent);
        Assert.Equal("Related", explicitReply.Status); Assert.False(explicitReply.Inherited);
    }
    [Fact]
    public void ReplyCanInheritOneKnownParentWithoutRepeatingItsKeyword()
    {
        var result = BrandIdentityRules.Match(University(), "Thông tin này ở đâu?", parentText: "Thông tin Đại học FPT.");
        Assert.Equal("Related", result.Status); Assert.True(result.Inherited); Assert.All(result.Matches, m => Assert.Equal("parent", m.Origin));
        Assert.Equal("Unrelated", BrandIdentityRules.Match(University(), "Thông tin này ở đâu?").Status);
        Assert.Equal("Ambiguous", BrandIdentityRules.Match(University(), "Ở đó thế nào?", parentText: "Nói về một trường khác.").Status);
    }
    [Fact]
    public void OtherOwnedBrandNamePreventsBlindInheritanceEvenWithoutAnExclusion()
    {
        var profile = Software() with { Exclusions = [] };
        var result = BrandIdentityRules.Match(profile, "Thông tin này ở đâu?", parentText: "FPT Software và FPT University", otherNames: ["FPT University"]);
        Assert.Equal("Ambiguous", result.Status); Assert.True(result.MultipleTargets);
        var targetedElsewhere = BrandIdentityRules.Match(profile, "FPT University có thông tin.", parentText: "FPT Software.", otherNames: ["FPT University"]);
        Assert.NotEqual("Related", targetedElsewhere.Status);
    }
    [Theory]
    [InlineData("https://aws.amazon.com", "Related")]
    [InlineData("https://docs.aws.amazon.com/a", "Related")]
    [InlineData("https://AWS.AMAZON.COM./a", "Related")]
    [InlineData("https://aws.amazon.com.example.test", "Unrelated")]
    [InlineData("https://notaws.amazon.com", "Unrelated")]
    [InlineData("https://amazon.com", "Unrelated")]
    [InlineData("https://example.test/?q=aws.amazon.com", "Unrelated")]
    public void DomainMatchingUsesTheParsedHostNotSubstringOrPath(string url, string expected) => Assert.Equal(expected, BrandIdentityRules.Match(Aws(), "Link trong mẫu.", url).Status);

    [Fact]
    public void CandidateAliasesNeverBecomeRelatedOrQuerySeedsUntilExplicitlyApproved()
    {
        var definition = Software() with { Aliases = [new("FSOFT")] };
        Assert.Equal("Ambiguous", BrandIdentityRules.Match(definition, "FSOFT trong bài mô phỏng.").Status);
        Assert.DoesNotContain(BrandIdentityRules.QuerySeeds(definition), q => q.Query == "FSOFT");
        definition = definition with { Aliases = [new("FSOFT", Status: "Approved")] };
        Assert.Equal("Related", BrandIdentityRules.Match(definition, "FSOFT trong bài mô phỏng.").Status);
        Assert.Contains(BrandIdentityRules.QuerySeeds(definition), q => q.Query == "FSOFT");
    }
    [Fact]
    public void AccentCaseSpacingAndTokenBoundariesAreIndependentFromOriginalSpelling()
    {
        var raw = "Thông tin ĐẠI HỌC FPT — mẫu tự soạn.";
        Assert.Equal("Related", BrandIdentityRules.Match(University(), raw).Status);
        Assert.Equal("dai hoc fpt", BrandIdentityRules.Normalize("  ĐẠI  HỌC FPT "));
        Assert.Equal("Unrelated", BrandIdentityRules.Match(University(), "FPTUniversityPlus là một chuỗi khác.").Status);
        Assert.Contains(BrandIdentityRules.Match(University(), raw).Matches, m => m.Value == "Đại học FPT");
    }
    [Fact]
    public void ShortNamesAlwaysNeedContextAndCannotSupplyTheirOwnContext()
    {
        var p = new BrandIdentityDefinition { CanonicalName = "AWS", ContextTerms = ["AWS", "cloud"] };
        Assert.True(BrandIdentityRules.Validate(p).CanonicalRequiresContext);
        Assert.Equal("Ambiguous", BrandIdentityRules.Match(p, "AWS").Status);
        Assert.Equal("Related", BrandIdentityRules.Match(p, "AWS cloud").Status);
        Assert.DoesNotContain(BrandIdentityRules.QuerySeeds(p), s => s.Query == "AWS AWS");
    }
    [Fact]
    public void QueryExpansionPreservesAliasAndNeverAppendsCanonicalNameToEveryQuery()
    {
        var seeds = BrandIdentityRules.QuerySeeds(Aws());
        Assert.Contains(seeds, s => s.Query == "Amazon Web Services");
        Assert.Contains(seeds, s => s.Query == "AWS cloud");
        Assert.DoesNotContain(seeds, s => s.Query == "AWS Amazon Web Services");
        Assert.Contains(BrandIdentityRules.QuerySeeds(Software()), s => s.Query == "FSoft");
        Assert.All(seeds, s => Assert.DoesNotContain(" OR ", s.Query));
    }
    [Theory]
    [InlineData("https://aws.amazon.com")]
    [InlineData("aws.amazon.com/path")]
    [InlineData("user@aws.amazon.com")]
    [InlineData("aws.amazon.com:443")]
    [InlineData("*.amazon.com")]
    [InlineData("127.0.0.1")]
    [InlineData("localhost")]
    [InlineData("something.local")]
    public void InvalidDomainConfigurationsAreRejected(string domain) => Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { Domains = [domain] }));

    [Fact]
    public void ValidationRejectsNullDuplicateOversizedOrUnknownRulesAndCanonicalizesLists()
    {
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(null));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { Aliases = null! }));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { Aliases = [null!] }));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { ContextTerms = [null!] }));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { Aliases = [new("AWS"), new("aws")] }));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { Aliases = [new("Amazon Web Services")] }));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { ReviewStatus = "Published" }));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { Aliases = [new("Other", "Unknown")] }));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { CanonicalName = "<\u0001>" }));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { CanonicalName = "\uD800" }));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Validate(Aws() with { Aliases = Enumerable.Range(0, 41).Select(i => new BrandIdentityAlias("Alias" + i)).ToArray() }));
        var normalized = BrandIdentityRules.Validate(Aws() with { ContextTerms = [" cloud ", "CLOUD"], Domains = ["AWS.AMAZON.COM", "aws.amazon.com"] });
        Assert.Single(normalized.ContextTerms); Assert.Equal("aws.amazon.com", Assert.Single(normalized.Domains));
    }
    [Fact]
    public void UnsafeUrlsAndOversizedSamplesFailWithoutAnyFetch()
    {
        foreach (var url in new[] { "javascript:alert(1)", "file:///private/file", "https://user:secret@example.test" })
            Assert.Throws<ArgumentException>(() => BrandIdentityRules.Match(Aws(), "Text", url));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Match(Aws(), new string('a', 12001)));
        Assert.Throws<ArgumentException>(() => BrandIdentityRules.Match(Aws(), "Text", parentText: new string('a', 12001)));
    }
}

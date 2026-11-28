using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class PostIssueDiagnosticsAndRadarTests
{
    [Theory]
    [InlineData("Đơn hàng kẹt ở kho phân loại 4 ngày chưa giao, shipper chưa liên hệ", "Operations", "delivery-delay-fulfillment")]
    [InlineData("Hộp hàng giao tới bị móp méo rách hộp và giao nhầm mẫu khác", "Operations", "packaging-wrong-item")]
    [InlineData("Gọi tổng đài CSKH 5 cuộc đều báo bận không ai nghe máy hỗ trợ", "CustomerSupport", "support-unreachable")]
    [InlineData("Mang ra trung tâm từ chối bảo hành và thái độ nhân viên cọc cằn đổ lỗi", "CustomerSupport", "warranty-return-service")]
    [InlineData("Hủy đơn lỗi mà 10 ngày chưa hoàn tiền, bị trừ tiền 2 lần qua chuyển khoản", "Pricing", "payment-refund-billing")]
    [InlineData("App bị giật lag văng app liên tục, lỗi OTP không đăng nhập được", "Product", "app-connectivity-outage")]
    [InlineData("Mới mua 2 ngày đã lỗi nguồn pin tụt nhanh kém chất lượng", "Product", "product-quality-defect")]
    [InlineData("Quảng cáo lố sai sự thật, điều khoản ẩn không thông báo trước cho khách", "Communication", "misleading-comms-trust")]
    [InlineData("Xuất hiện fanpage giả mạo thương hiệu lừa chuyển khoản và tin đồn gây mất uy tín", "Communication", "public-reputation-impersonation")]
    public void TaxonomyClassifiesVietnameseEnterpriseIssuesIntoExactAreaAndArchetype(
        string text,
        string expectedArea,
        string expectedArchetypeKey)
    {
        Assert.Equal(expectedArea, PostIssueDiagnostics.ClassifyImpactArea(text));
        var arch = PostIssueDiagnostics.MatchArchetype(text);
        Assert.Equal(expectedArchetypeKey, arch.Key);
        Assert.Equal(expectedArea, arch.ImpactArea);
    }

    [Fact]
    public void PurePraiseNegatedPainCommentsAndPrePurchaseQuestionsNeverFabricateFalseIssues()
    {
        var now = DateTime.UtcNow;
        var post = new Content
        {
            Id = "facebook:p_praise",
            PostId = "facebook:p_praise",
            ExternalId = "p_praise",
            Source = "facebook",
            Kind = "Post",
            Title = "Đánh giá dịch vụ giao nhận tuần này",
            Body = "Giao hàng nhanh chóng, đóng gói cẩn thận, không còn bị lỗi hay chậm như trước, rất hài lòng!",
            Availability = "Available",
            CreatedUtc = now.AddHours(-2),
            ExpiresUtc = now.AddHours(24)
        };
        var c1 = new Content
        {
            Id = "facebook:c_praise_1",
            PostId = post.Id,
            ParentId = post.Id,
            ExternalId = "c_praise_1",
            Source = "facebook",
            Kind = "Comment",
            Body = "Nhân viên hỗ trợ nhiệt tình tuyệt vời, ứng dụng chạy mượt ổn định.",
            Availability = "Available",
            CreatedUtc = now.AddHours(-1),
            ExpiresUtc = now.AddHours(24)
        };
        // Compound negated-pain COMMENT (which sets pain-candidate in VietnameseSignals before compound strip!)
        var c2NegatedComment = new Content
        {
            Id = "facebook:c_negated_praise_2",
            PostId = post.Id,
            ParentId = post.Id,
            ExternalId = "c_negated_praise_2",
            Source = "facebook",
            Kind = "Comment",
            Body = "Mình dùng bản mới không còn bị lỗi hay chậm như trước nữa, rất hài lòng!",
            Availability = "Available",
            CreatedUtc = now.AddMinutes(-45),
            ExpiresUtc = now.AddHours(24)
        };
        // Pure pre-purchase yes/no inquiry & conditional question
        var c3PureQuestion = new Content
        {
            Id = "facebook:c_question_3",
            PostId = post.Id,
            ParentId = post.Id,
            ExternalId = "c_question_3",
            Source = "facebook",
            Kind = "Comment",
            Body = "Cho mình hỏi gói cước này có bị lỗi kết nối hay rớt mạng không ạ?",
            Availability = "Available",
            CreatedUtc = now.AddMinutes(-30),
            ExpiresUtc = now.AddHours(24)
        };
        var c4Hypothetical = new Content
        {
            Id = "facebook:c_hypothetical_4",
            PostId = post.Id,
            ParentId = post.Id,
            ExternalId = "c_hypothetical_4",
            Source = "facebook",
            Kind = "Comment",
            Body = "Nếu đơn hàng bị giao chậm thì liên hệ tổng đài số nào?",
            Availability = "Available",
            CreatedUtc = now.AddMinutes(-15),
            ExpiresUtc = now.AddHours(24)
        };

        var allComments = new[] { c1, c2NegatedComment, c3PureQuestion, c4Hypothetical };
        SignalFilter.Apply(post);
        foreach (var c in allComments) SignalFilter.Apply(c);

        Assert.Null(PostIssueDiagnostics.BuildPostHint(post, allComments));

        var rows = allComments.Prepend(post).ToArray();
        var report = CommentQuality.Assess(post, rows, now);
        var diag = PostIssueDiagnostics.AnalyzeThread(post, report, rows.ToDictionary(r => r.Id));

        Assert.False(diag.PostHasIssueSignal);
        Assert.Empty(diag.DetectedIssues);
    }

    [Fact]
    public void MultiAspectSingleCommentAndPostExtractBothDistinctOperationalIssues()
    {
        var now = DateTime.UtcNow;
        var post = new Content
        {
            Id = "reddit:t3_multi_aspect",
            PostId = "reddit:t3_multi_aspect",
            ExternalId = "t3_multi_aspect",
            Source = "reddit",
            Kind = "Post",
            Title = "Chia sẻ trải nghiệm mua hàng tuần này",
            Body = "Mọi người đánh giá dịch vụ sau bán hàng thế nào?",
            Availability = "Available",
            CreatedUtc = now.AddHours(-3),
            ExpiresUtc = now.AddHours(24)
        };
        var multiComment = new Content
        {
            Id = "reddit:t1_multi_1",
            PostId = post.Id,
            ParentId = post.Id,
            ExternalId = "t1_multi_1",
            Source = "reddit",
            Kind = "Comment",
            Author = "buyer_hn",
            Body = "Đơn hủy bị trừ tiền 2 lần 10 ngày chưa hoàn tiền, gọi tổng đài CSKH 5 cuộc đều báo bận không ai bắt máy.",
            Availability = "Available",
            CreatedUtc = now.AddHours(-2),
            ExpiresUtc = now.AddHours(24)
        };
        SignalFilter.Apply(post);
        SignalFilter.Apply(multiComment);

        var rows = new[] { post, multiComment };
        var report = CommentQuality.Assess(post, rows, now);
        var diag = PostIssueDiagnostics.AnalyzeThread(post, report, rows.ToDictionary(r => r.Id));

        Assert.Contains(diag.DetectedIssues, d => d.IssueKey == "payment-refund-billing" && d.ImpactArea == "Pricing");
        Assert.Contains(diag.DetectedIssues, d => d.IssueKey == "support-unreachable" && d.ImpactArea == "CustomerSupport");
        Assert.Contains(diag.AspectBreakdown, a => a.ImpactArea == "Pricing" && a.PainCount >= 1);
        Assert.Contains(diag.AspectBreakdown, a => a.ImpactArea == "CustomerSupport" && a.PainCount >= 1);
    }

    [Fact]
    public void ZeroCommentComplaintPostExtractsRootPostIssueCounterpointsAndWorkarounds()
    {
        var now = DateTime.UtcNow;
        var post = new Content
        {
            Id = "reddit:t3_zero_comments",
            PostId = "reddit:t3_zero_comments",
            ExternalId = "t3_zero_comments",
            Source = "reddit",
            Kind = "Post",
            Author = "user_hcm",
            Title = "Cảnh báo lỗi thanh toán bị trừ tiền 2 lần nhưng 12 ngày chưa hoàn tiền",
            Body = "Mình thanh toán đơn 850k bị lỗi cổng thanh toán trừ tiền 2 lần mà 12 ngày chưa thấy hoàn tiền về thẻ.",
            Availability = "Available",
            CreatedUtc = now.AddHours(-3),
            ExpiresUtc = now.AddHours(24)
        };
        SignalFilter.Apply(post);

        // 1. Zero comments: root post alone still produces issue + 3-step playbook!
        var emptyReport = CommentQuality.Assess(post, [post], now);
        var zeroCommentDiag = PostIssueDiagnostics.AnalyzeThread(post, emptyReport, new Dictionary<string, Content> { [post.Id] = post });
        Assert.True(zeroCommentDiag.PostHasIssueSignal);
        var singleIssue = Assert.Single(zeroCommentDiag.DetectedIssues);
        Assert.Equal("Pricing", singleIssue.ImpactArea);
        Assert.Equal("payment-refund-billing", singleIssue.IssueKey);
        Assert.True(singleIssue.IncludesRootPost);
        Assert.Equal(3, singleIssue.Playbook.Actions.Length);
        Assert.Contains(singleIssue.Evidence, e => e.IsRootPost && e.ContentId == post.Id);

        // 2. Add a workaround comment and a positive counterpoint comment
        var workaround = new Content
        {
            Id = "reddit:t1_wk",
            PostId = post.Id,
            ParentId = post.Id,
            ExternalId = "t1_wk",
            Source = "reddit",
            Kind = "Comment",
            Author = "helper_vn",
            Body = "Mình đã thử gửi sao kê trực tiếp qua mục tra soát hoàn tiền trong ứng dụng thì 24 giờ sau nhận lại được tiền.",
            Availability = "Available",
            CreatedUtc = now.AddHours(-2),
            ExpiresUtc = now.AddHours(24)
        };
        var counterpoint = new Content
        {
            Id = "reddit:t1_pos",
            PostId = post.Id,
            ParentId = post.Id,
            ExternalId = "t1_pos",
            Source = "reddit",
            Kind = "Comment",
            Author = "happy_user",
            Body = "Mình hủy đơn hôm qua được hoàn tiền về ví rất tốt và hài lòng.",
            Availability = "Available",
            CreatedUtc = now.AddHours(-1),
            ExpiresUtc = now.AddHours(24)
        };
        SignalFilter.Apply(workaround);
        SignalFilter.Apply(counterpoint);

        var rows = new[] { post, workaround, counterpoint };
        var reportWithReplies = CommentQuality.Assess(post, rows, now);
        var richDiag = PostIssueDiagnostics.AnalyzeThread(post, reportWithReplies, rows.ToDictionary(r => r.Id));
        var enrichedIssue = Assert.Single(richDiag.DetectedIssues);
        Assert.NotEmpty(enrichedIssue.Workarounds);
        Assert.NotEmpty(enrichedIssue.CounterEvidence);
    }

    [SqlFact]
    public async Task IssueRadar_ThreadLatestInsight_AndSearchHints_EnforceIsolationAndExtractPlaybooks()
    {
        await using var sql = await SqlTestDb.CreateAsync();
        const string pass = "radar-integration-pass-1234";
        var accounts = new AccountService(sql.Db, new(sql.Db, new()));
        var ownerA = await accounts.Register(new(Guid.NewGuid() + "@example.test", "Owner A", pass), default, "Member");
        var ownerB = await accounts.Register(new(Guid.NewGuid() + "@example.test", "Owner B", pass), default, "Member");

        var wsA = await sql.Db.WorkspaceMemberships.Where(m => m.UserId == ownerA.Id).Select(m => m.WorkspaceId).SingleAsync();
        var brandA = Guid.NewGuid();
        sql.Db.Set<CrmBrand>().Add(new CrmBrand
        {
            Id = brandA,
            UserId = ownerA.Id,
            WorkspaceId = wsA,
            Name = "FPT Internet",
            Kind = "Business",
            Description = "Dịch vụ viễn thông băng rộng"
        });
        var profileDef = BrandIdentityRules.Validate(new BrandIdentityDefinition
        {
            CanonicalName = "FPT Internet",
            ReviewStatus = "Approved",
            Aliases = [new BrandIdentityAlias("mạng FPT", "Alias", false, "Approved")],
            ContextTerms = ["internet", "băng thông"],
            Exclusions = ["FPT Shop"],
            Domains = ["fpt.vn"]
        });
        var defJson = JsonSerializer.Serialize(profileDef, Intelligence.Json);
        sql.Db.Set<BrandIdentityProfile>().Add(new BrandIdentityProfile
        {
            Id = brandA,
            UserId = ownerA.Id,
            DefinitionJson = defJson,
            DefinitionHash = Intelligence.Hash(defJson),
            Revision = 1,
            ReviewedUtc = DateTime.UtcNow
        });

        var now = DateTime.UtcNow;
        const string post1Id = "youtube:v_fpt_lag1";
        const string post2Id = "reddit:t3_fpt_bill2";
        const string postExcludedId = "facebook:p_fpt_shop_homonym";
        const string postCompareId = "reddit:t3_isp_compare_q7";
        var p1 = new Content
        {
            Id = post1Id,
            PostId = post1Id,
            ExternalId = "v_fpt_lag1",
            Source = "youtube",
            Community = "Tech VN",
            Kind = "Post",
            Title = "Tối nay mạng FPT Internet bị rớt mạng và lag quá không làm việc được",
            Body = "Từ 20h tối mất kết nối liên tục 3 tiếng.",
            Author = "dev_sg",
            Score = 62,
            CreatedUtc = now.AddHours(-8),
            RetrievedUtc = now.AddHours(-1),
            ExpiresUtc = now.AddHours(24)
        };
        var c1 = new Content
        {
            Id = "youtube:c_fpt_cskh",
            PostId = post1Id,
            ParentId = post1Id,
            ExternalId = "c_fpt_cskh",
            Source = "youtube",
            Kind = "Comment",
            Body = "Mình gọi tổng đài CSKH 4 lần báo bận suốt, đã thử khởi động lại modem vẫn lag.",
            Author = "user_q7",
            Score = 18,
            CreatedUtc = now.AddHours(-7),
            RetrievedUtc = now.AddHours(-1),
            ExpiresUtc = now.AddHours(24)
        };
        var p2 = new Content
        {
            Id = post2Id,
            PostId = post2Id,
            ExternalId = "t3_fpt_bill2",
            Source = "reddit",
            Community = "r/vietnam",
            Kind = "Post",
            Title = "Hỏi về hóa đơn cước FPT Internet tháng này bị thu sai phí ẩn",
            Body = "Tài khoản mình bị trừ tiền 2 lần cước tháng mà chưa hoàn tiền.",
            Author = "acc_hn",
            Score = 31,
            CreatedUtc = now.AddHours(-5),
            RetrievedUtc = now.AddMinutes(-30),
            ExpiresUtc = now.AddHours(24)
        };
        // Homonym exclusion post ("FPT Shop" laptop packaging) — MUST be pruned from FPT Internet radar!
        var pExcluded = new Content
        {
            Id = postExcludedId,
            PostId = postExcludedId,
            ExternalId = "p_fpt_shop_homonym",
            Source = "facebook",
            Community = "Mua sắm công nghệ",
            Kind = "Post",
            Title = "Mua laptop tại FPT Shop bị móp méo rách hộp và giao nhầm mẫu",
            Body = "Hộp hàng móp méo và thiếu phụ kiện sạc.",
            Author = "shopper_dn",
            Score = 40,
            CreatedUtc = now.AddHours(-4),
            RetrievedUtc = now.AddMinutes(-20),
            ExpiresUtc = now.AddHours(24)
        };
        // Multi-brand comparison thread (title doesn't say FPT, Comment A discusses "mạng FPT", Comment B discusses excluded "FPT Shop")
        var pCompare = new Content
        {
            Id = postCompareId,
            PostId = postCompareId,
            ExternalId = "t3_isp_compare_q7",
            Source = "reddit",
            Community = "r/vietnam",
            Kind = "Post",
            Title = "Nên lắp internet nhà mạng nào ở chung cư Quận 7?",
            Body = "Mình đang cân nhắc lắp cáp quang làm việc từ xa.",
            Author = "resident_q7",
            Score = 25,
            CreatedUtc = now.AddHours(-3),
            RetrievedUtc = now.AddMinutes(-10),
            ExpiresUtc = now.AddHours(24)
        };
        var cCompareRelated = new Content
        {
            Id = "reddit:c_compare_fpt_net",
            PostId = postCompareId,
            ParentId = postCompareId,
            ExternalId = "c_compare_fpt_net",
            Source = "reddit",
            Kind = "Comment",
            Body = "Nhà mình dùng mạng FPT tối nào cũng bị mất kết nối rớt mạng rất bực.",
            Author = "neighbor_1",
            Score = 14,
            CreatedUtc = now.AddHours(-2),
            RetrievedUtc = now.AddMinutes(-10),
            ExpiresUtc = now.AddHours(24)
        };
        var cCompareExcluded = new Content
        {
            Id = "reddit:c_compare_fpt_shop",
            PostId = postCompareId,
            ParentId = postCompareId,
            ExternalId = "c_compare_fpt_shop",
            Source = "reddit",
            Kind = "Comment",
            Body = "Mang chuột ra FPT Shop bị từ chối bảo hành và thái độ nhân viên cọc cằn.",
            Author = "neighbor_2",
            Score = 9,
            CreatedUtc = now.AddHours(-2),
            RetrievedUtc = now.AddMinutes(-10),
            ExpiresUtc = now.AddHours(24)
        };
        foreach (var row in new[] { p1, c1, p2, pExcluded, pCompare, cCompareRelated, cCompareExcluded }) SignalFilter.Apply(row);
        sql.Db.Contents.AddRange(p1, c1, p2, pExcluded, pCompare, cCompareRelated, cCompareExcluded);
        await sql.Db.SaveChangesAsync();

        await WorkspaceContentFixture.Grant(sql.Db, ownerA.Id, post1Id);
        await WorkspaceContentFixture.Grant(sql.Db, ownerA.Id, post2Id);
        await WorkspaceContentFixture.Grant(sql.Db, ownerA.Id, postExcludedId);
        await WorkspaceContentFixture.Grant(sql.Db, ownerA.Id, postCompareId);

        await using var app = new ApiTestFactory(sql.Db.Database.GetConnectionString()!);
        using var clientA = await SignInAsync(app, ownerA.Email, pass);
        using var clientB = await SignInAsync(app, ownerB.Email, pass);

        // 1. Validation & Cross-Tenant Isolation Guards
        Assert.Equal(HttpStatusCode.BadRequest, (await clientA.GetAsync("/api/insights/issue-radar?days=0")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await clientA.GetAsync("/api/insights/issue-radar?days=400")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await clientB.GetAsync($"/api/insights/issue-radar?brandId={brandA}")).StatusCode);

        var radarB = await clientB.GetFromJsonAsync<JsonElement>("/api/insights/issue-radar");
        Assert.Equal(0, radarB.GetProperty("summary").GetProperty("analyzedPosts").GetInt32());

        // 2. Owner A receives p1 + p2 + multi-brand pCompare (= 3 posts), while homonym pExcluded ("FPT Shop") & cCompareExcluded are pruned!
        var radarA = await clientA.GetFromJsonAsync<JsonElement>($"/api/insights/issue-radar?brandId={brandA}&days=14");
        Assert.Equal("FPT Internet", radarA.GetProperty("target").GetProperty("focus").GetString());
        Assert.Equal(3, radarA.GetProperty("summary").GetProperty("analyzedPosts").GetInt32());
        Assert.Equal(3, radarA.GetProperty("summary").GetProperty("postsWithIssues").GetInt32());
        Assert.True(radarA.GetProperty("issues").GetArrayLength() >= 2);
        Assert.Equal(3, radarA.GetProperty("hotspotPosts").GetArrayLength());

        var issueKeys = radarA.GetProperty("issues").EnumerateArray().Select(i => i.GetProperty("issueKey").GetString()).ToArray();
        Assert.DoesNotContain("packaging-wrong-item", issueKeys);
        Assert.DoesNotContain("warranty-return-service", issueKeys);

        var firstIssue = radarA.GetProperty("issues")[0];
        Assert.Equal(3, firstIssue.GetProperty("playbook").GetProperty("actions").GetArrayLength());
        Assert.True(firstIssue.GetProperty("evidence").GetArrayLength() >= 1);

        // 3. Zero-comment post p2 still returns detectedIssues & topSignals in /latest-insight!
        var latestP2 = await clientA.GetFromJsonAsync<JsonElement>($"/api/threads/{post2Id}/latest-insight");
        var sp2 = latestP2.GetProperty("localSpotlight");
        Assert.True(sp2.GetProperty("postHasIssueSignal").GetBoolean());
        Assert.True(sp2.GetProperty("detectedIssues").GetArrayLength() >= 1);
        Assert.True(sp2.GetProperty("topSignals").GetArrayLength() >= 1);

        // 4. Multi-brand thread pCompare prunes excluded "FPT Shop" comment in /latest-insight
        var latestCompare = await clientA.GetFromJsonAsync<JsonElement>($"/api/threads/{postCompareId}/latest-insight?brandId={brandA}");
        var spCompare = latestCompare.GetProperty("localSpotlight");
        Assert.Equal(2, spCompare.GetProperty("observedComments").GetInt32());
        Assert.Equal(1, spCompare.GetProperty("brandExcluded").GetInt32());
        Assert.Equal(1, spCompare.GetProperty("keptComments").GetInt32());

        // 5. /api/search?groupThreads=true returns issueHint without extra round-trips
        var searchJson = await clientA.GetFromJsonAsync<JsonElement>("/api/search?groupThreads=true");
        Assert.Equal(4, searchJson.GetProperty("items").GetArrayLength());
        foreach (var item in searchJson.GetProperty("items").EnumerateArray())
        {
            var hint = item.GetProperty("issueHint");
            Assert.Equal(JsonValueKind.Object, hint.ValueKind);
            Assert.True(hint.GetProperty("painSignalCount").GetInt32() >= 1);
        }
    }

    private static async Task<HttpClient> SignInAsync(WebApplicationFactory<Program> app, string email, string password)
    {
        var client = app.CreateClient(new() { BaseAddress = new Uri("http://localhost"), HandleCookies = true, AllowAutoRedirect = false });
        var csrf1 = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf1.GetProperty("token").GetString());
        var login = await client.PostAsJsonAsync("/api/account/login", new LoginInput(email, password));
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        var csrf2 = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf2.GetProperty("token").GetString());
        return client;
    }
}

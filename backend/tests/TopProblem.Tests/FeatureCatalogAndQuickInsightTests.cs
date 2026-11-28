using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class FeatureCatalogAndQuickInsightTests
{
    [Fact]
    public void FeatureCatalog_DefaultClassification_GuardsCoreLocked_AndMergesOverrides()
    {
        var def = FeatureCatalog.Default;
        var summary = FeatureCatalog.BuildSummary(def);

        Assert.Equal("basic", def.ModePolicy.DefaultMode);
        Assert.True(def.ModePolicy.AllowUserModeSwitch);
        Assert.Equal(23, summary.Total);
        Assert.Equal(10, summary.CoreCount);
        Assert.Equal(13, summary.AdvancedCount);
        Assert.Equal(0, summary.DisabledCount);
        Assert.Equal(10, summary.VisibleInBasicCount);

        // Specialist screening/filtering/diagnostic features default to "advanced"
        Assert.Equal("advanced", def.Items.Single(i => i.Key == "thread.manualReviewTab").Tier);
        Assert.Equal("advanced", def.Items.Single(i => i.Key == "thread.snapshotAnalysisTab").Tier);
        Assert.Equal("advanced", def.Items.Single(i => i.Key == "analysis.scopeDateSourceFilters").Tier);
        Assert.Equal("advanced", def.Items.Single(i => i.Key == "analysis.technicalDiagnostics").Tier);
        Assert.Equal("advanced", def.Items.Single(i => i.Key == "nav.evidenceGraph").Tier);

        // 1-Click Insight & Sentiment Pulse default to "core"
        Assert.Equal("core", def.Items.Single(i => i.Key == "thread.quickAiInsight").Tier);
        Assert.Equal("core", def.Items.Single(i => i.Key == "thread.sentimentPulse").Tier);
        Assert.Equal("core", def.Items.Single(i => i.Key == "analysis.oneClickBrandInsight").Tier);
        Assert.Equal("core", def.Items.Single(i => i.Key == "analysis.problemLocationAndPlaybook").Tier);

        // CoreLocked anchors cannot be disabled or demoted to advanced
        Assert.Throws<ArgumentException>(() => FeatureCatalog.MergeWithDefaults(
            new("basic", true),
            [new FeatureCatalogItemOverride("nav.analysis", "advanced", true)],
            strictValidation: true));
        Assert.Throws<ArgumentException>(() => FeatureCatalog.MergeWithDefaults(
            new("basic", true),
            [new FeatureCatalogItemOverride("nav.conversations", "core", false)],
            strictValidation: true));

        // Admin can re-classify non-locked features freely and disable specialist tools
        var customized = FeatureCatalog.MergeWithDefaults(
            new("basic", false),
            [
                new FeatureCatalogItemOverride("analysis.scopeDateSourceFilters", "core", true),
                new FeatureCatalogItemOverride("thread.sentimentPulse", "advanced", true),
                new FeatureCatalogItemOverride("nav.evidenceGraph", "advanced", false)
            ],
            strictValidation: true);

        var customSummary = FeatureCatalog.BuildSummary(customized);
        Assert.False(customized.ModePolicy.AllowUserModeSwitch);
        Assert.Equal("core", customized.Items.Single(i => i.Key == "analysis.scopeDateSourceFilters").Tier);
        Assert.Equal("advanced", customized.Items.Single(i => i.Key == "thread.sentimentPulse").Tier);
        Assert.False(customized.Items.Single(i => i.Key == "nav.evidenceGraph").Enabled);
        Assert.Equal(1, customSummary.DisabledCount);

        // Worst-case stored JSON (all non-locked items overridden) stays well below SystemConfigRevision.ValuesJson 4000-char limit
        var allOverridden = FeatureCatalog.MergeWithDefaults(
            new("advanced", false),
            def.Items.Where(i => !i.CoreLocked).Select((i, idx) => new FeatureCatalogItemOverride(i.Key, i.Tier == "core" ? "advanced" : "core", false, idx + 500)),
            strictValidation: true);
        var worstJson = JsonSerializer.Serialize(FeatureCatalog.ToStoredState(allOverridden), Intelligence.Json);
        Assert.True(worstJson.Length < 2500, $"Expected compact ValuesJson < 2500 chars, got {worstJson.Length}");
    }

    [SqlFact]
    public async Task FeatureCatalog_AdminGovernance_PublicConfig_Conflict_RollbackAndReset()
    {
        await using var sql = await SqlTestDb.CreateAsync();
        const string adminPass = "admin-feature-pass-1234";
        const string memberPass = "member-feature-pass-1234";
        var adminEmail = Guid.NewGuid() + "@example.test";
        var memberEmail = Guid.NewGuid() + "@example.test";
        var accounts = new AccountService(sql.Db, new(sql.Db, new()));
        await accounts.Register(new(adminEmail, "Admin Catalog", adminPass), default, "Admin");
        await accounts.Register(new(memberEmail, "Member Catalog", memberPass), default, "Member");

        await using var app = new ApiTestFactory(sql.Db.Database.GetConnectionString()!);

        // 1. Public endpoints expose default catalog without auth
        using var anon = app.CreateClient(new() { BaseAddress = new Uri("http://localhost"), HandleCookies = true });
        var pubCatalog = await anon.GetFromJsonAsync<JsonElement>("/api/feature-catalog");
        Assert.Equal(0, pubCatalog.GetProperty("revision").GetInt32());
        Assert.Equal(23, pubCatalog.GetProperty("summary").GetProperty("total").GetInt32());

        var pubConfig = await anon.GetFromJsonAsync<JsonElement>("/api/config/public");
        Assert.Equal(10, pubConfig.GetProperty("featureCatalog").GetProperty("summary").GetProperty("coreCount").GetInt32());

        // 2. Member cannot access Admin feature-catalog endpoints
        using var memberClient = await SignInAsync(app, memberEmail, memberPass);
        Assert.Equal(HttpStatusCode.Forbidden, (await memberClient.GetAsync("/api/admin/feature-catalog")).StatusCode);

        // 3. Admin updates classification & visibility
        using var adminClient = await SignInAsync(app, adminEmail, adminPass);
        var adminRead0 = await adminClient.GetFromJsonAsync<JsonElement>("/api/admin/feature-catalog");
        Assert.Equal(0, adminRead0.GetProperty("revision").GetInt32());

        var putResp = await adminClient.PutAsJsonAsync("/api/admin/feature-catalog", new FeatureCatalogUpdateInput(
            ExpectedRevision: 0,
            ModePolicy: new FeatureModePolicy("basic", false),
            Items:
            [
                new FeatureCatalogItemOverride("analysis.scopeDateSourceFilters", "core", true),
                new FeatureCatalogItemOverride("nav.evidenceGraph", "advanced", false),
                new FeatureCatalogItemOverride("thread.manualReviewTab", "advanced", false)
            ]));
        Assert.Equal(HttpStatusCode.OK, putResp.StatusCode);
        var putJson = await putResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1, putJson.GetProperty("revision").GetInt32());
        Assert.Equal(11, putJson.GetProperty("summary").GetProperty("coreCount").GetInt32());
        Assert.Equal(2, putJson.GetProperty("summary").GetProperty("disabledCount").GetInt32());

        // Stale revision returns 409 Conflict
        var staleResp = await adminClient.PutAsJsonAsync("/api/admin/feature-catalog", new FeatureCatalogUpdateInput(
            ExpectedRevision: 0,
            ModePolicy: new FeatureModePolicy("advanced", true)));
        Assert.Equal(HttpStatusCode.Conflict, staleResp.StatusCode);

        // Public config immediately reflects Admin's classification
        var pubAfter = await anon.GetFromJsonAsync<JsonElement>("/api/config/public");
        var fcAfter = pubAfter.GetProperty("featureCatalog");
        Assert.Equal(1, fcAfter.GetProperty("revision").GetInt32());
        Assert.False(fcAfter.GetProperty("modePolicy").GetProperty("allowUserModeSwitch").GetBoolean());

        // Existing system-config (9 groups) and site-settings (5 groups) invariants remain untouched
        var sysGroups = await adminClient.GetFromJsonAsync<JsonElement>("/api/admin/system-config");
        Assert.Equal(9, sysGroups.GetProperty("groups").GetArrayLength());
        var siteGroups = await adminClient.GetFromJsonAsync<JsonElement>("/api/admin/site-settings");
        Assert.Equal(5, siteGroups.GetProperty("groups").GetArrayLength());

        // Reset restores factory defaults (revision 2), Rollback restores revision 1 (revision 3)
        var resetResp = await adminClient.PostAsJsonAsync("/api/admin/feature-catalog/reset", new FeatureCatalogResetInput(1));
        Assert.Equal(HttpStatusCode.OK, resetResp.StatusCode);
        var resetJson = await resetResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, resetJson.GetProperty("revision").GetInt32());
        Assert.Equal(0, resetJson.GetProperty("summary").GetProperty("disabledCount").GetInt32());

        var rollbackResp = await adminClient.PostAsJsonAsync("/api/admin/feature-catalog/rollback", new SystemConfigRollback(2, 1));
        Assert.Equal(HttpStatusCode.OK, rollbackResp.StatusCode);
        var rollbackJson = await rollbackResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(3, rollbackJson.GetProperty("revision").GetInt32());
        Assert.Equal(2, rollbackJson.GetProperty("summary").GetProperty("disabledCount").GetInt32());
    }

    [SqlFact]
    public async Task QuickInsight_ZeroTokenThreadSpotlight_AndOneClickThreadAndBrandSynthesis()
    {
        await using var sql = await SqlTestDb.CreateAsync();
        const string pass = "quick-insight-pass-1234";
        var email = Guid.NewGuid() + "@example.test";
        var accounts = new AccountService(sql.Db, new(sql.Db, new()));
        var account = await accounts.Register(new(email, "Brand Owner", pass), default, "Member");
        var wsId = await sql.Db.WorkspaceMemberships.Where(m => m.UserId == account.Id).Select(m => m.WorkspaceId).SingleAsync();

        var brandId = Guid.NewGuid();
        sql.Db.Set<CrmBrand>().Add(new CrmBrand
        {
            Id = brandId,
            UserId = account.Id,
            WorkspaceId = wsId,
            Name = "Viettel Post",
            Kind = "Business",
            Description = "Chuyển phát nhanh thương mại điện tử"
        });

        var now = DateTime.UtcNow;
        const string postId = "reddit:t3_vtp_quick1";
        var post = new Content
        {
            Id = postId,
            PostId = postId,
            ExternalId = "t3_vtp_quick1",
            Source = "reddit",
            Community = "r/vietnam",
            Kind = "Post",
            Title = "Trải nghiệm gửi hàng Viettel Post tuần này bị chậm và CSKH khó gọi",
            Body = "Mình gửi 3 kiện hàng từ thứ Hai mà vẫn treo ở kho phân loại.",
            Author = "shop_owner_hn",
            Score = 45,
            CreatedUtc = now.AddHours(-6),
            ExpiresUtc = now.AddHours(24)
        };
        var noiseComment = new Content
        {
            Id = "reddit:t1_vtp_noise",
            PostId = postId,
            ParentId = postId,
            ExternalId = "t1_vtp_noise",
            Source = "reddit",
            Kind = "Comment",
            Body = "chấm hóng .",
            Author = "viewer1",
            CreatedUtc = now.AddHours(-5),
            ExpiresUtc = now.AddHours(24)
        };
        var supportComplaint = new Content
        {
            Id = "reddit:t1_vtp_cskh",
            PostId = postId,
            ParentId = postId,
            ExternalId = "t1_vtp_cskh",
            Source = "reddit",
            Kind = "Comment",
            Body = "Đơn của mình kẹt 5 ngày chưa giao, gọi tổng đài CSKH khiếu nại 4 cuộc đều báo bận không ai hỗ trợ xử lý rất tệ!",
            Author = "buyer_dn",
            Score = 19,
            CreatedUtc = now.AddHours(-4),
            ExpiresUtc = now.AddHours(24)
        };
        var appComplaint = new Content
        {
            Id = "reddit:t1_vtp_app",
            PostId = postId,
            ParentId = postId,
            ExternalId = "t1_vtp_app",
            Source = "reddit",
            Kind = "Comment",
            Body = "App Viettel Post chiều nay còn bị lỗi kết nối lag không tra cứu được hành trình đơn hàng luôn.",
            Author = "seller_sg",
            Score = 11,
            CreatedUtc = now.AddHours(-3),
            ExpiresUtc = now.AddHours(24)
        };

        sql.Db.Contents.AddRange(post, noiseComment, supportComplaint, appComplaint);
        var liveId = Guid.NewGuid();
        var crawlId = Guid.NewGuid();
        sql.Db.LiveResearchRuns.Add(new LiveResearchRun
        {
            Id = liveId,
            UserId = account.Id,
            OwnerKey = account.Id.ToString("N"),
            State = "Complete"
        });
        sql.Db.CrawlRuns.Add(new CrawlRun
        {
            Id = crawlId,
            Source = "reddit",
            PostExternalId = "t3_vtp_quick1",
            IdempotencyKey = $"live:{liveId}:reddit:t3_vtp_quick1",
            RequestHash = "hash-vtp-1",
            State = "Completed",
            InitialFetched = true
        });
        sql.Db.WorkspaceCollectionItems.Add(new WorkspaceCollectionItem
        {
            WorkspaceId = wsId,
            RunId = liveId,
            LiveRunId = liveId,
            ContentId = postId,
            UserId = account.Id,
            OwnerKey = account.Id.ToString("N"),
            CrawlRunId = crawlId,
            ObservationHash = ContentRevisions.Observation(post)
        });
        sql.Db.WorkspaceContentGrants.Add(new WorkspaceContentGrant
        {
            WorkspaceId = wsId,
            ContentId = postId,
            Source = "reddit",
            AdmissionRunId = liveId,
            Status = "Active"
        });
        await sql.Db.SaveChangesAsync();

        var fakeSynth = new QuickInsightTestSynthesizer();
        await using var baseFactory = new ApiTestFactory(sql.Db.Database.GetConnectionString()!);
        await using var app = baseFactory.WithWebHostBuilder(b => b.ConfigureServices(services =>
        {
            services.AddSingleton(IntelligenceTests.Options(false));
            services.AddScoped<IResearchSynthesizer>(_ => fakeSynth);
        }));

        using var client = await SignInAsync(app, email, pass);

        // 1. Clicking into the post loads instant 0-token local spotlight before AI is ever run
        var latest0 = await client.GetFromJsonAsync<JsonElement>($"/api/threads/{postId}/latest-insight");
        Assert.Equal(0, fakeSynth.Calls);
        Assert.Equal("Viettel Post", latest0.GetProperty("target").GetProperty("focus").GetString());
        Assert.Equal("matched-post-brand", latest0.GetProperty("target").GetProperty("resolutionSource").GetString());
        Assert.Equal(JsonValueKind.Null, latest0.GetProperty("latestAiAnswer").ValueKind);

        var spotlight = latest0.GetProperty("localSpotlight");
        Assert.Equal("local-pre-ai-0-token", spotlight.GetProperty("sourceKind").GetString());
        Assert.Equal(3, spotlight.GetProperty("observedComments").GetInt32());
        Assert.Equal(1, spotlight.GetProperty("skippedNoise").GetInt32());
        Assert.True(spotlight.GetProperty("negativeCount").GetInt32() + spotlight.GetProperty("painCandidateCount").GetInt32() >= 1);
        Assert.True(spotlight.GetProperty("suspectedAreas").GetArrayLength() >= 1);
        Assert.True(spotlight.GetProperty("topSignals").GetArrayLength() >= 1);

        // 2. 1-Click Thread Quick Insight synthesizes verified findings + playbook with ZERO manual form inputs
        var runThreadResp = await client.PostAsJsonAsync($"/api/threads/{postId}/quick-insight", new QuickThreadInsightInput());
        Assert.Equal(HttpStatusCode.OK, runThreadResp.StatusCode);
        var runThreadJson = await runThreadResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Viettel Post", runThreadJson.GetProperty("target").GetProperty("focus").GetString());
        var answer = runThreadJson.GetProperty("answer");
        Assert.Equal("limited", answer.GetProperty("status").GetString());
        var finding = Assert.Single(answer.GetProperty("findings").EnumerateArray());
        Assert.Equal("CustomerSupport", finding.GetProperty("playbook").GetProperty("impactArea").GetString());
        Assert.True(finding.GetProperty("playbook").GetProperty("actions").GetArrayLength() >= 1);
        Assert.Equal(3, fakeSynth.Calls);

        // 3. Re-opening the thread immediately returns the cached AI answer with 0 extra provider calls
        var latestAfter = await client.GetFromJsonAsync<JsonElement>($"/api/threads/{postId}/latest-insight");
        Assert.Equal(JsonValueKind.Object, latestAfter.GetProperty("latestAiAnswer").ValueKind);
        Assert.True(latestAfter.GetProperty("latestAiAnswer").GetProperty("replayed").GetBoolean());
        Assert.Equal(3, fakeSynth.Calls);

        // 4. 1-Click Brand Quick Insight on /explore auto-selects primary workspace brand and returns verified findings
        var runBrandResp = await client.PostAsJsonAsync("/api/research/quick-insight", new QuickBrandInsightInput());
        Assert.Equal(HttpStatusCode.OK, runBrandResp.StatusCode);
        var runBrandJson = await runBrandResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Viettel Post", runBrandJson.GetProperty("target").GetProperty("focus").GetString());
        Assert.Equal("primary-workspace-brand", runBrandJson.GetProperty("target").GetProperty("resolutionSource").GetString());
        Assert.Single(runBrandJson.GetProperty("answer").GetProperty("findings").EnumerateArray());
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

    private sealed class QuickInsightTestSynthesizer : IResearchSynthesizer
    {
        public int Calls;

        private async Task RecordAsync(ExtractionObserver observer, CancellationToken ct)
        {
            await observer.BeforeRequest(ct);
            Calls++;
            await observer.RecordUsage(120, 60, ct);
        }

        public async Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver observer, CancellationToken ct)
        {
            await RecordAsync(observer, ct);
            return catalog.Select(c => c.Id).Take(2).ToArray();
        }

        public async Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver observer, CancellationToken ct)
        {
            await RecordAsync(observer, ct);
            var commentSource = sources.FirstOrDefault(s => s.ContentId == "reddit:t1_vtp_cskh") ?? sources.First();
            var quoteText = commentSource.Text.Length > 90 ? commentSource.Text[..90] : commentSource.Text;
            return new ResearchDraft(
                "Khách hàng phản ánh đơn hàng kẹt kho và tổng đài CSKH quá tải không kết nối được.",
                [
                    new ResearchFindingDraft(
                        "Quá tải tổng đài CSKH khi đơn hàng chậm phát",
                        "Người gửi và người nhận phản ánh đơn hàng kẹt nhiều ngày nhưng gọi tổng đài khiếu nại báo bận liên tục.",
                        "Khâu CSKH thiếu luồng callback tự động khi kho phân loại phát sinh trễ diện rộng.",
                        "Bổ sung thông báo chủ động trên đơn trễ quá 48h; mở kênh callback tự động cho mã vận đơn kẹt kho.",
                        "Theo dõi tỷ lệ cuộc gọi nhỡ tổng đài và thời gian xử lý khiếu nại trong 7 ngày tới.",
                        [new ResearchQuote(commentSource.Id, quoteText)],
                        [])
                ]);
        }

        public async Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] sources, ResearchDraft draft, ExtractionObserver observer, CancellationToken ct)
        {
            await RecordAsync(observer, ct);
            return new ResearchVerification(true, [0]);
        }
    }
}

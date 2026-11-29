using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class CommercialUpgradeTests
{
    private sealed class TestSecretCipher : ISecretCipher
    {
        private readonly IDataProtectionProvider provider = new EphemeralDataProtectionProvider();
        public string Protect(string purpose, string plaintext) => provider.CreateProtector(purpose).Protect(plaintext);
        public string Unprotect(string purpose, string ciphertext) => provider.CreateProtector(purpose).Unprotect(ciphertext);
    }

    private sealed class FallbackFakeTransport : ICrawlGatewayTransport
    {
        public int Calls;
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition provider, CrawlGatewayRequest request, CancellationToken ct)
        {
            Calls++;
            return Task.FromResult(new CrawlGatewayResponse(1, request.Source, request.Operation, Complete: true));
        }
    }

    private sealed record CapturedHttpCall(Uri Uri, string Authorization, string Body);

    private sealed class RouteHttpHandler(Func<HttpRequestMessage, (HttpStatusCode Status, string Body)> responder) : HttpMessageHandler
    {
        public readonly List<CapturedHttpCall> Calls = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var body = request.Content == null ? "" : await request.Content.ReadAsStringAsync(ct);
            var auth = request.Headers.TryGetValues("Authorization", out var vals) ? string.Join(",", vals) : "";
            Calls.Add(new CapturedHttpCall(request.RequestUri!, auth, body));
            var (status, responseBody) = responder(request);
            return new HttpResponseMessage(status)
            {
                Content = new StringContent(responseBody, Encoding.UTF8, "application/json")
            };
        }
    }

    [Fact]
    public async Task RequestBudget_TryTakeAsync_NeverThrowsAfterResponseAndHonorsExactCap()
    {
        var budget = new RequestBudget(2);
        Assert.True(await budget.TryTakeAsync(CancellationToken.None));
        Assert.True(await budget.TryTakeAsync(CancellationToken.None));
        Assert.False(await budget.TryTakeAsync(CancellationToken.None));
        Assert.Equal(2, budget.Used);
    }

    [Fact]
    public async Task BedrockAiProvider_SignsSigV4AndParsesConverseAndTitanEmbeddings()
    {
        var context = IntelligenceTests.Context();
        var draft = IntelligenceTests.Draft(context);
        var toolPayload = JsonSerializer.Serialize(new ExtractionDocument([draft]), Intelligence.Json);
        using var parsedToolPayload = JsonDocument.Parse(toolPayload);

        var converseResponse = JsonSerializer.Serialize(new
        {
            stopReason = "tool_use",
            output = new
            {
                message = new
                {
                    role = "assistant",
                    content = new object[]
                    {
                        new { toolUse = new { toolUseId = "t1", name = "problem_extraction", input = parsedToolPayload.RootElement } }
                    }
                }
            },
            usage = new { inputTokens = 120, outputTokens = 45, totalTokens = 165 }
        });

        var embedResponse = """{"embedding":[3.0,4.0],"inputTextTokenCount":8}""";

        var handler = new RouteHttpHandler(req =>
            req.RequestUri!.AbsolutePath.EndsWith("/converse", StringComparison.Ordinal)
                ? (HttpStatusCode.OK, converseResponse)
                : (HttpStatusCode.OK, embedResponse));

        var options = new IntelligenceOptions
        {
            Enabled = true,
            Extraction = new AiModelOptions
            {
                Provider = "Bedrock",
                Region = "ap-southeast-1",
                Model = "anthropic.claude-3-5-sonnet-20241022-v2:0",
                ApiKey = "AKIAIOSFODNN7EXAMPLE:wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
            },
            Embedding = new AiModelOptions
            {
                Provider = "Bedrock",
                Region = "ap-southeast-1",
                Model = "amazon.titan-embed-text-v2:0",
                ApiKey = "AKIAIOSFODNN7EXAMPLE:wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
            }
        };
        options.Validate();
        Assert.True(options.Ready);
        Assert.True(options.VectorReady);

        var ai = new AiProvider(new HttpClient(handler), options);
        var extracted = await ai.ExtractLegacyAsync(context, CancellationToken.None);
        Assert.Single(extracted.Document.Problems);
        Assert.Equal(120, extracted.InputTokens);
        Assert.Equal(45, extracted.OutputTokens);

        var vector = await ai.EmbedAsync("khách hàng phàn nàn phí ẩn", true, CancellationToken.None);
        Assert.Equal(0.6f, vector[0], 5);
        Assert.Equal(0.8f, vector[1], 5);

        Assert.Equal(2, handler.Calls.Count);
        foreach (var call in handler.Calls)
        {
            Assert.Equal("bedrock-runtime.ap-southeast-1.amazonaws.com", call.Uri.Host);
            Assert.StartsWith("AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/", call.Authorization, StringComparison.Ordinal);
            Assert.Contains("/ap-southeast-1/bedrock/aws4_request", call.Authorization, StringComparison.Ordinal);
            Assert.DoesNotContain("wJalrXUtnFEMI", call.Authorization, StringComparison.Ordinal);
        }
    }

    [SqlFact]
    public async Task CrawlApiVault_EncryptsSecrets_ListsAllTenFreeTrialProviders_AndEnforces95PercentQuotaCutoff()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var cs = fixture.Db.Database.GetConnectionString()!;
        ProblemDbContext NewDb() => new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(cs).Options);
        var cipher = new TestSecretCipher();
        var vault = new CrawlApiVault(NewDb, cipher);

        var all = await vault.ListAsync(CancellationToken.None);
        Assert.Equal(10, all.Length);
        Assert.Contains(all, x => x.Spec.Id == "youtube-data-api");
        Assert.Contains(all, x => x.Spec.Id == "serper-search");
        Assert.Contains(all, x => x.Spec.Id == "apify-social");
        Assert.Contains(all, x => x.Spec.Id == "scrapecreators-social");
        Assert.Contains(all, x => x.Spec.Id == "ensembledata-social");

        const string rawSecret = "serper-live-secret-key-987654321";
        var updated = await vault.UpsertAsync(
            Guid.NewGuid(),
            "serper-search",
            new CrawlApiUpdateInput(
                Enabled: true,
                Secrets: new Dictionary<string, string?> { ["apiKey"] = rawSecret },
                DailyQuotaLimit: 100,
                MonthlyQuotaLimit: 1000,
                WarningPercent: 80,
                CutoffPercent: 95),
            CancellationToken.None);

        Assert.True(updated.Enabled);
        Assert.True(updated.Configured);
        Assert.DoesNotContain(rawSecret, updated.KeyHint ?? "");

        var rawRow = await fixture.Db.CrawlApiProviders.AsNoTracking().SingleAsync(x => x.ProviderId == "serper-search");
        Assert.DoesNotContain(rawSecret, rawRow.EncryptedSecretsJson ?? "");

        // 95% of 100 = 95 units allowed; consuming 80 succeeds and moves state to Warning, +15 succeeds (95), +1 throws GatewayQuotaExhausted!
        await vault.ReserveQuotaAsync("serper-search", 80, CancellationToken.None);
        Assert.Equal("Warning", (await vault.ListAsync(CancellationToken.None)).Single(x => x.Spec.Id == "serper-search").QuotaState);

        await vault.ReserveQuotaAsync("serper-search", 15, CancellationToken.None);
        Assert.Equal("Exhausted", (await vault.ListAsync(CancellationToken.None)).Single(x => x.Spec.Id == "serper-search").QuotaState);

        var ex = await Assert.ThrowsAsync<SourceException>(() => vault.ReserveQuotaAsync("serper-search", 1, CancellationToken.None));
        Assert.Equal("GatewayQuotaExhausted", ex.Code);

        var statusAfterBlock = (await vault.ListAsync(CancellationToken.None)).Single(x => x.Spec.Id == "serper-search");
        Assert.Equal(95, statusAfterBlock.DailyUsed);
        Assert.Equal(1, statusAfterBlock.TotalBlocked);
    }

    [SqlFact]
    public async Task MonthlyQuotaDefersUntilTheNextUtcMonth()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var connection = fixture.Db.Database.GetConnectionString()!;
        ProblemDbContext NewDb() => new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(connection).Options);
        var clock = new QuotaClock(new DateTimeOffset(2026, 12, 12, 15, 30, 0, TimeSpan.Zero));
        var vault = new CrawlApiVault(NewDb, new TestSecretCipher(), clock);
        await vault.UpsertAsync(Guid.NewGuid(), "hn-algolia", new(true, null, 10, 10, 80, 100), default);
        await vault.ReserveQuotaAsync("hn-algolia", 10, default);
        var both = await Assert.ThrowsAsync<SourceException>(() => vault.ReserveQuotaAsync("hn-algolia", 1, default));
        Assert.Equal(new DateTime(2027, 1, 1, 0, 0, 0, DateTimeKind.Utc), both.RetryAfterUtc);
        clock.UtcNow = clock.UtcNow.AddDays(1);
        var month = await Assert.ThrowsAsync<SourceException>(() => vault.ReserveQuotaAsync("hn-algolia", 1, default));
        Assert.Equal(both.RetryAfterUtc, month.RetryAfterUtc);
        var status = (await vault.ListAsync(default)).Single(x => x.Spec.Id == "hn-algolia");
        Assert.Equal(0, status.DailyUsed);
        Assert.Equal(2, status.TotalBlocked);
        clock.UtcNow = new DateTimeOffset(2027, 1, 1, 0, 0, 0, TimeSpan.Zero);
        await vault.ReserveQuotaAsync("hn-algolia", 1, default);
        Assert.Equal(0, (await vault.ListAsync(default)).Single(x => x.Spec.Id == "hn-algolia").TotalBlocked);
    }

    private sealed class QuotaClock(DateTimeOffset initial) : TimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = initial;
        public override DateTimeOffset GetUtcNow() => UtcNow;
    }

    [SqlFact]
    public async Task RedditManagedChargesColdTokenAndReportsMoreAsPartial()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var connection = fixture.Db.Database.GetConnectionString()!;
        ProblemDbContext NewDb() => new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(connection).Options);
        var vault = new CrawlApiVault(NewDb, new TestSecretCipher());
        await vault.UpsertAsync(Guid.NewGuid(), "reddit-oauth", new(true, new()
        {
            ["clientId"] = "fixture-client", ["clientSecret"] = "fixture-secret", ["userAgent"] = "fixture/1.0"
        }), default);
        var provider = vault.ActiveProviders().Single(x => x.Id == "reddit-oauth");
        var hasMore = true;
        var handler = new RouteHttpHandler(req => req.Method == HttpMethod.Post
            ? (HttpStatusCode.OK, """{"access_token":"fixture","expires_in":3600}""")
            : (HttpStatusCode.OK, hasMore
                ? """[{"kind":"Listing","data":{"children":[{"kind":"t3","data":{"id":"abc"}},{"kind":"more","data":{"children":["def"]}}]}}]"""
                : """[{"kind":"Listing","data":{"children":[{"kind":"t3","data":{"id":"abc"}}]}}]"""));
        using var transport = new ManagedApiGatewayTransport(new FallbackFakeTransport(), vault, new HttpClient(handler));
        var request = new CrawlGatewayRequest("fetch", "reddit", PostId: "abc", MaxRequests: 1);
        var first = await transport.SendAsync(provider, request, default);
        Assert.Equal("REQUEST_BUDGET", first.ErrorCode);
        Assert.Equal(1, first.Usage!.UpstreamRequests);
        Assert.Single(handler.Calls);
        var partial = await transport.SendAsync(provider, request, default);
        Assert.False(partial.Complete);
        Assert.Equal("GatewayCoverageUnverified", partial.Page!.Warning);
        Assert.Single(partial.Page.Contents);
        hasMore = false;
        Assert.True((await transport.SendAsync(provider, request, default)).Complete);
        Assert.Equal(3, handler.Calls.Count);
        Assert.Equal(3, (await vault.ListAsync(default)).Single(x => x.Spec.Id == "reddit-oauth").DailyUsed);
    }

    private sealed class CooldownHandler : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
            response.Headers.RetryAfter = new System.Net.Http.Headers.RetryConditionHeaderValue(TimeSpan.FromMinutes(9));
            return Task.FromResult(response);
        }
    }

    [SqlFact]
    public async Task ManagedRateLimitPreservesProviderRetryDeadline()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var connection = fixture.Db.Database.GetConnectionString()!;
        ProblemDbContext NewDb() => new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(connection).Options);
        var vault = new CrawlApiVault(NewDb, new TestSecretCipher());
        await vault.UpsertAsync(Guid.NewGuid(), "hn-algolia", new(true, null), default);
        using var transport = new ManagedApiGatewayTransport(new FallbackFakeTransport(), vault, new HttpClient(new CooldownHandler()));
        var earliest = DateTime.UtcNow.AddMinutes(9);
        var failure = await Assert.ThrowsAsync<SourceException>(() => transport.SendAsync(
            vault.ActiveProviders().Single(x => x.Id == "hn-algolia"), new("search", "hackernews", Query: "Brand"), default));
        Assert.Equal("SourceRateLimited", failure.Code);
        Assert.NotNull(failure.RetryAfterUtc);
        Assert.InRange(failure.RetryAfterUtc.Value, earliest, DateTime.UtcNow.AddMinutes(9));
    }

    [SqlFact]
    public async Task YouTubeResumesCommentsAndMissingRepliesOneRequestPerPage()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var connection = fixture.Db.Database.GetConnectionString()!;
        ProblemDbContext NewDb() => new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(connection).Options);
        var vault = new CrawlApiVault(NewDb, new TestSecretCipher());
        await vault.UpsertAsync(Guid.NewGuid(), "youtube-data-api", new(true, new() { ["apiKey"] = "fixture-key" }), default);
        var provider = vault.ActiveProviders().Single(x => x.Id == "youtube-data-api");
        var handler = new RouteHttpHandler(req =>
        {
            var uri = req.RequestUri!;
            var query = System.Web.HttpUtility.ParseQueryString(uri.Query);
            if (uri.AbsolutePath.EndsWith("/videos"))
                return (HttpStatusCode.OK, """{"items":[{"id":"dQw4w9WgXcQ","snippet":{"title":"Brand"}}]}""");
            if (uri.AbsolutePath.EndsWith("/commentThreads"))
                return query["pageToken"] == "threads2"
                    ? (HttpStatusCode.OK, """{"items":[{"snippet":{"topLevelComment":{"id":"other","snippet":{"textOriginal":"Other"}},"totalReplyCount":0}}]}""")
                    : (HttpStatusCode.OK, """{"nextPageToken":"threads2","items":[{"snippet":{"topLevelComment":{"id":"top","snippet":{"textOriginal":"Top"}},"totalReplyCount":3},"replies":{"comments":[{"id":"first","snippet":{"parentId":"top","textOriginal":"First"}}]}}]}""");
            Assert.EndsWith("/comments", uri.AbsolutePath);
            Assert.Equal("top", query["parentId"]);
            return query["pageToken"] == "replies2"
                ? (HttpStatusCode.OK, """{"items":[{"id":"third","snippet":{"parentId":"top","textOriginal":"Third"}}]}""")
                : (HttpStatusCode.OK, """{"nextPageToken":"replies2","items":[{"id":"first","snippet":{"parentId":"top","textOriginal":"First"}},{"id":"second","snippet":{"parentId":"top","textOriginal":"Second"}}]}""");
        });
        using var client = new HttpClient(handler);
        using var transport = new ManagedApiGatewayTransport(new FallbackFakeTransport(), vault, client);
        var request = new CrawlGatewayRequest("fetch", "youtube", PostId: "dQw4w9WgXcQ", MaxRequests: 1);
        var observed = new HashSet<string>();
        for (var page = 0; page < 5; page++)
        {
            var response = await transport.SendAsync(provider, request, default);
            Assert.Equal(1, response.Usage!.UpstreamRequests);
            foreach (var item in response.Page!.Contents)
            {
                observed.Add(item.Id);
                if (item.ExternalId is "c_first" or "c_second" or "c_third") Assert.Equal("youtube:c_top", item.ParentId);
            }
            Assert.Equal(page == 4, response.Complete);
            Assert.Equal(page == 4, response.Page.NextCursor == null);
            request = request with { Cursor = response.Page.NextCursor };
        }
        Assert.Equal(5, handler.Calls.Count);
        Assert.Equal(6, observed.Count);
        Assert.Contains("youtube:c_other", observed);
        Assert.Contains("youtube:c_third", observed);
        var legacy = await transport.SendAsync(provider, request with { Cursor = "threads2" }, default);
        Assert.True(legacy.Complete);
        Assert.Equal("youtube:c_other", Assert.Single(legacy.Page!.Contents).Id);
    }

    [SqlFact]
    public async Task ManagedApiGatewayTransport_ExecutesSerper_HnAlgolia_AndYoutubeDataApi()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var cs = fixture.Db.Database.GetConnectionString()!;
        ProblemDbContext NewDb() => new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(cs).Options);
        var vault = new CrawlApiVault(NewDb, new TestSecretCipher());
        var adminId = Guid.NewGuid();

        await vault.UpsertAsync(adminId, "serper-search", new(true, new() { ["apiKey"] = "serper-test-key-123456" }, 500, 2500, 80, 95), CancellationToken.None);
        await vault.UpsertAsync(adminId, "hn-algolia", new(true, new(), 500, 5000, 80, 95), CancellationToken.None);
        await vault.UpsertAsync(adminId, "youtube-data-api", new(true, new() { ["apiKey"] = "yt-test-key-123456" }, 1000, 10000, 80, 95), CancellationToken.None);

        var httpHandler = new RouteHttpHandler(req =>
        {
            var host = req.RequestUri!.Host;
            if (host == "google.serper.dev")
            {
                return (HttpStatusCode.OK, """
                    {"organic":[{"title":"Phản hồi dịch vụ BrandX trên Facebook","link":"https://www.facebook.com/brandx/posts/123456789","snippet":"Khách hàng báo giao hàng chậm 3 ngày."}]}
                    """);
            }
            if (host == "hn.algolia.com")
            {
                return (HttpStatusCode.OK, """
                    {"hits":[{"objectID":"42001","title":"BrandX outage postmortem","author":"devuser","points":88,"num_comments":14,"created_at_i":1730000000}]}
                    """);
            }
            if (host == "www.googleapis.com" && req.RequestUri.AbsolutePath.EndsWith("/videos", StringComparison.Ordinal))
            {
                return (HttpStatusCode.OK, """
                    {"items":[{"id":"dQw4w9WgXcQ","snippet":{"title":"Đánh giá thực tế BrandX","description":"Chi tiết ưu nhược điểm","channelTitle":"ReviewerVN","publishedAt":"2026-05-01T10:00:00Z"},"statistics":{"likeCount":"120","commentCount":"2","viewCount":"5000"}}]}
                    """);
            }
            if (host == "www.googleapis.com" && req.RequestUri.AbsolutePath.EndsWith("/commentThreads", StringComparison.Ordinal))
            {
                return (HttpStatusCode.OK, """
                    {"items":[{"id":"ct_1","snippet":{"topLevelComment":{"id":"c_top_1","snippet":{"authorDisplayName":"Minh","textOriginal":"App hay bị văng khi thanh toán QR.","likeCount":9,"publishedAt":"2026-05-01T11:00:00Z"}},"totalReplyCount":1},"replies":{"comments":[{"id":"c_rep_1","snippet":{"authorDisplayName":"Support","textOriginal":"Cảm ơn bạn, bên mình đã ghi nhận lỗi.","likeCount":2,"publishedAt":"2026-05-01T11:10:00Z"}}]}}]}
                    """);
            }
            return (HttpStatusCode.NotFound, "{}");
        });

        using var transport = new ManagedApiGatewayTransport(new FallbackFakeTransport(), vault, new HttpClient(httpHandler));
        var active = vault.ActiveProviders();
        Assert.Equal(3, active.Count);

        var serperDef = active.Single(x => x.Id == "serper-search");
        var serperRes = await transport.SendAsync(serperDef, new CrawlGatewayRequest("search", "facebook", Query: "BrandX giao hàng"), CancellationToken.None);
        Assert.NotNull(serperRes.Search);
        Assert.Single(serperRes.Search!.Urls);
        Assert.Contains("facebook.com/brandx/posts/123456789", serperRes.Search.Urls[0]);

        var hnDef = active.Single(x => x.Id == "hn-algolia");
        var hnRes = await transport.SendAsync(hnDef, new CrawlGatewayRequest("search", "hackernews", Query: "BrandX"), CancellationToken.None);
        Assert.Single(hnRes.Search!.Urls);
        Assert.Contains("42001", hnRes.Search.Urls[0]);

        var ytDef = active.Single(x => x.Id == "youtube-data-api");
        var statsResponse = await transport.SendAsync(ytDef, new CrawlGatewayRequest("search", "youtube",
            StatisticsVideoIds: ["dQw4w9WgXcQ", "abcdefghijk"]), CancellationToken.None);
        var stats = Assert.Single(statsResponse.Search!.Hits!);
        Assert.Equal(5000L, stats.ViewCount);
        Assert.Equal(2, stats.ReportedComments);
        Assert.Equal(1, statsResponse.Usage!.UpstreamRequests);
        var ytRes = await transport.SendAsync(ytDef, new CrawlGatewayRequest("fetch", "youtube", PostId: "dQw4w9WgXcQ", MaxRequests: 4), CancellationToken.None);
        Assert.NotNull(ytRes.Page);
        Assert.Equal("Đánh giá thực tế BrandX", ytRes.Page!.Contents.Single(c => c.Kind == "Post").Title);
        Assert.Equal(2, ytRes.Page.Contents.Count(c => c.Kind == "Comment"));
    }

    [SqlFact]
    public async Task EncryptedSessionVault_ValidatesCookies_BlocksSsrfProxies_SyncsRuntime_AndAutoFreezesOnChallenge()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var cs = fixture.Db.Database.GetConnectionString()!;
        ProblemDbContext NewDb() => new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(cs).Options);
        var tempSessionDir = Path.Combine(Path.GetTempPath(), "bt-session-vault-test-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tempSessionDir);

        try
        {
            var liveOptions = new LiveResearchOptions { SessionDirectory = tempSessionDir };
            var vault = new EncryptedSessionVault(NewDb, new TestSecretCipher(), liveOptions);
            var adminId = Guid.NewGuid();
            var futureUnix = DateTimeOffset.UtcNow.AddDays(14).ToUnixTimeSeconds();
            var cookieJson = JsonSerializer.Serialize(new[]
            {
                new { name = "c_user", value = "100099887766", domain = ".facebook.com", path = "/", expires = futureUnix, httpOnly = false, secure = true },
                new { name = "xs", value = "secret-xs-session-token", domain = ".facebook.com", path = "/", expires = futureUnix, httpOnly = true, secure = true }
            });

            // SSRF loopback / metadata proxy URLs must be rejected
            await Assert.ThrowsAsync<ArgumentException>(() => vault.ImportAsync(
                adminId, "facebook", new(true, cookieJson, null, "http://127.0.0.1:8080", null, "Ops #1"), CancellationToken.None));
            await Assert.ThrowsAsync<ArgumentException>(() => vault.ImportAsync(
                adminId, "facebook", new(true, cookieJson, null, "http://169.254.169.254/latest", null, "Ops #1"), CancellationToken.None));

            var imported = await vault.ImportAsync(
                adminId,
                "facebook",
                new(true, cookieJson, null, "http://proxy.isp-vn.example:3128", "Mozilla/5.0 BrandTrackerOps", "FB Ops #1"),
                CancellationToken.None);

            Assert.Equal("Active", imported.Status);
            Assert.Equal(2, imported.CookieCount);
            Assert.True(imported.HasProxy);

            var dbRow = await fixture.Db.CrawlSourceSessions.AsNoTracking().SingleAsync(x => x.Source == "facebook");
            Assert.DoesNotContain("secret-xs-session-token", dbRow.EncryptedPayload ?? "");

            var runtimeFile = liveOptions.SessionPath("facebook");
            Assert.True(File.Exists(runtimeFile));

            // Platform challenge triggers immediate safe freeze (never attempts CAPTCHA bypass) and removes active runtime file
            await vault.FreezeOnPlatformBlockAsync("facebook", "NativeSearchChallenge", CancellationToken.None);
            var afterFreeze = (await vault.ListAsync(CancellationToken.None)).Single(x => x.Source == "facebook");
            Assert.Equal("Frozen", afterFreeze.Status);
            Assert.False(afterFreeze.Enabled);
            Assert.Equal("NativeSearchChallenge", afterFreeze.FreezeReason);
            Assert.False(File.Exists(runtimeFile));
        }
        finally
        {
            if (Directory.Exists(tempSessionDir)) Directory.Delete(tempSessionDir, recursive: true);
        }
    }

    [SqlFact]
    public async Task VnPayService_SignsHmacSha512_RejectsTampering_AndIdempotentlyActivatesOrder()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var businessOptions = new BusinessOptions
        {
            Enabled = true,
            CheckoutEnabled = true,
            BankName = "Vietcombank",
            BankAccount = "0123456789",
            BankAccountName = "CONG TY BRANDTRACKER"
        };
        var vnpayOptions = new VnPayOptions
        {
            Enabled = true,
            TmnCode = "DEMO2026",
            HashSecret = "VNPAY_SANDBOX_SECRET_KEY_32_CHARS_99",
            PaymentUrl = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"
        };
        var events = new AppEventBus();
        var service = new BusinessService(db, businessOptions, vnpayOptions, events);
        var vnpay = new VnPayService(db, vnpayOptions, events);

        var user = await new AccountService(db, service).Register(new("buyer@example.test", "Buyer", "buyer-secure-pass-123"), CancellationToken.None);
        var plan = new BusinessPlan { Name = "Growth", Description = "Gói doanh nghiệp", PriceVnd = 499_000, DurationDays = 30, SearchLimit = 200, Published = true };
        db.BusinessPlans.Add(plan);
        await db.SaveChangesAsync();

        // Order creation succeeds with VNPay ready even without SePay webhook key
        var order = await service.CreateOrder(user.Id, plan.Id, CancellationToken.None);
        var qrUrl = VietQrHelper.BuildUrl(businessOptions, order);
        Assert.Contains("https://img.vietqr.io/image/VCB-0123456789-compact2.png", qrUrl);
        Assert.Contains($"amount=499000&addInfo={order.Code}", qrUrl);

        var (paymentUrl, txnRef) = await vnpay.CreatePaymentUrlAsync(user.Id, order.Id, "203.113.131.1", "https://app.brandtracker.vn", CancellationToken.None);
        Assert.StartsWith("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?", paymentUrl, StringComparison.Ordinal);
        Assert.Contains("vnp_SecureHash=", paymentUrl, StringComparison.Ordinal);

        // Tampered callback must be rejected with RspCode 97
        var tampered = new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["vnp_Amount"] = (order.AmountVnd * 100L).ToString(),
            ["vnp_BankCode"] = "NCB",
            ["vnp_PayDate"] = "20261125010000",
            ["vnp_ResponseCode"] = "00",
            ["vnp_TmnCode"] = "DEMO2026",
            ["vnp_TransactionNo"] = "14556677",
            ["vnp_TransactionStatus"] = "00",
            ["vnp_TxnRef"] = txnRef
        };
        var signedQuery = VnPayService.BuildSignedQuery(tampered, vnpayOptions.HashSecret);
        var callbackDict = ParseQuery(signedQuery);
        callbackDict["vnp_Amount"] = "100"; // Tamper amount after signing!

        var rejected = await vnpay.ProcessCallbackAsync(callbackDict, CancellationToken.None);
        Assert.Equal("97", rejected.RspCode);
        Assert.Equal("Pending", (await db.BusinessOrders.AsNoTracking().SingleAsync(x => x.Id == order.Id)).State);

        // Valid signed IPN activates order atomically; second IPN replay returns RspCode 02 without extending period
        var validDict = ParseQuery(signedQuery);
        var applied = await vnpay.ProcessCallbackAsync(validDict, CancellationToken.None);
        Assert.Equal("00", applied.RspCode);
        Assert.Equal("paid", applied.Outcome);

        var paidOrder = await db.BusinessOrders.AsNoTracking().SingleAsync(x => x.Id == order.Id);
        Assert.Equal("Paid", paidOrder.State);
        Assert.NotNull(paidOrder.EndsUtc);

        var duplicate = await vnpay.ProcessCallbackAsync(validDict, CancellationToken.None);
        Assert.Equal("02", duplicate.RspCode);
        Assert.Equal(paidOrder.EndsUtc, (await db.BusinessOrders.AsNoTracking().SingleAsync(x => x.Id == order.Id)).EndsUtc);
    }

    [SqlFact]
    public async Task ArtifactStore_PersistsLocalAndS3SigV4ObjectsWithStrictOwnershipIsolation()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var tempRoot = Path.Combine(Path.GetTempPath(), "bt-artifacts-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tempRoot);

        try
        {
            var ownerA = Guid.NewGuid();
            var ownerB = Guid.NewGuid();
            var payload = Encoding.UTF8.GetBytes("{\"brand\":\"BrandX\",\"evidenceCount\":4}");

            var localStore = new LocalArtifactStore(db, new ArtifactStorageOptions { Provider = "Local", LocalDirectory = "objects" }, tempRoot);
            var localArtifact = await localStore.PutAsync(new("EvidenceAttachment", "case-report.json", payload, "application/json", OwnerUserId: ownerA), CancellationToken.None);

            var (_, readBack) = await localStore.ReadAsync(localArtifact.Id, ownerA, isAdmin: false, CancellationToken.None);
            Assert.Equal(payload, readBack);

            // Neither another member NOR an admin may read another user's private/CRM-owned artifact
            await Assert.ThrowsAsync<AnalysisException>(() => localStore.ReadAsync(localArtifact.Id, ownerB, isAdmin: false, CancellationToken.None));
            await Assert.ThrowsAsync<AnalysisException>(() => localStore.ReadAsync(localArtifact.Id, Guid.NewGuid(), isAdmin: true, CancellationToken.None));

            // S3 SigV4 store test
            var storedInS3 = new Dictionary<string, byte[]>(StringComparer.Ordinal);
            var s3Handler = new RouteHttpHandler(req =>
            {
                var auth = req.Headers.Authorization?.ToString() ?? "";
                Assert.StartsWith("AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/", auth, StringComparison.Ordinal);
                Assert.Contains("/ap-southeast-1/s3/aws4_request", auth, StringComparison.Ordinal);
                var path = req.RequestUri!.AbsolutePath;
                if (req.Method == HttpMethod.Put)
                {
                    storedInS3[path] = req.Content!.ReadAsByteArrayAsync().GetAwaiter().GetResult();
                    return (HttpStatusCode.OK, "");
                }
                if (req.Method == HttpMethod.Get && storedInS3.TryGetValue(path, out var bytes))
                    return (HttpStatusCode.OK, Encoding.UTF8.GetString(bytes));
                if (req.Method == HttpMethod.Delete)
                {
                    storedInS3.Remove(path);
                    return (HttpStatusCode.NoContent, "");
                }
                return (HttpStatusCode.NotFound, "");
            });

            var s3Options = new ArtifactStorageOptions
            {
                Provider = "S3",
                Bucket = "brandtracker-prod-artifacts",
                Region = "ap-southeast-1",
                Credentials = "AKIAIOSFODNN7EXAMPLE:wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
            };
            var s3Store = new S3CompatibleArtifactStore(db, new HttpClient(s3Handler), s3Options);
            var s3Artifact = await s3Store.PutAsync(new("RawCrawlBatch", "batch-01.json", payload, "application/json", OwnerUserId: null), CancellationToken.None);
            Assert.Equal("S3", s3Artifact.StorageBackend);

            var (_, s3ReadBack) = await s3Store.ReadAsync(s3Artifact.Id, Guid.NewGuid(), isAdmin: true, CancellationToken.None);
            Assert.Equal(payload, s3ReadBack);

            await s3Store.DeleteAsync(s3Artifact.Id, CancellationToken.None);
            Assert.NotNull((await db.StoredArtifacts.AsNoTracking().SingleAsync(x => x.Id == s3Artifact.Id)).PurgedUtc);
        }
        finally
        {
            if (Directory.Exists(tempRoot)) Directory.Delete(tempRoot, recursive: true);
        }
    }

    [SqlFact]
    public async Task CleanUrlSpaFallback_ReturnsIndexHtmlForDeepRoutes_And404JsonForUnknownApi()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        await using var factory = new ApiTestFactory(fixture.Db.Database.GetConnectionString()!).WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Development");
            b.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<ProblemDbContext>>();
                services.RemoveAll<ProblemDbContext>();
                services.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                services.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(fixture.Db.Database.GetConnectionString()));
            });
        });

        using var client = factory.CreateClient(new() { AllowAutoRedirect = false, BaseAddress = new Uri("http://localhost") });

        foreach (var cleanRoute in new[] { "/brands", "/collect", "/conversations", "/threads/youtube%3AdQw4w9WgXcQ", "/admin/system-config", "/checkout/11111111-1111-1111-1111-111111111111" })
        {
            var htmlResp = await client.GetAsync(cleanRoute);
            Assert.Equal(HttpStatusCode.OK, htmlResp.StatusCode);
            Assert.Equal("text/html", htmlResp.Content.Headers.ContentType?.MediaType);
            var html = await htmlResp.Content.ReadAsStringAsync();
            Assert.Contains("<!doctype html>", html, StringComparison.OrdinalIgnoreCase);
        }

        // Unmatched /api/* must NEVER fall back to index.html; must return 404 ProblemDetails
        var adminUser = await new AccountService(fixture.Db, new(fixture.Db, new())).Register(
            new("admin-spa@example.test", "Admin", "admin-long-password-123"), CancellationToken.None, "Admin");
        var csrfResp = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrfResp.GetProperty("token").GetString());
        var loginResp = await client.PostAsJsonAsync("/api/account/login", new LoginInput(adminUser.Email, "admin-long-password-123"));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);

        var missingApi = await client.GetAsync("/api/non-existent-endpoint");
        Assert.Equal(HttpStatusCode.NotFound, missingApi.StatusCode);
        Assert.Contains("json", missingApi.Content.Headers.ContentType?.MediaType ?? "", StringComparison.OrdinalIgnoreCase);

        var missingHealth = await client.GetAsync("/health/unknown-probe");
        Assert.Equal(HttpStatusCode.NotFound, missingHealth.StatusCode);
    }

    private static Dictionary<string, string> ParseQuery(string queryString)
    {
        var dict = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var part in queryString.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var idx = part.IndexOf('=');
            var k = WebUtility.UrlDecode(part[..idx]);
            var v = WebUtility.UrlDecode(part[(idx + 1)..]);
            dict[k] = v;
        }
        return dict;
    }
}

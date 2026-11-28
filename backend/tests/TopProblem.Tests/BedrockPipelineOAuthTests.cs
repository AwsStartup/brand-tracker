using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Web;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class BedrockPipelineOAuthTests
{
    [Fact]
    public async Task BedrockConverse_SupportsNovaToolAny_Guardrails_PromptCaching_ProfileArns_AndEmbeddings()
    {
        var context = IntelligenceTests.Context();
        var draft = IntelligenceTests.Draft(context);
        var toolPayload = JsonSerializer.Serialize(new ExtractionDocument([draft]), Intelligence.Json);
        using var parsedTool = JsonDocument.Parse(toolPayload);

        var capturedBodies = new List<string>();
        var handler = new DelegateHttpHandler(async req =>
        {
            var body = await req.Content!.ReadAsStringAsync();
            capturedBodies.Add(body);
            if (req.RequestUri!.AbsolutePath.EndsWith("/converse", StringComparison.Ordinal))
            {
                var resp = JsonSerializer.Serialize(new
                {
                    stopReason = "tool_use",
                    output = new
                    {
                        message = new
                        {
                            role = "assistant",
                            content = new object[]
                            {
                                new { toolUse = new { toolUseId = "t1", name = "problem_extraction", input = parsedTool.RootElement } }
                            }
                        }
                    },
                    usage = new { inputTokens = 400, outputTokens = 55, cacheReadInputTokens = 310, totalTokens = 455 }
                });
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(resp, Encoding.UTF8, "application/json") };
            }

            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"embedding":[0.0,5.0],"inputTextTokenCount":6}""", Encoding.UTF8, "application/json")
            };
        });

        var options = new IntelligenceOptions
        {
            Enabled = true,
            Extraction = new AiModelOptions
            {
                Provider = "Bedrock",
                Region = "ap-southeast-1",
                Model = "apac.amazon.nova-pro-v1:0",
                ApiKey = "bedrock-bearer-api-key-example-1234567890"
            },
            Embedding = new AiModelOptions
            {
                Provider = "Bedrock",
                Region = "ap-southeast-1",
                Model = "amazon.titan-embed-text-v2:0",
                ApiKey = "bedrock-bearer-api-key-example-1234567890"
            },
            Bedrock = new BedrockRuntimeOptions
            {
                GuardrailId = "gr-brandtracker01",
                GuardrailVersion = "1",
                PromptCaching = true,
                StructuredMode = "auto",
                EmbeddingDimensions = 512
            }
        };

        options.Validate();
        var arnModel = new AiModelOptions
        {
            Provider = "Bedrock",
            Region = "ap-southeast-1",
            Model = "arn:aws:bedrock:ap-southeast-1:123456789012:application-inference-profile/btprod01",
            ApiKey = "bedrock-bearer-api-key-example-1234567890"
        };
        Assert.True(arnModel.IsValidModelIdentifier());

        var ai = new AiProvider(new HttpClient(handler), options);
        var extracted = await ai.ExtractLegacyAsync(context, CancellationToken.None);
        Assert.Single(extracted.Document.Problems);

        var vec = await ai.EmbedAsync("Giao hàng trễ và chưa hoàn tiền", true, CancellationToken.None);
        Assert.Equal(2, vec.Length);
        Assert.Equal(1.0f, vec[1], 4);

        Assert.Equal(2, capturedBodies.Count);
        using var converseReq = JsonDocument.Parse(capturedBodies[0]);
        // Nova uses toolChoice.any in auto mode, plus cachePoint and guardrailConfig
        Assert.True(converseReq.RootElement.GetProperty("toolConfig").GetProperty("toolChoice").TryGetProperty("any", out _));
        Assert.Equal(2, converseReq.RootElement.GetProperty("system").GetArrayLength());
        Assert.Equal("default", converseReq.RootElement.GetProperty("system")[1].GetProperty("cachePoint").GetProperty("type").GetString());
        Assert.Equal("gr-brandtracker01", converseReq.RootElement.GetProperty("guardrailConfig").GetProperty("guardrailIdentifier").GetString());
        Assert.Equal("1", converseReq.RootElement.GetProperty("guardrailConfig").GetProperty("guardrailVersion").GetString());

        using var embedReq = JsonDocument.Parse(capturedBodies[1]);
        Assert.Equal(512, embedReq.RootElement.GetProperty("dimensions").GetInt32());
    }

    [Fact]
    public async Task BedrockConverse_JsonSchemaMode_UnwrapsMarkdownFences_AndGuardrailBlockThrowsAiRefused()
    {
        var context = IntelligenceTests.Context();
        var draft = IntelligenceTests.Draft(context);
        var rawJson = "```json\n" + JsonSerializer.Serialize(new ExtractionDocument([draft]), Intelligence.Json) + "\n```";

        var callIndex = 0;
        var handler = new DelegateHttpHandler(_ =>
        {
            callIndex++;
            var payload = callIndex == 1
                ? JsonSerializer.Serialize(new
                {
                    stopReason = "end_turn",
                    output = new { message = new { role = "assistant", content = new object[] { new { text = rawJson } } } },
                    usage = new { inputTokens = 80, outputTokens = 30 }
                })
                : JsonSerializer.Serialize(new
                {
                    stopReason = "guardrail_intervened",
                    output = new { message = new { role = "assistant", content = Array.Empty<object>() } },
                    usage = new { inputTokens = 80, outputTokens = 0 }
                });
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(payload, Encoding.UTF8, "application/json")
            });
        });

        var options = new IntelligenceOptions
        {
            Enabled = true,
            Extraction = new AiModelOptions
            {
                Provider = "Bedrock",
                Region = "us-east-1",
                Model = "us.meta.llama3-3-70b-instruct-v1:0",
                ApiKey = "bedrock-bearer-token"
            }
        };

        var ai = new AiProvider(new HttpClient(handler), options);
        var ok = await ai.ExtractLegacyAsync(context, CancellationToken.None);
        Assert.Single(ok.Document.Problems);

        var ex = await Assert.ThrowsAsync<AnalysisException>(() => ai.ExtractLegacyAsync(context, CancellationToken.None));
        Assert.Equal("AiRefused", ex.Message);
    }

    [Fact]
    public void PipelinePolicy_RecalibratesSentimentDeadzoneAndClauseMixedWithoutReInference()
    {
        var raw = new Dictionary<string, LocalSentimentHint>(StringComparer.Ordinal)
        {
            ["c1"] = new("Negative", "Negative", 0.58, 0.40, 0.58, 0.62, false, false),
            ["c2"] = new("Mixed", "Negative", 0.55, 0.42, 0.94, 0.92, true, true)
        };

        // Widen deadzone margin to 0.25 and disable clause-mixed splitting
        var strictPolicy = AnalysisPipelinePolicy.Default with
        {
            PolarityDeadzoneMargin = 0.25,
            ClauseMixedSplittingEnabled = false
        };
        var adjusted = PreAiFilterPipeline.ApplySentimentPolicy(raw, strictPolicy)!;
        Assert.Equal("Neutral", adjusted["c1"].Sentiment);
        Assert.Null(adjusted["c1"].BinaryPolarity);
        Assert.Equal("Neutral", adjusted["c2"].Sentiment);
        Assert.False(adjusted["c2"].ClauseMixed);

        // Disable local sentiment completely -> returns null so heuristic cues take over
        var disabledPolicy = AnalysisPipelinePolicy.Default with { LocalSentimentEnabled = false };
        Assert.Null(PreAiFilterPipeline.ApplySentimentPolicy(raw, disabledPolicy));
    }

    [SqlFact]
    public async Task AdminPipelineConfig_LifecycleAndInteractivePreviewWorkEndToEnd()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var admin = await new AccountService(f.Db, new(f.Db, new())).Register(
            new(Guid.NewGuid() + "@example.test", "Admin Pipeline", "pipeline-password-1234"), default, "Admin");
        var member = await new AccountService(f.Db, new(f.Db, new())).Register(
            new(Guid.NewGuid() + "@example.test", "Member Pipeline", "pipeline-password-1234"), default, "Member");

        var sentHealth = new SentimentHealth(new HttpClient(), new LocalSentimentOptions { Enabled = false }, TimeProvider.System);
        var semHealth = new SemanticHealth(new HttpClient(), new LocalSemanticOptions { Enabled = false }, TimeProvider.System);
        var service = new AnalysisPipelineConfigService(
            f.Db, new AnalysisPipelinePolicies(f.Db), new QualityPolicies(f.Db), sentHealth, semHealth);

        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => service.ReadGroupAsync(member.Id, default))).Status);

        var values = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new
        {
            filterPlaceholders = true,
            filterGiveawaySpam = true,
            filterAffiliatePromo = true,
            minMeaningfulChars = 3,
            negativePriorityBoost = 12,
            clauseMixedPriorityBoost = 15,
            generatePlaybooks = true,
            maxPlaybookActionsPerFinding = 4
        }))!;

        var pub = await service.SaveAsync(admin.Id, new(0, values), true, default);
        Assert.Equal(1, pub.Revision);
        Assert.Equal("Published", pub.State);

        var active = await new AnalysisPipelinePolicies(f.Db).ReadAsync(default);
        Assert.Equal(12, active.Policy.NegativePriorityBoost);
        Assert.Equal(4, active.Policy.MaxPlaybookActionsPerFinding);

        var previewJson = JsonSerializer.Serialize(await service.PreviewAsync(admin.Id, new PipelinePreviewInput(
            Values: values,
            PostTitle: "Đánh giá dịch vụ giao hàng",
            Samples:
            [
                new("s1", "chấm hóng ."),
                new("s2", "Đặt hàng 5 ngày chưa giao, gọi tổng đài 3 lần không ai bắt máy, rất bức xúc!")
            ]), default), Intelligence.Json);
        using var previewDoc = JsonDocument.Parse(previewJson);
        Assert.Equal(2, previewDoc.RootElement.GetProperty("summary").GetProperty("totalSamples").GetInt32());
        Assert.Equal(1, previewDoc.RootElement.GetProperty("summary").GetProperty("filteredNoise").GetInt32());
        Assert.Equal(1, previewDoc.RootElement.GetProperty("summary").GetProperty("passedLayer1Hygiene").GetInt32());
    }

    [SqlFact]
    public async Task OAuthGoogleAndGitHub_PkceStateVerifiedEmailAutoLinkAndAdminGateways()
    {
        var oauthHandler = new DelegateHttpHandler(req =>
        {
            var url = req.RequestUri!.AbsoluteUri;
            string json = url switch
            {
                "https://oauth2.googleapis.com/token" => """{"access_token":"google-at-123","token_type":"Bearer"}""",
                "https://openidconnect.googleapis.com/v1/userinfo" => """{"sub":"google-sub-999","email":"oauth.user@example.test","email_verified":true,"name":"Nguyễn OAuth","picture":"https://lh3.googleusercontent.com/a/avatar"}""",
                "https://github.com/login/oauth/access_token" => """{"access_token":"gho_test_token","token_type":"bearer"}""",
                "https://api.github.com/user" => """{"id":887766,"login":"nguyendev","name":"Nguyễn GitHub","avatar_url":"https://avatars.githubusercontent.com/u/887766"}""",
                "https://api.github.com/user/emails" => """[{"email":"unverified@example.test","primary":true,"verified":false},{"email":"oauth.user@example.test","primary":false,"verified":true}]""",
                _ => throw new InvalidOperationException("Unexpected OAuth URL: " + url)
            };
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(json, Encoding.UTF8, "application/json")
            });
        });

        await using var sql = await SqlTestDb.CreateAsync();
        const string adminPass = "oauth-admin-password-1234";
        var adminEmail = Guid.NewGuid() + "@example.test";
        await new AccountService(sql.Db, new(sql.Db, new())).Register(new(adminEmail, "Admin OAuth", adminPass), default, "Admin");

        await using var baseFactory = new ApiTestFactory(sql.Db.Database.GetConnectionString()!);
        await using var app = baseFactory.WithWebHostBuilder(b =>
            b.ConfigureServices(services => services.AddSingleton(new OAuthTransport(oauthHandler))));

        using var adminClient = app.CreateClient(new() { HandleCookies = true, AllowAutoRedirect = false, BaseAddress = new Uri("http://localhost") });
        var csrf1 = await adminClient.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        adminClient.DefaultRequestHeaders.Add("X-CSRF-Token", csrf1.GetProperty("token").GetString());
        var loginResp = await adminClient.PostAsJsonAsync("/api/account/login", new LoginInput(adminEmail, adminPass));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        adminClient.DefaultRequestHeaders.Remove("X-CSRF-Token");
        var csrfResp = await adminClient.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        adminClient.DefaultRequestHeaders.Add("X-CSRF-Token", csrfResp.GetProperty("token").GetString());

        // 1. Admin configures Google & GitHub OAuth Gateways (encrypted at rest)
        var saveResp = await adminClient.PutAsJsonAsync("/api/admin/oauth-gateways", new OAuthGatewayUpdateInput(
            PublicBaseUrl: "",
            GoogleEnabled: true,
            GoogleClientId: "google-client-id.apps.googleusercontent.com",
            GoogleClientSecret: "GOCSPX-super-secret-value-123456",
            ClearGoogleClientSecret: false,
            GitHubEnabled: true,
            GitHubClientId: "Iv1.githubclient123",
            GitHubClientSecret: "ghs_github_secret_value_987654",
            ClearGitHubClientSecret: false));
        Assert.Equal(HttpStatusCode.OK, saveResp.StatusCode);
        var gwStatus = await saveResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(gwStatus.GetProperty("googleReady").GetBoolean());
        Assert.True(gwStatus.GetProperty("gitHubReady").GetBoolean());
        Assert.DoesNotContain("GOCSPX-super-secret", gwStatus.GetRawText(), StringComparison.Ordinal);

        // 2. Public providers endpoint reflects enabled Google & GitHub
        using var anon = app.CreateClient(new() { AllowAutoRedirect = false, HandleCookies = true, BaseAddress = new Uri("http://localhost") });
        var pubProviders = await anon.GetFromJsonAsync<JsonElement>("/api/account/oauth/providers");
        Assert.True(pubProviders.GetProperty("google").GetProperty("enabled").GetBoolean());
        Assert.True(pubProviders.GetProperty("github").GetProperty("enabled").GetBoolean());

        // 3. Google OAuth2 + PKCE start (blocks open redirect //evil.com -> falls back to /dashboard)
        var gStart = await anon.GetAsync("/api/account/oauth/google/start?returnUrl=//evil.example.com/steal");
        Assert.Equal(HttpStatusCode.Redirect, gStart.StatusCode);
        var gAuthUri = gStart.Headers.Location!;
        Assert.Equal("accounts.google.com", gAuthUri.Host);
        var gQuery = HttpUtility.ParseQueryString(gAuthUri.Query);
        Assert.Equal("S256", gQuery["code_challenge_method"]);
        Assert.NotEmpty(gQuery["code_challenge"]!);
        var gState = gQuery["state"]!;

        // 4. Google Callback creates BusinessUser + default Workspace + signs in session
        var gCb = await anon.GetAsync($"/api/account/oauth/google/callback?code=auth-code-google-1&state={Uri.EscapeDataString(gState)}");
        Assert.Equal(HttpStatusCode.Redirect, gCb.StatusCode);
        Assert.Equal("/dashboard", gCb.Headers.Location!.OriginalString);

        var meAfterGoogle = await anon.GetFromJsonAsync<JsonElement>("/api/account/me");
        Assert.Equal("oauth.user@example.test", meAfterGoogle.GetProperty("user").GetProperty("email").GetString());
        var createdUserId = meAfterGoogle.GetProperty("user").GetProperty("id").GetGuid();

        // 5. GitHub OAuth2 + PKCE auto-links to the SAME BusinessUser via verified secondary email (ignoring unverified primary!)
        using var ghBrowser = app.CreateClient(new() { AllowAutoRedirect = false, HandleCookies = true, BaseAddress = new Uri("http://localhost") });
        var ghStart = await ghBrowser.GetAsync("/api/account/oauth/github/start?returnUrl=/crm");
        Assert.Equal(HttpStatusCode.Redirect, ghStart.StatusCode);
        var ghState = HttpUtility.ParseQueryString(ghStart.Headers.Location!.Query)["state"]!;

        var ghCb = await ghBrowser.GetAsync($"/api/account/oauth/github/callback?code=auth-code-gh-1&state={Uri.EscapeDataString(ghState)}");
        Assert.Equal(HttpStatusCode.Redirect, ghCb.StatusCode);
        Assert.Equal("/crm", ghCb.Headers.Location!.OriginalString);

        var meAfterGh = await ghBrowser.GetFromJsonAsync<JsonElement>("/api/account/me");
        Assert.Equal(createdUserId, meAfterGh.GetProperty("user").GetProperty("id").GetGuid());

        var extList = await ghBrowser.GetFromJsonAsync<JsonElement>("/api/account/external-logins");
        Assert.Equal(2, extList.GetProperty("items").GetArrayLength());

        // 6. Tampered state is rejected cleanly without 500
        var badCb = await ghBrowser.GetAsync("/api/account/oauth/github/callback?code=abc&state=tampered");
        Assert.Equal(HttpStatusCode.Redirect, badCb.StatusCode);
        Assert.Contains("oauthError=invalid_state", badCb.Headers.Location!.OriginalString, StringComparison.Ordinal);
    }

    private sealed class DelegateHttpHandler(Func<HttpRequestMessage, Task<HttpResponseMessage>> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            handler(request);
    }
}

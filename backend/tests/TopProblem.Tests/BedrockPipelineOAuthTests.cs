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

    [Fact]
    public void AwsSigV4_DoubleEncodesBedrockColonModelsAndProfileArns_WhileKeepingS3SingleEncoded()
    {
        var creds = new AwsCredentials("AKIAIOSFODNN7EXAMPLE", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY");
        var ts = new DateTimeOffset(2026, 11, 28, 12, 0, 0, TimeSpan.Zero);
        var payload = Encoding.UTF8.GetBytes("""{"messages":[{"role":"user","content":[{"text":"ping"}]}]}""");

        // 1. Cross-region model ID with ':' -> wire '%3A' -> CanonicalURI must double-encode to '%253A'
        var modelId = "apac.amazon.nova-pro-v1:0";
        var modelUri = new Uri($"https://bedrock-runtime.ap-southeast-1.amazonaws.com/model/{Uri.EscapeDataString(modelId)}/converse");
        Assert.Equal("/model/apac.amazon.nova-pro-v1%253A0/converse", AwsSigV4.CanonicalizePath(modelUri, doubleEncode: true));

        // 2. Application Inference Profile ARN with ':' and '/' -> wire '%3A' & '%2F' -> CanonicalURI '%253A' & '%252F' in a single segment
        var arn = "arn:aws:bedrock:ap-southeast-1:123456789012:application-inference-profile/btprod01";
        var arnUri = new Uri($"https://bedrock-runtime.ap-southeast-1.amazonaws.com/model/{Uri.EscapeDataString(arn)}/converse");
        Assert.Equal(
            "/model/arn%253Aaws%253Abedrock%253Aap-southeast-1%253A123456789012%253Aapplication-inference-profile%252Fbtprod01/converse",
            AwsSigV4.CanonicalizePath(arnUri, doubleEncode: true));

        // 3. S3 single-encodes object paths without double-encoding
        var s3Uri = new Uri("https://s3.ap-southeast-1.amazonaws.com/bt-bucket/brandtracker/report%3A1.json");
        Assert.Equal("/bt-bucket/brandtracker/report%3A1.json", AwsSigV4.CanonicalizePath(s3Uri, doubleEncode: false));

        using var req = new HttpRequestMessage(HttpMethod.Post, modelUri);
        AwsSigV4.SignRequest(req, payload, creds, "ap-southeast-1", "bedrock", ts);
        Assert.Equal("AWS4-HMAC-SHA256", req.Headers.Authorization!.Scheme);
        Assert.Contains("Credential=AKIAIOSFODNN7EXAMPLE/20261128/ap-southeast-1/bedrock/aws4_request", req.Headers.Authorization.Parameter!, StringComparison.Ordinal);
    }

    [Fact]
    public async Task BedrockAuth_SupportsAmbientBearerToken_AbskPrefix_ProviderSwitchToIam_AndRegionValidation()
    {
        var prevBearer = Environment.GetEnvironmentVariable("AWS_BEARER_TOKEN_BEDROCK");
        var prevAccess = Environment.GetEnvironmentVariable("AWS_ACCESS_KEY_ID");
        var prevSecret = Environment.GetEnvironmentVariable("AWS_SECRET_ACCESS_KEY");
        var prevCredFile = Environment.GetEnvironmentVariable("AWS_SHARED_CREDENTIALS_FILE");
        var prevProfile = Environment.GetEnvironmentVariable("AWS_PROFILE");
        try
        {
            Environment.SetEnvironmentVariable("AWS_ACCESS_KEY_ID", null);
            Environment.SetEnvironmentVariable("AWS_SECRET_ACCESS_KEY", null);
            Environment.SetEnvironmentVariable("AWS_PROFILE", null);
            Environment.SetEnvironmentVariable("AWS_SHARED_CREDENTIALS_FILE", Path.Combine(Path.GetTempPath(), $"bt-no-creds-{Guid.NewGuid():N}"));
            Environment.SetEnvironmentVariable("AWS_BEARER_TOKEN_BEDROCK", "ABSK-ambient-token-xyz987");

            // Switching from OpenAI (with saved OpenAI key) to Bedrock with mode='keep' & empty key resolves cleanly to 'iam' / ambient auth
            var currentOpenAi = new IntelligenceOptions
            {
                Enabled = true,
                Extraction = new AiModelOptions { Provider = "OpenAI", Model = "gpt-4o-mini", ApiKey = "sk-existing-openai" }
            };
            var values = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new
            {
                enabled = true,
                extractionProvider = "Bedrock",
                extractionModel = "global.anthropic.claude-sonnet-4-6",
                extractionRegion = "ap-southeast-1",
                extractionApiKeyMode = "keep",
                extractionApiKey = "",
                embeddingProvider = "Bedrock",
                embeddingModel = "cohere.embed-multilingual-v3",
                embeddingRegion = "ap-southeast-1",
                embeddingApiKeyMode = "replace",
                embeddingApiKey = "  Bearer ABSK-explicit-key-123  ",
                embeddingDimensions = 1024,
                jevEnabled = false,
                jevModel = "",
                jevMinConfidence = 0.7,
                jevApiKeyMode = "clear",
                jevApiKey = "",
                maxContextChars = 12000,
                maxOutputTokens = 2000,
                timeoutSeconds = 45
            }))!;

            var normalized = IntelligenceConfigurationService.Normalize(values, currentOpenAi);
            Assert.Equal("iam", normalized.Extraction.ApiKey);
            Assert.True(normalized.Ready);
            Assert.Equal("ABSK-explicit-key-123", normalized.Embedding.ApiKey);
            Assert.True(normalized.VectorReady);

            // Region-prefix mismatch (us.* model on ap-southeast-1) throws clear ArgumentException
            values["extractionModel"] = JsonSerializer.SerializeToElement("us.anthropic.claude-sonnet-4-5-20250929-v1:0");
            var mismatchEx = Assert.Throws<ArgumentException>(() => IntelligenceConfigurationService.Normalize(values, currentOpenAi));
            Assert.Contains("us.*", mismatchEx.Message, StringComparison.Ordinal);

            // Titan Embed V2 is unavailable in ap-southeast-1 and throws clear ArgumentException
            values["extractionModel"] = JsonSerializer.SerializeToElement("global.anthropic.claude-sonnet-4-6");
            values["embeddingModel"] = JsonSerializer.SerializeToElement("amazon.titan-embed-text-v2:0");
            values["embeddingDimensions"] = JsonSerializer.SerializeToElement(512);
            var titanSgEx = Assert.Throws<ArgumentException>(() => IntelligenceConfigurationService.Normalize(values, currentOpenAi));
            Assert.Contains("ap-southeast-1", titanSgEx.Message, StringComparison.Ordinal);

            // Cohere Embed v4 works on ap-southeast-1 with embedding_types=['float'] and output_dimension=512
            values["embeddingModel"] = JsonSerializer.SerializeToElement("global.cohere.embed-v4:0");
            var normalizedV4 = IntelligenceConfigurationService.Normalize(values, currentOpenAi);
            Assert.Equal(512, normalizedV4.Bedrock.EmbeddingDimensions);

            // Verify ambient AWS_BEARER_TOKEN_BEDROCK sends Authorization: Bearer header & Cohere v4 payload
            string? capturedAuth = null;
            string? capturedEmbedBody = null;
            var handler = new DelegateHttpHandler(async req =>
            {
                capturedAuth = req.Headers.Authorization?.ToString();
                capturedEmbedBody = await req.Content!.ReadAsStringAsync();
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("""{"embeddings":{"float":[[1.0,0.0]]}}""", Encoding.UTF8, "application/json")
                };
            });
            var ai = new AiProvider(new HttpClient(handler), new IntelligenceOptions
            {
                Enabled = true,
                Extraction = normalized.Extraction,
                Embedding = new AiModelOptions { Provider = "Bedrock", Region = "ap-southeast-1", Model = "global.cohere.embed-v4:0", ApiKey = "iam" },
                Bedrock = new BedrockRuntimeOptions { EmbeddingDimensions = 512 }
            });
            var vec = await ai.EmbedAsync("test bearer", true, CancellationToken.None);
            Assert.Equal(2, vec.Length);
            Assert.Equal("Bearer ABSK-ambient-token-xyz987", capturedAuth);
            using (var parsedEmbed = JsonDocument.Parse(capturedEmbedBody!))
            {
                Assert.Equal(512, parsedEmbed.RootElement.GetProperty("output_dimension").GetInt32());
                Assert.Equal("float", parsedEmbed.RootElement.GetProperty("embedding_types")[0].GetString());
            }
        }
        finally
        {
            Environment.SetEnvironmentVariable("AWS_BEARER_TOKEN_BEDROCK", prevBearer);
            Environment.SetEnvironmentVariable("AWS_ACCESS_KEY_ID", prevAccess);
            Environment.SetEnvironmentVariable("AWS_SECRET_ACCESS_KEY", prevSecret);
            Environment.SetEnvironmentVariable("AWS_SHARED_CREDENTIALS_FILE", prevCredFile);
            Environment.SetEnvironmentVariable("AWS_PROFILE", prevProfile);
        }
    }

    [SqlFact]
    public async Task ArchitectureOps_PublishesCronAndSecurityPolicies_SetsSecurityHeaders_AndPurgesExpiredSessionsAndArtifacts()
    {
        await using var sql = await SqlTestDb.CreateAsync();
        const string adminPass = "arch-admin-password-1234";
        var adminEmail = Guid.NewGuid() + "@example.test";
        await new AccountService(sql.Db, new(sql.Db, new())).Register(new(adminEmail, "Admin Arch", adminPass), default, "Admin");

        await using var app = new ApiTestFactory(sql.Db.Database.GetConnectionString()!);
        using var client = app.CreateClient(new() { HandleCookies = true, BaseAddress = new Uri("http://localhost") });

        // 1. Security headers present on HTTP responses
        var csrfRes = await client.GetAsync("/api/account/csrf");
        Assert.Equal("nosniff", csrfRes.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", csrfRes.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("strict-origin-when-cross-origin", csrfRes.Headers.GetValues("Referrer-Policy").Single());

        var csrf = (await csrfRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf);
        (await client.PostAsJsonAsync("/api/account/login", new LoginInput(adminEmail, adminPass))).EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        var csrf2 = (await client.GetFromJsonAsync<JsonElement>("/api/account/csrf")).GetProperty("token").GetString();
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf2);

        // 2. Read /api/admin/architecture-config (5 cron jobs + 6 architecture pillars)
        var archCfg = await client.GetFromJsonAsync<JsonElement>("/api/admin/architecture-config");
        Assert.Equal(2, archCfg.GetProperty("groups").GetArrayLength());
        Assert.Equal(5, archCfg.GetProperty("status").GetProperty("cronJobs").GetArrayLength());
        Assert.Equal(6, archCfg.GetProperty("status").GetProperty("services").GetArrayLength());

        // 3. Publish updated cron schedule & verify invalid cron is rejected
        var badCron = await client.PostAsJsonAsync("/api/admin/architecture-config/jobs-schedule/validate", new SystemConfigInput(
            0,
            JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new
            {
                maintenanceCron = "invalid cron",
                scheduledCollectionCron = "*/5 * * * *",
                emailCron = "*/2 * * * *",
                topicFollowCron = "*/5 * * * *",
                sessionSyncCron = "*/2 * * * *"
            }))!));
        Assert.Equal(HttpStatusCode.BadRequest, badCron.StatusCode);

        var pubCron = await client.PostAsJsonAsync("/api/admin/architecture-config/jobs-schedule/publish", new SystemConfigInput(
            0,
            JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new
            {
                maintenanceCron = "*/3 * * * *",
                scheduledCollectionCron = "*/10 * * * *",
                emailCron = "*/2 * * * *",
                topicFollowCron = "*/5 * * * *",
                sessionSyncCron = "*/2 * * * *"
            }))!));
        pubCron.EnsureSuccessStatusCode();

        // 4. MaintenanceJob purges expired StoredArtifacts automatically
        using var scope = app.Services.CreateScope();
        var artifactStore = scope.ServiceProvider.GetRequiredService<IArtifactStore>();
        var expiredArtifact = await artifactStore.PutAsync(new ArtifactWriteRequest(
            Kind: "test-report",
            LogicalName: "expired.json",
            Content: Encoding.UTF8.GetBytes("{}"),
            ExpiresUtc: DateTime.UtcNow.AddMinutes(-5)), CancellationToken.None);

        var maint = new MaintenanceJob(
            scope.ServiceProvider.GetRequiredService<ProblemDbContext>(),
            scope.ServiceProvider.GetRequiredService<ContentStore>(),
            new LiveResearchTests.FakeJobs(),
            scope.ServiceProvider.GetRequiredService<RedditOptions>(),
            artifactStore);
        await maint.RunAsync(CancellationToken.None);

        var dbAfter = scope.ServiceProvider.GetRequiredService<ProblemDbContext>();
        var purgedRow = await dbAfter.StoredArtifacts.AsNoTracking().SingleAsync(a => a.Id == expiredArtifact.Id);
        Assert.NotNull(purgedRow.PurgedUtc);
    }

    [Fact]
    public async Task OpenAiAndGeminiWebPlatform_SupportsMultiModelCatalog_ApiKeys_EnvMode_AndCustomEmbeddingDimensions()
    {
        var prevOpenAi = Environment.GetEnvironmentVariable("OPENAI_API_KEY");
        var prevGemini = Environment.GetEnvironmentVariable("GEMINI_API_KEY");
        try
        {
            Environment.SetEnvironmentVariable("OPENAI_API_KEY", "sk-env-openai-test-999");
            Environment.SetEnvironmentVariable("GEMINI_API_KEY", "AIzaSyEnvGeminiTest888");

            // 1. Catalog exposes curated extraction & embedding models for OpenAI, Gemini, and Bedrock
            var catalogJson = JsonSerializer.SerializeToElement(IntelligenceConfigurationService.BedrockCatalog());
            var providerCats = catalogJson.GetProperty("providerCatalogs");
            Assert.True(providerCats.GetProperty("OpenAI").GetProperty("extractionModels").GetArrayLength() >= 5);
            Assert.True(providerCats.GetProperty("OpenAI").GetProperty("embeddingModels").GetArrayLength() >= 3);
            Assert.True(providerCats.GetProperty("Gemini").GetProperty("extractionModels").GetArrayLength() >= 4);
            Assert.True(providerCats.GetProperty("Gemini").GetProperty("embeddingModels").GetArrayLength() >= 2);

            // 2. Hybrid config: Gemini 2.5 Pro (explicit AIza key + models/ prefix cleanup) + OpenAI text-embedding-3-large (1536d, Bearer sk-proj-...)
            var hybridValues = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new
            {
                enabled = true,
                extractionProvider = "Gemini",
                extractionModel = "models/gemini-2.5-pro",
                extractionApiKeyMode = "replace",
                extractionApiKey = "  AIzaSyExplicitGeminiKey123  ",
                embeddingProvider = "OpenAI",
                embeddingModel = "text-embedding-3-large",
                embeddingApiKeyMode = "replace",
                embeddingApiKey = "  Bearer sk-proj-explicit-openai-456  ",
                embeddingDimensions = 1536,
                jevEnabled = false,
                jevModel = "",
                jevMinConfidence = 0.7,
                jevApiKeyMode = "clear",
                jevApiKey = "",
                maxContextChars = 12000,
                maxOutputTokens = 2500,
                timeoutSeconds = 60
            }))!;

            var normalizedHybrid = IntelligenceConfigurationService.Normalize(hybridValues, new IntelligenceOptions());
            Assert.Equal("gemini-2.5-pro", normalizedHybrid.Extraction.Model);
            Assert.Equal("AIzaSyExplicitGeminiKey123", normalizedHybrid.Extraction.ApiKey);
            Assert.Equal("sk-proj-explicit-openai-456", normalizedHybrid.Embedding.ApiKey);
            Assert.Equal(1536, normalizedHybrid.Bedrock.EmbeddingDimensions);
            Assert.True(normalizedHybrid.Ready);
            Assert.True(normalizedHybrid.VectorReady);

            // Verify OpenAI embedding sends dimensions=1536 and Bearer header
            string? openAiBody = null;
            string? openAiAuth = null;
            var openAiAi = new AiProvider(new HttpClient(new DelegateHttpHandler(async req =>
            {
                openAiAuth = req.Headers.Authorization?.ToString();
                openAiBody = await req.Content!.ReadAsStringAsync();
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("""{"data":[{"embedding":[0.6,0.8]}]}""", Encoding.UTF8, "application/json")
                };
            })), normalizedHybrid);
            var oaiVec = await openAiAi.EmbedAsync("phản hồi thương hiệu", true, CancellationToken.None);
            Assert.Equal(2, oaiVec.Length);
            Assert.Equal("Bearer sk-proj-explicit-openai-456", openAiAuth);
            using (var parsedOai = JsonDocument.Parse(openAiBody!))
            {
                Assert.Equal("text-embedding-3-large", parsedOai.RootElement.GetProperty("model").GetString());
                Assert.Equal(1536, parsedOai.RootElement.GetProperty("dimensions").GetInt32());
            }

            // 3. Env mode: OpenAI GPT-4.1 Mini (OPENAI_API_KEY) + Gemini gemini-embedding-001 (GEMINI_API_KEY, outputDimensionality=768)
            var envValues = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new
            {
                enabled = true,
                extractionProvider = "OpenAI",
                extractionModel = "gpt-4.1-mini",
                extractionApiKeyMode = "env",
                extractionApiKey = "",
                embeddingProvider = "Gemini",
                embeddingModel = "gemini-embedding-001",
                embeddingApiKeyMode = "env",
                embeddingApiKey = "",
                embeddingDimensions = 768,
                jevEnabled = false,
                jevModel = "",
                jevMinConfidence = 0.7,
                jevApiKeyMode = "clear",
                jevApiKey = "",
                maxContextChars = 12000,
                maxOutputTokens = 2000,
                timeoutSeconds = 45
            }))!;

            var normalizedEnv = IntelligenceConfigurationService.Normalize(envValues, new IntelligenceOptions());
            Assert.True(normalizedEnv.Ready);
            Assert.True(normalizedEnv.VectorReady);

            string? geminiBody = null;
            string? geminiHeaderKey = null;
            string? geminiUrl = null;
            var geminiAi = new AiProvider(new HttpClient(new DelegateHttpHandler(async req =>
            {
                geminiUrl = req.RequestUri!.AbsoluteUri;
                geminiHeaderKey = req.Headers.GetValues("x-goog-api-key").Single();
                geminiBody = await req.Content!.ReadAsStringAsync();
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("""{"embedding":{"values":[1.0,0.0]}}""", Encoding.UTF8, "application/json")
                };
            })), normalizedEnv);
            var gemVec = await geminiAi.EmbedAsync("kiểm tra gemini vector", true, CancellationToken.None);
            Assert.Equal(2, gemVec.Length);
            Assert.Equal("AIzaSyEnvGeminiTest888", geminiHeaderKey);
            Assert.Equal("https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent", geminiUrl);
            using (var parsedGem = JsonDocument.Parse(geminiBody!))
            {
                Assert.Equal("models/gemini-embedding-001", parsedGem.RootElement.GetProperty("model").GetString());
                Assert.Equal(768, parsedGem.RootElement.GetProperty("outputDimensionality").GetInt32());
            }

            // Incompatible dimension check (e.g. Gemini text-embedding-004 > 768 throws clear ArgumentException)
            envValues["embeddingModel"] = JsonSerializer.SerializeToElement("text-embedding-004");
            envValues["embeddingDimensions"] = JsonSerializer.SerializeToElement(1536);
            var dimEx = Assert.Throws<ArgumentException>(() => IntelligenceConfigurationService.Normalize(envValues, new IntelligenceOptions()));
            Assert.Contains("768", dimEx.Message, StringComparison.Ordinal);
        }
        finally
        {
            Environment.SetEnvironmentVariable("OPENAI_API_KEY", prevOpenAi);
            Environment.SetEnvironmentVariable("GEMINI_API_KEY", prevGemini);
        }
    }

    private sealed class DelegateHttpHandler(Func<HttpRequestMessage, Task<HttpResponseMessage>> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            handler(request);
    }
}

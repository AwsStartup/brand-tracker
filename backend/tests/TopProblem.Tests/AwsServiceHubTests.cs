using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class AwsServiceHubTests
{
    [SqlFact]
    public async Task AwsServiceHub_ToggleConfigureProbeAndArtifactSnapshot_UpdatesLiveRuntimeWithoutRestart()
    {
        await using var f = await SqlTestDb.CreateAsync();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b =>
            b.ConfigureServices(s =>
            {
                s.RemoveAll<IEmailTransport>();
                s.AddSingleton<IEmailTransport>(new TestEmailTransport());
                s.RemoveAll<BusinessOptions>();
                s.AddSingleton(new BusinessOptions { Enabled = true, RegistrationEnabled = true, FreeSearchLimit = 5 });
            }));

        using var client = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new Uri("http://localhost") });

        await SetCsrf(client);
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("aws-hub-admin@example.test", "AWS Admin", "password-for-aws-hub-123"))).EnsureSuccessStatusCode();
        await SetCsrf(client);

        // Member is forbidden from reading AWS Service Hub
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/aws-services")).StatusCode);

        await f.Db.BusinessUsers.ExecuteUpdateAsync(p => p.SetProperty(u => u.Role, "Admin"));

        // 1. Read full 15-service AWS & System hub + 6 architecture recommendations
        var hub = await client.GetFromJsonAsync<JsonElement>("/api/admin/aws-services");
        Assert.Equal(15, hub.GetProperty("services").GetArrayLength());
        Assert.Equal(6, hub.GetProperty("recommendations").GetArrayLength());

        // 2. Toggle native-social-sources OFF -> /api/status immediately reflects all sources disabled without restart!
        var toggledOff = await client.PostAsJsonAsync("/api/admin/aws-services/native-social-sources/toggle", new { enabled = false });
        toggledOff.EnsureSuccessStatusCode();
        var statusOff = await client.GetFromJsonAsync<JsonElement>("/api/status");
        foreach (var src in statusOff.GetProperty("sources").EnumerateArray())
        {
            Assert.False(src.GetProperty("enabled").GetBoolean());
        }

        // Toggle native-social-sources back ON with custom YouTube=true, TikTok=false
        var updatedSources = await client.PutAsJsonAsync("/api/admin/aws-services/native-social-sources", new
        {
            enabled = true,
            values = new Dictionary<string, object>
            {
                ["youTubeEnabled"] = true,
                ["facebookEnabled"] = true,
                ["tikTokEnabled"] = false,
                ["threadsEnabled"] = true,
                ["redditEnabled"] = true,
                ["arcticShiftEnabled"] = true,
                ["hackerNewsEnabled"] = true,
                ["sourcesRequestsPerMinute"] = 15,
                ["sourcesRetentionHours"] = 24
            }
        });
        updatedSources.EnsureSuccessStatusCode();
        var statusCustom = await client.GetFromJsonAsync<JsonElement>("/api/status");
        var yt = statusCustom.GetProperty("sources").EnumerateArray().Single(x => x.GetProperty("id").GetString() == "youtube");
        var tt = statusCustom.GetProperty("sources").EnumerateArray().Single(x => x.GetProperty("id").GetString() == "tiktok");
        Assert.True(yt.GetProperty("enabled").GetBoolean());
        Assert.False(tt.GetProperty("enabled").GetBoolean());

        // Account requests and background jobs must use the published SMTP snapshot.
        (await client.PutAsJsonAsync("/api/admin/aws-services/aws-ses-email", new
        {
            enabled = true,
            values = new { emailProvider = "SMTP", emailFromAddress = "sender@example.test",
                emailPublicBaseUrl = "https://example.test", smtpHost = "smtp.example.test", smtpUsername = "sender" },
            secrets = new { emailSecret = "test-smtp-password" }
        })).EnsureSuccessStatusCode();
        var prefs = await client.GetFromJsonAsync<JsonElement>("/api/account/notifications");
        Assert.True(prefs.GetProperty("available").GetBoolean());
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync("/api/account/notifications/verify/request", new { })).StatusCode);
        var pending = await f.Db.Set<EmailNotification>().AsNoTracking().SingleAsync(n => n.Category == "Verification");
        Assert.Equal("Pending", pending.State);
        await using (var jobScope = factory.Services.CreateAsyncScope())
        {
            var job = ActivatorUtilities.CreateInstance<EmailNotificationJob>(jobScope.ServiceProvider);
            await job.RunAsync(default);
        }
        Assert.True(await f.Db.Set<EmailNotification>().AnyAsync(n => n.Id == pending.Id && n.State == "Sent"));
        (await client.PostAsJsonAsync("/api/admin/aws-services/aws-ses-email/toggle", new { enabled = false })).EnsureSuccessStatusCode();
        prefs = await client.GetFromJsonAsync<JsonElement>("/api/account/notifications");
        Assert.False(prefs.GetProperty("available").GetBoolean());

        // 3. Configure CloudFront Origin Verify Secret & verify encrypted storage hint (never echoes raw secret!)
        const string originSecret = "cf-origin-super-secret-token-2026";
        var cfRes = await client.PutAsJsonAsync("/api/admin/aws-services/aws-cloudfront-waf", new
        {
            enabled = true,
            values = new Dictionary<string, object>
            {
                ["cloudFrontDomain"] = "https://d111111abcdef8.cloudfront.net",
                ["wafRateLimitPer5Min"] = 2000,
                ["securityHeadersEnabled"] = true,
                ["hstsEnabled"] = true,
                ["enforceOriginVerify"] = false,
                ["originHeaderName"] = "X-Origin-Verify"
            },
            secrets = new Dictionary<string, string>
            {
                ["originVerifySecret"] = originSecret
            }
        });
        cfRes.EnsureSuccessStatusCode();
        var cfBody = await cfRes.Content.ReadAsStringAsync();
        Assert.DoesNotContain(originSecret, cfBody);
        Assert.Contains("cf-o••••026", cfBody);

        // 4. Probe S3/Local Artifact Store roundtrip (Put -> Read -> SHA256 Verify -> Delete)
        var probeRes = await client.PostAsJsonAsync("/api/admin/aws-services/aws-s3-artifacts/probe", new { });
        probeRes.EnsureSuccessStatusCode();
        var probeJson = await probeRes.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(probeJson.GetProperty("ok").GetBoolean());

        // 5. Create Architecture Diagnostic Snapshot in Artifact Store & download it
        var snapRes = await client.PostAsJsonAsync("/api/admin/artifacts/snapshot", new { });
        snapRes.EnsureSuccessStatusCode();
        var snapJson = await snapRes.Content.ReadFromJsonAsync<JsonElement>();
        var artifactId = snapJson.GetProperty("id").GetGuid();

        var dlRes = await client.GetAsync($"/api/artifacts/{artifactId}/download");
        dlRes.EnsureSuccessStatusCode();
        var dlText = await dlRes.Content.ReadAsStringAsync();
        Assert.Contains("aws-cloudfront-waf", dlText);

        var delRes = await client.DeleteAsync($"/api/admin/artifacts/{artifactId}");
        Assert.Equal(HttpStatusCode.NoContent, delRes.StatusCode);
    }

    private sealed class TestEmailTransport : IEmailTransport
    {
        public Task SendAsync(Guid id, string subject, EmailPayload payload, CancellationToken ct)
        {
            Assert.Equal("aws-hub-admin@example.test", payload.To);
            Assert.Contains("https://example.test", payload.Text);
            return Task.CompletedTask;
        }
    }

    private static async Task SetCsrf(HttpClient client)
    {
        var csrf = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf.GetProperty("token").GetString());
    }
}

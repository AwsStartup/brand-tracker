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

public sealed class SiteSettingsTests
{
    private static Dictionary<string, JsonElement> ToMap(object value) =>
        JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(value, Intelligence.Json))!;

    [Fact]
    public void Normalize_EnforcesAllowlistBoundsAndSafeCtaUrls()
    {
        var validIdentity = ToMap(new SiteIdentitySettings(
            BrandName: "BrandTracker Enterprise",
            AnnouncementEnabled: true,
            AnnouncementTone: "success",
            AnnouncementText: "Thông báo bảo trì định kỳ",
            AnnouncementCtaLabel: "Xem gói",
            AnnouncementCtaUrl: "/pricing"));
        var json = SiteSettingsService.Normalize("site-identity", validIdentity);
        Assert.Contains("BrandTracker Enterprise", json);

        var jsUrl = ToMap(new SiteIdentitySettings(AnnouncementCtaUrl: "javascript:alert(1)"));
        Assert.Throws<ArgumentException>(() => SiteSettingsService.Normalize("site-identity", jsUrl));

        var protoRelative = ToMap(new SiteIdentitySettings(AnnouncementCtaUrl: "//evil.example.test"));
        Assert.Throws<ArgumentException>(() => SiteSettingsService.Normalize("site-identity", protoRelative));

        var badSeats = ToMap(new CommercialPolicySettings(DefaultBusinessSeats: 20, DefaultBusinessMaxSeats: 10));
        Assert.Throws<ArgumentException>(() => SiteSettingsService.Normalize("commercial-policy", badSeats));

        var outOfRange = ToMap(new CommercialPolicySettings(FreeSearchLimit: 1005));
        Assert.Throws<ArgumentException>(() => SiteSettingsService.Normalize("commercial-policy", outOfRange));
    }

    [SqlFact]
    public async Task SiteSettings_DraftPublishRollback_And_CommercialRuntimeOverrides()
    {
        await using var f = await SqlTestDb.CreateAsync();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b =>
            b.ConfigureServices(s =>
            {
                s.RemoveAll<BusinessOptions>();
                s.AddSingleton(new BusinessOptions { Enabled = true, RegistrationEnabled = true, FreeSearchLimit = 5 });
            }));

        using var client = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new Uri("http://localhost") });

        // 1. Public read works anonymously with clean defaults
        var initialPublic = await client.GetFromJsonAsync<JsonElement>("/api/config/public");
        Assert.Equal("BrandTracker", initialPublic.GetProperty("identity").GetProperty("brandName").GetString());
        Assert.True(initialPublic.GetProperty("commercial").GetProperty("registrationEnabled").GetBoolean());

        // 2. Register member + promote an admin
        await SetCsrf(client);
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput("member-cms@example.test", "Member CMS", "password-for-cms-test-123"))).EnsureSuccessStatusCode();
        await SetCsrf(client);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/site-settings")).StatusCode);

        await f.Db.BusinessUsers.ExecuteUpdateAsync(p => p.SetProperty(u => u.Role, "Admin"));

        // Verify system-config still returns exact 9 groups while site-settings returns 5 groups
        var sysGroups = (await client.GetFromJsonAsync<JsonElement>("/api/admin/system-config")).GetProperty("groups");
        Assert.Equal(9, sysGroups.GetArrayLength());
        var siteGroups = (await client.GetFromJsonAsync<JsonElement>("/api/admin/site-settings")).GetProperty("groups");
        Assert.Equal(5, siteGroups.GetArrayLength());

        // 3. Draft does not change public config; Publish updates live CMS & supports Rollback
        var draftIdentity = ToMap(new SiteIdentitySettings(
            BrandName: "BrandTracker Draft",
            AnnouncementEnabled: true,
            AnnouncementTone: "info",
            AnnouncementText: "Bản nháp chưa xuất bản"));
        (await client.PostAsJsonAsync("/api/admin/site-settings/site-identity/draft", new SystemConfigInput(0, draftIdentity))).EnsureSuccessStatusCode();
        Assert.Equal("BrandTracker", (await client.GetFromJsonAsync<JsonElement>("/api/config/public")).GetProperty("identity").GetProperty("brandName").GetString());

        var pubIdentity1 = ToMap(new SiteIdentitySettings(
            BrandName: "BrandTracker VN",
            AnnouncementEnabled: true,
            AnnouncementTone: "primary",
            AnnouncementText: "Hệ thống nâng cấp gói Business đa ghế",
            AnnouncementCtaLabel: "Bảng giá",
            AnnouncementCtaUrl: "/pricing"));
        var rev1 = await (await client.PostAsJsonAsync("/api/admin/site-settings/site-identity/publish", new SystemConfigInput(0, pubIdentity1)))
            .Content.ReadFromJsonAsync<JsonElement>();
        var rev1Num = rev1.GetProperty("revision").GetInt32();

        var afterPub1 = await client.GetFromJsonAsync<JsonElement>("/api/config/public");
        Assert.Equal("BrandTracker VN", afterPub1.GetProperty("identity").GetProperty("brandName").GetString());
        Assert.True(afterPub1.GetProperty("identity").GetProperty("announcementEnabled").GetBoolean());

        var pubIdentity2 = ToMap(new SiteIdentitySettings(BrandName: "BrandTracker V2", AnnouncementEnabled: false));
        var rev2 = await (await client.PostAsJsonAsync("/api/admin/site-settings/site-identity/publish", new SystemConfigInput(rev1Num, pubIdentity2)))
            .Content.ReadFromJsonAsync<JsonElement>();
        var rev2Num = rev2.GetProperty("revision").GetInt32();
        Assert.Equal("BrandTracker V2", (await client.GetFromJsonAsync<JsonElement>("/api/config/public")).GetProperty("identity").GetProperty("brandName").GetString());

        (await client.PostAsJsonAsync("/api/admin/site-settings/site-identity/rollback", new SystemConfigRollback(rev2Num, rev1Num))).EnsureSuccessStatusCode();
        Assert.Equal("BrandTracker VN", (await client.GetFromJsonAsync<JsonElement>("/api/config/public")).GetProperty("identity").GetProperty("brandName").GetString());

        // 4. Publish commercial-policy: dynamically closes new registration & updates freeSearchLimit
        var commPolicy = ToMap(new CommercialPolicySettings(
            RegistrationEnabled: false,
            FreeSearchLimit: 15,
            OrderExpiryHours: 48,
            InviteDefaultExpiryHours: 72,
            DefaultBusinessSeats: 10,
            DefaultBusinessMaxSeats: 100,
            DefaultExtraSeatPriceVnd: 89000));
        (await client.PostAsJsonAsync("/api/admin/site-settings/commercial-policy/publish", new SystemConfigInput(0, commPolicy))).EnsureSuccessStatusCode();

        var plansJson = await client.GetFromJsonAsync<JsonElement>("/api/billing/plans");
        Assert.Equal(15, plansJson.GetProperty("freeSearchLimit").GetInt32());

        using var anonClient = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new Uri("http://localhost") });
        await SetCsrf(anonClient);
        var regBlocked = await anonClient.PostAsJsonAsync("/api/account/register", new RegisterInput("blocked-user@example.test", "Blocked", "password-for-cms-test-123"));
        Assert.Equal(HttpStatusCode.Forbidden, regBlocked.StatusCode);
    }

    private static async Task SetCsrf(HttpClient client)
    {
        var csrf = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf.GetProperty("token").GetString());
    }
}

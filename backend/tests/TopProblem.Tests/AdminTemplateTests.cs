using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class AdminTemplateTests
{
    [SqlFact]
    public async Task SamplesRequireCurrentAdminAndNeverExposeThePhpSource()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var business = new BusinessService(fixture.Db, new BusinessOptions());
        var accounts = new AccountService(fixture.Db, business);
        var member = await accounts.Register(new("minia-member@example.test", "Member", "minia-test-password-123"), default);
        var admin = await accounts.Register(new("minia-admin@example.test", "Admin", "minia-test-password-123"), default, "Admin");
        await using var factory = new ApiTestFactory(fixture.Db.Database.GetConnectionString()!);
        using var client = factory.CreateClient(new() { HandleCookies = true, AllowAutoRedirect = false, BaseAddress = new Uri("http://localhost") });
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/template/catalog")).StatusCode);
        await Login(client, member.Email);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/template/catalog")).StatusCode);
        await Login(client, admin.Email);
        foreach (var page in new[] { "catalog", "index", "ui-toasts", "form-validation", "layouts-horizontal-rtl", "auth-login", "logout", "documentation/index" })
        {
            var response = await client.GetAsync("/api/admin/template/" + page);
            Assert.Equal(HttpStatusCode.Gone, response.StatusCode);
            Assert.True(response.Headers.CacheControl!.NoStore);
            var html = await response.Content.ReadAsStringAsync();
            Assert.Empty(html);
            Assert.DoesNotContain("<?php", html);
        }
        foreach (var page in new[] { "../layouts/config.php", "config.php", "minia_php.sql", "documentation/../config", "unknown", "index.html" })
            Assert.Contains((await client.GetAsync("/api/admin/template/" + page)).StatusCode, new[] { HttpStatusCode.Gone, HttpStatusCode.NotFound });
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/AdminTemplates/catalog.html")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/minia/assets/css/bootstrap.min.css")).StatusCode);
        var account = await fixture.Db.BusinessUsers.SingleAsync(user => user.Id == admin.Id);
        account.Disabled = true;
        await fixture.Db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/template/index")).StatusCode);
    }

    private static async Task Login(HttpClient client, string email)
    {
        var csrf = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-TOKEN");
        client.DefaultRequestHeaders.Add("X-CSRF-TOKEN", csrf.GetProperty("token").GetString());
        var response = await client.PostAsJsonAsync("/api/account/login", new LoginInput(email, "minia-test-password-123"));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}

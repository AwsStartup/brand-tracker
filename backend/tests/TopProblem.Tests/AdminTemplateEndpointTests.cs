using System.Net;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using TopProblem.Api;
using TopProblem.Core;

namespace TopProblem.Tests;

public sealed class AdminTemplateEndpointTests
{
    [Fact]
    public async Task EndpointRequiresAdminAndOnlyResolvesCompiledPageNames()
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        await using var app = builder.Build();
        // This isolated host exercises the endpoint's defense after middleware.
        app.Use(async (context, next) =>
        {
            var role = context.Request.Headers["X-Test-Role"].ToString();
            if (role.Length > 0) context.Items["business-user"] = new BusinessUser { Role = role };
            await next(context);
        });
        app.MapAdminTemplateEndpoints();
        await app.StartAsync();
        using var client = app.GetTestClient();
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/template/catalog")).StatusCode);
        client.DefaultRequestHeaders.Add("X-Test-Role", "Member");
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/template/index")).StatusCode);
        client.DefaultRequestHeaders.Remove("X-Test-Role");
        client.DefaultRequestHeaders.Add("X-Test-Role", "Admin");
        foreach (var page in new[] { "", "/catalog", "/index", "/ui-modals", "/documentation/index" })
        {
            var response = await client.GetAsync("/api/admin/template" + page);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Contains("Trang mẫu", await response.Content.ReadAsStringAsync());
            Assert.Equal("text/html", response.Content.Headers.ContentType!.MediaType);
        }
        foreach (var page in new[] { "index.php", "config.php", "minia_php.sql", "index.html", "unknown", "documentation/../../config" })
            Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/admin/template/" + page)).StatusCode);
    }
}

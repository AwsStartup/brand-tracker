using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace TopProblem.Tests;

// Startup reads configuration before Build. Supply isolated settings through host configuration,
// which WebApplicationFactory passes to the entry point, instead of relying on late app callbacks.
public sealed class ApiTestFactory(string connectionString) : WebApplicationFactory<Program>
{
    protected override IHost CreateHost(IHostBuilder builder)
    {
        builder.ConfigureHostConfiguration(config => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:BrandTracker"] = connectionString,
            ["ConnectionStrings:TopProblem"] = connectionString,
            ["Jobs:Enabled"] = "false",
            ["Database:AutoMigrate"] = "false",
            ["LocalSettings:Enabled"] = "false",
            ["Business:Enabled"] = "true",
            ["Business:CheckoutEnabled"] = "false",
            ["Intelligence:Enabled"] = "false",
            ["Logging:LogLevel:Default"] = "Warning"
        }));
        return base.CreateHost(builder);
    }
}

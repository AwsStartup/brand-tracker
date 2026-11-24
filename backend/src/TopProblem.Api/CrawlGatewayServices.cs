using Microsoft.Extensions.DependencyInjection.Extensions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class CrawlGatewayServices
{
    public static void AddCrawlGateways(this IServiceCollection services, CrawlGatewayOptions options)
    {
        options.Validate();
        services.AddSingleton(options);
        services.AddSingleton<ICrawlGatewayTransport, CrawlGatewayTransport>();
        services.AddSingleton<CrawlGatewayRouter>();
        if (!options.Enabled) return;
        if (services.LastOrDefault(s => s.ServiceType == typeof(IRedditClient)) is {} reddit)
        {
            services.RemoveAll<IRedditClient>();
            services.AddSingleton<IRedditClient>(sp => new GatewayRedditClient((IRedditClient)Resolve(sp, reddit),
                sp.GetRequiredService<CrawlGatewayRouter>(), sp.GetRequiredService<RedditOptions>()));
        }
        // Decorate the actual singleton registrations, retaining source-specific clients for other consumers.
        var sources = services.Where(s => s.ServiceType == typeof(IConversationSource)).ToArray();
        services.RemoveAll<IConversationSource>();
        foreach (var descriptor in sources)
            services.AddSingleton<IConversationSource>(sp => new GatewayConversationSource(
                (IConversationSource)Resolve(sp, descriptor), sp.GetRequiredService<CrawlGatewayRouter>(), sp.GetRequiredService<ConversationSourceOptions>()));
        var search = services.Last(s => s.ServiceType == typeof(ISocialSearch));
        services.RemoveAll<ISocialSearch>();
        services.AddSingleton<ISocialSearch>(sp => new GatewaySocialSearch((ISocialSearch)Resolve(sp, search), sp.GetRequiredService<CrawlGatewayRouter>()));
    }
    private static object Resolve(IServiceProvider sp, ServiceDescriptor descriptor) => descriptor.ImplementationInstance ??
        descriptor.ImplementationFactory?.Invoke(sp) ?? ActivatorUtilities.CreateInstance(sp, descriptor.ImplementationType!);

    public static void MapCrawlGatewayEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/collection/gateways", async (HttpContext context, SystemConfigService service, CrawlGatewayOptions options, CrawlGatewayRouter router, CancellationToken ct) =>
        {
            await service.RequireAdmin(BusinessEndpoints.UserId(context), ct);
            return Results.Ok(new { enabled = options.Enabled, healthScope = "process-local", observedUtc = DateTime.UtcNow,
                configured = options.Providers.Select(p => new { p.Id, p.SearchSources, p.FetchSources }), health = router.Health() });
        });
    }
}

using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Configuration;
using BrandTracker.Application;
using BrandTracker.Infrastructure.Connectors;
using BrandTracker.Infrastructure.Persistence;
using BrandTracker.Infrastructure.Jobs;
using BrandTracker.Worker;
using Npgsql;

var builder = Host.CreateApplicationBuilder(args);
var connection = builder.Configuration.GetConnectionString("BrandTracker");
if (builder.Configuration.GetValue<bool>("Reddit:Enabled"))
{
    if (string.IsNullOrWhiteSpace(connection)) throw new InvalidOperationException("Reddit worker requires ConnectionStrings__BrandTracker.");
    builder.Services.AddSingleton(NpgsqlDataSource.Create(connection));
    builder.Services.AddSingleton<PostgresJobQueue>();
    builder.Services.AddSingleton<RedditCollectionStore>();
    builder.Services.AddSingleton(_ => SourceHttp.CreateClient());
    builder.Services.AddSingleton<SourceHttp>();
    builder.Services.AddSingleton<IRedditThreadSource, RedditThreadSource>();
    builder.Services.AddSingleton<RedditJobProcessor>();
    builder.Services.AddHostedService<RedditWorker>();
}
using var host = builder.Build();
if (!builder.Configuration.GetValue<bool>("Reddit:Enabled"))
    host.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Worker").LogWarning("Reddit worker disabled; set Reddit__Enabled=true and database connection after migrations.");
await host.RunAsync();

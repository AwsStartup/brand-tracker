using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

var builder = Host.CreateApplicationBuilder(args);
using var host = builder.Build();
host.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Foundation")
    .LogWarning("Foundation host only: durable jobs and ingestion are not implemented");
await host.RunAsync();

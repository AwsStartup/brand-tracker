using TopProblem.Api;

if (args.Contains("--healthcheck"))
{
    try
    {
        using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };
        Environment.Exit((await client.GetAsync("http://localhost:8080/health/ready")).IsSuccessStatusCode ? 0 : 1);
    }
    catch
    {
        Environment.Exit(1);
    }
    return;
}

var builder = WebApplication.CreateBuilder(args);
if (builder.Configuration.GetValue("LocalSettings:Enabled", true))
    builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true);
builder.Configuration.AddEnvironmentVariables();
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 6_000_000);

var ctx = builder.RegisterBrandTrackerServices(args);

var app = builder.Build();
app.ConfigureFrontendWebRoot();

if (await app.RunStartupInitializationAsync(builder.Configuration, args, ctx))
    return;

app.UseBrandTrackerMiddleware(ctx);
app.MapBrandTrackerEndpoints(ctx);

app.Lifetime.ApplicationStarted.Register(() =>
{
    ArchitectureOpsService.ApplyStartupPoliciesAndJobs(
        app.Services,
        builder.Configuration,
        builder.Configuration.GetValue("Jobs:Enabled", true));
    AwsServiceHubService.ApplyStartupPolicies(app.Services);
});

app.Run();

public partial class Program;

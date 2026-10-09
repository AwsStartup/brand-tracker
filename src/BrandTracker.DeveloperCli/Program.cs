using System.Text.Json;
using BrandTracker.Application;
using BrandTracker.Domain;
using BrandTracker.Infrastructure.Connectors;
using BrandTracker.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

using var cancellation = new CancellationTokenSource(TimeSpan.FromMinutes(3));
Console.CancelKeyPress += (_, e) => { e.Cancel = true; cancellation.Cancel(); };
try
{
    if (args is ["validate", var file])
    {
        var envelope = IngestionContract.Parse(await ReadBoundedAsync(file, cancellation.Token));
        Console.WriteLine($"Valid v1 envelope: {envelope.Documents.Length} documents; complete={envelope.Coverage.PaginationComplete}");
    }
    else if (args is ["demo"])
    {
        var envelope = IngestionContract.Parse(await ReadBoundedAsync("fixtures/synthetic/valid-envelope.json", cancellation.Token));
        var annotations = JsonSerializer.Deserialize<EffectiveAnnotation[]>(await File.ReadAllBytesAsync("fixtures/synthetic/annotations.json", cancellation.Token), IngestionContract.JsonOptions)!;
        var scope = new ProcessingScope(annotations[0].TenantId, annotations[0].BrandId, Guid.NewGuid());
        var snapshot = MetricCalculator.Calculate(scope, envelope.Query, "golden-v1", annotations);
        Console.WriteLine("SYNTHETIC / HUMAN-DEFINED LABELS — metric demo, not a trained classifier or live Reddit result.");
        Console.WriteLine(JsonSerializer.Serialize(snapshot, IngestionContract.JsonOptions));
    }
    else if (args is ["migrate"])
    {
        var connection = Environment.GetEnvironmentVariable("BRANDTRACKER_DB") ?? throw new ArgumentException("Set BRANDTRACKER_DB outside source control.");
        await using var db = new BrandTrackerDbContext(new DbContextOptionsBuilder<BrandTrackerDbContext>().UseNpgsql(connection).Options);
        await db.Database.MigrateAsync(cancellation.Token);
        Console.WriteLine("Migrations applied. This does not enable authentication or ingestion processing.");
    }
    else if (args.Length is 5 or 6 && args[0] == "collect")
    {
        if (args.Length == 6 && args[5] != "--person") throw new ArgumentException("Optional flag is --person.");
        using var client = SourceHttp.CreateClient();
        var http = new SourceHttp(client);
        ISocialConnector connector = args[1] switch
        {
            "public" => new RedditPublicConnector(http),
            "archive" => new ArcticShiftConnector(http),
            _ => throw new ArgumentException("Source must be public or archive.")
        };
        var now = DateTimeOffset.UtcNow;
        var envelope = await new CollectionService().CollectAsync(connector,
            new(args[3], args.Length == 6 ? EntityKind.PublicFigure : EntityKind.Company, []),
            new(args[3], args[2], now.AddDays(-7), now), new(), cancellation.Token);
        // CreateNew prevents silently replacing a previous collection or a tracked file.
        await using var output = new FileStream(args[4], FileMode.CreateNew, FileAccess.Write, FileShare.None);
        await JsonSerializer.SerializeAsync(output, envelope, IngestionContract.JsonOptions, cancellation.Token);
        Console.WriteLine($"Saved {envelope.Documents.Length} documents; origin={connector.Capabilities.Origin}; stop={envelope.Coverage.StopReason}.");
        if (envelope.Coverage.StopReason == StopReason.SourceFailure) return 2;
    }
    else
    {
        Console.WriteLine("Commands: validate <envelope.json> | demo | migrate | collect <public|archive> <subreddit> <query> <new-output.json> [--person]");
        return 1;
    }
    return 0;
}
catch (SourceException error) { Console.Error.WriteLine($"Source stopped: {error.Code}. RetryAfter={error.RetryAfter}. No bypass attempted."); return 2; }
catch (OperationCanceledException) { Console.Error.WriteLine("Cancelled or collection deadline exceeded."); return 3; }
catch (Exception error) when (error is ArgumentException or JsonException or IOException)
{
    Console.Error.WriteLine($"Invalid input or output: {error.Message}");
    return 1;
}

static async Task<byte[]> ReadBoundedAsync(string path, CancellationToken cancellationToken)
{
    await using var file = File.OpenRead(path);
    if (file.Length > IngestionContract.MaxBytes) throw new ArgumentException("Envelope exceeds 2 MiB.");
    var bytes = new byte[checked((int)file.Length)];
    await file.ReadExactlyAsync(bytes, cancellationToken);
    return bytes;
}

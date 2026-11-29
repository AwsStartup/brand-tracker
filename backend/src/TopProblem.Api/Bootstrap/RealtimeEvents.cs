using System.Collections.Concurrent;
using System.Text.Json;
using System.Threading.Channels;

namespace TopProblem.Api;

public sealed record RealtimeEvent(string Type, string[] Scopes, DateTime TimestampUtc);

public sealed class AppEventBus
{
    private readonly ConcurrentDictionary<Guid, (Guid? UserId, Channel<RealtimeEvent> Channel)> subscribers = new();

    public (Guid SubscriptionId, ChannelReader<RealtimeEvent> Reader) Subscribe(Guid? userId)
    {
        var id = Guid.NewGuid();
        var channel = Channel.CreateBounded<RealtimeEvent>(new BoundedChannelOptions(32)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
            SingleReader = true,
            SingleWriter = false
        });
        subscribers[id] = (userId, channel);
        return (id, channel.Reader);
    }

    public void Unsubscribe(Guid subscriptionId)
    {
        if (subscribers.TryRemove(subscriptionId, out var entry))
            entry.Channel.Writer.TryComplete();
    }

    public void Publish(Guid? targetUserId, params string[] scopes)
    {
        if (scopes.Length == 0) return;
        var evt = new RealtimeEvent("invalidate", scopes, DateTime.UtcNow);
        foreach (var (_, sub) in subscribers)
        {
            if (targetUserId == null || sub.UserId == targetUserId)
                sub.Channel.Writer.TryWrite(evt);
        }
    }
}

public static class RealtimeEventEndpoints
{
    public static void MapRealtimeEvents(this WebApplication app)
    {
        app.MapGet("/api/events/stream", async (HttpContext context, AppEventBus bus, BusinessOptions businessOptions, CancellationToken ct) =>
        {
            Guid? userId = businessOptions.Enabled && context.Items["business-user"] is TopProblem.Core.BusinessUser u ? u.Id : null;
            context.Response.Headers.ContentType = "text/event-stream";
            context.Response.Headers.CacheControl = "no-cache";
            context.Response.Headers.Connection = "keep-alive";
            context.Response.Headers["X-Accel-Buffering"] = "no";

            var (subId, reader) = bus.Subscribe(userId);
            try
            {
                await context.Response.WriteAsync($"event: connected\ndata: {{\"utc\":\"{DateTime.UtcNow:O}\"}}\n\n", ct);
                await context.Response.Body.FlushAsync(ct);

                using var heartbeat = new PeriodicTimer(TimeSpan.FromSeconds(25));
                var readTask = reader.WaitToReadAsync(ct).AsTask();
                var pingTask = heartbeat.WaitForNextTickAsync(ct).AsTask();

                while (!ct.IsCancellationRequested)
                {
                    var completed = await Task.WhenAny(readTask, pingTask);
                    if (completed == readTask)
                    {
                        if (!await readTask) break;
                        while (reader.TryRead(out var evt))
                        {
                            var json = JsonSerializer.Serialize(new { type = evt.Type, scopes = evt.Scopes, utc = evt.TimestampUtc });
                            await context.Response.WriteAsync($"event: message\ndata: {json}\n\n", ct);
                        }
                        await context.Response.Body.FlushAsync(ct);
                        readTask = reader.WaitToReadAsync(ct).AsTask();
                    }
                    else
                    {
                        if (!await pingTask) break;
                        await context.Response.WriteAsync(": ping\n\n", ct);
                        await context.Response.Body.FlushAsync(ct);
                        pingTask = heartbeat.WaitForNextTickAsync(ct).AsTask();
                    }
                }
            }
            catch (OperationCanceledException) { }
            finally
            {
                bus.Unsubscribe(subId);
            }
        });
    }
}

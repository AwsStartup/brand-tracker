using Hangfire.AspNetCore;
using Hangfire.Logging;

namespace TopProblem.Api;

// Hangfire caches loggers in process-wide statics. Never let those loggers retain a
// disposed host's ILoggerFactory (e.g. sequential/concurrent WebApplicationFactory hosts).
public sealed class HangfireLogRouter : ILogProvider
{
    public static HangfireLogRouter Shared { get; } = new();
    private readonly object gate = new();
    private readonly List<Connection> connections = [];

    public IDisposable Connect(ILoggerFactory factory, IHostApplicationLifetime lifetime)
    {
        var connection = new Connection(this, new AspNetCoreLogProvider(factory));
        lock (gate) connections.Add(connection);
        connection.Stopped = lifetime.ApplicationStopped.Register(connection.Disconnect);
        return connection;
    }

    public ILog GetLogger(string name) => new RoutedLog(this, name);

    private bool Write(string name, Hangfire.Logging.LogLevel level, Func<string>? message, Exception? error)
    {
        // Drain in-flight writes before a stopped host can dispose its log providers.
        lock (gate)
        {
            if (connections.Count == 0) return false;
            var current = connections[^1];
            if (!current.Loggers.TryGetValue(name, out var logger))
                current.Loggers[name] = logger = current.Provider.GetLogger(name);
            if (!logger.Log(level, null!)) return false;
            return logger.Log(level, message!, error!);
        }
    }

    private sealed class RoutedLog(HangfireLogRouter router, string name) : ILog
    {
        public bool Log(Hangfire.Logging.LogLevel logLevel, Func<string> messageFunc, Exception? exception = null)
            => router.Write(name, logLevel, messageFunc, exception);
    }

    private sealed class Connection(HangfireLogRouter router, ILogProvider provider) : IDisposable
    {
        public ILogProvider Provider { get; } = provider;
        public Dictionary<string, ILog> Loggers { get; } = [];
        public CancellationTokenRegistration Stopped { get; set; }
        public void Disconnect()
        {
            lock (router.gate)
            {
                router.connections.Remove(this);
                Loggers.Clear();
            }
        }
        public void Dispose()
        {
            Disconnect();
            Stopped.Dispose();
        }
    }
}

// DI also releases the connection if a host is disposed without a normal shutdown.
public sealed class HangfireLogConnection(ILoggerFactory factory, IHostApplicationLifetime lifetime) : IDisposable
{
    private readonly IDisposable connection = HangfireLogRouter.Shared.Connect(factory, lifetime);
    public void Dispose() => connection.Dispose();
}

using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using TopProblem.Api;
using Level = Hangfire.Logging.LogLevel;

namespace TopProblem.Tests;

public sealed class HangfireLogRouterTests
{
    [Fact]
    public void CachedLoggerUsesActiveHostAndNeverEvaluatesMessagesAfterLastHostStops()
    {
        var router = new HangfireLogRouter();
        var cached = router.GetLogger("Hangfire.Profiling");
        using var first = new RecordingProvider();
        using var firstFactory = LoggerFactory.Create(b => b.AddProvider(first));
        using var firstLifetime = new Lifetime();
        using var a = router.Connect(firstFactory, firstLifetime);
        cached.Log(Level.Warn, () => "first");
        using var second = new RecordingProvider();
        using var secondFactory = LoggerFactory.Create(b => b.AddProvider(second));
        using var secondLifetime = new Lifetime();
        using var b = router.Connect(secondFactory, secondLifetime);
        cached.Log(Level.Warn, () => "second");
        secondLifetime.Stop();
        second.Dispose();
        cached.Log(Level.Warn, () => "back to first");
        firstLifetime.Stop();
        first.Dispose();
        Assert.False(cached.Log(Level.Warn, () => throw new Exception("Must not evaluate after stop")));
        Assert.False(cached.Log(Level.Warn, null!));
        Assert.Equal(new[] { "first", "back to first" }, first.Messages);
        Assert.Equal(new[] { "second" }, second.Messages);
        // Cached static loggers must work again for a later host in the same process.
        using var third = new RecordingProvider();
        using var thirdFactory = LoggerFactory.Create(c => c.AddProvider(third));
        using var thirdLifetime = new Lifetime();
        using var c = router.Connect(thirdFactory, thirdLifetime);
        cached.Log(Level.Warn, () => "third");
        Assert.Equal(new[] { "third" }, third.Messages);
    }

    [Fact]
    public void DisposingConnectionWithoutStopDetachesAndPreservesLogLevelsAndErrors()
    {
        var router = new HangfireLogRouter();
        using var provider = new RecordingProvider();
        using var factory = LoggerFactory.Create(b => b.SetMinimumLevel(LogLevel.Warning).AddProvider(provider));
        using var lifetime = new Lifetime();
        var connection = router.Connect(factory, lifetime);
        var logger = router.GetLogger("jobs");
        Assert.False(logger.Log(Level.Info, () => throw new Exception("Filtered message")));
        Assert.True(logger.Log(Level.Warn, null!));
        var error = new InvalidOperationException("job failure");
        logger.Log(Level.Error, () => "failed", error);
        Assert.Same(error, provider.Error);
        connection.Dispose();
        connection.Dispose();
        provider.Dispose();
        Assert.False(logger.Log(Level.Warn, () => "late timer"));
    }

    private sealed class Lifetime : IHostApplicationLifetime, IDisposable
    {
        private readonly CancellationTokenSource stopped = new();
        public CancellationToken ApplicationStarted => CancellationToken.None;
        public CancellationToken ApplicationStopping => CancellationToken.None;
        public CancellationToken ApplicationStopped => stopped.Token;
        public void StopApplication() => Stop();
        public void Stop() => stopped.Cancel();
        public void Dispose() => stopped.Dispose();
    }

    private sealed class RecordingProvider : ILoggerProvider, ILogger
    {
        private bool disposed;
        public List<string> Messages { get; } = [];
        public Exception? Error { get; private set; }
        public ILogger CreateLogger(string categoryName) { ObjectDisposedException.ThrowIf(disposed, this); return this; }
        public bool IsEnabled(LogLevel logLevel) { ObjectDisposedException.ThrowIf(disposed, this); return true; }
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            ObjectDisposedException.ThrowIf(disposed, this);
            Messages.Add(formatter(state, exception));
            Error = exception;
        }
        public void Dispose() => disposed = true;
    }
}

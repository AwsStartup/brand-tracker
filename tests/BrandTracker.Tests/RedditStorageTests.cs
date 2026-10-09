using BrandTracker.Application;
using BrandTracker.Domain;
using BrandTracker.Infrastructure.Connectors;
using BrandTracker.Infrastructure.Jobs;
using BrandTracker.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace BrandTracker.Tests;

[Trait("Category", "Postgres")]
public sealed class RedditStorageTests : IAsyncLifetime
{
    private readonly string _schema = "bt_test_" + Guid.NewGuid().ToString("N");
    private NpgsqlDataSource _source = default!;
    private RedditCollectionStore _store = default!;
    private PostgresJobQueue _queue = default!;
    private string _connection = "";
    private static ProcessingScope Scope() => new(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
    private const string Url = "https://www.reddit.com/r/synthetic_demo/comments/abc123/title/";
    public async Task InitializeAsync()
    {
        _connection = Environment.GetEnvironmentVariable("BRANDTRACKER_TEST_DB") ?? throw new InvalidOperationException("BRANDTRACKER_TEST_DB required.");
        await using var connection = new NpgsqlConnection(_connection); await connection.OpenAsync();
        await using var command = new NpgsqlCommand($"CREATE SCHEMA {_schema}", connection); await command.ExecuteNonQueryAsync();
        _source = NpgsqlDataSource.Create(new NpgsqlConnectionStringBuilder(_connection) { SearchPath = _schema }.ConnectionString);
        _store = new(_source); _queue = new(_source);
        await using var db = _store.CreateDb(); await db.Database.MigrateAsync(); Assert.False(db.Database.HasPendingModelChanges());
    }
    public async Task DisposeAsync()
    {
        if (_source is not null) await _source.DisposeAsync();
        if (_connection.Length == 0) return;
        await using var connection = new NpgsqlConnection(_connection); await connection.OpenAsync();
        await using var command = new NpgsqlCommand($"DROP SCHEMA IF EXISTS {_schema} CASCADE", connection); await command.ExecuteNonQueryAsync();
    }
    [Fact]
    public async Task SubmitIsAtomicIdempotentAndServerScoped()
    {
        var scope = Scope();
        Assert.Equal(scope.RunId, await _store.SubmitAsync(scope, Url, new(), default));
        Assert.Equal(scope.RunId, await _store.SubmitAsync(scope, Url, new(), default));
        await Assert.ThrowsAsync<InvalidOperationException>(() => _store.SubmitAsync(scope, "https://redd.it/other", new(), default));
        await Assert.ThrowsAsync<ArgumentException>(() => _store.SubmitAsync(Scope(), "https://example.com/comments/abc123", new(), default));
        Assert.Null(await _store.ReadAsync(Guid.NewGuid(), scope.BrandId, scope.RunId, default));
        Assert.Null(await _store.ReadAsync(scope.TenantId, Guid.NewGuid(), scope.RunId, default));
        await using var db = _store.CreateDb(); Assert.Equal(1, await db.Jobs.CountAsync()); Assert.Equal(1, await db.RedditRuns.CountAsync());
    }
    [Fact]
    public async Task WorkerPersistsPostCommentsRepliesCheckpointAndReceipt()
    {
        var scope = Scope(); await _store.SubmitAsync(scope, Url, new(), default);
        var lease = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default, RedditCollectionStore.JobKind))!;
        using var handler = new RedditThreadTests.StubHandler(i => i == 1 ? RedditThreadTests.Thread() : RedditThreadTests.More());
        using var client = new HttpClient(handler);
        await new RedditJobProcessor(_store, new SyntheticSource(new RedditThreadSource(new(client)))).ProcessAsync(lease, default);
        var data = (await _store.ReadAsync(scope.TenantId, scope.BrandId, scope.RunId, default))!;
        Assert.Equal("complete", data.Run.Status); Assert.Equal(5, data.Run.Documents);
        Assert.Equal(1, data.Run.Posts); Assert.Equal(2, data.Run.Comments); Assert.Equal(2, data.Run.Replies);
        Assert.Equal("Synthetic", data.Run.Origin); Assert.Equal(2, data.Run.Requests);
        Assert.All(data.Documents, d => Assert.False(d.ContextMissing));
        await using var db = _store.CreateDb(); Assert.Equal(1, await db.JobReceipts.CountAsync());
        // A finished owner cannot write again, even with the same payload.
        Assert.False(await _store.SaveAsync(lease, new([], ThreadCheckpoint.Empty, true, "Exhausted"), default));
    }
    [Fact]
    public async Task AccessDeniedRetainsAlreadySavedDataAndStopsWithoutRetry()
    {
        var scope = Scope(); await _store.SubmitAsync(scope, Url, new(), default);
        var lease = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
        using var handler = new RedditThreadTests.StubHandler(_ => RedditThreadTests.Thread()); using var client = new HttpClient(handler);
        var first = new SyntheticSource(new RedditThreadSource(new(client)));
        await new RedditJobProcessor(_store, new FailingSource(first, "AccessDenied")).ProcessAsync(lease, default);
        var data = (await _store.ReadAsync(scope.TenantId, scope.BrandId, scope.RunId, default))!;
        Assert.Equal("blocked", data.Run.Status); Assert.Equal("AccessDenied", data.Run.StopReason); Assert.Equal(3, data.Run.Documents);
        Assert.Null(await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default));
    }
    [Fact]
    public async Task RestartResumesCheckpointAndFencesOldOwner()
    {
        var scope = Scope(); await _store.SubmitAsync(scope, Url, new(), default);
        var old = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
        using var handler = new RedditThreadTests.StubHandler(i => i == 1 ? RedditThreadTests.Thread() : RedditThreadTests.More()); using var client = new HttpClient(handler);
        var reader = new SyntheticSource(new RedditThreadSource(new(client)));
        var batch = await reader.ReadAsync("abc123", new(), ThreadCheckpoint.Empty, default);
        Assert.True(await _store.SaveAsync(old, batch, default));
        await using (var expire = _source.CreateCommand("UPDATE jobs SET \"LeaseExpiresAt\"=clock_timestamp()-interval '1 second'")) await expire.ExecuteNonQueryAsync();
        var current = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
        Assert.False(await _store.SaveAsync(old, batch, default));
        Assert.False(await _store.SaveAsync(current with { TenantId = Guid.NewGuid() }, batch, default));
        await new RedditJobProcessor(_store, reader).ProcessAsync(current, default);
        var data = (await _store.ReadAsync(scope.TenantId, scope.BrandId, scope.RunId, default))!;
        Assert.Equal("complete", data.Run.Status); Assert.Equal(5, data.Run.Documents); Assert.Equal(2, handler.Count);
    }
    [Fact]
    public async Task InvalidBatchRollsBackDocumentsAndCheckpointTogether()
    {
        var scope = Scope(); await _store.SubmitAsync(scope, Url, new(), default);
        var lease = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
        using var handler = new RedditThreadTests.StubHandler(_ => RedditThreadTests.Thread()); using var client = new HttpClient(handler);
        var batch = await new SyntheticSource(new RedditThreadSource(new(client))).ReadAsync("abc123", new(), ThreadCheckpoint.Empty, default);
        var bad = batch with { Documents = [batch.Documents[0], batch.Documents[1] with { RootPostId = "t3_wrong" }] };
        await Assert.ThrowsAsync<InvalidOperationException>(() => _store.SaveAsync(lease, bad, default));
        var data = (await _store.ReadAsync(scope.TenantId, scope.BrandId, scope.RunId, default))!;
        Assert.Equal(0, data.Run.Documents); Assert.Equal(0, data.Run.Requests);
    }
    [Fact]
    public async Task RateLimitPersistsRetryTimeAndCheckpoint()
    {
        var scope = Scope(); await _store.SubmitAsync(scope, Url, new(), default);
        var lease = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
        Assert.True(await _store.StopAsync(lease, "RateLimited", true, TimeSpan.FromMinutes(3), default));
        Assert.Null(await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default));
        await using var db = _store.CreateDb(); var job = await db.Jobs.SingleAsync();
        Assert.True(job.NextAttemptAt > DateTimeOffset.UtcNow.AddMinutes(2));
        Assert.Equal("waiting", (await _store.ReadAsync(scope.TenantId, scope.BrandId, scope.RunId, default))!.Run.Status);
    }
    [Fact]
    public async Task ClaimFilterDoesNotConsumeOtherJobKinds()
    {
        await _queue.EnqueueAsync(Scope(), "future.classifier", "one", "{}", default);
        Assert.Null(await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default, RedditCollectionStore.JobKind));
        Assert.NotNull(await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default));
    }
    [Fact]
    public async Task HostCancellationKeepsCommittedCheckpointForRecovery()
    {
        var scope = Scope(); await _store.SubmitAsync(scope, Url, new(), default);
        var lease = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
        using var handler = new RedditThreadTests.StubHandler(_ => RedditThreadTests.Thread()); using var client = new HttpClient(handler);
        using var cancellation = new CancellationTokenSource();
        var reader = new CancelAfterCheckpoint(new SyntheticSource(new RedditThreadSource(new(client))), cancellation);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => new RedditJobProcessor(_store, reader).ProcessAsync(lease, cancellation.Token));
        var data = (await _store.ReadAsync(scope.TenantId, scope.BrandId, scope.RunId, default))!;
        Assert.Equal(3, data.Run.Documents); Assert.Equal(1, data.Run.Requests); Assert.Equal("running", data.Run.Status);
    }
    private sealed class CancelAfterCheckpoint(IRedditThreadSource inner, CancellationTokenSource cancellation) : IRedditThreadSource
    {
        public Task<ThreadBatch> ReadAsync(string postId, ThreadLimits limits, ThreadCheckpoint checkpoint, CancellationToken ct)
        {
            if (checkpoint.Initialized) { cancellation.Cancel(); ct.ThrowIfCancellationRequested(); }
            return inner.ReadAsync(postId, limits, checkpoint, ct);
        }
    }
    private sealed class SyntheticSource(IRedditThreadSource inner) : IRedditThreadSource
    {
        public async Task<ThreadBatch> ReadAsync(string postId, ThreadLimits limits, ThreadCheckpoint checkpoint, CancellationToken cancellationToken)
        {
            var batch = await inner.ReadAsync(postId, limits, checkpoint, cancellationToken);
            return batch with { Documents = batch.Documents.Select(d => d with { Provenance = d.Provenance with { Origin = DataOrigin.Synthetic, SourceUrl = null } }).ToArray() };
        }
    }
    private sealed class FailingSource(IRedditThreadSource inner, string code) : IRedditThreadSource
    {
        public Task<ThreadBatch> ReadAsync(string postId, ThreadLimits limits, ThreadCheckpoint checkpoint, CancellationToken cancellationToken) =>
            checkpoint.Initialized ? throw new SourceException(code) : inner.ReadAsync(postId, limits, checkpoint, cancellationToken);
    }
}

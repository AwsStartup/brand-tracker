using BrandTracker.Domain;
using BrandTracker.Infrastructure.Jobs;
using BrandTracker.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace BrandTracker.Tests;

[Trait("Category", "Postgres")]
public sealed class PostgresQueueTests : IAsyncLifetime
{
    private readonly string _schema = "bt_test_" + Guid.NewGuid().ToString("N");
    private NpgsqlDataSource _source = default!;
    private string _admin = "";
    private PostgresJobQueue _queue = default!;
    private static ProcessingScope Scope() => new(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

    public async Task InitializeAsync()
    {
        _admin = Environment.GetEnvironmentVariable("BRANDTRACKER_TEST_DB")
            ?? throw new InvalidOperationException("PostgreSQL tests require BRANDTRACKER_TEST_DB. Use --filter Category!=Postgres for unit-only runs.");
        await using (var connection = new NpgsqlConnection(_admin))
        {
            await connection.OpenAsync();
            await using var create = new NpgsqlCommand($"CREATE SCHEMA {_schema}", connection);
            await create.ExecuteNonQueryAsync();
        }
        var builder = new NpgsqlConnectionStringBuilder(_admin) { SearchPath = _schema, MaxPoolSize = 10 };
        _source = NpgsqlDataSource.Create(builder.ConnectionString);
        await using var db = new BrandTrackerDbContext(new DbContextOptionsBuilder<BrandTrackerDbContext>().UseNpgsql(_source).Options);
        await db.Database.MigrateAsync();
        Assert.False(db.Database.HasPendingModelChanges());
        _queue = new(_source);
    }

    public async Task DisposeAsync()
    {
        if (_source is not null) await _source.DisposeAsync();
        if (string.IsNullOrWhiteSpace(_admin)) return;
        // Only a random schema owned by this fixture; never drops the database or public schema.
        await using var connection = new NpgsqlConnection(_admin);
        await connection.OpenAsync();
        await using var drop = new NpgsqlCommand($"DROP SCHEMA IF EXISTS {_schema} CASCADE", connection);
        await drop.ExecuteNonQueryAsync();
    }

    [Fact]
    public async Task IdempotentEnqueueIsTenantScopedAndRejectsPayloadConflict()
    {
        var scope = Scope();
        var first = await _queue.EnqueueAsync(scope, "collect", "same", "{\"v\":1}", default);
        Assert.Equal(first, await _queue.EnqueueAsync(scope, "collect", "same", "{\"v\": 1}", default));
        Assert.NotEqual(first, await _queue.EnqueueAsync(Scope(), "collect", "same", "{\"v\":1}", default));
        await Assert.ThrowsAsync<InvalidOperationException>(() => _queue.EnqueueAsync(scope, "collect", "same", "{\"v\":2}", default));
    }

    [Fact]
    public async Task ConcurrentWorkersCannotOwnSameJob()
    {
        await _queue.EnqueueAsync(Scope(), "collect", "one", "{}", default);
        var claims = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => _queue.ClaimAsync(TimeSpan.FromMinutes(1), default)));
        Assert.Single(claims, c => c is not null);
    }

    [Fact]
    public async Task StaleLeaseCannotRenewOrCommitAfterReclaim()
    {
        await _queue.EnqueueAsync(Scope(), "collect", "one", "{}", default);
        var old = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
        await using (var expire = _source.CreateCommand("UPDATE jobs SET \"LeaseExpiresAt\"=clock_timestamp()-interval '1 second'"))
            await expire.ExecuteNonQueryAsync();
        var current = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
        Assert.Equal(old.Id, current.Id);
        Assert.NotEqual(old.Token, current.Token);
        Assert.False(await _queue.RenewAsync(old, TimeSpan.FromMinutes(1), default));
        Assert.False(await _queue.CompleteAsync(old, "{}", default));
        Assert.True(await _queue.CompleteAsync(current, "{\"count\":1}", default));
        Assert.False(await _queue.CompleteAsync(current, "{\"count\":1}", default));
        await using var count = _source.CreateCommand("SELECT count(*) FROM job_receipts");
        Assert.Equal(1L, await count.ExecuteScalarAsync());
    }

    [Fact]
    public async Task LeaseMustMatchTenantAndBrand()
    {
        await _queue.EnqueueAsync(Scope(), "collect", "one", "{}", default);
        var lease = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
        Assert.False(await _queue.CompleteAsync(lease with { TenantId = Guid.NewGuid() }, "{}", default));
        Assert.False(await _queue.CompleteAsync(lease with { BrandId = Guid.NewGuid() }, "{}", default));
        Assert.True(await _queue.RenewAsync(lease, TimeSpan.FromMinutes(1), default));
    }

    [Fact]
    public async Task TransactionRollbackDoesNotLeakDownstreamJob()
    {
        await using var connection = await _source.OpenConnectionAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await _queue.EnqueueAsync(Scope(), "collect", "rollback", "{}", default, connection, transaction);
        await transaction.RollbackAsync();
        Assert.Null(await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default));
    }

    [Fact]
    public async Task RetryReachesDeadLetterWithoutInfiniteLoop()
    {
        await _queue.EnqueueAsync(Scope(), "collect", "retry", "{}", default);
        for (var attempt = 1; attempt <= PostgresJobQueue.MaxAttempts; attempt++)
        {
            var lease = (await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default))!;
            Assert.Equal(attempt, lease.Attempt);
            Assert.True(await _queue.FailAsync(lease, "SourceUnavailable", TimeSpan.Zero, default));
        }
        Assert.Null(await _queue.ClaimAsync(TimeSpan.FromMinutes(1), default));
        await using var status = _source.CreateCommand("SELECT \"Status\" FROM jobs");
        Assert.Equal("dead", await status.ExecuteScalarAsync());
    }

    [Fact]
    public async Task DatabaseModelPreventsCrossTenantReceipt()
    {
        var scope = Scope();
        var id = await _queue.EnqueueAsync(scope, "collect", "one", "{}", default);
        await using var insert = _source.CreateCommand("INSERT INTO job_receipts (\"JobId\",\"TenantId\",\"BrandId\",\"Result\") VALUES ($1,$2,$3,'{}'::jsonb)");
        insert.Parameters.AddWithValue(id);
        insert.Parameters.AddWithValue(Guid.NewGuid());
        insert.Parameters.AddWithValue(scope.BrandId);
        var error = await Assert.ThrowsAsync<PostgresException>(() => insert.ExecuteNonQueryAsync());
        Assert.Equal(PostgresErrorCodes.ForeignKeyViolation, error.SqlState);
    }
}

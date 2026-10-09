using System.Text.Json;
using BrandTracker.Domain;
using Npgsql;

namespace BrandTracker.Infrastructure.Jobs;

public sealed record JobLease(Guid Id, Guid TenantId, Guid BrandId, string Kind, string Payload, Guid Token, int Attempt);

// All SQL is parameterized. Completion/result write shares one transaction and locks the fenced lease.
// This repository is internal infrastructure: API/worker must authorize resource -> tenant/brand before enqueue.
public sealed class PostgresJobQueue(NpgsqlDataSource source)
{
    public const int MaxAttempts = 5;

    public async Task<Guid> EnqueueAsync(ProcessingScope scope, string kind, string key, string payload,
        CancellationToken cancellationToken, NpgsqlConnection? connection = null, NpgsqlTransaction? transaction = null)
    {
        scope.Validate();
        if (string.IsNullOrWhiteSpace(kind) || kind.Length > 80 || string.IsNullOrWhiteSpace(key) || key.Length > 200)
            throw new ArgumentException("Invalid job kind/idempotency key.");
        ValidateJson(payload);
        const string sql = """
            INSERT INTO jobs ("Id", "TenantId", "BrandId", "Kind", "IdempotencyKey", "Payload", "Status", "Attempts", "CreatedAt", "NextAttemptAt")
            VALUES ($1,$2,$3,$4,$5,$6::jsonb,'queued',0,clock_timestamp(),clock_timestamp())
            ON CONFLICT ("TenantId","BrandId","Kind","IdempotencyKey")
            DO UPDATE SET "IdempotencyKey"=EXCLUDED."IdempotencyKey"
            WHERE jobs."Payload"=EXCLUDED."Payload"
            RETURNING "Id"
            """;
        if (transaction is not null && connection is null) throw new ArgumentException("Transaction requires its connection.");
        await using var owned = connection is null ? await source.OpenConnectionAsync(cancellationToken) : null;
        await using var command = new NpgsqlCommand(sql, connection ?? owned, transaction);
        Add(command, Guid.NewGuid(), scope.TenantId, scope.BrandId, kind, key, payload);
        var result = await command.ExecuteScalarAsync(cancellationToken);
        return result is Guid id ? id : throw new InvalidOperationException("Idempotency key reused with different payload.");
    }

    public async Task<JobLease?> ClaimAsync(TimeSpan duration, CancellationToken cancellationToken, string? kind = null)
    {
        ValidateDuration(duration);
        await using var connection = await source.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using (var expired = new NpgsqlCommand("""
            UPDATE jobs SET "Status"='dead', "ErrorCode"='LeaseExpired', "LeaseToken"=NULL, "LeaseExpiresAt"=NULL
            WHERE "Status"='running' AND "LeaseExpiresAt"<=clock_timestamp() AND "Attempts">=5
            """, connection, transaction)) await expired.ExecuteNonQueryAsync(cancellationToken);
        var token = Guid.NewGuid();
        await using var command = new NpgsqlCommand("""
            WITH candidate AS (
              SELECT "Id" FROM jobs WHERE "Attempts"<5 AND ($3='' OR "Kind"=$3) AND
              (("Status"='queued' AND "NextAttemptAt"<=clock_timestamp()) OR
               ("Status"='running' AND "LeaseExpiresAt"<=clock_timestamp()))
              ORDER BY "NextAttemptAt", "CreatedAt", "Id" FOR UPDATE SKIP LOCKED LIMIT 1
            )
            UPDATE jobs j SET "Status"='running', "LeaseToken"=$1, "LeaseExpiresAt"=clock_timestamp()+$2,
                "Attempts"=j."Attempts"+1
            FROM candidate c WHERE j."Id"=c."Id"
            RETURNING j."Id",j."TenantId",j."BrandId",j."Kind",j."Payload"::text,j."Attempts"
            """, connection, transaction);
        Add(command, token, duration, kind ?? "");
        JobLease? lease = null;
        await using (var reader = await command.ExecuteReaderAsync(cancellationToken))
        {
            if (await reader.ReadAsync(cancellationToken))
                lease = new(reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2), reader.GetString(3), reader.GetString(4), token, reader.GetInt32(5));
        }
        await transaction.CommitAsync(cancellationToken);
        return lease;
    }

    public async Task<bool> RenewAsync(JobLease lease, TimeSpan duration, CancellationToken cancellationToken)
    {
        ValidateDuration(duration);
        await using var command = source.CreateCommand("""
            UPDATE jobs SET "LeaseExpiresAt"=clock_timestamp()+$5
            WHERE "Id"=$1 AND "TenantId"=$2 AND "BrandId"=$3 AND "LeaseToken"=$4
              AND "Status"='running' AND "LeaseExpiresAt">clock_timestamp()
            """);
        Add(command, lease.Id, lease.TenantId, lease.BrandId, lease.Token, duration);
        return await command.ExecuteNonQueryAsync(cancellationToken) == 1;
    }

    public async Task<bool> CompleteAsync(JobLease lease, string result, CancellationToken cancellationToken)
    {
        ValidateJson(result);
        await using var connection = await source.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using var finish = new NpgsqlCommand("""
            UPDATE jobs SET "Status"='succeeded',"LeaseExpiresAt"=NULL,"LeaseToken"=NULL,"ErrorCode"=NULL
            WHERE "Id"=$1 AND "TenantId"=$2 AND "BrandId"=$3 AND "LeaseToken"=$4
              AND "Status"='running' AND "LeaseExpiresAt">clock_timestamp()
            """, connection, transaction);
        Add(finish, lease.Id, lease.TenantId, lease.BrandId, lease.Token);
        if (await finish.ExecuteNonQueryAsync(cancellationToken) != 1) return false;
        await using var receipt = new NpgsqlCommand("""
            INSERT INTO job_receipts ("JobId","TenantId","BrandId","Result") VALUES ($1,$2,$3,$4::jsonb)
            """, connection, transaction);
        Add(receipt, lease.Id, lease.TenantId, lease.BrandId, result);
        await receipt.ExecuteNonQueryAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return true;
    }

    public async Task<bool> FailAsync(JobLease lease, string errorCode, TimeSpan delay, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(errorCode) || errorCode.Length > 100 || delay < TimeSpan.Zero || delay > TimeSpan.FromDays(1))
            throw new ArgumentException("Invalid retry/error code.");
        await using var command = source.CreateCommand("""
            UPDATE jobs SET "Status"=CASE WHEN "Attempts">=5 THEN 'dead' ELSE 'queued' END,
                "ErrorCode"=$5,"NextAttemptAt"=clock_timestamp()+$6,"LeaseExpiresAt"=NULL,"LeaseToken"=NULL
            WHERE "Id"=$1 AND "TenantId"=$2 AND "BrandId"=$3 AND "LeaseToken"=$4
              AND "Status"='running' AND "LeaseExpiresAt">clock_timestamp()
            """);
        Add(command, lease.Id, lease.TenantId, lease.BrandId, lease.Token, errorCode, delay);
        return await command.ExecuteNonQueryAsync(cancellationToken) == 1;
    }

    private static void Add(NpgsqlCommand command, params object[] values)
    {
        foreach (var value in values) command.Parameters.Add(new NpgsqlParameter { Value = value });
    }
    private static void ValidateDuration(TimeSpan duration)
    {
        if (duration < TimeSpan.FromSeconds(1) || duration > TimeSpan.FromMinutes(30)) throw new ArgumentOutOfRangeException(nameof(duration));
    }
    private static void ValidateJson(string value)
    {
        if (System.Text.Encoding.UTF8.GetByteCount(value) > 2 * 1024 * 1024) throw new ArgumentException("Job JSON too large.");
        using var parsed = JsonDocument.Parse(value, new JsonDocumentOptions { MaxDepth = 32 });
        if (parsed.RootElement.ValueKind != JsonValueKind.Object) throw new ArgumentException("Job JSON must be an object.");
    }
}

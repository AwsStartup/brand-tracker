using System.Data;
using System.Data.Common;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using TopProblem.Core;
namespace TopProblem.Infrastructure;

public sealed record RecoverySnapshot(string Database,int Eligible,Content[] Items);
public interface IRecoverySnapshotReader
{
    Task<string[]> ListAsync(CancellationToken ct);
    Task<RecoverySnapshot> ReadAsync(string database,int limit,CancellationToken ct);
}
// Only read-only audit copies with a generated name. Never accept a backup path or connection string from HTTP.
public sealed class RecoverySnapshotReader(ProblemDbContext db):IRecoverySnapshotReader
{
    private static bool NameValid(string? value)=>value!=null&&Regex.IsMatch(value,"^TopProblemRecoveryAudit_[a-f0-9]{32}$",RegexOptions.CultureInvariant);
    private async Task<DbCommand> Command(string sql,CancellationToken ct)
    {
        var connection=db.Database.GetDbConnection();if(connection.State!=ConnectionState.Open)await connection.OpenAsync(ct);
        var cmd=connection.CreateCommand();cmd.CommandText=sql;cmd.CommandTimeout=15;cmd.Transaction=db.Database.CurrentTransaction?.GetDbTransaction();
        if(db.RequireWorkspaceContent){
            var workspace=cmd.CreateParameter();workspace.ParameterName="@contentWorkspace";workspace.Value=(object?)db.ContentWorkspaceId??DBNull.Value;cmd.Parameters.Add(workspace);
            var actor=cmd.CreateParameter();actor.ParameterName="@contentActor";actor.Value=(object?)db.ContentActorId??DBNull.Value;cmd.Parameters.Add(actor);
        }
        return cmd;
    }
    public async Task<string[]> ListAsync(CancellationToken ct)
    {
        await using var cmd=await Command("SELECT name FROM sys.databases WHERE name LIKE 'TopProblemRecoveryAudit[_]%' AND is_read_only=1 AND state=0 ORDER BY name",ct);
        await using var reader=await cmd.ExecuteReaderAsync(ct);var names=new List<string>();while(await reader.ReadAsync(ct))if(NameValid(reader.GetString(0)))names.Add(reader.GetString(0));
        return names.Take(20).ToArray();
    }
    public async Task<RecoverySnapshot> ReadAsync(string database,int limit,CancellationToken ct)
    {
        if(!NameValid(database)||limit is <0 or >200)throw new ArgumentException("Snapshot hoặc giới hạn khôi phục không hợp lệ.");
        await using(var check=await Command("SELECT COUNT(*) FROM sys.databases WHERE name=@name AND is_read_only=1 AND state=0 AND name<>DB_NAME()",ct)){
            var name=check.CreateParameter();name.ParameterName="@name";name.Value=database;check.Parameters.Add(name);
            if(Convert.ToInt32(await check.ExecuteScalarAsync(ct))!=1)throw new SourceException("RecoverySnapshotUnavailable");
        }
        var table=$"[{database}].dbo.Contents";var columns=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        await using(var schema=await Command($"SELECT name FROM [{database}].sys.columns WHERE object_id=OBJECT_ID(N'{table}')",ct)){
            await using var reader=await schema.ExecuteReaderAsync(ct);while(await reader.ReadAsync(ct))columns.Add(reader.GetString(0));
        }
        string[] required=["Id","Source","ExternalId","Kind","PostId","ParentId","Availability","Body","Title","RetrievedUtc","FilterDecision"];
        if(required.Any(c=>!columns.Contains(c)))throw new SourceException("RecoverySnapshotSchemaUnsupported");
        var predicate=$"""
            FROM {table} b JOIN dbo.Contents c ON c.Id=b.Id AND c.Source=b.Source AND c.ExternalId=b.ExternalId AND c.Kind=b.Kind
            WHERE c.Availability='Expired' AND c.Body IS NULL AND b.Availability='Available' AND b.FilterDecision<>'Purge'
            AND b.Source IN ('reddit','reddit-archive','hackernews','youtube','tiktok','threads','facebook')
            AND ((c.PostId=b.PostId) OR (c.PostId IS NULL AND b.PostId IS NULL))
            AND ((c.ParentId=b.ParentId) OR (c.ParentId IS NULL AND b.ParentId IS NULL))
            AND ((b.Kind='Comment' AND NULLIF(LTRIM(RTRIM(b.Body)),'') IS NOT NULL) OR
                (b.Kind='Post' AND (NULLIF(LTRIM(RTRIM(b.Title)),'') IS NOT NULL OR NULLIF(LTRIM(RTRIM(b.Body)),'') IS NOT NULL)))
            AND COALESCE(LTRIM(RTRIM(b.Body)),'') NOT IN ('[removed]','[deleted]')
            AND (b.Body IS NULL OR DATALENGTH(b.Body)<=200000)
            AND (b.Kind='Post' OR EXISTS(SELECT 1 FROM dbo.Contents p WHERE p.Id=b.PostId AND p.Kind='Post' AND p.Availability NOT IN ('Deleted','Removed','Suppressed')))
            AND NOT EXISTS(SELECT 1 FROM dbo.Contents t WHERE b.Source IN ('reddit','reddit-archive') AND t.Source IN ('reddit','reddit-archive') AND t.ExternalId=b.ExternalId AND t.Availability IN ('Deleted','Removed','Suppressed'))
            """;
        if(columns.Contains("RawJson"))predicate+=" AND (b.RawJson IS NULL OR DATALENGTH(b.RawJson)<=200000)";
        if(db.RequireWorkspaceContent)predicate+="""
             AND EXISTS(SELECT 1 FROM dbo.WorkspaceContentGrants g
                JOIN dbo.WorkspaceMemberships m ON m.WorkspaceId=g.WorkspaceId
                JOIN dbo.BusinessUsers u ON u.Id=m.UserId
                WHERE g.WorkspaceId=@contentWorkspace AND g.ContentId=(CASE WHEN c.Kind='Post' THEN c.Id ELSE c.PostId END)
                AND g.Source=c.Source
                AND g.Status='Active' AND m.UserId=@contentActor AND m.Status='Active' AND u.Disabled=0)
            """;
        int eligible;await using(var count=await Command("SELECT COUNT(*) "+predicate,ct))eligible=Convert.ToInt32(await count.ExecuteScalarAsync(ct));
        if(limit==0)return new(database,eligible,[]);
        string[] fields=["Id","Source","ExternalId","Kind","PostId","ParentId","Author","Title","Body","Community","Permalink","Score","ReportedComments","CreatedUtc","RetrievedUtc","SourceObservedUtc","RawJson","Topic"];
        var selection=string.Join(',',fields.Select(f=>columns.Contains(f)?$"b.[{f}] AS [{f}]":$"NULL AS [{f}]"));
        await using var cmd=await Command($"SELECT TOP({limit}) {selection} {predicate} ORDER BY CASE WHEN b.Kind='Post' THEN 0 ELSE 1 END,b.Id",ct);
        await using var rows=await cmd.ExecuteReaderAsync(ct);var items=new List<Content>();
        while(await rows.ReadAsync(ct)){
            string? Text(string key)=>rows.IsDBNull(rows.GetOrdinal(key))?null:rows.GetString(rows.GetOrdinal(key));
            int? Number(string key)=>rows.IsDBNull(rows.GetOrdinal(key))?null:rows.GetInt32(rows.GetOrdinal(key));
            DateTime? Date(string key)=>rows.IsDBNull(rows.GetOrdinal(key))?null:DateTime.SpecifyKind(rows.GetDateTime(rows.GetOrdinal(key)),DateTimeKind.Utc);
            items.Add(new(){Id=Text("Id")!,Source=Text("Source")!,ExternalId=Text("ExternalId")!,Kind=Text("Kind")!,PostId=Text("PostId"),ParentId=Text("ParentId"),
                Author=Text("Author"),Title=Text("Title"),Body=Text("Body"),Community=Text("Community"),Permalink=Text("Permalink"),Score=Number("Score"),ReportedComments=Number("ReportedComments"),
                CreatedUtc=Date("CreatedUtc"),RetrievedUtc=Date("RetrievedUtc")!.Value,SourceObservedUtc=Date("SourceObservedUtc"),RawJson=Text("RawJson"),Topic=Text("Topic"),Availability="Available"});
        }
        return new(database,eligible,items.ToArray());
    }
}

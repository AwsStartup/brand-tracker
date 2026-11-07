using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Tests;

public class ContentRecoveryTests
{
    private static Content Post(string id="hackernews:t3_101")=>new(){Id=id,Source="hackernews",ExternalId="t3_101",Kind="Post",PostId=id,Title="Khó khăn tuyển nhân viên",Body="Nội dung nguyên bản",RetrievedUtc=DateTime.UtcNow.AddDays(-5),ExpiresUtc=DateTime.MaxValue};
    private static Content Comment(string id="hackernews:201")=>new(){Id=id,Source="hackernews",ExternalId=id.Split(':')[1],Kind="Comment",PostId="hackernews:t3_101",ParentId="hackernews:t3_101",Body="Tôi gặp khó khăn tuyển nhân viên trong ba tháng",Author="public-author",Score=0,RetrievedUtc=DateTime.UtcNow.AddDays(-5),ExpiresUtc=DateTime.MaxValue,RawJson="{}"};
    private static async Task Expire(ProblemDbContext db)=>await db.Contents.ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Availability,"Expired").SetProperty(c=>c.Body,(string?)null).SetProperty(c=>c.Title,(string?)null).SetProperty(c=>c.RawJson,(string?)null).SetProperty(c=>c.Author,(string?)null).SetProperty(c=>c.Score,(int?)null).SetProperty(c=>c.Version,3).SetProperty(c=>c.FilterDecision,"Purge"));
    private static ContentRecovery Service(ProblemDbContext db,IRecoverySnapshotReader? reader=null)=>new(db,new(db,new(){AutoExpireContent=false}),reader??new RecoverySnapshotReader(db));
    [SqlFact] public async Task ReadOnlySnapshotRestoresTextVersionsLinksMetricsAndInvalidatesOldAnswersWithoutAi()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var post=Post();var comment=Comment();db.AddRange(post,comment);await db.SaveChangesAsync();
        await using var snapshot=await Snapshot.Create(db,dropOptional:true);db.ChangeTracker.Clear();await Expire(db);
        var answer=new ResearchAnswerRun{RequestKey="old",State="Complete",PostKeys="|hackernews:t3_101|",AnswerJson="old answer"};db.Add(answer);await db.SaveChangesAsync();
        var reader=new RecoverySnapshotReader(db);Assert.Contains(snapshot.Name,await reader.ListAsync(default));Assert.Equal(2,(await reader.ReadAsync(snapshot.Name,0,default)).Eligible);
        var actor=Guid.NewGuid();var request=new RecoveryApplyRequest(snapshot.Name,"once",1);var service=Service(db);var first=await service.ApplyAsync(request,actor,default);Assert.Equal(1,first.Restored);Assert.Equal(1,first.Remaining);
        var replay=await service.ApplyAsync(request,actor,default);Assert.True(replay.Replayed);Assert.Equal(first.AuditId,replay.AuditId);Assert.Equal(1,await db.MetricSnapshots.CountAsync());
        var second=await service.ApplyAsync(request with{RequestKey="second"},actor,default);Assert.Equal(1,second.Restored);Assert.Equal(0,second.Remaining);
        db.ChangeTracker.Clear();var restored=await db.Contents.SingleAsync(c=>c.Id==comment.Id);Assert.Equal(comment.Body,restored.Body);Assert.Equal(0,restored.Score);Assert.Equal(comment.ParentId,restored.ParentId);Assert.Equal(comment.RetrievedUtc,restored.RetrievedUtc);
        Assert.Equal(DateTime.MaxValue,restored.ExpiresUtc);Assert.Equal(4,restored.Version);Assert.Equal("Available",restored.Availability);Assert.NotEqual("Purge",restored.FilterDecision);Assert.Null(restored.SourceObservedUtc);
        Assert.Equal("Stale",(await db.ResearchAnswerRuns.SingleAsync()).State);Assert.Null((await db.ResearchAnswerRuns.SingleAsync()).AnswerJson);Assert.Empty(await db.Set<ProviderCall>().ToArrayAsync());
        Assert.Equal(2,await db.MetricSnapshots.CountAsync());Assert.Equal(2,await db.BusinessAudit.CountAsync(a=>a.Action=="ContentRecoveryApplied"));Assert.DoesNotContain(comment.Body!,string.Concat(await db.BusinessAudit.Select(a=>a.Note).ToArrayAsync()));
        Assert.Equal("IdempotencyConflict",(await Assert.ThrowsAsync<SourceException>(()=>service.ApplyAsync(request with{Limit=2},actor,default))).Code);
    }
    [SqlFact] public async Task NeverOverwritesFreshTextOrRevivesTombstonesCrossSourceSuppressionMissingRootsAndMovedReplies()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;db.Add(Post());
        var good=Comment("hackernews:good");var fresh=Comment("hackernews:fresh");var removed=Comment("hackernews:removed");var moved=Comment("hackernews:moved");var absent=Comment("hackernews:absent");absent.PostId="hackernews:t3_missing";
        var oversized=Comment("hackernews:large");oversized.Body=new string('x',100001);
        var archive=new Content{Id="reddit-archive:t3_a",Source="reddit-archive",ExternalId="t3_a",Kind="Post",PostId="reddit-archive:t3_a",Title="Archive title",RetrievedUtc=DateTime.UtcNow,ExpiresUtc=DateTime.MaxValue};
        db.AddRange(good,fresh,removed,moved,absent,oversized,archive);await db.SaveChangesAsync();await using var snapshot=await Snapshot.Create(db);db.ChangeTracker.Clear();await Expire(db);
        await db.Contents.Where(c=>c.Id==fresh.Id).ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Availability,"Available").SetProperty(c=>c.Body,"new fresh body"));
        await db.Contents.Where(c=>c.Id==removed.Id).ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Availability,"Removed"));
        await db.Contents.Where(c=>c.Id==moved.Id).ExecuteUpdateAsync(p=>p.SetProperty(c=>c.ParentId,"hackernews:different"));
        db.Add(new Content{Id="reddit:t3_a",Source="reddit",ExternalId="t3_a",Kind="Post",Availability="Suppressed"});await db.SaveChangesAsync();
        Assert.Equal(2,(await new RecoverySnapshotReader(db).ReadAsync(snapshot.Name,0,default)).Eligible);var result=await Service(db).ApplyAsync(new(snapshot.Name,"apply",200),Guid.NewGuid(),default);Assert.Equal(2,result.Restored);
        db.ChangeTracker.Clear();Assert.Equal("new fresh body",(await db.Contents.SingleAsync(c=>c.Id==fresh.Id)).Body);
        Assert.Equal("Removed",(await db.Contents.SingleAsync(c=>c.Id==removed.Id)).Availability);
        Assert.All(await db.Contents.Where(c=>new[]{moved.Id,absent.Id,oversized.Id,archive.Id}.Contains(c.Id)).ToArrayAsync(),c=>Assert.Equal("Expired",c.Availability));
    }
    [SqlFact] public async Task ApplyFailureRollsBackTextMetricsAndAudit()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var post=Post();db.Add(post);await db.SaveChangesAsync();db.ChangeTracker.Clear();await Expire(db);
        await Assert.ThrowsAsync<SourceException>(()=>Service(db,new FailingReader(post)).ApplyAsync(new("unused","failure"),Guid.NewGuid(),default));
        db.ChangeTracker.Clear();Assert.Null((await db.Contents.SingleAsync()).Body);Assert.Equal("Expired",(await db.Contents.SingleAsync()).Availability);Assert.Empty(await db.MetricSnapshots.ToArrayAsync());Assert.Empty(await db.BusinessAudit.ToArrayAsync());
    }
    [SqlFact] public async Task ConcurrentIdenticalApplyCommitsOnce()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;db.Add(Post());await db.SaveChangesAsync();await using var snapshot=await Snapshot.Create(db);db.ChangeTracker.Clear();await Expire(db);
        var actor=Guid.NewGuid();var request=new RecoveryApplyRequest(snapshot.Name,"same");
        async Task<RecoveryApplyResult> Apply(){await using var other=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options);return await Service(other).ApplyAsync(request,actor,default);}
        var results=await Task.WhenAll(Apply(),Apply());Assert.Single(results,r=>r.Replayed);Assert.Equal(results[0].AuditId,results[1].AuditId);Assert.Equal(1,await db.MetricSnapshots.CountAsync());Assert.Equal(1,await db.BusinessAudit.CountAsync());
    }
    [Theory][InlineData("master")][InlineData("TopProblemRecoveryAudit_x');DROP TABLE Contents;--")][InlineData("")]
    public async Task RejectsUnsafeSnapshotNamesBeforeOpeningSql(string name)=>await Assert.ThrowsAsync<ArgumentException>(()=>new RecoverySnapshotReader(null!).ReadAsync(name,0,default));
    [SqlFact] public async Task RejectsWritableSnapshotAndInvalidBudgets()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;db.Add(Post());await db.SaveChangesAsync();await using var snapshot=await Snapshot.Create(db,readOnly:false);
        Assert.Equal("RecoverySnapshotUnavailable",(await Assert.ThrowsAsync<SourceException>(()=>new RecoverySnapshotReader(db).ReadAsync(snapshot.Name,0,default))).Code);
        await Assert.ThrowsAsync<ArgumentException>(()=>Service(db).ApplyAsync(new(snapshot.Name,"budget",201),Guid.NewGuid(),default));
    }
    [SqlFact] public async Task ApiRequiresAdminAndCsrfAndDoesNotReturnBodies()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var post=Post();db.Add(post);await db.SaveChangesAsync();await using var snapshot=await Snapshot.Create(db);db.ChangeTracker.Clear();await Expire(db);
        await using var factory=new ApiTestFactory(db.Database.GetConnectionString()!).WithWebHostBuilder(b=>{
            b.UseEnvironment("Development");b.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{["ConnectionStrings:TopProblem"]=db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            b.ConfigureServices(s=>{s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(db.Database.GetConnectionString()));s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true});});
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new("http://localhost")});const string url="/api/admin/data-recovery";Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync(url)).StatusCode);
        var csrf=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Add("X-CSRF-Token",csrf.GetProperty("token").GetString());(await client.PostAsJsonAsync("/api/account/register",new RegisterInput("recovery@example.test","Member","password-for-tests-123"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync(url)).StatusCode);await db.BusinessUsers.ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Role,"Admin"));
        var preview=await client.GetAsync(url+"/preview?snapshot="+snapshot.Name);preview.EnsureSuccessStatusCode();Assert.True(preview.Headers.CacheControl!.NoStore);Assert.DoesNotContain(post.Body!,await preview.Content.ReadAsStringAsync());
        var inventory=await client.GetAsync(url);inventory.EnsureSuccessStatusCode();Assert.DoesNotContain(post.Body!,await inventory.Content.ReadAsStringAsync());
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync(url+"/apply",new RecoveryApplyRequest(snapshot.Name,"once"))).StatusCode);
        csrf=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Add("X-CSRF-Token",csrf.GetProperty("token").GetString());(await client.PostAsJsonAsync(url+"/apply",new RecoveryApplyRequest(snapshot.Name,"once"))).EnsureSuccessStatusCode();Assert.Empty(await db.Set<ProviderCall>().ToArrayAsync());
    }
    private sealed class FailingReader(Content row):IRecoverySnapshotReader
    {
        public Task<string[]> ListAsync(CancellationToken ct)=>Task.FromResult(Array.Empty<string>());
        public Task<RecoverySnapshot> ReadAsync(string name,int limit,CancellationToken ct)=>limit==0?throw new SourceException("RecoverySnapshotUnavailable"):Task.FromResult(new RecoverySnapshot(name,1,[row]));
    }
    // SQL identifiers cannot be parameters. These are generated locally and checked before creation/drop.
#pragma warning disable EF1002
    private sealed class Snapshot(ProblemDbContext db,string name):IAsyncDisposable
    {
        public string Name=>name;
        public static async Task<Snapshot> Create(ProblemDbContext db,bool dropOptional=false,bool readOnly=true)
        {
            var name="TopProblemRecoveryAudit_"+Guid.NewGuid().ToString("N");Validate(name);await db.Database.ExecuteSqlRawAsync($"CREATE DATABASE [{name}]");
            try{await db.Database.ExecuteSqlRawAsync($"SELECT * INTO [{name}].dbo.Contents FROM dbo.Contents");if(dropOptional)await db.Database.ExecuteSqlRawAsync($"ALTER TABLE [{name}].dbo.Contents DROP COLUMN SourceObservedUtc");if(readOnly)await db.Database.ExecuteSqlRawAsync($"ALTER DATABASE [{name}] SET READ_ONLY");return new(db,name);}
            catch{await db.Database.ExecuteSqlRawAsync($"ALTER DATABASE [{name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;DROP DATABASE [{name}]");throw;}
        }
        private static void Validate(string value){if(!System.Text.RegularExpressions.Regex.IsMatch(value,"^TopProblemRecoveryAudit_[a-f0-9]{32}$"))throw new InvalidOperationException("Unsafe test snapshot name");}
        public async ValueTask DisposeAsync(){Validate(name);await db.Database.ExecuteSqlRawAsync($"ALTER DATABASE [{name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;DROP DATABASE [{name}]");}
    }
#pragma warning restore EF1002
}

using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class WorkspaceContentTests
{
    private const string Root="youtube:v_abcdefghijk", Marker="PRIVATE-COLLECTION-A";
    private static async Task<BusinessUser> User(ProblemDbContext db,string role="Member") => await new AccountService(db,new(db,new())).Register(
        new(Guid.NewGuid()+"@example.test","Feedback team","content-access-password-123"),default,role);
    private static async Task<(LiveResearchRun run,CrawlRun crawl,Guid workspace)> Stored(ProblemDbContext db,BusinessUser user)
    {
        var run=new LiveResearchRun {UserId=user.Id,OwnerKey=user.Id.ToString("N"),RequestKey=Guid.NewGuid().ToString(),State="Running",PostIdsJson=JsonSerializer.Serialize(new[]{Root}),
            RequestJson=JsonSerializer.Serialize(new LiveResearchRequest("Feedback FPT",["youtube"],"stored",Focus:"FPT Software"),Intelligence.Json),
            ProgressJson=JsonSerializer.Serialize(new[]{new LivePlatformProgress("youtube","Collected",1,1,Search:new(["https://www.youtube.com/watch?v=abcdefghijk"],Hits:[new("https://www.youtube.com/watch?v=abcdefghijk",1,Marker,Marker)]))},Intelligence.Json)};
        var crawl=new CrawlRun {Source="youtube",PostExternalId="abcdefghijk",InitialFetched=true,State="Complete",IdempotencyKey=$"live:{run.Id}:youtube:abcdefghijk"};
        db.AddRange(run,crawl);
        if(!await db.Contents.IgnoreQueryFilters().AnyAsync(c=>c.Id==Root))
            db.AddRange(new Content {Id=Root,Source="youtube",ExternalId="v_abcdefghijk",Kind="Post",Title=Marker,Body=Marker,ExpiresUtc=DateTime.UtcNow.AddHours(2)},
                new Content {Id="youtube:c_child",Source="youtube",ExternalId="c_child",PostId=Root,Kind="Comment",Body=Marker,ExpiresUtc=DateTime.UtcNow.AddHours(2)});
        await db.SaveChangesAsync();
        return(run,crawl,(await db.Workspaces.SingleAsync(w=>w.OwnerUserId==user.Id)).Id);
    }
    private static ProblemDbContext Context(ProblemDbContext db) => new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options);

    [SqlFact]
    public async Task AdmissionIsIdempotentAndFiltersCanonicalAndDerivedReadsPerContext()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var b=await User(f.Db,"Admin");var (run,crawl,workspace)=await Stored(f.Db,a);
        Assert.True(await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,run.Id,crawl.Id,default));
        Assert.True(await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,run.Id,crawl.Id,default));
        Assert.Single(await f.Db.WorkspaceContentGrants.ToArrayAsync());Assert.Single(await f.Db.WorkspaceCollectionItems.ToArrayAsync());
        Assert.Single(await f.Db.BusinessAudit.Where(x=>x.Action=="WorkspaceContentAdmitted").ToArrayAsync());
        var analysis=new AnalysisRun {PostId=Root,IdempotencyKey="private-analysis"};var unit=new AnalysisUnit{RunId=analysis.Id,AnchorId=Root};var mention=new ProblemMention {UnitId=unit.Id,Pain=Marker};
        f.Db.AddRange(analysis,unit,mention,new MentionEmbedding{MentionId=mention.Id,Space="test",Dimensions=2,Vector=VectorMath.Encode([1f,0f])},new CorpusEmbedding {ContentId=Root,Space="test"},new MetricSnapshot{ContentId=Root});await f.Db.SaveChangesAsync();
        await using var scoped=Context(f.Db);WorkspaceContentAccess.Bind(scoped,workspace,a.Id);
        Assert.Equal(2,await scoped.Contents.CountAsync());Assert.Single(await scoped.ProblemMentions.ToArrayAsync());
        Assert.Single(await new SqlExactVectorStore(scoped).SearchAsync("test",[1f,0f],[mention.Id],10,default));
        WorkspaceContentAccess.Bind(scoped,await WorkspaceContentAccess.DefaultAsync(f.Db,b.Id,default),b.Id);
        Assert.Empty(await scoped.Contents.FromSqlRaw("SELECT * FROM Contents").ToArrayAsync());Assert.Empty(await scoped.AnalysisRuns.ToArrayAsync());
        Assert.Empty(await scoped.AnalysisUnits.ToArrayAsync());Assert.Empty(await scoped.ProblemMentions.ToArrayAsync());Assert.Empty(await scoped.MentionEmbeddings.ToArrayAsync());
        Assert.Empty(await scoped.Set<CorpusEmbedding>().ToArrayAsync());Assert.Empty(await scoped.MetricSnapshots.ToArrayAsync());
        Assert.Empty(await new SqlExactVectorStore(scoped).SearchAsync("test",[1f,0f],[mention.Id],10,default));
        Assert.Equal(2,await f.Db.Contents.CountAsync());
    }

    [SqlFact]
    public async Task MembershipRevocationImmediatelyChangesExistingContextQueriesAndEmptyDependencyFreshness()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var(run,crawl,w)=await Stored(f.Db,a);
        await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,run.Id,crawl.Id,default);
        await using var scoped=Context(f.Db);WorkspaceContentAccess.Bind(scoped,w,a.Id);Assert.Equal(2,await scoped.Contents.CountAsync());
        var membership=await f.Db.WorkspaceMemberships.SingleAsync();membership.Status="Revoked";await f.Db.SaveChangesAsync();
        Assert.Empty(await scoped.Contents.ToArrayAsync());Assert.False(await WorkspaceContentAccess.CurrentAsync(scoped,default));
        var answers=new ResearchAnswers(scoped,new ResearchAnswerTests.FakeResearch(),new(scoped,IntelligenceTests.Options(false),new TestIntelligenceModel()));
        Assert.False(await answers.FreshAsync(new ResearchAnswerRun{State="Complete",DependenciesJson="[]"},default,historical:true));
    }

    [SqlFact]
    public async Task ParallelAdmissionHasOneGrantAndDatabaseRejectsForeignOwnerRunAndMissingAdmission()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var b=await User(f.Db);var(run,crawl,w)=await Stored(f.Db,a);
        async Task<bool> Admit(){await using var db=Context(f.Db);return await WorkspaceContentAdmissions.FromLiveCrawlAsync(db,run.Id,crawl.Id,default);}
        Assert.All(await Task.WhenAll(Admit(),Admit()),Assert.True);
        Assert.Single(await f.Db.WorkspaceContentGrants.ToArrayAsync());Assert.Single(await f.Db.WorkspaceCollectionItems.ToArrayAsync());
        var other=await Stored(f.Db,b);f.Db.ChangeTracker.Clear();
        f.Db.Add(new WorkspaceCollectionItem {WorkspaceId=w,RunId=other.run.Id,LiveRunId=other.run.Id,ContentId=Root,UserId=a.Id,OwnerKey=a.Id.ToString("N")});
        await Assert.ThrowsAsync<DbUpdateException>(()=>f.Db.SaveChangesAsync());f.Db.ChangeTracker.Clear();
        f.Db.Add(new WorkspaceContentGrant {WorkspaceId=other.workspace,ContentId=Root,AdmissionRunId=run.Id});
        await Assert.ThrowsAsync<DbUpdateException>(()=>f.Db.SaveChangesAsync());f.Db.ChangeTracker.Clear();
        Assert.Single(await f.Db.WorkspaceContentGrants.ToArrayAsync());
    }

    [SqlFact]
    public async Task CanonicalWriterRestoresScopeAfterSuccessAndCancellationWithoutGivingReadAccess()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var b=await User(f.Db);var(_,_,w)=await Stored(f.Db,a);
        await using var scoped=Context(f.Db);WorkspaceContentAccess.Bind(scoped,await WorkspaceContentAccess.DefaultAsync(f.Db,b.Id,default),b.Id);
        var store=new ContentStore(scoped);await store.UpsertAsync(new(){Id=Root,Source="youtube",ExternalId="v_abcdefghijk",Kind="Post",Title=Marker,Body="updated",ExpiresUtc=DateTime.UtcNow.AddHours(2)},default);await scoped.SaveChangesAsync();
        Assert.True(scoped.RequireWorkspaceContent);Assert.Empty(await scoped.Contents.AsNoTracking().ToArrayAsync());
        using var cancelled=new CancellationTokenSource();cancelled.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>store.UpsertAsync(new(){Id="youtube:v_lmnopqrstuv"},cancelled.Token));
        Assert.True(scoped.RequireWorkspaceContent);Assert.Equal(2,await f.Db.Contents.CountAsync());
    }

    [SqlFact]
    public async Task ApiDeniesForeignAdminAcrossReadSurfacesAndRevocationDoesNotDeleteCanonicalContent()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var b=await User(f.Db,"Admin");var(run,crawl,w)=await Stored(f.Db,a);
        await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,run.Id,crawl.Id,default);
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var ca=factory.CreateClient(new(){BaseAddress=new("https://localhost")});using var cb=factory.CreateClient(new(){BaseAddress=new("https://localhost")});
        await Login(ca,a.Email);await Login(cb,b.Email);
        var own=await ca.GetFromJsonAsync<JsonElement>("/api/search?q=PRIVATE-COLLECTION-A");Assert.Equal(2,own.GetProperty("total").GetInt32());
        foreach(var suffix in new[]{"","/comments","/statistics","/export","/graph","/intelligence","/comment-quality","/problem-graph","/engagement"}){
            var response=await cb.GetAsync("/api/threads/"+Root+suffix);var body=await response.Content.ReadAsStringAsync();Assert.DoesNotContain(Marker,body);Assert.NotEqual(HttpStatusCode.InternalServerError,response.StatusCode);
        }
        Assert.Equal(HttpStatusCode.NotFound,(await cb.GetAsync("/api/threads/"+Root)).StatusCode);
        Assert.Equal(0,(await cb.GetFromJsonAsync<JsonElement>("/api/search")).GetProperty("total").GetInt32());
        var grants="/api/account/workspaces/"+w+"/content-grants";
        Assert.Equal(HttpStatusCode.NotFound,(await cb.GetAsync(grants)).StatusCode);
        var input=new RevokeContentInput(Root,1,"Lý do riêng tư không ghi vào global audit");
        ca.DefaultRequestHeaders.Remove("X-CSRF-Token");Assert.Equal(HttpStatusCode.BadRequest,(await ca.PostAsJsonAsync(grants+"/revoke",input)).StatusCode);await Csrf(ca);
        (await ca.PostAsJsonAsync(grants+"/revoke",input)).EnsureSuccessStatusCode();(await ca.PostAsJsonAsync(grants+"/revoke",input)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound,(await ca.GetAsync("/api/threads/"+Root)).StatusCode);
        Assert.Equal(0,(await ca.GetFromJsonAsync<JsonElement>("/api/search")).GetProperty("total").GetInt32());
        var live=await ca.GetFromJsonAsync<JsonElement>("/api/research/live/"+run.Id);Assert.Empty(live.GetProperty("evidence").EnumerateArray());Assert.Equal(JsonValueKind.Null,live.GetProperty("progress")[0].GetProperty("search").ValueKind);
        var audit=await f.Db.BusinessAudit.Where(x=>x.Action=="WorkspaceContentRevoked").ToArrayAsync();Assert.Single(audit);Assert.DoesNotContain(input.Reason,audit[0].Note);
        Assert.Equal(2,await f.Db.Contents.CountAsync());Assert.Equal(2,(await f.Db.WorkspaceContentGrants.AsNoTracking().SingleAsync()).Revision);
        Assert.Equal(HttpStatusCode.Forbidden,(await ca.GetAsync("/api/admin/content-access")).StatusCode);
        var summary=await cb.GetAsync("/api/admin/content-access");summary.EnsureSuccessStatusCode();Assert.DoesNotContain(Marker,await summary.Content.ReadAsStringAsync());
    }

    [SqlFact]
    public async Task RevokedRootIsNotReactivatedByAnotherCollectionAndSuspendedUserCannotAdmit()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var(run,crawl,w)=await Stored(f.Db,a);
        await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,run.Id,crawl.Id,default);
        var grant=await f.Db.WorkspaceContentGrants.SingleAsync();grant.Status="Revoked";grant.Revision++;grant.RevokedUtc=DateTime.UtcNow;await f.Db.SaveChangesAsync();
        var next=await Stored(f.Db,a);Assert.False(await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,next.run.Id,next.crawl.Id,default));
        Assert.Equal("Revoked",(await f.Db.WorkspaceContentGrants.AsNoTracking().SingleAsync()).Status);
        Assert.Single(await f.Db.WorkspaceCollectionItems.ToArrayAsync());
        var member=await f.Db.WorkspaceMemberships.SingleAsync();member.Status="Suspended";await f.Db.SaveChangesAsync();
        Assert.False(await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,run.Id,crawl.Id,default));
    }

    [SqlFact]
    public async Task MigrationBackfillsOnlyAttributedRootsAndIdempotentScriptCanBeReapplied()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var(run,crawl,w)=await Stored(f.Db,a);
        f.Db.AddRange(new Content {Id="youtube:v_unassigned1",ExternalId="v_unassigned1",Source="youtube",Kind="Post",Body="unassigned",ExpiresUtc=DateTime.UtcNow.AddHours(1)},
            new LiveResearchRun {OwnerKey="local-workspace",RequestKey="system",PostIdsJson="[\"youtube:v_unassigned1\"]"},
            new LiveResearchRun {UserId=a.Id,OwnerKey=a.Id.ToString("N"),RequestKey="invalid-json",PostIdsJson="not-json"});await f.Db.SaveChangesAsync();
        var migrator=f.Db.GetService<IMigrator>();await migrator.MigrateAsync("20261107140412_CommercialWorkspaces");
        var script=migrator.GenerateScript("20261107140412_CommercialWorkspaces",options:MigrationsSqlGenerationOptions.Idempotent);
        await using var connection=new SqlConnection(f.Db.Database.GetConnectionString());await connection.OpenAsync();
        for(var repeat=0;repeat<2;repeat++)foreach(var batch in Regex.Split(script,@"^\s*GO\s*$",RegexOptions.Multiline|RegexOptions.IgnoreCase).Where(x=>!string.IsNullOrWhiteSpace(x))){await using var cmd=new SqlCommand(batch,connection);await cmd.ExecuteNonQueryAsync();}
        Assert.Equal("LegacyOwnedRun",(await f.Db.WorkspaceCollectionItems.SingleAsync()).Basis);Assert.Equal(Root,(await f.Db.WorkspaceContentGrants.SingleAsync()).ContentId);
        Assert.Equal(3,await f.Db.Contents.CountAsync());WorkspaceContentAccess.Bind(f.Db,w,a.Id);Assert.Equal(2,await f.Db.Contents.CountAsync());
    }

    [SqlFact]
    public async Task RevokedWorkspaceBlocksExistingCrmAndLiveEndpointsWithoutDisablingAccount()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});await Login(client,a.Email);
        var membership=await f.Db.WorkspaceMemberships.SingleAsync();membership.Status="Revoked";await f.Db.SaveChangesAsync();
        foreach(var path in new[]{"/api/search","/api/crm/brands","/api/research/history"})Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.OK,(await client.GetAsync("/api/account/me")).StatusCode);Assert.False((await f.Db.BusinessUsers.SingleAsync()).Disabled);
    }

    [SqlFact]
    public async Task GrantDoesNotAuthorizeAnotherSourceOrDifferentCaseIdentifier()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var(run,crawl,w)=await Stored(f.Db,a);
        await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,run.Id,crawl.Id,default);
        f.Db.AddRange(new Content {Id="facebook:c_wrong",ExternalId="c_wrong",Source="facebook",PostId=Root,Body="wrong source",ExpiresUtc=DateTime.UtcNow.AddHours(1)},
            new Content {Id=Root.ToUpperInvariant(),ExternalId="v_ABCDEFGHIJK",Source="youtube",Kind="Post",Body="different ID",ExpiresUtc=DateTime.UtcNow.AddHours(1)});await f.Db.SaveChangesAsync();
        WorkspaceContentAccess.Bind(f.Db,w,a.Id);Assert.Equal(2,await f.Db.Contents.CountAsync());
        Assert.False(await f.Db.Contents.AnyAsync(c=>c.Id=="facebook:c_wrong"));Assert.False(await f.Db.Contents.AnyAsync(c=>c.Id==Root.ToUpperInvariant()));
    }

    [SqlFact]
    public async Task QueuedCollectorWithRevokedMembershipNeverContactsSourcesAndRefundsOnce()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var search=new SearchProbe();var source=new SourceProbe();var(service,job)=Live(f.Db,search,source);
        var run=await service.Submit(new("Phản hồi FPT",["youtube"],"revoked-before",Focus:"FPT Software"),a.Id,false,default);
        var member=await f.Db.WorkspaceMemberships.SingleAsync();member.Status="Revoked";await f.Db.SaveChangesAsync();
        await job.RunAsync(run.Id,default);await job.RunAsync(run.Id,default);
        var stored=await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync();Assert.Equal("Cancelled",stored.State);Assert.Equal("WorkspaceAccessRevoked",stored.ErrorCode);
        Assert.Equal(0,search.Calls);Assert.Equal(0,source.Calls);Assert.Empty(await f.Db.WorkspaceContentGrants.ToArrayAsync());Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
    }

    [SqlFact]
    public async Task MembershipRevokedDuringSearchStopsBeforeCrawlOrAdmissionAndKeepsContextScope()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var source=new SourceProbe();var search=new SearchProbe { BeforeReturn=async()=>{
            await using var other=Context(f.Db);var member=await other.WorkspaceMemberships.SingleAsync();member.Status="Revoked";await other.SaveChangesAsync();
        }};
        var(service,job)=Live(f.Db,search,source);var run=await service.Submit(new("Phản hồi FPT",["youtube"],"revoked-during",Focus:"FPT Software"),a.Id,false,default);
        await job.RunAsync(run.Id,default);
        var stored=await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync();Assert.Equal("Cancelled",stored.State);Assert.Equal("WorkspaceAccessRevoked",stored.ErrorCode);
        Assert.Equal(1,search.Calls);Assert.Equal(0,source.Calls);Assert.Empty(await f.Db.WorkspaceContentGrants.ToArrayAsync());Assert.Empty(await f.Db.Contents.ToArrayAsync());
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);Assert.False(f.Db.RequireWorkspaceContent);
    }

    [SqlFact]
    public async Task BackupReaderHonorsWorkspaceGrantsEvenThoughItUsesRawSql()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var b=await User(f.Db,"Admin");var(run,crawl,w)=await Stored(f.Db,a);
        await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,run.Id,crawl.Id,default);
        var name="TopProblemRecoveryAudit_"+Guid.NewGuid().ToString("N");
        Assert.Matches("^TopProblemRecoveryAudit_[a-f0-9]{32}$",name);
        // SQL identifiers cannot be bound as values; only the generated/validated name enters these fixture commands.
        var create="CREATE DATABASE ["+name+"]";await f.Db.Database.ExecuteSqlRawAsync(create);
        try{
            var capture="SELECT * INTO ["+name+"].dbo.Contents FROM dbo.Contents; ALTER DATABASE ["+name+"] SET READ_ONLY";
            await f.Db.Database.ExecuteSqlRawAsync(capture);
            await f.Db.Contents.ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Body,(string?)null).SetProperty(c=>c.Availability,"Expired"));
            await using var scoped=Context(f.Db);WorkspaceContentAccess.Bind(scoped,w,a.Id);Assert.Equal(2,(await new RecoverySnapshotReader(scoped).ReadAsync(name,200,default)).Eligible);
            WorkspaceContentAccess.Bind(scoped,await WorkspaceContentAccess.DefaultAsync(f.Db,b.Id,default),b.Id);var denied=await new RecoverySnapshotReader(scoped).ReadAsync(name,200,default);
            Assert.Equal(0,denied.Eligible);Assert.Empty(denied.Items);
        }finally{SqlConnection.ClearAllPools();var cleanup="ALTER DATABASE ["+name+"] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ["+name+"]";await f.Db.Database.ExecuteSqlRawAsync(cleanup);}
    }

    [SqlFact]
    public async Task SchedulerStopsBeforeReservingQuotaWhenWorkspaceMembershipIsRevoked()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);
        var topic=new ResearchTopic {Id=Guid.NewGuid(),UserId=a.Id,Name="FPT",Question="Phản hồi FPT",Mode="feedback",Focus="FPT"};
        var follow=new TopicFollow {TopicId=topic.Id,Enabled=true,NextRunUtc=DateTime.UtcNow.AddMinutes(-1)};f.Db.AddRange(topic,follow);
        var member=await f.Db.WorkspaceMemberships.SingleAsync();member.Status="Revoked";await f.Db.SaveChangesAsync();
        var service=new TopicFollowService(f.Db,new(f.Db,new()),new(),new(),new(),new(),new Microsoft.Extensions.Configuration.ConfigurationBuilder().Build());
        Assert.Null(await service.Tick(topic.Id,default));Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync());
        f.Db.ChangeTracker.Clear();var saved=await f.Db.Set<TopicFollow>().SingleAsync();Assert.False(saved.Enabled);Assert.Equal("WorkspaceUnavailable",saved.Status);
    }

    [SqlFact]
    public async Task SameCanonicalThreadHasIndependentGrantsAndRevocationChangesOnlyOneWorkspace()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var b=await User(f.Db,"Admin");
        var first=await Stored(f.Db,a);var second=await Stored(f.Db,b);
        Assert.True(await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,first.run.Id,first.crawl.Id,default));
        Assert.True(await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,second.run.Id,second.crawl.Id,default));
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var ca=factory.CreateClient(new(){BaseAddress=new("https://localhost")});using var cb=factory.CreateClient(new(){BaseAddress=new("https://localhost")});
        await Login(ca,a.Email);await Login(cb,b.Email);
        Assert.Equal(HttpStatusCode.OK,(await ca.GetAsync("/api/threads/"+Root)).StatusCode);Assert.Equal(HttpStatusCode.OK,(await cb.GetAsync("/api/threads/"+Root)).StatusCode);
        var path="/api/account/workspaces/"+first.workspace+"/content-grants/revoke";var input=new RevokeContentInput(Root,1,"Thu hồi riêng workspace A");
        Assert.Equal(HttpStatusCode.NotFound,(await cb.PostAsJsonAsync(path,input)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await ca.PostAsJsonAsync(path,input with{Revision=2})).StatusCode);
        Assert.Equal("Active",(await f.Db.WorkspaceContentGrants.AsNoTracking().SingleAsync(g=>g.WorkspaceId==first.workspace)).Status);
        (await ca.PostAsJsonAsync(path,input)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound,(await ca.GetAsync("/api/threads/"+Root)).StatusCode);Assert.Equal(HttpStatusCode.OK,(await cb.GetAsync("/api/threads/"+Root)).StatusCode);
        Assert.Equal(2,(await cb.GetFromJsonAsync<JsonElement>("/api/search?q=PRIVATE-COLLECTION-A")).GetProperty("total").GetInt32());
        Assert.Equal(2,await f.Db.Contents.CountAsync());Assert.Equal(2,await f.Db.WorkspaceContentGrants.CountAsync());
        Assert.Single(await f.Db.WorkspaceContentGrants.Where(g=>g.Status=="Revoked").ToArrayAsync());
        Assert.False(await WorkspaceContentAdmissions.FromLiveCrawlAsync(f.Db,first.run.Id,first.crawl.Id,default));
        Assert.Single(await f.Db.BusinessAudit.Where(x=>x.Action=="WorkspaceContentRevoked").ToArrayAsync());
    }

    private static (LiveResearchService,LiveResearchJob) Live(ProblemDbContext db,ISocialSearch search,IConversationSource source)
    {
        var model=new ResearchAnswerTests.FakeResearch();var options=IntelligenceTests.Options(false);var business=new BusinessService(db,new());
        var answers=new ResearchAnswers(db,model,new(db,options,new TestIntelligenceModel()));
        return(new(db,business,new LiveResearchTests.FakeJobs(),new(),new(),new(),answers),
            new(db,search,new(db,new(db),[source],NullLogger<SourceCollector>.Instance),new(db,new(db),new PageClient(),NullLogger<ThreadCollector>.Instance),new(),new(),new(db,answers,business,options),business));
    }
    private sealed class SearchProbe:ISocialSearch
    {
        public int Calls;public Func<Task>? BeforeReturn;public bool CanSearch(string source)=>true;
        public async Task<SocialSearchResult> SearchAsync(string source,string question,int limit,CancellationToken ct,string sort="relevance",string timeRange="all"){
            Calls++;if(BeforeReturn!=null)await BeforeReturn();return new(["https://www.youtube.com/watch?v=abcdefghijk"]);
        }
    }
    private sealed class SourceProbe:IConversationSource
    {
        public int Calls;public string Name=>"youtube";
        public Task<SourcePage> FetchAsync(string id,string? cursor,RequestBudget budget,CancellationToken ct){Calls++;throw new InvalidOperationException("Collector must not fetch after revocation");}
    }
    private static async Task Login(HttpClient client,string email){await Csrf(client);(await client.PostAsJsonAsync("/api/account/login",new LoginInput(email,"content-access-password-123"))).EnsureSuccessStatusCode();await Csrf(client);}
    private static async Task Csrf(HttpClient client){var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());}
}

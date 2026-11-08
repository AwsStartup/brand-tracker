using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class OwnedAnalysisWorkspaceTests
{
    private static ProblemDbContext Fresh(ProblemDbContext db)=>new(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options);
    private static ThreadIntelligence Service(ProblemDbContext db,IProblemExtractor? extractor=null,IEmbeddingProvider? embed=null,bool vectors=false)
    { var model=new TestIntelligenceModel();return new(db,IntelligenceTests.Options(vectors),extractor??model,embed??model); }
    private static async Task<(BusinessUser a,BusinessUser b)> Seed(ProblemDbContext db)
    {
        var accounts=new AccountService(db,new(db,new()));
        var a=await accounts.Register(new(Guid.NewGuid()+"@example.test","A","owned-analysis-password-123"),default,"Admin");
        var b=await accounts.Register(new(Guid.NewGuid()+"@example.test","B","owned-analysis-password-123"),default,"Admin");
        db.AddRange(IntelligenceTests.Rows());await db.SaveChangesAsync();
        await WorkspaceContentFixture.Grant(db,a.Id,"fixture:p");await WorkspaceContentFixture.Grant(db,b.Id,"fixture:p");
        await Bind(db,a.Id);return(a,b);
    }
    private static async Task Bind(ProblemDbContext db,Guid user)=>WorkspaceContentAccess.Bind(db,await WorkspaceContentAccess.DefaultAsync(db,user,default),user);
    private static async Task<AnalysisRun> Submit(ProblemDbContext db,string key="analysis",bool vectors=false)=>await Service(db,vectors:vectors).SubmitAsync("fixture:p",new(2),key,default);

    [SqlFact]
    public async Task SubmissionPinsOwnerAndStampAndSameKeyIsIndependentAcrossWorkspaces()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,b)=await Seed(f.Db);
        var first=await Submit(f.Db);Assert.Equal(first.Id,(await Submit(f.Db)).Id);
        var scope=await f.Db.Set<WorkspaceAnalysisScope>().SingleAsync();Assert.Equal(a.Id,scope.UserId);
        Assert.Equal(Intelligence.Hash(a.SecurityStamp),scope.ActorStampHash);Assert.NotEqual(a.SecurityStamp,scope.ActorStampHash);
        await Bind(f.Db,b.Id);var second=await Submit(f.Db);Assert.NotEqual(first.Id,second.Id);
        Assert.Equal(2,await f.Db.Set<WorkspaceAnalysisScope>().CountAsync());Assert.Single(await f.Db.AnalysisRuns.ToArrayAsync());
        Assert.Equal("IdempotencyConflict",(await Assert.ThrowsAsync<AnalysisException>(()=>Service(f.Db).SubmitAsync("fixture:p",new(3),"analysis",default))).Message);
    }

    [SqlFact]
    public async Task ConcurrentSameKeyAndActiveDedupNeverReuseOtherWorkspaceRun()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,b)=await Seed(f.Db);
        async Task<Guid> Start(Guid actor,string key){await using var db=Fresh(f.Db);await Bind(db,actor);return(await Submit(db,key)).Id;}
        var same=await Task.WhenAll(Start(a.Id,"retry"),Start(a.Id,"retry"));Assert.Equal(same[0],same[1]);
        Assert.Equal(same[0],await Start(a.Id,"other-key"));Assert.NotEqual(same[0],await Start(b.Id,"other-key"));
        Assert.Equal(2,await f.Db.AnalysisRuns.IgnoreQueryFilters().CountAsync());Assert.Equal(2,await f.Db.Set<WorkspaceAnalysisScope>().CountAsync());
    }

    [SqlFact]
    public async Task QueuedRevocationDisabledAccountAndStampChangeStopBeforeProviderCall()
    {
        foreach(var reason in new[]{"membership","suspended","disabled","stamp","grant"})
        {
            await using var f=await SqlTestDb.CreateAsync();var(a,_)=await Seed(f.Db);var run=await Submit(f.Db);
            if(reason=="membership"||reason=="suspended")await f.Db.WorkspaceMemberships.Where(m=>m.UserId==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(m=>m.Status,reason=="membership"?"Revoked":"Suspended"));
            if(reason=="disabled")await f.Db.BusinessUsers.Where(u=>u.Id==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Disabled,true));
            if(reason=="stamp")await f.Db.BusinessUsers.Where(u=>u.Id==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(u=>u.SecurityStamp,"new-stamp"));
            if(reason=="grant")await f.Db.WorkspaceContentGrants.Where(g=>g.WorkspaceId==f.Db.ContentWorkspaceId).ExecuteUpdateAsync(p=>p.SetProperty(g=>g.Status,"Revoked").SetProperty(g=>g.RevokedUtc,DateTime.UtcNow));
            var model=new TestIntelligenceModel();await using(var worker=Fresh(f.Db))await Service(worker,model,model).RunAsync(run.Id,default);
            Assert.Equal(0,model.Calls);var stored=await f.Db.AnalysisRuns.IgnoreQueryFilters().AsNoTracking().SingleAsync();
            Assert.Equal("Cancelled",stored.State);Assert.Equal(WorkspaceAnalysisAccess.Revoked,stored.ErrorCode);Assert.Null(stored.LeaseUntilUtc);Assert.False(stored.UsageIncomplete);
            Assert.All(await f.Db.AnalysisUnits.IgnoreQueryFilters().AsNoTracking().ToArrayAsync(),u=>Assert.Equal("Cancelled",u.State));
            Assert.Empty(await f.Db.ProblemMentions.IgnoreQueryFilters().ToArrayAsync());
        }
    }

    [SqlFact]
    public async Task GrantRevokedDuringExtractionDiscardsOutputCacheAndVectorsAndKeepsUsage()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,_)=await Seed(f.Db);var run=await Submit(f.Db,vectors:true);
        var model=new TestIntelligenceModel{BeforeExtract=async()=> { await using var other=Fresh(f.Db);await other.WorkspaceContentGrants.Where(g=>g.WorkspaceId==f.Db.ContentWorkspaceId).ExecuteUpdateAsync(p=>p.SetProperty(g=>g.Status,"Revoked").SetProperty(g=>g.RevokedUtc,DateTime.UtcNow)); }};
        await using(var worker=Fresh(f.Db))await Service(worker,model,model,vectors:true).RunAsync(run.Id,default);
        Assert.Equal(1,model.Calls);var stored=await f.Db.AnalysisRuns.IgnoreQueryFilters().AsNoTracking().SingleAsync();Assert.Equal("Cancelled",stored.State);
        Assert.Equal(1,stored.ProviderCalls);Assert.True(stored.InputTokens>0);Assert.True(stored.UsageIncomplete);Assert.Equal(0,stored.EmbeddingCalls);
        Assert.Empty(await f.Db.ProblemMentions.IgnoreQueryFilters().ToArrayAsync());Assert.Empty(await f.Db.Set<ExtractionCache>().ToArrayAsync());Assert.Empty(await f.Db.MentionEmbeddings.IgnoreQueryFilters().ToArrayAsync());
    }

    private sealed class TwoStageExtractor(Func<Task> revoke) : IProblemExtractor
    {
        public int Calls;
        public Task<ExtractionResponse> ExtractAsync(ConversationContext context,CancellationToken ct)=>throw new InvalidOperationException("Observer is required");
        public async Task<ExtractionResponse> ExtractAsync(ConversationContext context,CancellationToken ct,ExtractionObserver observer)
        {
            await observer.BeforeRequest(ct);Calls++;await observer.RecordUsage(10,5,ct);await revoke();
            await observer.BeforeRequest(ct);Calls++;return new(new([]),10,5);
        }
    }
    [SqlFact]
    public async Task RevocationBetweenExtractionStagesBlocksSecondProviderRequest()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,_)=await Seed(f.Db);var run=await Submit(f.Db);
        var extractor=new TwoStageExtractor(async()=>{await using var other=Fresh(f.Db);await other.WorkspaceMemberships.Where(m=>m.UserId==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(m=>m.Status,"Revoked"));});
        await using(var worker=Fresh(f.Db))await Service(worker,extractor).RunAsync(run.Id,default);
        Assert.Equal(1,extractor.Calls);var stored=await f.Db.AnalysisRuns.IgnoreQueryFilters().AsNoTracking().SingleAsync();Assert.Equal("Cancelled",stored.State);Assert.Equal(1,stored.ProviderCalls);Assert.Equal(10,stored.InputTokens);
    }

    private sealed class RevokingEmbedding(Func<Task> revoke) : IEmbeddingProvider
    {
        public int Calls;
        public async Task<float[]> EmbedAsync(string text,bool query,CancellationToken ct){Calls++;await revoke();return [1,0];}
    }
    [SqlFact]
    public async Task RevocationDuringEmbeddingDoesNotPublishGeneratedEvidence()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,_)=await Seed(f.Db);var run=await Submit(f.Db,vectors:true);
        var embed=new RevokingEmbedding(async()=>{await using var other=Fresh(f.Db);await other.BusinessUsers.Where(u=>u.Id==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(u=>u.SecurityStamp,"rotated"));});
        await using(var worker=Fresh(f.Db))await Service(worker,embed:embed,vectors:true).RunAsync(run.Id,default);
        Assert.Equal(1,embed.Calls);Assert.Empty(await f.Db.ProblemMentions.IgnoreQueryFilters().ToArrayAsync());Assert.Empty(await f.Db.MentionEmbeddings.IgnoreQueryFilters().ToArrayAsync());
        Assert.Equal("Cancelled",await f.Db.AnalysisRuns.IgnoreQueryFilters().Select(r=>r.State).SingleAsync());
    }

    [SqlFact]
    public async Task WorkerRestoresCallerScopeAndRejectsForeignInvocationWithoutChangingRun()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,b)=await Seed(f.Db);var run=await Submit(f.Db);
        await Bind(f.Db,b.Id);var prior=(f.Db.RequireWorkspaceContent,f.Db.ContentWorkspaceId,f.Db.ContentActorId);
        Assert.Equal("AnalysisScopeMismatch",(await Assert.ThrowsAsync<AnalysisException>(()=>Service(f.Db).RunAsync(run.Id,default))).Message);
        Assert.Equal(prior,(f.Db.RequireWorkspaceContent,f.Db.ContentWorkspaceId,f.Db.ContentActorId));Assert.Equal("Queued",await f.Db.AnalysisRuns.IgnoreQueryFilters().Select(r=>r.State).SingleAsync());
        await using(var worker=Fresh(f.Db))
        {await Service(worker).RunAsync(run.Id,default);Assert.False(worker.RequireWorkspaceContent);Assert.Null(worker.ContentActorId);Assert.Null(worker.ContentWorkspaceId);}
        await Bind(f.Db,a.Id);Assert.NotEmpty(await f.Db.ProblemMentions.ToArrayAsync());
    }

    [SqlFact]
    public async Task LegacyQueuedJobsAreQuarantinedInBusinessModeButTrustedLocalModeStillWorks()
    {
        await using var f=await SqlTestDb.CreateAsync();f.Db.AddRange(IntelligenceTests.Rows());await f.Db.SaveChangesAsync();var run=await Submit(f.Db);
        var model=new TestIntelligenceModel();await new AnalysisJob(Service(f.Db,model,model),f.Db,new(){Enabled=true}).RunAsync(run.Id,default);
        Assert.Equal(0,model.Calls);Assert.Equal("AnalysisScopeMissing",await f.Db.AnalysisRuns.Select(r=>r.ErrorCode).SingleAsync());
        var next=await Submit(f.Db,"local");await new AnalysisJob(Service(f.Db,model,model),f.Db,new(){Enabled=false}).RunAsync(next.Id,default);Assert.True(model.Calls>0);
    }

    [SqlFact]
    public async Task StaleStampReceiptCannotBeReplayedAndNewSessionCreatesNewRun()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,_)=await Seed(f.Db);var run=await Submit(f.Db);
        await f.Db.BusinessUsers.Where(u=>u.Id==a.Id).ExecuteUpdateAsync(p=>p.SetProperty(u=>u.SecurityStamp,"rotated"));
        Assert.Equal(WorkspaceAnalysisAccess.Revoked,(await Assert.ThrowsAsync<AnalysisException>(()=>Submit(f.Db))).Message);
        Assert.NotEqual(run.Id,(await Submit(f.Db,"new-key")).Id);
    }

    [SqlFact]
    public async Task SharedLegacyActiveAnalysisIsNotReusedForNewOwnedRequest()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,_)=await Seed(f.Db);
        await using var system=Fresh(f.Db);var legacy=await Submit(system,"legacy");var owned=await Submit(f.Db,"owned");Assert.NotEqual(legacy.Id,owned.Id);
        Assert.Single(await f.Db.Set<WorkspaceAnalysisScope>().ToArrayAsync());
    }

    [SqlFact]
    public async Task PrivateExtractionCacheIsReusedOnlyWithinItsWorkspace()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,b)=await Seed(f.Db);var model=new TestIntelligenceModel();
        async Task Execute(Guid actor,string key){await using var db=Fresh(f.Db);await Bind(db,actor);var run=await Service(db).SubmitAsync("fixture:p",new(2),key,default);await using var worker=Fresh(f.Db);await Service(worker,model,model).RunAsync(run.Id,default);}
        await Execute(a.Id,"a1");var first=model.Calls;Assert.True(first>0);await Execute(a.Id,"a2");Assert.Equal(first,model.Calls);
        await Execute(b.Id,"b1");Assert.Equal(first*2,model.Calls);Assert.Equal(4,await f.Db.Set<ExtractionCache>().CountAsync());
    }

    [SqlFact]
    public async Task ApiAndDerivedReadsStayPrivateEvenWhenBothAdminsHaveSourceGrant()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,b)=await Seed(f.Db);var run=await Submit(f.Db);
        await using(var worker=Fresh(f.Db))await Service(worker).RunAsync(run.Id,default);
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});
        await Login(client,b.Email);Assert.Equal(HttpStatusCode.OK,(await client.GetAsync("/api/threads/fixture:p")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await client.GetAsync("/api/analyses/"+run.Id)).StatusCode);
        Assert.Empty((await client.GetFromJsonAsync<JsonElement>("/api/analyses/"+run.Id+"/units")).EnumerateArray());
        var view=await client.GetFromJsonAsync<JsonElement>("/api/threads/fixture:p/intelligence");Assert.Equal("NotAnalyzed",view.GetProperty("status").GetString());
        await Bind(f.Db,b.Id);Assert.Empty(await f.Db.AnalysisUnits.ToArrayAsync());Assert.Empty(await f.Db.MentionEmbeddings.ToArrayAsync());
    }

    [SqlFact]
    public async Task MigrationAndOwnerConstraintPreserveCanonicalSourceAndLegacyRuns()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,b)=await Seed(f.Db);var owned=await Submit(f.Db);
        await using(var worker=Fresh(f.Db))await Service(worker).RunAsync(owned.Id,default);
        await using(var system=Fresh(f.Db))await Submit(system,"legacy-preserved");
        var foreign=await f.Db.Workspaces.Where(w=>w.OwnerUserId==b.Id).Select(w=>w.Id).SingleAsync();
        await Assert.ThrowsAsync<Microsoft.Data.SqlClient.SqlException>(()=>f.Db.Database.ExecuteSqlInterpolatedAsync($"UPDATE WorkspaceAnalysisScopes SET WorkspaceId={foreign} WHERE AnalysisRunId={owned.Id}"));
        var migrator=f.Db.GetService<IMigrator>();await migrator.MigrateAsync("20261108030454_OwnedCrawlWorkspaceScopes");await migrator.MigrateAsync();f.Db.ChangeTracker.Clear();
        Assert.Equal(2,await f.Db.Contents.IgnoreQueryFilters().CountAsync());Assert.Empty(await f.Db.Set<WorkspaceAnalysisScope>().ToArrayAsync());
        Assert.Single(await f.Db.AnalysisRuns.IgnoreQueryFilters().ToArrayAsync());Assert.Empty(await f.Db.ProblemMentions.IgnoreQueryFilters().ToArrayAsync());
    }

    [SqlFact]
    public async Task CoGrantedSourceDoesNotExposePrivateVectorsThroughExactSearch()
    {
        await using var f=await SqlTestDb.CreateAsync();var(a,b)=await Seed(f.Db);var run=await Submit(f.Db,vectors:true);
        await using(var worker=Fresh(f.Db))await Service(worker,vectors:true).RunAsync(run.Id,default);
        var vector=await f.Db.MentionEmbeddings.AsNoTracking().SingleAsync();
        Assert.Single(await new SqlExactVectorStore(f.Db).SearchAsync(vector.Space,[1f,0f],[vector.MentionId],10,default));
        await Bind(f.Db,b.Id);Assert.Equal(2,await f.Db.Contents.CountAsync());Assert.Empty(await f.Db.MentionEmbeddings.ToArrayAsync());
        Assert.Empty(await new SqlExactVectorStore(f.Db).SearchAsync(vector.Space,[1f,0f],[vector.MentionId],10,default));
        await Bind(f.Db,a.Id);Assert.Single(await f.Db.MentionEmbeddings.ToArrayAsync());
    }

    private static async Task Login(HttpClient client,string email){await Csrf(client);(await client.PostAsJsonAsync("/api/account/login",new LoginInput(email,"owned-analysis-password-123"))).EnsureSuccessStatusCode();await Csrf(client);}
    private static async Task Csrf(HttpClient client){var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());}
}

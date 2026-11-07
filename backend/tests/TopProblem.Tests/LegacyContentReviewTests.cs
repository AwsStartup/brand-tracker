using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class LegacyContentReviewTests
{
    private const string Root="youtube:v_abcdefghijk";
    private static Task<BusinessUser> User(ProblemDbContext db,string role="Admin")=>new AccountService(db,new(db,new())).Register(new(Guid.NewGuid()+"@example.test","Legacy reviewer","legacy-review-password-123"),default,role);
    private static LegacyContentReviewService Service(ProblemDbContext db)=>new(db,new(db,new(db,new())));
    private static async Task Seed(ProblemDbContext db)
    {
        db.AddRange(new Content{Id=Root,ExternalId="v_abcdefghijk",Source="youtube",Kind="Post",Title="FPT feedback",Body="Legacy text",ExpiresUtc=DateTime.UtcNow.AddYears(1)},
            new Content{Id="youtube:c_old",ExternalId="c_old",Source="youtube",PostId=Root,Kind="Comment",Body="Original customer feedback",ExpiresUtc=DateTime.UtcNow.AddYears(1)},
            new Content{Id="fixture:p_old",ExternalId="p_old",Source="fixture",Kind="Post",Title="Demo",ExpiresUtc=DateTime.UtcNow.AddYears(1)},
            new CrawlRun{Source="youtube",PostExternalId="abcdefghijk",IdempotencyKey="original-crawl",State="Partial",ObservedComments=1});await db.SaveChangesAsync();
    }
    private static async Task<LegacyContentReviewInput> Input(ProblemDbContext db,Guid user)=>new((await db.Workspaces.SingleAsync(w=>w.OwnerUserId==user)).Id,Guid.NewGuid(),1,"Khôi phục dữ liệu cũ theo yêu cầu người vận hành",true);

    [SqlFact]
    public async Task ReviewRestoresConversationWithoutInventingCrawlOrLiveHistoryAndIsReplaySafe()
    {
        await using var f=await SqlTestDb.CreateAsync();var owner=await User(f.Db);await Seed(f.Db);var input=await Input(f.Db,owner.Id);var service=Service(f.Db);
        WorkspaceContentAccess.Bind(f.Db,input.WorkspaceId,owner.Id);Assert.Empty(await f.Db.Contents.ToArrayAsync());
        var preview=JsonSerializer.SerializeToElement(await service.Preview(owner.Id,input.WorkspaceId,default),Intelligence.Json);Assert.Equal(1,preview.GetProperty("eligibleRoots").GetInt32());
        var first=await service.Import(owner.Id,input,default);Assert.Equal(1,first.ImportedRoots);Assert.True((await service.Import(owner.Id,input,default)).Replayed);
        Assert.Equal(2,await f.Db.Contents.CountAsync());Assert.Single(await f.Db.CrawlRuns.ToArrayAsync());Assert.Empty(await f.Db.LiveResearchRuns.ToArrayAsync());
        var thread=await new Queries(f.Db,new()).ThreadAsync(Root,default);Assert.Equal("Legacy text",thread!.Post.Body);Assert.Single(thread.Comments);Assert.Equal("Partial",thread.Coverage);
        var admission=await f.Db.WorkspaceCollectionItems.SingleAsync();Assert.Null(admission.LiveRunId);Assert.Equal(first.Id,admission.LegacyReviewId);Assert.Equal("LegacyManualReview",admission.Basis);Assert.NotNull(admission.CrawlRunId);
        Assert.Single(await f.Db.BusinessAudit.Where(x=>x.Action=="LegacyContentReviewed").ToArrayAsync());Assert.Equal(3,await f.Db.Contents.IgnoreQueryFilters().CountAsync());
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>service.Import(owner.Id,input with{Reason="Different operation reason"},default))).Status);
    }

    [SqlFact]
    public async Task AdminMustOwnTargetWorkspaceAndRevokedOrForeignContentCannotBeClaimed()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var b=await User(f.Db);var member=await User(f.Db,"Member");await Seed(f.Db);
        var input=await Input(f.Db,a.Id);Assert.Equal(403,(await Assert.ThrowsAsync<BusinessException>(()=>Service(f.Db).Import(member.Id,input,default))).Status);
        Assert.Equal(404,(await Assert.ThrowsAsync<BusinessException>(()=>Service(f.Db).Import(b.Id,input,default))).Status);
        await Service(f.Db).Import(a.Id,input,default);
        var second=await Input(f.Db,b.Id);Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>Service(f.Db).Import(b.Id,second,default))).Status);
        var grant=await f.Db.WorkspaceContentGrants.SingleAsync();grant.Status="Revoked";grant.RevokedUtc=DateTime.UtcNow;grant.Revision++;await f.Db.SaveChangesAsync();
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>Service(f.Db).Import(a.Id,input with{OperationId=Guid.NewGuid()},default))).Status);
        Assert.Equal("Revoked",(await f.Db.WorkspaceContentGrants.AsNoTracking().SingleAsync()).Status);
        Assert.Single(await f.Db.WorkspaceLegacyReviews.ToArrayAsync());
    }

    [SqlFact]
    public async Task ConcurrentReviewAssignsUnownedCorpusOnceAndLeavesOtherWorkspaceEmpty()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var b=await User(f.Db);await Seed(f.Db);
        var ia=await Input(f.Db,a.Id);var ib=await Input(f.Db,b.Id);var options=new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task<int> Import(Guid actor,LegacyContentReviewInput input){await using var db=new ProblemDbContext(options);try{await Service(db).Import(actor,input,default);return 200;}catch(BusinessException e){return e.Status;}}
        Assert.Equal(new[]{200,409},(await Task.WhenAll(Import(a.Id,ia),Import(b.Id,ib))).Order().ToArray());
        Assert.Single(await f.Db.WorkspaceLegacyReviews.ToArrayAsync());Assert.Single(await f.Db.WorkspaceContentGrants.ToArrayAsync());Assert.Single(await f.Db.WorkspaceCollectionItems.ToArrayAsync());
    }

    [SqlFact]
    public async Task RecoveryApiRequiresAdminCsrfAndExplicitRightsAndKeepsOtherAccountsIsolated()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);var b=await User(f.Db,"Member");await Seed(f.Db);var input=await Input(f.Db,a.Id);
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/admin/content-access/legacy-preview?workspaceId="+input.WorkspaceId)).StatusCode);
        await Login(client,a.Email);client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/admin/content-access/legacy-import",input)).StatusCode);await Csrf(client);
        Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/admin/content-access/legacy-import",input with{RightsConfirmed=false})).StatusCode);
        (await client.PostAsJsonAsync("/api/admin/content-access/legacy-import",input)).EnsureSuccessStatusCode();
        Assert.Equal(1,(await client.GetFromJsonAsync<JsonElement>("/api/search?groupThreads=true")).GetProperty("total").GetInt32());
        using var other=factory.CreateClient(new(){BaseAddress=new("https://localhost")});await Login(other,b.Email);
        Assert.Equal(HttpStatusCode.Forbidden,(await other.GetAsync("/api/admin/content-access/legacy-preview?workspaceId="+input.WorkspaceId)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync("/api/threads/"+Root)).StatusCode);
        Assert.Equal(0,(await other.GetFromJsonAsync<JsonElement>("/api/search")).GetProperty("total").GetInt32());
    }

    [SqlFact]
    public async Task MigrationPreservesLiveAdmissionAndRollbackRemovesOnlyLegacyAccessMetadata()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=await User(f.Db);await Seed(f.Db);
        await WorkspaceContentFixture.Grant(f.Db,a.Id,Root);var migrator=f.Db.GetService<IMigrator>();
        await migrator.MigrateAsync("20261107150335_WorkspaceGrantSources");await migrator.MigrateAsync();f.Db.ChangeTracker.Clear();
        var item=await f.Db.WorkspaceCollectionItems.SingleAsync();Assert.Equal(item.RunId,item.LiveRunId);Assert.Null(item.LegacyReviewId);
        f.Db.Add(new Content{Id="hackernews:t3_123",ExternalId="t3_123",Source="hackernews",Kind="Post",Body="Another legacy root",ExpiresUtc=DateTime.UtcNow.AddYears(1)});await f.Db.SaveChangesAsync();
        await Service(f.Db).Import(a.Id,await Input(f.Db,a.Id),default);await migrator.MigrateAsync("20261107150335_WorkspaceGrantSources");
        await migrator.MigrateAsync();f.Db.ChangeTracker.Clear();Assert.Single(await f.Db.WorkspaceCollectionItems.ToArrayAsync());Assert.Single(await f.Db.WorkspaceContentGrants.ToArrayAsync());
        Assert.Empty(await f.Db.WorkspaceLegacyReviews.ToArrayAsync());Assert.Equal(4,await f.Db.Contents.CountAsync());Assert.Single(await f.Db.CrawlRuns.ToArrayAsync());
    }

    private static async Task Login(HttpClient client,string email){await Csrf(client);(await client.PostAsJsonAsync("/api/account/login",new LoginInput(email,"legacy-review-password-123"))).EnsureSuccessStatusCode();await Csrf(client);}
    private static async Task Csrf(HttpClient client){var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());}
}

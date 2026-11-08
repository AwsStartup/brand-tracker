using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class GraphReviewLabelsTests
{
    private const string Password="graph-label-tests-password-123";
    private static async Task<(BusinessUser User,Guid Brand)> Seed(ProblemDbContext db,string role="Member")
    {
        var user=await new AccountService(db,new(db,new())).Register(new(Guid.NewGuid()+"@example.test","Graph labels",Password),default,role);
        var brand=Guid.NewGuid();await new CrmService(db).SaveBrand(brand,user.Id,new("AWS"),default);
        db.Add(new Content{Id="yt:p",ExternalId="p",Source="youtube",Kind="Post",Title="Root",Body="PRIVATE ROOT BODY",ExpiresUtc=DateTime.UtcNow.AddHours(1)});
        db.AddRange(Enumerable.Range(0,61).Select(i=>new Content{Id="yt:c"+i,ExternalId="c"+i,Source="youtube",PostId="yt:p",ParentId="yt:p",Body="PRIVATE CUSTOMER BODY "+i,Author="Private author",ExpiresUtc=DateTime.UtcNow.AddHours(1)}));
        await db.SaveChangesAsync();await WorkspaceContentFixture.Grant(db,user.Id,"yt:p");WorkspaceContentAccess.Bind(db,await WorkspaceContentAccess.DefaultAsync(db,user.Id,default),user.Id);
        var comments=await db.Contents.AsNoTracking().Where(c=>c.Id=="yt:c0"||c.Id=="yt:c60").ToArrayAsync();
        await new FeedbackReviewService(db,new(db)).Save(user.Id,"yt:p",new(brand,"labels-seed",comments.Select(c=>new FeedbackChange(c.Id,0,ContentRevisions.Observation(c),"Include","Relevant",c.Id=="yt:c60"?"Mixed":"Unknown","Complaint","Hỗ trợ",["<img src=x onerror=alert(1)>"],"PRIVATE REVIEW NOTE")).ToArray()),default);
        return(user,brand);
    }
    private static async Task Csrf(HttpClient client)
    {
        var r=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",r.GetProperty("token").GetString());
    }
    private static async Task Login(HttpClient client,BusinessUser user)
    {
        await Csrf(client);(await client.PostAsJsonAsync("/api/account/login",new LoginInput(user.Email,Password))).EnsureSuccessStatusCode();await Csrf(client);
    }
    private static async Task<JsonElement> Labels(HttpClient client,Guid brand,string[] ids)
    {
        var r=await client.PostAsJsonAsync("/api/threads/yt:p/review/labels",new{brandId=brand,contentIds=ids});r.EnsureSuccessStatusCode();return await r.Content.ReadFromJsonAsync<JsonElement>();
    }

    [SqlFact]
    public async Task MemberReadsPersistedLabelsBeyondFirstPageWithoutReturningSourceOrPrivateNotes()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,brand)=await Seed(f.Db);
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});await Login(client,user);
        var data=await Labels(client,brand,Enumerable.Range(0,61).Select(i=>"yt:c"+i).ToArray());
        Assert.Equal(brand,data.GetProperty("brandId").GetGuid());Assert.Equal(61,data.GetProperty("rows").GetArrayLength());
        var rows=data.GetProperty("rows").EnumerateArray().ToDictionary(r=>r.GetProperty("id").GetString()!);
        Assert.Equal("Mixed",rows["yt:c60"].GetProperty("review").GetProperty("sentiment").GetString());
        Assert.Equal("Unknown",rows["yt:c0"].GetProperty("review").GetProperty("sentiment").GetString());
        Assert.Equal(JsonValueKind.Null,rows["yt:c1"].GetProperty("review").ValueKind);
        Assert.Equal(2,data.GetProperty("counts").GetProperty("fresh").GetInt32());Assert.Equal(59,data.GetProperty("counts").GetProperty("unreviewed").GetInt32());
        Assert.DoesNotContain("PRIVATE",data.GetRawText());Assert.Equal(2,await f.Db.Set<FeedbackAnnotation>().CountAsync());Assert.Single(await f.Db.Set<FeedbackReviewReceipt>().ToArrayAsync());Assert.Empty(await f.Db.Set<FeedbackReviewSnapshot>().ToArrayAsync());Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact]
    public async Task SourceChangesMarkOldLabelsStaleAndAnotherOwnedBrandHasNoInheritedLabels()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,brand)=await Seed(f.Db);
        await f.Db.Contents.Where(c=>c.Id=="yt:c60").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Body,"Changed original"));
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});await Login(client,user);
        var data=await Labels(client,brand,["yt:c0","yt:c1","yt:c60"]);Assert.Equal(1,data.GetProperty("counts").GetProperty("stale").GetInt32());Assert.Equal(1,data.GetProperty("counts").GetProperty("fresh").GetInt32());
        Assert.True(Assert.Single(data.GetProperty("rows").EnumerateArray(),r=>r.GetProperty("id").GetString()=="yt:c60").GetProperty("review").GetProperty("stale").GetBoolean());
        var other=Guid.NewGuid();await new CrmService(f.Db).SaveBrand(other,user.Id,new("FPT Software"),default);
        var otherData=await Labels(client,other,["yt:c0","yt:c60"]);Assert.Equal(0,otherData.GetProperty("counts").GetProperty("annotated").GetInt32());Assert.All(otherData.GetProperty("rows").EnumerateArray(),r=>Assert.Equal(JsonValueKind.Null,r.GetProperty("review").ValueKind));
    }

    [SqlFact]
    public async Task InvalidOrUnavailableSelectionsRejectWholeBatchAndRequireCsrf()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,brand)=await Seed(f.Db);
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.PostAsJsonAsync("/api/threads/yt:p/review/labels",new{brandId=brand,contentIds=new[]{"yt:c0"}})).StatusCode);
        await Login(client,user);
        foreach(var ids in new string[]?[]{null,[],["yt:c0","yt:c0"],[""],["bad\n"],Enumerable.Range(0,161).Select(i=>"yt:c"+i).ToArray()})
            Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/threads/yt:p/review/labels",new{brandId=brand,contentIds=ids})).StatusCode);
        foreach(var ids in new[]{new[]{"yt:c0","missing"},new[]{"yt:p"}})
            Assert.Equal(HttpStatusCode.NotFound,(await client.PostAsJsonAsync("/api/threads/yt:p/review/labels",new{brandId=brand,contentIds=ids})).StatusCode);
        await f.Db.Contents.Where(c=>c.Id=="yt:c60").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.ExpiresUtc,DateTime.UtcNow.AddSeconds(-1)));
        Assert.Equal(HttpStatusCode.NotFound,(await client.PostAsJsonAsync("/api/threads/yt:p/review/labels",new{brandId=brand,contentIds=new[]{"yt:c0","yt:c60"}})).StatusCode);
        await f.Db.WorkspaceContentGrants.Where(g=>g.ContentId=="yt:p").ExecuteUpdateAsync(p=>p.SetProperty(g=>g.Status,"Revoked").SetProperty(g=>g.RevokedUtc,DateTime.UtcNow));
        Assert.Equal(HttpStatusCode.NotFound,(await client.PostAsJsonAsync("/api/threads/yt:p/review/labels",new{brandId=brand,contentIds=new[]{"yt:c0"}})).StatusCode);
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/threads/yt:p/review/labels",new{brandId=brand,contentIds=new[]{"yt:c0"}})).StatusCode);
    }

    [Fact]
    public void LabelRouteAllowsOnlyTheExplicitMemberReadProjectionVerb()
    {
        Assert.True(BusinessAccess.MemberRoute("POST","/api/threads/yt:p/review/labels"));
        foreach(var method in new[]{"GET","PUT","DELETE"})Assert.False(BusinessAccess.MemberRoute(method,"/api/threads/yt:p/review/labels"));
        Assert.False(BusinessAccess.MemberRoute("POST","/api/threads/yt:p/review/labels/extra"));
    }

    [SqlFact]
    public async Task AdminCannotReadAnotherOwnersBrandEvenWithTheirOwnGrantToThePost()
    {
        await using var f=await SqlTestDb.CreateAsync();var(owner,brand)=await Seed(f.Db);
        var admin=await new AccountService(f.Db,new(f.Db,new())).Register(new(Guid.NewGuid()+"@example.test","Other admin",Password),default,"Admin");
        await WorkspaceContentFixture.Grant(f.Db,admin.Id,"yt:p");
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});await Login(client,admin);
        Assert.Equal(HttpStatusCode.NotFound,(await client.PostAsJsonAsync("/api/threads/yt:p/review/labels",new{brandId=brand,contentIds=new[]{"yt:c0"}})).StatusCode);
    }
}

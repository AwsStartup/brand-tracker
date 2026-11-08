using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class FeedbackSelectionApiTests
{
    private static async Task<(BusinessUser User,Guid Brand)> Seed(ProblemDbContext db)
    {
        var user=await new AccountService(db,new(db,new())).Register(new(Guid.NewGuid()+"@example.test","Selection","selected-evidence-password-123"),default,"Admin");
        var brand=Guid.NewGuid();await new CrmService(db).SaveBrand(brand,user.Id,new("AWS"),default);
        db.AddRange(IntelligenceTests.Rows());db.Add(new Content{Id="fixture:outside",Source="fixture",ExternalId="outside",PostId="fixture:p",ParentId="fixture:p",Body="Approved earlier but outside current selection",ExpiresUtc=DateTime.UtcNow.AddHours(1)});await db.SaveChangesAsync();
        await WorkspaceContentFixture.Grant(db,user.Id,"fixture:p");WorkspaceContentAccess.Bind(db,await WorkspaceContentAccess.DefaultAsync(db,user.Id,default),user.Id);
        var rows=await db.Contents.AsNoTracking().Where(c=>c.Kind=="Comment").ToArrayAsync();
        await new FeedbackReviewService(db,new(db)).Save(user.Id,"fixture:p",new(brand,"seed",rows.Select(c=>new FeedbackChange(c.Id,0,ContentRevisions.Observation(c),"Include","Relevant")).ToArray()),default);
        return(user,brand);
    }
    private static async Task Login(HttpClient client,string email)
    {
        await Csrf(client);(await client.PostAsJsonAsync("/api/account/login",new LoginInput(email,"selected-evidence-password-123"))).EnsureSuccessStatusCode();await Csrf(client);
    }
    private static async Task Csrf(HttpClient client)
    {
        var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());
    }

    [SqlFact]
    public async Task SelectedReadAndPreviewCannotSilentlyIncludeOtherApprovedComments()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,brand)=await Seed(f.Db);
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});await Login(client,user.Email);
        var read=await client.GetFromJsonAsync<JsonElement>("/api/threads/fixture:p/review?brandId="+brand+"&contentId=fixture:c");
        Assert.Equal(1,read.GetProperty("total").GetInt32());Assert.Equal("fixture:c",Assert.Single(read.GetProperty("rows").EnumerateArray()).GetProperty("id").GetString());
        var preview=await client.GetFromJsonAsync<JsonElement>("/api/threads/fixture:p/review/preview?brandId="+brand+"&contentId=fixture:c");
        Assert.Equal(1,preview.GetProperty("anchors").GetInt32());Assert.DoesNotContain(preview.GetProperty("items").EnumerateArray(),i=>i.GetProperty("contentId").GetString()=="fixture:outside");
        var response=await client.PostAsJsonAsync("/api/threads/fixture:p/review/snapshots",new{brandId=brand,previewHash=preview.GetProperty("hash").GetString(),approvedContextIds=new[]{"fixture:p"},anchorIds=new[]{"fixture:c"}});
        Assert.Equal(HttpStatusCode.OK,response.StatusCode);var saved=await response.Content.ReadFromJsonAsync<JsonElement>();
        var evidence=await ReviewSnapshots.Load(f.Db,saved.GetProperty("id").GetGuid(),default);Assert.Equal("fixture:c",Assert.Single(evidence.Anchors).Id);
    }

    [Fact]
    public void ExplicitInvalidSelectionNeverMeansAllComments()
    {
        Assert.Null(FeedbackSelection.Normalize(null));Assert.Equal(new[]{"a","b"},FeedbackSelection.Normalize(["b","a"]));
        foreach(var ids in new string[][]{[],[""],["a","a"],[new string('x',181)],["a\n"],Enumerable.Range(0,161).Select(i=>"c"+i).ToArray()})
            Assert.Throws<ArgumentException>(()=>FeedbackSelection.Normalize(ids));
        Assert.Equal(160,FeedbackSelection.Normalize(Enumerable.Range(0,160).Select(i=>"c"+i).ToArray())!.Length);
    }

    [SqlFact]
    public async Task InvalidQueriesForeignContentAndPreviewScopeSwapsAreRejected()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,brand)=await Seed(f.Db);
        await using var factory=new ApiTestFactory(f.Db.Database.GetConnectionString()!);using var client=factory.CreateClient(new(){BaseAddress=new("https://localhost")});await Login(client,user.Email);
        foreach(var suffix in new[]{"review","review/preview"}){
            Assert.Equal(HttpStatusCode.BadRequest,(await client.GetAsync("/api/threads/fixture:p/"+suffix+"?brandId="+brand+"&contentId=")).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest,(await client.GetAsync("/api/threads/fixture:p/"+suffix+"?brandId="+brand+"&contentId=fixture:c&contentId=fixture:c")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound,(await client.GetAsync("/api/threads/fixture:p/"+suffix+"?brandId="+brand+"&contentId=fixture:c&contentId=foreign:missing")).StatusCode);
        }
        var preview=await client.GetFromJsonAsync<JsonElement>("/api/threads/fixture:p/review/preview?brandId="+brand+"&contentId=fixture:c");
        foreach(var anchorIds in new string[]?[]{["fixture:outside"],null}){
            var result=await client.PostAsJsonAsync("/api/threads/fixture:p/review/snapshots",new{brandId=brand,previewHash=preview.GetProperty("hash").GetString(),approvedContextIds=new[]{"fixture:p"},anchorIds});
            Assert.Equal(HttpStatusCode.Conflict,result.StatusCode);
        }
        Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/threads/fixture:p/review/snapshots",new{brandId=brand,previewHash=preview.GetProperty("hash").GetString(),approvedContextIds=new[]{"fixture:p"},anchorIds=Array.Empty<string>()})).StatusCode);
        var legacy=await client.GetFromJsonAsync<JsonElement>("/api/threads/fixture:p/review?brandId="+brand);Assert.Equal(2,legacy.GetProperty("total").GetInt32());
        Assert.Empty(await f.Db.Set<FeedbackReviewSnapshot>().ToArrayAsync());Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact]
    public async Task SelectedReplyKeepsOtherApprovedParentAsContextOnlyAndUndecidedCannotBeAnAnchor()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,brand)=await Seed(f.Db);
        var reply=new Content{Id="fixture:reply",ExternalId="reply",Source="fixture",PostId="fixture:p",ParentId="fixture:c",Body="A selected reply",ExpiresUtc=DateTime.UtcNow.AddHours(1)};f.Db.Add(reply);await f.Db.SaveChangesAsync();
        var service=new FeedbackReviewService(f.Db,new(f.Db));
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>service.Preview(user.Id,"fixture:p",brand,default,[reply.Id]))).Status);
        await service.Save(user.Id,"fixture:p",new(brand,"approve-reply",[new(reply.Id,0,ContentRevisions.Observation(reply),"Include","Relevant")]),default);
        var preview=await service.Preview(user.Id,"fixture:p",brand,default,[reply.Id]);
        Assert.Equal(reply.Id,Assert.Single(preview.Items,i=>!i.ContextOnly).ContentId);Assert.Contains(preview.Items,i=>i.ContentId=="fixture:c"&&i.ContextOnly);Assert.DoesNotContain(preview.Items,i=>i.ContentId=="fixture:outside");
        var result=JsonSerializer.SerializeToElement(await service.Snapshot(user.Id,"fixture:p",new(brand,preview.Hash,preview.Items.Where(i=>i.ContextOnly).Select(i=>i.ContentId).ToArray(),[reply.Id]),default),Intelligence.Json);
        var evidence=await ReviewSnapshots.Load(f.Db,result.GetProperty("id").GetGuid(),default);Assert.Equal(reply.Id,Assert.Single(evidence.Anchors).Id);Assert.Equal("fixture:c",Assert.Single(evidence.Context).Id);
        await f.Db.WorkspaceContentGrants.Where(g=>g.WorkspaceId==f.Db.ContentWorkspaceId).ExecuteUpdateAsync(p=>p.SetProperty(g=>g.Status,"Revoked").SetProperty(g=>g.RevokedUtc,DateTime.UtcNow));
        Assert.Equal(404,(await Assert.ThrowsAsync<BusinessException>(()=>service.Read(user.Id,"fixture:p",brand,0,default,[reply.Id]))).Status);
    }
}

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

public class ResearchTopicTests
{
    private static ResearchTopicService Service(ProblemDbContext db) => new(db,new(db,new(db,new ResearchAnswerTests.FakeResearch(),new(db,IntelligenceTests.Options(false),new TestIntelligenceModel()))));
    private static TopicInput Input(int revision=0,string name="Cửa hàng nhỏ") => new(name,"Cửa hàng nhỏ gặp khó khăn gì?","feedback","Cửa hàng",revision);
    [SqlFact] public async Task TopicsArePrivateIdempotentAndRevisionProtected()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=new BusinessUser{Email="a@example.test"};var b=new BusinessUser{Email="b@example.test"};f.Db.AddRange(a,b);await f.Db.SaveChangesAsync();
        var service=Service(f.Db);var id=Guid.NewGuid();var first=await service.Save(id,a.Id,Input(),default);
        var replay=await service.Save(id,a.Id,Input(),default);Assert.Equal(first,replay);Assert.Single(await service.List(a.Id,default));Assert.Empty(await service.List(b.Id,default));
        Assert.Equal(404,(await Assert.ThrowsAsync<BusinessException>(()=>service.Read(id,b.Id,default))).Status);
        Assert.Equal(404,(await Assert.ThrowsAsync<BusinessException>(()=>service.Save(id,b.Id,Input(),default))).Status);
        var changed=await service.Save(id,a.Id,Input(1,"Chủ đề mới"),default);Assert.Equal(2,changed.Revision);
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>service.Save(id,a.Id,Input(1,"Ghi đè cũ"),default))).Status);
        Assert.Equal(changed,await service.Save(id,a.Id,Input(1,"Chủ đề mới"),default));
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());Assert.Empty(await f.Db.ResearchAnswerRuns.ToArrayAsync());
    }
    [SqlFact] public async Task LimitsAndValidationDoNotCreatePartialTopics()
    {
        await using var f=await SqlTestDb.CreateAsync();var user=new BusinessUser{Email="limit@example.test"};f.Db.Add(user);await f.Db.SaveChangesAsync();var service=Service(f.Db);
        await Assert.ThrowsAsync<ArgumentException>(()=>service.Save(Guid.NewGuid(),user.Id,Input() with {Mode="invalid"},default));
        await Assert.ThrowsAsync<ArgumentException>(()=>service.Save(Guid.NewGuid(),user.Id,Input() with {Name="\n"},default));
        await Assert.ThrowsAsync<ArgumentException>(()=>service.Save(Guid.NewGuid(),user.Id,Input() with {Question=new string('x',501)},default));
        await Assert.ThrowsAsync<ArgumentException>(()=>service.Save(Guid.NewGuid(),user.Id,Input() with {Focus=new string('x',121)},default));
        for(var i=0;i<30;i++)f.Db.Add(new ResearchTopic{Id=Guid.NewGuid(),UserId=user.Id,Name="Topic",Question="Question"});await f.Db.SaveChangesAsync();
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>service.Save(Guid.NewGuid(),user.Id,Input(),default))).Status);Assert.Equal(30,await f.Db.Set<ResearchTopic>().CountAsync());
    }
    [SqlFact] public async Task ForeignAndUnavailableAnswersCannotBeAttached()
    {
        await using var f=await SqlTestDb.CreateAsync();var a=new BusinessUser{Email="own@example.test"};var b=new BusinessUser{Email="foreign@example.test"};f.Db.AddRange(a,b);await f.Db.SaveChangesAsync();
        var service=Service(f.Db);var topic=await service.Save(Guid.NewGuid(),a.Id,Input(),default);
        var foreign=new ResearchAnswerRun{OwnerKey=b.Id.ToString("N"),RequestKey="foreign",State="Complete"};var stale=new ResearchAnswerRun{OwnerKey=a.Id.ToString("N"),RequestKey="stale",State="Stale"};f.Db.AddRange(foreign,stale);await f.Db.SaveChangesAsync();
        Assert.Equal(404,(await Assert.ThrowsAsync<BusinessException>(()=>service.Attach(topic.Id,a.Id,foreign.Id,default))).Status);
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>service.Attach(topic.Id,a.Id,stale.Id,default))).Status);
        Assert.Empty(await f.Db.Set<ResearchTopicAnswer>().ToArrayAsync());
    }
    [SqlFact] public async Task AttachingCacheCanonicalizesWithoutCallingAiOrCharging()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var user=new BusinessUser{Email="answer@example.test"};db.Add(user);await db.SaveChangesAsync();
        var run=new ResearchAnswerRun{OwnerKey=user.Id.ToString("N"),RequestKey="root",State="Complete"};
        var answer=ResearchAnswers.ScopeAnswer(ResearchPlanning.Plan(new ResearchQuestion("ý tưởng"))) with {Id=run.Id};
        run.AnswerJson=JsonSerializer.Serialize(answer,Intelligence.Json);db.Add(run);
        var cache=new ResearchAnswerRun{OwnerKey=user.Id.ToString("N"),RequestKey="cache",State="Complete",CachedFromId=run.Id,AnswerJson=run.AnswerJson};db.Add(cache);await db.SaveChangesAsync();
        var service=Service(db);var topic=await service.Save(Guid.NewGuid(),user.Id,Input(),default);
        await service.Attach(topic.Id,user.Id,cache.Id,default);await service.Attach(topic.Id,user.Id,run.Id,default);
        var link=Assert.Single(await db.Set<ResearchTopicAnswer>().ToArrayAsync());Assert.Equal(run.Id,link.RunId);
        var data=JsonSerializer.SerializeToElement(await service.Read(topic.Id,user.Id,default),Intelligence.Json);Assert.Single(data.GetProperty("entries").EnumerateArray());
        Assert.Equal(1,(await service.List(user.Id,default))[0].SavedAnswers);Assert.Empty(await db.BusinessUsage.ToArrayAsync());Assert.Empty(await db.Set<ProviderCall>().ToArrayAsync());
    }
    [SqlFact] public async Task MemberApiRequiresSessionAndCsrfAndUsesNoStore()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;
        await using var factory=new ApiTestFactory(db.Database.GetConnectionString()!).WithWebHostBuilder(b=>{
            b.UseEnvironment("Development");b.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{
                ["ConnectionStrings:TopProblem"]=db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            b.ConfigureServices(s=>{s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(db.Database.GetConnectionString()));s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true});});
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new("http://localhost")});const string path="/api/account/research-topics";
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync(path)).StatusCode);await Csrf(client);
        (await client.PostAsJsonAsync("/api/account/register",new RegisterInput("topic@example.test","Tester","password-for-tests-123"))).EnsureSuccessStatusCode();await Csrf(client);
        var id=Guid.NewGuid();(await client.PutAsJsonAsync(path+"/"+id,Input())).EnsureSuccessStatusCode();
        var response=await client.GetAsync(path);response.EnsureSuccessStatusCode();Assert.True(response.Headers.CacheControl!.NoStore);
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");Assert.Equal(HttpStatusCode.BadRequest,(await client.PutAsJsonAsync(path+"/"+id,Input(1,"Change"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await client.GetAsync(path+"/"+Guid.NewGuid())).StatusCode);
        Assert.Empty(await db.BusinessUsage.ToArrayAsync());Assert.Single(await db.Set<ResearchTopic>().ToArrayAsync());
    }
    private static async Task Csrf(HttpClient client){var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Remove("X-CSRF-Token");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());}
}

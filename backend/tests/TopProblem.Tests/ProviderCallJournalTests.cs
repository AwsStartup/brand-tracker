using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Tests;

public class ProviderCallJournalTests
{
    private static readonly ExtractionObserver Observer=new(_=>Task.CompletedTask,(_,_,_)=>Task.CompletedTask);
    private static ResearchCostOptions Rates()=>new(){Rates=[new(){Provider="OpenAI",Model="test",Version="fixture-v1",EffectiveUtc=DateTime.UtcNow.AddDays(-1),InputVndPerMillion=1000000,OutputVndPerMillion=2000000}]};
    private static IntelligenceOptions Options(bool embedding=false){var o=IntelligenceTests.Options(embedding);o.Extraction.Model="test";o.Embedding.Model="test";return o;}
    private static string Selection(string status="completed")=>JsonSerializer.Serialize(new{status,id="resp_safe",model="test-2026",output=new[]{new{type="message",content=new[]{new{type="output_text",text="{\"ids\":[]}"}}}},usage=new{input_tokens=100,output_tokens=20,input_tokens_details=new{cached_tokens=30},output_tokens_details=new{reasoning_tokens=5},total_tokens=120}});
    private static string Embedding()=>"""{"model":"test","data":[{"embedding":[1,0]}],"usage":{"prompt_tokens":8,"total_tokens":8}}""";
    [Theory][InlineData("completed")][InlineData("incomplete")]
    public async Task RecordsUsageBeforeContentValidationWithoutRetainingPayload(string state){
        var journal=new MemoryJournal();var handler=new Handler(()=>new(HttpStatusCode.OK){Content=new StringContent(Selection(state))});var provider=new AiProvider(new(handler),Options());
        using(var scope=new ProviderCallScope(Guid.NewGuid(),journal)){
            if(state=="completed")Assert.Empty(await provider.SelectAsync(new("private question"),[new("p","private title","private comment","reddit",null)],Observer,default));
            else await Assert.ThrowsAsync<AnalysisException>(()=>provider.SelectAsync(new("private question"),[],Observer,default));
        }
        var call=Assert.Single(journal.Rows.Values);Assert.Equal("ResponseReceived",call.Result!.State);Assert.Equal(state,call.Result.ProviderState);
        Assert.Equal(100,call.Result.InputTokens);Assert.Equal(30,call.Result.CachedInputTokens);Assert.Equal(20,call.Result.OutputTokens);Assert.Equal(5,call.Result.ReasoningTokens);
        Assert.Equal("req_safe",call.Result.RequestId);Assert.Equal("research_selection",call.Operation);Assert.Equal(1,handler.Calls);
        var json=JsonSerializer.Serialize(call);Assert.DoesNotContain("private",json);Assert.DoesNotContain("ids",json);Assert.Null(ProviderCallScope.Current);
    }
    [Theory][InlineData("http")][InlineData("transport")][InlineData("json")][InlineData("timeout")]
    public async Task FailedCallsRemainUnknownAndNeverRetry(string mode){
        var journal=new MemoryJournal();var handler=new Handler(()=>mode switch{"http"=>new(HttpStatusCode.TooManyRequests){Content=new StringContent("secret body")},"json"=>new(HttpStatusCode.OK){Content=new StringContent("not json secret")},"timeout"=>throw new OperationCanceledException(),_=>throw new HttpRequestException("secret key must not persist")});
        using var scope=new ProviderCallScope(Guid.NewGuid(),journal);
        await Assert.ThrowsAsync<AnalysisException>(()=>new AiProvider(new(handler),Options()).SelectAsync(new("q"),[],Observer,default));
        var call=Assert.Single(journal.Rows.Values);Assert.Equal(mode=="http"?"HttpRejected":mode=="json"?"InvalidResponse":"TransportUnknown",call.Result!.State);
        Assert.Null(call.Result.InputTokens);Assert.Equal(1,handler.Calls);Assert.DoesNotContain("secret",JsonSerializer.Serialize(call));
    }
    [Fact] public async Task EmbeddingCacheAndConcurrentScopesHaveCorrectOwners(){
        var journal=new MemoryJournal();var handler=new Handler(()=>new(HttpStatusCode.OK){Content=new StringContent(Embedding())});var options=Options(true);
        using var cache=new CachedQueryEmbeddingProvider(new AiProvider(new(handler),options),options);var first=Guid.NewGuid();var second=Guid.NewGuid();
        async Task<float[]> Read(Guid owner){using var scope=new ProviderCallScope(owner,journal);return await cache.EmbedAsync("same private query",true,default);}
        await Task.WhenAll(Read(first),Read(second));Assert.Equal(1,handler.Calls);Assert.Equal(2,journal.Rows.Count);
        Assert.Equal(new[]{first,second}.Order(),journal.Rows.Values.Select(r=>r.Run).Order());
        Assert.Single(journal.Rows.Values,r=>r.Result!.State=="CacheHit");Assert.Single(journal.Rows.Values,r=>r.Result!.InputTokens==8);
        Assert.Null(ProviderCallScope.Current);Assert.DoesNotContain("private query",JsonSerializer.Serialize(journal.Rows.Values));
    }
    [Fact] public void UsageParsingAndPricingDoNotDoubleCountReasoningOrInventMissingData(){
        using var open=JsonDocument.Parse(Selection());var usage=ProviderUsage.Read(open.RootElement,"OpenAI",false,5,200,"bad header\nvalue");Assert.Null(usage.RequestId);
        var call=new ProviderCall{Provider="OpenAI",Kind="Generation",State="ResponseReceived",InputTokens=100,OutputTokens=20,ReasoningTokens=5,InputVndPerMillion=1000000,OutputVndPerMillion=2000000};
        Assert.Equal(140,ProviderCallCosts.Estimate(call));
        using var gemini=JsonDocument.Parse("""{"modelVersion":"gemini-test","responseId":"safe_id","candidates":[{"finishReason":"MAX_TOKENS"}],"usageMetadata":{"promptTokenCount":100,"candidatesTokenCount":20,"thoughtsTokenCount":5,"totalTokenCount":125}}""");
        var g=ProviderUsage.Read(gemini.RootElement,"Gemini",false,7,200,null);Assert.Equal(5,g.ReasoningTokens);Assert.Equal("MAX_TOKENS",g.ProviderState);
        call.Provider="Gemini";call.TotalTokens=g.TotalTokens;Assert.Equal(150,ProviderCallCosts.Estimate(call));call.TotalTokens=null;Assert.Null(ProviderCallCosts.Estimate(call));
        using var missing=JsonDocument.Parse("""{"usage":null} """);Assert.Null(ProviderUsage.Read(missing.RootElement,"OpenAI",true,1,200,null).InputTokens);
        using var invalid=JsonDocument.Parse("""{"usage":{"input_tokens":-1,"output_tokens":"not a number"}}""");Assert.Null(ProviderUsage.Read(invalid.RootElement,"OpenAI",false,1,200,null).InputTokens);
    }
    [Fact] public async Task JournalFailureBeforeSendingDoesNotContactProvider(){
        var journal=new MemoryJournal{FailStart=true};var handler=new Handler(()=>throw new Exception("must not send"));
        using var scope=new ProviderCallScope(Guid.NewGuid(),journal);
        var error=await Assert.ThrowsAsync<AnalysisException>(()=>new AiProvider(new(handler),Options(true)).EmbedAsync("x",true,default));Assert.Equal("UsageJournalUnavailable",error.Message);Assert.Equal(0,handler.Calls);
    }
    [SqlFact] public async Task SqlJournalSurvivesReplayAndPreservesStartWhenCompletionFails(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var services=new ServiceCollection().AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(db.Database.GetConnectionString()));
        await using var root=services.BuildServiceProvider();var rates=Rates();var journal=new ProviderCallJournal(root.GetRequiredService<IServiceScopeFactory>(),rates,NullLogger<ProviderCallJournal>.Instance);
        var post="reddit-archive:t3_journal";db.Contents.Add(new(){Id=post,PostId=post,ExternalId="t3_journal",Source="reddit-archive",Kind="Post",Title="Cửa hàng nhập đơn",Body="Khó khăn nhập đơn",ExpiresUtc=DateTime.MaxValue});await db.SaveChangesAsync();
        var handler=new Handler(()=>new(HttpStatusCode.OK){Content=new StringContent(Selection())});var options=Options();var provider=new AiProvider(new(handler),options);
        var answers=new ResearchAnswers(db,provider,new(db,options,new TestIntelligenceModel()));var service=new ResearchAnswerService(db,answers,new(db,new()),options,researchCosts:rates,journal:journal);
        var question=new ResearchQuestion("Khó khăn khi nhập đơn cho cửa hàng nhỏ?",Focus:"Cửa hàng nhỏ");
        var answer=await service.Answer(new(question,"first"),null,true,default);var replay=await service.Answer(new(question,"second"),null,true,default);
        Assert.True(replay.Replayed);Assert.Equal(1,handler.Calls);var row=await db.Set<ProviderCall>().AsNoTracking().SingleAsync();Assert.Equal(answer.Id,row.RunId);Assert.Equal("fixture-v1",row.RateVersion);Assert.Equal(140,ProviderCallCosts.Estimate(row));
        rates.Rates[0].InputVndPerMillion=9000000;Assert.Equal(140,ProviderCallCosts.Estimate(await db.Set<ProviderCall>().AsNoTracking().SingleAsync()));
        var pending=await journal.StartAsync(answer.Id!.Value,"OpenAI","test","embedding","Embedding",default);
        await journal.FinishAsync(pending,new("ResponseReceived",1,RequestId:new string('x',200)));
        Assert.Equal("Started",(await db.Set<ProviderCall>().AsNoTracking().SingleAsync(c=>c.Id==pending)).State);
        await journal.FinishAsync(pending,new("CacheHit",0));await journal.FinishAsync(pending,new("InvalidResponse",0));
        Assert.Equal("CacheHit",(await db.Set<ProviderCall>().AsNoTracking().SingleAsync(c=>c.Id==pending)).State);
    }
    [SqlFact] public async Task LedgerApiIsAdminOnlyPagedAndDoesNotReturnQuestionsOrBodies(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var run=new ResearchAnswerRun{OwnerKey="local-workspace",RequestKey="fixture",QuestionJson="private question must not leak"};db.Add(run);
        for(var i=0;i<27;i++)db.Add(new ProviderCall{RunId=run.Id,Provider="OpenAI",Model="test",Kind="Generation",StartedUtc=DateTime.UtcNow.AddSeconds(-i)});await db.SaveChangesAsync();
        await using var factory=new ApiTestFactory(db.Database.GetConnectionString()!).WithWebHostBuilder(b=>{
            b.UseEnvironment("Development");b.ConfigureAppConfiguration((_,c)=>c.AddInMemoryCollection(new Dictionary<string,string?>{["ConnectionStrings:TopProblem"]=db.Database.GetConnectionString(),["Jobs:Enabled"]="false",["Database:AutoMigrate"]="false",["Logging:LogLevel:Default"]="Warning"}));
            b.ConfigureServices(s=>{s.RemoveAll<DbContextOptions<ProblemDbContext>>();s.RemoveAll<ProblemDbContext>();s.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();s.AddDbContext<ProblemDbContext>(o=>o.UseSqlServer(db.Database.GetConnectionString()));s.RemoveAll<BusinessOptions>();s.AddSingleton(new BusinessOptions{Enabled=true});});
        });
        using var client=factory.CreateClient(new(){HandleCookies=true,BaseAddress=new("http://localhost")});const string url="/api/admin/business/provider-calls";
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync(url)).StatusCode);
        var token=await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");client.DefaultRequestHeaders.Add("X-CSRF-Token",token.GetProperty("token").GetString());
        (await client.PostAsJsonAsync("/api/account/register",new RegisterInput("journal@example.test","Journal user","password-for-tests-123"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync(url)).StatusCode);await db.BusinessUsers.ExecuteUpdateAsync(p=>p.SetProperty(u=>u.Role,"Admin"));
        var response=await client.GetAsync(url);response.EnsureSuccessStatusCode();Assert.True(response.Headers.CacheControl!.NoStore);var text=await response.Content.ReadAsStringAsync();Assert.DoesNotContain("private question",text);
        var json=JsonSerializer.Deserialize<JsonElement>(text);Assert.Equal(25,json.GetProperty("items").GetArrayLength());Assert.Equal(25,json.GetProperty("nextOffset").GetInt32());
        var second=await client.GetFromJsonAsync<JsonElement>(url+"?offset=25");Assert.Equal(2,second.GetProperty("items").GetArrayLength());Assert.Equal(JsonValueKind.Null,second.GetProperty("nextOffset").ValueKind);
        var empty=await client.GetFromJsonAsync<JsonElement>(url+"?kind=Embedding");Assert.Equal(0,empty.GetProperty("total").GetInt32());
        Assert.Equal(HttpStatusCode.BadRequest,(await client.GetAsync(url+"?offset=-1")).StatusCode);Assert.Equal(HttpStatusCode.BadRequest,(await client.GetAsync(url+"?kind=bad")).StatusCode);
    }
    private sealed class Handler(Func<HttpResponseMessage> response):HttpMessageHandler{
        public int Calls;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct){Interlocked.Increment(ref Calls);var result=response();result.Headers.Add("x-request-id","req_safe");return Task.FromResult(result);}
    }
    private sealed class MemoryJournal:IProviderCallJournal{
        public sealed record Entry(Guid Run,string Provider,string Model,string Operation,string Kind){public ProviderCallResult? Result{get;set;}}
        public ConcurrentDictionary<Guid,Entry> Rows=new();public bool FailStart;
        public Task<Guid> StartAsync(Guid runId,string provider,string model,string operation,string kind,CancellationToken ct){if(FailStart)throw new AnalysisException("UsageJournalUnavailable");var id=Guid.NewGuid();Rows[id]=new(runId,provider,model,operation,kind);return Task.FromResult(id);}
        public Task FinishAsync(Guid id,ProviderCallResult result){Rows[id].Result=result;return Task.CompletedTask;}
    }
}

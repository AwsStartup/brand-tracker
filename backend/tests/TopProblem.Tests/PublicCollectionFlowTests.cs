using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class PublicCollectionFlowTests
{
    private const string Video="3XFODda6YXo", TikTok="1234567890123456789";
    private static LiveResearchRequest Request(string? mode=null)=>new("AWS có vấn đề gì?",["tiktok","youtube"],Guid.NewGuid().ToString(),Focus:"AWS",CollectionMode:mode);
    private static (LiveResearchService Service,LiveResearchJob Job) Setup(ProblemDbContext db, ISocialSearch search, int parallel=2)
    {
        var intelligence=IntelligenceTests.Options(false);var business=new BusinessService(db,new(){FreeSearchLimit=10});
        var answers=new ResearchAnswers(db,new NeverAi(),new(db,intelligence,new TestIntelligenceModel()));
        return (new(db,business,new LiveResearchTests.FakeJobs(),new(),new(),new(),answers),
            new(db,search,new(db,new(db),[new Source("youtube"),new Source("tiktok")],NullLogger<SourceCollector>.Instance),
                new(db,new(db),new PageClient(),NullLogger<ThreadCollector>.Instance),new(),new(),new(db,answers,business,intelligence),business,new(){MaxParallelSources=parallel}));
    }
    private static async Task<Guid> User(ProblemDbContext db)
    {var user=new BusinessUser{Email=Guid.NewGuid()+"@example.test",Name="Public crawl fixture"};db.BusinessUsers.Add(user);WorkspaceProvisioning.AddDefault(db,user);await db.SaveChangesAsync();return user.Id;}
    [Fact] public void UrlAndPublicModesFailBeforeNetworkOnInvalidScope()
    {
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request("urls")));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request("urls") with{SeedUrls=["https://youtube.com/watch?v="+Video]}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request("public-web") with{TimeRanges=new(){["youtube"]="week"}}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request("unknown")));
        var tooMany=Enumerable.Range(0,6).Select(i=>$"https://youtu.be/video00000{i}").ToArray();
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request("urls") with{Platforms=["youtube"],SeedUrls=tooMany}));
        Assert.DoesNotContain("collectionMode",JsonSerializer.Serialize(LiveResearchService.Validate(Request()),Intelligence.Json));
    }
    [SqlFact] public async Task UrlOnlySkipsDiscoveryAndPersistsBothSourcesWithoutAi()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var user=await User(db);var search=new Search{FailOnNative=true};var setup=Setup(db,search);
        var run=await setup.Service.Submit(Request("urls") with{SeedUrls=["https://youtube.com/watch?v="+Video,"https://youtu.be/"+Video,
            "https://youtu.be/jNQXAC9IVRw","https://www.tiktok.com/@fixture/video/"+TikTok]},user,false,default);
        await setup.Job.RunAsync(run.Id,default);await db.Entry(run).ReloadAsync();
        Assert.Equal("Complete",run.State);Assert.Equal(0,search.NativeCalls);Assert.Equal(0,search.PublicCalls);Assert.Equal(3,await db.Contents.CountAsync(c=>c.Kind=="Post"));
        var result=JsonSerializer.SerializeToElement(await setup.Service.Read(run.Id,user,default),Intelligence.Json);
        Assert.Equal("urls",result.GetProperty("collectionMode").GetString());
        var youtube=Assert.Single(result.GetProperty("progress").EnumerateArray(),p=>p.GetProperty("source").GetString()=="youtube");
        Assert.Equal(2,youtube.GetProperty("found").GetInt32());Assert.Equal(2,youtube.GetProperty("collected").GetInt32());
        Assert.Null(run.AnswerRunId);
    }
    [SqlFact] public async Task PublicDiscoveryNeverOpensNativeSearch()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var user=await User(db);var search=new Search{FailOnNative=true};var setup=Setup(db,search);
        var run=await setup.Service.Submit(Request("public-web"),user,false,default);await setup.Job.RunAsync(run.Id,default);await db.Entry(run).ReloadAsync();
        Assert.Equal("Complete",run.State);Assert.Equal(0,search.NativeCalls);Assert.Equal(2,search.PublicCalls);
    }
    [SqlFact] public async Task DiscoveryOverlapsDistinctSourcesAndSqlCollectionRemainsValid()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var user=await User(db);var search=new Search{WaitForPeer=true};var setup=Setup(db,search);
        var run=await setup.Service.Submit(Request(),user,false,default);await setup.Job.RunAsync(run.Id,default);await db.Entry(run).ReloadAsync();
        Assert.Equal("Complete",run.State);Assert.Equal(2,search.Peak);Assert.Equal(2,await db.CrawlRuns.CountAsync());
    }
    [SqlFact] public async Task OneSourceSearchBudgetCannotStopTheOtherPlatform()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var user=await User(db);var search=new Search{BudgetFailure=true};var setup=Setup(db,search);
        var run=await setup.Service.Submit(Request(),user,false,default);await setup.Job.RunAsync(run.Id,default);await db.Entry(run).ReloadAsync();
        Assert.Equal("Partial",run.State);Assert.Contains("SearchRequestBudget",run.ProgressJson);Assert.Contains("youtube:v_"+Video,run.PostIdsJson);
    }
    [SqlFact] public async Task UrlModeKeepsApprovedIdentityAndCapturedUrlsAfterProfileChanges()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var user=await User(db);var brand=Guid.NewGuid();
        await new CrmService(db).SaveBrand(brand,user,new("AWS"),default);
        var profiles=new BrandIdentityService(db,new(),new(),new());await profiles.Save(brand,user,new(BrandIdentityRulesTests.Aws()),default);
        var search=new Search{FailOnNative=true};var setup=Setup(db,search);
        var request=Request("urls") with{Platforms=["youtube"],Focus=null,Identity=new(brand,1,0),SeedUrls=["https://youtube.com/watch?v="+Video]};
        var run=await setup.Service.Submit(request,user,false,default);
        await profiles.Save(brand,user,new(BrandIdentityRulesTests.Aws() with{ReviewStatus="Draft"},1),default);
        await setup.Job.RunAsync(run.Id,default);await db.Entry(run).ReloadAsync();
        Assert.Equal("Complete",run.State);Assert.Equal(0,search.NativeCalls);Assert.Contains(Video,run.PostIdsJson);
        Assert.Contains("urls",run.RequestJson);Assert.Single(await db.Set<BrandCollectionSnapshot>().ToArrayAsync());
    }
    private sealed class Search:ISocialSearch,IPublicSocialSearch
    {
        public bool FailOnNative,WaitForPeer,BudgetFailure;public int NativeCalls,PublicCalls,Peak;private int active;
        private readonly TaskCompletionSource peer=new(TaskCreationOptions.RunContinuationsAsynchronously);
        public bool CanSearch(string source)=>true;
        public async Task<SocialSearchResult> SearchAsync(string source,string q,int limit,CancellationToken ct,string sort="relevance",string timeRange="all")
        {
            Interlocked.Increment(ref NativeCalls);if(FailOnNative)throw new InvalidOperationException("Native discovery must not run");
            if(BudgetFailure&&source=="tiktok")throw new BudgetExceededException();
            var count=Interlocked.Increment(ref active);Peak=Math.Max(Peak,count);if(count==2)peer.TrySetResult();
            try{if(WaitForPeer)await peer.Task.WaitAsync(TimeSpan.FromSeconds(5),ct);return Found(source);}finally{Interlocked.Decrement(ref active);}
        }
        public Task<SocialSearchResult> SearchPublicAsync(string source,string q,int limit,CancellationToken ct){Interlocked.Increment(ref PublicCalls);return Task.FromResult(Found(source));}
        private static SocialSearchResult Found(string source)=>new([source=="youtube"?"https://youtube.com/watch?v="+Video:"https://www.tiktok.com/@fixture/video/"+TikTok]);
    }
    private sealed class Source(string name):IConversationSource
    {
        public string Name=>name;
        public async Task<SourcePage> FetchAsync(string id,string? cursor,RequestBudget budget,CancellationToken ct)
        {await budget.TakeAsync(ct);var key=SourceIds.PostKey(Name,id);return new([new(){Id=key,PostId=key,ExternalId="v_"+id,Source=Name,Kind="Post",Body="Phản hồi AWS",ExpiresUtc=DateTime.UtcNow.AddHours(1)}],null);}
    }
    private sealed class NeverAi:IResearchSynthesizer
    {
        public Task<string[]> SelectAsync(ResearchQuestion q,ResearchCatalogItem[] c,ExtractionObserver o,CancellationToken ct)=>throw new InvalidOperationException("No AI allowed");
        public Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q,ResearchSource[] s,ExtractionObserver o,CancellationToken ct)=>throw new InvalidOperationException("No AI allowed");
        public Task<ResearchVerification> VerifyAsync(ResearchQuestion q,ResearchSource[] s,ResearchDraft d,ExtractionObserver o,CancellationToken ct)=>throw new InvalidOperationException("No AI allowed");
    }
}

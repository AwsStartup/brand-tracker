using System.Text.Json;
using Hangfire;
using Hangfire.Common;
using Hangfire.States;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;
public class LiveResearchTests
{
    private const string Video="abcdefghijk";
    private static LiveResearchRequest Request(string key="request",bool ai=false)=>new("Khó khăn thanh toán FPT?",["youtube"],key,ai,Focus:"FPT Internet");
    private static JsonElement Json(object value)=>JsonSerializer.SerializeToElement(value,Intelligence.Json);
    private static (LiveResearchService Service,LiveResearchJob Job,FakeJobs Jobs,SpyModel Model) Setup(ProblemDbContext db,FakeSearch search,int quota=5,IConversationSource? source=null){
        var jobs=new FakeJobs();var model=new SpyModel();var options=IntelligenceTests.Options(false);var business=new BusinessService(db,new(){FreeSearchLimit=quota});
        var answers=new ResearchAnswers(db,model,new(db,options,new TestIntelligenceModel()));var synthesis=new ResearchAnswerService(db,answers,business,options);
        var collector=new SourceCollector(db,new(db),[source??new FakeSource()],NullLogger<SourceCollector>.Instance);
        var reddit=new ThreadCollector(db,new(db),new PageClient(),NullLogger<ThreadCollector>.Instance);
        return(new(db,business,jobs,new(),new(),new(),answers),new(db,search,collector,reddit,new(),new(),synthesis,business),jobs,model);
    }
    private static async Task<Guid> User(ProblemDbContext db){var u=new BusinessUser{Email=Guid.NewGuid()+"@example.test",Name="Test"};db.BusinessUsers.Add(u);WorkspaceProvisioning.AddDefault(db,u);await db.SaveChangesAsync();return u.Id;}
    [Fact] public void NativeScopeRejectsWebSourcesAndCrossPlatformSeeds(){
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request() with{Platforms=["brave"]}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request() with{PostsPerPlatform=6}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request() with{SearchLimit=21}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request() with{SearchQuery=new string('x',651)}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request() with{SeedUrls=["http://127.0.0.1/"]}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request() with{SeedUrls=["https://www.facebook.com/123"]}));
        Assert.Equal("ready",ResearchPlanning.Plan(new("Vấn đề của FPT Internet","feedback","FPT Internet",PostIds:["youtube:v_"+Video])).Status);
        Assert.True(BusinessAccess.MemberRoute("GET","/api/research/live/capabilities"));
        Assert.True(BusinessAccess.MemberRoute("POST","/api/research/live"));
        Assert.True(BusinessAccess.MemberRoute("POST","/api/research/live/"+Guid.NewGuid()+"/cancel"));
        Assert.False(BusinessAccess.MemberRoute("DELETE","/api/research/live/"+Guid.NewGuid()));
    }
    [SqlFact] public async Task IdempotentSubmissionAndOwnerChecksProtectQuota(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);var other=await User(f.Db);var setup=Setup(f.Db,new());
        var first=await setup.Service.Submit(Request(),user,false,default);var again=await setup.Service.Submit(Request(),user,false,default);
        Assert.Equal(first.Id,again.Id);Assert.Equal(1,await f.Db.BusinessUsage.CountAsync());
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>setup.Service.Submit(Request() with{Q="Other"},user,false,default))).Status);
        Assert.Equal(409,(await Assert.ThrowsAsync<BusinessException>(()=>setup.Service.Submit(Request("another"),user,false,default))).Status);
        Assert.Equal(404,(await Assert.ThrowsAsync<BusinessException>(()=>setup.Service.Read(first.Id,other,default))).Status);
        Assert.Equal(404,(await Assert.ThrowsAsync<BusinessException>(()=>setup.Service.Cancel(first.Id,other,default))).Status);
        await setup.Service.Cancel(first.Id,user,default);await setup.Job.RunAsync(first.Id,default);
        Assert.Equal("Cancelled",(await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync()).State);
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);Assert.Equal(0,setup.Model.Calls);
    }
    [SqlFact] public async Task NativeDiscoveryCollectsNewDataAndNoAiWhenDisabled(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);var search=new FakeSearch();var setup=Setup(f.Db,search);
        var run=await setup.Service.Submit(Request(),user,false,default);await setup.Job.RunAsync(run.Id,default);await setup.Job.RunAsync(run.Id,default);
        Assert.Equal(1,search.Calls);Assert.Equal(0,setup.Model.Calls);Assert.Equal(2,await f.Db.Contents.CountAsync());
        var response=Json(await setup.Service.Read(run.Id,user,default));Assert.Equal("Complete",response.GetProperty("state").GetString());
        Assert.Single(response.GetProperty("evidence").EnumerateArray());Assert.Equal(JsonValueKind.Null,response.GetProperty("answer").ValueKind);
        Assert.Equal(1,await f.Db.BusinessUsage.CountAsync(u=>!u.Refunded));
        await f.Db.Contents.ExecuteUpdateAsync(p=>p.SetProperty(c=>c.ExpiresUtc,DateTime.UtcNow.AddMinutes(-1)));
        response=Json(await setup.Service.Read(run.Id,user,default));Assert.Empty(response.GetProperty("evidence").EnumerateArray());
    }
    [SqlFact] public async Task EmptyOrBlockedNativeSearchRefundsAndDoesNotPretendCoverage(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);var setup=Setup(f.Db,new(){Empty=true});
        var run=await setup.Service.Submit(Request(ai:true),user,false,default);await setup.Job.RunAsync(run.Id,default);
        var response=Json(await setup.Service.Read(run.Id,user,default));Assert.Equal("NoResults",response.GetProperty("state").GetString());
        Assert.Equal("NativeSearchLoginRequired",response.GetProperty("progress")[0].GetProperty("detail").GetString());
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);Assert.Equal(0,setup.Model.Calls);
    }
    [SqlFact] public async Task OptionalAiIsScopedToCollectedPostsAndUsesSeparateAllowance(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);var setup=Setup(f.Db,new());
        f.Db.Contents.Add(new(){Id="youtube:v_unrelated12",PostId="youtube:v_unrelated12",ExternalId="v_unrelated12",Kind="Post",Source="youtube",Title="Unrelated",ExpiresUtc=DateTime.UtcNow.AddHours(1)});await f.Db.SaveChangesAsync();
        var run=await setup.Service.Submit(Request(ai:true),user,false,default);await setup.Job.RunAsync(run.Id,default);
        Assert.Equal(1,setup.Model.Calls);Assert.Equal(["youtube:v_"+Video],setup.Model.PostIds);
        Assert.Equal("feedback",setup.Model.Question!.Mode);Assert.Equal(["youtube:v_"+Video],setup.Model.Question.PostIds!);
        Assert.Equal(2,await f.Db.BusinessUsage.CountAsync(u=>!u.Refunded));Assert.NotNull((await f.Db.LiveResearchRuns.AsNoTracking().SingleAsync()).AnswerRunId);
    }
    [SqlFact] public async Task AiQuotaFailureKeepsRawEvidence(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);var setup=Setup(f.Db,new(),1);
        var run=await setup.Service.Submit(Request(ai:true),user,false,default);await setup.Job.RunAsync(run.Id,default);
        var response=Json(await setup.Service.Read(run.Id,user,default));Assert.Equal("AiUnavailable:402",response.GetProperty("errorCode").GetString());
        Assert.Single(response.GetProperty("evidence").EnumerateArray());Assert.Equal(0,setup.Model.Calls);
    }
    [SqlFact] public async Task InterruptedRunIsRefundedWithoutRepeatingSearch(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);var search=new FakeSearch();var setup=Setup(f.Db,search);
        var run=await setup.Service.Submit(Request(),user,false,default);
        await f.Db.LiveResearchRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Running").SetProperty(r=>r.UpdatedUtc,DateTime.UtcNow.AddMinutes(-11)));
        var response=Json(await setup.Service.Read(run.Id,user,default));Assert.Equal("Failed",response.GetProperty("state").GetString());
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);Assert.Equal(0,search.Calls);
    }
    [SqlFact] public async Task LegacyQueuedRequestWithoutBrandRefundsBeforeContactingSources(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);var search=new FakeSearch();var setup=Setup(f.Db,search);
        var usage=new BusinessUsage{UserId=user};
        var legacy=new LiveResearchRun{UserId=user,OwnerKey=LiveResearchService.Owner(user),RequestKey="legacy-unscoped",
            RequestJson=JsonSerializer.Serialize(Request() with{Focus=null},Intelligence.Json),UsageId=usage.Id};
        f.Db.AddRange(usage,legacy);await f.Db.SaveChangesAsync();
        await setup.Job.RunAsync(legacy.Id,default);
        f.Db.ChangeTracker.Clear();
        var row=await f.Db.LiveResearchRuns.SingleAsync();
        Assert.Equal("Cancelled",row.State);Assert.Equal("BrandScopeRequired",row.ErrorCode);
        Assert.True((await f.Db.BusinessUsage.SingleAsync()).Refunded);
        Assert.Equal(0,search.Calls);Assert.Equal(0,setup.Model.Calls);Assert.Empty(await f.Db.CrawlRuns.ToArrayAsync());
    }
    public sealed class FakeJobs:IBackgroundJobClient {
        public int Count;
        public string Create(Job job,IState state){Count++;return Count.ToString();}
        public bool ChangeState(string jobId,IState state,string? expectedState)=>true;
    }
    public sealed class FakeSearch:ISocialSearch {
        public int Calls;public bool Empty;public string? LastQuery;public int LastLimit;public string? LastSort;public string? LastTimeRange;public SocialSearchResult? Result;
        public bool CanSearch(string source)=>true;
        public Task<SocialSearchResult> SearchAsync(string source,string question,int limit,CancellationToken ct,string sort="relevance",string timeRange="all"){Calls++;LastQuery=question;LastLimit=limit;LastSort=sort;LastTimeRange=timeRange;return Task.FromResult(Result??(Empty?new SocialSearchResult([],"NativeSearchLoginRequired"):new(["https://www.youtube.com/watch?v="+Video])));}
    }
    [SqlFact] public async Task NativeKeywordsAndRankedResultsAreSeparateFromCrawlBudget(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);
        var urls=new[]{"abcdefghijk","lmnopqrstuv","12345678901","09876543210","aaaaaaaaaaa"}.Select(id=>"https://www.youtube.com/watch?v="+id).ToArray();
        var search=new FakeSearch{Result=new(urls,Hits:urls.Select((u,i)=>new NativeSearchHit(u,i+1,"Video "+i)).ToArray(),Query:"FPT lỗi mạng")};var setup=Setup(f.Db,search);
        var run=await setup.Service.Submit(Request() with{Focus="FPT Internet",SearchQuery="  FPT lỗi mạng  ",SearchLimit=20},user,false,default);
        await setup.Job.RunAsync(run.Id,default);
        Assert.Equal("FPT Internet FPT lỗi mạng",search.LastQuery);Assert.Equal(20,search.LastLimit);
        Assert.Equal(1,await f.Db.CrawlRuns.CountAsync());Assert.Equal(urls[0],(await f.Db.CrawlRuns.SingleAsync()).SourceUrl);
        var response=Json(await setup.Service.Read(run.Id,user,default));var progress=response.GetProperty("progress")[0];
        Assert.Equal(5,progress.GetProperty("found").GetInt32());Assert.Equal(1,progress.GetProperty("collected").GetInt32());
        Assert.Equal(5,progress.GetProperty("search").GetProperty("hits").GetArrayLength());
        Assert.Equal(5,progress.GetProperty("search").GetProperty("hits")[4].GetProperty("rank").GetInt32());Assert.Equal(0,setup.Model.Calls);
        await f.Db.LiveResearchRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.ExpiresUtc,DateTime.UtcNow.AddSeconds(-1)));
        Assert.Empty(Json(await setup.Service.Read(run.Id,user,default)).GetProperty("progress").EnumerateArray());
    }
    [SqlFact] public async Task DefaultKeywordIsUnmodifiedQuestionWithoutFocus(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);var search=new FakeSearch();var setup=Setup(f.Db,search);
        var request=Request() with{Focus="Startup"};var run=await setup.Service.Submit(request,user,false,default);await setup.Job.RunAsync(run.Id,default);
        Assert.Equal(ResearchPlanning.BrandSearchQuery(request.Focus!,request.Q),search.LastQuery);Assert.Equal(10,search.LastLimit);
    }
    [Fact] public void NativeSortValidationRejectsUnsupportedOrUnselectedPlatforms(){
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request() with{Sorts=new(){["youtube"]="recent"}}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request() with{Sorts=new(){["facebook"]="relevance"}}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(Request() with{Sorts=new(){["youtube"]="popular&limit=500"}}));
        Assert.Equal("popular",LiveResearchService.Validate(Request() with{Sorts=new(){["youtube"]="popular"}}).Sorts!["youtube"]);
    }
    [SqlFact] public async Task SelectedNativeSortReachesSearchProvider(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);var search=new FakeSearch();var setup=Setup(f.Db,search);
        var run=await setup.Service.Submit(Request() with{Sorts=new(){["youtube"]="popular"}},user,false,default);await setup.Job.RunAsync(run.Id,default);
        Assert.Equal("popular",search.LastSort);Assert.Equal(1,await f.Db.CrawlRuns.CountAsync());Assert.Equal(0,setup.Model.Calls);
    }
    [Fact] public void SortNormalizationPreservesSemanticIdempotency(){
        var a=LiveResearchService.Validate(Request() with{Platforms=["youtube","threads"],Sorts=new(){["threads"]="recent",["youtube"]="popular"}});
        var b=LiveResearchService.Validate(Request() with{Platforms=["threads","youtube"],Sorts=new(){["youtube"]="popular",["threads"]="recent"}});
        Assert.Equal(JsonSerializer.Serialize(a,Intelligence.Json),JsonSerializer.Serialize(b,Intelligence.Json));
        var c=LiveResearchService.Validate(Request() with{Sorts=new(){["youtube"]="relevance"}});
        Assert.Equal(JsonSerializer.Serialize(LiveResearchService.Validate(Request()),Intelligence.Json),JsonSerializer.Serialize(c,Intelligence.Json));
    }
    [Fact] public void PublicationWindowUsesVietnamMidnightAndMonday()
    {
        var sundayUtc = new DateTime(2026, 11, 29, 19, 15, 0, DateTimeKind.Utc);
        Assert.Equal(sundayUtc.Date.AddHours(17), CollectionPublicationWindow.StartUtc("today", sundayUtc));
        Assert.Equal(sundayUtc.Date.AddHours(17), CollectionPublicationWindow.StartUtc("this-week", sundayUtc));
        Assert.Equal(sundayUtc.AddDays(-7), CollectionPublicationWindow.StartUtc("last-7-days", sundayUtc));
        Assert.Equal(sundayUtc.AddMonths(-6), CollectionPublicationWindow.StartUtc("last-6-months", sundayUtc));
        Assert.Equal(sundayUtc.AddYears(-1), CollectionPublicationWindow.StartUtc("last-year", sundayUtc));
        Assert.Equal(new DateTime(2026, 2, 27, 18, 0, 0, DateTimeKind.Utc),
            CollectionPublicationWindow.StartUtc("last-6-months", new DateTime(2026, 8, 30, 18, 0, 0, DateTimeKind.Utc)));
        Assert.Equal("year", CollectionPublicationWindow.NativeRange("last-6-months"));
        Assert.Throws<ArgumentException>(() => LiveResearchService.Validate(Request() with { PublishedWindow = "all-year" }));
        Assert.Equal(JsonSerializer.Serialize(LiveResearchService.Validate(Request()), Intelligence.Json),
            JsonSerializer.Serialize(LiveResearchService.Validate(Request() with { PublishedWindow = "all" }), Intelligence.Json));
    }

    [SqlFact] public async Task FailedAndOldHitsFallThroughToAnInWindowPostWithinTheAttemptBudget()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var user = await User(db);
        const string unavailable = "aaaaaaaaaaa", old = "bbbbbbbbbbb", current = "ccccccccccc", unused = "ddddddddddd";
        var urls = new[] { unavailable, old, current, unused }.Select(id => $"https://www.youtube.com/watch?v={id}").ToArray();
        var search = new FakeSearch { Result = new(urls) };
        var source = new FakeSource(id => id switch
        {
            unavailable => throw new SourceException("YouTubeVideoUnavailable"),
            old => DateTime.UtcNow.AddDays(-10),
            _ => DateTime.UtcNow.AddMinutes(-30)
        });
        var setup = Setup(db, search, source: source);
        var run = await setup.Service.Submit(Request() with { PublishedWindow = "last-7-days", TimeRanges = new() { ["youtube"] = "day" } }, user, false, default);
        await setup.Job.RunAsync(run.Id, default);

        var result = Json(await setup.Service.Read(run.Id, user, default));
        Assert.Equal("Complete", result.GetProperty("state").GetString());
        Assert.Equal("week", search.LastTimeRange);
        Assert.Equal(3, await db.CrawlRuns.CountAsync());
        Assert.Equal(3, result.GetProperty("progress")[0].GetProperty("attempted").GetInt32());
        Assert.Equal(urls[2], Assert.Single(result.GetProperty("progress")[0].GetProperty("collectedUrls").EnumerateArray()).GetString());
        Assert.DoesNotContain(result.GetProperty("progress")[0].GetProperty("search").GetProperty("urls").EnumerateArray(),
            value => value.GetString() == urls[1]);
        Assert.Equal(SourceIds.PostKey("youtube", current), Assert.Single(await db.WorkspaceContentGrants.ToArrayAsync()).ContentId);
    }

    [SqlFact] public async Task ReadShowsThePersistedCheckpointOfTheActiveChildCrawl()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var user = await User(db);
        var setup = Setup(db, new FakeSearch());
        var run = await setup.Service.Submit(Request(), user, false, default);
        var crawl = new CrawlRun { Source = "youtube", PostExternalId = Video, IdempotencyKey = $"live:{run.Id}:youtube:{Video}",
            State = "Running", InitialFetched = true, ObservedComments = 7, RequestCount = 2 };
        db.CrawlRuns.Add(crawl);
        run.State = "Running";
        run.ProgressJson = JsonSerializer.Serialize(new[] { new LivePlatformProgress("youtube", "Collecting",
            ActiveCrawlId: crawl.Id, Attempted: 1, AttemptLimit: 3) }, Intelligence.Json);
        await db.SaveChangesAsync();

        var progress = Json(await setup.Service.Read(run.Id, user, default)).GetProperty("progress")[0];
        Assert.True(progress.GetProperty("postFetched").GetBoolean());
        Assert.Equal(7, progress.GetProperty("observedComments").GetInt32());
        Assert.Equal(2, progress.GetProperty("requests").GetInt32());
    }

    [SqlFact] public async Task UndatedSourcePostIsSavedForAllTimeButExcludedFromAnExplicitDateWindow()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var user = await User(db);
        var setup = Setup(db, new FakeSearch());
        var filtered = await setup.Service.Submit(Request("filtered") with { PublishedWindow = "last-year" }, user, false, default);
        await setup.Job.RunAsync(filtered.Id, default);
        var result = Json(await setup.Service.Read(filtered.Id, user, default));
        Assert.Equal("PublicationDateUnavailable", result.GetProperty("progress")[0].GetProperty("detail").GetString());
        Assert.Empty(result.GetProperty("evidence").EnumerateArray());
        Assert.True(result.GetProperty("usageRefunded").GetBoolean());

        var unfiltered = await setup.Service.Submit(Request("unfiltered"), user, false, default);
        await setup.Job.RunAsync(unfiltered.Id, default);
        result = Json(await setup.Service.Read(unfiltered.Id, user, default));
        Assert.Equal("Complete", result.GetProperty("state").GetString());
        Assert.Null(Assert.Single(result.GetProperty("evidence").EnumerateArray()).GetProperty("post").GetProperty("createdUtc").GetString());
        Assert.Single(await db.WorkspaceContentGrants.ToArrayAsync());
    }

    [SqlFact] public async Task EngagementPriorityOrdersFoundCandidatesBeforeApplyingTheSaveLimit()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var user = await User(db);
        var urls = new[] { "aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc", "ddddddddddd" }.Select(id =>
            $"https://www.youtube.com/watch?v={id}").ToArray();
        var search = new FakeSearch { Result = new(urls, Hits:
        [
            new(urls[0], 1),
            new(urls[1], 2, ReportedComments: 32) { ViewCount = 0 },
            new(urls[2], 3, ReportedComments: 1) { ViewCount = 9200 },
            new(urls[3], 4, ReportedComments: 20) { ViewCount = 150 }
        ]) };
        var setup = Setup(db, search);

        foreach (var (priority, expected) in new[] {
            ("views", new[] { urls[2], urls[3], urls[1] }), ("comments", new[] { urls[1], urls[3], urls[2] }) })
        {
            var run = await setup.Service.Submit(Request(priority) with { PostsPerPlatform = 3, EngagementPriority = priority,
                Sorts = new() { ["youtube"] = "popular" } }, user, false, default);
            await setup.Job.RunAsync(run.Id, default);
            var response = Json(await setup.Service.Read(run.Id, user, default));
            var progress = response.GetProperty("progress")[0];
            Assert.Equal("sample-most-" + priority, progress.GetProperty("search").GetProperty("ranking").GetString());
            Assert.Equal("relevance", search.LastSort);
            Assert.Equal(expected, progress.GetProperty("collectedUrls").EnumerateArray().Select(u => u.GetString()));
            Assert.Equal(3, progress.GetProperty("attempted").GetInt32());
        }
    }

    [SqlFact] public async Task NewestPriorityUsesVerifiedDatesAndKeepsUnknownCandidatesAfterThem()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var user = await User(db);
        var urls = new[] { "aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc" }.Select(id => $"https://youtu.be/{id}").ToArray();
        var search = new FakeSearch { Result = new(urls, Hits: [new(urls[1], 2, PublishedUtc: DateTime.UtcNow.AddDays(-7)),
            new(urls[2], 3, PublishedUtc: DateTime.UtcNow.AddHours(-1))]) };
        var setup = Setup(db, search);
        var run = await setup.Service.Submit(Request("newest") with { PostsPerPlatform = 3, NewestFirst = true }, user, false, default);
        await setup.Job.RunAsync(run.Id, default);
        var progress = Json(await setup.Service.Read(run.Id, user, default)).GetProperty("progress")[0];
        Assert.Equal("sample-newest", progress.GetProperty("search").GetProperty("ranking").GetString());
        Assert.Equal(new[] { urls[2], urls[1], urls[0] }, progress.GetProperty("collectedUrls").EnumerateArray().Select(u => u.GetString()));
    }
    [SqlFact] public async Task TimeWindowReachesProviderAndOnlyLoadedUrlsAreMarkedCollected(){
        await using var f=await SqlTestDb.CreateAsync();var user=await User(f.Db);
        const string first="https://www.youtube.com/watch?v=abcdefghijk&feature=search",second="https://www.youtube.com/watch?v=lmnopqrstuv";
        var search=new FakeSearch{Result=new([first,second],TimeRange:"week")};var setup=Setup(f.Db,search);
        var run=await setup.Service.Submit(Request() with{Sorts=new(){["youtube"]="popular"},TimeRanges=new(){["youtube"]="week"}},user,false,default);
        await setup.Job.RunAsync(run.Id,default);
        Assert.Equal("week",search.LastTimeRange);Assert.Equal("popular",search.LastSort);
        var progress=Json(await setup.Service.Read(run.Id,user,default)).GetProperty("progress")[0];
        Assert.Equal("week",progress.GetProperty("search").GetProperty("timeRange").GetString());
        Assert.Equal(first,Assert.Single(progress.GetProperty("collectedUrls").EnumerateArray()).GetString());
        Assert.Equal(1,progress.GetProperty("collected").GetInt32());Assert.Equal(2,progress.GetProperty("found").GetInt32());
        Assert.Equal(1,await f.Db.CrawlRuns.CountAsync());Assert.Equal(0,setup.Model.Calls);
    }
    private sealed class FakeSource(Func<string,DateTime?>? publishedUtc=null):IConversationSource {
        public string Name=>"youtube";
        public Task<SourcePage> FetchAsync(string id,string? cursor,RequestBudget budget,CancellationToken ct){budget.Take();var key=SourceIds.PostKey(Name,id);
            return Task.FromResult(new SourcePage([new(){Id=key,PostId=key,ExternalId="v_"+id,Kind="Post",Source=Name,Title="FPT thanh toán",Body="Bài viết nguồn",CreatedUtc=publishedUtc?.Invoke(id),ExpiresUtc=DateTime.UtcNow.AddHours(1)},
                new(){Id="youtube:c_"+id,PostId=key,ParentId=key,ExternalId="c_"+id,Kind="Comment",Source=Name,Body="Tôi gặp khó khăn thanh toán FPT",ExpiresUtc=DateTime.UtcNow.AddHours(1)}],null));}
    }
    private sealed class SpyModel:IResearchSynthesizer {
        public int Calls;public string[] PostIds=[];public ResearchQuestion? Question;
        public async Task<string[]> SelectAsync(ResearchQuestion q,ResearchCatalogItem[] catalog,ExtractionObserver observer,CancellationToken ct){Calls++;Question=q;PostIds=catalog.Select(c=>c.Id).ToArray();await observer.BeforeRequest(ct);await observer.RecordUsage(10,2,ct);return [];}
        public Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q,ResearchSource[] sources,ExtractionObserver observer,CancellationToken ct)=>throw new InvalidOperationException("Unexpected synthesis");
        public Task<ResearchVerification> VerifyAsync(ResearchQuestion q,ResearchSource[] sources,ResearchDraft draft,ExtractionObserver observer,CancellationToken ct)=>throw new InvalidOperationException("Unexpected verification");
    }
}

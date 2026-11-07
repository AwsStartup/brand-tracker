using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchTests
{
    [Fact]
    public void AudienceValidationKeepsPairsAndCaseSensitiveChannelIds()
    {
        var result = ResearchAudiences.Validate(new(" Developers ", [new("reddit", " devs "), new("reddit", "DEVS"), new("youtube", "devs"), new("youtube", "DEVS")]));
        Assert.Equal("Developers", result.Name); Assert.Equal(3, result.Members.Length);
        foreach (var bad in new[] {new AudienceRequest("", [new("reddit","x")]), new("name",[]), new("name",[new("invented","x")]),
            new("name",[new("reddit","a\nb")]), new("name",Enumerable.Repeat(new AudienceMember("reddit","x"),31).ToArray())})
            Assert.Throws<ArgumentException>(() => ResearchAudiences.Validate(bad));
    }

    [SqlFact]
    public async Task SavedAudiencePersistsAndScopesPairsBeforePaidCallsAndDeletionDoesNotRemoveEvidence()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await IntelligenceTests.Seed(db);
        await db.Contents.Where(c => c.Kind == "Post").ExecuteUpdateAsync(p => p.SetProperty(c => c.Community,"developers"));
        var model = new TestIntelligenceModel(); var options = IntelligenceTests.Options(); var intelligence = new ThreadIntelligence(db,options,model,model);
        var run = await intelligence.SubmitAsync("fixture:p", new(20), "audience", default); await intelligence.RunAsync(run.Id,default);
        var service = new ResearchAudiences(db);
        var yes = await service.CreateAsync(new("Developers", [new("fixture","developers"),new("youtube","other")]),default);
        var no = await service.CreateAsync(new("Cross pairs must not match", [new("youtube","developers"),new("fixture","other")]),default);
        db.ChangeTracker.Clear(); Assert.Equal(2,(await service.ListAsync(default)).Count);
        var counter = new EmbeddingCounter(); var discovery = new ProblemDiscovery(db,intelligence,options,counter,new SqlExactVectorStore(db));
        var request = new DiscoveryRequest("coding",AudienceId:yes.Id,Intent:"pain");
        Assert.Single((await discovery.SearchAsync(request,default)).Items); Assert.Equal(1,counter.Calls);
        Assert.Empty((await discovery.SearchAsync(request with {AudienceId=no.Id},default)).Items);
        foreach (var intent in new[]{"needs","solutions","counterexamples","questions","entities"})
            Assert.Empty((await discovery.SearchAsync(request with {Intent=intent},default)).Items);
        Assert.Equal(1,counter.Calls);
        Assert.True(await service.DeleteAsync(yes.Id,default)); Assert.Equal(2,await db.Contents.CountAsync()); Assert.Equal(1,await db.ProblemMentions.CountAsync());
        var missing = await Assert.ThrowsAsync<AnalysisException>(() => discovery.SearchAsync(request,default)); Assert.Equal("AudienceNotFound",missing.Message);
        Assert.Equal(1,counter.Calls);
        await Assert.ThrowsAsync<ArgumentException>(()=>discovery.SearchAsync(request with {Intent="invented",AudienceId=null},default));
        // Worst-case JSON escaping of 30 non-ASCII community names must fit persistence.
        var unicode = await service.CreateAsync(new("Tiếng Việt", Enumerable.Range(0,30).Select(i=>new AudienceMember("reddit",new string('ệ',120)+i)).ToArray()),default);
        Assert.Equal(30,(await service.GetAsync(unicode.Id,default)).Members.Length);
    }

    [SqlFact]
    public async Task CommunityChangedDuringEmbeddingIsRecheckedAgainstAudience()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db=fixture.Db; await IntelligenceTests.Seed(db);
        await db.Contents.Where(c=>c.Kind=="Post").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Community,"developers"));
        var model=new TestIntelligenceModel(); var options=IntelligenceTests.Options(); var intelligence=new ThreadIntelligence(db,options,model,model);
        var run=await intelligence.SubmitAsync("fixture:p",new(20),"audience-race",default); await intelligence.RunAsync(run.Id,default);
        var audience=await new ResearchAudiences(db).CreateAsync(new("Developers",[new("fixture","developers")]),default);
        var embedding=new EmbeddingCounter {Before=()=>db.Contents.Where(c=>c.Kind=="Post").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Community,"elsewhere"))};
        var result=await new ProblemDiscovery(db,intelligence,options,embedding,new SqlExactVectorStore(db)).SearchAsync(new("coding",AudienceId:audience.Id),default);
        Assert.Empty(result.Items); Assert.Equal(0,result.Brief!.RealMentions);
    }

    [Fact]
    public void IntentUsesStructuredClaimsWithoutEquatingNeedsToPurchaseIntent()
    {
        var card=Card("reddit","reddit:p","reddit:c") with {Stance="Asks",Sentiment="Neutral",Claims=[new("Need","need",[])]};
        Assert.True(ResearchIntent.Matches(card,"needs")); Assert.True(ResearchIntent.Matches(card,"questions"));
        Assert.False(ResearchIntent.Matches(card,"pain")); Assert.False(ResearchIntent.Matches(card,"solutions"));
        Assert.True(ResearchIntent.Matches(card with {Stance="SuggestsSolution"},"solutions"));
        Assert.True(ResearchIntent.Matches(card with {Stance="Contradicts"},"counterexamples"));
        Assert.True(ResearchIntent.Matches(card with {Claims=[new("Entity","tool",[])]},"entities"));
        Assert.True(ResearchIntent.Matches(card with {Stance="ReportsProblem",Sentiment="Mixed"},"pain"));
    }

    [Fact]
    public void BriefDoesNotInventGrowthConfidenceOrIndependentPlatforms()
    {
        var date=new DateTime(2025,1,1,0,0,0,DateTimeKind.Utc);
        var reddit=Card("reddit","reddit:p","reddit:c") with {PublishedUtc=date,Claims=[new("Need","need",[])]};
        var report=ResearchBriefBuilder.Build([reddit,reddit with {Source="reddit-archive",PostId="reddit-archive:p",AnchorId="reddit-archive:c"},
            Card("youtube","youtube:p","youtube:c"),Card("fixture","fixture:p","fixture:c"),Card("legacy","legacy:p","legacy:c")]);
        Assert.Equal(3,report.RealMentions); Assert.Equal(1,report.SyntheticMentions); Assert.Equal(2,report.Platforms);
        Assert.Equal(3,report.Conversations); Assert.Equal(2,report.UnknownDates); Assert.Single(report.Needs);
        Assert.Equal("2025-01",Assert.Single(report.PublishedMonths).Month);
        Assert.Null(report.GrowthPercent); Assert.Null(report.Confidence); Assert.Null(report.OpportunityScore);
        Assert.Equal(100,report.Dimensions.Sum(d=>d.Weight)); Assert.Equal("returned-results-only",report.Scope);
        Assert.Null(report.Dimensions.Single(d=>d.Key=="purchaseIntent").ObservedCount);
        var empty=ResearchBriefBuilder.Build([Card("fixture","fixture:p","fixture:c")]); Assert.Equal(0,empty.RealMentions); Assert.Empty(empty.PublishedMonths);
    }
    private static ProblemCard Card(string source,string post,string anchor) => new(Guid.NewGuid(),post,anchor,source,"pain","Workflow",null,null,null,"ReportsProblem","Negative",true,null,null,[],[],ContextComplete:true);
    private sealed class EmbeddingCounter : IEmbeddingProvider
    {
        public int Calls; public Func<Task>? Before;
        public async Task<float[]> EmbedAsync(string text,bool query,CancellationToken token) { Calls++; if(Before!=null) await Before(); return [1,0]; }
    }
}

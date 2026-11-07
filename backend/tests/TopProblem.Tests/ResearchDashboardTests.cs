using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchDashboardTests
{
    private static ProblemCard Card(string id, string sentiment = "Negative", string? author = "dev") =>
        new(Guid.NewGuid(), "reddit:p", "reddit:" + id, "reddit", "Observed difficulty", "Workflow", null, null, null,
            "ReportsProblem", sentiment, true, author, null, [], []);

    [Fact]
    public void PercentagesDeduplicateAnchorsAndUnionNeedsAcrossMentions()
    {
        var a = Card("a"); var duplicate = a with {Id=Guid.NewGuid(), Source="reddit-archive", AnchorId="reddit-archive:a",PostId="reddit-archive:p",
            Claims=[new("Need","need",[])]};
        var b=Card("b","Positive") with {Stance="SuggestsSolution"};
        var c=Card("c","Unknown",null) with {Stance="Contradicts"};
        var demo=Card("demo") with {Source="fixture"};
        var result=ResearchDashboardBuilder.Build([a,duplicate,b,c,demo]);
        Assert.Equal(3,result.Contents); Assert.Equal(1,result.Conversations); Assert.Equal(1,result.IdentifiedAccounts);
        Assert.Equal(1,result.ContentsWithoutAccount);
        foreach(var signal in result.Signals) {Assert.Equal(1,signal.Numerator);Assert.Equal(3,signal.Denominator);Assert.Equal(33.3,signal.Percent);}
        Assert.Equal(3,result.Sentiments.Sum(r=>r.Numerator));
        Assert.Equal(2,result.Signals.Single(r=>r.Key=="needs").MentionIds.Length);
        Assert.Equal(100,result.AccountNeeds.Percent); Assert.Equal(1,result.AccountNeeds.Numerator);
        Assert.Equal(33.3,Assert.Single(result.Problems).Rate.Percent);
        Assert.Null(result.SolutionSuccessPercent); Assert.Null(result.StartupSuccessPercent);
    }

    [Fact]
    public void ConflictingSentimentsBecomeMixedAndUnknownDoesNotBecomeNeutral()
    {
        var a=Card("a"); var b=Card("b","Unknown");
        var result=ResearchDashboardBuilder.Build([a,a with {Id=Guid.NewGuid(),Sentiment="Positive"},b,Card("c","Negative")]);
        Assert.Equal(33.3,result.Signals.Single(r=>r.Key=="negative").Percent);
        Assert.Equal(1,result.Sentiments.Single(r=>r.Key=="Mixed").Numerator);
        Assert.Equal(1,result.Sentiments.Single(r=>r.Key=="Unknown").Numerator);
        Assert.Equal(0,result.Sentiments.Single(r=>r.Key=="Neutral").Numerator);
    }

    [Fact]
    public void AccountsUseSourceNamespaceAndRequireSelfReportedNeed()
    {
        var need=Card("a") with {Claims=[new("Need","need",[])]};
        var result=ResearchDashboardBuilder.Build([need,Card("b",author:"DEV"),
            need with {Id=Guid.NewGuid(),AnchorId="youtube:c",PostId="youtube:p",Source="youtube",SelfReported=false},
            need with {Id=Guid.NewGuid(),AnchorId="hackernews:c",PostId="hackernews:p",Source="hackernews",SelfReported=null},
            Card("d",author:"[deleted]"),Card("e",author:null),Card("legacy") with {Source="legacy"}]);
        Assert.Equal(3,result.IdentifiedAccounts); Assert.Equal(1,result.AccountNeeds.Numerator);
        Assert.Equal(33.3,result.AccountNeeds.Percent); Assert.Equal(3,result.ContentsWithoutAccount);
        Assert.Equal("source-qualified-accounts",result.AccountNeeds.Unit);
    }

    [Fact]
    public void EmptyOrOnlySyntheticEvidenceHasNoMeasuredRates()
    {
        foreach(var result in new[]{ResearchDashboardBuilder.Build([]),ResearchDashboardBuilder.Build([Card("demo") with {Source="fixture"}])}) {
            Assert.Equal(0,result.Contents); Assert.All(result.Signals,r=>Assert.Null(r.Percent));
            Assert.All(result.Sentiments,r=>Assert.Null(r.Percent)); Assert.Null(result.AccountNeeds.Percent);
            Assert.Empty(result.Problems); Assert.Null(result.SolutionSuccessPercent);
        }
    }

    [Fact]
    public void MultipleProblemCategoriesOverlapButEachCountsAnAnchorOnce()
    {
        var a=Card("a");var result=ResearchDashboardBuilder.Build([a,a with {Id=Guid.NewGuid(),Category="Privacy"},a with {Id=Guid.NewGuid()}]);
        Assert.Equal(2,result.Problems.Length);Assert.All(result.Problems,p=>{Assert.Equal(1,p.Rate.Numerator);Assert.Equal(100,p.Rate.Percent);Assert.Single(p.Examples);});
    }
}

using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class EngagementTests
{
    private static Content Row(string source)=>new(){Source=source,RetrievedUtc=DateTime.UtcNow,ExpiresUtc=DateTime.UtcNow.AddHours(1)};
    [Fact] public void FacebookKeepsReactionsSharesZeroAndUnknownSeparately(){
        var c=Row("facebook");c.Score=4;
        Engagement.Capture(c,JsonSerializer.SerializeToElement(new{feedback=new{reactors=new{count_reduced="1.2K"},share_count=new{count=0},top_reactions=new{edges=new[]{new{node=new{name="LOVE"},reaction_count=3}}}}}));
        var e=Engagement.From(c)!;Assert.Equal("1.2K",e.Metrics["reactions"].Display);Assert.Equal(0,e.Metrics["shares"].Count);
        Assert.False(e.Metrics.ContainsKey("views"));Assert.Equal("LOVE",Assert.Single(e.Reactions).Type);Assert.Contains("sourceMetrics",c.RawJson);
    }
    [Fact] public void AbbreviationsAreNotInventedExactCounts(){
        foreach(var s in new[]{"1.2K","1,2K","1,234","1.234"})Assert.Null(Engagement.Value(JsonSerializer.SerializeToElement(s)).Count);
        Assert.Equal(0,Engagement.Value(JsonSerializer.SerializeToElement("0")).Count);
        Assert.Equal(5000000000,Engagement.Value(JsonSerializer.SerializeToElement(5000000000L)).Count);
    }
    [Fact] public void ExpiredAndRemovedContentNeverExposeEngagement(){
        var c=Row("tiktok");Engagement.Capture(c,JsonSerializer.SerializeToElement(new{digg_count=10}));
        c.ExpiresUtc=DateTime.UtcNow.AddSeconds(-1);Assert.Null(Engagement.From(c));c.ExpiresUtc=DateTime.UtcNow.AddHours(1);c.Availability="Suppressed";Assert.Null(Engagement.From(c));
        Engagement.Capture(c,default);Assert.Null(c.RawJson);
    }
    [Fact] public void HiddenThreadsCountsStayUnknownAndTextMetricsRemainDistinct(){
        var c=Row("threads");Engagement.Capture(c,JsonSerializer.SerializeToElement(new{like_and_view_counts_disabled=true,like_count=9,view_count=12,text_post_app_info=new{repost_count=2,quote_count=3}}));
        var e=Engagement.From(c)!;Assert.False(e.Metrics.ContainsKey("likes"));Assert.False(e.Metrics.ContainsKey("views"));Assert.Equal(2,e.Metrics["reposts"].Count);Assert.Equal(3,e.Metrics["quotes"].Count);
    }
    [Fact] public void PostEnrichmentRequiresMatchingIdAndKeepsFullCaption(){
        var c=Row("tiktok");c.Kind="Post";var text=new string('x',1400)+"\nFull caption";
        var html="<script type='application/json'>"+JsonSerializer.Serialize(new{itemStruct=new{id="123",desc=text,author=new{uniqueId="reader",nickname="Reader"},stats=new{diggCount=90,shareCount=8,playCount=5000000000L,commentCount=20},createTime=1732064536}})+"</script>";
        Assert.False(PostDetailsSource.Enrich(c,"456",html));Assert.Null(c.Body);Assert.True(PostDetailsSource.Enrich(c,"123",html));Assert.Equal(text,c.Body);Assert.Equal(1000,c.Title!.Length);Assert.Equal(8,Engagement.From(c)!.Metrics["shares"].Count);Assert.Equal(20,c.ReportedComments);
    }
    [Fact] public void LegacyRowsKeepScoresWithoutCallingThemLikes(){
        var c=Row("reddit");c.Score=-2;var e=Engagement.From(c)!;Assert.Equal(-2,e.Metrics["score"].Count);Assert.False(e.Metrics.ContainsKey("likes"));
    }
}

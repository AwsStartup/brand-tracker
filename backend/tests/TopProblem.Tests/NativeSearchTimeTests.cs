using System.Text.Json;
using TopProblem.Api;
using TopProblem.Core;

namespace TopProblem.Tests;
public class NativeSearchTimeTests
{
    [Theory]
    [InlineData("day","CAMSBAgCEAE=")]
    [InlineData("week","CAMSBAgDEAE=")]
    [InlineData("month","CAMSBAgEEAE=")]
    [InlineData("year","CAMSBAgFEAE=")]
    public void YouTubePopularityAndTimeMatchObservedNativeFilters(string range,string observed){
        var url=NativeSearchSpec.Url("youtube","FPT & giá","popular",range);
        Assert.Contains("sp="+Uri.EscapeDataString(observed),url);
        Assert.Contains(Uri.EscapeDataString("FPT & giá"),url);
    }
    [Fact] public void YouTubeTimePreservesVideoOnlyAndRejectsUnsupportedHour(){
        Assert.Contains("sp=EgQIAxAB",NativeSearchSpec.Url("youtube","FPT","relevance","week"));
        Assert.Throws<ArgumentException>(()=>NativeSearchSpec.Url("youtube","FPT","popular","hour"));
        Assert.Throws<ArgumentException>(()=>NativeSearchSpec.Url("threads","FPT","recent","week"));
    }
    [Theory]
    [InlineData("hour")][InlineData("day")][InlineData("week")][InlineData("month")][InlineData("year")]
    public async Task RedditPassesTimeWindowToNativeApiAndReceipt(string range){
        var handler=new ScriptedHandler(RedditClientTests.Json("""{"data":{"children":[]}}"""));
        var result=await RedditClientTests.PublicClient(handler,new()).SearchNativePostsAsync("FPT",10,default,"top",range);
        Assert.Contains("t="+range,handler.Urls.Single().Query);Assert.Contains("sort=top",handler.Urls.Single().Query);
        Assert.Contains("t="+range,result.SearchUrl);Assert.Equal(range,result.TimeRange);
    }
    [Fact] public void InvalidOrUnselectedTimeScopeIsRejected(){
        var request=new LiveResearchRequest("FPT",["youtube"],"test",Focus:"FPT");
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(request with{TimeRanges=new(){["youtube"]="hour"}}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(request with{TimeRanges=new(){["reddit"]="week"}}));
        Assert.Throws<ArgumentException>(()=>LiveResearchService.Validate(request with{TimeRanges=new(){["youtube"]="week&limit=500"}}));
    }
    [Fact] public void DefaultTimeScopePreservesPreviousRequestHashAndOrderingIsStable(){
        var request=new LiveResearchRequest("FPT",["youtube"],"test",SeedUrls:[],Focus:"FPT");
        var oldShape=new{request.Q,request.Platforms,request.RequestKey,request.Synthesize,request.PostsPerPlatform,request.SeedUrls,request.Focus,request.SearchQuery,request.SearchLimit,request.Sorts};
        var normalized=LiveResearchService.Validate(request with{TimeRanges=new(){["youtube"]="all"}});
        Assert.Equal(JsonSerializer.Serialize(oldShape,Intelligence.Json),JsonSerializer.Serialize(normalized,Intelligence.Json));
        var a=LiveResearchService.Validate(request with{Platforms=["youtube","reddit"],TimeRanges=new(){["youtube"]="week",["reddit"]="day"}});
        var b=LiveResearchService.Validate(request with{Platforms=["reddit","youtube"],TimeRanges=new(){["reddit"]="day",["youtube"]="week"}});
        Assert.Equal(JsonSerializer.Serialize(a,Intelligence.Json),JsonSerializer.Serialize(b,Intelligence.Json));
    }
    [Fact] public async Task InvalidRedditTimeDoesNotSendNetworkRequest(){
        var handler=new ScriptedHandler();
        await Assert.ThrowsAsync<ArgumentException>(()=>RedditClientTests.PublicClient(handler,new()).SearchNativePostsAsync("FPT",10,default,"top","decade"));
        Assert.Empty(handler.Urls);
    }
}

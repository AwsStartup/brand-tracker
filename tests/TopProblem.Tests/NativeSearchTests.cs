using TopProblem.Core;
using Xunit;

namespace TopProblem.Tests;
public class NativeSearchTests
{
    [Theory]
    [InlineData("threads","recent","serp_type=recent")]
    [InlineData("threads","relevance","serp_type=top")]
    [InlineData("youtube","popular","sp=CAMSAhAB")]
    [InlineData("reddit","recent","sort=new")]
    [InlineData("reddit","top","sort=top")]
    public void SortIsEncodedInNativeSearchUrl(string source,string sort,string parameter){
        var url=NativeSearchSpec.Url(source,"FPT lỗi mạng & phí",sort);
        Assert.Contains(parameter,url);Assert.Contains(Uri.EscapeDataString("FPT lỗi mạng & phí"),url);
        Assert.Equal("https",new Uri(url).Scheme);
    }
    [Fact] public void UnsupportedSortNeverSilentlyFallsBack(){
        Assert.Throws<ArgumentException>(()=>NativeSearchSpec.Url("facebook","FPT","recent"));
        Assert.Throws<ArgumentException>(()=>NativeSearchSpec.Url("youtube","FPT","recent"));
        Assert.Throws<ArgumentException>(()=>NativeSearchSpec.Url("unknown","FPT"));
    }
    [Theory]
    [InlineData("relevance","relevance")]
    [InlineData("recent","new")]
    [InlineData("top","top")]
    public async Task RedditSearchKeepsMetadataNativeOrderAndCanonicalUrls(string sort,string expectedSort){
        const string payload="""
        {"data":{"children":[
          {"kind":"t3","data":{"id":"one","title":"Mất mạng","selftext":"Nội dung phản hồi","subreddit":"Vietnam","score":-2,"num_comments":0,"created_utc":1760000000,"url":"https://untrusted.test/ad"}},
          {"kind":"t3","data":{"id":"one","title":"Trùng"}},
          {"kind":"t1","data":{"id":"comment"}},
          {"kind":"t3","data":{"id":"../injected"}},
          {"kind":"t3","data":{"id":"two","title":"Chậm mạng","created_utc":1e100}}
        ]}}
        """;
        var handler=new ScriptedHandler(RedditClientTests.Json(payload));
        var result=await RedditClientTests.PublicClient(handler,new()).SearchNativePostsAsync("  FPT lỗi mạng & phí  ",20,default,sort);
        Assert.Equal(2,result.Urls.Length);Assert.Equal("https://www.reddit.com/comments/one/",result.Urls[0]);
        var hits=Assert.IsType<NativeSearchHit[]>(result.Hits);
        Assert.Equal(new[]{1,2},hits.Select(h=>h.Rank));Assert.Equal("Mất mạng",hits[0].Title);
        Assert.Equal("Nội dung phản hồi",hits[0].Snippet);Assert.Equal("Vietnam",hits[0].Community);
        Assert.Equal(-2,hits[0].Score);Assert.Equal(0,hits[0].ReportedComments);Assert.NotNull(hits[0].PublishedUtc);
        Assert.Null(hits[1].PublishedUtc);Assert.Null(hits[1].Score);
        Assert.Equal("FPT lỗi mạng & phí",result.Query);Assert.Equal("platform-"+sort,result.Ranking);
        Assert.Equal("/search.json",handler.Urls.Single().AbsolutePath);Assert.Contains("sort="+expectedSort,handler.Urls.Single().Query);
        Assert.Contains("t=all",handler.Urls.Single().Query);Assert.Null(handler.Authorization.Single());
    }
    [Fact] public async Task InvalidRedditSortDoesNotSendNetworkRequest(){
        var handler=new ScriptedHandler();
        await Assert.ThrowsAsync<ArgumentException>(()=>RedditClientTests.PublicClient(handler,new()).SearchNativePostsAsync("FPT",20,default,"popular"));
        Assert.Empty(handler.Urls);
    }
}

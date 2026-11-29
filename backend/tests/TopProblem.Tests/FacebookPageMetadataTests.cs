using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class FacebookPageMetadataTests
{
    [Fact]
    public void VerifiedPreviewProvidesTitleWithoutInventingBodyOrMetrics()
    {
        var post = new Content { Source = "facebook", Title = "Placeholder" };
        Assert.True(PostDetailsSource.Enrich(post, "123", "<meta property='og:url' content='https://www.facebook.com/groups/public/posts/123/'><meta content='Group | C&#x1ea7;n t&#xec;m vi&#x1ec7;c | Facebook' property='og:title'><meta property='og:description' content='Truncated text...'>"));
        Assert.Equal("Group | Cần tìm việc", post.Title); Assert.Null(post.Body); Assert.Null(post.Score); Assert.Null(post.ReportedComments); Assert.NotEmpty(post.ContentHash);
    }
    [Theory]
    [InlineData("https://www.facebook.com/456")]
    [InlineData("https://evil.test/123")]
    public void WrongPostCannotSupplyTitle(string url)
    {
        var post = new Content { Source = "facebook", Title = "Original" };
        Assert.False(PostDetailsSource.Enrich(post,"123",$"<meta property='og:url' content='{url}'><meta property='og:title' content='Wrong post'>"));
        Assert.Equal("Original",post.Title);
    }
    [Fact]
    public async Task MetadataRequestUsesGroupPermalink()
    {
        const string url="https://www.facebook.com/groups/public/permalink/123/";
        var handler=new ScriptedHandler(RedditClientTests.Json($"<meta property='og:url' content='{url}'><meta property='og:title' content='Group post | Facebook'>"));
        var source=new PostDetailsSource(new PreviewSource(),new(new(handler),new RecordingDelay(),30));
        var page=await source.FetchWithUrlAsync("123",null,url,new(2),default);
        Assert.Equal(url,Assert.Single(handler.Urls).AbsoluteUri);Assert.Equal("Group post",Assert.Single(page.Contents).Title);Assert.Null(page.Contents[0].Body);
    }

    [Fact]
    public async Task VerifiedPublicPageKeepsPostAndPublicationDateWhenCommentsAreUnavailable()
    {
        const string url = "https://www.facebook.com/groups/public/permalink/123/";
        var html = $"<meta property='og:url' content='{url}'><meta property='og:title' content='Bài viết công khai | Facebook'><meta property='article:published_time' content='2024-11-03T12:00:00+07:00'>";
        var handler = new ScriptedHandler(RedditClientTests.Json(html));
        var adapter = new PostDetailsSource(new PreviewSource("FacebookPostUnavailable"), new(new(handler), new RecordingDelay(), 30));
        var page = await adapter.FetchWithUrlAsync("123", null, url, new(2), default);
        Assert.Equal("PostMetadataOnly", page.Warning);
        var post = Assert.Single(page.Contents);
        Assert.Equal("facebook:t3_123", post.Id);
        Assert.Equal("Bài viết công khai", post.Title);
        Assert.Equal(new DateTime(2024, 11, 3, 5, 0, 0, DateTimeKind.Utc), post.CreatedUtc);
        Assert.Null(post.Body);
    }
    private sealed class PreviewSource(string? error = null):IConversationSource
    {
        public string Name=>"facebook";
        public Task<SourcePage> FetchAsync(string postId,string? cursor,RequestBudget budget,CancellationToken ct)
        {budget.Take();if(error!=null)throw new SourceException(error);return Task.FromResult(new SourcePage([new Content{Source="facebook",Kind="Post",Title="Placeholder"}],null));}
    }
}

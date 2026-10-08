using System.Text;
using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class FacebookContextTests
{
    private static string Enc(string value)=>Convert.ToBase64String(Encoding.UTF8.GetBytes(value));
    private static string Payload(string storyPost="123",string feedbackPost="123") => JsonSerializer.Serialize(new {
        data=new {node=new { id=Enc("feedback:123"),comment_rendering_instance_for_feed_location=new {comments=new {
            edges=new[]{new {node=new {
                legacy_fbid="11",body=new{text="Comment content"},author=new{name="Reader"},
                feedback=new{id=Enc("feedback:123_11"),reactors=new{count=1205,count_reduced="1.2K"},replies_fields=new{total_count=0}},
                comet_comment_author_name_and_badges_renderer=new {comment=new {parent_post_story=new {
                    id=Enc("S:_45:"+storyPost+":"+storyPost),message=new{text="Full original post\nSecond paragraph"},creation_time=1732064536,
                    actors=new[]{new{id="45",name="Post author"}},feedback=new{id=Enc("feedback:"+feedbackPost),reaction_count=new{count=82},share_count=new{count=9}}
                }}}
            }}},page_info=new{has_next_page=false,end_cursor=(string?)null}
        }}}}
    });

    [Fact]
    public async Task MatchingEmbeddedPostKeepsBodyMetricsAndAvoidsExtraMetadataRequest()
    {
        var handler=new ScriptedHandler(RedditClientTests.Json(Payload()));
        var http=new SourceHttp(new(handler),new RecordingDelay(),30);
        var source=new PostDetailsSource(new FacebookClient(http,new(){FacebookEnabled=true}),http);
        var budget=new RequestBudget(2);var page=await source.FetchAsync("123",null,budget,default);
        var post=page.Contents.Single(c=>c.Kind=="Post");var comment=page.Contents.Single(c=>c.Kind=="Comment");
        Assert.Equal("Full original post\nSecond paragraph",post.Body);
        Assert.Equal("45",post.Author);Assert.NotNull(post.CreatedUtc);Assert.Equal(82,post.Score);
        Assert.Equal(9,Engagement.From(post)!.Metrics["shares"].Count);
        Assert.Equal("Post author",Engagement.From(post)!.AuthorName);Assert.Null(Engagement.From(post)!.ContentStatus);
        Assert.Equal(1205,comment.Score);Assert.Equal("1.2K",Engagement.From(comment)!.Metrics["reactions"].Display);
        Assert.Equal(0,comment.ReportedComments);Assert.Equal(1,budget.Used);Assert.Single(handler.Urls);
        Assert.Equal("FacebookPublicCoverageLimited",page.Warning);
    }

    [Fact]
    public async Task DifferentStoryIsNotUsedAsOriginalPost()
    {
        var h=new ScriptedHandler(RedditClientTests.Json(Payload("999")));
        var source=new FacebookClient(new(new(h),new RecordingDelay(),30),new(){FacebookEnabled=true});
        var page=await source.FetchAsync("123",null,new(1),default);
        var post=page.Contents.Single(c=>c.Kind=="Post");Assert.Null(post.Body);
        Assert.Equal("OriginalTextUnavailable",Engagement.From(post)!.ContentStatus);
    }

    [Fact]
    public async Task MatchingStoryDoesNotImportAnotherPostsFeedback()
    {
        var h=new ScriptedHandler(RedditClientTests.Json(Payload(feedbackPost:"999")));
        var source=new FacebookClient(new(new(h),new RecordingDelay(),30),new(){FacebookEnabled=true});
        var page=await source.FetchAsync("123",null,new(1),default);
        var post=page.Contents.Single(c=>c.Kind=="Post");Assert.NotNull(post.Body);
        Assert.Empty(Engagement.From(post)!.Metrics);Assert.Null(post.Score);
    }
}

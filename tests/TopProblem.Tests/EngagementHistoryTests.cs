using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;
public class EngagementHistoryTests
{
    private static Content Row(string id="p",string? body="Original body")=>new(){Id=id,PostId=id,ExternalId="t3_"+id,Source="facebook",Kind="Post",Body=body,Title=body??"Placeholder",Author="author",RetrievedUtc=DateTime.UtcNow,SourceObservedUtc=DateTime.UtcNow,ExpiresUtc=DateTime.UtcNow.AddHours(1),ContentHash=RedditParser.Hash(body??"Placeholder",body,null,"author","Available")};
    [Fact] public void IncompleteObservationRetainsOriginalTextWithoutExtendingExpiryOrCopyingMetrics(){
        var previous=Row();var originalTime=previous.RetrievedUtc.AddMinutes(-5);previous.SourceObservedUtc=originalTime;
        Engagement.Capture(previous,JsonSerializer.SerializeToElement(new{share_count=new{count=9}}));
        var incoming=Row(body:null);incoming.ExpiresUtc=previous.ExpiresUtc.AddHours(2);Engagement.Capture(incoming,default,contentStatus:"OriginalTextUnavailable");
        ContentPreservation.Apply(previous,incoming);
        Assert.Equal(previous.Body,incoming.Body);Assert.Equal(previous.ExpiresUtc,incoming.ExpiresUtc);Assert.Empty(Engagement.From(incoming)!.Metrics);
        Assert.Equal("OriginalTextRetained",Engagement.From(incoming)!.ContentStatus);Assert.Equal(originalTime,Engagement.From(incoming)!.OriginalTextObservedUtc);
        var next=Row(body:null);Engagement.Capture(next,default,contentStatus:"OriginalTextUnavailable");ContentPreservation.Apply(incoming,next);Assert.Equal(originalTime,Engagement.From(next)!.OriginalTextObservedUtc);
    }
    [Fact] public void MissingLegacyMetadataDoesNotCrashPreservation(){var old=Row();var incoming=Row(body:null);ContentPreservation.Apply(old,incoming);Assert.Equal(old.Body,incoming.Body);}
    [Theory][InlineData("Deleted")][InlineData("Removed")][InlineData("Suppressed")]
    public void TombstonesNeverRestoreText(string state){var old=Row();var incoming=Row(body:null);incoming.Availability=state;ContentPreservation.Apply(old,incoming);Assert.Null(incoming.Body);}
    [Fact] public void ExpiredAndExplicitEmptyTextAreNotRestored(){var old=Row();old.ExpiresUtc=DateTime.UtcNow.AddSeconds(-1);var incoming=Row(body:null);Engagement.Capture(incoming,default,contentStatus:"OriginalTextUnavailable");ContentPreservation.Apply(old,incoming);Assert.Null(incoming.Body);old=Row();incoming=Row(body:"");ContentPreservation.Apply(old,incoming);Assert.Equal("",incoming.Body);}
    [SqlFact] public async Task HistorySavesEveryObservationPagesAndEnforcesScopeAndLifecycle(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var store=new ContentStore(db);
        for(var i=0;i<23;i++){var post=Row();post.RetrievedUtc=DateTime.UtcNow.AddMinutes(-i);Engagement.Capture(post,JsonSerializer.SerializeToElement(new{share_count=new{count=i==0?0:i},top_reactions=new{edges=new[]{new{node=new{name="LOVE"},reaction_count=i}}}}));await store.UpsertAsync(post,default);await db.SaveChangesAsync();}
        db.ChangeTracker.Clear();var reader=new EngagementHistory(db);var first=await reader.Read("p",null,0,24,default);Assert.Equal(20,first!.Items.Length);Assert.Equal(20,first.NextOffset);Assert.Equal(0,first.Items[0].Engagement!.Metrics["shares"].Count);Assert.Single(first.Items[0].Engagement!.Reactions);
        var last=await reader.Read("p",null,20,24,default);Assert.Equal(3,last!.Items.Length);Assert.Null(last.NextOffset);
        Assert.Null(await reader.Read("p","other",0,24,default));Assert.Throws<ArgumentException>(()=>reader.Read("p",null,-1,24,default).GetAwaiter().GetResult());
        await store.SuppressAsync("p",default);Assert.Null(await reader.Read("p",null,0,24,default));Assert.Empty(await db.MetricSnapshots.ToArrayAsync());
    }
    [Fact] public void HistoryRouteIsReadOnlyForMembers(){Assert.True(BusinessAccess.MemberRoute("GET","/api/threads/p/engagement"));Assert.False(BusinessAccess.MemberRoute("POST","/api/threads/p/engagement"));}
    [Fact] public void FacebookNestedStoryKeepsScopedTextAndScalarCounts(){
        var post=Row("123");var html="<script type='application/json'>"+JsonSerializer.Serialize(new{post_id="123",comet_sections=new{content=new{story=new{message=new{text="Full nested original"},actors=new[]{new{id="author",name="Owner"}}}},feedback=new{story=new{story_ufi_container=new{story=new{feedback_context=new{feedback_target_with_context=new{comet_ufi_summary_and_actions_renderer=new{feedback=new{reaction_count=23,share_count=0,i18n_share_count="0"}}}}}}}}}})+"</script>";
        Assert.True(PostDetailsSource.Enrich(post,"123",html));Assert.Equal("Full nested original",post.Body);Assert.Equal(23,post.Score);Assert.Equal(0,Engagement.From(post)!.Metrics["shares"].Count);Assert.Equal("Owner",Engagement.From(post)!.AuthorName);
        Assert.False(PostDetailsSource.Enrich(Row("456"),"456",html));
    }
    [Fact] public void FacebookNeverTakesCountsFromAnUnrelatedFeedback(){
        var post=Row("123");var html="<script>"+JsonSerializer.Serialize(new{post_id="123",message=new{text="Same post"},feedback=new{id=Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes("feedback:999")),reaction_count=999}})+"</script>";
        Assert.True(PostDetailsSource.Enrich(post,"123",html));Assert.False(Engagement.From(post)!.Metrics.ContainsKey("reactions"));
    }
}

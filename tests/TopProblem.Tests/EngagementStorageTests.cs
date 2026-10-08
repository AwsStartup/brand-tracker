using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;
public class EngagementStorageTests
{
    [SqlFact] public async Task SqlRoundTripAndPagedReaderPreserveMetricsAndPurgeHidesThem(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var store=new ContentStore(db);var now=DateTime.UtcNow;
        var post=new Content{Id="facebook:t3_123",PostId="facebook:t3_123",ExternalId="t3_123",Source="facebook",Kind="Post",Body="Full original post",RetrievedUtc=now,ExpiresUtc=now.AddHours(1),ContentHash="p"};
        Engagement.Capture(post,JsonSerializer.SerializeToElement(new{feedback=new{share_count=new{count=8}}}));
        var reply=new Content{Id="facebook:t1_456",PostId=post.Id,ParentId=post.Id,ExternalId="t1_456",Source="facebook",Kind="Comment",Body="Original reply\nSecond line",RetrievedUtc=now,ExpiresUtc=now.AddHours(1),ContentHash="r"};
        Engagement.Capture(reply,JsonSerializer.SerializeToElement(new{feedback=new{reactors=new{count_reduced="1.2K"},top_reactions=new{edges=new[]{new{node=new{name="LOVE"},reaction_count=5}}}}}));
        await store.UpsertAsync(post,default);await store.UpsertAsync(reply,default);await db.SaveChangesAsync();db.ChangeTracker.Clear();
        var reader=new ConversationReader(db);var result=await reader.ReadAsync(post.Id,0,50,null,default);
        Assert.Equal(8,result!.Post.Engagement!.Metrics["shares"].Count);var comment=Assert.Single(result.Comments).Comment;
        Assert.Equal(reply.Body,comment.Body);Assert.Equal("1.2K",comment.Engagement!.Metrics["reactions"].Display);Assert.Null(comment.Engagement.Metrics["reactions"].Count);
        Assert.Equal(5,Assert.Single(comment.Engagement.Reactions).Value.Count);
        var stats=JsonSerializer.Serialize(await new ConversationStatistics(db).ReadAsync(post.Id,default));Assert.Contains("Engagement",stats);Assert.DoesNotContain("RawJson",stats);Assert.DoesNotContain("Full original post",stats);
        await store.SuppressAsync(reply.Id,default);result=await reader.ReadAsync(post.Id,0,50,null,default);Assert.Null(Assert.Single(result!.Comments).Comment.Engagement);
    }
}

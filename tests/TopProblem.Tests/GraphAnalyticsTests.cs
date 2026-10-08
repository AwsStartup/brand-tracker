using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class GraphAnalyticsTests
{
    private static Content Post(string id="facebook:p")=>new(){Id=id,ExternalId=id,PostId=id,Kind="Post",Source="facebook",Title="Thảo luận chi phí",Topic="Chi phí",ExpiresUtc=DateTime.UtcNow.AddHours(1)};
    private static Content Comment(Content post,string id,string text,int score=0)=>new(){Id=post.Id+":"+id,ExternalId=id,PostId=post.Id,ParentId=post.Id,Source=post.Source,Body=text,Score=score,ExpiresUtc=post.ExpiresUtc};
    private static string Json(long? shares,params ReactionValue[] reactions)=>JsonSerializer.Serialize(new EngagementInfo(DateTime.UtcNow,new(){["shares"]=new(shares)},reactions),new JsonSerializerOptions(JsonSerializerDefaults.Web));

    [Fact] public void SourceReactionsNeverBecomeAuthorSentimentOrAiLabels()
    {
        var post=Post();var c=Comment(post,"a","abc");c.RawJson="{\"engagement\":"+Json(null,new ReactionValue("SAD",new(100)))+"}";
        var foreign=Comment(post,"foreign","Tôi đã dùng và mất 3 giờ",1000);foreign.Source="youtube";
        var graph=ConversationGraph.Build(post,[c,foreign],[],"NotAnalyzed");var node=Assert.Single(graph.Nodes,n=>n.Kind=="Comment");
        Assert.Equal("Unknown",node.Assessment!.Sentiment);Assert.Empty(node.Sentiments);Assert.Equal("Unknown",node.Assessment.Authenticity);
        Assert.Equal(100,node.Engagement!.Reactions[0].Value.Count);Assert.Null(node.Engagement.Metrics["shares"].Count);
    }

    [Fact] public void ConcreteVietnameseCommentOutranksPopularEmptyAgreementAndPreservesAllRoles()
    {
        var post=Post();var value=Comment(post,"value","Tôi đã dùng app này, mỗi ngày mất 2 giờ vì bị lỗi. Tôi đã thử đổi máy nhưng vẫn lỗi.",2);
        var popular=Comment(post,"popular","haha",100000);var graph=ConversationGraph.Build(post,[value,popular],[],"NotAnalyzed");
        var node=graph.Nodes.Single(n=>n.Id==value.Id);
        Assert.True(node.Strength>graph.Nodes.Single(n=>n.Id==popular.Id).Strength);
        Assert.Equal(CommentQuality.Version,graph.RankingVersion);Assert.Equal("Candidate",node.Assessment!.Value);
        Assert.All(node.Assessment.Roles,role=>Assert.Contains(graph.Edges,e=>e.From==node.Id&&e.To==ConversationGraph.GroupId("Role",role)&&e.Type=="HAS_ROLE_CUE"));
    }

    [Fact] public void TemporalChangesRequireDistinctTimesExactSameMetricAndSamePost()
    {
        var post=Post();var t=DateTime.UtcNow.AddHours(-2);
        MetricSnapshot Row(long id,DateTime time,string json,string? content=null)=>new(){Id=id,ContentId=content??post.Id,ObservedUtc=time,EngagementJson=json};
        var rows=new[]{Row(1,t,Json(10,new ReactionValue("LOVE",new(4)))),Row(2,t.AddHours(1),Json(null,new ReactionValue("LOVE",new(3)))),Row(3,t.AddMinutes(90),Json(25,new ReactionValue("SAD",new(90)))),Row(4,t.AddMinutes(99),Json(900),"foreign")};
        var changes=GraphObservations.Changes(post,rows);
        Assert.Equal(15,Assert.Single(changes,c=>c.Metric=="shares").Delta);
        Assert.Equal(-1,Assert.Single(changes,c=>c.Metric=="reaction:LOVE").Delta);
        Assert.DoesNotContain(changes,c=>c.Metric=="reaction:SAD");
        Assert.Empty(GraphObservations.Changes(post,[rows[0],Row(5,t,Json(20))]));
        post.ExpiresUtc=DateTime.UtcNow.AddSeconds(-1);Assert.Empty(GraphObservations.Changes(post,rows));
    }

    [Fact] public void MultiPostRetainsUnanalyzedPostsAndAllocatesBoundedSpaceWithoutDanglingEdges()
    {
        var graphs=Enumerable.Range(0,8).Select(i=>{var p=Post("facebook:"+i);return ConversationGraph.Build(p,Enumerable.Range(0,240).Select(j=>Comment(p,j.ToString(),"Tôi đã dùng và mất 2 giờ vì lỗi.",j)).ToArray(),[],"NotAnalyzed");}).ToArray();
        var merged=GraphObservations.MergePosts(graphs,8);
        Assert.Equal(8,merged.Scope!.Conversations);Assert.Equal("multi-post-network",merged.GraphType);Assert.True(merged.Truncated);
        Assert.InRange(merged.Nodes.Length,8,1040);Assert.Equal(1920,merged.AvailableComments);
        Assert.All(merged.Nodes.Where(n=>n.Kind=="Post"),p=>Assert.Contains(merged.Nodes,n=>n.Kind=="Comment"&&n.PostId==p.Id));
        Assert.All(merged.Edges,e=>{Assert.Contains(merged.Nodes,n=>n.Id==e.From);Assert.Contains(merged.Nodes,n=>n.Id==e.To);});
        Assert.DoesNotContain(merged.Edges,e=>e.Type=="SIMILAR_TO");
        Assert.Equal(8,Assert.Single(merged.Nodes,n=>n.Kind=="Topic").Conversations);
    }

    [SqlFact] public async Task MultiPostReadUsesStoredDataAndRespectsCatalogAccess()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var post=Post("fixture:p");post.Source="fixture";
        db.Contents.AddRange(post,Comment(post,"a","Tôi đã dùng và mất 2 giờ vì lỗi."));await db.SaveChangesAsync();
        var model=new TestIntelligenceModel();var service=new DiscoveryNetwork(db,new ConversationGraph(db,new ThreadIntelligence(db,IntelligenceTests.Options(),model,model)));
        var result=await service.Read(new(PostIds:[post.Id]),default);Assert.Equal(1,result.ShownComments);Assert.Equal(0,model.Calls);
        await Assert.ThrowsAsync<ArgumentException>(()=>service.Read(new(PostIds:Enumerable.Repeat(post.Id,9).ToArray()),default));
        await Assert.ThrowsAsync<ArgumentException>(()=>service.Read(new([Guid.NewGuid()],[post.Id]),default));
        db.PublicCatalogOnly=true;Assert.Empty((await service.Read(new(PostIds:[post.Id]),default)).Nodes);
    }
}

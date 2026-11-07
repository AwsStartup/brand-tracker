using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;
public class DiscoveryNetworkTests
{
    private static AnalysisGraph Graph(string postId,Guid id,string stance="ReportsProblem")
    {
        var post=new Content{Id=postId,PostId=postId,Kind="Post",Source="reddit",Title="Discussion",Topic="Software",ExpiresUtc=DateTime.UtcNow.AddHours(1)};
        var c=new Content{Id=postId+":comment",PostId=postId,ParentId=postId,Source="reddit",Body="Builds are slow and block our work.",Score=20,ExpiresUtc=post.ExpiresUtc};
        var p=new ProblemCard(id,postId,c.Id,"reddit","Slow build","Performance","IT","Developers","Build",stance,"Negative",true,"tester",null,
            [new(c.Id,c.Version,"body",0,c.Body.Length,c.Body,null)],[],ContextComplete:true);
        return ConversationGraph.Build(post,[c],[p],"Complete");
    }
    private static MentionEmbedding Vector(Guid id,string space="test",float[]? vector=null)=>new(){MentionId=id,Space=space,Dimensions=2,Vector=VectorMath.Encode(vector??[1,0])};

    [Fact] public void SharedLabelsAndSimilarVectorsConnectPostsWithoutMergingOrEquatingTheirStances()
    {
        var a=Guid.NewGuid();var b=Guid.NewGuid();var result=DiscoveryNetwork.Merge([Graph("reddit:a",a),Graph("youtube:b",b,"Contradicts")],[Vector(a),Vector(b)],2);
        Assert.Equal(2,result.Scope!.Conversations);Assert.Equal(2,result.ShownProblems);
        var link=Assert.Single(result.Edges,e=>e.Type=="SIMILAR_TO");Assert.Equal(1d,link.Similarity);
        Assert.Contains(result.Edges,e=>e.Type=="CONTRADICTS");Assert.Equal(2,Assert.Single(result.Nodes,n=>n.Kind=="Category").Conversations);
        Assert.All(result.Nodes.Where(n=>n.Kind=="Problem"),n=>{Assert.NotNull(n.PostId);Assert.Equal(2,n.Conversations);});
        Assert.All(result.Edges,e=>{Assert.Contains(result.Nodes,n=>n.Id==e.From);Assert.Contains(result.Nodes,n=>n.Id==e.To);});
    }
    [Fact] public void DifferentSpacesMalformedVectorsAndArchiveDuplicatesDoNotInventSemanticLinks()
    {
        var a=Guid.NewGuid();var b=Guid.NewGuid();var graphs=new[]{Graph("reddit:a",a),Graph("youtube:b",b)};
        Assert.DoesNotContain(DiscoveryNetwork.Merge(graphs,[Vector(a),Vector(b,"other")],2).Edges,e=>e.Type=="SIMILAR_TO");
        Assert.DoesNotContain(DiscoveryNetwork.Merge(graphs,[Vector(a),Vector(b,vector:[float.NaN,0])],2).Edges,e=>e.Type=="SIMILAR_TO");
        Assert.DoesNotContain(DiscoveryNetwork.Merge(graphs,[Vector(a),Vector(b,vector:[0,1])],2).Edges,e=>e.Type=="SIMILAR_TO");
        var duplicate=DiscoveryNetwork.Merge([Graph("reddit:a",a),Graph("reddit-archive:a",b)],[Vector(a),Vector(b)],2);
        Assert.Equal(1,duplicate.Scope!.Conversations);Assert.DoesNotContain(duplicate.Edges,e=>e.Type=="SIMILAR_TO");
    }
    [Fact] public void SemanticNeighborsAreBoundedAndMissingVectorsStillAllowLabelNetwork()
    {
        var ids=Enumerable.Range(0,8).Select(_=>Guid.NewGuid()).ToArray();var graphs=ids.Select((id,i)=>Graph("reddit:"+i,id)).ToArray();
        var result=DiscoveryNetwork.Merge(graphs,ids.Select(id=>Vector(id)).ToArray(),8);
        Assert.All(result.Nodes,n=>Assert.InRange(result.Edges.Count(e=>e.Type=="SIMILAR_TO"&&(e.From==n.Id||e.To==n.Id)),0,3));
        var labels=DiscoveryNetwork.Merge(graphs,[],8);Assert.Equal(0,labels.Scope!.VectorProblems);Assert.Equal(8,labels.Scope.Conversations);
        Assert.Single(labels.Nodes,n=>n.Kind=="Category");Assert.False(labels.Truncated);
    }
    [SqlFact] public async Task ReadRevalidatesSelectedIdsAndAccessWithoutCallingAi()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;await IntelligenceTests.Seed(db);
        var model=new TestIntelligenceModel();var intelligence=new ThreadIntelligence(db,IntelligenceTests.Options(),model,model);
        var run=await intelligence.SubmitAsync("fixture:p",new(20),"network",default);await intelligence.RunAsync(run.Id,default);
        var id=(await intelligence.ViewAsync("fixture:p",default)).Problems.Single().Id;var calls=model.Calls;
        var network=new DiscoveryNetwork(db,new ConversationGraph(db,intelligence));
        var result=await network.Read(new([id,Guid.NewGuid()]),default);
        Assert.Equal(1,result.ShownProblems);Assert.True(result.Truncated);Assert.Equal(calls,model.Calls);
        db.PublicCatalogOnly=true;Assert.Empty((await network.Read(new([id]),default)).Nodes);db.PublicCatalogOnly=false;
        await db.Contents.Where(c=>c.Id=="fixture:c").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Version,c=>c.Version+1));
        Assert.Empty((await network.Read(new([id]),default)).Nodes);Assert.Equal(calls,model.Calls);
        await Assert.ThrowsAsync<ArgumentException>(()=>network.Read(new([]),default));
        await Assert.ThrowsAsync<ArgumentException>(()=>network.Read(new(Enumerable.Repeat(id,51).ToArray()),default));
        Assert.True(BusinessAccess.MemberRoute("POST","/api/discovery/network"));
        Assert.False(BusinessAccess.MemberRoute("GET","/api/discovery/network"));
    }
}

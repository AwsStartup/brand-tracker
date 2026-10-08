using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;
public class ConversationGraphTests
{
    private static Content Post()=>new(){Id="fixture:p",Source="fixture",ExternalId="p",Kind="Post",PostId="fixture:p",Title="Software discussion",Topic="Công nghệ",ExpiresUtc=DateTime.UtcNow.AddHours(1)};
    private static Content Comment(string id,int? score=0,string? parent="fixture:p",string? author="tester")=>new(){Id=id,PostId="fixture:p",ParentId=parent,Source="fixture",ExternalId=id,Body="The tool is slow and needs a faster workflow.",Score=score,Author=author,ExpiresUtc=DateTime.UtcNow.AddHours(1),SignalLabels="[\"PROBLEM_CANDIDATE\"]"};
    private static EvidenceView Quote(Content c)=>new(c.Id,c.Version,"body",0,c.Body!.Length,c.Body,null);
    private static ProblemCard Card(Content c,string stance="ReportsProblem")=>new(Guid.NewGuid(),"fixture:p",c.Id,"fixture","Slow workflow","Performance","IT","Developers","Build",stance,"Negative",true,c.Author,null,[Quote(c)],[],ContextComplete:true);
    [Fact] public void UnanalyzedThreadsHaveReplyNetworkAndHighInteractionRecommendations()
    {
        var low=Comment("fixture:low",1);var high=Comment("fixture:high",900);var reply=Comment("fixture:reply",null,high.Id);
        var graph=ConversationGraph.Build(Post(),[low,high,reply],[],"NotAnalyzed");
        Assert.Equal("NotAnalyzed",graph.Status);Assert.Equal(3,graph.ShownComments);Assert.DoesNotContain(graph.Nodes,n=>n.Kind=="Problem");
        Assert.Equal(graph.Nodes.Single(n=>n.Id==high.Id).Assessment!.Priority,graph.Nodes.Single(n=>n.Id==high.Id).Strength);
        Assert.Equal(graph.Nodes.Single(n=>n.Id==high.Id).Strength,graph.Nodes.Single(n=>n.Id==low.Id).Strength); // Reactions alone do not create substantive value.
        Assert.Equal(high.Id,graph.Recommendations[0]);Assert.Null(graph.Nodes.Single(n=>n.Id==reply.Id).SourceScore);
        Assert.Contains(graph.Edges,e=>e.From==reply.Id&&e.To==high.Id&&e.Type=="REPLIES_TO");
    }
    [Fact] public void SharedGroupsConnectDifferentProblemsWithoutMergingTheirPositions()
    {
        var a=Comment("fixture:a",20);var b=Comment("fixture:b",30);var pa=Card(a);var pb=Card(b,"Contradicts");
        pa=pa with{Claims=[new("Solution","Use a cache",[Quote(a)])]};pb=pb with{Claims=[new("Solution"," use   A cache ",[Quote(b)])]};
        var graph=ConversationGraph.Build(Post(),[a,b],[pa,pb],"Complete");
        Assert.Equal(2,graph.Nodes.Count(n=>n.Kind=="Problem"));Assert.Single(graph.Nodes,n=>n.Kind=="Category");Assert.Single(graph.Nodes,n=>n.Kind=="Solution");
        Assert.Contains(graph.Edges,e=>e.From==b.Id&&e.To=="problem:"+pb.Id&&e.Type=="CONTRADICTS"&&e.Evidence[0].Quote==b.Body);
        Assert.Equal(2,graph.Edges.Count(e=>e.Type=="PROPOSES"));
        Assert.All(graph.Edges,e=>{Assert.Contains(graph.Nodes,n=>n.Id==e.From);Assert.Contains(graph.Nodes,n=>n.Id==e.To);});
    }
    [Fact] public void ContextQuoteDoesNotInheritTheReplysContradictoryStance()
    {
        var parent=Comment("fixture:parent",99);var reply=Comment("fixture:reply",4,parent.Id);var p=Card(reply,"Contradicts") with{Evidence=[Quote(reply),Quote(parent)]};
        var graph=ConversationGraph.Build(Post(),[parent,reply],[p],"Complete");
        Assert.Contains(graph.Edges,e=>e.From==reply.Id&&e.Type=="CONTRADICTS");
        Assert.DoesNotContain(graph.Edges,e=>e.From==parent.Id&&e.Type=="CONTRADICTS");
        Assert.Contains(graph.Edges,e=>e.From==parent.Id&&e.To=="problem:"+p.Id&&e.Type=="EVIDENCE_FOR");
    }
    [Fact] public void DuplicateQuotesDoNotInflateEvidenceOrPeopleAndStaleEvidenceIsRemoved()
    {
        var a=Comment("fixture:a",50);var p=Card(a);var duplicate=p with{Evidence=[Quote(a),Quote(a)]};
        var original=ConversationGraph.Build(Post(),[a],[p],"Complete").Nodes.Single(n=>n.Kind=="Problem");
        var node=ConversationGraph.Build(Post(),[a],[duplicate],"Complete").Nodes.Single(n=>n.Kind=="Problem");
        Assert.Equal(original.Strength,node.Strength);Assert.Equal(1,node.KnownAccounts);Assert.Equal(1,node.EvidenceComments);
        a.Version++;Assert.DoesNotContain(ConversationGraph.Build(Post(),[a],[p],"Complete").Nodes,n=>n.Kind=="Problem");
    }
    [Fact] public void ExpiredForeignAndPurgedRowsNeverLeakIntoGraphOrRanking()
    {
        var expired=Comment("fixture:expired",10000);var p=Card(expired);expired.ExpiresUtc=DateTime.UtcNow.AddMinutes(-1);
        var foreign=Comment("fixture:foreign",20000);foreign.PostId="other:p";var purge=Comment("fixture:purge");purge.FilterDecision="Purge";
        var graph=ConversationGraph.Build(Post(),[expired,foreign,purge],[p],"Obsolete");
        Assert.Single(graph.Nodes);Assert.Empty(graph.Recommendations);
        var post=Post();post.ExpiresUtc=DateTime.UtcNow.AddMinutes(-1);Assert.Empty(ConversationGraph.Build(post,[],[],"Complete").Nodes);
    }
    [Fact] public void MissingParentsAreNotFabricatedAndLargeNetworksAreExplicitlyLimited()
    {
        var rows=Enumerable.Range(0,300).Select(i=>Comment("fixture:"+i,i,"fixture:missing")).ToArray();
        var graph=ConversationGraph.Build(Post(),rows,[],"NotAnalyzed");
        Assert.True(graph.Truncated);Assert.Equal(300,graph.AvailableComments);Assert.Equal(180,graph.ShownComments);
        Assert.DoesNotContain(graph.Nodes,n=>n.Id=="fixture:missing");Assert.Contains(graph.Edges,e=>e.Type=="IN_THREAD");
        Assert.All(graph.Nodes.Where(n=>n.Kind=="Comment"),n=>Assert.False(n.ContextComplete));
        Assert.Equal("fixture:299",graph.Recommendations[0]);Assert.All(graph.Nodes,n=>Assert.InRange(n.Strength,0,100));
    }
    [SqlFact] public async Task ReadGraphDoesNotCallAiAndRespectsPublicCatalogAndRetention()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;db.Contents.AddRange(Post(),Comment("fixture:a",42));await db.SaveChangesAsync();
        var model=new TestIntelligenceModel();var intelligence=new ThreadIntelligence(db,IntelligenceTests.Options(),model,model);var service=new ConversationGraph(db,intelligence);
        Assert.Equal(1,(await service.Read("fixture:p",default)).ShownComments);Assert.Equal(0,model.Calls);
        db.PublicCatalogOnly=true;Assert.Empty((await service.Read("fixture:p",default)).Nodes);Assert.Equal(0,model.Calls);
    }
}

using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
using TopProblem.Api;

namespace TopProblem.Tests;

public class ConversationReaderTests
{
    private static CommentView Comment(string id, string? parent, int? score) => new(id,parent,1,"Resolved",id,id,score,null,null,"Keep",[]);

    [Fact]
    public void ScoreRanksSiblingsWhileRepliesStayWithTheirParent()
    {
        var result=ConversationReader.Order([Comment("low","post",1),Comment("high","post",20),
            Comment("reply-low","high",3),Comment("reply-top","high",100),Comment("nested","reply-top",1),
            Comment("unknown","post",null),Comment("negative","post",-4)],"post");
        Assert.Equal(new[]{"high","reply-top","nested","reply-low","low","negative","unknown"},result.Select(c=>c.Comment.Id));
        Assert.Equal(new[]{0,1,2,1,0,0,0},result.Select(c=>c.DisplayDepth));
        Assert.Equal("reply-top",result[2].ParentAuthor);
    }

    [Fact]
    public void MissingParentsCyclesAndDeepBranchesDoNotLoseOrRepeatComments()
    {
        var comments=new List<CommentView>{Comment("orphan","missing",1),Comment("a","b",2),Comment("b","a",3),Comment("self","self",0)};
        for(var i=0;i<2000;i++)comments.Add(Comment("deep"+i,i==0?"post":"deep"+(i-1),1));
        var result=ConversationReader.Order(comments,"post");
        Assert.Equal(comments.Count,result.Count);Assert.Equal(comments.Count,result.Select(c=>c.Comment.Id).Distinct().Count());
        Assert.Equal(1999,result.Single(c=>c.Comment.Id=="deep1999").DisplayDepth);
    }

    [Fact]
    public void MembersCanReadCommentPagesButCannotWriteThroughTheReadRoute()
    {
        Assert.True(BusinessAccess.MemberRoute("GET","/api/threads/reddit%3At3_post/comments"));
        Assert.False(BusinessAccess.MemberRoute("POST","/api/threads/reddit%3At3_post/comments"));
    }

    [SqlFact]
    public async Task GroupedSearchAndPagesReadOnePostAndOnlyFiftyCommentBodies()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var now=DateTime.UtcNow;
        Content Row(string id,string kind,string? parent,int? score,string body)=>new(){Id=id,ExternalId=id,Source="fixture",Kind=kind,
            PostId="post",ParentId=parent,Score=score,Author=id,Body=body,Title=kind=="Post"?"Article title":null,CreatedUtc=now,RetrievedUtc=now,ExpiresUtc=now.AddHours(2)};
        db.Contents.Add(Row("post","Post",null,10,"Article body"));
        for(var i=0;i<123;i++)db.Contents.Add(Row("c"+i.ToString("D3"),"Comment","post",123-i,"matching needle "+i));
        db.Contents.Add(Row("reply","Comment","c000",999,"nested reply"));await db.SaveChangesAsync();
        var search=await new Queries(db,new()).SearchAsync(new(Q:"needle",GroupThreads:true),default);
        Assert.Equal(1,search.Total);Assert.Single(search.Items);Assert.Equal("Post",search.Items[0].Kind);Assert.Equal(124,search.Items[0].CommentCount);
        var reader=new ConversationReader(db);var first=await reader.ReadAsync("post",0,50,null,default);
        Assert.NotNull(first);Assert.Equal(50,first.Comments.Count);Assert.Equal(50,first.NextOffset);
        Assert.Equal(new[]{"c000","reply","c001"},first.Comments.Take(3).Select(c=>c.Comment.Id));
        Assert.Equal(1,first.Comments[1].DisplayDepth);Assert.Equal("c000",first.Comments[1].ParentAuthor);
        var second=await reader.ReadAsync("post",50,50,null,default);var third=await reader.ReadAsync("post",100,50,null,default);
        Assert.Equal(50,second!.Comments.Count);Assert.Equal(24,third!.Comments.Count);Assert.Null(third.NextOffset);
        Assert.Equal(124,first.Comments.Concat(second.Comments).Concat(third.Comments).Select(c=>c.Comment.Id).Distinct().Count());
        var focused=await reader.ReadAsync("post",0,50,"c120",default);Assert.Equal(100,focused!.Offset);Assert.Contains(focused.Comments,c=>c.Comment.Id=="c120");
        await Assert.ThrowsAsync<ArgumentException>(()=>reader.ReadAsync("post",0,51,null,default));
        await db.Contents.Where(c=>c.Id=="c000").ExecuteUpdateAsync(s=>s.SetProperty(c=>c.ExpiresUtc,now.AddMinutes(-1)));
        var expired=await reader.ReadAsync("post",0,50,"c000",default);var hidden=expired!.Comments.Single(c=>c.Comment.Id=="c000").Comment;
        Assert.Null(hidden.Body);Assert.Null(hidden.Author);Assert.Null(hidden.Score);
    }
}

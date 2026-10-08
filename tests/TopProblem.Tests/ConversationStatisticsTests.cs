using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ConversationStatisticsTests
{
    [Fact]
    public void StatisticsAreReadOnlyForMembers()
    {
        Assert.True(BusinessAccess.MemberRoute("GET", "/api/threads/reddit%3At3_post/statistics"));
        Assert.False(BusinessAccess.MemberRoute("POST", "/api/threads/reddit%3At3_post/statistics"));
        Assert.False(BusinessAccess.MemberRoute("GET", "/api/threads/post/statistics/extra"));
    }

    [SqlFact]
    public async Task StatisticsAggregateAvailableRowsWithoutReturningCommentContent()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; var now = DateTime.UtcNow;
        Content Row(string id, string kind, string? parent, int? score, string? author) => new() {
            Id=id, ExternalId=kind=="Post"?"t3_post":id, Source="reddit", Kind=kind, PostId="post",
            ParentId=parent, Score=score, Author=author, Body="PRIVATE_BODY_SENTINEL", RawJson="SECRET_RAW_SENTINEL",
            CreatedUtc=now, RetrievedUtc=now, ExpiresUtc=now.AddHours(1)
        };
        db.Contents.AddRange(Row("post","Post",null,0,"owner"),Row("root","Comment","post",10,"reader"),
            Row("reply","Comment","root",-2,"reader"),Row("unknown","Comment",null,null,null));
        var expired=Row("expired","Comment","post",1000,"expired-author");expired.ExpiresUtc=now.AddMinutes(-1);
        var removed=Row("removed","Comment","post",1000,"removed-author");removed.Availability="Deleted";
        db.Contents.AddRange(expired,removed);
        db.CrawlRuns.Add(new(){Source="reddit",PostExternalId="post",IdempotencyKey="statistics",RequestHash="hash",State="Partial",ErrorCode="CommentBudget"});
        await db.SaveChangesAsync();
        var reader=new ConversationStatistics(db);
        var result=await reader.ReadAsync("post",default);Assert.NotNull(result);
        var json=JsonSerializer.SerializeToElement(result,new JsonSerializerOptions(JsonSerializerDefaults.Web));
        var metrics=json.GetProperty("metrics");
        Assert.Equal(3,metrics.GetProperty("comments").GetInt32());
        Assert.Equal(1,metrics.GetProperty("rootComments").GetInt32());
        Assert.Equal(1,metrics.GetProperty("replyComments").GetInt32());
        Assert.Equal(1,metrics.GetProperty("unknownParentComments").GetInt32());
        Assert.Equal(1,metrics.GetProperty("knownParticipants").GetInt32());
        Assert.Equal(1,metrics.GetProperty("unknownAuthorComments").GetInt32());
        Assert.Equal(2,metrics.GetProperty("scoredComments").GetInt32());
        Assert.Equal(10,metrics.GetProperty("topCommentScore").GetInt32());
        Assert.Equal(4,metrics.GetProperty("averageCommentScore").GetDouble());
        Assert.Equal("Partial",json.GetProperty("collection").GetProperty("state").GetString());
        Assert.Equal(0,json.GetProperty("post").GetProperty("sourceScore").GetInt32());
        Assert.DoesNotContain("SENTINEL",json.GetRawText());
        Assert.False(json.TryGetProperty("comments",out _));
        Assert.Null(await reader.ReadAsync("missing",default));
        await db.Contents.Where(c=>c.Kind=="Comment").ExecuteDeleteAsync();
        json=JsonSerializer.SerializeToElement(await reader.ReadAsync("post",default),new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.Equal(0,json.GetProperty("metrics").GetProperty("comments").GetInt32());
        Assert.Equal(JsonValueKind.Null,json.GetProperty("metrics").GetProperty("topCommentScore").ValueKind);
        await db.Contents.Where(c=>c.Id=="post").ExecuteUpdateAsync(s=>s.SetProperty(c=>c.ExpiresUtc,now.AddMinutes(-1)));
        Assert.Null(await reader.ReadAsync("post",default));
    }

    [SqlFact]
    public async Task StatisticsHonorPublicCatalogVisibility()
    {
        await using var fixture=await SqlTestDb.CreateAsync(); var db=fixture.Db;
        db.Contents.Add(new(){Id="private-post",ExternalId="private-post",Source="legacy",Kind="Post",ExpiresUtc=DateTime.UtcNow.AddHours(1)});
        await db.SaveChangesAsync();db.PublicCatalogOnly=true;
        Assert.Null(await new ConversationStatistics(db).ReadAsync("private-post",default));
    }
}

using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ConversationSortingTests
{
    [SqlFact]
    public async Task NewestUsesCaptureFallbackBeforePagingAndHasStableTies()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var now = DateTime.UtcNow;
        Content Post(string id, DateTime? published, DateTime captured) => new() {
            Id=id, ExternalId=id, PostId=id, Kind="Post", Source="fixture", Body="needle",
            CreatedUtc=published, RetrievedUtc=captured, ExpiresUtc=now.AddHours(1) };
        f.Db.Contents.AddRange(Post("old",now.AddDays(-3),now), Post("new",now.AddMinutes(-2),now),
            Post("missing-b",null,now.AddMinutes(-1)),Post("missing-a",null,now.AddMinutes(-1)));
        await f.Db.SaveChangesAsync();
        var query = new Queries(f.Db,new());
        var first = await query.SearchAsync(new(Q:"needle",GroupThreads:true,PageSize:2),default);
        var second = await query.SearchAsync(new(Q:"needle",GroupThreads:true,PageSize:2,Page:2),default);
        Assert.Equal(new[]{"missing-a","missing-b","new","old"}, first.Items.Concat(second.Items).Select(c=>c.Id));
        Assert.Null(first.Items[0].CreatedUtc);
        Assert.Equal(now.AddMinutes(-1),first.Items[0].RetrievedUtc);
        var collected = await query.SearchAsync(new(GroupThreads:true,Sort:"collected"),default);
        Assert.Equal(new[]{"new","old","missing-a","missing-b"},collected.Items.Select(c=>c.Id));
    }

    [SqlFact]
    public async Task CommentMatchesUsePostDateAndInvalidSortIsRejected()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var now = DateTime.UtcNow;
        foreach(var (id,days) in new[]{("older",-10),("newer",-1)}){
            f.Db.Contents.Add(new(){Id=id,PostId=id,ExternalId=id,Kind="Post",Source="fixture",CreatedUtc=now.AddDays(days),RetrievedUtc=now,ExpiresUtc=now.AddHours(1)});
            f.Db.Contents.Add(new(){Id=id+"-comment",PostId=id,ExternalId=id+"-comment",Source="fixture",Body="needle",CreatedUtc=now.AddDays(-days),RetrievedUtc=now,ExpiresUtc=now.AddHours(1)});
        }
        await f.Db.SaveChangesAsync();var query=new Queries(f.Db,new());
        Assert.Equal(new[]{"newer","older"},(await query.SearchAsync(new(Q:"needle",GroupThreads:true),default)).Items.Select(c=>c.Id));
        await Assert.ThrowsAsync<ArgumentException>(()=>query.SearchAsync(new(Sort:"random"),default));
    }
}

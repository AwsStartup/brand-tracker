using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class TopicFollowPaginationTests
{
    private static TopicFollowService Service(ProblemDbContext db) => new(db, new(db, new()), new(), new(), new(), new(), new ConfigurationBuilder().Build());
    private static JsonElement Json(object value) => JsonSerializer.SerializeToElement(value, Intelligence.Json);
    private static Guid[] Ids(JsonElement value) => value.GetProperty("cycles").EnumerateArray().Select(c => c.GetProperty("runId").GetGuid()).ToArray();
    private static Guid? Next(JsonElement value) => value.GetProperty("nextBefore").ValueKind == JsonValueKind.Null ? null : value.GetProperty("nextBefore").GetGuid();
    private static async Task<ResearchTopic> Seed(ProblemDbContext db, int count)
    {
        var user = new BusinessUser { Email = Guid.NewGuid() + "@example.test" };
        WorkspaceProvisioning.AddDefault(db,user);
        var topic = new ResearchTopic { Id = Guid.NewGuid(), UserId = user.Id, Name = "Theo dõi", Question = "Khó khăn của khách hàng?" };
        db.AddRange(user, topic, new TopicFollow { TopicId = topic.Id });
        var now = DateTime.UtcNow.AddDays(-1);
        for (var i = 0; i < count; i++)
        {
            var run = new LiveResearchRun { OwnerKey = user.Id.ToString("N"), UserId = user.Id, RequestKey = Guid.NewGuid().ToString(), State = "Complete" };
            db.Add(run); db.Add(new TopicFollowCycle { TopicId = topic.Id, RunId = run.Id, State = "Complete", CreatedUtc = now.AddHours(-(i / 25)),
                CompletedUtc = now, NewPosts = i % 3 == 0 ? 0 : 1, ReadUtc = i % 2 == 0 ? now : null });
        }
        await db.SaveChangesAsync(); return topic;
    }

    [SqlFact] public async Task CursorPagesRemainStableAcrossNewCyclesAndEqualTimestamps()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Seed(f.Db, 45); var s = Service(f.Db);
        var expected = await f.Db.Set<TopicFollowCycle>().Where(c => c.TopicId == t.Id).OrderByDescending(c => c.CreatedUtc).ThenByDescending(c => c.RunId).Select(c => c.RunId).ToArrayAsync();
        var first = Json(await s.Read(t.Id, t.UserId, default)); Assert.Equal(expected.Take(20), Ids(first)); Assert.Equal(expected[19], Next(first));
        var run = new LiveResearchRun { UserId = t.UserId, OwnerKey = t.UserId.ToString("N"), RequestKey = "newer", State = "Complete" };
        f.Db.Add(run); f.Db.Add(new TopicFollowCycle { TopicId = t.Id, RunId = run.Id, CreatedUtc = DateTime.UtcNow, NewPosts = 1 }); await f.Db.SaveChangesAsync();
        var second = Json(await s.Read(t.Id, t.UserId, default, Next(first))); Assert.Equal(expected.Skip(20).Take(20), Ids(second));
        var third = Json(await s.Read(t.Id, t.UserId, default, Next(second))); Assert.Equal(expected.Skip(40), Ids(third)); Assert.Null(Next(third));
        Assert.Equal(45, Ids(first).Concat(Ids(second)).Concat(Ids(third)).Distinct().Count());
        Assert.Equal(run.Id, Ids(Json(await s.Read(t.Id, t.UserId, default)))[0]);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await f.Db.Set<ProviderCall>().ToArrayAsync());
    }

    [SqlFact] public async Task FiltersPagePastTwentyAndKeepAnchorValidAfterItIsRead()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Seed(f.Db, 90); var s = Service(f.Db);
        var expected = await f.Db.Set<TopicFollowCycle>().Where(c => c.TopicId == t.Id && c.NewPosts + c.ChangedPosts > 0 && c.ReadUtc == null)
            .OrderByDescending(c => c.CreatedUtc).ThenByDescending(c => c.RunId).Select(c => c.RunId).ToArrayAsync();
        var first = Json(await s.Read(t.Id, t.UserId, default, filter: "unread")); Assert.Equal(30, first.GetProperty("unread").GetInt32());
        Assert.Equal(expected.Take(20), Ids(first)); var anchor = Next(first)!.Value;
        await s.MarkRead(t.Id, anchor, t.UserId, default);
        var second = Json(await s.Read(t.Id, t.UserId, default, anchor, "unread")); Assert.Equal(expected.Skip(20), Ids(second)); Assert.Null(Next(second));
        Assert.Equal(29, second.GetProperty("unread").GetInt32());
        var changes = Json(await s.Read(t.Id, t.UserId, default, filter: "changes")); Assert.All(changes.GetProperty("cycles").EnumerateArray(), c => Assert.True(c.GetProperty("newPosts").GetInt32() > 0));
    }

    [SqlFact] public async Task CursorCannotExposeAnotherTopicAndInvalidFiltersAreRejected()
    {
        await using var f = await SqlTestDb.CreateAsync(); var t = await Seed(f.Db, 1); var foreign = await Seed(f.Db, 1); var s = Service(f.Db);
        var foreignRun = await f.Db.Set<TopicFollowCycle>().Where(c => c.TopicId == foreign.Id).Select(c => c.RunId).SingleAsync();
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Read(t.Id, t.UserId, default, foreignRun))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => s.Read(t.Id, foreign.UserId, default))).Status);
        await Assert.ThrowsAsync<ArgumentException>(() => s.Read(t.Id, t.UserId, default, filter: "unknown"));
        var own = Ids(Json(await s.Read(t.Id, t.UserId, default)))[0];
        var last = Json(await s.Read(t.Id, t.UserId, default, own)); Assert.Empty(Ids(last)); Assert.Null(Next(last));
    }
}

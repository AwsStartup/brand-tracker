using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class FeedbackReviewTests
{
    private static FeedbackReviewService Service(ProblemDbContext db) => new(db, new(db));
    private static JsonElement Json(object value) => JsonSerializer.SerializeToElement(value, Intelligence.Json);
    private static async Task<(BusinessUser Owner, Guid Brand, Guid OtherBrand)> Seed(ProblemDbContext db)
    {
        var user = await new AccountService(db, new(db, new())).Register(new(Guid.NewGuid()+"@example.test", "Review", "review-evidence-password-123"), default, "Admin");
        var brand = Guid.NewGuid(); var other = Guid.NewGuid(); var crm = new CrmService(db);
        await crm.SaveBrand(brand, user.Id, new("AWS"), default); await crm.SaveBrand(other, user.Id, new("FPT Software"), default);
        db.AddRange(IntelligenceTests.Rows()); await db.SaveChangesAsync(); await WorkspaceContentFixture.Grant(db, user.Id, "fixture:p");
        WorkspaceContentAccess.Bind(db, await WorkspaceContentAccess.DefaultAsync(db, user.Id, default), user.Id);
        return (user, brand, other);
    }
    private static async Task<FeedbackChange> Change(ProblemDbContext db, string id = "fixture:c", int revision = 0, string decision = "Include")
    {
        var content = await db.Contents.AsNoTracking().SingleAsync(c => c.Id == id);
        return new(id, revision, ContentRevisions.Observation(content), decision, "Relevant", "Mixed", "Complaint", "Hỗ trợ", ["tiếng Việt"], "Cần đọc nguồn");
    }
    private static async Task<Guid> Freeze(ProblemDbContext db, Guid actor, Guid brand)
    {
        var service = Service(db); var preview = await service.Preview(actor, "fixture:p", brand, default);
        var result = Json(await service.Snapshot(actor, "fixture:p", new(brand, preview.Hash, preview.Items.Where(i => i.ContextOnly).Select(i => i.ContentId).ToArray()), default));
        return result.GetProperty("id").GetGuid();
    }

    [SqlFact]
    public async Task DefaultsAreUnknownAndAnnotationsAreBrandSpecificAndNeverChangeSource()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand, other) = await Seed(f.Db);
        var before = await f.Db.Contents.AsNoTracking().SingleAsync(c => c.Id == "fixture:c");
        var read = Json(await Service(f.Db).Read(user.Id, "fixture:p", brand, 0, default));
        Assert.Equal("NeedsReview", read.GetProperty("rows")[0].GetProperty("decision").GetString());
        Assert.Equal("Unknown", read.GetProperty("rows")[0].GetProperty("sentiment").GetString());
        await Service(f.Db).Save(user.Id, "fixture:p", new(brand, "save-1", [await Change(f.Db)]), default);
        Assert.Equal("Mixed", (await f.Db.Set<FeedbackAnnotation>().SingleAsync()).Sentiment);
        var otherRead = Json(await Service(f.Db).Read(user.Id, "fixture:p", other, 0, default));
        Assert.Equal(0, otherRead.GetProperty("counts").GetProperty("included").GetInt32());
        Assert.Equal(ContentRevisions.Observation(before), ContentRevisions.Observation(await f.Db.Contents.AsNoTracking().SingleAsync(c => c.Id == before.Id)));
        Assert.Empty(await f.Db.ResearchAnswerRuns.ToArrayAsync()); Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact]
    public async Task BulkReceiptReplaysAndRejectsChangedPayloadAndStaleAnnotationOrSource()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand, _) = await Seed(f.Db); var change = await Change(f.Db);
        var input = new FeedbackBulkInput(brand, "receipt", [change]); await Service(f.Db).Save(user.Id, "fixture:p", input, default);
        Assert.True(Json(await Service(f.Db).Save(user.Id, "fixture:p", input, default)).GetProperty("replayed").GetBoolean());
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Save(user.Id, "fixture:p", input with { Changes = [change with { Sentiment = "Negative" }] }, default))).Status);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Save(user.Id, "fixture:p", input with { OperationKey = "new" }, default))).Status);
        await f.Db.Contents.Where(c => c.Id == change.Id).ExecuteUpdateAsync(p => p.SetProperty(c => c.Body, "Changed original"));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Save(user.Id, "fixture:p", new(brand, "changed-source", [change with { Revision = 1 }]), default))).Status);
        Assert.Single(await f.Db.Set<FeedbackAnnotation>().ToArrayAsync());
    }

    [SqlFact]
    public async Task SnapshotRequiresExplicitContextAndRejectsChangedContentAnnotationsAndBrand()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand, _) = await Seed(f.Db); await Service(f.Db).Save(user.Id, "fixture:p", new(brand, "first", [await Change(f.Db)]), default);
        var preview = await Service(f.Db).Preview(user.Id, "fixture:p", brand, default);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Snapshot(user.Id, "fixture:p", new(brand, preview.Hash, []), default))).Status);
        var id = await Freeze(f.Db, user.Id, brand); var evidence = await ReviewSnapshots.Load(f.Db, id, default);
        Assert.Single(evidence.Anchors); Assert.Empty(evidence.Context); Assert.DoesNotContain("Tell us", evidence.Snapshot.ItemsJson);
        await Service(f.Db).Save(user.Id, "fixture:p", new(brand, "change", [await Change(f.Db, revision: 1)]), default);
        Assert.Equal("ReviewSnapshotStale", (await Assert.ThrowsAsync<AnalysisException>(() => ReviewSnapshots.Load(f.Db, id, default))).Message);
        var second = await Freeze(f.Db, user.Id, brand);
        await f.Db.Set<CrmBrand>().Where(b => b.Id == brand).ExecuteUpdateAsync(p => p.SetProperty(b => b.Revision, b => b.Revision + 1));
        Assert.Equal("ReviewSnapshotStale", (await Assert.ThrowsAsync<AnalysisException>(() => ReviewSnapshots.Load(f.Db, second, default))).Message);
    }

    [SqlFact]
    public async Task ExcludedParentMissingContextAndCyclesBlockPreflight()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand, _) = await Seed(f.Db);
        f.Db.Add(new Content { Id = "fixture:reply", ExternalId = "reply", Source = "fixture", PostId = "fixture:p", ParentId = "fixture:c", Body = "The reply", ExpiresUtc = DateTime.UtcNow.AddHours(1) }); await f.Db.SaveChangesAsync();
        await Service(f.Db).Save(user.Id, "fixture:p", new(brand, "initial", [await Change(f.Db, decision:"Exclude"), await Change(f.Db,"fixture:reply")]), default);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Preview(user.Id, "fixture:p", brand, default))).Status);
        await Service(f.Db).Save(user.Id, "fixture:p", new(brand, "parent", [await Change(f.Db, revision:1,decision:"NeedsReview")]), default);
        var preview = await Service(f.Db).Preview(user.Id, "fixture:p", brand, default); Assert.Contains(preview.Items, i => i.ContentId == "fixture:c" && i.ContextOnly);
        await f.Db.Contents.Where(c => c.Id == "fixture:reply").ExecuteUpdateAsync(p => p.SetProperty(c => c.ParentId, "fixture:reply"));
        await Service(f.Db).Save(user.Id, "fixture:p", new(brand, "cycle", [await Change(f.Db,"fixture:reply",1)]), default);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Preview(user.Id, "fixture:p", brand, default))).Status);
    }

    [SqlFact]
    public async Task AdminCannotReadForeignBrandOrSnapshotAndRevocationInvalidatesOwnSnapshot()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand, _) = await Seed(f.Db);
        await Service(f.Db).Save(user.Id, "fixture:p", new(brand, "initial", [await Change(f.Db)]), default); var id = await Freeze(f.Db, user.Id, brand);
        var foreign = await new AccountService(f.Db, new(f.Db,new())).Register(new(Guid.NewGuid()+"@example.test", "Other admin", "review-evidence-password-123"),default,"Admin");
        WorkspaceContentAccess.Bind(f.Db, await WorkspaceContentAccess.DefaultAsync(f.Db, foreign.Id, default), foreign.Id);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => Service(f.Db).Read(foreign.Id, "fixture:p", brand, 0, default))).Status);
        Assert.Equal("ReviewSnapshotNotFound", (await Assert.ThrowsAsync<AnalysisException>(() => ReviewSnapshots.Load(f.Db, id, default))).Message);
        WorkspaceContentAccess.Bind(f.Db, await WorkspaceContentAccess.DefaultAsync(f.Db, user.Id, default), user.Id);
        await f.Db.WorkspaceContentGrants.Where(g => g.WorkspaceId == f.Db.ContentWorkspaceId).ExecuteUpdateAsync(p => p.SetProperty(g => g.Status, "Revoked").SetProperty(g => g.RevokedUtc, DateTime.UtcNow));
        Assert.Equal("ReviewSnapshotStale", (await Assert.ThrowsAsync<AnalysisException>(() => ReviewSnapshots.Load(f.Db, id, default))).Message);
    }
}

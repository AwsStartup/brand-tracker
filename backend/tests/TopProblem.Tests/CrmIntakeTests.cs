using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class CrmIntakeTests
{
    private static async Task<(Guid User, Guid Brand)> Seed(ProblemDbContext db, bool reviewed = true)
    {
        var user = await new AccountService(db, new(db, new())).Register(new(Guid.NewGuid() + "@example.test", "Intake", "intake-test-password-123"), default, "Member");
        var brand = Guid.NewGuid(); await new CrmService(db).SaveBrand(brand, user.Id, new("AWS"), default);
        var rows = IntelligenceTests.Rows(); foreach (var row in rows) row.Source = "youtube";
        db.AddRange(rows); await db.SaveChangesAsync(); await WorkspaceContentFixture.Grant(db, user.Id, "fixture:p");
        WorkspaceContentAccess.Bind(db, await WorkspaceContentAccess.DefaultAsync(db, user.Id, default), user.Id);
        if (reviewed) await Review(db, user.Id, brand);
        return (user.Id, brand);
    }
    private static async Task Review(ProblemDbContext db, Guid user, Guid brand, int revision = 0, string decision = "Include")
    {
        var content = await db.Contents.AsNoTracking().SingleAsync(x => x.Id == "fixture:c");
        await new FeedbackReviewService(db, new(db)).Save(user, "fixture:p", new(brand, Guid.NewGuid().ToString(), [new("fixture:c", revision, ContentRevisions.Observation(content), decision, "Relevant")]), default);
    }
    private static CrmIntakeSelection Selection(Guid brand, Guid? issue = null) => new(brand, "fixture:p", ["fixture:c"], issue);
    private static async Task<CrmIntakeInput> Input(ProblemDbContext db, Guid user, Guid brand, Guid? issue = null)
    {
        var selected = Selection(brand, issue); var preview = await new CrmIntakeService(db).Preview(user, selected, default);
        return new(selected, preview.Hash, "Cải thiện hỗ trợ AWS", ActionTitle: "Đối chiếu phản hồi với đội hỗ trợ");
    }
    private static Task<BusinessException> Error(Func<Task> action) => Assert.ThrowsAsync<BusinessException>(action);

    [Fact]
    public void MemberRoutesOnlyAdmitIntakePreviewAndGuidCommit()
    {
        Assert.True(BusinessAccess.MemberRoute("POST", "/api/crm/intakes/preview"));
        Assert.True(BusinessAccess.MemberRoute("PUT", "/api/crm/intakes/" + Guid.NewGuid()));
        Assert.False(BusinessAccess.MemberRoute("GET", "/api/crm/intakes/preview"));
        Assert.False(BusinessAccess.MemberRoute("PUT", "/api/crm/intakes/all"));
        Assert.False(BusinessAccess.MemberRoute("DELETE", "/api/crm/intakes/" + Guid.NewGuid()));
    }

    [SqlFact]
    public async Task ReviewedFeedbackBecomesSourceLinkedCaseAndActionWithoutAiOrCopiedSocialText()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db);
        var input = await Input(f.Db, user, brand); var id = Guid.NewGuid(); var service = new CrmIntakeService(f.Db);
        var result = await service.Commit(user, id, input, default); Assert.Equal(id, result.CaseId); Assert.Equal(1, result.AddedEvidence);
        var detail = await new CrmService(f.Db).Read(id, user, default);
        Assert.Equal("New", detail.Record.Stage); Assert.Single(detail.Actions); Assert.Equal("Todo", detail.Actions[0].Status);
        var evidence = Assert.Single(detail.Evidence); Assert.Equal("Fresh", evidence.Source!.Status);
        Assert.Equal("fixture:c", evidence.Source.ContentId); Assert.Contains("two hours", evidence.Source.Quote);
        Assert.Equal("", evidence.Url); Assert.DoesNotContain("two hours", evidence.Note);
        var stored = await f.Db.Set<CrmEvidenceSource>().SingleAsync(); Assert.DoesNotContain("two hours", stored.DependenciesJson);
        Assert.Equal(evidence.Source.Quote!.Length, stored.SpanLength); Assert.Equal("Body", stored.Field);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await f.Db.ResearchAnswerRuns.ToArrayAsync());
        Assert.Equal(409, (await Error(() => new CrmService(f.Db).SaveCase(id, user, new(brand, detail.Record.Title, Stage: "Resolved", Resolution: "Đã xử lý và đo lại hiệu quả.", Revision: detail.Record.Revision), default))).Status);
        var action = detail.Actions[0]; await new CrmService(f.Db).SaveAction(id, action.Id, user, new(action.Title, Status: "Done", Revision: action.Revision), default);
        detail = await new CrmService(f.Db).Read(id, user, default);
        await new CrmService(f.Db).SaveCase(id, user, new(brand, detail.Record.Title, Stage: "Resolved", Resolution: "Đã xử lý và đo lại hiệu quả.", Revision: detail.Record.Revision), default);
    }

    [SqlFact]
    public async Task LostAcknowledgmentReplaysAndChangedPayloadCannotReuseOperation()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db); var service = new CrmIntakeService(f.Db);
        var input = await Input(f.Db, user, brand); var id = Guid.NewGuid(); await service.Commit(user, id, input, default);
        // Replay still works after the source expires; it acknowledges a committed operation without new evidence.
        await f.Db.Contents.Where(x => x.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(x => x.ExpiresUtc, DateTime.UtcNow.AddDays(-1)));
        Assert.True((await service.Commit(user, id, input, default)).Replayed);
        Assert.Equal(409, (await Error(() => service.Commit(user, id, input with { Title = "Changed" }, default))).Status);
        Assert.Single(await f.Db.Set<CrmCase>().ToArrayAsync()); Assert.Single(await f.Db.Set<CrmAction>().ToArrayAsync());
        Assert.Single(await f.Db.Set<CrmIntake>().ToArrayAsync()); Assert.Equal(3, await f.Db.Set<CrmActivity>().CountAsync());
    }

    [SqlFact]
    public async Task PreviewRejectsUnreviewedExcludedStaleForeignThreadAndOversizedSelection()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db, false); var service = new CrmIntakeService(f.Db);
        Assert.Equal(409, (await Error(() => service.Preview(user, Selection(brand), default))).Status);
        await Review(f.Db, user, brand, decision: "Exclude"); Assert.Equal(409, (await Error(() => service.Preview(user, Selection(brand), default))).Status);
        await Review(f.Db, user, brand, 1); await f.Db.Contents.Where(x => x.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(x => x.Body, "Edited source"));
        Assert.Equal(409, (await Error(() => service.Preview(user, Selection(brand), default))).Status);
        Assert.Equal(404, (await Error(() => service.Preview(user, Selection(brand) with { PostId = "other:p" }, default))).Status);
        await Assert.ThrowsAsync<ArgumentException>(() => service.Preview(user, Selection(brand) with { ContentIds = ["fixture:c", "fixture:c"] }, default));
        await Assert.ThrowsAsync<ArgumentException>(() => service.Preview(user, Selection(brand) with { ContentIds = Enumerable.Range(0, 21).Select(x => "c" + x).ToArray() }, default));
        Assert.Empty(await f.Db.Set<CrmCase>().ToArrayAsync());
    }

    [SqlFact]
    public async Task SourceReviewBrandAndTargetChangesInvalidatePreviewWithoutOrphans()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db); var service = new CrmIntakeService(f.Db);
        var input = await Input(f.Db, user, brand);
        await f.Db.Contents.Where(x => x.Id == "fixture:p").ExecuteUpdateAsync(p => p.SetProperty(x => x.Body, "Changed parent"));
        Assert.Equal(409, (await Error(() => service.Commit(user, Guid.NewGuid(), input, default))).Status);
        input = await Input(f.Db, user, brand); await Review(f.Db, user, brand, 1);
        Assert.Equal(409, (await Error(() => service.Commit(user, Guid.NewGuid(), input, default))).Status);
        input = await Input(f.Db, user, brand); await f.Db.Set<CrmBrand>().Where(x => x.Id == brand).ExecuteUpdateAsync(p => p.SetProperty(x => x.Revision, x => x.Revision + 1));
        Assert.Equal(409, (await Error(() => service.Commit(user, Guid.NewGuid(), input, default))).Status);
        var issue = Guid.NewGuid(); await new CrmService(f.Db).SaveCase(issue, user, new(brand, "Existing"), default);
        input = await Input(f.Db, user, brand, issue); await new CrmService(f.Db).SaveCase(issue, user, new(brand, "Updated", Revision: 1), default);
        Assert.Equal(409, (await Error(() => service.Commit(user, Guid.NewGuid(), input, default))).Status);
        Assert.Empty(await f.Db.Set<CrmIntake>().ToArrayAsync()); Assert.Empty(await f.Db.Set<CrmEvidence>().ToArrayAsync());
    }

    [SqlFact]
    public async Task DuplicateNeedsConfirmationAndMergeDeduplicatesThenRefreshesReviewedVersion()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db); var service = new CrmIntakeService(f.Db);
        var first = await service.Commit(user, Guid.NewGuid(), await Input(f.Db, user, brand), default);
        var selection = Selection(brand); var preview = await service.Preview(user, selection, default); Assert.Single(preview.Duplicates);
        Assert.Equal(409, (await Error(() => service.Commit(user, Guid.NewGuid(), new(selection, preview.Hash, "Duplicate"), default))).Status);
        var merge = await Input(f.Db, user, brand, first.CaseId); merge = merge with { ActionTitle = "" };
        var result = await service.Commit(user, Guid.NewGuid(), merge, default); Assert.Equal(0, result.AddedEvidence); Assert.Equal(0, result.RefreshedEvidence);
        await f.Db.Contents.Where(x => x.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(x => x.Body, "Updated reviewed source").SetProperty(x => x.Version, x => x.Version + 1));
        Assert.Null((await new CrmService(f.Db).Read(first.CaseId, user, default)).Evidence[0].Source!.Quote);
        await Review(f.Db, user, brand, 1);
        merge = (await Input(f.Db, user, brand, first.CaseId)) with { ActionTitle = "" };
        result = await service.Commit(user, Guid.NewGuid(), merge, default); Assert.Equal(1, result.RefreshedEvidence);
        var detail = await new CrmService(f.Db).Read(first.CaseId, user, default); Assert.Single(detail.Evidence); Assert.Equal("Updated reviewed source", detail.Evidence[0].Source!.Quote);
        var fresh = await Input(f.Db, user, brand); await service.Commit(user, Guid.NewGuid(), fresh with { ConfirmDuplicate = true }, default);
        Assert.Equal(2, await f.Db.Set<CrmCase>().CountAsync());
    }

    [SqlFact]
    public async Task DeletedExpiredPurgedAndRevokedSourcesNeverReturnCachedQuote()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db); var service = new CrmIntakeService(f.Db);
        var result = await service.Commit(user, Guid.NewGuid(), await Input(f.Db, user, brand), default);
        async Task Hidden()
        {
            var source = (await new CrmService(f.Db).Read(result.CaseId, user, default)).Evidence[0].Source!;
            Assert.Equal("Unavailable", source.Status); Assert.Null(source.Quote); Assert.Null(source.ContentId); Assert.Null(source.Url);
        }
        await f.Db.Contents.Where(x => x.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(x => x.Availability, "Deleted")); await Hidden();
        await f.Db.Contents.IgnoreQueryFilters().Where(x => x.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(x => x.Availability, "Available").SetProperty(x => x.ExpiresUtc, DateTime.UtcNow.AddDays(-1))); await Hidden();
        await f.Db.Contents.IgnoreQueryFilters().Where(x => x.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(x => x.ExpiresUtc, DateTime.UtcNow.AddHours(1)).SetProperty(x => x.FilterDecision, "Purge")); await Hidden();
        await f.Db.Contents.IgnoreQueryFilters().Where(x => x.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(x => x.FilterDecision, "Keep"));
        await f.Db.WorkspaceContentGrants.ExecuteDeleteAsync(); await Hidden();
        await f.Db.Contents.IgnoreQueryFilters().Where(x => x.Id == "fixture:c").ExecuteDeleteAsync(); await Hidden();
        Assert.Single(await f.Db.Set<CrmEvidenceSource>().ToArrayAsync()); Assert.Single(await f.Db.Set<CrmIntake>().ToArrayAsync());
    }

    [SqlFact]
    public async Task MissingContextNeedsExplicitAcceptanceAndSpanDoesNotSplitUnicode()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db);
        await f.Db.Contents.Where(x => x.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(x => x.ParentId, "fixture:missing").SetProperty(x => x.Body, new string('a', 1999) + "😀end"));
        await Review(f.Db, user, brand, 1); var service = new CrmIntakeService(f.Db);
        var input = await Input(f.Db, user, brand); var preview = await service.Preview(user, input.Selection, default);
        Assert.True(preview.Evidence[0].ContextIncomplete); Assert.Equal(1999, preview.Evidence[0].Quote.Length); Assert.True(preview.Evidence[0].Truncated);
        Assert.Equal(409, (await Error(() => service.Commit(user, Guid.NewGuid(), input, default))).Status);
        var result = await service.Commit(user, Guid.NewGuid(), input with { ConfirmContextGaps = true }, default);
        Assert.True((await new CrmService(f.Db).Read(result.CaseId, user, default)).Evidence[0].Source!.ContextIncomplete);
    }

    [SqlFact]
    public async Task OwnerWorkspaceSessionAndBrandBoundariesHaveNoAdminBypass()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db); var service = new CrmIntakeService(f.Db);
        var input = await Input(f.Db, user, brand); var result = await service.Commit(user, Guid.NewGuid(), input, default);
        var admin = await new AccountService(f.Db, new(f.Db, new())).Register(new(Guid.NewGuid() + "@example.test", "Admin", "intake-admin-password-123"), default, "Admin");
        await new CrmService(f.Db).SaveBrand(Guid.NewGuid(), admin.Id, new("Other"), default);
        WorkspaceContentAccess.Bind(f.Db, await WorkspaceContentAccess.DefaultAsync(f.Db, admin.Id, default), admin.Id);
        Assert.Equal(404, (await Error(() => service.Preview(admin.Id, Selection(brand), default))).Status);
        Assert.Equal(404, (await Error(() => new CrmService(f.Db).Read(result.CaseId, admin.Id, default))).Status);
        WorkspaceContentAccess.Bind(f.Db, await WorkspaceContentAccess.DefaultAsync(f.Db, user, default), user);
        f.Db.AuthenticatedActorStampHash = new string('x', 64);
        Assert.Equal(403, (await Error(() => service.Commit(user, Guid.NewGuid(), input, default))).Status);
        Assert.Null((await new CrmService(f.Db).Read(result.CaseId, user, default)).Evidence[0].Source!.Quote);
        f.Db.AuthenticatedActorStampHash = null;
        await f.Db.WorkspaceMemberships.Where(x => x.UserId == user).ExecuteUpdateAsync(p => p.SetProperty(x => x.Status, "Revoked"));
        Assert.Equal(403, (await Error(() => service.Preview(user, Selection(brand), default))).Status);
        Assert.Null((await new CrmService(f.Db).Read(result.CaseId, user, default)).Evidence[0].Source!.Quote);
    }

    [SqlFact]
    public async Task SourceLinkedCaseCannotMoveBrandsAndResolvedCaseCannotGainOpenAction()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db); var crm = new CrmService(f.Db); var service = new CrmIntakeService(f.Db);
        var result = await service.Commit(user, Guid.NewGuid(), (await Input(f.Db, user, brand)) with { ActionTitle = "" }, default);
        var other = Guid.NewGuid(); await crm.SaveBrand(other, user, new("Other"), default);
        Assert.Equal(409, (await Error(() => crm.SaveCase(result.CaseId, user, new(other, "Move", Revision: 1), default))).Status);
        var detail = await crm.Read(result.CaseId, user, default);
        await crm.SaveCase(result.CaseId, user, new(brand, detail.Record.Title, Stage: "Resolved", Resolution: "Đã kiểm tra và xử lý xong.", Revision: detail.Record.Revision), default);
        var merge = await Input(f.Db, user, brand, result.CaseId);
        Assert.Equal(409, (await Error(() => service.Commit(user, Guid.NewGuid(), merge, default))).Status);
        await service.Commit(user, Guid.NewGuid(), merge with { ActionTitle = "" }, default);
        Assert.Equal("Resolved", (await crm.Read(result.CaseId, user, default)).Record.Stage);
    }

    [SqlFact]
    public async Task ConcurrentSameOperationCreatesOnlyOneCaseEvidenceActionAndReceipt()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db); var input = await Input(f.Db, user, brand); var id = Guid.NewGuid();
        async Task<CrmIntakeResult> Run()
        {
            await using var db = new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
            WorkspaceContentAccess.Bind(db, f.Db.ContentWorkspaceId, user);
            return await new CrmIntakeService(db).Commit(user, id, input, default);
        }
        var results = await Task.WhenAll(Run(), Run()); Assert.Single(results, x => x.Replayed);
        Assert.Single(await f.Db.Set<CrmCase>().ToArrayAsync()); Assert.Single(await f.Db.Set<CrmEvidence>().ToArrayAsync());
        Assert.Single(await f.Db.Set<CrmEvidenceSource>().ToArrayAsync()); Assert.Single(await f.Db.Set<CrmAction>().ToArrayAsync());
    }

    [SqlFact]
    public async Task SqlForeignKeysRejectEvidenceCaseReceiptAndOwnerMismatches()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db); var service = new CrmIntakeService(f.Db);
        var result = await service.Commit(user, Guid.NewGuid(), await Input(f.Db, user, brand), default);
        var otherCase = Guid.NewGuid(); await new CrmService(f.Db).SaveCase(otherCase, user, new(brand, "Other case"), default);
        var source = await f.Db.Set<CrmEvidenceSource>().SingleAsync(); source.CaseId = otherCase;
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        source = await f.Db.Set<CrmEvidenceSource>().SingleAsync(); source.IntakeId = Guid.NewGuid();
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        source = await f.Db.Set<CrmEvidenceSource>().SingleAsync(); source.UserId = Guid.NewGuid();
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        Assert.Equal(result.CaseId, (await f.Db.Set<CrmEvidenceSource>().SingleAsync()).CaseId);
    }

    [SqlFact]
    public async Task MemberHttpPreviewCommitReplayAndDetailAreProtectedByAuthenticationCsrfAndOwnership()
    {
        await using var f = await SqlTestDb.CreateAsync(); var (user, brand) = await Seed(f.Db);
        var email = await f.Db.BusinessUsers.Where(x => x.Id == user).Select(x => x.Email).SingleAsync();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!);
        using var client = factory.CreateClient(new() { BaseAddress = new("https://localhost"), HandleCookies = true });
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/crm/intakes/preview", Selection(brand))).StatusCode);
        async Task Csrf()
        {
            var csrf = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
            client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", csrf.GetProperty("token").GetString());
        }
        await Csrf(); (await client.PostAsJsonAsync("/api/account/login", new LoginInput(email, "intake-test-password-123"))).EnsureSuccessStatusCode(); await Csrf();
        var response = await client.PostAsJsonAsync("/api/crm/intakes/preview", Selection(brand)); response.EnsureSuccessStatusCode(); Assert.True(response.Headers.CacheControl!.NoStore);
        var preview = await response.Content.ReadFromJsonAsync<CrmIntakePreview>();
        var input = new CrmIntakeInput(Selection(brand), preview!.Hash, "HTTP reviewed issue", ActionTitle: "HTTP action"); var id = Guid.NewGuid();
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync("/api/crm/intakes/" + id, input)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/crm/intakes/preview", Selection(brand))).StatusCode);
        await Csrf(); response = await client.PutAsJsonAsync("/api/crm/intakes/" + id, input); response.EnsureSuccessStatusCode();
        var result = await response.Content.ReadFromJsonAsync<CrmIntakeResult>();
        response = await client.PutAsJsonAsync("/api/crm/intakes/" + id, input); response.EnsureSuccessStatusCode(); Assert.True((await response.Content.ReadFromJsonAsync<CrmIntakeResult>())!.Replayed);
        var detail = await client.GetFromJsonAsync<CrmCaseDetail>("/api/crm/cases/" + result!.CaseId);
        Assert.Equal("Fresh", detail!.Evidence[0].Source!.Status); Assert.Single(detail.Actions);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/api/crm/intakes/preview", Selection(Guid.NewGuid()))).StatusCode);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }
}

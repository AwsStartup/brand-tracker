using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class CrmTests
{
    private static async Task<BusinessUser> User(ProblemDbContext db, string name = "Operator")
    {
        var user = new BusinessUser { Email = Guid.NewGuid() + "@example.test", Name = name };
        db.Add(user); await db.SaveChangesAsync(); return user;
    }
    private static async Task<(Guid brand, CrmCaseView issue)> Case(CrmService service, Guid user)
    {
        var brand = Guid.NewGuid(); await service.SaveBrand(brand, user, new("DemoCharge — mô phỏng"), default);
        var issue = await service.SaveCase(Guid.NewGuid(), user, new(brand, "Không rõ thứ tự chờ tại trạm sạc"), default);
        return (brand, issue);
    }
    private static CrmCaseInput Edit(CrmCaseView row, string stage = "New", string? resolution = null) =>
        new(row.BrandId, row.Title, row.Description, stage, row.Priority, row.DueDate, resolution, row.Revision);

    [SqlFact]
    public async Task CompleteWorkflowPersistsEvidenceActionsResolutionAndActivityWithoutAiOrQuota()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await User(f.Db); var service = new CrmService(f.Db);
        var (brand, issue) = await Case(service, user.Id);
        await service.SaveEvidence(issue.Id, Guid.NewGuid(), user.Id, new("Phản hồi mô phỏng", "https://example.com/feedback", "Mô tả do người vận hành ghi nhận."), default);
        var action = await service.SaveAction(issue.Id, Guid.NewGuid(), user.Id, new("Thử bảng hiển thị thứ tự", DueDate: new DateOnly(2020, 1, 1)), default);
        var detail = await service.Read(issue.Id, user.Id, default);
        Assert.Equal(3, detail.Record.Revision); Assert.Single(detail.Evidence); Assert.Single(detail.Actions);
        var page = await service.Cases(user.Id, null, null, null, null, null, 0, 50, default);
        Assert.Equal(1, page.Summary.OpenCases); Assert.Equal(1, page.Summary.OverdueActions);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.SaveCase(issue.Id, user.Id, Edit(detail.Record, "Resolved", "Đã thử và đo lại thời gian chờ."), default))).Status);
        await service.SaveAction(issue.Id, action.Id, user.Id, new(action.Title, action.Notes, "Done", action.DueDate, action.Revision), default);
        detail = await service.Read(issue.Id, user.Id, default);
        var resolved = await service.SaveCase(issue.Id, user.Id, Edit(detail.Record, "Resolved", "Đã thử bảng thứ tự và ghi nhận phản hồi mới."), default);
        Assert.NotNull(resolved.ResolvedUtc);
        await service.AddNote(issue.Id, Guid.NewGuid(), user.Id, new("Kiểm tra lại sau một tuần."), default);
        f.Db.ChangeTracker.Clear(); detail = await service.Read(issue.Id, user.Id, default);
        Assert.Equal("Resolved", detail.Record.Stage); Assert.Equal(1, detail.Record.DoneActions);
        Assert.Contains(detail.Activity, a => a.Kind == "CaseResolved" && a.Summary.Contains("bảng thứ tự"));
        Assert.Contains(detail.Activity, a => a.Kind == "Note" && a.ActorName == user.Name);
        Assert.Equal(0, (await service.Brands(user.Id, default)).Single().OpenCases);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await f.Db.ResearchAnswerRuns.ToArrayAsync());
    }

    [SqlFact]
    public async Task EveryReadWriteAndChildReferenceIsOwnerIsolatedEvenForAdministrator()
    {
        await using var f = await SqlTestDb.CreateAsync(); var a = await User(f.Db); var b = await User(f.Db); b.Role = "Admin"; await f.Db.SaveChangesAsync();
        var service = new CrmService(f.Db); var (brand, issue) = await Case(service, a.Id);
        Assert.Empty(await service.Brands(b.Id, default)); Assert.Empty((await service.Cases(b.Id, null, null, null, null, null, 0, 50, default)).Items);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Read(issue.Id, b.Id, default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.SaveBrand(brand, b.Id, new("Foreign"), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.SaveCase(Guid.NewGuid(), b.Id, new(brand, "Foreign case"), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.SaveAction(issue.Id, Guid.NewGuid(), b.Id, new("Foreign action"), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.SaveEvidence(issue.Id, Guid.NewGuid(), b.Id, new("Foreign evidence", "https://example.com"), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.AddNote(issue.Id, Guid.NewGuid(), b.Id, new("Foreign note"), default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Cases(b.Id, null, brand, null, null, null, 0, 50, default))).Status);
        Assert.Single(await f.Db.Set<CrmCase>().ToArrayAsync()); Assert.Empty(await f.Db.Set<CrmAction>().ToArrayAsync());
    }

    [SqlFact]
    public async Task DatabaseCompositeKeysRejectCrossOwnerRelations()
    {
        await using var f = await SqlTestDb.CreateAsync(); var a = await User(f.Db); var b = await User(f.Db); var service = new CrmService(f.Db);
        var (brand, _) = await Case(service, a.Id);
        f.Db.Add(new CrmCase { Id = Guid.NewGuid(), UserId = b.Id, BrandId = brand, Title = "Invalid owner relationship" });
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync());
        f.Db.ChangeTracker.Clear(); Assert.Single(await f.Db.Set<CrmCase>().ToArrayAsync());
    }

    [SqlFact]
    public async Task ReplaysDoNotDuplicateAuditAndStaleEditsCannotOverwriteNewerValues()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await User(f.Db); var service = new CrmService(f.Db); var (brand, issue) = await Case(service, user.Id);
        var input = new CrmCaseInput(brand, issue.Title);
        Assert.Equal(issue, await service.SaveCase(issue.Id, user.Id, input, default));
        Assert.Single(await f.Db.Set<CrmActivity>().ToArrayAsync());
        var actionId = Guid.NewGuid(); var actionInput = new CrmActionInput("Kiểm chứng với khách hàng");
        var action = await service.SaveAction(issue.Id, actionId, user.Id, actionInput, default);
        Assert.Equal(action, await service.SaveAction(issue.Id, actionId, user.Id, actionInput, default));
        Assert.Equal(2, await f.Db.Set<CrmActivity>().CountAsync());
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.SaveCase(issue.Id, user.Id, input with { Title = "Stale overwrite", Revision = issue.Revision }, default))).Status);
        var noteId = Guid.NewGuid(); var note = await service.AddNote(issue.Id, noteId, user.Id, new("Ghi chú cần lưu nguyên trạng."), default);
        Assert.Equal(note, await service.AddNote(issue.Id, noteId, user.Id, new(note.Summary), default));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.AddNote(issue.Id, noteId, user.Id, new("Attempt overwrite"), default))).Status);
        Assert.Equal(3, await f.Db.Set<CrmActivity>().CountAsync());
    }

    [SqlFact]
    public async Task ReopeningPreservesHistoryAndUnfinishedActionsCannotEnterResolvedCase()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await User(f.Db); var service = new CrmService(f.Db); var (_, issue) = await Case(service, user.Id);
        var closed = await service.SaveCase(issue.Id, user.Id, Edit(issue, "Resolved", "Đã giải quyết theo phản hồi của khách hàng."), default);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.SaveAction(issue.Id, Guid.NewGuid(), user.Id, new("New pending task"), default))).Status);
        var reopened = await service.SaveCase(issue.Id, user.Id, Edit(closed, "InProgress"), default);
        Assert.Null(reopened.ResolvedUtc); Assert.Equal("", reopened.Resolution);
        Assert.Contains((await service.Read(issue.Id, user.Id, default)).Activity, a => a.Kind == "CaseResolved");
        Assert.Contains((await service.Read(issue.Id, user.Id, default)).Activity, a => a.Kind == "CaseReopened");
        await service.SaveAction(issue.Id, Guid.NewGuid(), user.Id, new("Thử lại sau khi mở lại"), default);
    }

    [SqlFact]
    public async Task SearchPagingAndSummaryUseOwnedRowsAndStableOrdering()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await User(f.Db); var other = await User(f.Db); var service = new CrmService(f.Db); var (brand, issue) = await Case(service, user.Id);
        await service.SaveCase(Guid.NewGuid(), user.Id, new(brand, "Sạc chậm tại trạm", Stage: "Waiting", Priority: "High"), default);
        await Case(service, other.Id);
        var page = await service.Cases(user.Id, "sạc", brand, null, null, "created_desc", 0, 1, default);
        Assert.Equal(2, page.Total); Assert.Single(page.Items); Assert.Equal(2, page.Summary.OpenCases); Assert.Equal(1, page.Summary.TotalBrands);
        var next = await service.Cases(user.Id, "sạc", brand, null, null, "created_desc", 1, 1, default);
        Assert.NotEqual(page.Items[0].Id, next.Items[0].Id);
        Assert.Single((await service.Cases(user.Id, null, null, "Waiting", "High", null, 0, 50, default)).Items);
        Assert.Equal("Asia/Ho_Chi_Minh", page.Summary.TimeZone);
    }

    [SqlFact]
    public async Task ValidationFailsBeforePartialWritesAndUnsafeUrlsNeverPersist()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await User(f.Db); var service = new CrmService(f.Db); var (brand, issue) = await Case(service, user.Id);
        foreach (var url in new[] { "javascript:alert(1)", "data:text/html,test", "https://user:secret@example.com", "https://example.com\n/path" })
            await Assert.ThrowsAsync<ArgumentException>(() => service.SaveEvidence(issue.Id, Guid.NewGuid(), user.Id, new("Bad URL", url), default));
        await Assert.ThrowsAsync<ArgumentException>(() => service.SaveCase(Guid.NewGuid(), user.Id, new(brand, "Invalid", Stage: "fake"), default));
        await Assert.ThrowsAsync<ArgumentException>(() => service.SaveCase(issue.Id, user.Id, Edit(issue, "Resolved", "Short"), default));
        await Assert.ThrowsAsync<ArgumentException>(() => service.SaveBrand(Guid.Empty, user.Id, new("Empty ID"), default));
        await Assert.ThrowsAsync<ArgumentException>(() => service.Cases(user.Id, null, null, null, null, null, 0, 101, default));
        Assert.Single(await f.Db.Set<CrmCase>().ToArrayAsync()); Assert.Empty(await f.Db.Set<CrmEvidence>().ToArrayAsync());
        Assert.Single(await f.Db.Set<CrmActivity>().ToArrayAsync());
        var literal = await service.SaveEvidence(issue.Id, Guid.NewGuid(), user.Id, new("<img src=x onerror=alert(1)>", "https://example.com", "A literal reference, not HTML."), default);
        Assert.Contains("<img", literal.Title);
    }

    [SqlFact]
    public async Task ConcurrentResolutionAndActionCreateNeverLeaveUnfinishedActionOnResolvedIssue()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await User(f.Db); var (_, issue) = await Case(new(f.Db), user.Id);
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task Run(bool close)
        {
            await using var db = new ProblemDbContext(options); var service = new CrmService(db);
            try
            {
                if (close) await service.SaveCase(issue.Id, user.Id, Edit(issue, "Resolved", "Đã kiểm tra và chốt kết quả xử lý."), default);
                else await service.SaveAction(issue.Id, Guid.NewGuid(), user.Id, new("New concurrent action"), default);
            }
            catch (BusinessException ex) { Assert.Equal(409, ex.Status); }
        }
        await Task.WhenAll(Run(true), Run(false));
        f.Db.ChangeTracker.Clear(); var detail = await new CrmService(f.Db).Read(issue.Id, user.Id, default);
        Assert.False(detail.Record.Stage == "Resolved" && detail.Actions.Any(a => a.Status != "Done"));
        Assert.True(detail.Record.Stage == "Resolved" || detail.Actions.Length == 1);
    }

    [SqlFact]
    public async Task MemberHttpFlowRequiresCsrfAndCannotAccessOtherAccounts()
    {
        await using var f = await SqlTestDb.CreateAsync();
        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b => b.UseEnvironment("Development"));
        using var a = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        using var b = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        Assert.Equal(HttpStatusCode.Unauthorized, (await a.GetAsync("/api/crm/cases")).StatusCode);
        await Register(a); await Register(b);
        var brand = Guid.NewGuid(); var issue = Guid.NewGuid();
        (await a.PutAsJsonAsync("/api/crm/brands/" + brand, new CrmBrandInput("Brand HTTP"))).EnsureSuccessStatusCode();
        (await a.PutAsJsonAsync("/api/crm/cases/" + issue, new CrmCaseInput(brand, "Case HTTP"))).EnsureSuccessStatusCode();
        var response = await a.GetAsync("/api/crm/cases/" + issue); response.EnsureSuccessStatusCode(); Assert.True(response.Headers.CacheControl!.NoStore);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.EndsWith("Z", json.GetProperty("record").GetProperty("createdUtc").GetString());
        Assert.EndsWith("Z", json.GetProperty("brand").GetProperty("updatedUtc").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await b.GetAsync("/api/crm/cases/" + issue)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await b.PutAsJsonAsync("/api/crm/cases/" + issue + "/actions/" + Guid.NewGuid(), new CrmActionInput("IDOR"))).StatusCode);
        a.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PutAsJsonAsync("/api/crm/brands/" + Guid.NewGuid(), new CrmBrandInput("No CSRF"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await a.DeleteAsync("/api/crm/cases/" + issue)).StatusCode);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [Fact]
    public void MemberPolicyDoesNotOpenAdministrativeOrUnknownCrmWrites()
    {
        Assert.True(BusinessAccess.MemberRoute("GET", "/api/crm/cases"));
        Assert.True(BusinessAccess.MemberRoute("PUT", "/api/crm/cases/" + Guid.NewGuid() + "/actions/" + Guid.NewGuid()));
        Assert.False(BusinessAccess.MemberRoute("DELETE", "/api/crm/cases/" + Guid.NewGuid()));
        Assert.False(BusinessAccess.MemberRoute("PUT", "/api/crm/admin/users"));
        Assert.False(BusinessAccess.MemberRoute("GET", "/api/crm-private/cases"));
    }

    private static async Task Register(HttpClient client)
    {
        await Csrf(client);
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput(Guid.NewGuid() + "@example.test", "CRM tester", "password-for-tests-123"))).EnsureSuccessStatusCode();
        await Csrf(client);
    }
    private static async Task Csrf(HttpClient client)
    {
        var token = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", token.GetProperty("token").GetString());
    }
}

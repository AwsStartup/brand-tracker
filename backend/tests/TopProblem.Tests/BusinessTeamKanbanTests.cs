using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class BusinessTeamKanbanTests
{
    private static BusinessOptions BillingReadyOptions() => new()
    {
        Enabled = true,
        RegistrationEnabled = true,
        CheckoutEnabled = true,
        FreeSearchLimit = 2,
        BankName = "Vietcombank",
        BankAccount = "99887766",
        BankAccountName = "BRANDTRACKER",
        SePayWebhookKey = new string('s', 40)
    };

    private static SePayEvent PaidWebhook(BusinessOrder o, long id) =>
        new(id, "99887766", "in", o.AmountVnd, o.Code, null, "REF" + id);

    [SqlFact]
    public async Task AdminConfiguresBusinessPlanSeatsAddonsSharedPoolAndMemberQuotaCap()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var db = f.Db;
        var opts = BillingReadyOptions();
        var biz = new BusinessService(db, opts);
        var accounts = new AccountService(db, biz);
        var workspaces = new WorkspaceService(db, biz, opts);

        var owner = await accounts.Register(new("ceo@company.vn", "CEO Công ty", "strong-company-pass-123"), default);
        var staff1 = await accounts.Register(new("staff1@company.vn", "Nhân sự Phân tích", "strong-company-pass-123"), default);
        var staff2 = await accounts.Register(new("staff2@company.vn", "Nhân sự Kanban", "strong-company-pass-123"), default);

        // 1. Admin creates Business plan with 5 included seats, then updates to 6 seats & custom extra seat price
        var planInput = new PlanInput("Business Enterprise", "Gói đội ngũ doanh nghiệp", 1_990_000, 30, 5, true, "Business", 5, 25, 99_000);
        BusinessService.ValidatePlan(planInput);
        var (tier, inc, max, extra) = BusinessService.NormalizePlanSeats(planInput);
        var plan = new BusinessPlan
        {
            Name = planInput.Name,
            Description = planInput.Description,
            PriceVnd = planInput.PriceVnd,
            DurationDays = planInput.DurationDays,
            SearchLimit = planInput.SearchLimit,
            Published = true,
            PlanTier = tier,
            IncludedSeats = inc,
            MaxSeats = max,
            ExtraSeatPriceVnd = extra
        };
        db.BusinessPlans.Add(plan);
        await db.SaveChangesAsync();
        Assert.Equal("Business", plan.PlanTier);
        Assert.Equal(5, plan.IncludedSeats);

        // Admin reconfigures Business plan parameters before purchase
        plan.IncludedSeats = 2; // intentionally tight so we also test prorated SeatAddon!
        plan.ExtraSeatPriceVnd = 120_000;
        await db.SaveChangesAsync();

        // 2. Owner purchases Business plan -> SePay webhook activates 2 seats & 5 shared quota credits
        var subOrder = await biz.CreateOrder(owner.Id, plan.Id, default);
        Assert.Equal("Applied", await biz.Receive(PaidWebhook(subOrder, 501), default));

        var ownerWs = (await workspaces.List(owner.Id, default)).Single();
        var teamBefore = await workspaces.TeamOverview(ownerWs.Id, owner.Id, default);
        Assert.Equal(1, teamBefore.Seats.UsedSeats);
        Assert.Equal(2, teamBefore.Seats.TotalSeats);
        Assert.Equal(5, teamBefore.QuotaPool.Limit);

        // 3. Invite-Link ONLY: Owner creates invite link for staff1 (Analyst, QuotaCap = 2)
        var invite1 = await workspaces.CreateInvite(ownerWs.Id, owner.Id,
            new WorkspaceInviteInput("Analyst", null, "All", null, QuotaCapPerPeriod: 2, ExpiresInHours: 48, MaxUses: 1, Note: "Team phân tích"), default);
        Assert.StartsWith("inv_", invite1.Token);
        var preview1 = await workspaces.PreviewInvite(invite1.Token, default);
        Assert.True(preview1.Valid);
        Assert.Equal(ownerWs.Name, preview1.WorkspaceName);

        var accepted1 = await workspaces.AcceptInvite(staff1.Id, invite1.Token, default);
        Assert.Equal(ownerWs.Id, accepted1.WorkspaceId);
        Assert.False(accepted1.AlreadyMember);

        // Now 2/2 seats used -> creating another invite before buying SeatAddon fails with 409
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() =>
            workspaces.CreateInvite(ownerWs.Id, owner.Id, new WorkspaceInviteInput("Responder"), default))).Status);

        // 4. Owner quotes & buys +3 Add-on Seats -> prorated order co-terminates with active subscription
        var seatQuote = await biz.QuoteSeats(owner.Id, 3, default);
        Assert.Equal(2, seatQuote.CurrentSeats);
        Assert.Equal(3, seatQuote.SeatsToAdd);
        Assert.True(seatQuote.AmountVnd >= 1000);
        var seatOrder = await biz.CreateSeatOrder(owner.Id, 3, default);
        Assert.Equal("SeatAddon", seatOrder.OrderKind);
        Assert.Equal("Applied", await biz.Receive(PaidWebhook(seatOrder, 502), default));

        var teamAfterAddon = await workspaces.TeamOverview(ownerWs.Id, owner.Id, default);
        Assert.Equal(5, teamAfterAddon.Seats.TotalSeats);
        Assert.Equal(3, teamAfterAddon.Seats.AddonSeats);

        // Owner invites staff2 (Responder - Kanban Only, QuotaCap = 0)
        var invite2 = await workspaces.CreateInvite(ownerWs.Id, owner.Id,
            new WorkspaceInviteInput("Responder", [WorkspacePermissions.KanbanTasksOwn, WorkspacePermissions.EvidenceRead], "All", null, QuotaCapPerPeriod: 0), default);
        await workspaces.AcceptInvite(staff2.Id, invite2.Token, default);

        // 5. Shared Workspace Quota Pool + Per-Member Cap Enforcement
        // staff2 has QuotaCap = 0 -> blocked with 402 immediately
        Assert.Equal(402, (await Assert.ThrowsAsync<BusinessException>(() => biz.ReserveSearch(staff2.Id, default))).Status);

        // staff1 has QuotaCap = 2 -> succeeds twice from shared pool, 3rd attempt blocked by personal cap (while pool still has 3/5 remaining!)
        await biz.ReserveSearch(staff1.Id, default);
        await biz.ReserveSearch(staff1.Id, default);
        var capEx = await Assert.ThrowsAsync<BusinessException>(() => biz.ReserveSearch(staff1.Id, default));
        Assert.Equal(402, capEx.Status);
        Assert.Contains("2/2", capEx.Message);

        // Owner sees 2 used out of 5 in shared pool, and concurrent Owner reserves cannot overspend remaining 3 credits
        var ownerSub = await biz.Subscription(owner.Id, default);
        Assert.Equal(2, ownerSub.Current.Used);
        Assert.Equal(3, ownerSub.Remaining);

        await biz.ReserveSearch(owner.Id, default);
        await biz.ReserveSearch(owner.Id, default);
        // 1 credit left in shared pool -> race 3 parallel requests
        async Task<bool> TryLastCredit()
        {
            await using var cdb = new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(db.Database.GetConnectionString()).Options);
            try { await new BusinessService(cdb, opts).ReserveSearch(owner.Id, default); return true; }
            catch (BusinessException e) when (e.Status == 402) { return false; }
        }
        var parallelResults = await Task.WhenAll(TryLastCredit(), TryLastCredit(), TryLastCredit());
        Assert.Single(parallelResults, x => x);
    }

    [SqlFact]
    public async Task GranularRbacKanbanAssignmentInReviewGuardAndMentionsWorkEndToEndOverHttp()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var opts = BillingReadyOptions();

        // Seed Business plan in DB
        var businessPlan = new BusinessPlan
        {
            Name = "Business Team 5",
            Description = "5 seats + shared pool",
            PriceVnd = 1_990_000,
            DurationDays = 30,
            SearchLimit = 50,
            Published = true,
            PlanTier = "Business",
            IncludedSeats = 5,
            MaxSeats = 50,
            ExtraSeatPriceVnd = 99_000
        };
        f.Db.BusinessPlans.Add(businessPlan);
        await f.Db.SaveChangesAsync();

        await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!).WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Development");
            b.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:TopProblem"] = f.Db.Database.GetConnectionString(),
                ["Jobs:Enabled"] = "false",
                ["Database:AutoMigrate"] = "false",
                ["Business:Enabled"] = "true",
                ["Business:CheckoutEnabled"] = "true",
                ["Intelligence:Enabled"] = "false",
                ["Logging:LogLevel:Default"] = "Warning"
            }));
            b.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<ProblemDbContext>>();
                services.RemoveAll<ProblemDbContext>();
                services.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<ProblemDbContext>>();
                services.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(f.Db.Database.GetConnectionString()));
                services.RemoveAll<BusinessOptions>();
                services.AddSingleton(opts);
            });
        });

        using var ownerClient = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });
        using var staffClient = factory.CreateClient(new() { HandleCookies = true, BaseAddress = new("http://localhost") });

        await Csrf(ownerClient);
        var ownerReg = await ownerClient.PostAsJsonAsync("/api/account/register", new RegisterInput("owner-kanban@company.vn", "Chủ Thương Hiệu", "kanban-owner-pass-123"));
        ownerReg.EnsureSuccessStatusCode();
        var ownerId = (await ownerReg.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        await Csrf(ownerClient);

        // Activate Business Plan for Owner
        var orderRes = await ownerClient.PostAsJsonAsync("/api/billing/orders", new OrderInput(businessPlan.Id));
        orderRes.EnsureSuccessStatusCode();
        var orderId = (await orderRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("order").GetProperty("id").GetGuid();
        var orderRow = await f.Db.BusinessOrders.AsNoTracking().SingleAsync(x => x.Id == orderId);

        ownerClient.DefaultRequestHeaders.Add("Authorization", "Apikey " + opts.SePayWebhookKey);
        (await ownerClient.PostAsJsonAsync("/api/billing/sepay/webhook", PaidWebhook(orderRow, 901))).EnsureSuccessStatusCode();
        ownerClient.DefaultRequestHeaders.Remove("Authorization");

        // Owner creates Brand & Case & Task
        var brandId = Guid.NewGuid();
        var brandBId = Guid.NewGuid();
        (await ownerClient.PutAsJsonAsync($"/api/crm/brands/{brandId}", new CrmBrandInput("Amazon Web Services"))).EnsureSuccessStatusCode();
        (await ownerClient.PutAsJsonAsync($"/api/crm/brands/{brandBId}", new CrmBrandInput("Private SubBrand"))).EnsureSuccessStatusCode();

        var meOwner = await ownerClient.GetFromJsonAsync<JsonElement>("/api/account/me");
        var wsId = meOwner.GetProperty("activeWorkspace").GetProperty("id").GetGuid();

        // Owner creates Invite Link scoped ONLY to brandId with Kanban-Only Responder role
        var invRes = await ownerClient.PostAsJsonAsync($"/api/workspaces/{wsId}/invites",
            new WorkspaceInviteInput("Responder", [WorkspacePermissions.KanbanTasksOwn, WorkspacePermissions.EvidenceRead], "Selected", [brandId], QuotaCapPerPeriod: 0));
        invRes.EnsureSuccessStatusCode();
        var token = (await invRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;

        // Staff previews link publicly before logging in, then registers & accepts link
        var pubPreview = await staffClient.GetFromJsonAsync<WorkspaceInvitePreview>($"/api/account/invites/{token}");
        Assert.True(pubPreview!.Valid);
        Assert.Equal("Responder", pubPreview.Role);

        await Csrf(staffClient);
        var staffReg = await staffClient.PostAsJsonAsync("/api/account/register", new RegisterInput("responder@company.vn", "Trần Phản Hồi", "kanban-staff-pass-123"));
        staffReg.EnsureSuccessStatusCode();
        var staffId = (await staffReg.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        await Csrf(staffClient);

        var acceptRes = await staffClient.PostAsJsonAsync($"/api/account/invites/{token}/accept", new { });
        acceptRes.EnsureSuccessStatusCode();

        // Brand Scope check: Staff sees ONLY Amazon Web Services, NOT Private SubBrand
        var staffBrands = await staffClient.GetFromJsonAsync<CrmBrandView[]>("/api/crm/brands");
        Assert.Single(staffBrands!);
        Assert.Equal(brandId, staffBrands![0].Id);

        // RBAC check: Staff (Responder, Kanban-Only) is blocked with 403 on Analysis, Manual Collection, and Brand Edit
        Assert.Equal(HttpStatusCode.Forbidden, (await staffClient.PostAsJsonAsync("/api/discovery/search", new { q = "test" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staffClient.PostAsJsonAsync("/api/research/live", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staffClient.PutAsJsonAsync($"/api/crm/brands/{brandId}", new CrmBrandInput("Hack"))).StatusCode);

        // Owner creates Case (gets IssueKey AWS-1) & assigns Task to Staff
        var caseId = Guid.NewGuid();
        var createdCaseRes = await ownerClient.PutAsJsonAsync($"/api/crm/cases/{caseId}", new CrmCaseInput(brandId, "Lỗi thanh toán thẻ quốc tế", Priority: "High", AssigneeUserId: ownerId));
        createdCaseRes.EnsureSuccessStatusCode();
        var createdCase = await createdCaseRes.Content.ReadFromJsonAsync<CrmCaseView>();
        Assert.Equal("AWS-1", createdCase!.IssueKey);

        var actionId = Guid.NewGuid();
        (await ownerClient.PutAsJsonAsync($"/api/crm/cases/{caseId}/actions/{actionId}",
            new CrmActionInput("Kiểm tra log cổng thanh toán", "Đối chiếu mã lỗi 3DS", "Todo", null, 0, staffId, "Critical"))).EnsureSuccessStatusCode();

        // Staff queries Task Board with ?assignee=me -> sees assigned task with IssueKey AWS-1
        var staffBoard = await staffClient.GetFromJsonAsync<CrmTaskBoardView>("/api/crm/tasks?assignee=me");
        var card = Assert.Single(staffBoard!.Items);
        Assert.Equal("AWS-1", card.IssueKey);
        Assert.Equal(staffId, card.AssigneeUserId);

        // Staff moves task to InReview & posts @mention comment to Owner
        var inReviewRes = await staffClient.PutAsJsonAsync($"/api/crm/cases/{caseId}/actions/{actionId}",
            new CrmActionInput(card.Title, card.Notes, "InReview", null, card.Revision, staffId, "Critical"));
        inReviewRes.EnsureSuccessStatusCode();

        var commentId = Guid.NewGuid();
        var commentRes = await staffClient.PutAsJsonAsync($"/api/crm/cases/{caseId}/comments/{commentId}",
            new CrmCommentInput("Em đã kiểm tra xong log @Chủ Thương Hiệu duyệt giúp nhé!", actionId, [ownerId]));
        commentRes.EnsureSuccessStatusCode();

        // Staff CANNOT resolve Case (403), AND Owner CANNOT resolve Case while task is still InReview (409)!
        var detailMid = await ownerClient.GetFromJsonAsync<CrmCaseDetail>($"/api/crm/cases/{caseId}");
        Assert.Equal(HttpStatusCode.Forbidden, (await staffClient.PutAsJsonAsync($"/api/crm/cases/{caseId}",
            new CrmCaseInput(brandId, detailMid!.Record.Title, Stage: "Resolved", Resolution: "Staff cố đóng vấn đề trái quyền", Revision: detailMid.Record.Revision))).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await ownerClient.PutAsJsonAsync($"/api/crm/cases/{caseId}",
            new CrmCaseInput(brandId, detailMid.Record.Title, Stage: "Resolved", Resolution: "Chủ đóng khi task còn đang chờ duyệt", Revision: detailMid.Record.Revision))).StatusCode);

        // Owner approves task -> Done, then resolves Case!
        var midAction = detailMid.Actions.Single();
        (await ownerClient.PutAsJsonAsync($"/api/crm/cases/{caseId}/actions/{actionId}",
            new CrmActionInput(midAction.Title, midAction.Notes, "Done", midAction.DueDate, midAction.Revision, staffId, midAction.Priority))).EnsureSuccessStatusCode();

        var detailReady = await ownerClient.GetFromJsonAsync<CrmCaseDetail>($"/api/crm/cases/{caseId}");
        (await ownerClient.PutAsJsonAsync($"/api/crm/cases/{caseId}",
            new CrmCaseInput(brandId, detailReady!.Record.Title, Stage: "Resolved", Resolution: "Đã khắc phục cấu hình cổng 3DS và xác nhận giao dịch ổn định.", Revision: detailReady.Record.Revision))).EnsureSuccessStatusCode();

        // Owner suspends Staff -> Staff immediately falls back to personal workspace and cannot read company case
        (await ownerClient.PutAsJsonAsync($"/api/workspaces/{wsId}/members/{staffId}",
            new WorkspaceMemberUpdateInput("Responder", "Suspended", [WorkspacePermissions.KanbanTasksOwn], "Selected", [brandId], 0))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await staffClient.GetAsync($"/api/crm/cases/{caseId}")).StatusCode);
    }

    private static async Task Csrf(HttpClient client)
    {
        var token = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        client.DefaultRequestHeaders.Add("X-CSRF-Token", token.GetProperty("token").GetString());
    }
}

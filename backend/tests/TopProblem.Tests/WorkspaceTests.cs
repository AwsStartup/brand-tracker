using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class WorkspaceTests
{
    private static BusinessService Business(ProblemDbContext db) => new(db, new());
    private static WorkspaceService Service(ProblemDbContext db) => new(db, Business(db));
    private static Task<BusinessUser> Register(ProblemDbContext db, string role = "Member", string? email = null) =>
        new AccountService(db, Business(db)).Register(new(email ?? Guid.NewGuid() + "@example.test", "Đội thương hiệu", "workspace-test-password-123"), default, role);

    [SqlFact]
    public async Task RegistrationCommitsOneWorkspaceOwnerAndAuditWithoutSpendingQuota()
    {
        await using var f = await SqlTestDb.CreateAsync(); var user = await Register(f.Db);
        f.Db.ChangeTracker.Clear(); var workspace = Assert.Single(await Service(f.Db).List(user.Id, default));
        Assert.Equal(user.Name, workspace.Name); Assert.Equal("Owner", workspace.Role); Assert.Equal(1, workspace.Revision);
        Assert.Equal(DateTimeKind.Utc, workspace.CreatedUtc.Kind); Assert.Equal(DateTimeKind.Utc, workspace.UpdatedUtc.Kind);
        Assert.Equal(user.Id, (await f.Db.Workspaces.SingleAsync()).OwnerUserId);
        Assert.Equal("Active", (await f.Db.WorkspaceMemberships.SingleAsync()).Status);
        Assert.Single(await f.Db.BusinessAudit.Where(x => x.Action == "WorkspaceCreated").ToArrayAsync());
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync()); Assert.Empty(await f.Db.ResearchAnswerRuns.ToArrayAsync());
        var error = await Assert.ThrowsAsync<BusinessException>(() => Register(f.Db, email: user.Email)); Assert.Equal(409, error.Status);
        Assert.Single(await f.Db.Workspaces.ToArrayAsync()); Assert.Single(await f.Db.WorkspaceMemberships.ToArrayAsync());
    }

    [SqlFact]
    public async Task ParallelRegistrationNeverLeavesOrphanWorkspacesOrReturnsServerError()
    {
        await using var f = await SqlTestDb.CreateAsync(); var email = Guid.NewGuid() + "@example.test";
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task<int> Attempt()
        {
            await using var db = new ProblemDbContext(options);
            try { await Register(db, email: email); return 200; }
            catch (BusinessException e) { return e.Status; }
        }
        Assert.Equal(new[] { 200, 409 }, (await Task.WhenAll(Attempt(), Attempt())).Order().ToArray());
        Assert.Single(await f.Db.BusinessUsers.ToArrayAsync()); Assert.Single(await f.Db.Workspaces.ToArrayAsync());
        Assert.Single(await f.Db.WorkspaceMemberships.ToArrayAsync());
        Assert.Single(await f.Db.BusinessAudit.Where(x => x.Action == "WorkspaceCreated").ToArrayAsync());
    }

    [SqlFact]
    public async Task MigrationBackfillsLegacyAccountsAndPreservesCrmChildrenAndPaidTermsAcrossReapply()
    {
        await using var f = await SqlTestDb.CreateAsync(); var owner = await Register(f.Db); var admin = await Register(f.Db, "Admin");
        var crm = new CrmService(f.Db); var brand = Guid.NewGuid(); await crm.SaveBrand(brand, owner.Id, new("FPT Software"), default);
        var issue = await crm.SaveCase(Guid.NewGuid(), owner.Id, new(brand, "Khách hàng phản hồi thời gian hỗ trợ"), default);
        await crm.SaveAction(issue.Id, Guid.NewGuid(), owner.Id, new("Gọi lại khách hàng"), default);
        await crm.SaveEvidence(issue.Id, Guid.NewGuid(), owner.Id, new("Phản hồi gốc", "https://example.test/review"), default);
        var plan = new BusinessPlan { Name = "Legacy", Published = true }; f.Db.Add(plan);
        f.Db.Add(new BusinessOrder { UserId = owner.Id, PlanId = plan.Id, Code = "TEST-WORKSPACE", PlanName = "Terms pinned", State = "Paid", AmountVnd = 99000, SearchLimit = 123 });
        await f.Db.SaveChangesAsync(); f.Db.ChangeTracker.Clear();
        var migrator = f.Db.GetService<IMigrator>(); await migrator.MigrateAsync("20261107090003_BrandCollectionSnapshots");
        // Old owner-scoped projections keep working against the previous schema.
        Assert.Equal(brand, Assert.Single(await new CrmService(f.Db).Brands(owner.Id, default)).Id);
        await migrator.MigrateAsync(); f.Db.ChangeTracker.Clear();
        var workspace = Assert.Single(await Service(f.Db).List(owner.Id, default));
        Assert.Equal(workspace.Id, (await f.Db.Set<CrmBrand>().SingleAsync()).WorkspaceId);
        Assert.Equal(2, await f.Db.Workspaces.CountAsync()); Assert.Equal(2, await f.Db.WorkspaceMemberships.CountAsync());
        Assert.Equal("Owner", Assert.Single(await Service(f.Db).List(admin.Id, default)).Role);
        var reloaded = await new CrmService(f.Db).Read(issue.Id, owner.Id, default);
        Assert.Single(reloaded.Actions); Assert.Single(reloaded.Evidence); Assert.Equal(issue.Revision + 2, reloaded.Record.Revision);
        var order = await f.Db.BusinessOrders.SingleAsync(); Assert.Equal(99000, order.AmountVnd); Assert.Equal(123, order.SearchLimit); Assert.Equal("Terms pinned", order.PlanName);
        Assert.Empty(await new CrmService(f.Db).Brands(admin.Id, default));
        Assert.Equal(2, await f.Db.BusinessAudit.CountAsync(x => x.Action == "WorkspaceBackfilled"));
    }

    [SqlFact]
    public async Task IdempotentMigrationScriptCanRunTwiceAgainstPreviousSchema()
    {
        await using var f = await SqlTestDb.CreateAsync(); var owner = await Register(f.Db);
        var migrator = f.Db.GetService<IMigrator>(); await migrator.MigrateAsync("20261107090003_BrandCollectionSnapshots");
        var script = migrator.GenerateScript("20261107090003_BrandCollectionSnapshots", options: MigrationsSqlGenerationOptions.Idempotent);
        await using var connection = new SqlConnection(f.Db.Database.GetConnectionString()); await connection.OpenAsync();
        for (var repeat = 0; repeat < 2; repeat++)
            foreach (var batch in Regex.Split(script, @"^\s*GO\s*$", RegexOptions.Multiline | RegexOptions.IgnoreCase).Where(x => !string.IsNullOrWhiteSpace(x)))
            { await using var command = new SqlCommand(batch, connection); await command.ExecuteNonQueryAsync(); }
        Assert.Single(await Service(f.Db).List(owner.Id, default)); Assert.Single(await f.Db.WorkspaceMemberships.ToArrayAsync());
        Assert.Single(await f.Db.BusinessAudit.Where(x => x.Action == "WorkspaceBackfilled").ToArrayAsync());
    }

    [SqlFact]
    public async Task ParallelLegacyBrandCreatesProvisionOnlyOneWorkspaceAndDatabaseRejectsForeignScope()
    {
        await using var f = await SqlTestDb.CreateAsync(); var owner = new BusinessUser { Email = "legacy@example.test", Name = "Legacy owner" };
        f.Db.Add(owner); await f.Db.SaveChangesAsync();
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task Create()
        { await using var db = new ProblemDbContext(options); await new CrmService(db).SaveBrand(Guid.NewGuid(), owner.Id, new("AWS"), default); }
        await Task.WhenAll(Create(), Create());
        var workspace = await f.Db.Workspaces.SingleAsync(); var brands = await f.Db.Set<CrmBrand>().ToArrayAsync();
        Assert.Equal(2, brands.Length); Assert.All(brands, x => Assert.Equal(workspace.Id, x.WorkspaceId)); Assert.Single(await f.Db.WorkspaceMemberships.ToArrayAsync());
        var other = await Register(f.Db); brands[0].WorkspaceId = (await f.Db.Workspaces.SingleAsync(x => x.OwnerUserId == other.Id)).Id;
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync());
        f.Db.ChangeTracker.Clear(); Assert.All(await f.Db.Set<CrmBrand>().ToArrayAsync(), x => Assert.Equal(workspace.Id, x.WorkspaceId));
    }

    [SqlFact]
    public async Task RenameIsRevisionedAuditedReplaySafeAndConcurrentEditsHaveOneWinner()
    {
        await using var f = await SqlTestDb.CreateAsync(); var owner = await Register(f.Db); var service = Service(f.Db);
        var original = Assert.Single(await service.List(owner.Id, default));
        var renamed = await service.Rename(original.Id, owner.Id, new("Đội trải nghiệm khách hàng", 1), default);
        Assert.Equal(2, renamed.Revision); Assert.Equal(renamed, await service.Rename(original.Id, owner.Id, new(renamed.Name, 1), default));
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Rename(original.Id, owner.Id, new("Stale edit", 1), default))).Status);
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task<int> Rename(string name)
        {
            await using var db = new ProblemDbContext(options);
            try { await Service(db).Rename(original.Id, owner.Id, new(name, 2), default); return 200; }
            catch (BusinessException e) { return e.Status; }
        }
        Assert.Equal(new[] { 200, 409 }, (await Task.WhenAll(Rename("Đội A"), Rename("Đội B"))).Order().ToArray());
        Assert.Equal(3, (await service.Read(original.Id, owner.Id, default)).Revision);
        Assert.Equal(2, await f.Db.BusinessAudit.CountAsync(x => x.Action == "WorkspaceRenamed"));
        foreach (var name in new[] { " ", new string('a', 121), "bad\nname" })
            await Assert.ThrowsAsync<ArgumentException>(() => service.Rename(original.Id, owner.Id, new(name, 3), default));
    }

    [SqlFact]
    public async Task WorkspaceAuthorizationRequiresActiveMembershipAndAdminHasNoBypass()
    {
        await using var f = await SqlTestDb.CreateAsync(); var a = await Register(f.Db); var b = await Register(f.Db, "Admin");
        var service = Service(f.Db); var workspace = Assert.Single(await service.List(a.Id, default));
        Assert.DoesNotContain(await service.List(b.Id, default), x => x.Id == workspace.Id);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Read(workspace.Id, b.Id, default))).Status);
        Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Rename(workspace.Id, b.Id, new("Foreign", 1), default))).Status);
        // Future role metadata does not grant access to the owner's CRM.
        var membership = new WorkspaceMembership { WorkspaceId = workspace.Id, UserId = b.Id, Role = "Viewer" }; f.Db.Add(membership); await f.Db.SaveChangesAsync();
        Assert.Equal("Viewer", (await service.Read(workspace.Id, b.Id, default)).Role);
        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => service.Rename(workspace.Id, b.Id, new("Read only", 1), default))).Status);
        var brand = Guid.NewGuid(); await new CrmService(f.Db).SaveBrand(brand, a.Id, new("FPT University"), default);
        Assert.Empty(await new CrmService(f.Db).Brands(b.Id, default));
        foreach (var status in new[] { "Suspended", "Revoked" })
        {
            membership = await f.Db.WorkspaceMemberships.SingleAsync(x => x.WorkspaceId == workspace.Id && x.UserId == b.Id);
            membership.Status = status; await f.Db.SaveChangesAsync();
            Assert.Equal(404, (await Assert.ThrowsAsync<BusinessException>(() => service.Read(workspace.Id, b.Id, default))).Status);
        }
        membership = await f.Db.WorkspaceMemberships.SingleAsync(x => x.WorkspaceId == workspace.Id && x.UserId == b.Id);
        b = await f.Db.BusinessUsers.SingleAsync(x => x.Id == b.Id);
        membership.Status = "Active"; b.Disabled = true; await f.Db.SaveChangesAsync();
        Assert.Empty(await service.List(b.Id, default));
    }

    [SqlFact]
    public async Task FailedProvisioningRollsBackAccountMembershipAndAuditTogether()
    {
        await using var f = await SqlTestDb.CreateAsync();
        await f.Db.Database.ExecuteSqlRawAsync("ALTER TABLE Workspaces ADD CONSTRAINT CK_Test_ProvisioningFailure CHECK ([Name]<>N'Force workspace failure')");
        var error = await Assert.ThrowsAsync<DbUpdateException>(() => new AccountService(f.Db, Business(f.Db)).Register(
            new("rollback@example.test", "Force workspace failure", "workspace-test-password-123"), default));
        Assert.Equal(547, Assert.IsType<SqlException>(error.InnerException).Number);
        f.Db.ChangeTracker.Clear();
        Assert.Empty(await f.Db.BusinessUsers.ToArrayAsync()); Assert.Empty(await f.Db.Workspaces.ToArrayAsync());
        Assert.Empty(await f.Db.WorkspaceMemberships.ToArrayAsync()); Assert.Empty(await f.Db.BusinessAudit.ToArrayAsync());
    }

    [SqlFact]
    public async Task DatabaseRejectsDuplicateOwnerMembershipAndUnsupportedRoleOrStatus()
    {
        await using var f = await SqlTestDb.CreateAsync(); var a = await Register(f.Db); var b = await Register(f.Db);
        var id = (await f.Db.Workspaces.SingleAsync(x => x.OwnerUserId == a.Id)).Id; f.Db.ChangeTracker.Clear();
        f.Db.Add(new Workspace { OwnerUserId = a.Id, Name = "Duplicate owner" });
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        f.Db.Add(new WorkspaceMembership { WorkspaceId = id, UserId = a.Id });
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        foreach (var membership in new[] {
            new WorkspaceMembership { WorkspaceId = id, UserId = b.Id, Role = "PlatformAdmin" },
            new WorkspaceMembership { WorkspaceId = id, UserId = b.Id, Status = "Unknown" },
            new WorkspaceMembership { WorkspaceId = id, UserId = Guid.NewGuid() } })
        {
            f.Db.Add(membership); await Assert.ThrowsAsync<DbUpdateException>(() => f.Db.SaveChangesAsync()); f.Db.ChangeTracker.Clear();
        }
        Assert.Equal(2, await f.Db.Workspaces.CountAsync()); Assert.Equal(2, await f.Db.WorkspaceMemberships.CountAsync());
    }

    [SqlFact]
    public async Task ApiRechecksMembershipAndDisabledAccountForEveryRequest()
    {
        await using var f = await SqlTestDb.CreateAsync(); await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!);
        using var client = factory.CreateClient(new() { BaseAddress = new("https://localhost") });
        await Csrf(client);
        (await client.PostAsJsonAsync("/api/account/register", new RegisterInput(Guid.NewGuid() + "@example.test", "Revocation HTTP", "workspace-http-password-123"))).EnsureSuccessStatusCode();
        await Csrf(client);
        var membership = await f.Db.WorkspaceMemberships.SingleAsync(); var path = "/api/account/workspaces/" + membership.WorkspaceId;
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(path)).StatusCode);
        membership.Status = "Revoked"; membership.Revision++; await f.Db.SaveChangesAsync();
        Assert.Empty(await client.GetFromJsonAsync<WorkspaceView[]>("/api/account/workspaces") ?? []);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync(path, new WorkspaceInput("Revoked edit", 1))).StatusCode);
        membership.Status = "Active"; membership.Revision++; await f.Db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(path)).StatusCode);
        var user = await f.Db.BusinessUsers.SingleAsync(); user.Disabled = true; await f.Db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync(path, new WorkspaceInput("Disabled edit", 1))).StatusCode);
    }

    [SqlFact]
    public async Task ApiRequiresLoginCsrfAndFreshAccountStampAndDoesNotExposePrivateAccountFields()
    {
        await using var f = await SqlTestDb.CreateAsync(); await using var factory = new ApiTestFactory(f.Db.Database.GetConnectionString()!);
        using var client = factory.CreateClient(new() { BaseAddress = new("https://localhost") });
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/account/workspaces")).StatusCode);
        await Csrf(client);
        var response = await client.PostAsJsonAsync("/api/account/register", new RegisterInput(Guid.NewGuid() + "@example.test", "Workspace HTTP", "workspace-http-password-123")); response.EnsureSuccessStatusCode();
        var userId = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var list = await client.GetFromJsonAsync<JsonElement>("/api/account/workspaces"); var row = list.EnumerateArray().Single(); var id = row.GetProperty("id").GetGuid();
        Assert.Equal(6, row.EnumerateObject().Count()); Assert.False(row.TryGetProperty("ownerUserId", out _)); Assert.False(row.TryGetProperty("email", out _));
        Assert.EndsWith("Z", row.GetProperty("createdUtc").GetString());
        client.DefaultRequestHeaders.Remove("X-CSRF-Token");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync("/api/account/workspaces/" + id, new WorkspaceInput("No CSRF", 1))).StatusCode);
        await Csrf(client); (await client.PutAsJsonAsync("/api/account/workspaces/" + id, new WorkspaceInput("Workspace đã đổi tên", 1))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/account/workspaces/" + Guid.NewGuid())).StatusCode);
        var user = await f.Db.BusinessUsers.SingleAsync(x => x.Id == userId); user.SecurityStamp = Guid.NewGuid().ToString("N"); await f.Db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/account/workspaces")).StatusCode);
    }

    [SqlFact]
    public async Task DifferentOwnersEditingSameWorkspaceHaveOneWinnerWithoutDatabaseDeadlock()
    {
        await using var f = await SqlTestDb.CreateAsync(); var a = await Register(f.Db); var b = await Register(f.Db);
        var id = (await f.Db.Workspaces.SingleAsync(x => x.OwnerUserId == a.Id)).Id;
        f.Db.Add(new WorkspaceMembership { WorkspaceId = id, UserId = b.Id, Role = "Owner" }); await f.Db.SaveChangesAsync();
        var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        for (var round = 0; round < 8; round++)
        {
            var revision = (await Service(f.Db).Read(id, a.Id, default)).Revision;
            var ready = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously); var entered = 0;
            async Task<int> Edit(Guid actor, string name)
            {
                await using var db = new ProblemDbContext(options);
                if (Interlocked.Increment(ref entered) == 2) ready.SetResult(); await ready.Task;
                try { await Service(db).Rename(id, actor, new(name, revision), default); return 200; }
                catch (BusinessException e) { return e.Status; }
            }
            Assert.Equal(new[] { 200, 409 }, (await Task.WhenAll(Edit(a.Id, "Owner A " + round), Edit(b.Id, "Owner B " + round))).Order().ToArray());
        }
        Assert.Equal(9, (await Service(f.Db).Read(id, a.Id, default)).Revision);
        Assert.Equal(8, await f.Db.BusinessAudit.CountAsync(x => x.Action == "WorkspaceRenamed"));
    }

    private static async Task Csrf(HttpClient client)
    {
        var token = await client.GetFromJsonAsync<JsonElement>("/api/account/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-Token"); client.DefaultRequestHeaders.Add("X-CSRF-Token", token.GetProperty("token").GetString());
    }
}

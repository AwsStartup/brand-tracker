using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class DashboardEndpointsTests
{
    private static async Task<BusinessUser> CreateUserAsync(ProblemDbContext db, string name, string role = "Member")
    {
        var user = new BusinessUser { Email = Guid.NewGuid() + "@example.test", Name = name, Role = role };
        db.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    [SqlFact]
    public async Task OverviewAndCalendarAggregateOwnedRecordsAndIsolateOwnersIncludingAdmin()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var owner = await CreateUserAsync(f.Db, "Brand Manager");
        var admin = await CreateUserAsync(f.Db, "System Admin", "Admin");
        var crm = new CrmService(f.Db);

        var brandId = Guid.NewGuid();
        await crm.SaveBrand(brandId, owner.Id, new("FPT Internet — mô phỏng", "Business", "https://example.test", "Theo dõi kết nối"), default);

        var now = new DateTime(2026, 11, 27, 7, 30, 0, DateTimeKind.Utc);
        var todayLocal = DateOnly.FromDateTime(now.AddHours(7));
        var overdueDate = todayLocal.AddDays(-2);
        var upcomingDate = todayLocal.AddDays(3);

        var openCase = await crm.SaveCase(
            Guid.NewGuid(),
            owner.Id,
            new(brandId, "Mạng chập chờn giờ cao điểm", "Khách phản ánh rớt gói tối", "InProgress", "High", upcomingDate),
            default);

        await crm.SaveAction(openCase.Id, Guid.NewGuid(), owner.Id, new("Kiểm tra tuyến cáp khu vực", "Đối chiếu log", "Todo", overdueDate), default);
        await crm.SaveAction(openCase.Id, Guid.NewGuid(), owner.Id, new("Thông báo lịch bảo trì", "Gửi thông báo", "Done", upcomingDate), default);
        await crm.SaveEvidence(openCase.Id, Guid.NewGuid(), owner.Id, new("Phản hồi khách hàng", "https://example.test/post/1", "Trích dẫn người dùng ghi nhận"), default);

        var overview = await DashboardEndpoints.ReadOverviewAsync(f.Db, owner.Id, 14, now, default);
        Assert.Equal(1, overview.BrandsCount);
        Assert.Equal(1, overview.OpenCases);
        Assert.Equal(1, overview.InProgressCases);
        Assert.Equal(2, overview.TotalActions);
        Assert.Equal(1, overview.DoneActions);
        Assert.Equal(1, overview.OverdueActions);
        Assert.Equal(1, overview.TotalEvidence);
        Assert.Equal(14, overview.Daily.Length);
        Assert.Single(overview.Brands);
        Assert.Equal(50, overview.Brands[0].ProgressPercent);
        Assert.Single(overview.UpcomingActions);
        Assert.True(overview.UpcomingActions[0].IsOverdue);
        Assert.NotEmpty(overview.RecentActivities);
        Assert.Contains(overview.Alerts, a => a.Kind == "overdue_actions");

        var calendar = await DashboardEndpoints.ReadCalendarAsync(f.Db, owner.Id, todayLocal.AddDays(-10), todayLocal.AddDays(10), now, default);
        Assert.Equal(3, calendar.Events.Length);
        Assert.Contains(calendar.Events, e => e.Kind == "case" && e.CaseId == openCase.Id && !e.IsOverdue);
        Assert.Contains(calendar.Events, e => e.Kind == "action" && e.IsOverdue);

        // Strict owner isolation: Admin must NOT see owner's private CRM dashboard or calendar items.
        var adminOverview = await DashboardEndpoints.ReadOverviewAsync(f.Db, admin.Id, 14, now, default);
        Assert.Equal(0, adminOverview.BrandsCount);
        Assert.Equal(0, adminOverview.OpenCases);
        Assert.Empty(adminOverview.Brands);
        Assert.Empty(adminOverview.UpcomingActions);
        Assert.Empty(adminOverview.RecentActivities);

        var adminCalendar = await DashboardEndpoints.ReadCalendarAsync(f.Db, admin.Id, todayLocal.AddDays(-10), todayLocal.AddDays(10), now, default);
        Assert.Empty(adminCalendar.Events);
    }

    [Fact]
    public async Task RejectsInvalidDayWindowAndReversedCalendarRange()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => DashboardEndpoints.ReadOverviewAsync(null!, null, 99, DateTime.UtcNow, default));
        await Assert.ThrowsAsync<ArgumentException>(() => DashboardEndpoints.ReadCalendarAsync(null!, Guid.NewGuid(), new DateOnly(2026, 12, 10), new DateOnly(2026, 12, 1), DateTime.UtcNow, default));
    }
}

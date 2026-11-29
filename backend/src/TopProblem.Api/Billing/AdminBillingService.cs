using System.Data;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Api;

public sealed record AdminPaymentConfirmation(string Reference, string Note);
public sealed record AdminPlanGrant(Guid OperationId, Guid PlanId, string Note);

public sealed partial class BusinessService
{
    public async Task ResolvePendingOrder(Guid actor, Guid id, string note, string? reference, CancellationToken ct)
    {
        ValidateResolution(note);
        note = note.Trim();
        if (reference != null && (string.IsNullOrWhiteSpace(reference) || reference.Trim().Length > 120 || reference.Any(char.IsControl)))
            throw new ArgumentException("Nhập mã giao dịch hợp lệ, tối đa 120 ký tự.");

        var prefix = reference == null ? null : ManualPaymentPrefix(reference);
        var resolution = prefix + note;
        var action = prefix == null ? "AdminOrderCancelled" : "AdminOrderCompleted";
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await Lock("business-billing", ct);
        var order = await db.BusinessOrders.SingleOrDefaultAsync(o => o.Id == id, ct)
            ?? throw new BusinessException(404, "Không tìm thấy đơn hàng.");

        if (order.State == (prefix == null ? "Cancelled" : "Paid") &&
            await db.BusinessAudit.AnyAsync(a => a.Action == action && a.Target == order.Code && a.Note == resolution, ct))
            return;

        var now = DateTime.UtcNow;
        if (order.State != "Pending" || order.ExpiresUtc <= now)
            throw new BusinessException(409, "Đơn không còn chờ thanh toán. Hãy tải lại danh sách hoặc dùng Đối soát cho đơn hết hạn.");

        if (prefix == null)
        {
            order.State = "Cancelled";
            order.ResolutionNote = "Quản trị viên đã hủy đơn chờ thanh toán.";
        }
        else
        {
            var transferReference = reference!.Trim();
            if (await db.BusinessPayments.AnyAsync(p => p.ReceiverVerified && p.TransferType == "in" &&
                    (p.Reference == transferReference || p.OrderId == id && p.State == "Review"), ct))
                throw new BusinessException(409, "Đã có giao dịch ngân hàng tương ứng. Hãy xử lý giao dịch trong Đối soát.");
            if (await WasConfirmedManually(transferReference, ct))
                throw new BusinessException(409, "Mã giao dịch này đã được dùng để hoàn thành một đơn.");
            if (await db.BusinessUsers.AnyAsync(u => u.Id == order.UserId && u.Disabled, ct))
                throw new BusinessException(409, "Tài khoản khách hàng đang bị khóa.");

            await new CommercialService(db).ValidateReconciliation(order, ct);
            var existing = await RemainingSubscriptions(order.UserId, now).ToArrayAsync(ct);
            if (order.OrderKind == "Subscription" && existing.Any(s => s.PlanId != order.PlanId))
                throw new BusinessException(409, "Khách hàng đang có kỳ gói khác còn hiệu lực.");
            if (order.OrderKind == "SeatAddon" && !existing.Any(s => s.PlanId == order.PlanId && s.StartsUtc <= now))
                throw new BusinessException(409, "Khách hàng cần kỳ gói Business đang hoạt động để cộng ghế.");

            ActivateOrderWindow(order, existing, now);
            order.ResolutionNote = "Quản trị viên đã xác nhận thanh toán.";
        }

        Audit(actor, action, order.Code, resolution);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        events?.Publish(order.UserId, "account", "plans", "orders", "team");
    }

    public async Task<BusinessOrder> GrantPlan(Guid actor, Guid userId, AdminPlanGrant input, CancellationToken ct)
    {
        ValidateResolution(input.Note);
        if (input.OperationId == Guid.Empty || input.PlanId == Guid.Empty)
            throw new ArgumentException("Chọn gói và cung cấp mã thao tác hợp lệ.");

        var resolution = "Admin cấp gói · " + input.Note.Trim();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await Lock("business-billing", ct);
        var prior = await db.BusinessOrders.SingleOrDefaultAsync(o => o.Id == input.OperationId, ct);
        if (prior != null)
        {
            var priorNote = $"{prior.Code} · {resolution}";
            var target = userId.ToString();
            if (prior.UserId != userId || prior.PlanId != input.PlanId ||
                !await db.BusinessAudit.AnyAsync(a => a.Action == "AdminPlanGranted" && a.Target == target && a.Note == priorNote, ct))
                throw new BusinessException(409, "Mã thao tác đã được sử dụng.");
            return prior;
        }

        var user = await db.BusinessUsers.SingleOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new BusinessException(404, "Không tìm thấy tài khoản.");
        if (user.Disabled || user.Role != "Member")
            throw new BusinessException(409, "Chỉ cấp gói cho tài khoản khách hàng đang hoạt động.");
        var plan = await db.BusinessPlans.SingleOrDefaultAsync(p => p.Id == input.PlanId && p.Published, ct)
            ?? throw new BusinessException(404, "Gói chưa được mở bán.");
        var now = DateTime.UtcNow;
        if (await db.BusinessOrders.AnyAsync(o => o.UserId == userId && o.State == "Pending" && o.ExpiresUtc > now, ct))
            throw new BusinessException(409, "Hãy xử lý đơn chờ thanh toán của khách hàng trước khi cấp gói.");

        var workspaceId = await db.Workspaces.Where(w => w.OwnerUserId == userId).Select(w => (Guid?)w.Id).SingleOrDefaultAsync(ct);
        var existing = await RemainingSubscriptions(userId, now).ToArrayAsync(ct);
        var order = new BusinessOrder
        {
            Id = input.OperationId, UserId = userId, WorkspaceId = workspaceId, PlanId = plan.Id,
            Code = "PR" + Convert.ToHexString(RandomNumberGenerator.GetBytes(5)),
            PlanName = plan.Name, SeatsCount = Math.Max(1, plan.IncludedSeats),
            DurationDays = plan.DurationDays, SearchLimit = plan.SearchLimit,
            ResolutionNote = "Quản trị viên đã cấp gói.", ExpiresUtc = now
        };
        ActivateOrderWindow(order, existing, now);
        db.BusinessOrders.Add(order);
        Audit(actor, "AdminPlanGranted", userId.ToString(), $"{order.Code} · {resolution}");
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        events?.Publish(userId, "account", "plans", "orders", "team");
        return order;
    }

    private IQueryable<BusinessOrder> RemainingSubscriptions(Guid userId, DateTime now) =>
        db.BusinessOrders.AsNoTracking().Where(o => o.UserId == userId && o.OrderKind == "Subscription" &&
            o.State == "Paid" && o.EndsUtc > now);

    private static string ManualPaymentPrefix(string reference) => $"Mã giao dịch: {reference.Trim().ToUpperInvariant()}\n";

    private Task<bool> WasConfirmedManually(string reference, CancellationToken ct)
    {
        var prefix = ManualPaymentPrefix(reference);
        return db.BusinessAudit.AnyAsync(a => a.Action == "AdminOrderCompleted" && a.Note.StartsWith(prefix), ct);
    }
}

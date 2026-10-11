using Hangfire;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public sealed class NotificationPlanner(ProblemDbContext db,NotificationService service,BusinessService business,EmailOptions options,TimeProvider? clock=null)
{
    public async Task ScanAsync(Guid id,CancellationToken ct)
    {
        if(!options.Ready)return;
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);await service.Lock(id,ct);
        var user=await db.BusinessUsers.AsNoTracking().SingleOrDefaultAsync(u=>u.Id==id&&!u.Disabled,ct);
        var p=await db.Set<NotificationPreference>().SingleOrDefaultAsync(x=>x.UserId==id,ct);
        if(user==null||p==null||p.VerifiedUtc==null||p.Email!=user.Email)return;
        var now=(clock??TimeProvider.System).GetUtcNow().UtcDateTime;var cutoff=p.EnabledSinceUtc>now.AddDays(-2)?p.EnabledSinceUtc:now.AddDays(-2);
        async Task Queue(string key,string category,string title,string text,string route="account")=>
            await service.QueueAsync(user,key,category,title,text,route,now.AddDays(2),ct);
        if(p.Billing)
        {
            var paid=await db.BusinessOrders.AsNoTracking().Where(o=>o.UserId==id&&o.State=="Paid"&&o.PaidUtc>=cutoff&&
                !db.Set<EmailNotification>().Any(n=>n.UserId==id&&n.EventKey=="paid:"+o.Id.ToString()))
                .OrderBy(o=>o.PaidUtc).Take(50).ToArrayAsync(ct);
            foreach(var order in paid)await Queue("paid:"+order.Id,"Billing","Đã xác nhận thanh toán ProblemRadar",
                $"Đơn {order.Code}: {order.AmountVnd:N0} VND. Gói {order.PlanName}, {order.SearchLimit} lượt. Thời hạn {order.StartsUtc:dd/MM/yyyy HH:mm} → {order.EndsUtc:dd/MM/yyyy HH:mm} UTC. Đây là xác nhận thanh toán, không phải hóa đơn thuế.");
            var active=await db.BusinessOrders.AsNoTracking().Where(o=>o.UserId==id&&o.State=="Paid"&&o.StartsUtc<=now&&o.EndsUtc>now&&o.EndsUtc<=now.AddDays(3)).ToArrayAsync(ct);
            foreach(var order in active)
                if(!await db.BusinessOrders.AnyAsync(o=>o.UserId==id&&o.State=="Paid"&&o.StartsUtc>=order.EndsUtc,ct))
                    await Queue("expires:"+order.Id,"Billing","Gói ProblemRadar sắp hết hạn",$"Gói {order.PlanName} hết hạn lúc {order.EndsUtc:dd/MM/yyyy HH:mm} UTC. Bạn có thể mua kỳ tiếp theo tại trang Gói dịch vụ. Hệ thống không tự trừ tiền.","pricing");
            var e=await business.Entitlements(id,ct);
            if(e.Limit>0&&e.Used>=Math.Ceiling(e.Limit*.8))await Queue($"quota:{e.OrderId}:{e.Start:yyyyMMdd}","Billing","Hạn mức nghiên cứu sắp hết",
                $"Bạn đã dùng {e.Used}/{e.Limit} lượt trong kỳ. Đọc lại lịch sử và kết quả cache hợp lệ không phát sinh lượt mới. Mua kỳ tiếp theo hiện nối thời gian, không bổ sung lượt vào kỳ đang dùng.");
        }
        if(p.Research)
        {
            // Metadata only. Email never copies comments or AI conclusions that may be invalidated later.
            var owner=id.ToString("N");
            var runs=await db.ResearchAnswerRuns.AsNoTracking().Where(r=>r.OwnerKey==owner&&r.CreatedUtc>=cutoff&&r.State=="Complete"&&r.CachedFromId==null&&
                !db.Set<EmailNotification>().Any(n=>n.UserId==id&&n.EventKey=="answer:"+r.Id.ToString()))
                .OrderBy(r=>r.CreatedUtc).Take(30).Select(r=>r.Id).ToArrayAsync(ct);
            foreach(var run in runs)await Queue("answer:"+run,"Research","Nghiên cứu của bạn đã hoàn tất","Kết quả tổng hợp đã được lưu. Mở lịch sử trong Khám phá để đọc kết quả và kiểm tra bằng chứng còn hiệu lực.","explore");
            var live=await db.LiveResearchRuns.AsNoTracking().Where(r=>r.UserId==id&&r.CreatedUtc>=cutoff&&(r.State=="Complete"||r.State=="Partial"||r.State=="Failed"||r.State=="Cancelled")&&
                !db.Set<EmailNotification>().Any(n=>n.UserId==id&&n.EventKey=="live:"+r.Id.ToString()))
                .OrderBy(r=>r.CreatedUtc).Take(30).Select(r=>new{r.Id,r.State}).ToArrayAsync(ct);
            foreach(var run in live)await Queue("live:"+run.Id,"Research","Lượt tìm trực tiếp đã kết thúc",$"Trạng thái: {run.State}. Mở lịch sử để xem phần dữ liệu thu được và giới hạn nguồn.","explore");
        }
        if(p.CollectionDigest&&user.Role=="Admin")
        {
            var local=now.AddHours(7);var day=DateTime.SpecifyKind(local.Date,DateTimeKind.Utc);var end=day.AddHours(-7);var start=end.AddDays(-1);
            // One completed calendar day at 08:00 Vietnam time, never one email per hourly crawl.
            if(local.Hour>=8&&end>p.EnabledSinceUtc)
            {
                if(start<p.EnabledSinceUtc)start=p.EnabledSinceUtc;
                var checks=db.CollectionChecks.Where(c=>c.StartedUtc>=start&&c.StartedUtc<end);
                var total=await checks.CountAsync(ct);var queued=await checks.SumAsync(c=>(int?)c.Queued,ct)??0;
                var failed=await checks.CountAsync(c=>c.State=="Failed"||c.State=="Partial"||c.State=="BacklogFull",ct);
                await Queue("digest:"+day.ToString("yyyyMMdd"),"CollectionDigest","Bản tin thu thập ProblemRadar",
                    $"Ngày {day.AddDays(-1):dd/MM/yyyy} (UTC+7): {total} lượt kiểm tra lịch, {queued} tác vụ được xếp hàng, {failed} lượt có lỗi/giới hạn. Số tác vụ xếp hàng không phải số bài tải thành công. Xem lịch sử và hàng đợi để kiểm tra.","sources");
            }
        }
        p.LastScannedUtc=now;await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
}

public sealed class EmailDispatcher(ProblemDbContext db,NotificationService service,IEmailTransport transport,EmailOptions options)
{
    public async Task<bool> DeliverAsync(Guid id,CancellationToken ct)
    {
        if(!options.Ready)return false;var now=DateTime.UtcNow;var lease=Guid.NewGuid();
        var changed=await db.Set<EmailNotification>().Where(n=>n.Id==id&&n.State=="Pending"&&n.NextAttemptUtc<=now&&n.ExpiresUtc>now&&n.Attempts<5)
            .ExecuteUpdateAsync(p=>p.SetProperty(n=>n.State,"Sending").SetProperty(n=>n.LeaseToken,lease)
                .SetProperty(n=>n.LeaseUntilUtc,now.AddMinutes(2)).SetProperty(n=>n.Attempts,n=>n.Attempts+1),ct);
        if(changed==0)return false;
        var n=await db.Set<EmailNotification>().AsNoTracking().SingleAsync(n=>n.Id==id,ct);
        var state="Unknown";string? error=null;DateTime? sent=null;
        try
        {
            var user=await db.BusinessUsers.AsNoTracking().SingleAsync(u=>u.Id==n.UserId,ct);
            var p=await db.Set<NotificationPreference>().AsNoTracking().SingleOrDefaultAsync(p=>p.UserId==n.UserId,ct);
            var payload=service.Read(n);
            var allowed=!user.Disabled&&p!=null&&payload.To==user.Email&&p.Email==user.Email&&
                (n.Category=="Verification"?p.VerifiedUtc==null&&p.VerificationExpiresUtc>now&&p.VerificationExpiresUtc==n.ExpiresUtc:
                 p.VerifiedUtc!=null&&(n.Category=="Billing"&&p.Billing||n.Category=="Research"&&p.Research||n.Category=="CollectionDigest"&&p.CollectionDigest&&user.Role=="Admin"));
            if(!allowed)state="Cancelled";
            else {await transport.SendAsync(n.Id,n.Subject,payload,ct);state="Sent";sent=DateTime.UtcNow;}
        }
        catch(EmailDeliveryException e){error=e.Message;state=e.SafeToRetry&&n.Attempts<5?"Pending":e.Message=="SmtpAcceptanceUnknown"?"Unknown":"Failed";}
        catch(System.Security.Cryptography.CryptographicException){state="Failed";error="PayloadUnavailable";}
        catch(OperationCanceledException){state="Unknown";error="DeliveryInterrupted";}
        catch{state="Unknown";error="DeliveryInterrupted";}
        await db.Set<EmailNotification>().Where(x=>x.Id==id&&x.LeaseToken==lease).ExecuteUpdateAsync(p=>p
            .SetProperty(x=>x.State,state).SetProperty(x=>x.ErrorCode,error).SetProperty(x=>x.SentUtc,sent)
            .SetProperty(x=>x.LeaseUntilUtc,(DateTime?)null).SetProperty(x=>x.LeaseToken,(Guid?)null)
            .SetProperty(x=>x.NextAttemptUtc,DateTime.UtcNow.AddMinutes(Math.Pow(2,n.Attempts)))
            .SetProperty(x=>x.ProtectedPayload,state=="Pending"?n.ProtectedPayload:""),CancellationToken.None);
        return state=="Sent";
    }
}

public sealed class EmailNotificationJob(IServiceScopeFactory scopes,EmailOptions options,ILogger<EmailNotificationJob> logger)
{
    [Queue("notifications")]
    [AutomaticRetry(Attempts=0)]
    [DisableConcurrentExecution(300)]
    public async Task RunAsync(CancellationToken ct)
    {
        if(!options.Ready)return;
        await using var scope=scopes.CreateAsyncScope();var db=scope.ServiceProvider.GetRequiredService<ProblemDbContext>();var now=DateTime.UtcNow;
        await db.Set<EmailNotification>().Where(n=>n.State=="Sending"&&n.LeaseUntilUtc<now).ExecuteUpdateAsync(p=>p.SetProperty(n=>n.State,"Unknown").SetProperty(n=>n.ErrorCode,"DeliveryInterrupted").SetProperty(n=>n.ProtectedPayload,""),ct);
        await db.Set<EmailNotification>().Where(n=>n.State=="Pending"&&n.ExpiresUtc<=now).ExecuteUpdateAsync(p=>p.SetProperty(n=>n.State,"Expired").SetProperty(n=>n.ProtectedPayload,""),ct);
        var users=await db.Set<NotificationPreference>().AsNoTracking().Where(p=>p.VerifiedUtc!=null&&(p.Billing||p.Research||p.CollectionDigest)&&
            db.BusinessUsers.Any(u=>u.Id==p.UserId&&!u.Disabled))
            .OrderBy(p=>p.LastScannedUtc).Take(50).Select(p=>p.UserId).ToArrayAsync(ct);
        foreach(var user in users)
        {
            ct.ThrowIfCancellationRequested();
            try{await using var unit=scopes.CreateAsyncScope();await unit.ServiceProvider.GetRequiredService<NotificationPlanner>().ScanAsync(user,ct);}
            catch(OperationCanceledException) when(ct.IsCancellationRequested){throw;}
            catch(Exception e){logger.LogWarning("Notification planning failed ({ErrorType})",e.GetType().Name);}
        }
        var ids=await db.Set<EmailNotification>().Where(n=>n.State=="Pending"&&n.NextAttemptUtc<=DateTime.UtcNow&&n.ExpiresUtc>DateTime.UtcNow)
            .OrderBy(n=>n.CreatedUtc).Take(20).Select(n=>n.Id).ToArrayAsync(ct);
        foreach(var id in ids)
        {
            ct.ThrowIfCancellationRequested();await using var unit=scopes.CreateAsyncScope();
            await unit.ServiceProvider.GetRequiredService<EmailDispatcher>().DeliverAsync(id,ct);
        }
    }
}

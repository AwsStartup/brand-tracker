using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public static class NotificationEndpoints
{
    public static void MapNotificationEndpoints(this WebApplication app)
    {
        app.MapGet("/api/account/notifications",async(HttpContext c,ProblemDbContext db,EmailOptions o,CancellationToken ct)=>
        {
            var user=(BusinessUser)c.Items["business-user"]!;
            var p=await db.Set<NotificationPreference>().AsNoTracking().SingleOrDefaultAsync(x=>x.UserId==user.Id,ct);
            var verified=p?.Email==user.Email&&p.VerifiedUtc!=null;
            return new{user.Email,verified,available=o.Ready,billing=verified&&p!.Billing,research=verified&&p!.Research,
                collectionDigest=verified&&p!.CollectionDigest&&user.Role=="Admin",canReceiveCollection=user.Role=="Admin"};
        });
        app.MapPut("/api/account/notifications",async(NotificationChoices input,HttpContext c,NotificationService service,CancellationToken ct)=>
        {await service.SaveAsync((BusinessUser)c.Items["business-user"]!,input,ct);return Results.NoContent();});
        app.MapPost("/api/account/notifications/verify/request",async(HttpContext c,NotificationService service,CancellationToken ct)=>
        {await service.RequestVerificationAsync((BusinessUser)c.Items["business-user"]!,ct);return Results.Accepted();}).RequireRateLimiting("accounts");
        app.MapPost("/api/account/notifications/verify",async(VerificationInput input,HttpContext c,NotificationService service,CancellationToken ct)=>
        {await service.VerifyAsync((BusinessUser)c.Items["business-user"]!,input.Code,ct);return Results.NoContent();}).RequireRateLimiting("accounts");
        app.MapGet("/api/account/notifications/history",async(HttpContext c,ProblemDbContext db,CancellationToken ct)=>
            await db.Set<EmailNotification>().AsNoTracking().Where(n=>n.UserId==BusinessEndpoints.UserId(c)).OrderByDescending(n=>n.CreatedUtc).Take(30)
                .Select(n=>new{n.Id,n.Category,n.Subject,n.State,n.Attempts,n.ErrorCode,n.CreatedUtc,n.SentUtc}).ToArrayAsync(ct));
        app.MapGet("/api/admin/notifications",async(ProblemDbContext db,EmailOptions o,CancellationToken ct)=>new{
            enabled=o.Enabled,configured=o.Configured,ready=o.Ready,
            pending=await db.Set<EmailNotification>().CountAsync(n=>n.State=="Pending",ct),
            uncertain=await db.Set<EmailNotification>().CountAsync(n=>n.State=="Unknown",ct),
            items=await db.Set<EmailNotification>().AsNoTracking().OrderByDescending(n=>n.CreatedUtc).Take(50)
                .Select(n=>new{n.Id,n.UserId,n.Subject,n.Category,n.State,n.Attempts,n.ErrorCode,n.CreatedUtc,n.SentUtc}).ToArrayAsync(ct)});
    }
}

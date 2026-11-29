using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;
public sealed record OrderInput(Guid PlanId,string? DiscountCode=null);
public sealed record UserAdminInput(string Role,bool Disabled);
public sealed record PlanStateInput(bool Published);
public sealed record NoteInput(string Note);
public sealed record ReconcileInput(string OrderCode,string Note);
public static class BusinessEndpoints
{
    public static Guid UserId(HttpContext context)=>Guid.Parse(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    public static bool IsAdmin(HttpContext context)=>context.Items["business-user"] is BusinessUser {Role:"Admin"};
    public static object UserView(BusinessUser u)=>new{u.Id,u.Email,u.Name,u.Role,u.Disabled,u.CreatedUtc};
    public static object OrderView(BusinessOrder o)=>new{o.Id,o.UserId,o.WorkspaceId,o.PlanId,o.OrderKind,o.SeatsCount,o.Code,o.PlanName,o.AmountVnd,listPriceVnd=o.ListPriceVnd??o.AmountVnd,o.DiscountVnd,o.DiscountCode,o.DurationDays,o.SearchLimit,
        state=o.State=="Pending"&&o.ExpiresUtc<DateTime.UtcNow?"Expired":o.State,o.CreatedUtc,o.ExpiresUtc,o.PaidUtc,o.StartsUtc,o.EndsUtc,o.ResolutionNote};
    public static void MapBusinessEndpoints(this WebApplication app)
    {
        app.MapGet("/api/account/csrf",(HttpContext c,IAntiforgery anti)=> {c.Response.Headers.CacheControl="no-store";return new{token=anti.GetAndStoreTokens(c).RequestToken};});
        app.MapGet("/api/account/me",async(HttpContext c,BusinessOptions o,BusinessService service,WorkspaceService workspaces,CancellationToken ct)=>
        {
            c.Response.Headers.CacheControl="no-store";
            if(c.Items["business-user"] is not BusinessUser u)
                return Results.Ok(new{enabled=o.Enabled,realtimeEnabled=false,user=(object?)null});
            var wsCtx = await workspaces.GetSessionContext(u.Id, ct);
            return Results.Ok(new{enabled=o.Enabled,realtimeEnabled=true,user=UserView(u),entitlement=await service.Entitlements(u.Id,ct),activeWorkspace=wsCtx,workspaces=wsCtx.Workspaces});
        });
        app.MapPost("/api/account/register",async(RegisterInput input,AccountService accounts,BillingGatewayConfiguration billingCfg,HttpContext c,CancellationToken ct)=>
        {
            var (o,_)=billingCfg.Resolve();
            if(!o.RegistrationEnabled)throw new BusinessException(403,"Đăng ký đang tạm đóng.");
            var user=await accounts.Register(input,ct);await AccountService.SignIn(c,user);return Results.Ok(UserView(user));
        }).RequireRateLimiting("accounts");
        app.MapPost("/api/account/login",async(LoginInput input,AccountService accounts,HttpContext c,CancellationToken ct)=>
        {var user=await accounts.Login(input,ct);await AccountService.SignIn(c,user);return Results.Ok(UserView(user));}).RequireRateLimiting("accounts");
        app.MapPost("/api/account/logout",async(HttpContext c)=>{await c.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);return Results.NoContent();});
        app.MapPost("/api/account/password",async(PasswordInput input,AccountService accounts,HttpContext c,CancellationToken ct)=>
        {await accounts.ChangePassword(UserId(c),input,ct);await c.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);return Results.NoContent();}).RequireRateLimiting("accounts");
        app.MapPost("/api/account/reset",async(ResetInput input,AccountService accounts,CancellationToken ct)=>{await accounts.Reset(input,ct);return Results.NoContent();}).RequireRateLimiting("accounts");
        app.MapGet("/api/billing/plans",async(ProblemDbContext db,BillingGatewayConfiguration billingCfg,CancellationToken ct)=>{var (o,vnpay)=billingCfg.Resolve();return new
        {plans=await db.BusinessPlans.AsNoTracking().Where(x=>x.Published).OrderBy(x=>x.PriceVnd).ToListAsync(ct),freeSearchLimit=o.FreeSearchLimit,checkoutEnabled=o.CheckoutEnabled&&(o.PaymentReady||vnpay.Ready),
            freeCouponCheckoutEnabled=o.CheckoutEnabled,
            sepayEnabled=o.PaymentReady,vnpayEnabled=vnpay.Ready,
            billingMode=vnpay.Ready&&o.PaymentReady?"sepay-vietqr-and-vnpay":vnpay.Ready?"vnpay-gateway":"prepaid-bank-transfer",
            renewal="manual-purchase-auto-activation",proposals=CommercialService.Proposals,businessProposal=CommercialService.BusinessTeamProposal};});
        app.MapGet("/api/billing/subscription",async(HttpContext c,BusinessService service,CancellationToken ct)=>
            await service.Subscription(UserId(c),ct));
        app.MapGet("/api/billing/orders",async(HttpContext c,ProblemDbContext db,CancellationToken ct)=>
            (await db.BusinessOrders.AsNoTracking().Where(x=>x.UserId==UserId(c)).OrderByDescending(x=>x.CreatedUtc).Take(100).ToListAsync(ct)).Select(OrderView));
        app.MapPost("/api/billing/orders",async(OrderInput input,HttpContext c,BusinessService service,BillingGatewayConfiguration billingCfg,CancellationToken ct)=>
        {var (o,vnpay)=billingCfg.Resolve();var order=await service.CreateOrder(UserId(c),input.PlanId,ct,input.DiscountCode);return Results.Ok(new{order=OrderView(order),bank=new{o.BankName,o.BankAccount,o.BankAccountName,vietQrUrl=VietQrHelper.BuildUrl(o,order)},gateways=new{sepay=o.PaymentReady,vnpay=vnpay.Ready}});});
        app.MapPost("/api/billing/seats/quote",(SeatQuoteInput input,HttpContext c,BusinessService service,CancellationToken ct)=>
            service.QuoteSeats(UserId(c),input.SeatsToAdd,ct));
        app.MapPost("/api/billing/seats/orders",async(SeatQuoteInput input,HttpContext c,BusinessService service,BillingGatewayConfiguration billingCfg,CancellationToken ct)=>
        {var (o,vnpay)=billingCfg.Resolve();var quote=await service.QuoteSeats(UserId(c),input.SeatsToAdd,ct);var order=await service.CreateSeatOrder(UserId(c),input.SeatsToAdd,ct);return Results.Ok(new{order=OrderView(order),quote,bank=new{o.BankName,o.BankAccount,o.BankAccountName,vietQrUrl=VietQrHelper.BuildUrl(o,order)},gateways=new{sepay=o.PaymentReady,vnpay=vnpay.Ready}});});
        app.MapGet("/api/billing/orders/{id:guid}",async(Guid id,HttpContext c,ProblemDbContext db,BillingGatewayConfiguration billingCfg,CancellationToken ct)=>
        {var (o,vnpay)=billingCfg.Resolve();var order=await db.BusinessOrders.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==id&&x.UserId==UserId(c),ct);return order==null?Results.NotFound():Results.Ok(new{order=OrderView(order),bank=new{o.BankName,o.BankAccount,o.BankAccountName,vietQrUrl=VietQrHelper.BuildUrl(o,order)},gateways=new{sepay=o.PaymentReady,vnpay=vnpay.Ready}});});
        app.MapPost("/api/billing/orders/{id:guid}/cancel",async(Guid id,HttpContext c,BusinessService service,CancellationToken ct)=>{await service.Cancel(UserId(c),id,ct);return Results.NoContent();});
        app.MapPost("/api/billing/orders/{id:guid}/vnpay",async(Guid id,HttpContext c,VnPayService vnpay,EmailOptions email,CancellationToken ct)=>
        {
            var baseUrl=!string.IsNullOrWhiteSpace(email.PublicBaseUrl)?email.PublicBaseUrl:$"{c.Request.Scheme}://{c.Request.Host}";
            var ip=c.Connection.RemoteIpAddress?.ToString()??"127.0.0.1";
            var (paymentUrl,txnRef)=await vnpay.CreatePaymentUrlAsync(UserId(c),id,ip,baseUrl,ct);
            return Results.Ok(new{paymentUrl,txnRef});
        });
        app.MapMethods("/api/billing/vnpay/ipn",["GET","POST"],async(HttpContext c,VnPayService vnpay,CancellationToken ct)=>
        {
            var dict=c.Request.Query.ToDictionary(k=>k.Key,v=>v.Value.ToString(),StringComparer.Ordinal);
            var res=await vnpay.ProcessCallbackAsync(dict,ct);
            return Results.Ok(new{RspCode=res.RspCode,Message=res.Message});
        });
        app.MapGet("/api/billing/vnpay/return",async(HttpContext c,VnPayService vnpay,CancellationToken ct)=>
        {
            var dict=c.Request.Query.ToDictionary(k=>k.Key,v=>v.Value.ToString(),StringComparer.Ordinal);
            var res=await vnpay.ProcessCallbackAsync(dict,ct);
            var target=res.OrderId.HasValue?$"/?gateway=vnpay&result={Uri.EscapeDataString(res.Outcome)}&orderId={res.OrderId.Value:D}":$"/?gateway=vnpay&result={Uri.EscapeDataString(res.Outcome)}";
            if(res.OrderId.HasValue)target=$"/checkout/{res.OrderId.Value:D}?gateway=vnpay&result={Uri.EscapeDataString(res.Outcome)}";
            else target=$"/plans?gateway=vnpay&result={Uri.EscapeDataString(res.Outcome)}";
            return Results.Redirect(target);
        });
        app.MapPost("/api/billing/sepay/webhook",async(SePayEvent input,HttpContext c,BillingGatewayConfiguration billingCfg,BusinessService service,CancellationToken ct)=>
        {
            var (o,_)=billingCfg.Resolve();
            if(!o.PaymentReady)return Results.StatusCode(503);
            if(!BusinessService.CheckWebhookKey(c.Request.Headers.Authorization.ToString(),o.SePayWebhookKey))return Results.Unauthorized();
            await service.Receive(input,ct);return Results.Ok(new{success=true});
        });
        app.MapGet("/api/admin/billing-gateways",async(BillingGatewayConfiguration billingCfg,CancellationToken ct)=>
            await billingCfg.ReadStatusAsync(ct));
        app.MapPut("/api/admin/billing-gateways",async(BillingGatewayUpdateInput input,HttpContext c,BillingGatewayConfiguration billingCfg,CancellationToken ct)=>
            await billingCfg.SaveAsync(UserId(c),input,ct));
        app.MapPost("/api/admin/billing-gateways/publish-templates",async(HttpContext c,ProblemDbContext db,BusinessService service,CancellationToken ct)=>
        {
            var created=await new CommercialService(db).InstallDraftPlans(UserId(c),ct);
            var unpublished=await db.BusinessPlans.Where(x=>!x.Published).ToListAsync(ct);
            foreach(var p in unpublished)p.Published=true;
            if(unpublished.Count>0){service.Audit(UserId(c),"PlansPublishedBulk","BusinessPlans",$"Published {unpublished.Count} plans");await db.SaveChangesAsync(ct);}
            return new{created,published=await db.BusinessPlans.CountAsync(x=>x.Published,ct)};
        });
        app.MapGet("/api/admin/overview",async(ProblemDbContext db,BillingGatewayConfiguration billingCfg,CancellationToken ct)=>
        {
            var (o,vnpay)=billingCfg.Resolve();
            var now=DateTime.UtcNow;var month=new DateTime(now.Year,now.Month,1);
            return new {customers=await db.BusinessUsers.CountAsync(x=>x.Role=="Member",ct),activeSubscriptions=await db.BusinessOrders.CountAsync(x=>x.State=="Paid"&&x.StartsUtc<=now&&x.EndsUtc>now,ct),
                collectedVnd=await db.BusinessOrders.Where(x=>x.PaidUtc!=null).SumAsync(x=>(long?)x.AmountVnd,ct)??0,
                collectedThisMonthVnd=await db.BusinessOrders.Where(x=>x.PaidUtc>=month).SumAsync(x=>(long?)x.AmountVnd,ct)??0,
                pendingOrders=await db.BusinessOrders.CountAsync(x=>x.State=="Pending"&&x.ExpiresUtc>now,ct),paymentsToReview=await db.BusinessPayments.CountAsync(x=>x.State=="Review",ct),
                searchesThisMonth=await db.BusinessUsage.CountAsync(x=>!x.Refunded&&x.CreatedUtc>=month,ct),crawlBacklog=await db.CrawlRuns.CountAsync(x=>x.State=="Queued"||x.State=="Running",ct),
                paymentConfigured=o.PaymentReady||vnpay.Ready,sepayConfigured=o.PaymentReady,vnpayConfigured=vnpay.Ready,checkoutEnabled=o.CheckoutEnabled,registrationEnabled=o.RegistrationEnabled};
        });
        app.MapGet("/api/admin/users",async(string? q,int? page,ProblemDbContext db,CancellationToken ct)=>
        {
            var skip=(Math.Clamp(page??1,1,10000)-1)*50;var query=db.BusinessUsers.AsNoTracking();
            if(!string.IsNullOrWhiteSpace(q)){if(q.Length>120)throw new ArgumentException("Từ khóa quá dài.");query=query.Where(x=>x.Email.Contains(q)||x.Name.Contains(q));}
            return new{total=await query.CountAsync(ct),items=(await query.OrderByDescending(x=>x.CreatedUtc).ThenBy(x=>x.Id).Skip(skip).Take(50).ToListAsync(ct)).Select(UserView)};
        });
        app.MapPost("/api/admin/users/{id:guid}",async(Guid id,UserAdminInput input,HttpContext c,ProblemDbContext db,BusinessService service,CancellationToken ct)=>
        {
            if(input.Role is not("Admin" or "Member"))throw new ArgumentException("Vai trò không hợp lệ.");
            if(id==UserId(c))throw new BusinessException(409,"Không tự thay đổi quyền hoặc khóa tài khoản đang quản trị.");
            await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
            var user=await db.BusinessUsers.SingleOrDefaultAsync(x=>x.Id==id,ct)??throw new BusinessException(404,"Không tìm thấy tài khoản.");
            if(user.Role=="Admin"&&(!input.Role.Equals("Admin")||input.Disabled)&&await db.BusinessUsers.CountAsync(x=>x.Role=="Admin"&&!x.Disabled,ct)<=1)
                throw new BusinessException(409,"Phải giữ ít nhất một admin đang hoạt động.");
            user.Role=input.Role;user.Disabled=input.Disabled;user.SecurityStamp=Guid.NewGuid().ToString("N");service.Audit(UserId(c),"AccountUpdated",id.ToString(),$"{input.Role}; disabled={input.Disabled}");
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return Results.NoContent();
        });
        app.MapPost("/api/admin/users/{id:guid}/reset",async(Guid id,HttpContext c,AccountService accounts,CancellationToken ct)=>
            new{token=await accounts.IssueReset(UserId(c),id,ct),expiresInMinutes=30});
        app.MapGet("/api/admin/users/{id:guid}/usage", (Guid id, int? page, ProblemDbContext db, CancellationToken ct) =>
            new BillingQueries(db).Usage(id, page ?? 1, ct));
        app.MapPost("/api/admin/users/{id:guid}/grant-plan", async (Guid id, AdminPlanGrant input, HttpContext c, BusinessService service, CancellationToken ct) =>
        {
            var order = await service.GrantPlan(UserId(c), id, input, ct);
            return Results.Ok(new { order.Id, order.Code, order.PlanName, order.StartsUtc, order.EndsUtc });
        });
        app.MapGet("/api/admin/plans",async(ProblemDbContext db,CancellationToken ct)=>await db.BusinessPlans.AsNoTracking().OrderBy(x=>x.PriceVnd).ToListAsync(ct));
        app.MapPost("/api/admin/plans/install-business-template",async(HttpContext c,ProblemDbContext db,CancellationToken ct)=>
            Results.Ok(await new CommercialService(db).InstallBusinessDraftPlan(UserId(c),ct)));
        app.MapPost("/api/admin/plans",async(PlanInput input,HttpContext c,ProblemDbContext db,BusinessService service,CancellationToken ct)=>
        {
            BusinessService.ValidatePlan(input);
            var (tier,included,maxSeats,extraPrice)=BusinessService.NormalizePlanSeats(input);
            var p=new BusinessPlan{Name=input.Name.Trim(),Description=input.Description,PriceVnd=input.PriceVnd,DurationDays=input.DurationDays,SearchLimit=input.SearchLimit,Published=input.Published,
                PlanTier=tier,IncludedSeats=included,MaxSeats=maxSeats,ExtraSeatPriceVnd=extraPrice};
            db.BusinessPlans.Add(p);service.Audit(UserId(c),"PlanCreated",p.Id.ToString(),$"{p.Name}; tier={tier}; seats={included}/{maxSeats}; extra={extraPrice}");await db.SaveChangesAsync(ct);return Results.Ok(p);
        });
        app.MapPut("/api/admin/plans/{id:guid}",async(Guid id,PlanInput input,HttpContext c,ProblemDbContext db,BusinessService service,CancellationToken ct)=>
        {
            BusinessService.ValidatePlan(input);
            var (tier,included,maxSeats,extraPrice)=BusinessService.NormalizePlanSeats(input);
            var p=await db.BusinessPlans.SingleOrDefaultAsync(x=>x.Id==id,ct)??throw new BusinessException(404,"Không tìm thấy gói.");
            p.Name=input.Name.Trim();p.Description=input.Description;p.PriceVnd=input.PriceVnd;p.DurationDays=input.DurationDays;p.SearchLimit=input.SearchLimit;p.Published=input.Published;
            p.PlanTier=tier;p.IncludedSeats=included;p.MaxSeats=maxSeats;p.ExtraSeatPriceVnd=extraPrice;
            service.Audit(UserId(c),"PlanUpdated",id.ToString(),$"{p.Name}; {p.PriceVnd} VND; {p.DurationDays}d; {p.SearchLimit} searches; tier={tier}; seats={included}/{maxSeats}; extra={extraPrice}; published={p.Published}");await db.SaveChangesAsync(ct);return Results.Ok(p);
        });
        app.MapPost("/api/admin/plans/{id:guid}/state",async(Guid id,PlanStateInput input,HttpContext c,ProblemDbContext db,BusinessService service,CancellationToken ct)=>
        {
            var p=await db.BusinessPlans.SingleOrDefaultAsync(x=>x.Id==id,ct)??throw new BusinessException(404,"Không tìm thấy gói.");
            p.Published=input.Published;
            service.Audit(UserId(c),"PlanStateChanged",id.ToString(),$"{p.Name}; published={p.Published}");
            await db.SaveChangesAsync(ct);
            return Results.Ok(p);
        });
        app.MapDelete("/api/admin/plans/{id:guid}",async(Guid id,HttpContext c,ProblemDbContext db,BusinessService service,CancellationToken ct)=>
        {
            var p=await db.BusinessPlans.SingleOrDefaultAsync(x=>x.Id==id,ct)??throw new BusinessException(404,"Không tìm thấy gói.");
            if(await db.BusinessOrders.AnyAsync(x=>x.PlanId==id,ct)||await db.Set<BusinessDiscount>().AnyAsync(x=>x.PlanId==id,ct))
                throw new BusinessException(409,"Gói đã gắn với đơn hàng hoặc mã ưu đãi — hãy gạt công tắc Tắt mở bán thay vì xóa.");
            db.BusinessPlans.Remove(p);
            service.Audit(UserId(c),"PlanDeleted",id.ToString(),p.Name);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });
        app.MapGet("/api/admin/orders",([AsParameters] BillingFilter filter,ProblemDbContext db,CancellationToken ct)=>new BillingQueries(db).Orders(filter,ct));
        app.MapPost("/api/admin/orders/{id:guid}/complete", async (Guid id, AdminPaymentConfirmation input, HttpContext c, BusinessService service, CancellationToken ct) =>
        {
            await service.ResolvePendingOrder(UserId(c), id, input.Note, input.Reference ?? "", ct);
            return Results.NoContent();
        });
        app.MapPost("/api/admin/orders/{id:guid}/cancel", async (Guid id, NoteInput input, HttpContext c, BusinessService service, CancellationToken ct) =>
        {
            await service.ResolvePendingOrder(UserId(c), id, input.Note, null, ct);
            return Results.NoContent();
        });
        app.MapPost("/api/admin/orders/{id:guid}/revoke",async(Guid id,NoteInput input,HttpContext c,BusinessService service,CancellationToken ct)=>
        {await service.Revoke(UserId(c),id,input.Note,ct);return Results.NoContent();});
        app.MapGet("/api/admin/payments",([AsParameters] BillingFilter filter,ProblemDbContext db,CancellationToken ct)=>new BillingQueries(db).Payments(filter,ct));
        app.MapGet("/api/admin/payments/{id:long}/preview",(long id,string orderCode,BusinessService service,CancellationToken ct)=>service.PreviewReconcile(id,orderCode,ct));
        app.MapPost("/api/admin/payments/{id:long}/apply",async(long id,ReconcileInput input,HttpContext c,BusinessService service,CancellationToken ct)=>
        {
            await service.Reconcile(UserId(c),id,input.OrderCode,input.Note,ct);return Results.NoContent();
        });
        app.MapPost("/api/admin/payments/{id:long}/review",async(long id,NoteInput input,HttpContext c,BusinessService service,CancellationToken ct)=>
        {
            await service.ReviewPayment(UserId(c),id,input.Note,ct);return Results.NoContent();
        });
        app.MapGet("/api/admin/audit", async (int? page, string? q, ProblemDbContext db, CancellationToken ct) =>
        {
            if (q?.Length > 120) throw new ArgumentException("Từ khóa quá dài.");
            var query = from entry in db.BusinessAudit.AsNoTracking()
                        join actor in db.BusinessUsers on entry.ActorId equals (Guid?)actor.Id into actors
                        from actor in actors.DefaultIfEmpty()
                        select new { entry.Id, entry.ActorId, ActorName = actor == null ? null : actor.Name,
                            ActorEmail = actor == null ? null : actor.Email, entry.Action, entry.Target, entry.Note, entry.CreatedUtc };
            if (!string.IsNullOrWhiteSpace(q))
            {
                var term = q.Trim();
                query = query.Where(e => e.Action.Contains(term) || e.Target.Contains(term) || e.Note.Contains(term) ||
                    e.ActorName != null && e.ActorName.Contains(term) || e.ActorEmail != null && e.ActorEmail.Contains(term));
            }
            return await query.OrderByDescending(e => e.Id).Skip((Math.Clamp(page ?? 1, 1, 10000) - 1) * 50).Take(50).ToListAsync(ct);
        });
    }
}

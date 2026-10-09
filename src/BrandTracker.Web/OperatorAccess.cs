using System.Net;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using BrandTracker.Application;
using BrandTracker.Domain;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.RateLimiting;

namespace BrandTracker.Web;

public sealed class OperatorAccess
{
    public bool Enabled { get; }
    public Guid TenantId { get; }
    public Guid BrandId { get; }
    private readonly byte[] _keyHash = [];
    private readonly string _version = "disabled";
    public OperatorAccess(IConfiguration configuration)
    {
        Enabled = configuration.GetValue<bool>("Reddit:Enabled");
        if (!Enabled) return;
        var hash = configuration["Operator:AccessKeyHash"];
        if (hash?.Length != 64 || !Guid.TryParse(configuration["Operator:TenantId"], out var tenant)
            || !Guid.TryParse(configuration["Operator:BrandId"], out var brand) || tenant == Guid.Empty || brand == Guid.Empty)
            throw new InvalidOperationException("Configure Operator__AccessKeyHash (SHA256 hex), Operator__TenantId and Operator__BrandId outside source control.");
        _keyHash = Convert.FromHexString(hash);
        _version = Convert.ToHexString(SHA256.HashData(_keyHash));
        TenantId = tenant; BrandId = brand;
    }
    public bool CheckKey(string value) => Enabled && value.Length is >= 32 and <= 256
        && CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(value)), _keyHash);
    public bool Authorizes(ClaimsPrincipal user) => Enabled && user.Identity?.IsAuthenticated == true
        && user.FindFirstValue("tenant") == TenantId.ToString() && user.FindFirstValue("brand") == BrandId.ToString()
        && user.FindFirstValue("operator-version") == _version;
    public ClaimsPrincipal Principal() => new(new ClaimsIdentity([
        new Claim(ClaimTypes.NameIdentifier, "operator"), new Claim("tenant", TenantId.ToString()),
        new Claim("brand", BrandId.ToString()), new Claim("operator-version", _version)
    ], CookieAuthenticationDefaults.AuthenticationScheme));

    public static void Register(WebApplicationBuilder builder, OperatorAccess access)
    {
        builder.Services.AddSingleton(access);
        builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
        {
            options.LoginPath = "/operator/login"; options.AccessDeniedPath = "/operator/login";
            options.Cookie.Name = "BrandTracker.Operator"; options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
            options.ExpireTimeSpan = TimeSpan.FromHours(4); options.SlidingExpiration = false;
            options.Events.OnValidatePrincipal = context =>
            {
                if (!access.Authorizes(context.Principal!)) context.RejectPrincipal();
                return Task.CompletedTask;
            };
        });
        builder.Services.AddAuthorization(options => options.AddPolicy("Operator", policy => policy.RequireAssertion(context => access.Authorizes(context.User))));
        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = 429;
            options.AddFixedWindowLimiter("operator-login", limiter => { limiter.PermitLimit = 5; limiter.Window = TimeSpan.FromMinutes(1); limiter.QueueLimit = 0; });
            options.AddFixedWindowLimiter("reddit-submit", limiter => { limiter.PermitLimit = 10; limiter.Window = TimeSpan.FromMinutes(1); limiter.QueueLimit = 0; });
        });
    }

    public static void Map(WebApplication app, OperatorAccess access)
    {
        app.MapGet("/operator/login", (HttpContext context, IAntiforgery antiforgery) =>
        {
            if (!access.Enabled) return Results.Content("Reddit collection chưa bật. Xem docs/reddit-url-collection.md.", "text/plain; charset=utf-8", statusCode: 503);
            var token = antiforgery.GetAndStoreTokens(context);
            return Results.Content($"""
                <!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
                <link rel="stylesheet" href="/app.css"><title>Đăng nhập operator</title><main class="collection-page"><h1>Thu thập Reddit</h1>
                <p>Nhập khóa operator do leader cấu hình cho workspace này.</p><form method="post" action="/operator/login">
                <input type="hidden" name="{WebUtility.HtmlEncode(token.FormFieldName)}" value="{WebUtility.HtmlEncode(token.RequestToken)}">
                <label for="accessKey">Khóa truy cập</label><input id="accessKey" name="accessKey" type="password" autocomplete="current-password" required minlength="32" maxlength="256">
                <button type="submit">Đăng nhập</button></form><a href="/">Về trang mẫu</a></main></html>
                """, "text/html; charset=utf-8");
        });
        app.MapPost("/operator/login", async (HttpContext context, IAntiforgery antiforgery) =>
        {
            if (!access.Enabled) return Results.StatusCode(503);
            await antiforgery.ValidateRequestAsync(context);
            var form = await context.Request.ReadFormAsync(context.RequestAborted);
            if (!access.CheckKey(form["accessKey"].ToString())) return Results.Content("Khóa không đúng.", "text/plain; charset=utf-8", statusCode: 401);
            await context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, access.Principal());
            return Results.LocalRedirect("/reddit");
        }).RequireRateLimiting("operator-login");
        app.MapPost("/operator/logout", async (HttpContext context, IAntiforgery antiforgery) =>
        {
            await antiforgery.ValidateRequestAsync(context);
            await context.SignOutAsync(); return Results.LocalRedirect("/");
        }).RequireAuthorization("Operator");

        if (!access.Enabled) return;
        var api = app.MapGroup("/api/reddit").RequireAuthorization("Operator");
        api.MapGet("/runs", async (IRedditCollectionStore store, CancellationToken ct) =>
            Results.Ok(await store.ListAsync(access.TenantId, access.BrandId, ct)));
        api.MapGet("/runs/{id:guid}", async (Guid id, IRedditCollectionStore store, CancellationToken ct) =>
        {
            var data = await store.ReadAsync(access.TenantId, access.BrandId, id, ct);
            return data is null ? Results.NotFound() : Results.Ok(data);
        });
        api.MapPost("/runs", async (HttpContext context, IAntiforgery antiforgery, IRedditCollectionStore store) =>
        {
            await antiforgery.ValidateRequestAsync(context);
            var form = await context.Request.ReadFormAsync(context.RequestAborted);
            if (form.Keys.Any(k => k is not ("url" or "requestId" or "__RequestVerificationToken")))
                return Results.BadRequest("Unexpected form field. Workspace scope is assigned by the server.");
            if (!Guid.TryParse(form["requestId"], out var id) || id == Guid.Empty) return Results.BadRequest("Invalid request ID.");
            try
            {
                await store.SubmitAsync(new ProcessingScope(access.TenantId, access.BrandId, id), form["url"].ToString(), new(), context.RequestAborted);
                return Results.LocalRedirect("/reddit/" + id);
            }
            catch (ArgumentException error) { return Results.BadRequest(error.Message); }
            catch (InvalidOperationException) { return Results.Conflict("Request ID đã dùng cho URL khác. Mở lại form để tạo lượt mới."); }
        }).RequireRateLimiting("reddit-submit");
    }
}

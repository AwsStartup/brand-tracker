using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Diagnostics;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

internal static class MiddlewarePipelineExtensions
{
    public static void UseBrandTrackerMiddleware(this WebApplication app, BootstrapContext ctx)
    {
        if (ctx.ProxyEnabled)
            app.UseForwardedHeaders();

        app.Use(async (context, next) =>
        {
            var sec = ctx.SecurityPolicyStore.Current;
            if (sec.SecurityHeadersEnabled)
            {
                context.Response.Headers.TryAdd("X-Content-Type-Options", "nosniff");
                context.Response.Headers.TryAdd("X-Frame-Options", "DENY");
                context.Response.Headers.TryAdd("Referrer-Policy", "strict-origin-when-cross-origin");
                context.Response.Headers.TryAdd("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
                if (sec.HstsEnabled && context.Request.IsHttps && !app.Environment.IsDevelopment())
                    context.Response.Headers.TryAdd("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
            }
            if (!ctx.SecurityPolicyStore.VerifyOriginHeader(context))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }
            await next();
        });

        app.UseExceptionHandler(handler => handler.Run(async context =>
        {
            var ex = context.Features.Get<IExceptionHandlerFeature>()?.Error;
            var status = ex is BusinessException businessError ? businessError.Status
                : ex is ArgumentException or System.Text.Json.JsonException or BadHttpRequestException ? 400
                : ex is TopProblem.Core.AnalysisException { Message: "AudienceNotFound" } ? 404
                : ex is TopProblem.Core.AnalysisException { Message: "AnalysisUnavailable" or "EmbeddingUnavailable" } ? 503
                : ex is TopProblem.Core.SourceException or TopProblem.Core.AnalysisException ? 409
                : 500;
            await Results.Problem(statusCode: status, title: status == 500 ? "Unexpected server error" : ex?.Message).ExecuteAsync(context);
        }));

        app.UseAuthentication();
        app.UseRateLimiter();

        app.Use(async (context, next) => await BusinessAccess.Invoke(
            context,
            _ => next(),
            ctx.BusinessOptions,
            context.RequestServices.GetRequiredService<ProblemDbContext>(),
            context.RequestServices.GetRequiredService<IAntiforgery>()));

        app.Use(async (context, next) =>
        {
            if (!ctx.BusinessOptions.Enabled && context.Request.Path.StartsWithSegments("/api") && !string.IsNullOrEmpty(ctx.ApiKey) && context.Request.Headers["X-Api-Key"] != ctx.ApiKey)
            {
                context.Response.StatusCode = 401;
                return;
            }
            await next();
        });

        app.Use(async (context, next) =>
        {
            context.Response.OnStarting(() =>
            {
                var contentType = context.Response.ContentType;
                if (!string.IsNullOrEmpty(contentType)
                    && contentType.StartsWith("text/html", StringComparison.OrdinalIgnoreCase)
                    && !context.Response.Headers.ContainsKey("Cache-Control"))
                {
                    context.Response.Headers["Cache-Control"] = "no-cache";
                }
                return Task.CompletedTask;
            });
            await next();
        });

        app.UseDefaultFiles();
        app.UseStaticFiles(new StaticFileOptions
        {
            OnPrepareResponse = staticFileCtx =>
            {
                var reqPath = staticFileCtx.Context.Request.Path.Value ?? "";
                var isVendor = reqPath.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase)
                    || reqPath.StartsWith("/vendor/", StringComparison.OrdinalIgnoreCase)
                    || reqPath.StartsWith("/fonts/", StringComparison.OrdinalIgnoreCase)
                    || reqPath.StartsWith("/admin-v95/", StringComparison.OrdinalIgnoreCase);
                if (!isVendor && (reqPath.EndsWith(".css", StringComparison.OrdinalIgnoreCase)
                    || reqPath.EndsWith(".js", StringComparison.OrdinalIgnoreCase)
                    || reqPath.EndsWith(".html", StringComparison.OrdinalIgnoreCase)))
                {
                    staticFileCtx.Context.Response.Headers["Cache-Control"] = "no-cache";
                }
            }
        });
    }
}

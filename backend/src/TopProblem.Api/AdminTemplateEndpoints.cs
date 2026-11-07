using TopProblem.Core;

namespace TopProblem.Api;

public static class AdminTemplateEndpoints
{
    public static void MapAdminTemplateEndpoints(this WebApplication app)
    {
        var directory = Path.Combine(AppContext.BaseDirectory, "AdminTemplates");
        var pages = Directory.Exists(directory)
            ? Directory.EnumerateFiles(directory, "*.html", SearchOption.AllDirectories)
                .ToDictionary(file => Path.GetRelativePath(directory, file)[..^5].Replace('\\', '/'),
                    file => file, StringComparer.Ordinal)
            : new Dictionary<string, string>(StringComparer.Ordinal);

        // BusinessAccess validates the signed-in account and current security stamp first.
        app.MapGet("/api/admin/template/{**page}", (HttpContext context, string? page) =>
        {
            if (context.Items["business-user"] is not BusinessUser { Role: "Admin" })
                return Results.StatusCode(StatusCodes.Status403Forbidden);
            if (!pages.TryGetValue(string.IsNullOrEmpty(page) ? "catalog" : page, out var file))
                return Results.NotFound();
            context.Response.Headers.XContentTypeOptions = "nosniff";
            context.Response.Headers["Referrer-Policy"] = "same-origin";
            return Results.File(file, "text/html; charset=utf-8");
        });
    }
}

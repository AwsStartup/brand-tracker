using TopProblem.Core;

namespace TopProblem.Api;

public static class AdminTemplateEndpoints
{
    public static void MapAdminTemplateEndpoints(this WebApplication app)
    {
        // Retain the authenticated retirement response for bookmarked sample URLs.
        // BusinessAccess validates the current account/security stamp before this defense.
        app.MapGet("/api/admin/template/{**page}", (HttpContext context, string? page) =>
        {
            if (context.Items["business-user"] is not BusinessUser { Role: "Admin" })
                return Results.StatusCode(StatusCodes.Status403Forbidden);
            return Results.StatusCode(StatusCodes.Status410Gone);
        });
    }
}

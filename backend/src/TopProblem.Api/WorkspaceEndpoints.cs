namespace TopProblem.Api;

public static class WorkspaceEndpoints
{
    public static void MapWorkspaceEndpoints(this WebApplication app)
    {
        app.MapGet("/api/account/workspaces", (HttpContext c, WorkspaceService service, CancellationToken ct) =>
            service.List(BusinessEndpoints.UserId(c), ct));
        app.MapGet("/api/account/workspaces/{id:guid}", (Guid id, HttpContext c, WorkspaceService service, CancellationToken ct) =>
            service.Read(id, BusinessEndpoints.UserId(c), ct));
        app.MapPut("/api/account/workspaces/{id:guid}", (Guid id, WorkspaceInput input, HttpContext c, WorkspaceService service, CancellationToken ct) =>
            service.Rename(id, BusinessEndpoints.UserId(c), input, ct));
    }
}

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
        app.MapPost("/api/account/workspaces/select", (WorkspaceSelectInput input, HttpContext c, WorkspaceService service, CancellationToken ct) =>
            service.SelectWorkspace(BusinessEndpoints.UserId(c), input.WorkspaceId, ct));

        // Invite-Link ONLY onboarding endpoints
        app.MapGet("/api/account/invites/{token}", (string token, WorkspaceService service, CancellationToken ct) =>
            service.PreviewInvite(token, ct));
        app.MapPost("/api/account/invites/{token}/accept", (string token, HttpContext c, WorkspaceService service, CancellationToken ct) =>
            service.AcceptInvite(BusinessEndpoints.UserId(c), token, ct));

        // Workspace Team, Seats, Shared Quota & Granular RBAC management
        app.MapGet("/api/workspaces/{id:guid}/team", (Guid id, HttpContext c, WorkspaceService service, CancellationToken ct) =>
            service.TeamOverview(id, BusinessEndpoints.UserId(c), ct));
        app.MapPost("/api/workspaces/{id:guid}/invites", (Guid id, WorkspaceInviteInput input, HttpContext c, WorkspaceService service, CancellationToken ct) =>
            service.CreateInvite(id, BusinessEndpoints.UserId(c), input, ct));
        app.MapDelete("/api/workspaces/{id:guid}/invites/{inviteId:guid}", async (Guid id, Guid inviteId, HttpContext c, WorkspaceService service, CancellationToken ct) =>
        {
            await service.RevokeInvite(id, inviteId, BusinessEndpoints.UserId(c), ct);
            return Results.NoContent();
        });
        app.MapPut("/api/workspaces/{id:guid}/members/{memberUserId:guid}", (Guid id, Guid memberUserId, WorkspaceMemberUpdateInput input, HttpContext c, WorkspaceService service, CancellationToken ct) =>
            service.UpdateMember(id, memberUserId, BusinessEndpoints.UserId(c), input, ct));
    }
}

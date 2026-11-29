using TopProblem.Core;

namespace TopProblem.Api;

public static class CrmEndpoints
{
    private static Guid Actor(HttpContext c, BusinessOptions options)
    {
        if (!options.Enabled) throw new BusinessException(503, "Bật tài khoản để sử dụng CRM riêng tư.");
        return c.Items["business-user"] is BusinessUser { Disabled: false } user ? user.Id : throw new BusinessException(401, "Vui lòng đăng nhập để tiếp tục.");
    }

    public static void MapCrmEndpoints(this WebApplication app)
    {
        const string root = "/api/crm";
        app.MapPost(root + "/intakes/preview", (CrmIntakeSelection input, HttpContext c, BusinessOptions options, CrmIntakeService s, CancellationToken ct) => s.Preview(Actor(c, options), input, ct));
        app.MapPut(root + "/intakes/{id:guid}", (Guid id, CrmIntakeInput input, HttpContext c, BusinessOptions options, CrmIntakeService s, CancellationToken ct) => s.Commit(Actor(c, options), id, input, ct));
        app.MapGet(root + "/brands", (HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.Brands(Actor(c, options), ct));
        app.MapPut(root + "/brands/{id:guid}", (Guid id, CrmBrandInput input, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.SaveBrand(id, Actor(c, options), input, ct));
        app.MapDelete(root + "/brands/{id:guid}", async (Guid id, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) =>
        { await s.DeleteBrand(id, Actor(c, options), ct); return Results.NoContent(); });
        app.MapGet(root + "/brands/{id:guid}/identity", (Guid id, HttpContext c, BusinessOptions options, BrandIdentityService s, CancellationToken ct) => s.Read(id, Actor(c, options), ct));
        app.MapPut(root + "/brands/{id:guid}/identity", (Guid id, BrandIdentityInput input, HttpContext c, BusinessOptions options, BrandIdentityService s, CancellationToken ct) => s.Save(id, Actor(c, options), input, ct));
        app.MapGet(root + "/brands/{id:guid}/identity/history", (Guid id, HttpContext c, BusinessOptions options, BrandIdentityService s, CancellationToken ct) => s.History(id, Actor(c, options), ct));
        app.MapPost(root + "/brands/{id:guid}/identity/preview", (Guid id, BrandIdentityPreviewInput input, HttpContext c, BusinessOptions options, BrandIdentityService s, CancellationToken ct) => s.Preview(id, Actor(c, options), input, ct));
        app.MapPost(root + "/brands/{id:guid}/identity/queries", (Guid id, BrandIdentityQueryInput input, HttpContext c, BusinessOptions options, BrandIdentityService s, CancellationToken ct) => s.Queries(id, Actor(c, options), input, ct));

        app.MapGet(root + "/cases", (HttpContext c, BusinessOptions options, CrmService s, string? q, Guid? brandId, string? stage, string? priority, string? sort, string? assignee, int? offset, int? limit, CancellationToken ct) =>
            s.Cases(Actor(c, options), q, brandId, stage, priority, sort, offset ?? 0, limit ?? 50, ct, assignee));
        app.MapGet(root + "/tasks", (HttpContext c, BusinessOptions options, CrmService s, string? q, Guid? brandId, string? assignee, string? status, string? priority, CancellationToken ct) =>
            s.Tasks(Actor(c, options), q, brandId, assignee, status, priority, ct));
        app.MapGet(root + "/cases/{id:guid}", (Guid id, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.Read(id, Actor(c, options), ct));
        app.MapPut(root + "/cases/{id:guid}", (Guid id, CrmCaseInput input, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.SaveCase(id, Actor(c, options), input, ct));
        app.MapDelete(root + "/cases/{id:guid}", async (Guid id, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) =>
        { await s.DeleteCase(id, Actor(c, options), ct); return Results.NoContent(); });
        app.MapPut(root + "/cases/{id:guid}/assign", (Guid id, CrmAssignInput input, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.AssignCase(id, Actor(c, options), input, ct));
        app.MapPut(root + "/cases/{id:guid}/actions/{actionId:guid}", (Guid id, Guid actionId, CrmActionInput input, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.SaveAction(id, actionId, Actor(c, options), input, ct));
        app.MapPut(root + "/cases/{id:guid}/actions/{actionId:guid}/assign", (Guid id, Guid actionId, CrmAssignInput input, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.AssignAction(id, actionId, Actor(c, options), input, ct));
        app.MapPut(root + "/cases/{id:guid}/evidence/{evidenceId:guid}", (Guid id, Guid evidenceId, CrmEvidenceInput input, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.SaveEvidence(id, evidenceId, Actor(c, options), input, ct));
        app.MapPut(root + "/cases/{id:guid}/notes/{noteId:guid}", (Guid id, Guid noteId, CrmNoteInput input, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.AddNote(id, noteId, Actor(c, options), input, ct));
        app.MapPut(root + "/cases/{id:guid}/comments/{commentId:guid}", (Guid id, Guid commentId, CrmCommentInput input, HttpContext c, BusinessOptions options, CrmService s, CancellationToken ct) => s.AddComment(id, commentId, Actor(c, options), input, ct));
    }
}

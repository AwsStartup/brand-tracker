using Microsoft.EntityFrameworkCore;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class ResearchEndpoints
{
    public static void MapResearchEndpoints(this WebApplication app)
    {
        app.MapGet("/api/research/audiences", (ResearchAudiences service, CancellationToken ct) => service.ListAsync(ct));
        app.MapPost("/api/research/audiences", async (AudienceRequest request, ResearchAudiences service, CancellationToken ct) =>
        {
            var result = await service.CreateAsync(request, ct);
            return Results.Created($"/api/research/audiences/{result.Id}", result);
        });
        app.MapGet("/api/research/audiences/{id:guid}", (Guid id, ResearchAudiences service, CancellationToken ct) => service.GetAsync(id, ct));
        app.MapDelete("/api/research/audiences/{id:guid}", async (Guid id, ResearchAudiences service, CancellationToken ct) =>
            await service.DeleteAsync(id, ct) ? Results.NoContent() : Results.NotFound());
        // Counts describe currently available local posts, never platform membership or audience overlap.
        app.MapGet("/api/research/communities", async (ProblemDbContext db, CancellationToken ct) =>
        {
            var now = DateTime.UtcNow;
            var rows = await db.Contents.AsNoTracking().Where(c => c.Kind == "Post" && c.Community != null && c.Community != "" &&
                c.Availability == "Available" && c.ExpiresUtc > now).GroupBy(c => new { c.Source, c.Community })
                .Select(g => new { g.Key.Source, g.Key.Community, ObservedPosts = g.Count() })
                .OrderByDescending(x => x.ObservedPosts).ThenBy(x => x.Source).ThenBy(x => x.Community).Take(201).ToListAsync(ct);
            return new { items = rows.Take(200), truncated = rows.Count > 200, scope = "available-local-posts-only" };
        });
    }
}

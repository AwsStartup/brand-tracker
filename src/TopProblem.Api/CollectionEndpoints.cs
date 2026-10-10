using Microsoft.EntityFrameworkCore;
using TopProblem.Infrastructure;
using TopProblem.Core;
using Hangfire;

namespace TopProblem.Api;

public sealed record ScheduleEnabled(bool Enabled);
public static class CollectionEndpoints
{
    public static void MapCollectionEndpoints(this WebApplication app)
    {
        app.MapPost("/api/threads/{id}/refresh", async (string id, ThreadRefreshRequest request, ProblemDbContext db,
            ConversationSourceOptions sources, RedditOptions reddit, IBackgroundJobClient jobs, CancellationToken ct) =>
        {
            var result = await new ThreadRefresh(db, sources, reddit).SubmitAsync(id, request, ct);
            if (!result.Replayed) jobs.Enqueue<CrawlJob>(j => j.RunAsync(result.Id, CancellationToken.None));
            return Results.Accepted($"/api/runs/{result.Id}", result);
        });
        app.MapPost("/api/collection/schedules",async(ScheduleRequest request,CollectionSchedules service,CancellationToken ct)=>
        {
            var row=await service.CreateAsync(request,ct);return Results.Created($"/api/collection/schedules/{row.Id}",row);
        });
        app.MapGet("/api/collection/schedules",async(ProblemDbContext db,CancellationToken ct)=>
        {
            var schedules=await db.CollectionSchedules.AsNoTracking().OrderByDescending(s=>s.CreatedUtc).ToListAsync(ct);
            var ids=schedules.Select(s=>s.Id).ToArray();
            var latest=await db.CollectionChecks.AsNoTracking().Where(c=>ids.Contains(c.ScheduleId) &&
                c.Id==db.CollectionChecks.Where(x=>x.ScheduleId==c.ScheduleId).OrderByDescending(x=>x.StartedUtc).ThenByDescending(x=>x.Id).Select(x=>x.Id).First()).ToListAsync(ct);
            return schedules.Select(s=>new {schedule=s,lastCheck=latest.SingleOrDefault(c=>c.ScheduleId==s.Id),aiPolicy="manual-action-only"});
        });
        app.MapGet("/api/collection/schedules/{id:guid}/checks",async(Guid id,ProblemDbContext db,CancellationToken ct)=>
            await db.CollectionChecks.AsNoTracking().Where(c=>c.ScheduleId==id).OrderByDescending(c=>c.StartedUtc).ThenByDescending(c=>c.Id).Take(30).ToListAsync(ct));
        app.MapGet("/api/collection/schedules/{id:guid}/posts",async(Guid id,ProblemDbContext db,CancellationToken ct)=>
            await db.Set<ScheduledPost>().AsNoTracking().Where(w=>w.ScheduleId==id)
                .OrderByDescending(w=>w.StopReason!=null).ThenBy(w=>w.NextDueUtc).ThenBy(w=>w.ExternalId).Take(200).ToArrayAsync(ct));
        app.MapPost("/api/collection/schedules/{id:guid}/enabled",async(Guid id,ScheduleEnabled request,CollectionSchedules service,CancellationToken ct)=>
            await service.SetEnabledAsync(id,request.Enabled,ct)?Results.NoContent():Results.NotFound());
    }
}

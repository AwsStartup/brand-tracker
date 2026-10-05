using Hangfire;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class IntelligenceEndpoints
{
    public static void MapIntelligenceEndpoints(this WebApplication app)
    {
        app.MapPost("/api/threads/{id}/analyses", async (string id, AnalyzeRequest request, HttpContext context,
            ThreadIntelligence intelligence, IBackgroundJobClient jobs, CancellationToken ct) =>
        {
            var key = context.Request.Headers["Idempotency-Key"].FirstOrDefault() ?? Guid.NewGuid().ToString("N");
            try
            {
                var run = await intelligence.SubmitAsync(id, request, key, ct);
                if (run.State == "Queued") jobs.Enqueue<AnalysisJob>(j => j.RunAsync(run.Id, CancellationToken.None));
                return Results.Accepted($"/api/analyses/{run.Id}", new { run.Id, run.State });
            }
            catch (Exception e) when (e is SqlException { Number: 1205 } || e is DbUpdateException { InnerException: SqlException { Number: 2601 or 2627 or 1205 } })
            { return Results.Conflict(new { error = "ConcurrentAnalysisSubmission", retry = true }); }
        });
        app.MapGet("/api/analyses/{id:guid}", async (Guid id, ProblemDbContext db, CancellationToken ct) =>
            await db.AnalysisRuns.AsNoTracking().SingleOrDefaultAsync(r => r.Id == id, ct) is { } run ? Results.Ok(run) : Results.NotFound());
        app.MapGet("/api/analyses/{id:guid}/units", async (Guid id, ProblemDbContext db, CancellationToken ct) =>
            await db.AnalysisUnits.AsNoTracking().Where(u => u.RunId == id).Select(u => new { u.AnchorId, u.State, u.ErrorCode, u.ContextIncomplete }).ToListAsync(ct));
        app.MapPost("/api/analyses/{id:guid}/cancel", async (Guid id, ProblemDbContext db, CancellationToken ct) =>
        {
            await db.AnalysisRuns.Where(r => r.Id == id && r.State == "Queued").ExecuteUpdateAsync(p =>
                p.SetProperty(r => r.State, "Cancelled").SetProperty(r => r.CancelRequested, true), ct);
            var updated = await db.AnalysisRuns.Where(r => r.Id == id && (r.State == "Running" || r.State == "Cancelled"))
                .ExecuteUpdateAsync(p => p.SetProperty(r => r.CancelRequested, true).SetProperty(r => r.UpdatedUtc, DateTime.UtcNow), ct);
            return updated > 0 ? Results.Accepted() : Results.Conflict();
        });
        app.MapGet("/api/threads/{id}/intelligence", async (string id, ThreadIntelligence intelligence, CancellationToken ct) =>
            await intelligence.ViewAsync(id, ct));
        app.MapPost("/api/discovery/search", async (DiscoveryRequest request, ProblemDiscovery discovery, BusinessOptions options,
            BusinessService business, HttpContext context, CancellationToken ct) =>
        {
            Guid? usage=null;
            if(options.Enabled&&!BusinessEndpoints.IsAdmin(context))usage=await business.ReserveSearch(BusinessEndpoints.UserId(context),ct);
            try {return await discovery.SearchAsync(request,ct);}
            catch {if(usage.HasValue)await business.RefundSearch(usage.Value);throw;}
        });
        app.MapGet("/api/threads/{id}/problem-graph", async (string id, ThreadIntelligence intelligence, CancellationToken ct) =>
        {
            var view = await intelligence.ViewAsync(id, ct);
            var nodes = new Dictionary<string, object>(); var edges = new List<object>();
            foreach (var p in view.Problems.Take(30))
            {
                var pid = "problem:" + p.Id; nodes[pid] = new { id = pid, label = p.Pain, kind = "Problem" };
                foreach (var e in p.Evidence)
                {
                    nodes[e.ContentId] = new { id = e.ContentId, label = e.Quote, kind = "Evidence" };
                    edges.Add(new { from = e.ContentId, to = pid, type = p.Stance == "Contradicts" ? "CONTRADICTS" : "DISCUSSES",
                        contentId = e.ContentId, version = e.Version, start = e.Start, length = e.Length });
                }
                for (var i = 0; i < p.Claims.Length; i++)
                {
                    var c = p.Claims[i]; var cid = pid + ":claim:" + i;
                    nodes[cid] = new { id = cid, label = c.Text, kind = c.Kind };
                    edges.Add(new { from = pid, to = cid, type = c.Kind == "Need" ? "REQUIRES" : c.Kind == "Solution" ? "ATTEMPTED_SOLUTION" : "MENTIONS",
                        evidence = c.Evidence.Select(e => new { e.ContentId, e.Version, e.Start, e.Length }) });
                }
            }
            return new { nodes = nodes.Values, edges, view.Status, truncated = view.Problems.Count > 30, graphType = "evidence-projection", semanticReview = "unreviewed" };
        });
        app.MapGet("/api/database/capabilities", async (ProblemDbContext db, CancellationToken ct) =>
            await db.Database.SqlQuery<DatabaseCapabilities>($"SELECT CONVERT(nvarchar(100),SERVERPROPERTY('ProductVersion')) AS ProductVersion, CONVERT(int,FULLTEXTSERVICEPROPERTY('IsFullTextInstalled')) AS FullTextInstalled").SingleAsync(ct));
    }
}
public sealed class DatabaseCapabilities
{
    public string ProductVersion { get; set; } = "";
    public int? FullTextInstalled { get; set; }
}

using TopProblem.Infrastructure;

namespace TopProblem.Api;
public static class EngagementEndpoints
{
    public static void MapEngagementEndpoints(this WebApplication app)
    {
        app.MapGet("/api/threads/{id}/engagement",async(string id,string? contentId,int? offset,ProblemDbContext db,ContentStorageOptions options,CancellationToken ct)=>{
            var history=await new EngagementHistory(db).Read(id,contentId,offset??0,options.MetricRetentionHours,ct);
            return history==null?Results.NotFound():Results.Ok(history);
        });
    }
}

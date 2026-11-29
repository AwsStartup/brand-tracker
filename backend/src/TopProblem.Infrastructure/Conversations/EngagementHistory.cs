using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record EngagementObservation(long Id,DateTime ObservedUtc,EngagementInfo? Engagement,int? Score,int? ReportedComments);
public sealed record EngagementHistoryPage(EngagementObservation[] Items,int? NextOffset);
public sealed class EngagementHistory(ProblemDbContext db)
{
    public async Task<EngagementHistoryPage?> Read(string postId,string? contentId,int offset,int retentionHours,CancellationToken ct)
    {
        if(offset is <0 or >5000||postId.Length>180||contentId?.Length>180)throw new ArgumentException("Phạm vi lịch sử không hợp lệ.");
        var now=DateTime.UtcNow;contentId??=postId;
        if(!await db.Contents.AnyAsync(c=>c.Id==postId&&c.Kind=="Post"&&c.Availability=="Available"&&c.ExpiresUtc>now,ct))return null;
        if(!await db.Contents.AnyAsync(c=>c.Id==contentId&&(c.Id==postId||c.PostId==postId)&&c.Availability=="Available"&&c.ExpiresUtc>now,ct))return null;
        var cutoff=retentionHours==0?DateTime.MinValue:now.AddHours(-Math.Clamp(retentionHours,1,87600));
        var rows=await db.MetricSnapshots.AsNoTracking().Where(m=>m.ContentId==contentId&&m.ObservedUtc>cutoff)
            .OrderByDescending(m=>m.ObservedUtc).ThenByDescending(m=>m.Id).Skip(offset).Take(21).ToArrayAsync(ct);
        return new(rows.Take(20).Select(m=>new EngagementObservation(m.Id,m.ObservedUtc,Decode(m.EngagementJson),m.Score,m.ReportedComments)).ToArray(),rows.Length>20?offset+20:null);
    }
    private static EngagementInfo? Decode(string? json)
    {
        try{return json==null?null:JsonSerializer.Deserialize<EngagementInfo>(json,new JsonSerializerOptions(JsonSerializerDefaults.Web));}
        catch(JsonException){return null;}
    }
}

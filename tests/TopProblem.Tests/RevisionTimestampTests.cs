using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class RevisionTimestampTests
{
    [SqlFact] public async Task UtcSourceTimestampAndSqlUnspecifiedTimestampKeepSameEvidenceOnMetricRefresh()
    {
        await using var f = await SqlTestDb.CreateAsync(); var rows=IntelligenceTests.Rows();
        foreach(var row in rows) row.CreatedUtc=DateTime.SpecifyKind(row.CreatedUtc!.Value,DateTimeKind.Utc);
        var incoming=rows[1]; var before=ContentRevisions.Evidence(incoming);
        f.Db.Contents.AddRange(rows);await f.Db.SaveChangesAsync();f.Db.ChangeTracker.Clear();
        var persisted=await f.Db.Contents.AsNoTracking().SingleAsync(c=>c.Id==incoming.Id);
        Assert.Equal(DateTimeKind.Unspecified,persisted.CreatedUtc!.Value.Kind);
        Assert.Equal(before,ContentRevisions.Evidence(persisted));
        var model=new TestIntelligenceModel();var service=new ThreadIntelligence(f.Db,IntelligenceTests.Options(),model,model);
        var run=await service.SubmitAsync("fixture:p",new(),"timestamp",default);await service.RunAsync(run.Id,default);
        incoming.Score=20;
        await new ContentStore(f.Db).UpsertAsync(incoming,default);await f.Db.SaveChangesAsync();f.Db.ChangeTracker.Clear();
        Assert.Equal(1,(await f.Db.Contents.SingleAsync(c=>c.Id==incoming.Id)).Version);
        Assert.Equal("Complete",(await service.ViewAsync("fixture:p",default)).Status);
    }
}

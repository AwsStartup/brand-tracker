using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class EvidenceRevisionTests
{
    [SqlFact] public async Task MetricRefreshKeepsExtractionAndVectorsButInvalidatesNumericResearch()
    {
        await using var f = await SqlTestDb.CreateAsync(); var db = f.Db; await IntelligenceTests.Seed(db);
        var model = new TestIntelligenceModel(); var service = new ThreadIntelligence(db, IntelligenceTests.Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(), "metrics", default); await service.RunAsync(run.Id, default);
        var units = await db.AnalysisUnits.CountAsync(); var mentions = await db.ProblemMentions.CountAsync(); var calls = model.Calls;
        var receipt = new ResearchAnswerRun { OwnerKey="u",RequestKey="q",RequestHash="x",PostKeys="|fixture:p|",State="Complete",AnswerJson="{}" };
        db.ResearchAnswerRuns.Add(receipt); await db.SaveChangesAsync(); db.ChangeTracker.Clear();
        var content = IntelligenceTests.Rows()[1]; content.Score = 88; content.ReportedComments = 7;
        content.RawJson = "{\"engagement\":{\"reactions\":[]},\"observed\":123}";
        content.ContentHash = "adapter-hash-changed-without-text-edit";
        await using (var tx = await db.Database.BeginTransactionAsync())
        { await new ContentStore(db).UpsertAsync(content, default); await db.SaveChangesAsync(); await tx.CommitAsync(); }
        db.ChangeTracker.Clear();
        Assert.Equal("Complete", (await service.ViewAsync("fixture:p", default)).Status);
        Assert.Equal(units, await db.AnalysisUnits.CountAsync()); Assert.Equal(mentions, await db.ProblemMentions.CountAsync());
        Assert.Single(await db.MentionEmbeddings.ToArrayAsync()); Assert.Equal(calls, model.Calls);
        Assert.Equal(1, (await db.Contents.SingleAsync(c => c.Id == content.Id)).Version);
        Assert.Equal(88, (await db.MetricSnapshots.SingleAsync()).Score);
        Assert.Equal("Stale", (await db.ResearchAnswerRuns.SingleAsync()).State);
        Assert.Null((await db.ResearchAnswerRuns.SingleAsync()).AnswerJson);
    }

    [SqlFact] public async Task BodyEditWithUnchangedAdapterHashStillIncrementsEvidenceVersion()
    {
        await using var f = await SqlTestDb.CreateAsync(); await IntelligenceTests.Seed(f.Db);
        var model = new TestIntelligenceModel(); var service = new ThreadIntelligence(f.Db, IntelligenceTests.Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(), "edit-version", default); await service.RunAsync(run.Id, default);
        var row = IntelligenceTests.Rows()[1]; row.Body = "Edited content with a stale adapter hash";
        await new ContentStore(f.Db).UpsertAsync(row, default); await f.Db.SaveChangesAsync(); f.Db.ChangeTracker.Clear();
        Assert.Equal(2, (await f.Db.Contents.SingleAsync(c => c.Id == row.Id)).Version);
        Assert.Empty(await f.Db.ProblemMentions.ToArrayAsync());
        Assert.Equal("Obsolete", (await service.ViewAsync("fixture:p", default)).Status);
    }

    [SqlFact] public async Task VerifiedLegacyReceiptsUpgradeWithoutCallingModelAndMismatchesStayRejected()
    {
        await using var f = await SqlTestDb.CreateAsync(); await IntelligenceTests.Seed(f.Db);
        var model = new TestIntelligenceModel(); var options = IntelligenceTests.Options(); var service = new ThreadIntelligence(f.Db, options, model, model);
        var run = await service.SubmitAsync("fixture:p", new(), "legacy", default); await service.RunAsync(run.Id, default);
        f.Db.ChangeTracker.Clear(); var rows = await f.Db.Contents.AsNoTracking().ToArrayAsync(); var map = rows.ToDictionary(c => c.Id);
        var old = await f.Db.AnalysisRuns.SingleAsync(); old.ContextHash = Intelligence.ThreadHash(rows, DateTime.UtcNow, true);
        foreach (var unit in await f.Db.AnalysisUnits.ToArrayAsync())
        {
            var context = Intelligence.Context(map[unit.AnchorId], map["fixture:p"], map, DateTime.UtcNow, options.MaxContextChars, true);
            unit.ContextHash = context.Hash; unit.DependenciesJson = JsonSerializer.Serialize(context.Dependencies, Intelligence.Json);
        }
        await f.Db.SaveChangesAsync(); f.Db.ChangeTracker.Clear(); var calls = model.Calls;
        Assert.Equal(1, await EvidenceRevisionUpgrade.RunAsync(f.Db, options.MaxContextChars, default));
        Assert.Equal("Complete", (await service.ViewAsync("fixture:p", default)).Status); Assert.Equal(calls, model.Calls);
        Assert.Equal(0, await EvidenceRevisionUpgrade.RunAsync(f.Db, options.MaxContextChars, default));
        await f.Db.Contents.Where(c => c.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(c => c.Body, "Changed outside store"));
        Assert.Equal(0, await EvidenceRevisionUpgrade.RunAsync(f.Db, options.MaxContextChars, default));
        Assert.Equal("Obsolete", (await service.ViewAsync("fixture:p", default)).Status);
    }
}

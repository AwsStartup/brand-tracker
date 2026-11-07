using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ProcessingProgressTests
{
    private static Content Post()=>new(){Id="hackernews:p",PostId="hackernews:p",ExternalId="p",Kind="Post",Source="hackernews",Title="Khó khăn khi bán hàng",Body="Cửa hàng cần quản lý đơn.",ExpiresUtc=DateTime.MaxValue};
    private static Content Comment()=>new(){Id="hackernews:c",PostId="hackernews:p",ParentId="hackernews:p",ExternalId="c",Kind="Comment",Source="hackernews",Body="<script>alert(1)</script> Tôi mất hai giờ mỗi ngày để đối soát đơn hàng.",ExpiresUtc=DateTime.MaxValue};
    private static async Task<ResearchAnswerRun> Seed(ProblemDbContext db)
    {
        var post=Post();var comment=Comment();db.Contents.AddRange(post,comment);
        var run=new ResearchAnswerRun{OwnerKey=LiveResearchService.Owner(null),RequestKey="progress",QuestionJson=JsonSerializer.Serialize(new ResearchQuestion("Khó khăn của cửa hàng nhỏ?"),Intelligence.Json),
            DependenciesJson=JsonSerializer.Serialize(new[]{new ContentDependency(post.Id,1,ContentRevisions.Observation(post)),new ContentDependency(comment.Id,1,ContentRevisions.Observation(comment))},Intelligence.Json)};
        db.ResearchAnswerRuns.Add(run);await db.SaveChangesAsync();db.ChangeTracker.Clear();return run;
    }
    [SqlFact] public async Task AnswerStagesReflectRecordedProviderCallsAndActualSourceTextWithoutSpendingQuota()
    {
        await using var f=await SqlTestDb.CreateAsync();await Seed(f.Db);
        var stages=new[]{"retrieval","selection","synthesis","verification"};
        for(var i=0;i<stages.Length;i++){
            await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.ProviderCalls,i));
            var progress=await ProcessingProgress.Answer(f.Db,"progress",null,true,default);
            Assert.Equal(stages[i],progress.Stage);Assert.Equal(i,progress.Calls);Assert.Equal(DateTimeKind.Utc,progress.StartedUtc.Kind);
            Assert.Contains(progress.Items,s=>s.Id==Comment().Id&&s.Text==Comment().Body);
        }
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());Assert.Single(await f.Db.ResearchAnswerRuns.ToArrayAsync());
    }
    [SqlFact] public async Task AnswerProgressIsOwnerScopedAndRejectsUnavailableOrChangedSourceText()
    {
        await using var f=await SqlTestDb.CreateAsync();await Seed(f.Db);
        var error=await Assert.ThrowsAsync<BusinessException>(()=>ProcessingProgress.Answer(f.Db,"progress",Guid.NewGuid(),true,default));Assert.Equal(404,error.Status);
        await f.Db.Contents.Where(c=>c.Id==Comment().Id).ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Body,"Edited source"));
        Assert.DoesNotContain((await ProcessingProgress.Answer(f.Db,"progress",null,true,default)).Items,s=>s.Kind=="Comment");
        await f.Db.Contents.Where(c=>c.Id==Post().Id).ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Availability,"Suppressed"));
        Assert.Empty((await ProcessingProgress.Answer(f.Db,"progress",null,true,default)).Items);
    }
    [SqlFact] public async Task CompletedCachedFailedAndExpiredRunsDoNotLeakPreviewText()
    {
        await using var f=await SqlTestDb.CreateAsync();await Seed(f.Db);
        await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Complete").SetProperty(r=>r.CachedFromId,Guid.NewGuid()));
        var cached=await ProcessingProgress.Answer(f.Db,"progress",null,true,default);Assert.True(cached.Cached);Assert.Equal("cache",cached.Stage);Assert.Empty(cached.Items);Assert.Equal(0,cached.Calls);
        await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Failed"));
        Assert.Equal("failed",(await ProcessingProgress.Answer(f.Db,"progress",null,true,default)).Stage);
        await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Running").SetProperty(r=>r.ExpiresUtc,DateTime.UtcNow.AddMinutes(-1)));
        var expired=await ProcessingProgress.Answer(f.Db,"progress",null,true,default);Assert.Equal("Stale",expired.State);Assert.Empty(expired.Items);
    }
    [SqlFact] public async Task ExtractionProgressShowsActualProcessingUnitAndCounterThenStopsAtTerminalState()
    {
        await using var f=await SqlTestDb.CreateAsync();var post=Post();var c=Comment();f.Db.Contents.AddRange(post,c);
        var run=new AnalysisRun{PostId=post.Id,State="Running",Selected=20,Processed=7,ProviderCalls=5,Reused=2,EmbeddingCalls=3};f.Db.AnalysisRuns.Add(run);
        f.Db.AnalysisUnits.Add(new(){RunId=run.Id,AnchorId=c.Id,State="Processing",DependenciesJson=JsonSerializer.Serialize(new[]{new ContentDependency(c.Id,c.Version,ContentRevisions.Evidence(c))},Intelligence.Json)});
        await f.Db.SaveChangesAsync();f.Db.ChangeTracker.Clear();
        var progress=await ProcessingProgress.Analysis(f.Db,run.Id,default);Assert.Equal(7,progress.Processed);Assert.Equal(20,progress.Selected);Assert.Equal(2,progress.Reused);
        Assert.Equal("Processing",Assert.Single(progress.Items).State);Assert.Equal(c.Body,progress.Items[0].Text);
        await f.Db.AnalysisRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Obsolete"));Assert.Empty((await ProcessingProgress.Analysis(f.Db,run.Id,default)).Items);
    }
    [Fact] public void ProgressRoutesOnlyAllowMembersToReadOwnResearchProgress()
    {
        Assert.True(BusinessAccess.MemberRoute("GET","/api/research/progress"));
        Assert.False(BusinessAccess.MemberRoute("POST","/api/research/progress"));
        Assert.False(BusinessAccess.MemberRoute("GET","/api/analyses/"+Guid.NewGuid()+"/progress"));
    }
}

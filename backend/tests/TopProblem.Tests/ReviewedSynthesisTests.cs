using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class ReviewedSynthesisTests
{
    private sealed class Spy : IResearchSynthesizer
    {
        public int SelectCalls, Calls; public bool ContextOnly; public readonly List<ResearchSource[]> Inputs = []; public Func<Task>? AfterSynthesis;
        public Task<string[]> SelectAsync(ResearchQuestion q, ResearchCatalogItem[] catalog, ExtractionObserver o, CancellationToken ct) { SelectCalls++; throw new Exception("Reviewed mode must bypass catalog selection"); }
        public async Task<ResearchDraft> SynthesizeAsync(ResearchQuestion q, ResearchSource[] sources, ExtractionObserver o, CancellationToken ct)
        {
            await o.BeforeRequest(ct); Calls++; Inputs.Add(sources); await o.RecordUsage(10, 5, ct);
            if(AfterSynthesis!=null)await AfterSynthesis();
            var anchor=sources.First(s=>s.Branch?.Selection==(ContextOnly?"approved-context-only":"human-approved-anchor"));
            return new("Phản hồi cần xử lý",[new("Cải thiện hỗ trợ","Người viết phản ánh trải nghiệm hỗ trợ.","","Thử cải thiện thời gian phản hồi.","Đo thời gian phản hồi.",[new(anchor.Id,anchor.Text)],[])]);
        }
        public async Task<ResearchVerification> VerifyAsync(ResearchQuestion q, ResearchSource[] sources, ResearchDraft d, ExtractionObserver o, CancellationToken ct)
        { await o.BeforeRequest(ct);Calls++;Inputs.Add(sources);await o.RecordUsage(10,5,ct);return new(true,[0]); }
    }
    private static async Task<(BusinessUser User,Guid Snapshot)> Seed(ProblemDbContext db)
    {
        var user=await new AccountService(db,new(db,new())).Register(new(Guid.NewGuid()+"@example.test","Research","reviewed-synthesis-password-123"),default);
        var brand=Guid.NewGuid();await new CrmService(db).SaveBrand(brand,user.Id,new("AWS"),default);
        var rows=IntelligenceTests.Rows();rows[1].Body="AWS hỗ trợ chậm nhưng dịch vụ ổn.";db.AddRange(rows);
        db.Add(new Content{Id="fixture:excluded",ExternalId="excluded",Source="fixture",PostId="fixture:p",ParentId="fixture:p",Body="FORBIDDEN_PROVIDER_TEXT",Score=999999,ExpiresUtc=DateTime.UtcNow.AddHours(1)});await db.SaveChangesAsync();await WorkspaceContentFixture.Grant(db,user.Id,"fixture:p");
        WorkspaceContentAccess.Bind(db,await WorkspaceContentAccess.DefaultAsync(db,user.Id,default),user.Id);
        var service=new FeedbackReviewService(db,new(db));
        await service.Save(user.Id,"fixture:p",new(brand,"initial",[new("fixture:c",0,ContentRevisions.Observation(rows[1]),"Include","Relevant"),new("fixture:excluded",0,ContentRevisions.Observation(await db.Contents.SingleAsync(c=>c.Id=="fixture:excluded")),"Exclude","Irrelevant")]),default);
        var preview=await service.Preview(user.Id,"fixture:p",brand,default);
        var json=JsonSerializer.SerializeToElement(await service.Snapshot(user.Id,"fixture:p",new(brand,preview.Hash,preview.Items.Where(i=>i.ContextOnly).Select(i=>i.ContentId).ToArray()),default),Intelligence.Json);
        return(user,json.GetProperty("id").GetGuid());
    }
    private static ResearchAnswerRequest Request(Guid snapshot,string key="reviewed")=>new(new("AWS cần cải thiện gì?",Focus:"AWS",PostIds:["fixture:p"],ReviewSnapshotId:snapshot),key);
    private static ResearchAnswerService Service(ProblemDbContext db,Spy spy)=>new(db,new(db,spy,new(db,IntelligenceTests.Options(false),new TestIntelligenceModel())),new(db,new(){FreeSearchLimit=3}),IntelligenceTests.Options(false));

    [SqlFact]
    public async Task ContextOnlyFindingCannotReplaceTheSelectedCommentEvidence()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,snapshot)=await Seed(f.Db);var spy=new Spy{ContextOnly=true};
        Assert.Equal("ReviewAnchorCitationRequired",(await Assert.ThrowsAsync<AnalysisException>(()=>Service(f.Db,spy).Answer(Request(snapshot),user.Id,false,default))).Message);
        Assert.Equal(1,spy.Calls);Assert.Null((await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync()).AnswerJson);
        Assert.All(await f.Db.BusinessUsage.AsNoTracking().ToArrayAsync(),u=>Assert.True(u.Refunded));
    }

    [SqlFact]
    public async Task ReviewedBranchNeverSendsExcludedPopularTextOrCallsCatalogAndReplayIsFree()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,snapshot)=await Seed(f.Db);var spy=new Spy();var service=Service(f.Db,spy);
        var answer=await service.Answer(Request(snapshot),user.Id,false,default);
        Assert.Equal(0,spy.SelectCalls);Assert.Equal(2,spy.Calls);Assert.Equal(2,answer.Usage.Calls);Assert.Equal(0,answer.Usage.EmbeddingRequests);
        Assert.All(spy.Inputs,s=>{Assert.DoesNotContain(s,x=>x.Text.Contains("FORBIDDEN_PROVIDER_TEXT"));Assert.Contains(s,x=>x.Branch?.Selection=="approved-context-only");Assert.Contains(s,x=>x.Branch?.Selection=="human-approved-anchor");});
        Assert.Single(answer.Findings);Assert.Equal("human-reviewed-snapshot-not-full-corpus",answer.Coverage.Scope);
        Assert.True((await service.Answer(Request(snapshot),user.Id,false,default)).Replayed);Assert.Equal(2,spy.Calls);
        Assert.Single(await f.Db.BusinessUsage.Where(u=>!u.Refunded).ToArrayAsync());
        var run=await f.Db.ResearchAnswerRuns.SingleAsync();Assert.DoesNotContain("excluded",run.DependenciesJson);
    }

    [SqlFact]
    public async Task StaleSnapshotIsRejectedBeforeQuotaOrRunAndScopeCannotBeChanged()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,snapshot)=await Seed(f.Db);var spy=new Spy();var service=Service(f.Db,spy);
        var request=Request(snapshot);await Assert.ThrowsAsync<ArgumentException>(()=>service.Answer(request with{Question=request.Question with{Focus="FPT Software"}},user.Id,false,default));
        await f.Db.Contents.Where(c=>c.Id=="fixture:c").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Body,"Changed source"));
        Assert.Equal("ReviewSnapshotStale",(await Assert.ThrowsAsync<AnalysisException>(()=>service.Answer(request,user.Id,false,default))).Message);
        Assert.Equal(0,spy.Calls);Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());Assert.Empty(await f.Db.ResearchAnswerRuns.ToArrayAsync());
    }

    [SqlFact]
    public async Task RevocationAfterFirstProviderRequestBlocksSecondAndRefundsWithoutPublishing()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,snapshot)=await Seed(f.Db);
        var options=new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        var spy=new Spy{AfterSynthesis=async()=>{await using var db=new ProblemDbContext(options);await db.WorkspaceMemberships.Where(m=>m.UserId==user.Id).ExecuteUpdateAsync(p=>p.SetProperty(m=>m.Status,"Revoked"));}};
        await Assert.ThrowsAsync<AnalysisException>(()=>Service(f.Db,spy).Answer(Request(snapshot),user.Id,false,default));
        Assert.Equal(1,spy.Calls);var receipt=await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync();Assert.Equal("Failed",receipt.State);Assert.Null(receipt.AnswerJson);
        Assert.All(await f.Db.BusinessUsage.AsNoTracking().ToArrayAsync(),u=>Assert.True(u.Refunded));
    }

    [SqlFact]
    public async Task ExpiredSnapshotCannotStartAndChangedReviewCannotReplayCompletedAnswer()
    {
        await using var f=await SqlTestDb.CreateAsync();var(user,snapshot)=await Seed(f.Db);var spy=new Spy();var service=Service(f.Db,spy);
        await service.Answer(Request(snapshot),user.Id,false,default);
        await f.Db.Set<FeedbackAnnotation>().Where(a=>a.ContentId=="fixture:c").ExecuteUpdateAsync(p=>p.SetProperty(a=>a.Revision,a=>a.Revision+1));
        await Assert.ThrowsAsync<AnalysisException>(()=>service.Answer(Request(snapshot),user.Id,false,default));Assert.Equal(2,spy.Calls);
        await f.Db.Set<FeedbackReviewSnapshot>().Where(s=>s.Id==snapshot).ExecuteUpdateAsync(p=>p.SetProperty(s=>s.ExpiresUtc,DateTime.UtcNow.AddMinutes(-1)));
        Assert.Equal("ReviewSnapshotExpired",(await Assert.ThrowsAsync<AnalysisException>(()=>service.Answer(Request(snapshot,"expired"),user.Id,false,default))).Message);
        Assert.Single(await f.Db.ResearchAnswerRuns.ToArrayAsync());
    }
}

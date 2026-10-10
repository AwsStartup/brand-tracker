using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchHistoryCacheTests
{
    private static readonly ResearchQuestion Question=new("Khó khăn khi xử lý đơn hàng của cửa hàng nhỏ?",Focus:"Cửa hàng nhỏ");
    private static ResearchAnswers Answers(ProblemDbContext db,ResearchAnswerTests.FakeResearch model)=>new(db,model,new(db,IntelligenceTests.Options(false),new TestIntelligenceModel()));
    private static ResearchAnswerService Service(ProblemDbContext db,ResearchAnswerTests.FakeResearch model,int limit=20,IntelligenceOptions? options=null)=>
        new(db,Answers(db,model),new(db,new BusinessOptions{FreeSearchLimit=limit}),options??IntelligenceTests.Options(false));
    private static async Task<Guid> Seed(ProblemDbContext db)
    {
        var user=new BusinessUser{Email="cache@example.test",Name="Cache"};db.BusinessUsers.Add(user);
        for(var i=1;i<=2;i++){
            var post="reddit-archive:t3_shop"+i;
            db.Contents.Add(new(){Id=post,PostId=post,ExternalId="t3_shop"+i,Source="reddit-archive",Kind="Post",Title="Vận hành cửa hàng nhỏ",Body="Kinh nghiệm xử lý đơn hàng.",ExpiresUtc=DateTime.MaxValue});
            db.Contents.Add(new(){Id="reddit-archive:t1_shop"+i,PostId=post,ParentId=post,ExternalId="t1_shop"+i,Source="reddit-archive",Kind="Comment",Body="Tôi phải chép lại đơn hàng từ tin nhắn vào sổ.",ExpiresUtc=DateTime.MaxValue});
        }
        await db.SaveChangesAsync();db.ChangeTracker.Clear();return user.Id;
    }
    [Fact] public void CacheKeyNormalizesWhitespaceCaseUnicodeAndPostOrderButPreservesScopeAndAccents()
    {
        var options=IntelligenceTests.Options(false);
        var q=Question with{PostIds=["b","a"]};
        var normalized=q with{Q=("  "+q.Q.ToUpperInvariant().Replace(" "," \n  ")+" ").Normalize(NormalizationForm.FormD),Focus=q.Focus!.ToUpperInvariant(),PostIds=["a","b","a"]};
        Assert.Equal(ResearchReuse.Key(q,options),ResearchReuse.Key(normalized,options));
        Assert.NotEqual(ResearchReuse.Key(q,options),ResearchReuse.Key(q with{Source="youtube"},options));
        Assert.NotEqual(ResearchReuse.Key(q,options),ResearchReuse.Key(q with{Q="Kho khan khi xu ly don hang cua cua hang nho?"},options));
        var before=ResearchReuse.Key(q,options);options.Extraction.Revision="changed";Assert.NotEqual(before,ResearchReuse.Key(q,options));
    }
    [Fact] public void HistoryRoutesAreReadOnlyForMembers()
    {
        Assert.True(BusinessAccess.MemberRoute("GET","/api/research/history"));
        Assert.True(BusinessAccess.MemberRoute("GET","/api/research/answers/"+Guid.NewGuid()));
        Assert.False(BusinessAccess.MemberRoute("DELETE","/api/research/history"));
        Assert.False(BusinessAccess.MemberRoute("GET","/api/research/answers/not-a-guid"));
    }
    [SqlFact] public async Task NewKeysAndRestartReusePaidAnswerEvenWithExhaustedQuotaAndPersistZeroCostReceipts()
    {
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch();
        var original=await Service(f.Db,model,1).Answer(new(Question,"first"),user,false,default);
        await using var restarted=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
        var nextModel=new ResearchAnswerTests.FakeResearch();var service=Service(restarted,nextModel,1);
        var repeated=await service.Answer(new(Question with{Q="  "+Question.Q.ToUpperInvariant()+"  "},"second"),user,false,default);
        Assert.True(repeated.Cache!.Hit);Assert.True(repeated.Replayed);Assert.NotEqual(original.Id,repeated.Id);
        Assert.Equal(original.Id,repeated.Cache.SourceId);Assert.Equal(0,repeated.Usage.Calls);Assert.Equal(0,repeated.Usage.EmbeddingRequests);
        Assert.Equal(0,repeated.Usage.InputTokens);Assert.Equal(3,repeated.Cache.OriginalUsage!.Calls);Assert.Equal(0,nextModel.Calls);
        var again=await service.Answer(new(Question,"second"),user,false,default);Assert.Equal(repeated.Id,again.Id);
        Assert.Single(await restarted.BusinessUsage.Where(u=>!u.Refunded).ToArrayAsync());
        var receipt=await restarted.ResearchAnswerRuns.AsNoTracking().SingleAsync(r=>r.Id==repeated.Id);
        Assert.Equal(0,receipt.ProviderCalls);Assert.Null(receipt.UsageId);Assert.Equal(original.Id,receipt.CachedFromId);
        Assert.Equal(3,model.Calls);
    }
    [SqlFact] public async Task NewCommentsAndReactionsInvalidateCacheWithoutDeletingHistory()
    {
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch();var service=Service(f.Db,model);
        await service.Answer(new(Question,"first"),user,false,default);
        f.Db.Contents.Add(new(){Id="reddit-archive:t1_new",PostId="reddit-archive:t3_shop1",ParentId="reddit-archive:t3_shop1",ExternalId="t1_new",Source="reddit-archive",Kind="Comment",Body="Tôi cũng bị mất đơn khi chuyển ca.",ExpiresUtc=DateTime.MaxValue});await f.Db.SaveChangesAsync();
        var next=await service.Answer(new(Question,"second"),user,false,default);Assert.False(next.Replayed);Assert.Equal(6,model.Calls);
        await f.Db.Contents.Where(c=>c.Id=="reddit-archive:t1_new").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.Score,99));
        var reacted=await service.Answer(new(Question,"third"),user,false,default);Assert.False(reacted.Replayed);Assert.Equal(9,model.Calls);
        Assert.Equal(3,await f.Db.ResearchAnswerRuns.CountAsync());
    }
    [SqlFact] public async Task ModelRevisionDoesNotReuseAnotherConfiguration()
    {
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch();
        await Service(f.Db,model).Answer(new(Question,"first"),user,false,default);
        var options=IntelligenceTests.Options(false);options.Extraction.Revision="next";
        var next=await Service(f.Db,model,options:options).Answer(new(Question,"second"),user,false,default);
        Assert.False(next.Replayed);Assert.Equal(6,model.Calls);
    }
    [SqlFact] public async Task ExpiredCacheKeepsReadableHistoryButDoesNotAnswerNewRequest()
    {
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch();var service=Service(f.Db,model);
        var original=await service.Answer(new(Question,"first"),user,false,default);
        await f.Db.ResearchAnswerRuns.ExecuteUpdateAsync(p=>p.SetProperty(r=>r.ExpiresUtc,DateTime.UtcNow.AddMinutes(-1)));
        await new ContentStore(f.Db).PurgeExpiredAsync(default);
        Assert.NotNull((await f.Db.ResearchAnswerRuns.AsNoTracking().SingleAsync()).AnswerJson);
        var history=new ResearchHistory(f.Db,Answers(f.Db,model));var saved=await history.Read(original.Id!.Value,user,false,default);
        Assert.True(saved.Cache!.Historical);Assert.Equal(0,saved.Usage.Calls);Assert.Equal(3,model.Calls);
        var next=await service.Answer(new(Question,"second"),user,false,default);Assert.False(next.Replayed);Assert.Equal(6,model.Calls);
    }
    [SqlFact] public async Task HistoryIsOwnerScopedPagedAndUnavailableEvidenceCannotBeOpened()
    {
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch();var service=Service(f.Db,model);
        var original=await service.Answer(new(Question,"first"),user,false,default);
        for(var i=0;i<22;i++)await service.Answer(new(Question,"cached-"+i),user,false,default);
        var history=new ResearchHistory(f.Db,Answers(f.Db,model));
        var page=JsonSerializer.SerializeToElement(await history.List(user,false,0,"all",default),Intelligence.Json);
        Assert.Equal(23,page.GetProperty("total").GetInt32());Assert.Equal(20,page.GetProperty("items").GetArrayLength());Assert.Equal(20,page.GetProperty("nextOffset").GetInt32());
        var last=JsonSerializer.SerializeToElement(await history.List(user,false,20,"answers",default),Intelligence.Json);Assert.Equal(3,last.GetProperty("items").GetArrayLength());
        var other=Guid.NewGuid();var empty=JsonSerializer.SerializeToElement(await history.List(other,true,0,"answers",default),Intelligence.Json);Assert.Equal(0,empty.GetProperty("total").GetInt32());
        var denied=await Assert.ThrowsAsync<BusinessException>(()=>history.Read(original.Id!.Value,other,true,default));Assert.Equal(404,denied.Status);
        await new ContentStore(f.Db).SuppressAsync("reddit-archive:t1_shop1",default);
        var stale=await Assert.ThrowsAsync<BusinessException>(()=>history.Read(original.Id!.Value,user,false,default));Assert.Equal(409,stale.Status);
        Assert.All(await f.Db.ResearchAnswerRuns.AsNoTracking().ToArrayAsync(),r=>Assert.Null(r.AnswerJson));Assert.Equal(3,model.Calls);
    }
    [SqlFact] public async Task DifferentKeyDuringRunningAnswerCannotCallAiAgain()
    {
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch();
        model.BeforeVerify=async()=>{
            await using var other=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);
            var duplicateModel=new ResearchAnswerTests.FakeResearch();
            var error=await Assert.ThrowsAsync<BusinessException>(()=>Service(other,duplicateModel).Answer(new(Question,"different-key"),user,false,default));
            Assert.Equal(409,error.Status);Assert.Equal(0,duplicateModel.Calls);
        };
        await Service(f.Db,model).Answer(new(Question,"first"),user,false,default);Assert.Equal(3,model.Calls);Assert.Single(await f.Db.BusinessUsage.ToArrayAsync());
    }
    [SqlFact] public async Task FailedAiRunKeepsQuestionAndIncompleteUsageInHistoryWithoutReadableResult()
    {
        await using var f=await SqlTestDb.CreateAsync();var user=await Seed(f.Db);var model=new ResearchAnswerTests.FakeResearch{FailSynthesis=true};
        await Assert.ThrowsAsync<AnalysisException>(()=>Service(f.Db,model).Answer(new(Question,"failed"),user,false,default));
        var history=new ResearchHistory(f.Db,Answers(f.Db,model));
        var result=JsonSerializer.SerializeToElement(await history.List(user,false,0,"answers",default),Intelligence.Json);
        var entry=Assert.Single(result.GetProperty("items").EnumerateArray());
        Assert.Equal(Question.Q,entry.GetProperty("question").GetString());Assert.Equal("Failed",entry.GetProperty("state").GetString());
        Assert.True(entry.GetProperty("usageIncomplete").GetBoolean());Assert.False(entry.GetProperty("canOpen").GetBoolean());
        Assert.Equal(2,entry.GetProperty("calls").GetInt32());Assert.Equal(20,entry.GetProperty("inputTokens").GetInt64());
        Assert.True((await f.Db.BusinessUsage.AsNoTracking().SingleAsync()).Refunded);
    }
    [SqlFact] public async Task DuplicateAnalysisWithNewKeyJoinsQueuedRunAndCompletedUnitsReuseCache()
    {
        await using var f=await SqlTestDb.CreateAsync();await Seed(f.Db);var model=new TestIntelligenceModel();var service=new ThreadIntelligence(f.Db,IntelligenceTests.Options(false),model,model);
        var first=await service.SubmitAsync("reddit-archive:t3_shop1",new(20),"first",default);
        var second=await service.SubmitAsync("reddit-archive:t3_shop1",new(20),"second",default);
        Assert.Equal(first.Id,second.Id);Assert.Single(await f.Db.AnalysisRuns.ToArrayAsync());
        await service.RunAsync(first.Id,default);
        var third=await service.SubmitAsync("reddit-archive:t3_shop1",new(20),"third",default);await service.RunAsync(third.Id,default);
        var run=await f.Db.AnalysisRuns.AsNoTracking().SingleAsync(r=>r.Id==third.Id);Assert.Equal(0,run.ProviderCalls);Assert.Equal(run.Processed,run.Reused);
    }
}

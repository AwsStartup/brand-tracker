using System.Data;
using System.Text.Json;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class LiveResearchEndpoints
{
    public static void MapLiveResearchEndpoints(this WebApplication app)
    {
        app.MapGet("/api/research/live/capabilities",async(LiveResearchOptions options,ConversationSourceOptions sources,RedditOptions reddit,ISourceGovernor governor,CancellationToken ct)=> {
            var runtime=await NativeBrowserRuntime.InspectAsync(options,ct);
            var gates = (await governor.ReadAsync(ct)).ToDictionary(x => x.Source, StringComparer.Ordinal);
            return new { Enabled=options.Enabled&&(runtime.Ready||reddit.IsConfigured),Configured=options.Enabled,BrowserReady=runtime.Ready,RuntimeStatus=runtime.Code,
            SearchMode="native-platform",MaxSearchResultsPerPlatform=20,MaxPostsPerPlatform=2,MaxCommentsPerPost=50,MaxRequestsPerPost=6,
            Platforms=SocialSearch.Platforms.Select(s=>new {Id=s,Enabled=options.Enabled&&(s=="reddit"?reddit.IsConfigured:sources.IsEnabled(s)&&runtime.Ready),
                SearchMethod=s=="reddit"?"Reddit search API":"Native browser search",MayRequireLogin=s is "facebook" or "threads" or "tiktok",
                Sorts=NativeSearchSpec.SortsFor(s),TimeRanges=NativeSearchSpec.TimeRangesFor(s),
                Gate = gates.TryGetValue(s, out var gate) ? new { gate.State, gate.NotBeforeUtc, gate.Reason } : null,
                Setup=s=="reddit"?(reddit.IsConfigured?"ApiConfigured":"ApiNotConfigured"):
                    !runtime.Ready?runtime.Code:
                    File.Exists(options.SessionPath(s))?"SessionPresentUnverified":
                    s is "facebook" or "threads" or "tiktok"?"SessionMissing":"AnonymousUnverified"})
            };
        });
        app.MapPost("/api/research/live",async(LiveResearchRequest request,HttpContext context,LiveResearchService service,BusinessOptions options,CancellationToken ct)=>{
            var run=await service.Submit(request,options.Enabled?BusinessEndpoints.UserId(context):null,
                !options.Enabled||BusinessEndpoints.IsAdmin(context),ct);
            return Results.Accepted("/api/research/live/"+run.Id,new {run.Id,run.State});
        });
        app.MapGet("/api/research/live/{id:guid}",async(Guid id,HttpContext context,LiveResearchService service,BusinessOptions options,CancellationToken ct)=>
            await service.Read(id,options.Enabled?BusinessEndpoints.UserId(context):null,ct));
        app.MapPost("/api/research/live/{id:guid}/cancel",async(Guid id,HttpContext context,LiveResearchService service,BusinessOptions options,CancellationToken ct)=>{
            await service.Cancel(id,options.Enabled?BusinessEndpoints.UserId(context):null,ct);return Results.NoContent();
        });
    }
}

public sealed class LiveResearchService(ProblemDbContext db,BusinessService business,IBackgroundJobClient jobs,
    LiveResearchOptions options,ConversationSourceOptions sources,RedditOptions reddit,ResearchAnswers answers)
{
    public static string Owner(Guid? id)=>id?.ToString("N")??"local-workspace";
    public static LiveResearchRequest Validate(LiveResearchRequest r)
    {
        if(r==null||string.IsNullOrWhiteSpace(r.Q)||r.Q.Length>500||!ResearchPlanning.IsBrandScope("feedback",r.Focus)||r.Platforms is not {Length:>0 and <=5}||
            r.Platforms.Any(s=>!SocialSearch.Platforms.Contains(s))||r.PostsPerPlatform is <1 or >2||r.SearchLimit is <1 or >20||r.SearchQuery?.Length>650||r.SeedUrls?.Length>10||
            string.IsNullOrWhiteSpace(r.RequestKey)||r.RequestKey.Length>128)throw new ArgumentException("Nhập thương hiệu, doanh nghiệp hoặc cá nhân có thương hiệu (1–120 ký tự). Chọn 1–5 nền tảng, 1–20 kết quả và 1–2 bài tải bình luận mỗi nền tảng. Câu hỏi tối đa 500 ký tự, từ khóa tối đa 650 ký tự.");
        foreach(var url in r.SeedUrls??[]){
            if(url==null||url.Length>2048||!r.Platforms.Any(s=>TryId(s,url)!=null))throw new ArgumentException("URL bổ sung phải là bài viết hợp lệ trên nền tảng đã chọn.");
        }
        if(r.Sorts?.Any(p=>!r.Platforms.Contains(p.Key)||!NativeSearchSpec.Supports(p.Key,p.Value))==true)
            throw new ArgumentException("Thứ tự tìm kiếm không được hỗ trợ trên nền tảng đã chọn.");
        if(r.TimeRanges?.Any(p=>!r.Platforms.Contains(p.Key)||!NativeSearchSpec.SupportsTime(p.Key,p.Value))==true)
            throw new ArgumentException("Khoảng thời gian không được hỗ trợ trên nền tảng đã chọn.");
        var sorts=(r.Sorts??[]).Where(p=>p.Value!="relevance").OrderBy(p=>p.Key,StringComparer.Ordinal).ToDictionary(p=>p.Key,p=>p.Value);
        var ranges=(r.TimeRanges??[]).Where(p=>p.Value!="all").OrderBy(p=>p.Key,StringComparer.Ordinal).ToDictionary(p=>p.Key,p=>p.Value);
        return r with{Q=r.Q.Trim(),Focus=r.Focus!.Trim(),SearchQuery=string.IsNullOrWhiteSpace(r.SearchQuery)?null:r.SearchQuery.Trim(),Sorts=sorts.Count==0?null:sorts,TimeRanges=ranges.Count==0?null:ranges,Platforms=r.Platforms.Distinct().Order(StringComparer.Ordinal).ToArray(),SeedUrls=(r.SeedUrls??[]).Distinct().ToArray()};
    }
    internal static string? TryId(string source,string url){try{return SourceIds.Parse(source,url);}catch(ArgumentException){return null;}}
    public async Task<LiveResearchRun> Submit(LiveResearchRequest request,Guid? user,bool admin,CancellationToken ct)
    {
        var r=BrandCollectionSnapshots.Normalize(request);if(!options.Enabled)throw new BusinessException(503,"Tìm kiếm trực tiếp chưa bật.");
        if(!admin&&!user.HasValue)throw new BusinessException(401,"Vui lòng đăng nhập.");
        if(!r.Platforms.Any(s=>s=="reddit"?reddit.IsConfigured:sources.IsEnabled(s)))throw new BusinessException(400,"Các nền tảng đã chọn chưa được bật trên server.");
        var owner=Owner(user);var json=JsonSerializer.Serialize(r,Intelligence.Json);var hash=BrandCollectionSnapshots.InputHash(r);LiveResearchRun run;
        await using(var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct)){
            var resource="business-usage:"+(user?.ToString()??owner);
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Research busy',1;",ct);
            // As with CRM, support trusted integrations that created an account directly.
            // An existing workspace with revoked membership is never repaired automatically.
            if(user is {} legacy&&!await db.Workspaces.AnyAsync(w=>w.OwnerUserId==legacy,ct)&&await db.BusinessUsers.AnyAsync(u=>u.Id==legacy&&!u.Disabled,ct)){
                await WorkspaceProvisioning.DefaultForCrm(db,legacy,ct);await db.SaveChangesAsync(ct);
            }
            if(user is {} member&&await WorkspaceContentAccess.DefaultAsync(db,member,ct)==null)
                throw new BusinessException(403,"Không gian làm việc không còn khả dụng.");
            if(r.Identity is {} selection)await BrandCollectionSnapshots.EnsureOwner(db,selection,user,ct);
            var existing=await db.LiveResearchRuns.SingleOrDefaultAsync(x=>x.OwnerKey==owner&&x.RequestKey==r.RequestKey,ct);
            if(existing!=null){
                if(existing.RequestHash!=hash)throw new BusinessException(409,"Mã yêu cầu đã dùng cho phạm vi khác.");
                run=existing;
            }else{
                if(await db.LiveResearchRuns.AnyAsync(x=>x.OwnerKey==owner&&(x.State=="Queued"||x.State=="Running")&&x.UpdatedUtc>DateTime.UtcNow.AddMinutes(-10),ct))
                    throw new BusinessException(409,"Bạn đang có một lượt tìm kiếm trực tiếp đang chạy.");
                if(await db.LiveResearchRuns.CountAsync(x=>x.OwnerKey==owner&&x.CreatedUtc>DateTime.UtcNow.AddMinutes(-10),ct)>=3)
                    throw new BusinessException(429,"Tối đa 3 lượt tìm kiếm trực tiếp trong 10 phút.");
                run=new(){OwnerKey=owner,UserId=user,Admin=admin,RequestKey=r.RequestKey,RequestHash=hash,RequestJson=json};
                BrandCollectionSnapshot? snapshot=null;
                if(r.Identity!=null){
                    snapshot=await BrandCollectionSnapshots.Capture(db,r,user!.Value,run.Id,ct);
                    var plan=JsonSerializer.Deserialize<BrandCollectionPlan>(snapshot.SnapshotJson,Intelligence.Json)!;
                    run.RequestJson=JsonSerializer.Serialize(r with{Focus=plan.Definition.CanonicalName},Intelligence.Json);
                }
                if(!admin){
                    if(!await db.BusinessUsers.AnyAsync(x=>x.Id==user&&!x.Disabled,ct))throw new BusinessException(401,"Tài khoản không khả dụng.");
                    var e=await business.Entitlements(user!.Value,ct);
                    if(e.Used>=e.Limit)throw new BusinessException(402,"Bạn đã dùng hết lượt nghiên cứu của kỳ này.");
                    var usage=new BusinessUsage{UserId=user.Value,OrderId=e.OrderId,PeriodStartUtc=e.Start};db.BusinessUsage.Add(usage);run.UsageId=usage.Id;
                }
                db.LiveResearchRuns.Add(run);if(snapshot!=null)db.Add(snapshot);await db.SaveChangesAsync(ct);
            }
            await tx.CommitAsync(ct);
        }
        if(run.State=="Queued")jobs.Enqueue<LiveResearchJob>(j=>j.RunAsync(run.Id,CancellationToken.None));
        return run;
    }
    private async Task<LiveResearchRun> Owned(Guid id,Guid? user,CancellationToken ct)=>
        await db.LiveResearchRuns.AsNoTracking().SingleOrDefaultAsync(r=>r.Id==id&&r.OwnerKey==Owner(user),ct)??throw new BusinessException(404,"Không tìm thấy lượt nghiên cứu.");
    public async Task Cancel(Guid id,Guid? user,CancellationToken ct)
    {
        var run=await Owned(id,user,ct);
        if(run.State=="Queued"){
            var cancelled=await db.LiveResearchRuns.Where(r=>r.Id==id&&r.State=="Queued").ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Cancelled").SetProperty(r=>r.CancelRequested,true),ct);
            if(cancelled>0&&run.UsageId is {} usage)await business.RefundSearch(usage);
        }
        var prefix="live:"+id+":";
        await db.CrawlRuns.Where(r=>r.IdempotencyKey.StartsWith(prefix)&&(r.State=="Queued"||r.State=="Running"))
            .ExecuteUpdateAsync(p=>p.SetProperty(r=>r.CancelRequested,true),ct);
        await db.LiveResearchRuns.Where(r=>r.Id==run.Id&&(r.State=="Queued"||r.State=="Running")).ExecuteUpdateAsync(p=>p.SetProperty(r=>r.CancelRequested,true),ct);
    }
    public async Task<object> Read(Guid id,Guid? user,CancellationToken ct)
    {
        var run=await Owned(id,user,ct);
        if((run.State is "Queued" or "Running")&&run.UpdatedUtc<DateTime.UtcNow.AddMinutes(-10)){
            var changed=await db.LiveResearchRuns.Where(r=>r.Id==id&&(r.State=="Queued"||r.State=="Running")&&r.UpdatedUtc<DateTime.UtcNow.AddMinutes(-10))
                .ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Failed").SetProperty(r=>r.ErrorCode,"LiveResearchInterrupted"),ct);
            if(changed>0&&run.UsageId is {} usage)await business.RefundSearch(usage);
            run=await Owned(id,user,ct);
        }
        var expired=run.ExpiresUtc<=DateTime.UtcNow;
        var ids=expired?[]:JsonSerializer.Deserialize<string[]>(run.PostIdsJson,Intelligence.Json)??[];
        var now=DateTime.UtcNow;
        var posts=await db.Contents.AsNoTracking().Where(p=>ids.Contains(p.Id)&&p.Kind=="Post"&&p.Availability=="Available"&&p.ExpiresUtc>now)
            .Select(p=>new {p.Id,p.Title,p.Body,p.Source,p.Permalink,p.CreatedUtc}).ToArrayAsync(ct);
        var evidence=new List<object>();
        foreach(var p in posts.OrderBy(p=>Array.IndexOf(ids,p.Id))){
            var comments=await db.Contents.AsNoTracking().Where(c=>c.PostId==p.Id&&c.Source==p.Source&&c.Kind=="Comment"&&c.Availability=="Available"&&c.ExpiresUtc>now)
                .OrderByDescending(c=>c.Score).ThenBy(c=>c.Id).Select(c=>new {c.Id,c.ParentId,c.Body,c.Score,c.Permalink}).Take(3).ToArrayAsync(ct);
            evidence.Add(new {Post=new{p.Id,p.Title,Body=p.Body is {} b?b[..Math.Min(1000,b.Length)]:null,p.Source,p.Permalink,p.CreatedUtc},
                Comments=comments.Select(c=>new{c.Id,c.ParentId,Body=c.Body is {} b?b[..Math.Min(800,b.Length)]:null,c.Score,c.Permalink})});
        }
        ResearchAnswer? answer=null;
        if(!expired&&run.AnswerRunId is {} answerId){
            var receipt=await db.ResearchAnswerRuns.AsNoTracking().SingleOrDefaultAsync(r=>r.Id==answerId&&r.OwnerKey==run.OwnerKey,ct);
            if(receipt?.AnswerJson!=null&&await answers.FreshAsync(receipt,ct))answer=JsonSerializer.Deserialize<ResearchAnswer>(receipt.AnswerJson,Intelligence.Json);
        }
        BrandCollectionPlan? identity;
        try{
            var savedRequest=JsonSerializer.Deserialize<LiveResearchRequest>(run.RequestJson,Intelligence.Json)??throw BrandCollectionSnapshots.Invalid();
            identity=await BrandCollectionSnapshots.Load(db,run,savedRequest,ct);
        }catch(JsonException){throw BrandCollectionSnapshots.Invalid();}
        var savedProgress=expired?[]:JsonSerializer.Deserialize<LivePlatformProgress[]>(run.ProgressJson,Intelligence.Json)??[];
        if(db.RequireWorkspaceContent&&ids.Except(posts.Select(p=>p.Id),StringComparer.Ordinal).Any())
            savedProgress=savedProgress.Select(p=>p with{Search=null,CollectedUrls=null}).ToArray();
        return new {run.Id,State=expired?"Expired":run.State,run.ErrorCode,run.CreatedUtc,run.UpdatedUtc,
            Identity=identity==null?null:new {identity.BrandId,identity.ProfileRevision,identity.DefinitionHash,identity.Version,identity.CapturedUtc,identity.Queries,identity.SearchLimit,identity.PostsPerPlatform,identity.MaxCommentsPerPost,identity.MaxRequestsPerPost},
            Progress=savedProgress,Evidence=evidence,Answer=answer,
            Coverage="Thứ tự kết quả do tìm kiếm của từng nền tảng trả về trong phiên này, không phải bảng xếp hạng toàn mạng xã hội. Tìm tối đa 20 kết quả/nguồn; tải bình luận từ 1–2 bài/nguồn, tối đa 50 bình luận/bài. Kết quả tìm kiếm chưa được xác minh nội dung nếu chưa thu thập."};
    }
}

public sealed class LiveResearchJob(ProblemDbContext db,ISocialSearch search,SourceCollector collector,ThreadCollector redditCollector,
    ConversationSourceOptions sources,RedditOptions reddit,ResearchAnswerService synthesis,BusinessService business)
{
    [AutomaticRetry(Attempts=0)]
    [DisableConcurrentExecution(600)]
    public async Task RunAsync(Guid id,CancellationToken shutdown)
    {
        var previousScope=(db.RequireWorkspaceContent,db.ContentWorkspaceId,db.ContentActorId);
        if(await db.LiveResearchRuns.Where(r=>r.Id==id&&r.State=="Queued").ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Running").SetProperty(r=>r.UpdatedUtc,DateTime.UtcNow),shutdown)==0)return;
        var run=await db.LiveResearchRuns.SingleAsync(r=>r.Id==id,shutdown);
        var workspace=run.UserId is {} account?await WorkspaceContentAccess.DefaultAsync(db,account,shutdown):null;
        if(run.UserId.HasValue&&workspace==null){
            run.State="Cancelled";run.ErrorCode=await db.BusinessUsers.AnyAsync(u=>u.Id==run.UserId&&!u.Disabled,shutdown)?"WorkspaceAccessRevoked":"AccountUnavailable";
            if(run.UsageId is {} unused)await business.RefundSearch(unused);
            await db.SaveChangesAsync(shutdown);return;
        }
        LiveResearchRequest request;
        BrandCollectionPlan? identity;
        try{
            request=JsonSerializer.Deserialize<LiveResearchRequest>(run.RequestJson,Intelligence.Json)??throw BrandCollectionSnapshots.Invalid();
            identity=await BrandCollectionSnapshots.Load(db,run,request,shutdown);
        }
        catch(Exception e) when(e is BusinessException or JsonException){
            run.State="Cancelled";run.ErrorCode="BrandIdentitySnapshotInvalid";
            if(run.UsageId is {} unused)await business.RefundSearch(unused);
            await db.SaveChangesAsync(shutdown);return;
        }
        // Older queued research must not start an unscoped collection after the scope cutover.
        if (!ResearchPlanning.IsBrandScope("feedback", request.Focus))
        {
            run.State="Cancelled";run.ErrorCode="BrandScopeRequired";
            if(run.UsageId is {} unused)await business.RefundSearch(unused);
            await db.SaveChangesAsync(shutdown);return;
        }
        var progress=request.Platforms.Select(s=>new LivePlatformProgress(s,"Waiting")).ToList();var posts=new List<string>();
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(shutdown);deadline.CancelAfter(TimeSpan.FromMinutes(6));var ct=deadline.Token;
        var userCancelled=false;var workspaceRevoked=false;using var monitorStop=new CancellationTokenSource();
        var connection=db.Database.GetConnectionString();
        async Task Monitor(){
            try{
                while(!monitorStop.IsCancellationRequested){
                    await Task.Delay(1000,monitorStop.Token);
                    await using var watch=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(connection).Options);
                    if(run.UserId is {} member&&await WorkspaceContentAccess.DefaultAsync(watch,member,monitorStop.Token)!=workspace){
                        workspaceRevoked=true;deadline.Cancel();return;
                    }
                    if(await watch.LiveResearchRuns.Where(r=>r.Id==id).Select(r=>r.CancelRequested).SingleAsync(monitorStop.Token)){
                        userCancelled=true;deadline.Cancel();return;
                    }
                }
            }catch(OperationCanceledException){}catch{deadline.Cancel();}
        }
        var monitoring=Monitor();
        async Task Save(){run.ProgressJson=JsonSerializer.Serialize(progress,Intelligence.Json);run.PostIdsJson=JsonSerializer.Serialize(posts,Intelligence.Json);run.UpdatedUtc=DateTime.UtcNow;await db.SaveChangesAsync(CancellationToken.None);}
        async Task Check(){ct.ThrowIfCancellationRequested();
            if(run.UserId is {} member&&await WorkspaceContentAccess.DefaultAsync(db,member,ct)!=workspace){workspaceRevoked=true;throw new OperationCanceledException();}
            if(await db.LiveResearchRuns.Where(r=>r.Id==id).Select(r=>r.CancelRequested).SingleAsync(ct))throw new OperationCanceledException();}
        try{
            for(var i=0;i<progress.Count;i++){
                await Check();var source=progress[i].Source;
                if(source=="reddit"?!reddit.IsConfigured:!sources.IsEnabled(source)){progress[i]=new(source,"Unavailable",Detail:"SourceDisabled");await Save();continue;}
                progress[i]=new(source,"Searching");await Save();
                SocialSearchResult found;
                var query=identity?.Queries.Single(q=>q.Platform==source);
                try{found=await search.SearchAsync(source,query?.Query??ResearchPlanning.BrandSearchQuery(request.Focus!,request.SearchQuery??request.Q),identity?.SearchLimit??request.SearchLimit,ct,
                    query?.Sort??request.Sorts?.GetValueOrDefault(source)??"relevance",query?.TimeRange??request.TimeRanges?.GetValueOrDefault(source)??"all");}
                catch(Exception e) when(e is SourceException or HttpRequestException or JsonException){found=new([],e is SourceException se?se.Code:"NativeSearchUnavailable");}
                var urls=(request.SeedUrls??[]).Where(u=>LiveResearchService.TryId(source,u)!=null).Concat(found.Urls)
                    .DistinctBy(u=>SourceIds.Parse(source,u)).Take(identity?.PostsPerPlatform??request.PostsPerPlatform).ToArray();
                if(urls.Length==0){progress[i]=new(source,"Unavailable",Found:found.Urls.Length,Detail:found.Limitation??"NativeSearchNoVisibleResults",Search:found);await Save();continue;}
                var collected=0;var collectedUrls=new List<string>();var partial=found.Limitation!=null;string? detail=found.Limitation;
                foreach(var url in urls){
                    await Check();progress[i]=new(source,"Collecting",found.Urls.Length,collected,detail,found,collectedUrls.ToArray());await Save();
                    var postId=SourceIds.Parse(source,url);var key=SourceIds.PostKey(source,postId);
                    var crawl=new CrawlRun{IdempotencyKey="live:"+id+":"+source+":"+postId,RequestHash=run.RequestHash,
                        Source=source,SourceUrl=url,PostExternalId=postId,MaxComments=identity?.MaxCommentsPerPost??50,MaxRequests=identity?.MaxRequestsPerPost??6,State="Running",Topic=request.Focus};
                    db.CrawlRuns.Add(crawl);await db.SaveChangesAsync(ct);
                    if(source=="reddit")await redditCollector.CollectAsync(crawl.Id,ct);else await collector.CollectAsync(crawl.Id,ct);
                    await db.Entry(crawl).ReloadAsync(ct);
                    await Check();
                    if(crawl.InitialFetched&&await db.Contents.IgnoreQueryFilters().AnyAsync(p=>p.Id==key&&p.Kind=="Post"&&p.Availability=="Available"&&p.ExpiresUtc>DateTime.UtcNow,ct)&&
                        await WorkspaceContentAdmissions.FromLiveCrawlAsync(db,id,crawl.Id,ct)){
                        posts.Add(key);collected++;collectedUrls.Add(url);
                    }
                    progress[i]=progress[i] with{Collected=collected,CollectedUrls=collectedUrls.ToArray()};
                    await Save();
                    if(crawl.State!="Complete"){partial=true;detail=crawl.ErrorCode??crawl.State;}
                }
                progress[i]=new(source,collected==0?"Unavailable":partial?"Partial":"Collected",found.Urls.Length,collected,detail,found,collectedUrls.ToArray());await Save();
            }
            await Check();
            if(request.Synthesize&&posts.Count>0){
                if(run.UserId.HasValue)WorkspaceContentAccess.Bind(db,workspace,run.UserId);
                run.ErrorCode="AiSynthesisRunning";await Save();
                // Separate explicit paid option, using the existing idempotent AI receipt and allowance.
                try{
                    var input=new ResearchAnswerRequest(new(request.Q,"feedback",request.Focus,PostIds:posts.Distinct().ToArray()),"live-ai:"+id);
                    var answer=await synthesis.TryReuseFollow(input,id,run.UserId,ct) ?? await synthesis.Answer(input,run.UserId,run.Admin,ct);
                    run.AnswerRunId=answer.Id;run.ErrorCode=null;
                }catch(Exception e) when(e is BusinessException or AnalysisException or HttpRequestException){run.ErrorCode=e is BusinessException be?"AiUnavailable:"+be.Status:"AiSynthesisUnavailable";}
            }
            run.State=posts.Count==0?"NoResults":progress.Any(p=>p.State!="Collected")||run.ErrorCode!=null?"Partial":"Complete";
        }catch(OperationCanceledException){run.State="Cancelled";run.ErrorCode=workspaceRevoked?"WorkspaceAccessRevoked":userCancelled||!ct.IsCancellationRequested?"CancelledByUser":"LiveResearchTimeLimit";}
        catch{run.State="Failed";run.ErrorCode="LiveResearchFailed";}
        finally{
            monitorStop.Cancel();await monitoring;
            for(var i=0;i<progress.Count;i++)if(progress[i].State is "Waiting" or "Searching" or "Collecting")
                progress[i]=progress[i] with{State="Stopped",Detail=run.ErrorCode};
            if(posts.Count==0&&run.UsageId is {} usage)await business.RefundSearch(usage);
            // Interrupted collectors must not be automatically re-enqueued outside the live request's budget.
            var prefix="live:"+id+":";
            await db.CrawlRuns.Where(r=>r.IdempotencyKey.StartsWith(prefix)&&(r.State=="Queued"||r.State=="Running"))
                .ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Cancelled").SetProperty(r=>r.ErrorCode,"LiveResearchStopped"),CancellationToken.None);
            try{await Save();}finally{(db.RequireWorkspaceContent,db.ContentWorkspaceId,db.ContentActorId)=previousScope;}
        }
    }
}

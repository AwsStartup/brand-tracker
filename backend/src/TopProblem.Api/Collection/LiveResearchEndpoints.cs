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
        app.MapGet("/api/research/live/capabilities",async(LiveResearchOptions options,ConversationSourceOptions sources,RedditOptions reddit,ISourceGovernor governor,CrawlGatewayRouter gateways,CancellationToken ct)=> {
            var runtime=await NativeBrowserRuntime.InspectAsync(options,ct);
            var gates = (await governor.ReadAsync(ct)).ToDictionary(x => x.Source, StringComparer.Ordinal);
            bool Enabled(string source) => CrawlGatewayCapabilities.CanDiscover(source,options,sources,reddit,runtime.Ready,gateways);
            bool Backup(string source) => gateways.Providers(source,"search").Any();
            return new { Enabled=SocialSearch.Platforms.Any(Enabled),Configured=options.Enabled,BrowserReady=runtime.Ready,RuntimeStatus=runtime.Code,
            SearchMode=SocialSearch.Platforms.Any(Backup)?"native-with-fallback":"native-platform",MaxSearchResultsPerPlatform=20,MaxPostsPerPlatform=CollectionLoadOptions.MaxPostsPerSource,MaxCommentsPerPost=50,MaxRequestsPerPost=6,
            Platforms=SocialSearch.Platforms.Select(s=>new {Id=s,Enabled=Enabled(s),
                FetchEnabled=options.Enabled&&(s=="reddit"?reddit.IsConfigured:sources.IsEnabled(s)),
                PublicSearchEnabled=options.Enabled&&(s=="reddit"?reddit.IsConfigured:sources.IsEnabled(s))&&gateways.Providers(s,"search").Any(p=>p.PublicDiscovery),
                SearchMethod=Backup(s)?"Native search with supplemental discovery":s=="reddit"?"Reddit search API":"Native browser search",MayRequireLogin=s is "facebook" or "threads" or "tiktok",
                Sorts=!runtime.Ready&&Backup(s)?new[]{"relevance"}:NativeSearchSpec.SortsFor(s),TimeRanges=!runtime.Ready&&Backup(s)?new[]{"all"}:NativeSearchSpec.TimeRangesFor(s),
                Gate = gates.TryGetValue(s, out var gate) ? new { gate.State, gate.NotBeforeUtc, gate.Reason } : null,
                Setup=s=="reddit"?(reddit.IsConfigured?"ApiConfigured":"ApiNotConfigured"):
                    !runtime.Ready?(Backup(s)?"GatewayConfiguredUnverified":runtime.Code):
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
            r.Platforms.Any(s=>!SocialSearch.Platforms.Contains(s))||r.PostsPerPlatform is <1 or >CollectionLoadOptions.MaxPostsPerSource||r.SearchLimit is <1 or >20||r.SearchQuery?.Length>650||r.SeedUrls?.Length>10||
            string.IsNullOrWhiteSpace(r.RequestKey)||r.RequestKey.Length>128)throw new ArgumentException("Nhập thương hiệu, doanh nghiệp hoặc cá nhân có thương hiệu (1–120 ký tự). Chọn 1–5 nền tảng, 1–20 kết quả và 1–5 bài tải bình luận mỗi nền tảng. Câu hỏi tối đa 500 ký tự, từ khóa tối đa 650 ký tự.");
        foreach(var url in r.SeedUrls??[]){
            if(url==null||url.Length>2048||!r.Platforms.Any(s=>TryId(s,url)!=null))throw new ArgumentException("URL bổ sung phải là bài viết hợp lệ trên nền tảng đã chọn.");
        }
        if(r.CollectionMode is not (null or "urls" or "public-web"))throw new ArgumentException("Chọn cách thu thập hợp lệ.");
        if(!CollectionPublicationWindow.IsValid(r.PublishedWindow))throw new ArgumentException("Chọn khoảng ngày đăng hợp lệ.");
        if(!CollectionLoadOptions.IsValidPriority(r.EngagementPriority)||r.EngagementPriority!=null&&r.NewestFirst)
            throw new ArgumentException("Chọn một thứ tự ưu tiên hợp lệ.");
        if(r.CollectionMode=="urls"&&(r.PublishedWindow is not (null or "all")||r.NewestFirst||r.EngagementPriority!=null))
            throw new ArgumentException("Bộ lọc ngày đăng và thứ tự tìm kiếm áp dụng khi tìm theo từ khóa.");
        var seedUrls = (r.SeedUrls ?? []).Distinct(StringComparer.Ordinal).ToArray();
        if (r.CollectionMode == "urls")
        {
            var counts = r.Platforms.Select(source => seedUrls.Select(url => TryId(source, url))
                .OfType<string>().Distinct(StringComparer.Ordinal).Count()).ToArray();
            if (counts.Contains(0)) throw new ArgumentException("Mỗi nền tảng cần ít nhất một URL bài viết hợp lệ.");
            if (counts.Max() > CollectionLoadOptions.MaxPostsPerSource)
                throw new ArgumentException("Mỗi nguồn hỗ trợ tối đa 5 bài trong một lượt tải từ URL.");
        }
        if(r.CollectionMode=="public-web"&&(r.Sorts?.Any(p=>p.Value!="relevance")==true||r.TimeRanges?.Any(p=>p.Value!="all")==true))
            throw new ArgumentException("Tìm liên kết công khai chỉ hỗ trợ liên quan và không giới hạn thời gian.");
        if(r.Sorts?.Any(p=>!r.Platforms.Contains(p.Key)||!NativeSearchSpec.Supports(p.Key,p.Value))==true)
            throw new ArgumentException("Thứ tự tìm kiếm không được hỗ trợ trên nền tảng đã chọn.");
        if(r.TimeRanges?.Any(p=>!r.Platforms.Contains(p.Key)||!NativeSearchSpec.SupportsTime(p.Key,p.Value))==true)
            throw new ArgumentException("Khoảng thời gian không được hỗ trợ trên nền tảng đã chọn.");
        return r with { Q=r.Q.Trim(), Focus=r.Focus!.Trim(), SearchQuery=string.IsNullOrWhiteSpace(r.SearchQuery)?null:r.SearchQuery.Trim(),
            Sorts=CanonicalOptions(r.Sorts,"relevance"), TimeRanges=CanonicalOptions(r.TimeRanges,"all"),
            Platforms=r.Platforms.Distinct().Order(StringComparer.Ordinal).ToArray(), SeedUrls=seedUrls, PublishedWindow=r.PublishedWindow=="all"?null:r.PublishedWindow };
    }
    private static Dictionary<string, string>? CanonicalOptions(Dictionary<string, string>? options, string defaultValue)
    {
        var result = (options ?? []).Where(p => p.Value != defaultValue).OrderBy(p => p.Key, StringComparer.Ordinal)
            .ToDictionary(p => p.Key, p => p.Value);
        return result.Count == 0 ? null : result;
    }
    internal static string? TryId(string source,string url)
    {
        try { return source == "facebook" ? FacebookUrlInput.Parse(url).Id : SourceIds.Parse(source,url); }
        catch(ArgumentException) { return null; }
    }
    public async Task<LiveResearchRun> Submit(LiveResearchRequest request,Guid? user,bool admin,CancellationToken ct)
    {
        var r=BrandCollectionSnapshots.Normalize(request);if(!options.Enabled)throw new BusinessException(503,"Tìm kiếm trực tiếp chưa bật.");
        if(!admin&&!user.HasValue)throw new BusinessException(401,"Vui lòng đăng nhập.");
        bool SourceEnabled(string source) => source == "reddit" ? reddit.IsConfigured : sources.IsEnabled(source);
        if (r.CollectionMode == "urls" && r.Platforms.Any(s => !SourceEnabled(s)))
            throw new BusinessException(400, "Có URL thuộc nguồn chưa khả dụng. Kiểm tra nguồn hoặc bỏ URL đó.");
        if (!r.Platforms.Any(SourceEnabled)) throw new BusinessException(400,"Các nền tảng đã chọn chưa được bật trên server.");
        var owner=Owner(user);var json=JsonSerializer.Serialize(r,Intelligence.Json);var hash=BrandCollectionSnapshots.InputHash(r);LiveResearchRun run;
        var lockResource = await business.GetUsageLockResource(user, ct);
        await using(var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct)){
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={lockResource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Research busy',1;",ct);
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
                    var usage=await business.ReserveWorkspaceUsageInCurrentTx(user!.Value,ct);
                    run.UsageId=usage.Id;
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
        BrandCollectionPlan? identity;
        LiveResearchRequest savedRequest;
        try{
            savedRequest=JsonSerializer.Deserialize<LiveResearchRequest>(run.RequestJson,Intelligence.Json)??throw BrandCollectionSnapshots.Invalid();
            identity=await BrandCollectionSnapshots.Load(db,run,savedRequest,ct);
        }catch(JsonException){throw BrandCollectionSnapshots.Invalid();}
        var ids=expired?[]:JsonSerializer.Deserialize<string[]>(run.PostIdsJson,Intelligence.Json)??[];
        var now=DateTime.UtcNow;
        var posts=await db.Contents.AsNoTracking().Where(p=>ids.Contains(p.Id)&&p.Kind=="Post"&&p.Availability=="Available"&&p.ExpiresUtc>now)
            .Select(p=>new {p.Id,p.Title,p.Body,p.Source,p.Permalink,p.CreatedUtc}).ToArrayAsync(ct);
        var evidence=new List<object>();
        var orderedPosts=savedRequest.NewestFirst?posts.OrderByDescending(p=>p.CreatedUtc).ThenBy(p=>Array.IndexOf(ids,p.Id)):
            posts.OrderBy(p=>Array.IndexOf(ids,p.Id));
        foreach(var p in orderedPosts){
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
        var savedProgress=expired?[]:JsonSerializer.Deserialize<LivePlatformProgress[]>(run.ProgressJson,Intelligence.Json)??[];
        if(CollectionPublicationWindow.StartUtc(savedRequest.PublishedWindow,run.CreatedUtc) is {} since){
            savedProgress=savedProgress.Select(p=>{
                if(p.Search is not {} observation)return p;
                var excluded=(p.ExcludedByDateUrls??[]).Concat((observation.Hits??[]).Where(h=>
                    (h.PublishedUtc<since||h.PublishedUtc>now)&&p.CollectedUrls?.Contains(h.Url)!=true).Select(h=>h.Url)).ToHashSet(StringComparer.Ordinal);
                return p with{ExcludedByDateUrls=null,Search=observation with{Urls=observation.Urls.Where(u=>!excluded.Contains(u)).ToArray(),
                    Hits=observation.Hits?.Where(h=>!excluded.Contains(h.Url)).ToArray()}};
            }).ToArray();
        }
        if(run.State=="Running"&&savedProgress.Any(p=>p.ActiveCrawlId!=null)){
            var activeIds=savedProgress.Where(p=>p.ActiveCrawlId.HasValue).Select(p=>p.ActiveCrawlId!.Value).ToArray();
            var prefix="live:"+id+":";
            var active=await db.CrawlRuns.AsNoTracking().Where(r=>activeIds.Contains(r.Id)&&r.IdempotencyKey.StartsWith(prefix))
                .Select(r=>new{r.Id,r.ObservedComments,r.RequestCount,r.InitialFetched}).ToDictionaryAsync(r=>r.Id,ct);
            savedProgress=savedProgress.Select(p=>p.ActiveCrawlId is {} crawlId&&active.TryGetValue(crawlId,out var crawl)
                ?p with{ObservedComments=p.ObservedComments+crawl.ObservedComments,Requests=p.Requests+crawl.RequestCount,PostFetched=crawl.InitialFetched}
                :p).ToArray();
        }
        if(db.RequireWorkspaceContent&&ids.Except(posts.Select(p=>p.Id),StringComparer.Ordinal).Any())
            savedProgress=savedProgress.Select(p=>p with{Search=null,CollectedUrls=null}).ToArray();
        var refunded=run.UsageId is {} usageId&&run.State is not ("Queued" or "Running")&&
            await db.BusinessUsage.AnyAsync(x=>x.Id==usageId&&x.Refunded,ct);
        return new {run.Id,State=expired?"Expired":run.State,run.ErrorCode,run.CreatedUtc,run.UpdatedUtc,savedRequest.CollectionMode,savedRequest.PublishedWindow,savedRequest.NewestFirst,savedRequest.EngagementPriority,UsageRefunded=refunded,
            Identity=identity==null?null:new {identity.BrandId,identity.ProfileRevision,identity.DefinitionHash,identity.Version,identity.CapturedUtc,identity.Queries,identity.SearchLimit,identity.PostsPerPlatform,identity.MaxCommentsPerPost,identity.MaxRequestsPerPost},
            Progress=savedProgress,Evidence=evidence,Answer=answer,
            Coverage=savedRequest.CollectionMode=="urls" ? "Tải các URL bạn đã nhập, tối đa 50 bình luận mỗi bài." :
                $"Tìm tối đa {savedRequest.SearchLimit} liên kết mỗi nguồn, lưu tối đa {savedRequest.PostsPerPlatform} bài mỗi nguồn và tối đa 50 bình luận mỗi bài. Khi tải lỗi hoặc sai phạm vi, có thể thử thêm tối đa 2 liên kết."};
    }
}

public sealed class LiveResearchJob(ProblemDbContext db,ISocialSearch search,SourceCollector collector,ThreadCollector redditCollector,
    ConversationSourceOptions sources,RedditOptions reddit,ResearchAnswerService synthesis,BusinessService business,LiveResearchOptions? liveOptions=null)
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
        var publishedSince=CollectionPublicationWindow.StartUtc(request.PublishedWindow,run.CreatedUtc);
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
        using var discoveryGate=new SemaphoreSlim(Math.Clamp(liveOptions?.MaxParallelSources??2,1,3));
        async Task<SocialSearchResult> Discover(string source)
        {
            if (request.CollectionMode == "urls")
            {
                var entered = (request.SeedUrls ?? []).Select(url => (Url: url, Id: LiveResearchService.TryId(source, url)))
                    .Where(link => link.Id != null).DistinctBy(link => link.Id).Select(link => link.Url).ToArray();
                return new(entered, Ranking:"provided-urls") { ContextMode="url-only" };
            }
            if(source=="reddit"?!reddit.IsConfigured:!sources.IsEnabled(source))return new([],"SourceDisabled");
            await discoveryGate.WaitAsync(ct);
            try
            {
                await using var scopeCheck=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(connection).Options);
                if(run.UserId is {} member&&await WorkspaceContentAccess.DefaultAsync(scopeCheck,member,ct)!=workspace)
                {workspaceRevoked=true;deadline.Cancel();ct.ThrowIfCancellationRequested();}
                if(await scopeCheck.LiveResearchRuns.Where(r=>r.Id==id).Select(r=>r.CancelRequested).SingleAsync(ct))
                {userCancelled=true;deadline.Cancel();ct.ThrowIfCancellationRequested();}
                var query=identity?.Queries.Single(q=>q.Platform==source);
                var text=query?.Query??ResearchPlanning.BrandSearchQuery(request.Focus!,request.SearchQuery??request.Q);
                var limit=identity?.SearchLimit??request.SearchLimit;
                var sort=request.NewestFirst||request.EngagementPriority!=null?"relevance":query?.Sort??request.Sorts?.GetValueOrDefault(source)??"relevance";
                if(request.NewestFirst&&NativeSearchSpec.Supports(source,"recent"))sort="recent";
                var nativeRange=CollectionPublicationWindow.NativeRange(request.PublishedWindow);
                var range=publishedSince.HasValue ? nativeRange!=null&&NativeSearchSpec.SupportsTime(source,nativeRange)?nativeRange:"all"
                    : query?.TimeRange??request.TimeRanges?.GetValueOrDefault(source)??"all";
                return request.CollectionMode=="public-web"?
                    search is IPublicSocialSearch publicSearch?await publicSearch.SearchPublicAsync(source,text,limit,ct):new([],"GatewayNotInstalled"):
                    await search.SearchAsync(source,text,limit,ct,sort,range);
            }
            catch(Exception e) when(e is SourceException or HttpRequestException or JsonException or BudgetExceededException)
            {return new([],e is SourceException se?se.Code:e is BudgetExceededException?"SearchRequestBudget":"NativeSearchUnavailable");}
            catch(TaskCanceledException) when(!ct.IsCancellationRequested){return new([],"NativeSearchTimeout");}
            finally{discoveryGate.Release();}
        }
        // Only discovery overlaps: collectors/checkpoints use this DbContext sequentially.
        var searches=new Dictionary<string,Task<SocialSearchResult>>();
        async Task Save(){run.ProgressJson=JsonSerializer.Serialize(progress,Intelligence.Json);run.PostIdsJson=JsonSerializer.Serialize(posts,Intelligence.Json);run.UpdatedUtc=DateTime.UtcNow;await db.SaveChangesAsync(CancellationToken.None);}
        async Task Check(){ct.ThrowIfCancellationRequested();
            if(run.UserId is {} member&&await WorkspaceContentAccess.DefaultAsync(db,member,ct)!=workspace){workspaceRevoked=true;throw new OperationCanceledException();}
            if(await db.LiveResearchRuns.Where(r=>r.Id==id).Select(r=>r.CancelRequested).SingleAsync(ct))throw new OperationCanceledException();}
        try{
            await Check();
            for(var i=0;i<progress.Count;i++){
                var source=progress[i].Source;
                if(source=="reddit"?!reddit.IsConfigured:!sources.IsEnabled(source))
                    progress[i]=new(source,"Unavailable",Detail:"SourceDisabled");
                else if(request.CollectionMode!="urls")
                    progress[i]=new(source,"Searching");
                searches[source]=Discover(source);
            }
            await Save();
            for(var i=0;i<progress.Count;i++){
                await Check();var source=progress[i].Source;
                if(progress[i].Detail=="SourceDisabled")continue;
                var found=await searches[source];
                if (request.CollectionMode != "urls" && search is GatewaySocialSearch gateway)
                    found = await gateway.EnrichSearchMetadataAsync(source, found, request.EngagementPriority, request.NewestFirst || publishedSince.HasValue, ct);
                if(request.EngagementPriority is {} priority){
                    var metrics=(found.Hits??[]).GroupBy(h=>h.Url).ToDictionary(g=>g.Key,
                        g=>priority=="views"?g.First().ViewCount:g.First().ReportedComments,StringComparer.Ordinal);
                    if(found.Urls.Any(u=>metrics.GetValueOrDefault(u)>=0))
                        found=found with{Urls=found.Urls.OrderByDescending(u=>metrics.GetValueOrDefault(u) is >=0?metrics[u]:null).ToArray(),
                            Ranking=priority=="views"?"sample-most-views":"sample-most-comments"};
                }
                var checkedAt=DateTime.UtcNow;
                var datedHits=(found.Hits??[]).Where(h=>CollectionPublicationWindow.ValidDate(h.PublishedUtc,checkedAt)!=null).GroupBy(h=>h.Url)
                    .ToDictionary(g=>g.Key,g=>g.First().PublishedUtc,StringComparer.Ordinal);
                if(request.NewestFirst&&found.Ranking!="platform-recent"&&datedHits.Count>0)
                    found=found with{Urls=found.Urls.OrderByDescending(u=>datedHits.GetValueOrDefault(u)).ToArray(),Ranking="sample-newest"};
                var postLimit=request.CollectionMode=="urls"?Math.Min(found.Urls.Length,CollectionLoadOptions.MaxPostsPerSource):
                    identity?.PostsPerPlatform??request.PostsPerPlatform;
                var eligible=publishedSince is {} cutoff?found.Urls.Where(u=>datedHits.GetValueOrDefault(u) is not {} date||
                    date>=cutoff&&date<=DateTime.UtcNow):found.Urls;
                var urls=(request.SeedUrls??[]).Concat(eligible)
                    .Select(url=>(Url:url,Id:LiveResearchService.TryId(source,url))).Where(x=>x.Id!=null)
                    .DistinctBy(x=>x.Id).Take(request.CollectionMode=="urls"?postLimit:postLimit+CollectionLoadOptions.ExtraAttemptsPerSource).ToArray();
                if(urls.Length==0){
                    var reason=found.Limitation??(found.Urls.Length==0?"NativeSearchNoVisibleResults":
                        !eligible.Any()?"PublishedOutsideWindow":"NoSupportedPostUrls");
                    progress[i]=new(source,"Unavailable",Found:found.Urls.Length,Detail:reason,Search:found);await Save();continue;
                }
                var collectedUrls=new List<string>();
                var excludedByDate=new List<string>();
                var interruptions=new List<string>();
                int attempted=0,comments=0,requests=0;string? coverageDetail=found.Limitation=="GatewayDiscoveryOnly"?null:found.Limitation;
                foreach(var (url,postId) in urls){
                    await Check();
                    var crawl=new CrawlRun{IdempotencyKey="live:"+id+":"+source+":"+postId,RequestHash=run.RequestHash,
                        Source=source,SourceUrl=url,PostExternalId=postId!,MaxComments=identity?.MaxCommentsPerPost??50,MaxRequests=identity?.MaxRequestsPerPost??6,State="Running",Topic=request.Focus};
                    if (source == "facebook") crawl.CursorJson = FacebookUrlInput.Parse(url).InitialCursor;
                    db.CrawlRuns.Add(crawl);
                    progress[i]=new(source,"Collecting",found.Urls.Length,collectedUrls.Count,null,found,collectedUrls.ToArray(),
                        crawl.Id,++attempted,urls.Length,comments,requests,ExcludedByDateUrls:excludedByDate.ToArray());
                    await Save();
                    if(source=="reddit")await redditCollector.CollectAsync(crawl.Id,ct);else await collector.CollectAsync(crawl.Id,ct);
                    await db.Entry(crawl).ReloadAsync(ct);
                    await Check();
                    var key=SourceIds.PostKey(source,crawl.PostExternalId);
                    var post=crawl.InitialFetched?await db.Contents.IgnoreQueryFilters().AsNoTracking()
                        .SingleOrDefaultAsync(p=>p.Id==key&&p.Kind=="Post"&&p.Availability=="Available"&&p.ExpiresUtc>DateTime.UtcNow,ct):null;
                    string? rejected=null;
                    if(post==null)rejected=crawl.ErrorCode??"CollectedPostUnavailable";
                    else if(publishedSince.HasValue){
                        var date=post.CreatedUtc is {} official && official>=DateTime.UnixEpoch ? official : datedHits.GetValueOrDefault(url);
                        if(date==null)rejected="PublicationDateUnavailable";
                        else if(date<publishedSince||date>DateTime.UtcNow)rejected="PublishedOutsideWindow";
                    }
                    if(rejected==null){
                        if(await WorkspaceContentAdmissions.FromLiveCrawlAsync(db,id,crawl.Id,ct)){
                            if (!posts.Contains(key)) { posts.Add(key);collectedUrls.Add(url); }
                            if(crawl.State!="Complete")coverageDetail??=crawl.ErrorCode??"CollectionPartial";
                        }else rejected="CollectedPostUnavailable";
                    }
                    if(rejected!=null)interruptions.Add(rejected);
                    if(rejected=="PublishedOutsideWindow")excludedByDate.Add(url);
                    comments+=crawl.ObservedComments;
                    requests+=crawl.RequestCount;
                    progress[i]=progress[i] with{Collected=collectedUrls.Count,CollectedUrls=collectedUrls.ToArray(),
                        ActiveCrawlId=null,ObservedComments=comments,Requests=requests,Detail=rejected??coverageDetail,ExcludedByDateUrls=excludedByDate.ToArray()};
                    await Save();
                    if(collectedUrls.Count==postLimit||crawl.ErrorCode is "SourceRateLimited" or "SearchRateLimited" or "SourceHttp429"
                        or "SourceCoolingDown" or "NativeSearchChallenge" or "NativeSearchLoginRequired" or "SourceDisabled" or "WorkspaceUnavailable")break;
                }
                var detail=collectedUrls.Count==postLimit?coverageDetail:interruptions.FirstOrDefault()??coverageDetail;
                progress[i]=progress[i] with{State=collectedUrls.Count==0?"Unavailable":detail!=null?"Partial":"Collected",Detail=detail};
                await Save();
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
            deadline.Cancel();
            try{await Task.WhenAll(searches.Values);}catch(OperationCanceledException){}catch{ /* The main run already records an unexpected discovery failure. */ }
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

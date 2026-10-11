using System.Globalization;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public sealed record AnalyticsDay(string Date,int Posts,int Comments,int Answers,int Cached,int Failed,long CollectedVnd,int PaidOrders);
public sealed record AnalyticsCount(string Name,int Count);
public sealed record AnalyticsSource(string Source,int Posts,int Comments,int Replies,int ScoreKnown,DateTime? LastRetrievedUtc);
public sealed record AnalyticsQuality(int Eligible,int Rated,int Useful,int Partial,int NotUseful,double? ResponsePercent,double? UsefulPercent);
public sealed record AnalyticsAi(int TotalCalls,int SampledCalls,bool Truncated,int KnownCostCalls,int UnknownCostCalls,decimal? EstimatedVnd,
    long InputTokens,long OutputTokens,int UsageKnownCalls,long? P50Ms,long? P95Ms,AnalyticsCount[] States,AnalyticsCount[] Kinds);
public sealed record StudioAnalyticsView(DateTime AsOfUtc,DateTime FromUtc,int Days,string Timezone,AnalyticsDay[] Daily,AnalyticsSource[] Sources,
    int StoredPosts,int StoredComments,int Unavailable,AnalyticsCount[] AvailabilityStates,AnalyticsCount[] Filters,AnalyticsCount[] AnswerStates,int CachedAnswers,
    AnalyticsQuality Quality,AnalyticsAi Ai,AnalyticsCount[] CrawlStates,int NewMembers,long CollectedVnd,long DiscountVnd,int PaidOrders,
    int ActivePaidAccounts,int PaymentsToReview,int PublishedPlans,bool PaymentConfigured,bool CheckoutEnabled,bool EmailReady,bool JobsEnabled);

public static class StudioAnalytics
{
    public static void MapStudioAnalytics(this WebApplication app)
    {
        app.MapGet("/api/admin/analytics/studio",async(ProblemDbContext db,int? days,BusinessOptions billing,EmailOptions email,IConfiguration config,CancellationToken ct)=>
            await ReadAsync(db,days??30,DateTime.UtcNow,billing,email,config.GetValue("Jobs:Enabled",true),ct));
    }
    public static async Task<StudioAnalyticsView> ReadAsync(ProblemDbContext db,int days,DateTime now,BusinessOptions billing,EmailOptions email,bool jobs,CancellationToken ct)
    {
        if(days is not(7 or 30 or 90))throw new ArgumentException("Chọn khoảng thời gian 7, 30 hoặc 90 ngày.");
        var firstLocal=now.AddHours(7).Date.AddDays(1-days);var from=firstLocal.AddHours(-7);
        var available=db.Contents.AsNoTracking().Where(c=>c.Availability=="Available"&&c.ExpiresUtc>now);
        var sources=await available.GroupBy(c=>c.Source).OrderBy(g=>g.Key).Select(g=>new AnalyticsSource(g.Key,
            g.Count(c=>c.Kind=="Post"),g.Count(c=>c.Kind=="Comment"),g.Count(c=>c.Kind=="Comment"&&c.ParentId!=null&&c.ParentId!=c.PostId),
            g.Count(c=>c.Kind=="Comment"&&c.Score!=null),g.Max(c=>(DateTime?)c.RetrievedUtc))).ToArrayAsync(ct);
        var filters=await available.Where(c=>c.Kind=="Comment").GroupBy(c=>c.FilterDecision).Select(g=>new AnalyticsCount(g.Key,g.Count())).ToArrayAsync(ct);
        var unavailableStates=await db.Contents.Where(c=>c.Availability!="Available"||c.ExpiresUtc<=now).GroupBy(c=>c.Availability=="Available"?"ExpiredByClock":c.Availability)
            .Select(g=>new AnalyticsCount(g.Key,g.Count())).ToArrayAsync(ct);
        var unavailable=unavailableStates.Sum(s=>s.Count);
        // SQL aggregation only: do not retrieve bodies, raw metadata, questions, email or answers.
        var contents=await available.Where(c=>c.RetrievedUtc>=from&&c.RetrievedUtc<now).GroupBy(c=>c.RetrievedUtc.AddHours(7).Date)
            .Select(g=>new{Date=g.Key,Posts=g.Count(c=>c.Kind=="Post"),Comments=g.Count(c=>c.Kind=="Comment")}).ToArrayAsync(ct);
        var runs=db.ResearchAnswerRuns.AsNoTracking().Where(r=>r.CreatedUtc>=from&&r.CreatedUtc<now);
        var answers=await runs.GroupBy(r=>r.CreatedUtc.AddHours(7).Date).Select(g=>new{Date=g.Key,Answers=g.Count(),
            Cached=g.Count(r=>r.CachedFromId!=null),Failed=g.Count(r=>r.State=="Failed")}).ToArrayAsync(ct);
        var states=await runs.GroupBy(r=>r.State).Select(g=>new AnalyticsCount(g.Key,g.Count())).ToArrayAsync(ct);
        var paid=db.BusinessOrders.AsNoTracking().Where(o=>o.PaidUtc>=from&&o.PaidUtc<now);
        var payments=await paid.GroupBy(o=>o.PaidUtc!.Value.AddHours(7).Date).Select(g=>new{Date=g.Key,CollectedVnd=g.Sum(o=>o.AmountVnd),PaidOrders=g.Count()}).ToArrayAsync(ct);
        var daily=Enumerable.Range(0,days).Select(i=>{
            var date=firstLocal.AddDays(i);var c=contents.FirstOrDefault(x=>x.Date==date);var r=answers.FirstOrDefault(x=>x.Date==date);var p=payments.FirstOrDefault(x=>x.Date==date);
            return new AnalyticsDay(date.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture),c?.Posts??0,c?.Comments??0,r?.Answers??0,r?.Cached??0,r?.Failed??0,p?.CollectedVnd??0,p?.PaidOrders??0);
        }).ToArray();
        var eligible=from r in runs.Where(r=>r.CachedFromId==null&&r.State=="Complete")
            join u in db.BusinessUsers on r.OwnerKey equals u.Id.ToString().Replace("-","") where u.Role=="Member" select r.Id;
        var eligibleCount=await eligible.CountAsync(ct);
        var votes=await (from v in db.Set<ResearchFeedback>() join id in eligible on v.RunId equals id select v)
            .GroupBy(v=>v.Rating).Select(g=>new AnalyticsCount(g.Key,g.Count())).ToArrayAsync(ct);
        var rated=votes.Sum(v=>v.Count);int Vote(string key)=>votes.FirstOrDefault(v=>v.Name==key)?.Count??0;
        var quality=new AnalyticsQuality(eligibleCount,rated,Vote("Useful"),Vote("Partial"),Vote("NotUseful"),Percent(rated,eligibleCount),Percent(Vote("Useful"),rated));
        var calls=db.Set<ProviderCall>().AsNoTracking().Where(c=>c.StartedUtc>=from&&c.StartedUtc<now);
        var callStates=await calls.GroupBy(c=>c.State).Select(g=>new AnalyticsCount(g.Key,g.Count())).ToArrayAsync(ct);
        var kinds=await calls.GroupBy(c=>c.Kind).Select(g=>new AnalyticsCount(g.Key,g.Count())).ToArrayAsync(ct);
        var rows=await calls.OrderByDescending(c=>c.StartedUtc).ThenByDescending(c=>c.Id).Select(c=>new ProviderCall{
            Provider=c.Provider,Kind=c.Kind,State=c.State,InputTokens=c.InputTokens,OutputTokens=c.OutputTokens,ReasoningTokens=c.ReasoningTokens,TotalTokens=c.TotalTokens,
            InputVndPerMillion=c.InputVndPerMillion,OutputVndPerMillion=c.OutputVndPerMillion,DurationMs=c.DurationMs}).Take(10001).ToArrayAsync(ct);
        var truncated=rows.Length>10000;rows=rows.Take(10000).ToArray();var estimates=rows.Select(ProviderCallCosts.Estimate).Where(v=>v.HasValue).ToArray();
        var latency=rows.Where(c=>c.State=="ResponseReceived"&&c.DurationMs.HasValue).Select(c=>c.DurationMs!.Value).Order().ToArray();
        var ai=new AnalyticsAi(callStates.Sum(s=>s.Count),rows.Length,truncated,estimates.Length,rows.Length-estimates.Length,
            estimates.Length==0?null:estimates.Sum(v=>v!.Value),rows.Sum(c=>c.InputTokens??0),rows.Sum(c=>c.OutputTokens??0),
            rows.Count(c=>c.InputTokens!=null&&c.OutputTokens!=null),Quantile(latency,.5),Quantile(latency,.95),callStates,kinds);
        var crawls=await db.CrawlRuns.Where(r=>r.CreatedUtc>=from&&r.CreatedUtc<now).GroupBy(r=>r.State).Select(g=>new AnalyticsCount(g.Key,g.Count())).ToArrayAsync(ct);
        return new(now,from,days,"Asia/Ho_Chi_Minh",daily,sources,sources.Sum(s=>s.Posts),sources.Sum(s=>s.Comments),unavailable,unavailableStates,filters,states,daily.Sum(d=>d.Cached),quality,ai,crawls,
            await db.BusinessUsers.CountAsync(u=>u.Role=="Member"&&u.CreatedUtc>=from&&u.CreatedUtc<now,ct),daily.Sum(d=>d.CollectedVnd),await paid.SumAsync(o=>(long?)o.DiscountVnd,ct)??0,daily.Sum(d=>d.PaidOrders),
            await db.BusinessOrders.Where(o=>o.State=="Paid"&&o.StartsUtc<=now&&o.EndsUtc>now).Select(o=>o.UserId).Distinct().CountAsync(ct),
            await db.BusinessPayments.CountAsync(p=>p.State=="Review",ct),await db.BusinessPlans.CountAsync(p=>p.Published,ct),billing.PaymentReady,billing.CheckoutEnabled,email.Ready,jobs);
    }
    private static double? Percent(int a,int b)=>b==0?null:Math.Round(100d*a/b,1);
    private static long? Quantile(long[] values,double q)=>values.Length==0?null:values[Math.Max(0,(int)Math.Ceiling(q*values.Length)-1)];
}

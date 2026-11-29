using System.Diagnostics;
using System.Text.Json;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class LiveResearchOptions
{
    public int MaxParallelSources { get; set; } = 2;
    public bool Enabled { get; set; } = true;
    public string NodeExecutable { get; set; } = "node";
    public string BrowserScript { get; set; } = "../../../tools/native-search/search.cjs";
    public string? BrowserChannel { get; set; } = OperatingSystem.IsWindows() ? "msedge" : null;
    public string? SessionDirectory { get; set; }
    // Same default location as the administrator's session wizard; an override stays supported.
    public string SessionPath(string source) => Path.Combine(SessionDirectory ??
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(Path.GetFullPath(BrowserScript))!, "../../.secrets/native-search")), source+".json");
}
// Every result comes from the platform's own search page (or Reddit's own API).
public sealed class SocialSearch(LiveResearchOptions options, RedditClient reddit, RedditOptions redditOptions, ISourceGovernor? governor = null, EncryptedSessionVault? sessionVault = null) : ISocialSearch
{
    public static readonly string[] Platforms = ["facebook","threads","tiktok","youtube","reddit"];
    private readonly System.Collections.Concurrent.ConcurrentDictionary<string,SemaphoreSlim> gates=new();
    public bool CanSearch(string source) => Platforms.Contains(source) && options.Enabled;
    public async Task<SocialSearchResult> SearchAsync(string source,string question,int limit,CancellationToken ct,string sort="relevance",string timeRange="all")
    {
        if(!CanSearch(source)||limit is <1 or >20||string.IsNullOrWhiteSpace(question)||question.Length>650||!NativeSearchSpec.Supports(source,sort)||!NativeSearchSpec.SupportsTime(source,timeRange))throw new ArgumentException("Invalid search scope.");
        question=question.Trim();
        if(source=="reddit"&&redditOptions.IsConfigured)return await reddit.SearchNativePostsAsync(question,limit,ct,sort,timeRange);
        if(!File.Exists(options.BrowserScript))return new([],"NativeBrowserNotInstalled");
        var gate=gates.GetOrAdd(source,_=>new(1,1));
        await gate.WaitAsync(ct);
        try {
        // Reddit retains its own API limiter. The public browser adapters share the SQL source gate.
        SourcePermit? permit;
        try { permit = governor == null || source == "reddit" ? null : await governor.AcquireAsync(source, ct); }
        catch (SourceException e) { return new([], e.Code) { RetryAfterUtc = e.RetryAfterUtc }; }
        await using (permit)
        {
            permit?.Observe("Unavailable");
            var result = await SearchBrowserAsync(source, question, limit, ct, sort, timeRange);
            if (sessionVault != null && result.Limitation is "NativeSearchChallenge" or "NativeSearchLoginRequired" or "NativeSessionExpired" or "NativeSessionInvalid")
                await sessionVault.FreezeOnPlatformBlockAsync(source, result.Limitation, ct);
            permit?.Observe(result.Limitation switch {
                "SearchRateLimited" => "RateLimited", "NativeSearchAccessDenied" => "AccessDenied",
                "NativeSearchChallenge" => "Challenge", "NativeSearchLoginRequired" => "LoginRequired",
                "NativeSessionExpired" or "NativeSessionInvalid" or "NativeSessionHostMismatch" => "SessionInvalid",
                "NativeSearchTimeout" => "Timeout", null => "Success",
                "NativeSearchNoVisibleResults" or "NoSupportedPostUrls" => "NoResults", _ => "Unavailable"
            }, result.RetryAfterUtc);
            return result;
        }
        } finally { gate.Release(); }
    }
    private async Task<SocialSearchResult> SearchBrowserAsync(string source,string question,int limit,CancellationToken ct,string sort,string timeRange)
    {
            using var deadline=CancellationTokenSource.CreateLinkedTokenSource(ct);deadline.CancelAfter(TimeSpan.FromSeconds(50));
            var start=new ProcessStartInfo(options.NodeExecutable){UseShellExecute=false,CreateNoWindow=true,
                RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
                StandardInputEncoding=new System.Text.UTF8Encoding(false),StandardOutputEncoding=System.Text.Encoding.UTF8,
                StandardErrorEncoding=System.Text.Encoding.UTF8};
            start.ArgumentList.Add(Path.GetFullPath(options.BrowserScript));
            using var process=new Process{StartInfo=start};
            try{process.Start();}catch(System.ComponentModel.Win32Exception){return new([],"NativeBrowserNotInstalled");}
            var stdout=process.StandardOutput.ReadToEndAsync(deadline.Token);var stderr=process.StandardError.ReadToEndAsync(deadline.Token);
            var session=options.SessionPath(source);
            try{
                await process.StandardInput.WriteLineAsync(JsonSerializer.Serialize(new {source,question,limit,sort,timeRange,channel=options.BrowserChannel,
                    storageState=File.Exists(session)?session:null}));process.StandardInput.Close();
                await process.WaitForExitAsync(deadline.Token);await stderr;var output=await stdout;
                if(process.ExitCode!=0||output.Length>100000)return new([],"NativeSearchUnavailable");
                var result=JsonSerializer.Deserialize<SocialSearchResult>(output,Intelligence.Json);
                if(result==null||result.Urls==null)return new([],"NativeSearchUnavailable");
                var urls=new Dictionary<string,string>();
                foreach(var url in result.Urls.Take(20))try{urls.TryAdd(source=="facebook"?FacebookUrlInput.Parse(url).Id:SourceIds.Parse(source,url),url);}catch(ArgumentException){}
                var valid=urls.Values.Take(limit).ToArray();
                var hits=valid.Select((u,i)=>{
                    var hit=result.Hits?.FirstOrDefault(h=>h.Url==u);
                    static string? Clip(string? s,int n)=>s==null?null:s[..Math.Min(s.Length,n)];
                    var observed = hit?.NativePosition is > 0 and <= 10000 && hit.ObservationBatch is > 0 and <= 100 &&
                        (hit.PositionScope, hit.ObservationMethod) is ("visible-organic-links", "dom") or ("native-response-items", "native-response");
                    return new NativeSearchHit(u,i+1,Clip(hit?.Title,500),Clip(hit?.Snippet,1000),
                        Clip(hit?.Community,128),hit?.Score is >=0?hit.Score:null,
                        hit?.ReportedComments is >=0?hit.ReportedComments:null,
                        hit?.PublishedUtc is {} date&&date>=DateTime.UnixEpoch&&date<=DateTime.UtcNow.AddDays(1)?date:null)
                    {
                        ViewCount = hit?.ViewCount is >=0?hit.ViewCount:null,
                        NativePosition = observed ? hit!.NativePosition : null,
                        ObservationBatch = observed ? hit!.ObservationBatch : null,
                        PositionScope = observed ? hit!.PositionScope : null,
                        ObservationMethod = observed ? hit!.ObservationMethod : null
                    };
                }).ToArray();
                return new(valid,result.Limitation??(urls.Count==0&&result.Urls.Length>0?"NoSupportedPostUrls":null),hits,
                    question,NativeSearchSpec.Url(source,question,sort,timeRange),Ranking:NativeSearchSpec.Ranking(source,sort),ObservedUtc:DateTime.UtcNow,TimeRange:timeRange)
                {
                    RetryAfterUtc = result.RetryAfterUtc is {} retry && retry > DateTime.UtcNow && retry < DateTime.MaxValue.AddDays(-1) ? retry : null,
                    ContextMode = result.ContextMode is "anonymous" or "saved-session" ? result.ContextMode : null,
                    Locale = result.Locale == "vi-VN" ? result.Locale : null
                };
            }catch(OperationCanceledException){if(!process.HasExited)process.Kill(true);if(ct.IsCancellationRequested)throw;return new([],"NativeSearchTimeout");}
            catch(JsonException){return new([],"NativeSearchUnavailable");}
            finally{if(!process.HasExited)process.Kill(true);}
    }
}

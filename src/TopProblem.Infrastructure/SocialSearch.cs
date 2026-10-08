using System.Diagnostics;
using System.Text.Json;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class LiveResearchOptions
{
    public bool Enabled { get; set; } = true;
    public string NodeExecutable { get; set; } = "node";
    public string BrowserScript { get; set; } = "../../tools/native-search/search.cjs";
    public string? BrowserChannel { get; set; } = OperatingSystem.IsWindows() ? "msedge" : null;
    public string? SessionDirectory { get; set; }
}
// Every result comes from the platform's own search page (or Reddit's own API).
public sealed class SocialSearch(LiveResearchOptions options, RedditClient reddit, RedditOptions redditOptions) : ISocialSearch
{
    public static readonly string[] Platforms = ["facebook","threads","tiktok","youtube","reddit"];
    private readonly SemaphoreSlim gate=new(1,1);
    public bool CanSearch(string source) => Platforms.Contains(source) && options.Enabled;
    public async Task<SocialSearchResult> SearchAsync(string source,string question,int limit,CancellationToken ct)
    {
        if(!CanSearch(source)||limit is <1 or >2||string.IsNullOrWhiteSpace(question)||question.Length>650)throw new ArgumentException("Invalid search scope.");
        if(source=="reddit"&&redditOptions.IsConfigured)return new(await reddit.SearchPostsAsync(question,limit,ct));
        if(!File.Exists(options.BrowserScript))return new([],"NativeBrowserNotInstalled");
        await gate.WaitAsync(ct);
        try{
            using var deadline=CancellationTokenSource.CreateLinkedTokenSource(ct);deadline.CancelAfter(TimeSpan.FromSeconds(50));
            var start=new ProcessStartInfo(options.NodeExecutable){UseShellExecute=false,CreateNoWindow=true,
                RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true};
            start.ArgumentList.Add(Path.GetFullPath(options.BrowserScript));
            using var process=new Process{StartInfo=start};
            try{process.Start();}catch(System.ComponentModel.Win32Exception){return new([],"NativeBrowserNotInstalled");}
            var stdout=process.StandardOutput.ReadToEndAsync(deadline.Token);var stderr=process.StandardError.ReadToEndAsync(deadline.Token);
            var session=options.SessionDirectory==null?null:Path.Combine(options.SessionDirectory,source+".json");
            try{
                await process.StandardInput.WriteLineAsync(JsonSerializer.Serialize(new {source,question,limit,channel=options.BrowserChannel,
                    storageState=session!=null&&File.Exists(session)?session:null}));process.StandardInput.Close();
                await process.WaitForExitAsync(deadline.Token);await stderr;var output=await stdout;
                if(process.ExitCode!=0||output.Length>100000)return new([],"NativeSearchUnavailable");
                var result=JsonSerializer.Deserialize<SocialSearchResult>(output,Intelligence.Json);
                if(result==null||result.Urls==null)return new([],"NativeSearchUnavailable");
                var urls=new Dictionary<string,string>();
                foreach(var url in result.Urls.Take(20))try{urls.TryAdd(SourceIds.Parse(source,url),url);}catch(ArgumentException){}
                return new(urls.Values.Take(limit).ToArray(),result.Limitation??(urls.Count==0&&result.Urls.Length>0?"NoSupportedPostUrls":null));
            }catch(OperationCanceledException){if(!process.HasExited)process.Kill(true);if(ct.IsCancellationRequested)throw;return new([],"NativeSearchTimeout");}
            catch(JsonException){return new([],"NativeSearchUnavailable");}
            finally{if(!process.HasExited)process.Kill(true);}
        }finally{gate.Release();}
    }
}

using System.Net;
using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;
using Xunit;

namespace TopProblem.Tests;

public class NativeSourceSessionTests : IDisposable
{
    private readonly string directory=Path.Combine(Path.GetTempPath(),"problemradar-session-test-"+Guid.NewGuid().ToString("N"));
    private static object Cookie(string name,string domain,string value="fixture",double expires=-1)=>new{name,value,domain,path="/",expires,httpOnly=true,secure=true,sameSite="Lax"};
    private string Write(string source,params object[] cookies){
        Directory.CreateDirectory(directory);var file=Path.Combine(directory,source+".json");
        File.WriteAllText(file,JsonSerializer.Serialize(new{cookies,origins=Array.Empty<object>(),userAgent="FixtureBrowser/1.0"}));
        File.SetLastWriteTimeUtc(file,DateTime.UtcNow.AddSeconds(++writes));return file;
    }
    private int writes;
    public void Dispose()=>Directory.Delete(directory,true);

    [Fact] public void DefaultSessionPathMatchesWizardAndOverrideIsRespected(){
        var root=Path.GetFullPath(directory);Directory.CreateDirectory(root);
        var options=new LiveResearchOptions{BrowserScript=Path.Combine(root,"tools","native-search","search.cjs")};
        Assert.Equal(Path.Combine(root,".secrets","native-search","facebook.json"),options.SessionPath("facebook"));
        options.SessionDirectory=Path.Combine(root,"override");Assert.Equal(Path.Combine(root,"override","threads.json"),options.SessionPath("threads"));
    }
    [Fact] public void LoadsOnlySourceCookiesAndDropsExpiredValues(){
        var path=Write("facebook",Cookie("c_user",".facebook.com","123"),Cookie("xs",".facebook.com"),
            Cookie("foreign",".tiktok.com"),Cookie("suffix",".com"),Cookie("expired",".facebook.com",expires:1));
        var session=new NativeSourceSession("facebook",path);session.Refresh();
        Assert.True(session.Authenticated);Assert.Equal("123",session.Cookie("c_user"));Assert.Null(session.Cookie("expired"));
        Assert.DoesNotContain(session.Cookies.GetAllCookies().Cast<System.Net.Cookie>(),c=>c.Name is "foreign" or "suffix");
        Assert.False(session.Allows(new("https://facebook.com.evil.test/")));Assert.False(session.Allows(new("https://www.facebook.com:8443/")));
        Assert.False(session.Allows(new("http://www.facebook.com/")));Assert.False(session.Allows(new("https://user@www.facebook.com/")));
    }
    [Fact] public void ReplacingRemovingOrCorruptingSessionCannotKeepOldAccountCookies(){
        var path=Write("tiktok",Cookie("sessionid",".tiktok.com","old-account"));var session=new NativeSourceSession("tiktok",path);session.Refresh();var revision=session.Revision;
        Write("tiktok",Cookie("sessionid",".tiktok.com","new-account"));session.Refresh();
        Assert.Equal("new-account",session.Cookie("sessionid"));Assert.True(session.Revision>revision);
        File.Delete(path);session.Refresh();Assert.False(session.Authenticated);
        File.WriteAllText(path,"not json");Assert.Equal("NativeSessionInvalid",Assert.Throws<SourceException>(session.Refresh).Code);
        Assert.Equal("NativeSessionInvalid",Assert.Throws<SourceException>(session.Refresh).Code);Assert.Null(session.UserAgent);
        Write("tiktok",Cookie("sessionid",".tiktok.com","restored"));session.Refresh();Assert.Equal("restored",session.Cookie("sessionid"));
    }
    [Fact] public void ExpiredAuthenticationDoesNotSilentlyFallBackToAnonymous(){
        var path=Write("facebook",Cookie("c_user",".facebook.com","123"),Cookie("xs",".facebook.com",expires:1));
        var session=new NativeSourceSession("facebook",path);
        Assert.Equal("NativeSessionExpired",Assert.Throws<SourceException>(session.Refresh).Code);
        Assert.Equal("NativeSessionExpired",Assert.Throws<SourceException>(session.Refresh).Code);
    }
    [Fact] public void ExpiryBetweenRequestsIsDetectedEvenWithoutFileChanges(){
        var path=Write("tiktok",Cookie("sessionid",".tiktok.com"));var session=new NativeSourceSession("tiktok",path);session.Refresh();
        session.Cookies.GetCookies(new Uri("https://www.tiktok.com/"))["sessionid"]!.Expired=true;
        Assert.Equal("NativeSessionExpired",Assert.Throws<SourceException>(session.Refresh).Code);
    }
    [Fact] public async Task SessionTransportUsesBrowserIdentityAndRejectsForeignHostBeforeNetwork(){
        var path=Write("tiktok",Cookie("sessionid",".tiktok.com"));var session=new NativeSourceSession("tiktok",path);
        var handler=new CaptureHandler();using var client=new HttpClient(new NativeSessionHandler(session,handler));
        using var response=await client.GetAsync("https://www.tiktok.com/api/comment/list/?aweme_id=123");
        Assert.Equal("FixtureBrowser/1.0",handler.UserAgent);Assert.True(session.Authenticated);
        var error=await Assert.ThrowsAsync<SourceException>(()=>client.GetAsync("https://evil.test/"));
        Assert.Equal("NativeSessionHostMismatch",error.Code);Assert.Equal(1,handler.Count);
    }
    [Fact] public async Task FacebookAuthenticatedFormMatchesAccountAndBootstrapConsumesBudget(){
        var path=Write("facebook",Cookie("c_user",".facebook.com","123"),Cookie("xs",".facebook.com"));
        var session=new NativeSourceSession("facebook",path);var context=new FacebookSessionContext(session);
        var handler=new CaptureHandler("<script>[\"DTSGInitialData\",[],{\"token\":\"fixture-dtsg\"}],[\"LSD\",[],{\"token\":\"fixture-lsd\"}]</script>");
        var http=new SourceHttp(new(handler),new RecordingDelay(),30);var budget=new RequestBudget(2);
        var form=await context.FormAsync(http,budget,default);
        Assert.Equal("123",form!["__user"]);Assert.Equal("123",form["av"]);Assert.Equal("fixture-dtsg",form["fb_dtsg"]);Assert.Equal("fixture-lsd",form["lsd"]);
        await context.FormAsync(http,budget,default);Assert.Equal(1,budget.Used);
        Write("facebook",Cookie("c_user",".facebook.com","456"),Cookie("xs",".facebook.com"));
        Assert.Equal("456",(await context.FormAsync(http,budget,default))!["__user"]);Assert.Equal(2,budget.Used);
    }
    [Fact] public async Task FacebookLoginWallAndMalformedSessionAreNotAnonymousSuccess(){
        var path=Write("facebook",Cookie("c_user",".facebook.com","123"),Cookie("xs",".facebook.com"));
        var session=new NativeSourceSession("facebook",path);var context=new FacebookSessionContext(session);
        var http=new SourceHttp(new(new CaptureHandler("<h1>Login</h1>")),new RecordingDelay(),30);
        Assert.Equal("NativeSessionExpired",(await Assert.ThrowsAsync<SourceException>(()=>context.FormAsync(http,new(1),default))).Code);
        File.Delete(path);Assert.Null(await context.FormAsync(http,new(0),default));
    }
    [Fact] public async Task FacebookCollectorActuallySendsAuthenticatedFormWithinRequestBudget(){
        var path=Write("facebook",Cookie("c_user",".facebook.com","123"),Cookie("xs",".facebook.com"));
        var session=new NativeSourceSession("facebook",path);
        const string page="""{"data":{"node":{"id":"ZmVlZGJhY2s6MTIz","comment_rendering_instance_for_feed_location":{"comments":{"edges":[],"page_info":{"has_next_page":false}}}}}}""";
        var handler=new CaptureHandler("[\"DTSGInitialData\",[],{\"token\":\"fixture-dtsg\"}]",page);
        var http=new SourceHttp(new(new NativeSessionHandler(session,handler)),new RecordingDelay(),30);var budget=new RequestBudget(2);
        var source=new FacebookClient(http,new(),new(session));var result=await source.FetchAsync("123",null,budget,default);
        Assert.Equal(2,budget.Used);Assert.Contains("__user=123",handler.Form);Assert.Contains("fb_dtsg=fixture-dtsg",handler.Form);
        Assert.Single(result.Contents);Assert.Null(result.NextCursor);
    }
    [Fact] public async Task BrowserMetadataSurvivesServerValidation(){
        Directory.CreateDirectory(directory);var script=Path.Combine(directory,"fixture.cjs");
        const string payload="""{"urls":["https://www.tiktok.com/@test/video/1234567890123456"],"hits":[{"url":"https://www.tiktok.com/@test/video/1234567890123456","title":"Mất mạng","snippet":"Phản hồi","score":0,"reportedComments":123,"publishedUtc":"2025-10-09T08:53:20Z"}]}""";
        File.WriteAllText(script,"process.stdin.once('data',()=>process.stdout.write("+JsonSerializer.Serialize(payload)+"));");
        var options=new LiveResearchOptions{BrowserScript=script,SessionDirectory=directory};
        var search=new SocialSearch(options,RedditClientTests.PublicClient(new ScriptedHandler(),new()),new());
        var result=await search.SearchAsync("tiktok","FPT",3,default);Assert.Null(result.Limitation);var hit=Assert.Single(result.Hits!);
        Assert.Equal(0,hit.Score);Assert.Equal(123,hit.ReportedComments);Assert.Equal(2025,hit.PublishedUtc!.Value.Year);
        Assert.Equal("Mất mạng",hit.Title);Assert.Equal("FPT",result.Query);
    }
    [Fact] public async Task ThreadsSessionRefreshesBootstrapAndDoesNotSendLoggedOutHeader(){
        var path=Write("threads",Cookie("sessionid",".threads.com"),Cookie("csrftoken",".threads.com","fixture-csrf"));
        var session=new NativeSourceSession("threads",path);
        const string bootstrap="[\"LSD\",[],{\"token\":\"fixture-lsd\"}]";
        const string page="""{"data":{"data":{"edges":[{"node":{"thread_items":[{"post":{"pk":"100","code":"AAABk","caption":{"text":"Root"},"user":{"username":"fixture"},"text_post_app_info":{"direct_reply_count":0}}}]}}],"page_info":{"has_next_page":false}}}}""";
        var handler=new CaptureHandler(bootstrap,page);var http=new SourceHttp(new(new NativeSessionHandler(session,handler)),new RecordingDelay(),30);
        var source=new ThreadsClient(http,session.Cookies,new(),session);
        await source.FetchAsync("AAABk",null,new(2),default);
        Assert.Null(handler.LoggedOutHeader);Assert.Equal("fixture-csrf",handler.Csrf);
        Assert.Contains("BarcelonaIsLoggedInrelayprovider%22%3Atrue",handler.Form);
    }
    private sealed class CaptureHandler(params string[] bodies) : HttpMessageHandler
    {
        public int Count;public string? UserAgent,Form,LoggedOutHeader,Csrf;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct){
            UserAgent=request.Headers.UserAgent.ToString();Form=request.Content==null?null:await request.Content.ReadAsStringAsync(ct);
            LoggedOutHeader=request.Headers.TryGetValues("X-Logged-Out-Threads-Migrated-Request",out var values)?values.Single():null;
            Csrf=request.Headers.TryGetValues("X-CSRFToken",out var csrf)?csrf.Single():null;
            var body=bodies.Length==0?"{}":bodies[Math.Min(Count,bodies.Length-1)];Count++;
            return new(HttpStatusCode.OK){Content=new StringContent(body)};
        }
    }
}

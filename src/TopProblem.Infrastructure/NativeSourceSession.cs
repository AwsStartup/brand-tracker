using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Operator-owned Playwright state only. Never accept a session path or cookies from an API request.
public sealed class NativeSourceSession(string source, string path)
{
    private readonly object sync = new();
    private string? stamp;
    private string? failure;
    private bool savedAuthentication;
    public CookieContainer Cookies { get; } = new();
    public string? UserAgent { get; private set; }
    public long Revision { get; private set; }
    public bool Allows(Uri uri) => uri.Scheme=="https"&&uri.IsDefaultPort&&string.IsNullOrEmpty(uri.UserInfo)&&
        (uri.Host==source+".com"||uri.Host=="www."+source+".com"||source=="facebook"&&uri.Host=="m.facebook.com"||
         source=="threads"&&(uri.Host=="threads.net"||uri.Host=="www.threads.net"));

    public void Refresh()
    {
        lock(sync){
            var info=new FileInfo(path);
            var current=info.Exists?info.LastWriteTimeUtc.Ticks+":"+info.Length:"missing";
            if(current==stamp){
                if(failure!=null)throw new SourceException(failure);
                if(savedAuthentication&&!Authenticated)throw new SourceException("NativeSessionExpired");
                return;
            }
            stamp=current;Revision++;UserAgent=null;failure=null;savedAuthentication=false;
            foreach(Cookie c in Cookies.GetAllCookies())c.Expired=true;
            if(!info.Exists)return;
            try{
                if(info.Length>1_000_000)throw new JsonException();
                using var doc=JsonDocument.Parse(File.ReadAllText(path));
                var rows=doc.RootElement.GetProperty("cookies");
                if(rows.ValueKind!=JsonValueKind.Array||rows.GetArrayLength()>1000)throw new JsonException();
                if(doc.RootElement.TryGetProperty("userAgent",out var ua)&&ua.ValueKind==JsonValueKind.String&&
                    ua.GetString() is {Length:>0 and <=1024} value&&!value.Any(char.IsControl))UserAgent=value;
                foreach(var row in rows.EnumerateArray()){
                    var domain=row.GetProperty("domain").GetString()??"";
                    // Never import broad suffixes, sibling services or cookies belonging to another platform.
                    if(!Allows(new Uri("https://"+domain.TrimStart('.')+"/")))continue;
                    var name=row.GetProperty("name").GetString()!;var cookieValue=row.GetProperty("value").GetString()!;
                    savedAuthentication|=source switch {"facebook"=>name is "c_user" or "xs","threads"=>name=="sessionid","tiktok"=>name is "sessionid" or "sessionid_ss",_=>false};
                    var cookiePath=row.GetProperty("path").GetString()??"/";
                    if(!cookiePath.StartsWith('/'))throw new JsonException();
                    var cookie=new Cookie(name,cookieValue,cookiePath,domain){Secure=true,HttpOnly=row.TryGetProperty("httpOnly",out var h)&&h.ValueKind==JsonValueKind.True};
                    if(row.TryGetProperty("expires",out var expires)&&expires.TryGetDouble(out var unix)&&unix>0){
                        if(unix<=DateTimeOffset.UtcNow.ToUnixTimeSeconds())continue;
                        if(unix>253402300799)throw new JsonException();
                        cookie.Expires=DateTimeOffset.FromUnixTimeSeconds((long)unix).UtcDateTime;
                    }
                    Cookies.Add(cookie);
                }
                if(savedAuthentication&&!Authenticated){failure="NativeSessionExpired";throw new SourceException(failure);}
            }catch(Exception e) when(e is JsonException or IOException or UnauthorizedAccessException or CookieException or UriFormatException or InvalidOperationException or KeyNotFoundException or ArgumentException){
                foreach(Cookie c in Cookies.GetAllCookies())c.Expired=true;
                UserAgent=null;failure="NativeSessionInvalid";throw new SourceException(failure);
            }
        }
    }

    public string? Cookie(string name)=>Cookies.GetCookies(new Uri("https://www."+source+".com/"))[name]?.Value;
    public bool Authenticated => source switch {
        "facebook"=>!string.IsNullOrWhiteSpace(Cookie("c_user"))&&!string.IsNullOrWhiteSpace(Cookie("xs")),
        "threads"=>!string.IsNullOrWhiteSpace(Cookie("sessionid")),
        "tiktok"=>!string.IsNullOrWhiteSpace(Cookie("sessionid"))||!string.IsNullOrWhiteSpace(Cookie("sessionid_ss")),
        _=>false
    };
}

public sealed class NativeSessionHandler(NativeSourceSession session, HttpMessageHandler inner) : DelegatingHandler(inner)
{
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken token)
    {
        if(request.RequestUri==null||!session.Allows(request.RequestUri))throw new SourceException("NativeSessionHostMismatch");
        session.Refresh();
        if(session.UserAgent is {} agent){request.Headers.UserAgent.Clear();request.Headers.TryAddWithoutValidation("User-Agent",agent);}
        return base.SendAsync(request,token);
    }
}

// Facebook's authenticated form must agree with its cookies; sending __user=0 with a login session is invalid.
public sealed class FacebookSessionContext(NativeSourceSession session)
{
    private readonly SemaphoreSlim gate=new(1,1);
    private long revision=-1;
    private DateTime expires;
    private string? dtsg,lsd,user;
    public async Task<Dictionary<string,string>?> FormAsync(SourceHttp http,RequestBudget budget,CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        try{
            session.Refresh();if(!session.Authenticated)return null;
            if(revision!=session.Revision||expires<=DateTime.UtcNow){
                var html=await http.SendAsync(()=>new(HttpMethod.Get,"https://www.facebook.com/"),budget,ct);
                static string? Token(string html,string name){
                    var match=Regex.Match(html,"\""+name+"\",\\[\\],\\{\"token\":\"([^\"]{1,4096})\"",RegexOptions.CultureInvariant,TimeSpan.FromSeconds(1));
                    if(!match.Success)return null;
                    try{return JsonSerializer.Deserialize<string>("\""+match.Groups[1].Value+"\"");}catch(JsonException){return null;}
                }
                dtsg=Token(html,"DTSGInitialData");lsd=Token(html,"LSD");user=session.Cookie("c_user");
                if(dtsg==null||user==null||!Regex.IsMatch(user,"^[0-9]{1,30}$"))throw new SourceException("NativeSessionExpired");
                revision=session.Revision;expires=DateTime.UtcNow.AddMinutes(5);
            }
            var form=new Dictionary<string,string>{["av"]=user!,["__user"]=user!,["fb_dtsg"]=dtsg!};
            if(lsd!=null)form["lsd"]=lsd;
            return form;
        }finally{gate.Release();}
    }
}

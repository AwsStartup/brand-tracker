using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Enrich the first page without sacrificing comments if a public post page is unavailable.
// The same request budget bounds both metadata and comment collection.
public sealed class PostDetailsSource(IConversationSource inner, SourceHttp http, int retentionHours = 24) : IConversationSource
{
    public string Name=>inner.Name;
    public Task<SourcePage> FetchAsync(string postId,string? cursor,RequestBudget budget,CancellationToken token) => FetchWithUrlAsync(postId,cursor,null,budget,token);
    public async Task<SourcePage> FetchWithUrlAsync(string postId,string? cursor,string? sourceUrl,RequestBudget budget,CancellationToken token)
    {
        var url=Name=="facebook"?$"https://www.facebook.com/{postId}":$"https://www.tiktok.com/@_/video/{postId}";
        if(Name=="facebook" && sourceUrl!=null){
            var input=FacebookUrlInput.Parse(sourceUrl);
            if(!input.NeedsResolution && input.Id!=postId)throw new SourceException("CrossThreadPayload");
            url=input.Url;
        }
        if(Name=="tiktok" && sourceUrl!=null){
            if(SourceIds.Parse("tiktok",sourceUrl)!=postId)throw new SourceException("CrossThreadPayload");
            url=new Uri(sourceUrl).GetLeftPart(UriPartial.Path);
        }
        SourcePage page;
        try { page=await inner.FetchAsync(postId,cursor,budget,token); }
        catch(SourceException e) when(cursor==null && e.Code is "FacebookPostUnavailable" or "FacebookQueryFailed" or
            "FacebookLayoutChanged" or "TikTokCommentsUnavailable" or "TikTokLayoutChanged")
        {
            var now=DateTime.UtcNow;
            var key=SourceIds.PostKey(Name,postId);
            var postOnly=new Content{Id=key,PostId=key,ExternalId=(Name=="facebook"?"t3_":"v_")+postId,Kind="Post",Source=Name,
                Permalink=url,RetrievedUtc=now,SourceObservedUtc=now,ExpiresUtc=now.AddHours(retentionHours)};
            Engagement.Capture(postOnly,default,contentStatus:"OriginalTextUnavailable");
            if(await TryEnrichAsync(postOnly,postId,url,budget,token))return new([postOnly],null,"PostMetadataOnly");
            throw;
        }
        var post=cursor==null?page.Contents.FirstOrDefault(c=>c.Kind=="Post"):null;
        if(Name=="facebook"){
            if(post!=null)post.Permalink=url;
            var group=Regex.Match(new Uri(url).AbsolutePath,@"^/groups/([A-Za-z0-9_.-]+)/");
            if(group.Success && group.Groups[1].Value.Length<=128)
                foreach(var content in page.Contents)content.Community=group.Groups[1].Value;
            foreach(var comment in page.Contents.Where(c=>c.Kind=="Comment"))comment.Permalink=url+"?comment_id="+Uri.EscapeDataString(comment.ExternalId[3..]);
        }
        if(post==null || (post.Body!=null && post.CreatedUtc.HasValue))return page;
        await TryEnrichAsync(post,postId,url,budget,token);
        return page;
    }

    private async Task<bool> TryEnrichAsync(Content post,string postId,string url,RequestBudget budget,CancellationToken token)
    {
        try{
            var html=await http.SendAsync(()=>new(HttpMethod.Get,url),budget,token);
            return Enrich(post,postId,html);
        }catch(OperationCanceledException) when(!token.IsCancellationRequested){}
        catch(Exception e) when(e is SourceException or HttpRequestException or JsonException or BudgetExceededException or RegexMatchTimeoutException){}
        return false;
    }
    public static bool Enrich(Content post,string postId,string html)
    {
        foreach(Match match in Regex.Matches(html,@"<script\b[^>]*>(?<json>[\s\S]*?)</script\s*>",RegexOptions.IgnoreCase,TimeSpan.FromSeconds(2))){
            var json=match.Groups["json"].Value.Trim();if(!json.StartsWith('{'))continue;
            JsonDocument doc;try{doc=JsonDocument.Parse(json);}catch(JsonException){continue;}
            using(doc){
                foreach(var item in Objects(doc.RootElement)){
                    if(post.Source=="facebook"){
                        var fields=FacebookPostData.Read(item,postId);if(fields==null)continue;
                        post.Body=fields.Body;post.Title=fields.Body[..Math.Min(1000,fields.Body.Length)];
                        if(fields.Author?.Length<=128)post.Author=fields.Author;
                        if(fields.Created is >=0 and <=253402300799)post.CreatedUtc=DateTimeOffset.FromUnixTimeSeconds(fields.Created.Value).UtcDateTime;
                        Engagement.Capture(post,fields.Feedback,fields.AuthorName);
                        var engagement=Engagement.From(post);var reactions=engagement?.Metrics.GetValueOrDefault("reactions")?.Count;var comments=engagement?.Metrics.GetValueOrDefault("comments")?.Count;
                        if(reactions is >=0 and <=int.MaxValue)post.Score=(int)reactions;
                        if(comments is >=0 and <=int.MaxValue)post.ReportedComments=(int)comments;
                        post.ContentHash=RedditParser.Hash(post.Title,post.Body,post.ParentId,post.Author,post.Availability);SignalFilter.Apply(post);return true;
                    }
                    var id=Engagement.At(item,post.Source=="facebook"?"post_id":"id");
                    if((Engagement.Text(id)??(id.ValueKind==JsonValueKind.Number?id.GetRawText():null))!=postId)continue;
                    var text=Engagement.Text(post.Source=="facebook"?Engagement.At(item,"message","text"):Engagement.At(item,"desc"));
                    if(string.IsNullOrWhiteSpace(text))continue;
                    post.Body=text;post.Title=text[..Math.Min(1000,text.Length)];
                    var author=Engagement.Text(Engagement.At(item,"author","uniqueId"));
                    var display=Engagement.Text(Engagement.At(item,"author","nickname"));
                    if(author!=null&&author.Length<=128)post.Author=author;
                    var timestamp=Engagement.Value(Engagement.At(item,post.Source=="tiktok"?"createTime":"creation_time")).Count;
                    if(timestamp is >=0 and <=253402300799)post.CreatedUtc=DateTimeOffset.FromUnixTimeSeconds(timestamp.Value).UtcDateTime;
                    Engagement.Capture(post,item,display);
                    var e=Engagement.From(post);var likes=e?.Metrics.GetValueOrDefault(post.Source=="facebook"?"reactions":"likes")?.Count;
                    if(likes is >=0 and <=int.MaxValue)post.Score=(int)likes;
                    var count=e?.Metrics.GetValueOrDefault("comments")?.Count;if(count is >=0 and <=int.MaxValue)post.ReportedComments=(int)count;
                    post.ContentHash=RedditParser.Hash(post.Title,post.Body,post.ParentId,post.Author,post.Availability);SignalFilter.Apply(post);
                    return true;
                }
            }
        }
        return post.Source=="facebook" && FacebookPageMetadata.ApplyTitle(post,postId,html);
    }
    private static IEnumerable<JsonElement> Objects(JsonElement root)
    {
        var stack=new Stack<JsonElement>();stack.Push(root);var visited=0;
        while(stack.Count>0&&visited++<100000){var e=stack.Pop();if(e.ValueKind==JsonValueKind.Object){yield return e;foreach(var p in e.EnumerateObject())stack.Push(p.Value);}else if(e.ValueKind==JsonValueKind.Array)foreach(var c in e.EnumerateArray())stack.Push(c);}
    }
}

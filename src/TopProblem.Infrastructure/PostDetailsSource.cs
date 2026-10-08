using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Enrich the first page without sacrificing comments if a public post page is unavailable.
// The same request budget bounds both metadata and comment collection.
public sealed class PostDetailsSource(IConversationSource inner, SourceHttp http) : IConversationSource
{
    public string Name=>inner.Name;
    public async Task<SourcePage> FetchAsync(string postId,string? cursor,RequestBudget budget,CancellationToken token)
    {
        var page=await inner.FetchAsync(postId,cursor,budget,token);
        var post=cursor==null?page.Contents.FirstOrDefault(c=>c.Kind=="Post"):null;
        if(post==null || Name=="facebook" && post.Body!=null)return page;
        try{
            var url=Name=="facebook"?$"https://www.facebook.com/{postId}":$"https://www.tiktok.com/@_/video/{postId}";
            var html=await http.SendAsync(()=>new(HttpMethod.Get,url),budget,token);
            Enrich(post,postId,html);
        }catch(OperationCanceledException) when(!token.IsCancellationRequested){}
        catch(Exception e) when(e is SourceException or HttpRequestException or JsonException or BudgetExceededException or RegexMatchTimeoutException){}
        return page;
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
                    if(text==null)continue;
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
        return false;
    }
    private static IEnumerable<JsonElement> Objects(JsonElement root)
    {
        var stack=new Stack<JsonElement>();stack.Push(root);var visited=0;
        while(stack.Count>0&&visited++<100000){var e=stack.Pop();if(e.ValueKind==JsonValueKind.Object){yield return e;foreach(var p in e.EnumerateObject())stack.Push(p.Value);}else if(e.ValueKind==JsonValueKind.Array)foreach(var c in e.EnumerateArray())stack.Push(c);}
    }
}

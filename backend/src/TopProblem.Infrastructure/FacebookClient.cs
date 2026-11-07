using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record FacebookPageTask(string? CommentId = null, string? After = null, string? ExpansionToken = null);
public sealed record FacebookCursor(int Version, string PostId, FacebookPageTask[] Pending, string[] Expanded,
    string[] PageHashes, bool Incomplete = false);

// Public GraphQL protocol adapted from mohdtalal3/facebook_post_comment_scraper (MIT).
// See third-party/facebook_post_comment_scraper. Optional operator session; no proxy rotation.
public sealed class FacebookClient(SourceHttp http, ConversationSourceOptions options, FacebookSessionContext? session=null) : IConversationSource
{
    public string Name => "facebook";
    private static bool Numeric(string? s) => s != null && Regex.IsMatch(s, "^[1-9][0-9]{0,24}$");
    private static string Encode(string s) => Convert.ToBase64String(Encoding.UTF8.GetBytes(s));
    private static JsonElement Child(JsonElement e, string key) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(key, out var v) ? v : default;
    private static string? Text(JsonElement e, string key) => Child(e,key) is { ValueKind: JsonValueKind.String } v ? v.GetString() : null;
    private static int? Count(JsonElement e, string key) => Child(e,key) is { ValueKind: JsonValueKind.Number } v && v.TryGetInt32(out var n) ? n : null;

    private static bool OptionalGroupError(JsonElement error, bool reply)
    {
        // Public group responses can fail this unused group UI flag while returning valid comments.
        // Allow only the observed leaf path; body, identity, reactions and pagination errors remain fatal.
        var path = Child(error, "path");
        if (Text(error, "severity") != "ERROR" || Text(error, "message")?.Contains("field_exception", StringComparison.Ordinal) != true || path.ValueKind != JsonValueKind.Array) return false;
        string?[] expected = reply
            ? ["node", "replies_connection", "edges", null, "node", "feedback", "associated_group", "feature_intervention"]
            : ["node", "comment_rendering_instance_for_feed_location", "comments", "edges", null, "node", "feedback", "associated_group", "feature_intervention"];
        if (path.GetArrayLength() != expected.Length) return false;
        for (var i = 0; i < expected.Length; i++)
            if (expected[i] == null ? path[i].ValueKind != JsonValueKind.Number || !path[i].TryGetInt32(out var index) || index < 0 : path[i].ValueKind != JsonValueKind.String || path[i].GetString() != expected[i]) return false;
        return true;
    }

    public async Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken ct)
    {
        if (!options.FacebookEnabled) throw new SourceException("SourceDisabled");
        if (!Numeric(postId)) throw new ArgumentException("Facebook requires a numeric post ID.");
        FacebookCursor? state;
        try { state=cursor==null?new(1,postId,[new()],[],[]):JsonSerializer.Deserialize<FacebookCursor>(cursor); }
        catch(JsonException){throw new SourceException("InvalidSourceCursor");}
        if(state==null || state.Version!=1 || state.PostId!=postId || state.Pending is not {Length: >0 and <=10000} ||
            state.Expanded==null || state.Expanded.Length>10000 || state.PageHashes==null || state.PageHashes.Length>10000 ||
            state.Pending.Any(t=>t==null || t.CommentId!=null&&!Numeric(t.CommentId) || t.After?.Length>8192 || t.ExpansionToken?.Length>8192))
            throw new SourceException("InvalidSourceCursor");
        var task=state.Pending[0]; var feedback=Encode("feedback:"+postId+(task.CommentId==null?"":"_"+task.CommentId));
        var variables=new Dictionary<string,object?> {
            ["feedLocation"]="POST_PERMALINK_DIALOG",["focusCommentID"]=null,["scale"]=2,["useDefaultActor"]=false,["id"]=feedback,
            ["__relay_internal__pv__CometUFICommentAutoTranslationTyperelayprovider"]="AUTO_TRANSLATE",
            ["__relay_internal__pv__CometUFICommentAvatarStickerAnimatedImagerelayprovider"]=false,
            ["__relay_internal__pv__CometUFICommentActionLinksRewriteEnabledrelayprovider"]=true,
            ["__relay_internal__pv__IsWorkUserrelayprovider"]=false
        };
        if(task.CommentId==null){variables["commentsAfterCount"]=20;variables["commentsAfterCursor"]=task.After;
            variables["commentsBeforeCount"]=null;variables["commentsBeforeCursor"]=null;variables["commentsIntentToken"]=null;}
        else {variables["clientKey"]=null;variables["expansionToken"]=task.ExpansionToken;}
        var queryName=task.CommentId==null?"CommentsListComponentsPaginationQuery":"Depth1CommentsListPaginationQuery";
        var form=new Dictionary<string,string>{["av"]="0",["__user"]="0",["__a"]="1",["fb_dtsg"]="",
            ["fb_api_caller_class"]="RelayModern",["server_timestamps"]="true",["fb_api_req_friendly_name"]=queryName,
            ["doc_id"]=task.CommentId==null?"27806180149070312":"26570577339199586",["variables"]=JsonSerializer.Serialize(variables)};
        if(session!=null&&await session.FormAsync(http,budget,ct) is {} authenticated)
            foreach(var pair in authenticated)form[pair.Key]=pair.Value;
        var body=await http.SendAsync(()=>{
            var request=new HttpRequestMessage(HttpMethod.Post,"https://www.facebook.com/api/graphql/"){Content=new FormUrlEncodedContent(form)};
            request.Headers.Add("Origin","https://www.facebook.com");request.Headers.Add("X-FB-Friendly-Name",queryName);return request;
        },budget,ct);
        var raw=body.TrimStart();if(raw.StartsWith("for (;;);",StringComparison.Ordinal))raw=raw[9..].TrimStart();
        // Read complete JSON documents per line; reject all but the specifically verified unused group UI error.
        using var doc=JsonDocument.Parse(raw.Split('\n',StringSplitOptions.RemoveEmptyEntries)[0]);
        var errors=Child(doc.RootElement,"errors");
        if(errors.ValueKind is not (JsonValueKind.Undefined or JsonValueKind.Null) && (errors.ValueKind!=JsonValueKind.Array||errors.EnumerateArray().Any(e=>!OptionalGroupError(e,task.CommentId!=null))))
            throw new SourceException("FacebookQueryFailed");
        var node=Child(Child(doc.RootElement,"data"),"node");
        if(Text(node,"id")!=feedback)throw new SourceException("FacebookPostUnavailable");
        var connection=task.CommentId==null?Child(Child(node,"comment_rendering_instance_for_feed_location"),"comments"):Child(node,"replies_connection");
        var edges=Child(connection,"edges");if(edges.ValueKind!=JsonValueKind.Array)throw new SourceException("FacebookLayoutChanged");
        var key=SourceIds.PostKey(Name,postId);var now=DateTime.UtcNow;var rows=new List<Content>();
        if(cursor==null)rows.Add(new(){Id=key,ExternalId="t3_"+postId,PostId=key,Source=Name,Kind="Post",
            Title="Bài viết Facebook "+postId+" · chưa có nội dung gốc",Permalink="https://www.facebook.com/"+postId,
            RetrievedUtc=now,SourceObservedUtc=now,ExpiresUtc=now.AddHours(options.RetentionHours),
            RawJson="{\"originalPostContextAvailable\":false}"});
        if(cursor==null)Engagement.Capture(rows[0], node, contentStatus: "OriginalTextUnavailable");
        var pending=state.Pending.Skip(1).ToList();var expanded=state.Expanded.ToHashSet(StringComparer.Ordinal);
        if(task.CommentId!=null)expanded.Add(task.CommentId);
        var incomplete=state.Incomplete;var ids=new List<string>();
        foreach(var edge in edges.EnumerateArray()){
            var comment=Child(edge,"node");var id=Text(comment,"legacy_fbid");
            if(!Numeric(id))throw new SourceException("UnexpectedSourceId");
            var f=Child(comment,"feedback");
            if(Text(f,"id")!=Encode("feedback:"+postId+"_"+id))throw new SourceException("CrossThreadPayload");
            ids.Add(id!);string? parent=task.CommentId==null?key:"facebook:t1_"+task.CommentId;
            var parentNode=Text(Child(comment,"comment_direct_parent"),"id");
            if(parentNode!=null){
                string decoded;try{decoded=Encoding.UTF8.GetString(Convert.FromBase64String(parentNode));}catch(FormatException){throw new SourceException("CrossThreadPayload");}
                var prefix="comment:"+postId+"_";
                if(!decoded.StartsWith(prefix,StringComparison.Ordinal)||!Numeric(decoded[prefix.Length..])||decoded[prefix.Length..]==id)throw new SourceException("CrossThreadPayload");
                parent="facebook:t1_"+decoded[prefix.Length..];
            }
            var reaction=Text(Child(f,"reactors"),"count_reduced");
            int? score=reaction!=null&&Regex.IsMatch(reaction,"^[0-9]+$")&&int.TryParse(reaction,CultureInfo.InvariantCulture,out var exact)?exact:null;
            DateTime? created=null;var timestamp=Child(comment,"created_time");
            if(timestamp.ValueKind==JsonValueKind.Number&&timestamp.TryGetInt64(out var seconds)&&seconds>=0&&seconds<=253402300799)created=DateTimeOffset.FromUnixTimeSeconds(seconds).UtcDateTime;
            rows.Add(new(){Id="facebook:t1_"+id,ExternalId="t1_"+id,PostId=key,ParentId=parent,Source=Name,Kind="Comment",
                Author=Text(Child(comment,"author"),"name"),Body=Text(Child(comment,"body"),"text"),Score=score,CreatedUtc=created,
                Permalink=$"https://www.facebook.com/{postId}?comment_id={id}",RetrievedUtc=now,SourceObservedUtc=now,
                ExpiresUtc=now.AddHours(options.RetentionHours),RawJson=JsonSerializer.Serialize(new {reactionsDisplay=reaction,publicSource=true})});
            Engagement.Capture(rows[^1], comment, Text(Child(comment,"author"),"name"));
            // Exact counts can exist even when the visible label is abbreviated (e.g. 1.2K).
            FacebookCommentContext.SetRankingMetrics(rows[^1]);
            if(cursor==null && rows[0].Body==null)FacebookCommentContext.EnrichPost(rows[0],comment,postId);
            var replies=Count(Child(f,"replies_fields"),"total_count")??Count(Child(f,"replies_fields"),"count");
            var expansion=Text(Child(f,"expansion_info"),"expansion_token");
            if(replies>0&&!expanded.Contains(id!)&&pending.All(t=>t.CommentId!=id)){
                if(!string.IsNullOrWhiteSpace(expansion)&&expansion.Length<=8192)pending.Add(new(id,null,expansion));else incomplete=true;
            }
        }
        var hash=RedditParser.Hash(task.CommentId??postId,string.Join(',',ids));
        if(task.After!=null&&state.PageHashes.Contains(hash))throw new SourceException("FacebookCursorStalled");
        var page=Child(connection,"page_info");var more=Child(page,"has_next_page");var after=Text(page,"end_cursor");
        if(more.ValueKind==JsonValueKind.True){
            if(task.CommentId==null && !string.IsNullOrWhiteSpace(after) && after.Length<=8192 && after!=task.After && ids.Count>0)pending.Insert(0,task with{After=after});
            else incomplete=true; // Reply continuation is not verified by the upstream protocol; never claim it is complete.
        }else if(more.ValueKind!=JsonValueKind.False)incomplete=true;
        if(pending.Count+expanded.Count>10000)throw new SourceException("FacebookTreeTooLarge");
        var next=pending.Count==0?null:JsonSerializer.Serialize(new FacebookCursor(1,postId,pending.ToArray(),expanded.ToArray(),state.PageHashes.Append(hash).TakeLast(10000).ToArray(),incomplete));
        foreach(var content in rows){
            FacebookCommentContext.SetRankingMetrics(content);
            if(content.Author?.Length>128)content.Author=content.Author[..128];
            content.ContentHash=RedditParser.Hash(content.Title,content.Body,content.ParentId,content.Author,content.Availability);
            SignalFilter.Apply(content);
        }
        return new(rows.DistinctBy(c=>c.Id).ToArray(),next,next==null?(incomplete?"FacebookRepliesUnverified":"FacebookPublicCoverageLimited"):null);
    }
}

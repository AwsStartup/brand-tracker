using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace TopProblem.Core;

public sealed record EngagementValue(long? Count = null, string? Display = null);
public sealed record ReactionValue(string Type, EngagementValue Value);
public sealed record EngagementInfo(DateTime ObservedUtc, Dictionary<string, EngagementValue> Metrics,
    ReactionValue[] Reactions, string? AuthorName = null, bool? CreatorHeart = null, string? ContentStatus = null, DateTime? OriginalTextObservedUtc = null);

// Public interaction data lives beside existing source metadata in RawJson, and follows its purge lifecycle.
// Exact counts and abbreviated source text are deliberately separate. Missing is never zero.
public static class Engagement
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public static JsonElement At(JsonElement value, params string[] path)
    {
        foreach (var key in path) if (value.ValueKind != JsonValueKind.Object || !value.TryGetProperty(key, out value)) return default;
        return value;
    }
    public static string? Text(JsonElement value) => value.ValueKind == JsonValueKind.String ? value.GetString() : null;
    public static EngagementValue Value(JsonElement value)
    {
        if(value.ValueKind==JsonValueKind.Number && value.TryGetInt64(out var n) && n>=0) return new(n);
        var text=Text(value);
        if(text==null)return new();
        // Only bare digits are exact: do not reinterpret locale-specific punctuation or K/M abbreviations.
        return text.Length>0 && text.All(char.IsAsciiDigit) && long.TryParse(text,out n) ? new(n,text) : new(null,text);
    }
    public static EngagementInfo? From(Content c)
    {
        if(c.Availability!="Available" || c.ExpiresUtc<=DateTime.UtcNow)return null;
        try{
            using var doc=JsonDocument.Parse(c.RawJson??"{}");
            var e=At(doc.RootElement,"engagement");
            if(e.ValueKind==JsonValueKind.Object)return e.Deserialize<EngagementInfo>(Json);
            var metrics=new Dictionary<string,EngagementValue>();
            if(c.Score is {} score)metrics[c.Source=="facebook"?"reactions":c.Source is "youtube" or "tiktok" or "threads"?"likes":"score"]=new(score);
            if(c.ReportedComments is {} count)metrics[c.Kind=="Post"?"comments":"replies"]=new(count);
            var display=Text(At(doc.RootElement,"reactionsDisplay"));
            if(display!=null)metrics["reactions"]=new(c.Score,display);
            var yt=At(doc.RootElement,"likes"); if(yt.ValueKind==JsonValueKind.Undefined)yt=At(doc.RootElement,"Likes");
            if(c.Source=="youtube"&&Text(yt)!=null)metrics["likes"]=new(c.Score,Text(yt));
            return new(c.SourceObservedUtc??c.RetrievedUtc,metrics,[],ContentStatus:c.Kind=="Post"&&c.Body==null?"OriginalTextUnavailable":null);
        }catch(JsonException){return new(c.SourceObservedUtc??c.RetrievedUtc,[],[],ContentStatus:"MetadataUnavailable");}
    }
    public static void Capture(Content c,JsonElement data, string? authorName=null, bool? creatorHeart=null, string? contentStatus=null)
    {
        if(c.Availability!="Available"){c.RawJson=null;return;}
        var metrics=new Dictionary<string,EngagementValue>(); var reactions=new List<ReactionValue>();
        void Add(string key,params string[] path){var value=Value(At(data,path));if(value.Count!=null||value.Display!=null)metrics[key]=value;}
        if(c.Score is {} score)metrics[c.Source=="facebook"?"reactions":c.Source is "youtube" or "tiktok" or "threads"?"likes":"score"]=new(score);
        if(c.ReportedComments is {} count)metrics[c.Kind=="Post"?"comments":"replies"]=new(count);
        switch(c.Source){
            case "reddit": case "reddit-archive":
                Add("upvotes","ups");Add("downvotes","downs");Add("crossposts","num_crossposts");Add("awards","total_awards_received");
                var ratio=At(data,"upvote_ratio");if(ratio.ValueKind==JsonValueKind.Number&&ratio.TryGetDouble(out var r)&&r>=0&&r<=1)metrics["upvoteRatio"]=new(null,(r*100).ToString("0.#",CultureInfo.InvariantCulture)+"%");
                break;
            case "tiktok":
                Add("likes","digg_count");Add("replies","reply_comment_total");
                var stats=At(data,"stats");if(stats.ValueKind==JsonValueKind.Object){
                    foreach(var (key,field) in new[]{("likes","diggCount"),("comments","commentCount"),("shares","shareCount"),("views","playCount"),("bookmarks","collectCount")}){
                        var value=Value(At(stats,field));if(value.Count!=null||value.Display!=null)metrics[key]=value;
                    }
                }
                break;
            case "threads":
                if(At(data,"like_and_view_counts_disabled").ValueKind==JsonValueKind.True){metrics.Remove("likes");}
                else{Add("likes","like_count");Add("views","view_count");}
                Add("reposts","text_post_app_info","repost_count");Add("quotes","text_post_app_info","quote_count");
                Add("shares","share_count");break;
            case "facebook":
                var feedback=At(data,"feedback");if(feedback.ValueKind!=JsonValueKind.Object)feedback=data;
                foreach(var (key,paths) in new[]{("reactions",new[]{"reaction_count","count"}),("shares",new[]{"share_count","count"}),("comments",new[]{"comment_count","total_count"})}){
                    var v=Value(At(feedback,paths));if(v.Count==null&&v.Display==null)v=Value(At(feedback,paths[0]));
                    var display=Text(At(feedback,key=="reactions"?"i18n_reaction_count":key=="shares"?"i18n_share_count":"i18n_comment_count"));
                    if(v.Count!=null||v.Display!=null||display!=null)metrics[key]=new(v.Count,display??v.Display);
                }
                var total=Value(At(feedback,"reactors","count"));var reduced=Text(At(feedback,"reactors","count_reduced"));
                if(total.Count!=null||reduced!=null)metrics["reactions"]=new(total.Count??metrics.GetValueOrDefault("reactions")?.Count,reduced);
                var reply=Value(At(feedback,"replies_fields","total_count"));if(reply.Count==null)reply=Value(At(feedback,"replies_fields","count"));if(reply.Count!=null)metrics["replies"]=reply;
                var edges=At(feedback,"top_reactions","edges");
                if(edges.ValueKind==JsonValueKind.Array)foreach(var edge in edges.EnumerateArray()){
                    var type=Text(At(edge,"node","localized_name"))??Text(At(edge,"node","name"))??Text(At(edge,"node","reaction_type"))??Text(At(edge,"node","id"));
                    var value=Value(At(edge,"reaction_count"));var display=Text(At(edge,"i18n_reaction_count"));if(type!=null)reactions.Add(new(type,new(value.Count,display??value.Display)));
                }
                break;
            case "youtube":
                Add("views","viewCount");Add("likes","likeCount");Add("comments","commentCount");
                var votes=At(data,"toolbar","likeCountNotliked");if(votes.ValueKind==JsonValueKind.Undefined)votes=At(data,"likes");
                if(Text(votes)!=null)metrics["likes"]=new(c.Score,Text(votes));
                break;
        }
        JsonObject root;try{root=JsonNode.Parse(c.RawJson??"{}") as JsonObject??new();}catch(JsonException){root=new();}
        root["engagement"]=JsonSerializer.SerializeToNode(new EngagementInfo(c.SourceObservedUtc??c.RetrievedUtc,metrics,reactions.ToArray(),authorName,creatorHeart,contentStatus),Json);
        // Keep source count structures to allow remapping without re-crawling. Never store session tokens/whole response trees.
        var fields=new JsonObject();
        if(data.ValueKind==JsonValueKind.Object)foreach(var p in data.EnumerateObject())
            if(p.Name.Contains("count",StringComparison.OrdinalIgnoreCase)||p.Name is "stats" or "ups" or "downs" or "score" or "upvote_ratio" or "all_awardings") fields[p.Name]=JsonNode.Parse(p.Value.GetRawText());
        if(c.Source=="facebook"){
            var f=At(data,"feedback");if(f.ValueKind!=JsonValueKind.Object)f=data;
            foreach(var key in new[]{"reactors","top_reactions","reaction_count","share_count","comment_count","replies_fields"}){
                var v=At(f,key);if(v.ValueKind!=JsonValueKind.Undefined)fields[key]=JsonNode.Parse(v.GetRawText());
            }
        }
        root["sourceMetrics"]=fields;c.RawJson=root.ToJsonString(Json);
    }
}

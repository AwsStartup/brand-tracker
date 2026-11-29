using System.Text.Json;
using System.Text.Json.Nodes;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class ContentPreservation
{
    // Preserve text only for an explicitly incomplete public post observation. Never resurrect a tombstone,
    // extend the previous text's expiry, or copy old interaction counts into a new observation.
    public static void Apply(Content? previous,Content incoming)
    {
        var now=DateTime.UtcNow;
        if(previous==null||previous.Id!=incoming.Id||previous.Source!=incoming.Source||previous.Kind!="Post"||incoming.Kind!="Post"||
            incoming.Source is not ("facebook" or "tiktok" or "youtube")||previous.Availability!="Available"||incoming.Availability!="Available"||previous.ExpiresUtc<=now||
            previous.Body==null||incoming.Body!=null||Engagement.From(incoming)?.ContentStatus!="OriginalTextUnavailable")return;
        incoming.Body=previous.Body;incoming.Title=previous.Title;incoming.Author??=previous.Author;incoming.CreatedUtc??=previous.CreatedUtc;
        incoming.ExpiresUtc=incoming.ExpiresUtc<previous.ExpiresUtc?incoming.ExpiresUtc:previous.ExpiresUtc;
        var root=JsonNode.Parse(incoming.RawJson??"{}")!.AsObject();
        if(root["engagement"]==null)root["engagement"]=JsonSerializer.SerializeToNode(Engagement.From(incoming),new JsonSerializerOptions(JsonSerializerDefaults.Web));
        var data=root["engagement"]!.AsObject();data["contentStatus"]="OriginalTextRetained";
        DateTime observed=previous.SourceObservedUtc??previous.RetrievedUtc;
        try{
            var old=JsonNode.Parse(previous.RawJson??"{}");
            if(old?["engagement"]?["originalTextObservedUtc"]?.GetValue<DateTime>() is {} original)observed=original;
        }catch(JsonException){}catch(InvalidOperationException){}
        data["originalTextObservedUtc"]=JsonSerializer.SerializeToNode(observed);
        incoming.RawJson=root.ToJsonString();
        incoming.ContentHash=RedditParser.Hash(incoming.Title,incoming.Body,incoming.ParentId,incoming.Author,incoming.Availability);
        SignalFilter.Apply(incoming);
    }
}

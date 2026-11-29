using System.Text;
using System.Text.Json;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record FacebookPostFields(string Body,JsonElement Feedback,string? Author,string? AuthorName,long? Created);
public static class FacebookPostData
{
    public static FacebookPostFields? Read(JsonElement story,string postId)
    {
        var rawId=Engagement.At(story,"post_id");var id=Engagement.Text(rawId)??(rawId.ValueKind==JsonValueKind.Number?rawId.GetRawText():null);
        if(id!=postId){
            // Relay Story IDs can encode S:_<actor>:<post>:<post>. Match complete components, never substrings.
            var relay=Engagement.Text(Engagement.At(story,"id"));
            try{var parts=relay==null?[]:Encoding.UTF8.GetString(Convert.FromBase64String(relay)).Split(':');
                if(parts.Length!=4||parts[0]!="S"||!parts[1].StartsWith('_')||parts[2]!=postId||parts[3]!=postId)return null;
            }catch(FormatException){return null;}
        }
        var content=Engagement.At(story,"comet_sections","content","story");
        var body=Engagement.Text(Engagement.At(story,"message","text"))??Engagement.Text(Engagement.At(content,"message","text"));
        if(string.IsNullOrWhiteSpace(body))return null;
        var feedback=Engagement.At(story,"feedback");
        if(feedback.ValueKind!=JsonValueKind.Object)feedback=Engagement.At(story,"comet_sections","feedback","story","story_ufi_container","story","feedback_context","feedback_target_with_context","comet_ufi_summary_and_actions_renderer","feedback");
        var feedbackId=Engagement.Text(Engagement.At(feedback,"id"));
        if(feedbackId!=null&&feedbackId!=Convert.ToBase64String(Encoding.UTF8.GetBytes("feedback:"+postId)))feedback=default;
        var actors=Engagement.At(story,"actors");if(actors.ValueKind!=JsonValueKind.Array)actors=Engagement.At(content,"actors");
        var actor=actors.ValueKind==JsonValueKind.Array&&actors.GetArrayLength()>0?actors[0]:default;
        var created=Engagement.Value(Engagement.At(story,"creation_time")).Count ?? Engagement.Value(Engagement.At(content,"creation_time")).Count;
        return new(body,feedback,Engagement.Text(Engagement.At(actor,"id")),Engagement.Text(Engagement.At(actor,"name")),created);
    }
}

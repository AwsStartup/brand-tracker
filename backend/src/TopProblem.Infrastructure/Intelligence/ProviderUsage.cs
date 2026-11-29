using System.Text.Json;
using TopProblem.Core;
namespace TopProblem.Infrastructure;
public static class ProviderUsage
{
    public static string? Identifier(string? value)=>value is {Length:>0 and <=160}&&value.All(c=>char.IsAsciiLetterOrDigit(c)||c is '-' or '_' or '.' or ':' or '/')?value:null;
    private static JsonElement Field(JsonElement root,string key)=>root.ValueKind==JsonValueKind.Object&&root.TryGetProperty(key,out var value)?value:default;
    private static string? Text(JsonElement root,string key){var v=Field(root,key);return v.ValueKind==JsonValueKind.String?Identifier(v.GetString()):null;}
    private static long? Number(JsonElement root,string key){var v=Field(root,key);return v.ValueKind==JsonValueKind.Number&&v.TryGetInt64(out var n)&&n is >=0 and <=1000000000000?n:null;}
    public static ProviderCallResult Read(JsonElement root,string provider,bool embedding,long ms,int status,string? requestId)
    {
        if (provider == "Bedrock")
        {
            var bUsage = Field(root, "usage");
            var bInput = Number(bUsage, "inputTokens") ?? Number(root, "inputTextTokenCount");
            var bOutput = embedding ? (long?)0 : Number(bUsage, "outputTokens");
            var bCached = Number(bUsage, "cacheReadInputTokens");
            var bTotal = Number(bUsage, "totalTokens") ?? (bInput.HasValue ? bInput + (bOutput ?? 0) : null);
            var bState = Text(root, "stopReason");
            if (bState?.Length > 40) bState = null;
            return new("ResponseReceived", ms, status, Identifier(requestId), null, null, bState, bInput, bOutput, bCached, null, bTotal);
        }
        var open=provider=="OpenAI";var usage=Field(root,open?"usage":"usageMetadata");
        var input=Number(usage,open?(embedding?"prompt_tokens":"input_tokens"):"promptTokenCount");
        var output=embedding?(long?)0:Number(usage,open?"output_tokens":"candidatesTokenCount");
        var reasoning=open?Number(Field(usage,"output_tokens_details"),"reasoning_tokens"):Number(usage,"thoughtsTokenCount");
        var cached=open?Number(Field(usage,"input_tokens_details"),"cached_tokens"):Number(usage,"cachedContentTokenCount");
        var total=Number(usage,open?"total_tokens":"totalTokenCount");
        // OpenAI output already includes reasoning. Gemini candidates do not: retain both separately.
        var state=Text(root,"status");
        if(!open){var candidates=Field(root,"candidates");if(candidates.ValueKind==JsonValueKind.Array&&candidates.GetArrayLength()>0)state=Text(candidates[0],"finishReason");}
        if(state?.Length>40)state=null;
        return new("ResponseReceived",ms,status,Identifier(requestId),Text(root,open?"id":"responseId"),
            Text(root,open?"model":"modelVersion"),state,input,output,cached,reasoning,total);
    }
}

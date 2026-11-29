using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class ResearchReuse
{
    public static readonly TimeSpan Lifetime=TimeSpan.FromHours(24);
    public static string Key(ResearchQuestion scope,IntelligenceOptions options,LocalSemanticOptions? local=null,LocalSentimentOptions? sentiment=null)
    {
        static string? Clean(string? value)=>value==null?null:Regex.Replace(value.Normalize(NormalizationForm.FormC).Trim(),@"\s+"," ").ToLowerInvariant();
        var normalized=scope with {Q=Clean(scope.Q)!,Focus=Clean(scope.Focus),PostIds=scope.PostIds?.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToArray()};
        var nonDefaultBedrock = options.Bedrock.HasGuardrail || options.Bedrock.PromptCaching ||
            options.Bedrock.StructuredMode != "auto" || options.Bedrock.EmbeddingDimensions != null ||
            !string.IsNullOrWhiteSpace(options.Extraction.Region) || !string.IsNullOrWhiteSpace(options.Embedding.Region);
        var customPipeline = !options.Pipeline.IsDefault;
        if (sentiment?.Enabled != true && !nonDefaultBedrock && !customPipeline)
        {
            return Intelligence.Hash(JsonSerializer.Serialize(new {
                Version="research-reuse-v1",Question=normalized,AnswerVersion=ResearchAnswers.Version,QualityVersion=options.Quality.Method(),
                Extraction=new {options.Extraction.Provider,options.Extraction.Model,options.Extraction.Revision},
                options.MaxContextChars,options.MaxOutputTokens,options.VectorReady,Embedding=options.Embedding.Space,
                Local=new {Enabled=local?.Enabled??false,PersistentIndex=local?.PersistentIndex??true,MaxDocuments=local?.MaxDocuments??256}
            },Intelligence.Json));
        }
        return Intelligence.Hash(JsonSerializer.Serialize(new {
            Version="research-reuse-v1",Question=normalized,AnswerVersion=ResearchAnswers.Version,QualityVersion=options.Quality.Method(),
            Extraction=new {options.Extraction.Provider,options.Extraction.Model,options.Extraction.Revision,options.Extraction.Region},
            Bedrock=nonDefaultBedrock ? options.Bedrock : null,
            Pipeline=customPipeline ? options.Pipeline : null,
            options.MaxContextChars,options.MaxOutputTokens,options.VectorReady,Embedding=options.Embedding.Space,
            Local=new {Enabled=local?.Enabled??false,PersistentIndex=local?.PersistentIndex??true,MaxDocuments=local?.MaxDocuments??256},
            Sentiment=new {Enabled=sentiment?.Enabled??false,Space=CorpusSentimentIndex.Space}
        },Intelligence.Json));
    }
    // Exact, streaming snapshot of the selected corpus, including unselected comments and reactions.
    // Re-fetching identical observations does not invalidate the answer. No model/embedding is called.
    public static async Task<string> CorpusAsync(ProblemDbContext db,ResearchQuestion scope,CancellationToken ct)
    {
        var now=DateTime.UtcNow;var posts=ResearchRetrieval.Posts(db,scope,now);
        var rows=db.Contents.AsNoTracking().Where(c=>c.Availability=="Available"&&c.ExpiresUtc>now&&
            (c.Kind=="Post"||c.Kind=="Comment")&&posts.Any(p=>p.Id==(c.Kind=="Post"?c.Id:c.PostId)&&p.Source==c.Source));
        using var hash=IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        await foreach(var c in rows.OrderBy(c=>c.Id).AsAsyncEnumerable().WithCancellation(ct))
            hash.AppendData(Encoding.UTF8.GetBytes(c.Id+"\0"+ContentRevisions.Observation(c)+"\n"));
        return Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant();
    }
    public static ResearchAnswer Replay(ResearchAnswer answer,Guid id,Guid sourceId,DateTime expiry,bool historical=false)=>answer with {
        Id=id,Replayed=true,Usage=new(0,0,0,false),
        Cache=new(true,sourceId,expiry,answer.Cache?.OriginalUsage??answer.Usage,historical)
    };
}

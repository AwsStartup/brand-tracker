using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchFusionTests
{
    private sealed class Ranker : ILocalSemanticRanker
    {
        public Task<LocalSemanticResult> RankAsync(string query, LocalSemanticDocument[] documents, CancellationToken ct) =>
            Task.FromResult(new LocalSemanticResult("fixture", [new("facebook:local", .01)], 0, documents.Length));
    }
    [SqlFact] public async Task WeakLocalCandidateCannotSuppressEligibleMentionVectorBranch()
    {
        await using var f = await SqlTestDb.CreateAsync(); var db = f.Db; var options = IntelligenceTests.Options();
        var now = DateTime.UtcNow;
        var local = new Content {Id="facebook:local",ExternalId="local",Source="facebook",Kind="Post",PostId="facebook:local",Body="Chuyện khác",ExpiresUtc=now.AddDays(1)};
        var post = new Content {Id="facebook:older",ExternalId="older",Source="facebook",Kind="Post",PostId="facebook:older",Body="Discussion",CreatedUtc=now.AddYears(-1),ExpiresUtc=now.AddDays(1)};
        var comment = new Content {Id="facebook:c",ExternalId="c",Source="facebook",PostId=post.Id,ParentId=post.Id,Body="The bill doubled.",ExpiresUtc=post.ExpiresUtc};
        db.Contents.AddRange(local,post,comment);
        var run = new AnalysisRun {PostId=post.Id,IdempotencyKey="fusion",State="Complete",EmbeddingSpace=options.Embedding.Space,ContextHash=Intelligence.ThreadHash([post,comment],now)};
        var unit = new AnalysisUnit {RunId=run.Id,AnchorId=comment.Id,State="Processed"};
        var mention = new ProblemMention {UnitId=unit.Id,Pain="Rising cost"};
        db.AnalysisRuns.Add(run);db.AnalysisUnits.Add(unit);db.ProblemMentions.Add(mention);
        db.MentionEmbeddings.Add(new(){MentionId=mention.Id,Space=options.Embedding.Space,Dimensions=2,Vector=VectorMath.Encode([1,0])});
        await db.SaveChangesAsync(); var requests = 0;
        var retrieval = new ResearchRetrieval(db,options,new TestIntelligenceModel(),new(new(){Enabled=true},new Ranker()));
        var result = await retrieval.RetrieveAsync(new("Áp lực ngân sách"), _=>{requests++;return Task.CompletedTask;},default);
        Assert.Equal(1,requests);Assert.Equal(1,result.Info.VectorMentions);
        Assert.Contains(result.Seeds,c=>c.Id==comment.Id);Assert.Contains(result.Posts,p=>p.Id==local.Id);
        Assert.Contains(result.Posts,p=>p.Id==post.Id);Assert.Equal(2,result.Info.SemanticPosts);
    }
}

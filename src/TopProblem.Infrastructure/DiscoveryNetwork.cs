using System.Buffers.Binary;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record NetworkRequest(Guid[]? ProblemIds=null,string[]? PostIds=null);
public sealed record NetworkScope(int RequestedProblems,int IncludedProblems,int Conversations,int VectorProblems,
    int SimilarityLinks,double SimilarityThreshold=0.85,string Basis="selected-search-results",string RankingScope="original-conversation");

// Uses only persisted, freshly validated data. No extractor or embedding provider is injected.
public sealed class DiscoveryNetwork(ProblemDbContext db,ConversationGraph conversations)
{
    public async Task<AnalysisGraph> Read(NetworkRequest request,CancellationToken ct)
    {
        if(request.PostIds is {Length:>0} postIds)
        {
            if(postIds.Length>8||postIds.Any(id=>string.IsNullOrWhiteSpace(id)||id.Length>180)||request.ProblemIds is {Length:>0})
                throw new ArgumentException("Chọn tối đa 8 bài viết hoặc một tập vấn đề, không trộn hai phạm vi.");
            var selected=new List<AnalysisGraph>();
            foreach(var id in postIds.Distinct(StringComparer.Ordinal))selected.Add(await conversations.Read(id,ct));
            return GraphObservations.MergePosts(selected,postIds.Distinct(StringComparer.Ordinal).Count());
        }
        if(request.ProblemIds==null||request.ProblemIds.Length is <1 or >50||request.ProblemIds.Any(id=>id==Guid.Empty))
            throw new ArgumentException("Select 1–50 problem IDs.");
        var ids=request.ProblemIds.Distinct().ToHashSet();var now=DateTime.UtcNow;
        var candidates=await (from p in db.ProblemMentions.AsNoTracking()
            join u in db.AnalysisUnits on p.UnitId equals u.Id
            join r in db.AnalysisRuns on u.RunId equals r.Id
            join post in db.Contents on r.PostId equals post.Id
            where ids.Contains(p.Id)&&post.Kind=="Post"&&post.Availability=="Available"&&post.ExpiresUtc>now
            select new {p.Id,r.PostId}).ToListAsync(ct);
        var graphs=new List<AnalysisGraph>();
        // Bound total thread reads, and keep the user's result order deterministic.
        var ordered=candidates.OrderBy(c=>Array.IndexOf(request.ProblemIds,c.Id)).Select(c=>c.PostId).Distinct().Take(12);
        foreach(var postId in ordered)graphs.Add(await conversations.Read(postId,ct,ids));
        var validIds=graphs.SelectMany(g=>g.Nodes).Where(n=>n.Kind=="Problem").Select(n=>Guid.Parse(n.Id[8..])).Distinct().ToArray();
        var vectors=await db.MentionEmbeddings.AsNoTracking().Where(v=>validIds.Contains(v.MentionId)).ToArrayAsync(ct);
        return Merge(graphs,vectors,ids.Count);
    }

    public static AnalysisGraph Merge(IReadOnlyList<AnalysisGraph> graphs,IReadOnlyList<MentionEmbedding> embeddings,int requested)
    {
        var nodes=new Dictionary<string,AnalysisGraphNode>(StringComparer.Ordinal);var edges=new Dictionary<(string,string,string),AnalysisGraphEdge>();
        foreach(var graph in graphs)
        {
            var keep=graph.Nodes.Where(n=>n.Kind=="Problem").Select(n=>n.Id).ToHashSet(StringComparer.Ordinal);
            if(keep.Count==0)continue;
            // Only selected problems and their actual evidence, claims, parents and shared labels enter this network.
            foreach(var e in graph.Edges.Where(e=>keep.Contains(e.To)||keep.Contains(e.From)).ToArray()){keep.Add(e.From);keep.Add(e.To);}
            var claims=graph.Nodes.Where(n=>keep.Contains(n.Id)&&n.Kind is "Need" or "Solution" or "Impact" or "Entity").Select(n=>n.Id).ToHashSet();
            foreach(var e in graph.Edges.Where(e=>claims.Contains(e.To)&&e.Type=="EVIDENCE_FOR"))keep.Add(e.From);
            var evidence=graph.Nodes.Where(n=>keep.Contains(n.Id)&&n.Kind=="Comment").Select(n=>n.Id).ToHashSet();
            foreach(var e in graph.Edges.Where(e=>evidence.Contains(e.From)&&e.Type is "REPLIES_TO" or "HAS_SIGNAL" or "IN_TOPIC"))keep.Add(e.To);
            if(nodes.Count+keep.Count(id=>!nodes.ContainsKey(id))>600)continue;
            foreach(var n in graph.Nodes.Where(n=>keep.Contains(n.Id)))nodes.TryAdd(n.Id,n);
            foreach(var e in graph.Edges.Where(e=>keep.Contains(e.From)&&keep.Contains(e.To)))
            {
                var key=(e.From,e.To,e.Type);var previous=edges.GetValueOrDefault(key)?.Evidence??[];
                edges[key]=e with{Evidence=previous.Concat(e.Evidence).Distinct().ToArray()};
            }
        }
        var problems=nodes.Values.Where(n=>n.Kind=="Problem").ToArray();
        var validVectors=new Dictionary<string,(string Space,float[] Vector)>();
        foreach(var v in embeddings)
        {
            var id="problem:"+v.MentionId;
            if(!nodes.ContainsKey(id)||string.IsNullOrWhiteSpace(v.Space)||v.Dimensions is <2 or >8192||v.Vector.Length!=v.Dimensions*4)continue;
            try
            {
                var decoded=Enumerable.Range(0,v.Dimensions).Select(i=>BinaryPrimitives.ReadSingleLittleEndian(v.Vector.AsSpan(i*4,4))).ToArray();
                validVectors[id]=(v.Space,VectorMath.Normalize(decoded));
            }
            catch(AnalysisException){/* Invalid persisted vectors cannot fabricate similarity links. */}
        }
        var pairs=new List<(string A,string B,double Score)>();
        for(var i=0;i<problems.Length;i++)for(var j=i+1;j<problems.Length;j++)
        {
            var a=problems[i];var b=problems[j];
            if(Canonical(a.PostId)==Canonical(b.PostId)||!a.Categories.Intersect(b.Categories,StringComparer.OrdinalIgnoreCase).Any()||
                !validVectors.TryGetValue(a.Id,out var va)||!validVectors.TryGetValue(b.Id,out var vb)||va.Space!=vb.Space||va.Vector.Length!=vb.Vector.Length)continue;
            var score=Math.Clamp(va.Vector.Zip(vb.Vector,(x,y)=>(double)x*y).Sum(),-1,1);
            if(score>=0.85)pairs.Add((a.Id,b.Id,score));
        }
        var degrees=new Dictionary<string,int>();var linked=0;
        foreach(var pair in pairs.OrderByDescending(p=>p.Score).ThenBy(p=>p.A,StringComparer.Ordinal).ThenBy(p=>p.B,StringComparer.Ordinal))
        {
            if(degrees.GetValueOrDefault(pair.A)>=3||degrees.GetValueOrDefault(pair.B)>=3)continue;
            edges[(pair.A,pair.B,"SIMILAR_TO")]=new(pair.A,pair.B,"SIMILAR_TO",[],Math.Round(pair.Score,4));
            degrees[pair.A]=degrees.GetValueOrDefault(pair.A)+1;degrees[pair.B]=degrees.GetValueOrDefault(pair.B)+1;linked++;
        }
        foreach(var n in nodes.Values)
        {
            var related=edges.Values.Where(e=>e.From==n.Id||e.To==n.Id).Select(e=>e.From==n.Id?e.To:e.From).Append(n.Id)
                .Select(id=>nodes[id]).Where(x=>x.PostId!=null).ToArray();
            n.Conversations=related.Select(x=>Canonical(x.PostId)).Distinct().Count();
            if(n.Kind is not ("Post" or "Problem" or "Comment"))
            {
                n.Strength=related.Select(x=>x.Strength).DefaultIfEmpty().Max();
                n.Reasons=[$"Nối {n.Conversations} hội thoại trong phần kết quả đã chọn",$"{related.Count(x=>x.Kind=="Problem")} ý kiến liên quan; chung nhãn không xác nhận cùng một vấn đề"];
            }
        }
        var count=nodes.Values.Where(n=>n.Kind=="Post").Select(n=>Canonical(n.PostId)).Distinct().Count();
        var recommendations=problems.OrderByDescending(n=>n.Conversations).ThenByDescending(n=>n.Strength).ThenBy(n=>n.Id,StringComparer.Ordinal).Take(8).Select(n=>n.Id).ToArray();
        var comments=nodes.Values.Count(n=>n.Kind=="Comment");
        return new(nodes.Values.ToArray(),edges.Values.ToArray(),"Complete",comments,problems.Length,comments,problems.Length,
            problems.Length<requested,recommendations,GraphType:"search-evidence-network",Scope:new(requested,problems.Length,count,validVectors.Count,linked));
    }
    private static string? Canonical(string? id)=>id?.Replace("reddit-archive:","reddit:",StringComparison.Ordinal);
}

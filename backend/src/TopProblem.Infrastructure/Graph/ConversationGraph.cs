using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class AnalysisGraphNode
{
    public string Id { get; init; } = "";
    public string Kind { get; init; } = "";
    public string Label { get; init; } = "";
    public string? ContentId { get; init; }
    public string? PostId { get; init; }
    public string? Source { get; init; }
    public int Conversations { get; set; }
    public string? Permalink { get; init; }
    public string? Author { get; init; }
    public int? SourceScore { get; init; }
    public string ScoreMeaning { get; init; } = "";
    public int Replies { get; init; }
    public int EvidenceComments { get; init; }
    public int KnownAccounts { get; init; }
    public double Strength { get; set; }
    public bool ContextComplete { get; init; }
    public string Origin { get; init; } = "source";
    public string[] Reasons { get; set; } = [];
    public string[] Topics { get; init; } = [];
    public string[] Categories { get; init; } = [];
    public string[] Audiences { get; init; } = [];
    public string[] Stances { get; init; } = [];
    public string[] Sentiments { get; init; } = [];
    public string[] Signals { get; init; } = [];
    public DateTime? ObservedUtc { get; init; }
    public DateTime? PublishedUtc { get; init; }
    public CommentAssessment? Assessment { get; init; }
    public EngagementInfo? Engagement { get; init; }
}
public sealed record AnalysisGraphEdge(string From,string To,string Type,EvidenceView[] Evidence,double? Similarity=null);
public sealed record AnalysisGraph(AnalysisGraphNode[] Nodes,AnalysisGraphEdge[] Edges,string Status,int AvailableComments,
    int AvailableProblems,int ShownComments,int ShownProblems,bool Truncated,string[] Recommendations,
    string RankingVersion="attention-v1",string GraphType="conversation-evidence-network",string SemanticReview="unreviewed",
    NetworkScope? Scope=null,GraphMetricChange[]? MetricChanges=null);

// Read projection over stored source data and already-validated extractions. Never invokes an AI provider.
public sealed class ConversationGraph(ProblemDbContext db,ThreadIntelligence intelligence, CommentQualityPolicy? qualityPolicy = null)
{
    public async Task<AnalysisGraph> Read(string postId,CancellationToken ct,IReadOnlySet<Guid>? selectedProblems=null)
    {
        var post=await db.Contents.AsNoTracking().SingleOrDefaultAsync(c=>c.Id==postId&&c.Kind=="Post",ct);
        if(post==null||!Intelligence.Available(post,DateTime.UtcNow))return Empty("Unavailable");
        var now=DateTime.UtcNow;
        var eligible=db.Contents.AsNoTracking().Where(c=>c.PostId==postId&&c.Kind=="Comment"&&c.Source==post.Source&&c.Availability=="Available"&&c.ExpiresUtc>now&&c.FilterDecision!="Purge");
        var total=await eligible.CountAsync(ct);
        var rows=await eligible
            .OrderByDescending(c=>c.Score).ThenBy(c=>c.Id).Take(5000).ToListAsync(ct);
        var view=total>5000?new IntelligenceView(null,[],"ScopeLimited"):await intelligence.ViewAsync(postId,ct);
        var graph=Build(post,rows,selectedProblems==null?view.Problems:view.Problems.Where(p=>selectedProblems.Contains(p.Id)).ToArray(),view.Status,total>5000,qualityPolicy);
        var snapshots=await db.MetricSnapshots.AsNoTracking().Where(s=>s.ContentId==post.Id)
            .OrderByDescending(s=>s.ObservedUtc).ThenByDescending(s=>s.Id).Take(100).ToArrayAsync(ct);
        return graph with {AvailableComments=total,MetricChanges=GraphObservations.Changes(post,snapshots)};
    }
    private static AnalysisGraph Empty(string status)=>new([],[],status,0,0,0,0,false,[]);
    public static string GroupId(string kind,string label)=>"group:"+kind+":"+Intelligence.Hash(Normalize(label))[..24];
    private static string Normalize(string text)=>string.Join(' ',text.Normalize(NormalizationForm.FormKC).Split((char[]?)null,StringSplitOptions.RemoveEmptyEntries)).ToUpperInvariant();
    private static string Clip(string? value,int max=1200)=>value is {Length:>0}?value[..Math.Min(value.Length,max)]:"[Không có nội dung]";
    private static string[] Values(IEnumerable<string?> values)=>values.Where(x=>!string.IsNullOrWhiteSpace(x)).Select(x=>x!.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
    private static string[] Signals(Content c){try{return JsonSerializer.Deserialize<string[]>(c.SignalLabels)??[];}catch(JsonException){return [];}}
    public static AnalysisGraph Build(Content post,IReadOnlyList<Content> input,IReadOnlyList<ProblemCard> cards,string status,bool scopeLimited=false,CommentQualityPolicy? policy=null)
    {
        var now=DateTime.UtcNow;if(!Intelligence.Available(post,now))return Empty("Unavailable");
        var comments=input.Where(c=>c.Kind=="Comment"&&c.PostId==post.Id&&c.Source==post.Source&&Intelligence.Available(c,now)&&c.FilterDecision!="Purge")
            .DistinctBy(c=>c.Id).ToDictionary(c=>c.Id,StringComparer.Ordinal);
        var sourceMap=comments.Values.Append(post).ToDictionary(c=>c.Id,StringComparer.Ordinal);
        // Fail closed if a caller supplied stale or foreign evidence.
        bool Valid(EvidenceView e)=>sourceMap.TryGetValue(e.ContentId,out var c)&&c.Version==e.Version&&
            (e.Field=="body"?c.Body:e.Field=="title"?c.Title:null) is {} text&&e.Start>=0&&e.Length>0&&e.Start<=text.Length-e.Length&&text.Substring(e.Start,e.Length)==e.Quote;
        var validCards=cards.Where(p=>p.PostId==post.Id&&sourceMap.ContainsKey(p.AnchorId)&&p.Evidence.Length>0&&p.Evidence.All(Valid)&&p.Claims.All(c=>c.Evidence.Length>0&&c.Evidence.All(Valid))).ToArray();
        var replyCounts=comments.Values.Where(c=>c.ParentId!=null&&c.ParentId!=c.Id).GroupBy(c=>c.ParentId!).ToDictionary(g=>g.Key,g=>g.Count());
        var maxScore=Math.Max(1,comments.Values.Select(c=>Math.Max(0,c.Score??0)).DefaultIfEmpty().Max());
        double Interaction(int? score)=>Math.Log(1d+Math.Max(0,score??0))/Math.Log(1d+maxScore);
        var assessments=CommentQuality.Assess(post,comments.Values,now,policy).Comments.ToDictionary(a=>a.ContentId);
        double RawStrength(Content c)=>assessments[c.Id].Priority;
        int? EvidenceScore(ProblemCard p)=>p.Evidence.Where(e=>comments.ContainsKey(e.ContentId)).Select(e=>comments[e.ContentId].Score).DefaultIfEmpty(null).Max();
        Content[] EvidenceComments(ProblemCard p)=>p.Evidence.Select(e=>e.ContentId).Distinct().Where(comments.ContainsKey).Select(id=>comments[id]).ToArray();
        int Accounts(Content[] rows)=>rows.Where(c=>!string.IsNullOrWhiteSpace(c.Author)&&c.Author!="[deleted]").Select(c=>c.Author).Distinct(StringComparer.OrdinalIgnoreCase).Count();
        double ProblemStrength(ProblemCard p){var evidence=EvidenceComments(p);return Math.Round(40*Interaction(EvidenceScore(p))+25*Math.Min(1,evidence.Length/4d)+20*Math.Min(1,Accounts(evidence)/3d)+(p.ContextComplete==true?15:0),1);}
        var selectedProblems=validCards.OrderByDescending(ProblemStrength).ThenBy(p=>p.Id).Take(40).ToArray();
        var selected=new HashSet<string>(StringComparer.Ordinal);
        // Prioritize substantive content; interaction only breaks ties. Preserve validated evidence and reply context.
        foreach(var c in comments.Values.OrderByDescending(RawStrength).ThenByDescending(c=>c.Score).ThenBy(c=>c.Id,StringComparer.Ordinal).Take(60))selected.Add(c.Id);
        foreach(var id in selectedProblems.SelectMany(p=>p.Evidence.Concat(p.Claims.SelectMany(c=>c.Evidence))).Select(e=>e.ContentId).Distinct())
            if(comments.ContainsKey(id)&&selected.Count<180)selected.Add(id);
        foreach(var c in comments.Values.OrderByDescending(RawStrength).ThenByDescending(c=>c.Score).ThenBy(c=>c.Id,StringComparer.Ordinal))if(selected.Count<180)selected.Add(c.Id);
        foreach(var id in selected.ToArray())
        {
            var current=comments[id];var visited=new HashSet<string>{id};
            while(current.ParentId is {} parent&&comments.TryGetValue(parent,out var next)&&visited.Add(parent)&&selected.Count<220){selected.Add(parent);current=next;}
        }
        var nodes=new Dictionary<string,AnalysisGraphNode>(StringComparer.Ordinal);
        var edges=new Dictionary<(string,string,string),AnalysisGraphEdge>();
        bool Add(AnalysisGraphNode n){if(nodes.ContainsKey(n.Id))return true;if(nodes.Count>=500)return false;nodes[n.Id]=n;return true;}
        void Edge(string from,string to,string type,IEnumerable<EvidenceView>? evidence=null)
        {
            if(from==to||!nodes.ContainsKey(from)||!nodes.ContainsKey(to))return;
            var key=(from,to,type);var previous=edges.GetValueOrDefault(key)?.Evidence??[];
            edges[key]=new(from,to,type,previous.Concat(evidence??[]).Distinct().ToArray());
        }
        void Group(string from,string kind,string? label,string relation)
        {
            if(string.IsNullOrWhiteSpace(label))return;var id=GroupId(kind,label);
            if(Add(new(){Id=id,Kind=kind,Label=label.Trim(),Origin="shared-label"}))Edge(from,id,relation);
        }
        string meaning=post.Source is "youtube" or "tiktok" or "threads"?"Lượt thích":post.Source is "reddit" or "reddit-archive"?"Điểm Reddit (upvote − downvote)":"Điểm do nguồn cung cấp";
        Add(new(){Id=post.Id,Kind="Post",Label=Clip(post.Title??post.Body),ContentId=post.Id,PostId=post.Id,Source=post.Source,Permalink=post.Permalink,Topics=Values([post.Topic]),ContextComplete=true,Engagement=Engagement.From(post),PublishedUtc=post.CreatedUtc});
        var byAnchor=validCards.GroupBy(p=>p.AnchorId).ToDictionary(g=>g.Key,g=>g.ToArray());
        foreach(var id in selected.Order(StringComparer.Ordinal))
        {
            var c=comments[id];var annotations=byAnchor.GetValueOrDefault(id)??[];var signals=Signals(c);var replies=replyCounts.GetValueOrDefault(id);
            Add(new(){Id=id,Kind="Comment",Label=Clip(c.Body),ContentId=id,PostId=post.Id,Source=c.Source,Permalink=c.Permalink,Author=c.Author,SourceScore=c.Score,ScoreMeaning=meaning,Replies=replies,
                Strength=RawStrength(c),ContextComplete=assessments[id].ContextComplete,Assessment=assessments[id],Engagement=Engagement.From(c),PublishedUtc=c.CreatedUtc,
                Topics=Values([c.Topic??post.Topic]),Categories=Values(annotations.Select(p=>p.Category)),Audiences=Values(annotations.Select(p=>p.Audience)),
                Stances=Values(annotations.Select(p=>p.Stance)),Sentiments=Values(annotations.Select(p=>p.Sentiment)),Signals=signals,ObservedUtc=c.SourceObservedUtc??c.RetrievedUtc,
                Reasons=assessments[id].Reasons});
        }
        foreach(var c in selected.Select(id=>comments[id]))
        {
            if(c.ParentId!=null&&nodes.ContainsKey(c.ParentId)&&c.ParentId!=c.Id)Edge(c.Id,c.ParentId,"REPLIES_TO");
            else Edge(c.Id,post.Id,"IN_THREAD");
        }
        foreach(var p in selectedProblems)
        {
            var id="problem:"+p.Id;var evidence=EvidenceComments(p);var score=EvidenceScore(p);
            if(!Add(new(){Id=id,Kind="Problem",Label=p.Pain,PostId=post.Id,ContentId=p.AnchorId,Source=p.Source,Strength=ProblemStrength(p),SourceScore=score,ScoreMeaning="Điểm cao nhất trong bình luận bằng chứng",
                EvidenceComments=evidence.Length,KnownAccounts=Accounts(evidence),ContextComplete=p.ContextComplete==true,Origin="ai-unreviewed",
                Topics=Values([p.Topic??post.Topic]),Categories=[p.Category],Audiences=Values([p.Audience]),Stances=[p.Stance],Sentiments=[p.Sentiment],Signals=Signals(sourceMap[p.AnchorId]),
                Reasons=[$"{evidence.Length} bình luận được trích dẫn",$"{Accounts(evidence)} tài khoản có tên trong bằng chứng",$"Điểm tương tác cao nhất: {score?.ToString()??"chưa có"}",p.ContextComplete==true?"Ngữ cảnh trích xuất đầy đủ":"Ngữ cảnh chưa đầy đủ"]}))continue;
            foreach(var e in p.Evidence)Edge(e.ContentId,id,p.Stance=="Contradicts"&&e.ContentId==p.AnchorId?"CONTRADICTS":"EVIDENCE_FOR",[e]);
            Edge(id,post.Id,"IN_THREAD");Group(id,"Category",p.Category,"CLASSIFIED_AS");Group(id,"Audience",p.Audience,"AFFECTS");Group(id,"Topic",p.Topic??post.Topic,"IN_TOPIC");
            foreach(var claim in p.Claims)
            {
                var cid=GroupId(claim.Kind,claim.Text);
                if(Add(new(){Id=cid,Kind=claim.Kind,Label=claim.Text,Origin="ai-unreviewed"}))
                {
                    Edge(id,cid,claim.Kind=="Need"?"REQUIRES":claim.Kind=="Solution"?"PROPOSES":"MENTIONS",claim.Evidence);
                    foreach(var e in claim.Evidence)Edge(e.ContentId,cid,"EVIDENCE_FOR",[e]);
                }
            }
        }
        foreach(var id in selected)
        {
            var c=comments[id];Group(id,"Topic",c.Topic??post.Topic,"IN_TOPIC");
            foreach(var signal in Signals(c))Group(id,"Signal",signal,"HAS_SIGNAL");
            foreach(var role in assessments[id].Roles)Group(id,"Role",role,"HAS_ROLE_CUE");
        }
        // Group size reflects connected content, not an AI confidence or agreement estimate.
        foreach(var n in nodes.Values.Where(n=>n.Kind is not("Post" or "Comment" or "Problem")))
        {var neighbors=edges.Values.Where(e=>e.To==n.Id).Select(e=>e.From).Distinct().ToArray();n.Strength=neighbors.Select(id=>nodes[id].Strength).DefaultIfEmpty().Max();n.Reasons=[$"{neighbors.Length} nút nối qua nhãn hoặc trích dẫn này"] ;}
        var recommendations=nodes.Values.Where(n=>n.Kind is "Problem" or "Comment").OrderByDescending(n=>n.Strength).ThenByDescending(n=>n.SourceScore).ThenBy(n=>n.Id,StringComparer.Ordinal).Take(8).Select(n=>n.Id).ToArray();
        var shownProblems=nodes.Values.Count(n=>n.Kind=="Problem");
        return new(nodes.Values.ToArray(),edges.Values.ToArray(),status,comments.Count,validCards.Length,selected.Count,shownProblems,
            scopeLimited||selected.Count<comments.Count||shownProblems<validCards.Length||nodes.Count>=500,recommendations,RankingVersion:(policy??new()).Method());
    }
}

using System.Text.Json;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record GraphMetricChange(string PostId,string Source,string Metric,long Before,long After,
    DateTime FromUtc,DateTime ToUtc,int Observations)
{
    public long Delta=>After-Before;
}

// Temporal observations are source counters, never estimates of sentiment or population trends.
public static class GraphObservations
{
    public static GraphMetricChange[] Changes(Content post,IEnumerable<MetricSnapshot> snapshots)
    {
        if(!Intelligence.Available(post,DateTime.UtcNow))return [];
        var points=new List<(DateTime Time,string Metric,long Value)>();
        foreach(var row in snapshots.Where(s=>s.ContentId==post.Id&&s.ObservedUtc<=DateTime.UtcNow).OrderBy(s=>s.Id))
        {
            EngagementInfo? info=null;
            try {if(row.EngagementJson!=null)info=JsonSerializer.Deserialize<EngagementInfo>(row.EngagementJson,new JsonSerializerOptions(JsonSerializerDefaults.Web));}
            catch(JsonException){ }
            if(info==null)continue;
            foreach(var metric in info.Metrics??[])
                if(metric.Value?.Count is {} count)points.Add((row.ObservedUtc,metric.Key,count));
            foreach(var reaction in info.Reactions??[])
                if(reaction.Value?.Count is {} count)points.Add((row.ObservedUtc,"reaction:"+reaction.Type,count));
        }
        return points.GroupBy(p=>p.Metric,StringComparer.Ordinal).Select(group=>
        {
            var ordered=group.GroupBy(p=>p.Time).Select(g=>g.Last()).OrderBy(p=>p.Time).ToArray();
            return ordered.Length<2?null:new GraphMetricChange(post.Id,post.Source,group.Key,ordered[0].Value,ordered[^1].Value,ordered[0].Time,ordered[^1].Time,ordered.Length);
        }).OfType<GraphMetricChange>().ToArray();
    }

    public static AnalysisGraph MergePosts(IReadOnlyList<AnalysisGraph> graphs,int requested)
    {
        var nodes=new Dictionary<string,AnalysisGraphNode>(StringComparer.Ordinal);
        var edges=new Dictionary<(string,string,string),AnalysisGraphEdge>();
        // A per-post quota gives each conversation space. Parent/quote closure stays inside its post.
        var quota=Math.Max(40,800/Math.Max(1,graphs.Count));
        foreach(var graph in graphs)
        {
            var map=graph.Nodes.ToDictionary(n=>n.Id);
            var keep=graph.Nodes.Where(n=>n.Kind=="Post").Select(n=>n.Id).ToHashSet(StringComparer.Ordinal);
            foreach(var node in graph.Nodes.Where(n=>n.Kind is "Comment" or "Problem").OrderByDescending(n=>n.Strength).ThenBy(n=>n.Id,StringComparer.Ordinal))
            {
                var closure=new HashSet<string>{node.Id};bool changed;
                do {
                    changed=false;
                    foreach(var e in graph.Edges)
                    {
                        if(closure.Contains(e.From)&&e.Type=="REPLIES_TO")changed|=closure.Add(e.To);
                        if(closure.Contains(e.To)&&e.Type is "EVIDENCE_FOR" or "CONTRADICTS")changed|=closure.Add(e.From);
                    }
                }while(changed);
                if(keep.Union(closure).Count()<=quota)keep.UnionWith(closure);
            }
            var selected=keep.ToHashSet();
            foreach(var e in graph.Edges.Where(e=>selected.Contains(e.From)))
                if(map[e.To].Kind is not ("Comment" or "Problem")&&keep.Count<quota+30)keep.Add(e.To);
            foreach(var id in keep)nodes.TryAdd(id,map[id]);
            foreach(var e in graph.Edges.Where(e=>keep.Contains(e.From)&&keep.Contains(e.To)))edges.TryAdd((e.From,e.To,e.Type),e);
        }
        foreach(var node in nodes.Values)
            node.Conversations=edges.Values.Where(e=>e.From==node.Id||e.To==node.Id).SelectMany(e=>new[]{e.From,e.To}).Append(node.Id)
                .Select(id=>nodes[id].PostId).Where(id=>id!=null).Distinct(StringComparer.Ordinal).Count();
        var comments=nodes.Values.Count(n=>n.Kind=="Comment");var problems=nodes.Values.Count(n=>n.Kind=="Problem");
        var posts=nodes.Values.Count(n=>n.Kind=="Post");
        return new(nodes.Values.ToArray(),edges.Values.ToArray(),graphs.All(g=>g.Status=="Complete")?"Complete":"Partial",
            graphs.Sum(g=>g.AvailableComments),graphs.Sum(g=>g.AvailableProblems),comments,problems,
            posts<requested||graphs.Any(g=>g.Truncated)||comments<graphs.Sum(g=>g.ShownComments)||problems<graphs.Sum(g=>g.ShownProblems),
            nodes.Values.Where(n=>n.Kind=="Comment").OrderByDescending(n=>n.Strength).ThenBy(n=>n.Id,StringComparer.Ordinal).Take(8).Select(n=>n.Id).ToArray(),
            RankingVersion:graphs.Select(g=>g.RankingVersion).Distinct(StringComparer.Ordinal).Count()==1?graphs[0].RankingVersion:"mixed-policies",GraphType:"multi-post-network",
            Scope:new(0,problems,posts,0,0,Basis:"selected-posts",RankingScope:"comment-quality-heuristic"),
            MetricChanges:graphs.SelectMany(g=>g.MetricChanges??[]).ToArray());
    }
}

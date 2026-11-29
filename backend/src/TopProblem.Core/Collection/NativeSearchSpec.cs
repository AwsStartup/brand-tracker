namespace TopProblem.Core;

// Sorts refer to the platform's search order, not a cross-platform quality score.
public static class NativeSearchSpec
{
    public static string[] SortsFor(string source)=>source switch{
        "reddit"=>["relevance","recent","top"],
        "threads"=>["relevance","recent"],
        "youtube"=>["relevance","popular"],
        "facebook" or "tiktok"=>["relevance"],
        _=>[]
    };
    public static bool Supports(string source,string sort)=>SortsFor(source).Contains(sort,StringComparer.Ordinal);
    public static string[] TimeRangesFor(string source)=>source switch{
        "reddit"=>["all","hour","day","week","month","year"],
        "youtube"=>["all","day","week","month","year"],
        "facebook" or "threads" or "tiktok"=>["all"],
        _=>[]
    };
    public static bool SupportsTime(string source,string range)=>TimeRangesFor(source).Contains(range,StringComparer.Ordinal);
    public static string Ranking(string source,string sort)=>source=="threads"&&sort=="relevance"?"platform-top":"platform-"+sort;
    public static string Url(string source,string query,string sort="relevance",string timeRange="all"){
        if(!Supports(source,sort)||!SupportsTime(source,timeRange))throw new ArgumentException("Unsupported native search sort or time range.");
        var q=Uri.EscapeDataString(query);
        return source switch{
            "facebook"=>"https://www.facebook.com/search/posts/?q="+q,
            "threads"=>"https://www.threads.com/search?q="+q+"&serp_type="+(sort=="recent"?"recent":"top"),
            "tiktok"=>"https://www.tiktok.com/search/video?q="+q,
            "youtube"=>"https://www.youtube.com/results?search_query="+q+"&sp="+Uri.EscapeDataString(YouTubeParams(sort,timeRange)),
            _=>"https://www.reddit.com/search/?q="+q+"&type=posts&sort="+(sort=="recent"?"new":sort)+"&t="+timeRange
        };
    }
    private static string YouTubeParams(string sort,string range){
        if(range=="all")return sort=="popular"?"CAMSAhAB":"EgIQAfABAQ==";
        byte code=range switch{"day"=>2,"week"=>3,"month"=>4,"year"=>5,_=>throw new ArgumentException("Unsupported YouTube time range.")};
        // Native filter protobuf: optional popularity sort + upload window + videos only.
        byte[] bytes=sort=="popular"?[8,3,18,4,8,code,16,1]:[18,4,8,code,16,1];
        return Convert.ToBase64String(bytes);
    }
}

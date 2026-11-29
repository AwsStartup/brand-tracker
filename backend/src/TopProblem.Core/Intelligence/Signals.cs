using System.Text.Json;
using System.Text.RegularExpressions;

namespace TopProblem.Core;

// Transparent candidate signals, deliberately not AI classifications or validated problems.
public static partial class SignalFilter
{
    public const string Version = "rules-v2-vi-social";
    public static FilterResult Evaluate(Content content, AnalysisPipelinePolicy? policy = null)
    {
        var p = policy ?? AnalysisPipelinePolicy.Default;
        if (content.Availability != "Available") return new("Purge", ["source-unavailable"], []);
        var text = string.Join(' ', content.Title, content.Body).Trim();
        if (text.Length == 0) return new("SkipAnalysis", ["empty"], []);
        var reasons = new List<string>();
        var signals = new List<string>();
        var language = VietnameseText.Normalize(text);
        var vi = VietnameseSignals.Analyze(language.Text);
        if (language.Edits.Length > 0) reasons.Add("vi-teencode-normalized");
        if (text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length < 5)
            reasons.Add("short-keep-with-parent");
        if (vi.Question || Question().IsMatch(text)) signals.Add("QUESTION_CANDIDATE");
        if (vi.Pain) signals.Add("PROBLEM_CANDIDATE");
        if (vi.Attempt) signals.Add("ATTEMPT_CANDIDATE");
        if (vi.Speculation) signals.Add("SPECULATION_CANDIDATE");
        if (Money().IsMatch(text)) signals.Add("MONEY_MENTION");
        if (TimeCost().IsMatch(text) || Regex.IsMatch(language.Text, @"\b\d+\s*(giờ|phút|ngày|tháng)\b")) signals.Add("TIME_MENTION");
        if (vi.Impact && Regex.IsMatch(language.Text, @"\b\d+\s*(k|tr|triệu|nghìn|đồng)\b") && !signals.Contains("MONEY_MENTION")) signals.Add("MONEY_MENTION");
        if (vi.Agreement || vi.Humor || vi.Quoted || Confirmation().IsMatch(text)) signals.Add("CONTEXT_REQUIRED");
        if (Uri.TryCreate(text, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https")
            return new("ContextOnly", ["link-only"], signals.ToArray());
        if (!vi.Pain && !vi.Attempt && !vi.Counter && !vi.Experience)
        {
            var normalized = language.Text.Trim();
            if (p.FilterPlaceholders && SocialPlaceholder().IsMatch(normalized))
                return new("SkipAnalysis", ["social-placeholder"], signals.ToArray());
            if (p.FilterGiveawaySpam && GiveawaySpam().IsMatch(normalized))
                return new("SkipAnalysis", ["giveaway-entry"], signals.ToArray());
            if (p.FilterAffiliatePromo && PromoSpam().IsMatch(text))
                return new("SkipAnalysis", ["promo-spam"], signals.ToArray());
            if (p.MinMeaningfulChars > 1 && normalized.Count(char.IsLetterOrDigit) < p.MinMeaningfulChars && !signals.Contains("CONTEXT_REQUIRED"))
                return new("SkipAnalysis", ["below-min-chars"], signals.ToArray());
        }
        return new("Keep", reasons.ToArray(), signals.ToArray());
    }
    public static void Apply(Content content)
    {
        var result = Evaluate(content);
        content.FilterDecision = result.Decision;
        content.FilterReasons = JsonSerializer.Serialize(result.Reasons);
        content.SignalLabels = JsonSerializer.Serialize(result.Signals);
    }
    [GeneratedRegex(@"\?|\b(how|why|what|which)\b", RegexOptions.IgnoreCase)] private static partial Regex Question();
    [GeneratedRegex(@"\b(problem|issue|broken|cannot|can't|frustrat\w*|waiting|wait|failed)\b", RegexOptions.IgnoreCase)] private static partial Regex Problem();
    [GeneratedRegex(@"\b(tried|workaround|switched|instead|fixed)\b", RegexOptions.IgnoreCase)] private static partial Regex Attempt();
    [GeneratedRegex(@"[$€£]|\b(paid|cost|price|dollars)\b", RegexOptions.IgnoreCase)] private static partial Regex Money();
    [GeneratedRegex(@"\b\d+\s*(minutes?|hours?|days?)\b", RegexOptions.IgnoreCase)] private static partial Regex TimeCost();
    [GeneratedRegex(@"^(me too|same here|no|yes)[.!\s]*$", RegexOptions.IgnoreCase)] private static partial Regex Confirmation();
    [GeneratedRegex(@"^([.,!~…]+|(chấm\s+hóng|cham\s+hong|chấm|cham|hóng|hong|ib\s+giá|ib|inbox|check\s+ib|đã\s+ib|check\s+inbox|xin\s+giá|ib\s+shop|up)[.!\s]*)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)] private static partial Regex SocialPlaceholder();
    [GeneratedRegex(@"\b(số\s+may\s+mắn|tham\s+gia\s+minigame|chia\s+sẻ\s+ở\s+chế\s+độ\s+công\s+khai|tag\s+\d+\s+người\s+bạn)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)] private static partial Regex GiveawaySpam();
    [GeneratedRegex(@"(https?://(s\.shopee\.vn|shope\.ee|vt\.tiktok\.com/Z|s\.lazada\.vn)/\S+|\b(nhận\s+kéo\s+nhóm|liên\s+hệ\s+zalo\s+0\d{8,10}|ib\s+zalo\s+0\d{8,10})\b)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)] private static partial Regex PromoSpam();
}

public static class Conversation
{
    public static IReadOnlyList<CommentView> Build(IReadOnlyList<Content> contents, string postId)
    {
        var comments = contents.Where(c => c.Kind == "Comment" && c.PostId == postId).ToDictionary(c => c.Id);
        var depths = new Dictionary<string, int?>();
        int? Depth(Content start)
        {
            if (depths.TryGetValue(start.Id, out var known)) return known;
            var path = new List<string>();
            var seen = new HashSet<string>();
            var current = start;
            int? depth;
            while (true)
            {
                if (depths.TryGetValue(current.Id, out depth)) break;
                if (!seen.Add(current.Id)) { depth = null; break; }
                path.Add(current.Id);
                if (current.ParentId == postId) { depth = 0; break; }
                if (current.ParentId is null || !comments.TryGetValue(current.ParentId, out var parent))
                { depth = null; break; }
                current = parent;
            }
            for (var i = path.Count - 1; i >= 0; i--) { if (depth.HasValue) depth++; depths[path[i]] = depth; }
            return depths[start.Id];
        }
        return comments.Values.Select(c => new CommentView(c.Id, c.ParentId, Depth(c),
            c.ParentId == postId ? "RootPost" : c.ParentId is not null && comments.ContainsKey(c.ParentId) ? "Resolved" : "Missing",
            c.Availability == "Available" ? c.Body : null, c.Author, c.Score, c.CreatedUtc,
            c.Permalink, c.FilterDecision, JsonSerializer.Deserialize<string[]>(c.SignalLabels) ?? [],
            c.RetrievedUtc, c.SourceObservedUtc, YouTubeMetadata.From(c), Engagement.From(c)))
            .OrderBy(c => c.CreatedUtc).ThenBy(c => c.Id).ToArray();
    }
    public static ThreadMetrics Metrics(IReadOnlyList<CommentView> comments)
    {
        var replies = comments.Count(c => c.ParentState == "Resolved");
        return new(comments.Count, comments.Where(c => c.Author != null).Select(c => c.Author).Distinct().Count(),
            comments.Count(c => c.Author == null), replies, comments.Count(c => c.Depth == null),
            comments.Where(c => c.Depth != null).Select(c => c.Depth).DefaultIfEmpty(null).Max(),
            comments.Count == 0 ? null : (double)replies / comments.Count);
    }
}

using System.Text.RegularExpressions;

namespace TopProblem.Core;

// Small, transparent MVP taxonomy. The manual topic on a crawl always takes precedence.
public static class TopicClassifier
{
    public const string Version = "topic-rules-v1";
    private static readonly (string Topic, string Pattern)[] Rules = [
        ("Công nghệ", @"\b(api|software|programming|python|javascript|ai|oauth|database|code|phần mềm|lập trình|công nghệ)\b"),
        ("Kinh doanh", @"\b(business|startup|customer|marketing|sales|saas|kinh doanh|khách hàng|doanh nghiệp)\b"),
        ("Tài chính", @"\b(finance|investing|investment|stock|bank|money|tài chính|ngân hàng|đầu tư)\b"),
        ("Giáo dục", @"\b(education|school|university|learning|course|giáo dục|học tập|đại học)\b"),
        ("Sức khỏe", @"\b(health|fitness|hospital|sleep|sức khỏe|bệnh viện|giấc ngủ)\b"),
        ("Di chuyển", @"\b(charging|electric vehicle|traffic|transport|travel|xe điện|giao thông|du lịch)\b"),
        ("Giải trí & đời sống", @"\b(music|movie|game|zoo|food|âm nhạc|phim|ẩm thực|đời sống)\b")
    ];
    public static string Classify(string? title, string? body)
    {
        var text = (title ?? "") + " " + (body ?? "");
        if (text.Length > 20000) text = text[..20000];
        var best = Rules.Select(r => (r.Topic, Score: Regex.Matches(text, r.Pattern, RegexOptions.IgnoreCase, TimeSpan.FromSeconds(1)).Count))
            .OrderByDescending(r => r.Score).First();
        return best.Score > 0 ? best.Topic : "Chưa phân loại";
    }
}

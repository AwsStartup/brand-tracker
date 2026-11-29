using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Collections.Concurrent;

namespace TopProblem.Core;

// Offsets address ORIGINAL UTF-16 text, never the normalized view. Edits are hints, not evidence.
public sealed record VietnameseEdit(int Start, int Length, string Original, string Replacement);
public sealed record VietnameseTextView(string Text, VietnameseEdit[] Edits, string[] AmbiguousTokens,
    string Version = VietnameseText.Version);

public static class VietnameseText
{
    public const string Version = "vi-social-v1";
    private sealed record ContextRule(string? Left, string? Right, string Replacement);
    private sealed record Lexicon(Dictionary<string, string> Tokens, Dictionary<string, ContextRule> Contextual, string[] Ambiguous);
    private static readonly Lexicon Rules = Load();
    // Protected spans win before word matching. Unicode marks keep decomposed Vietnamese intact.
    private static readonly Regex Tokens = new(@"(?<protected>https?://[^\s]+|www\.[^\s]+|[\w.+-]+@[\w.-]+\.[\w]+|[@#][\p{L}\p{M}\p{N}_]+|`[^`]*`)|[\p{L}\p{M}\p{N}_]+",
        RegexOptions.CultureInvariant | RegexOptions.NonBacktracking | RegexOptions.IgnoreCase);
    private static Lexicon Load()
    {
        using var stream = typeof(VietnameseText).Assembly.GetManifestResourceStream("TopProblem.vi-social-v1.json")!;
        return JsonSerializer.Deserialize<Lexicon>(stream, new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;
    }

    public static VietnameseTextView Normalize(string? original)
    {
        original ??= "";
        var edits = new List<VietnameseEdit>(); var ambiguous = new HashSet<string>(StringComparer.Ordinal);
        var output = Tokens.Replace(original, match => {
            if (match.Groups["protected"].Success) return match.Value;
            var value = match.Value.Normalize(NormalizationForm.FormC);
            var key = value.ToLowerInvariant();
            // Do not reinterpret acronyms or numeric units (50k, 50 k, v2, OTP).
            if (value.Length > 1 && value.All(c => !char.IsLetter(c) || char.IsUpper(c))) return value;
            if (value.Any(char.IsDigit)) { if (key != "k0") return value; }
            string? replacement = null;
            if (!Rules.Tokens.TryGetValue(key, out replacement) && Rules.Contextual.TryGetValue(key, out var rule))
            {
                var left = Context(original, Math.Max(0, match.Index - 128), match.Index);
                var end = match.Index + match.Length;
                var right = Context(original, end, Math.Min(original.Length, end + 128));
                var afterNumber = key == "k" && Regex.IsMatch(left, @"\d\s*$", RegexOptions.NonBacktracking);
                if (!afterNumber && (rule.Left == null || IsMatch(left, rule.Left)) && (rule.Right == null || IsMatch(right, rule.Right)))
                    replacement = rule.Replacement;
            }
            if (replacement == null)
            {
                if (Rules.Ambiguous.Contains(key)) ambiguous.Add(key);
                return value;
            }
            edits.Add(new(match.Index, match.Length, match.Value, replacement));
            return replacement;
        });
        return new(output, edits.ToArray(), ambiguous.Order(StringComparer.Ordinal).ToArray());
    }
    private static bool IsMatch(string text, string pattern) => VietnamesePatterns.Get(pattern).IsMatch(text);
    private static string Context(string text, int start, int end)
    {
        if (start < end && char.IsLowSurrogate(text[start])) start++;
        if (end > start && char.IsHighSurrogate(text[end - 1])) end--;
        return text[start..end].Normalize(NormalizationForm.FormC).ToLowerInvariant();
    }
}

// Only internal constant patterns enter this small cache; no user-supplied regexes.
internal static class VietnamesePatterns
{
    private static readonly ConcurrentDictionary<string, Regex> Cache = new(StringComparer.Ordinal);
    internal static Regex Get(string pattern) => Cache.GetOrAdd(pattern,
        p => new Regex(p, RegexOptions.CultureInvariant | RegexOptions.NonBacktracking));
}

// Clause-level high-precision hints. This is deliberately NOT a sentiment/intent classifier.
public sealed record VietnameseCues(bool FirstPerson, bool Pain, bool Attempt, bool Counter, bool Explanation,
    bool Impact, bool Question, bool Agreement, bool Experience, bool Speculation, bool Humor, bool Quoted);

public static class VietnameseSignals
{
    private static bool Has(string text, string pattern) => VietnamesePatterns.Get(pattern).IsMatch(text);
    public static VietnameseCues Analyze(string normalized)
    {
        var text = normalized.ToLowerInvariant();
        var unquoted = Regex.Replace(text, "[\"“][^\"”]*[\"”]|‘[^’]*’|`[^`]*`", " ", RegexOptions.NonBacktracking);
        var quoted = unquoted != text;
        unquoted = Regex.Replace(unquoted, @"https?://\S+", " ", RegexOptions.NonBacktracking);
        bool first = false, pain = false, attempt = false, counter = false, explanation = false,
            impact = false, question = false, experience = false, speculation = false, humor = false;
        foreach (Match part in Regex.Matches(unquoted, @"[^.!?;,\r\n]+[.!?;,]?", RegexOptions.NonBacktracking))
        {
            var clause = part.Value;
            var f = Has(clause, @"\b(tôi|mình|em|nhà tôi|bên mình|i|my|we|our)\b");
            var q = clause.Contains('?') || Has(clause, @"\b(làm sao|tại sao|cách nào|thế nào|bao nhiêu|hay không|how|why)\b|\b(không|chưa|à|hả|ạ)\s*\?$" );
            var s = Has(clause, @"\b(nếu|giả sử|giả dụ|có lẽ|hình như|chắc là|chắc hỏng|chắc lỗi|chắc bị|có thể là|maybe|perhaps|suppose)\b");
            var h = Has(clause, @"\b(thắp hương|các cụ phù hộ|cúng|cầu trời|xin vía)\b");
            var factual = !q && !s && !h;
            // Remove only the negated pain phrase, preserving other problems in the same clause.
            var asserted = Regex.Replace(clause, @"\b(không|chưa|chẳng|chả)\s+(còn\s+)?(bị\s+|gặp\s+|có\s+)?(lỗi|vấn đề|hỏng|chậm|khó khăn|mất tiền|thất nghiệp)\b", " ", RegexOptions.NonBacktracking);
            var p = Has(asserted, @"\b(không thể|không được|mất|lỗi|chậm|khó|tốn|đắt|hỏng|chờ|thiếu|thất nghiệp|sa thải|thất bại|problem|issue|failed|broken|cannot|can't|waiting|wait|expensive|frustrat\w*)\b|\bkhông\s+(\p{L}+\s+){1,4}được\b");
            var a = Has(clause, @"\b(đã thử|đổi sang|chuyển sang|khắc phục|giải quyết|cách làm|thay bằng|nên dùng|tried|workaround|switched|fixed|instead)\b");
            var i = Has(clause, @"\b(\d+\s*(k|tr|triệu|nghìn|đồng|giờ|phút|ngày|tháng|hours?|days?|minutes?|dollars?)|chi phí|thu nhập|doanh thu|cost|price)\b") || clause.Contains('$');
            first |= f; question |= q; speculation |= s; humor |= h;
            counter |= Has(clause, @"\b(không đồng ý|không đúng|không phải|ngược lại|tuy nhiên|disagree|however|not true)\b");
            pain |= factual && p; attempt |= factual && a; impact |= factual && i;
            explanation |= factual && Has(clause, @"\b(vì|bởi|do đó|dẫn đến|khiến|nên phải|because|therefore|caused)\b");
            var tried = Has(clause, @"\b(đã thử|đã đổi sang|đã chuyển sang|tried|switched|fixed)\b");
            experience |= factual && f && (p || tried || i);
        }
        var agreement = Has(unquoted.Trim(), @"^(đúng|chuẩn|đúng vậy|đồng ý|mình cũng vậy|tôi cũng vậy|same here|me too|yes)[.!\s]*$");
        return new(first, pain, attempt, counter, explanation, impact, question, agreement, experience, speculation, humor, quoted);
    }
}

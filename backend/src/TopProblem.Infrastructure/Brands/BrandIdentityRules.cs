using System.Globalization;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Pure identity rules. No AI, URL fetch, source access or sentiment classification.
public static class BrandIdentityRules
{
    private static readonly Regex Space = new(@"\s+", RegexOptions.NonBacktracking);
    private static readonly Regex Urls = new("https?://[^\\s<>\"']+", RegexOptions.IgnoreCase | RegexOptions.NonBacktracking);
    public static BrandIdentityDefinition Validate(BrandIdentityDefinition? value)
    {
        if (value == null || value.Aliases == null || value.ContextTerms == null || value.Exclusions == null || value.Domains == null)
            throw new ArgumentException("Hồ sơ nhận diện và các danh sách không được null.");
        var name = Term(value.CanonicalName, 120);
        if (value.ReviewStatus is not ("Draft" or "Approved")) throw new ArgumentException("Trạng thái duyệt không hợp lệ.");
        if (value.Aliases.Length > 40 || value.Aliases.Any(a => a == null)) throw new ArgumentException("Tối đa 40 tên gọi hợp lệ.");
        var aliases = value.Aliases.Select(a =>
        {
            var text = Term(a.Value, 120);
            if (a.Kind is not ("Alias" or "Product" or "Handle" or "Hashtag") || a.Status is not ("Approved" or "Candidate"))
                throw new ArgumentException("Loại hoặc trạng thái tên gọi không hợp lệ.");
            return a with { Value = text, RequiresContext = RequiresContext(text, a.RequiresContext, a.Kind) };
        }).OrderBy(a => Normalize(a.Value), StringComparer.Ordinal).ThenBy(a => a.Kind, StringComparer.Ordinal).ToArray();
        if (aliases.GroupBy(a => Normalize(a.Value), StringComparer.Ordinal).Any(g => g.Count() > 1) || aliases.Any(a => Normalize(a.Value) == Normalize(name)))
            throw new ArgumentException("Tên gọi bị trùng nhau hoặc trùng tên chính. Chỉ giữ một quy tắc cho mỗi tên.");
        return value with { CanonicalName = name, CanonicalRequiresContext = RequiresContext(name, value.CanonicalRequiresContext), Aliases = aliases,
            ContextTerms = Terms(value.ContextTerms, 30, 80), Exclusions = Terms(value.Exclusions, 30, 80), Domains = Domains(value.Domains) };
    }
    public static string Normalize(string value)
    {
        var text = new StringBuilder();
        foreach (var rune in value.Normalize(NormalizationForm.FormD).EnumerateRunes())
        {
            if (Rune.GetUnicodeCategory(rune) is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark or UnicodeCategory.EnclosingMark) continue;
            if (rune.Value is 0x0111 or 0x0110) text.Append('d');
            else if (Rune.IsLetterOrDigit(rune)) text.Append(Rune.ToLowerInvariant(rune));
            else text.Append(' ');
        }
        return Space.Replace(text.ToString(), " ").Trim();
    }
    public static bool RequiresContext(string value, bool requested = false, string kind = "Alias") =>
        requested || kind == "Product" || Normalize(value).Count(char.IsLetterOrDigit) <= 3;
    private static string Term(string? value, int max)
    {
        if (value == null || value.Length > max || value.Any(c => char.IsControl(c) || char.GetUnicodeCategory(c) == UnicodeCategory.Format)) throw new ArgumentException("Từ khóa có độ dài hoặc ký tự không hợp lệ.");
        var text = Space.Replace(value.Normalize(NormalizationForm.FormC).Trim(), " ");
        if (text.Length == 0 || Normalize(text).Length == 0) throw new ArgumentException("Từ khóa cần có chữ hoặc số.");
        return text;
    }
    private static string[] Terms(string[] values, int count, int length)
    {
        if (values.Length > count) throw new ArgumentException($"Tối đa {count} mục trong danh sách.");
        return values.Select(v => Term(v, length)).DistinctBy(Normalize).OrderBy(Normalize, StringComparer.Ordinal).ToArray();
    }
    private static string[] Domains(string[] values)
    {
        if (values.Length > 20) throw new ArgumentException("Tối đa 20 domain.");
        return values.Select(value =>
        {
            var text = Term(value, 253).TrimEnd('.');
            if (text.Contains('/') || text.Contains(':') || text.Contains('@') || text.Contains('*') || !text.Contains('.')) throw new ArgumentException("Domain chỉ gồm tên host, không có URL/path/port.");
            var host = new IdnMapping().GetAscii(text).ToLowerInvariant();
            if (Uri.CheckHostName(host) != UriHostNameType.Dns || IPAddress.TryParse(host, out _) || host.EndsWith(".localhost", StringComparison.Ordinal) || host.EndsWith(".local", StringComparison.Ordinal))
                throw new ArgumentException("Domain DNS không hợp lệ.");
            return host;
        }).Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToArray();
    }
    public static string SampleText(string? value)
    {
        var text = value ?? "";
        if (text.Length > 12000) throw new ArgumentException("Nội dung mẫu tối đa 12000 ký tự.");
        return text;
    }
    public static string? SampleUrl(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        if (value.Length > 2048 || !Uri.TryCreate(value.Trim(), UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https") || uri.UserInfo.Length != 0 || uri.Host.Length == 0)
            throw new ArgumentException("URL mẫu phải là http(s), không chứa thông tin đăng nhập.");
        return uri.AbsoluteUri;
    }
    private static bool Contains(string normalized, string term) => (" " + normalized + " ").Contains(" " + Normalize(term) + " ", StringComparison.Ordinal);
    private static (string text, string[] hosts) Document(string text, string? url)
    {
        var hosts = new List<string>();
        foreach (var raw in Urls.Matches(text).Select(m => m.Value).Concat(url == null ? [] : new[] { url }))
            if (Uri.TryCreate(raw.TrimEnd('.', ',', '!', '?', ';', ')'), UriKind.Absolute, out var parsed) && parsed.UserInfo.Length == 0)
                hosts.Add(parsed.IdnHost.TrimEnd('.').ToLowerInvariant());
        return (Normalize(Urls.Replace(text, " ")), hosts.Distinct(StringComparer.Ordinal).ToArray());
    }
    public static BrandIdentityDecision Match(BrandIdentityDefinition definition, string text, string? url = null, string? parentText = null, string? parentUrl = null, string[]? otherNames = null)
    {
        var profile = Validate(definition);
        text = SampleText(text); url = SampleUrl(url); parentText = SampleText(parentText); parentUrl = SampleUrl(parentUrl);
        var result = Direct(profile, text, url, otherNames ?? []);
        if (result.Status != "Unrelated" || result.ExclusionMatches.Length != 0 || string.IsNullOrWhiteSpace(text)) return result;
        if (parentText.Length == 0 && parentUrl == null) return result;
        var parent = Direct(profile, parentText, parentUrl, otherNames ?? []);
        if (parent.Status == "Related" && !parent.MultipleTargets && !result.MultipleTargets)
            return new("Related", [new("InheritedParent", "Kế thừa đối tượng từ bài/parent chỉ có một mục tiêu được nhận diện trong mẫu.")], parent.Matches.Select(m => m with { Origin = "parent" }).ToArray(), parent.ContextMatches, [], false, true);
        return new("Ambiguous", [new("ParentNeedsReview", "Parent có nhiều đối tượng hoặc chưa đủ tín hiệu; không gán tự động reply này.")], [], [], [], parent.MultipleTargets || result.MultipleTargets);
    }
    private static BrandIdentityDecision Direct(BrandIdentityDefinition p, string text, string? url, string[] otherNames)
    {
        var doc = Document(text, url);
        var contexts = p.ContextTerms.Where(t => Contains(doc.text, t)).ToArray();
        var exclusions = p.Exclusions.Where(t => Contains(doc.text, t)).ToArray();
        var other = otherNames.Any(t => Normalize(t).Count(char.IsLetterOrDigit) > 3 && Contains(doc.text, t));
        var multiple = other || exclusions.Length > 0;
        var matches = new List<BrandIdentityMatch>(); var strong = false; var candidate = false; var candidateWithContext = false; var needsContext = false; var product = false;
        if (Contains(doc.text, p.CanonicalName))
        {
            matches.Add(new("CanonicalName", p.CanonicalName, "text"));
            if (!p.CanonicalRequiresContext || contexts.Any(t => Normalize(t) != Normalize(p.CanonicalName))) strong = true; else needsContext = true;
        }
        foreach (var a in p.Aliases.Where(a => Contains(doc.text, a.Value)))
        {
            matches.Add(new(a.Kind, a.Value, "text"));
            var hasContext = contexts.Any(t => Normalize(t) != Normalize(a.Value));
            if (a.Status != "Approved") { candidate = true; candidateWithContext |= !a.RequiresContext || hasContext; }
            else if (a.Kind == "Product") product = true;
            else if (a.RequiresContext && !hasContext) needsContext = true;
            else strong = true;
        }
        foreach (var host in p.Domains.Where(h => doc.hosts.Any(x => x == h || x.EndsWith("." + h, StringComparison.Ordinal))))
        { strong = true; matches.Add(new("Domain", host, "url")); }
        var reasons = new List<BrandIdentityReason>();
        if (strong)
        {
            reasons.Add(new("ConfirmedIdentity", "Có tên đã duyệt hoặc domain cấu hình phù hợp với đối tượng."));
            if (multiple) reasons.Add(new("MultipleTargets", "Nội dung còn nhắc đối tượng/tín hiệu loại trừ khác. Không tự gán mọi reply cho thương hiệu này."));
            return new("Related", reasons.ToArray(), matches.ToArray(), contexts, exclusions, multiple);
        }
        if (exclusions.Length > 0 && !candidateWithContext)
            return new("Unrelated", [new("ExcludedContext", "Chỉ có ngữ cảnh đối tượng khác, chưa có định danh đủ mạnh của thương hiệu này.")], matches.ToArray(), contexts, exclusions, multiple);
        if (candidate || needsContext || product)
        {
            if (candidate) reasons.Add(new("CandidateAlias", "Tên gọi còn là ứng viên, cần được xác nhận trước khi tự nhận diện."));
            if (needsContext) reasons.Add(new("ContextRequired", "Tên ngắn/đa nghĩa cần thêm ngữ cảnh đã cấu hình."));
            if (product) reasons.Add(new("ProductOnly", "Tên sản phẩm riêng lẻ chưa đủ xác định thương hiệu; cần tên đối tượng hoặc domain."));
            return new("Ambiguous", reasons.ToArray(), matches.ToArray(), contexts, exclusions, multiple);
        }
        return new("Unrelated", [new("NoIdentity", "Chưa thấy định danh thương hiệu trong phần nội dung mẫu này.")], [], contexts, exclusions, multiple);
    }
    public static BrandIdentitySeed[] QuerySeeds(BrandIdentityDefinition definition)
    {
        var p = Validate(definition); var seeds = new List<BrandIdentitySeed>();
        void Add(string value, bool context, string origin, string kind = "Alias")
        {
            if (kind == "Product") { seeds.Add(new(value + " " + p.CanonicalName, origin)); return; }
            if (!context) { seeds.Add(new(value, origin)); return; }
            foreach (var term in p.ContextTerms.Where(t => Normalize(t) != Normalize(value)).Take(3)) seeds.Add(new(value + " " + term, origin));
        }
        Add(p.CanonicalName, p.CanonicalRequiresContext, "CanonicalName");
        foreach (var a in p.Aliases.Where(a => a.Status == "Approved")) Add(a.Value, a.RequiresContext, a.Kind, a.Kind);
        return seeds.DistinctBy(s => Normalize(s.Query)).ToArray();
    }
}

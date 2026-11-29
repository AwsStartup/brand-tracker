using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class ResearchPlanning
{
    public static ResearchPlan Plan(ResearchQuestion request)
    {
        if (string.IsNullOrWhiteSpace(request.Q) || request.Q.Length > 500 || request.Mode != "feedback" ||
            request.PostIds?.Length > 24 || request.PostIds?.Any(id => string.IsNullOrWhiteSpace(id) || id.Length > 180) == true ||
            request.Focus?.Length > 120 || request.Source?.Length > 24 || request.Community?.Length > 200 ||
            !string.IsNullOrWhiteSpace(request.Source) && request.Source is not ("reddit" or "reddit-archive" or "hackernews" or "youtube" or "tiktok" or "threads" or "facebook") ||
            request.From != null && request.To != null && request.From >= request.To)
            throw new ArgumentException("BrandTracker chỉ theo dõi vấn đề thương hiệu (mode: feedback). Câu hỏi tối đa 500 ký tự; chọn nguồn và khoảng thời gian hợp lệ.");
        var q = request with { Q = request.Q.Trim(), Focus = Clean(request.Focus), Source = Clean(request.Source), Community = Clean(request.Community) };
        if (!IsBrandScope(q.Mode, q.Focus))
            return new("needs_scope", "Nhập một thương hiệu, doanh nghiệp hoặc cá nhân có thương hiệu cụ thể; thêm sản phẩm hoặc tên định danh nếu có thể nhầm đối tượng.", q,
                [new("AWS", "Người dùng phản hồi gì về AWS?", "Amazon Web Services (AWS)"),
                 new("FPT Internet", "Người dùng phản hồi gì về dịch vụ Internet FPT?", "FPT Internet"),
                 new("Thương hiệu cá nhân", "Khán giả phản hồi vấn đề gì và có thể cải thiện như thế nào?", "")]);
        return new("ready", "Theo dõi vấn đề và đề xuất cải thiện cho đối tượng đã chọn từ hội thoại còn hiệu lực; trích dẫn và phản chứng được giữ riêng.", q, []);
    }
    public static bool IsBrandScope(string? mode, string? focus) => mode == "feedback" &&
        !string.IsNullOrWhiteSpace(focus) && focus.Trim().Length <= 120 && !focus.Any(char.IsControl);
    public static string BrandSearchQuery(string focus, string query)
    {
        if (!IsBrandScope("feedback", focus)) throw new ArgumentException("Thiếu đối tượng thương hiệu.");
        var target = focus.Trim(); var text = query.Trim();
        return text.Contains(target, StringComparison.OrdinalIgnoreCase) ? text[..Math.Min(text.Length, 650)] :
            target + " " + text[..Math.Min(text.Length, 649 - target.Length)];
    }
    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static string Normalize(string value) => Regex.Replace(new string(value.ToLowerInvariant().Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray()).Replace('đ', 'd'), @"[^\p{L}\p{N}]+", " ").Trim();
}

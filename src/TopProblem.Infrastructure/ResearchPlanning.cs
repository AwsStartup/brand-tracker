using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class ResearchPlanning
{
    public static ResearchPlan Plan(ResearchQuestion request)
    {
        if (string.IsNullOrWhiteSpace(request.Q) || request.Q.Length > 500 || request.Mode is not ("startup" or "feedback" or "general") ||
            request.PostIds?.Length > 24 || request.PostIds?.Any(id => string.IsNullOrWhiteSpace(id) || id.Length > 180) == true ||
            request.Focus?.Length > 120 || request.Source?.Length > 24 || request.Community?.Length > 200 ||
            !string.IsNullOrWhiteSpace(request.Source) && request.Source is not ("reddit" or "reddit-archive" or "hackernews" or "youtube" or "tiktok" or "threads" or "facebook") ||
            request.From != null && request.To != null && request.From >= request.To)
            throw new ArgumentException("Câu hỏi tối đa 500 ký tự; chọn Ý tưởng startup hoặc Phản hồi doanh nghiệp và khoảng thời gian hợp lệ.");
        var q = request with { Q = request.Q.Trim(), Focus = Clean(request.Focus), Source = Clean(request.Source), Community = Clean(request.Community) };
        var text = Normalize(q.Q); var focus = Normalize(q.Focus ?? "");
        if (q.Mode == "feedback" && (focus.Length == 0 || focus == "fpt"))
            return new("needs_scope", "Chọn rõ doanh nghiệp hoặc dịch vụ để tránh trộn phản hồi của các đối tượng khác nhau.", q,
                [new("AWS", "Người dùng phản hồi gì về AWS?", "Amazon Web Services (AWS)"),
                 new("FPT Internet", "Người dùng phản hồi gì về dịch vụ Internet FPT?", "FPT Internet"),
                 new("Doanh nghiệp khác", q.Q, "")]);
        if (q.Mode == "startup" && focus.Length == 0 &&
            (new[] { "y tuong kinh doanh", "y tuong startup", "startup", "kinh doanh", "tinh hinh it hien nay", "tinh hinh hien nay", "tim y tuong" }.Contains(text)))
            return new("needs_scope", "Chọn một lĩnh vực hoặc nhóm người dùng. Gợi ý dưới đây là câu hỏi mẫu, chưa phải phát hiện từ dữ liệu.", q,
                [new("Công nghệ", "Những khó khăn trong công việc nào có thể giải quyết bằng phần mềm?", "Công nghệ và phần mềm"),
                 new("Kinh doanh nhỏ", "Cửa hàng nhỏ đang gặp khó khăn gì khi vận hành?", "Cửa hàng nhỏ"),
                 new("Nông nghiệp", "Người trồng rau gặp khó khăn gì khi tìm đầu ra?", "Nông nghiệp — hộ trồng rau"),
                 new("Sinh viên", "Sinh viên gặp khó khăn gì khi tìm việc thực tập?", "Sinh viên tìm thực tập")]);
        return new("ready", "Tổng hợp từ hội thoại đang còn hiệu lực trong kho; thời gian chỉ lọc khi bạn chọn ngày.", q, []);
    }
    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static string Normalize(string value) => Regex.Replace(new string(value.ToLowerInvariant().Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray()).Replace('đ', 'd'), @"[^\p{L}\p{N}]+", " ").Trim();
}

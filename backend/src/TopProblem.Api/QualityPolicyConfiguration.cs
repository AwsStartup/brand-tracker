using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class QualityPolicyConfiguration
{
    public static readonly string[] Keys = ["specificityWeight", "experienceWeight", "reasoningWeight", "actionabilityWeight", "contextWeight",
        "engagementWeight", "seedBonus", "duplicatePenalty", "branchPenalty", "authorPenalty"];

    public static string Normalize(Dictionary<string, JsonElement>? values)
    {
        if (values == null || values.Count != Keys.Length || values.Keys.Except(Keys, StringComparer.Ordinal).Any())
            throw new ArgumentException("Cần đầy đủ 10 trọng số hợp lệ.");
        double Weight(string key) => values[key].ValueKind == JsonValueKind.Number && values[key].TryGetDouble(out var value)
            ? value : throw new ArgumentException("Trọng số cần là giá trị số.");
        var policy = new CommentQualityPolicy(Weight(Keys[0]), Weight(Keys[1]), Weight(Keys[2]), Weight(Keys[3]), Weight(Keys[4]),
            Weight(Keys[5]), Weight(Keys[6]), Weight(Keys[7]), Weight(Keys[8]), Weight(Keys[9]));
        policy.Validate();
        return JsonSerializer.Serialize(policy, Intelligence.Json);
    }

    public static ConfigGroup Group(QualityPolicySnapshot snapshot, object[] history)
    {
        var p = snapshot.Policy;
        ConfigField Field(string key, string label, double value, int max, string help) => new(key, label, "number", value, help, 0, max, Step: 0.5);
        return new("quality", "Trọng số đánh giá bình luận", "Quy tắc hỗ trợ ưu tiên và đa dạng bằng chứng. Trạng thái chưa được kiểm định. Áp dụng cho tác vụ mới, có thể so sánh trên mẫu thử trước khi xuất bản.",
            "NextOperation", "Available", snapshot.Revision, p.Fingerprint(), [
            Field(Keys[0], "Mức độ cụ thể", p.SpecificityWeight, 30, "Ưu tiên chi tiết về tác động, nguyên nhân và cách đã thử."),
            Field(Keys[1], "Trải nghiệm cá nhân", p.ExperienceWeight, 30, "Hệ số cho dấu hiệu trải nghiệm ngôi thứ nhất."),
            Field(Keys[2], "Lập luận", p.ReasoningWeight, 30, "Ưu tiên phần giải thích hoặc ý kiến phản biện."),
            Field(Keys[3], "Khả năng hành động", p.ActionabilityWeight, 30, "Ưu tiên vấn đề, câu hỏi và giải pháp được nêu."),
            Field(Keys[4], "Đầy đủ ngữ cảnh", p.ContextWeight, 30, "Điểm cộng khi chuỗi bình luận cha đầy đủ."),
            Field(Keys[5], "Tương tác trong bài", p.EngagementWeight, 10, "Chỉ tăng ưu tiên bình luận có nội dung cụ thể. Số liệu chưa có được giữ nguyên trạng thái."),
            Field(Keys[6], "Điểm cộng liên quan", p.SeedBonus, 30, "Ưu tiên ứng viên liên quan trong bước chọn đa dạng."),
            Field(Keys[7], "Giảm lặp nội dung", p.DuplicatePenalty, 100, "Giảm ưu tiên khi mẫu đã có cùng nội dung."),
            Field(Keys[8], "Đa dạng nhánh", p.BranchPenalty, 30, "Giảm ưu tiên nhánh hội thoại đã được chọn nhiều."),
            Field(Keys[9], "Đa dạng tác giả", p.AuthorPenalty, 30, "Giảm ưu tiên tác giả đã có trong mẫu. Tác giả chưa rõ giữ trạng thái chưa rõ.")], history);
    }
}

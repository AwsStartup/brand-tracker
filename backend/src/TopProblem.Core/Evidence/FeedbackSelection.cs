namespace TopProblem.Core;

public static class FeedbackSelection
{
    // Null is the existing whole-post workflow. An explicit empty/invalid selection must never widen it.
    public static string[]? Normalize(string[]? ids)
    {
        if (ids == null) return null;
        if (ids.Length is < 1 or > 160 || ids.Any(id => string.IsNullOrWhiteSpace(id) || id.Length > 180 || id.Any(char.IsControl)) ||
            ids.Distinct(StringComparer.Ordinal).Count() != ids.Length)
            throw new ArgumentException("Cần chọn từ 1 đến 160 mã phản hồi khác nhau, mỗi mã tối đa 180 ký tự.");
        return ids.Order(StringComparer.Ordinal).ToArray();
    }
}

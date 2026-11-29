using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record CrawlUrlRow(int Row, string Url, string? Source, string? PostId, string State, string? Message = null);
public sealed record CrawlUrlPreview(CrawlUrlRow[] Rows, int Ready, int Duplicates, int Invalid);

public sealed class AutoCrawlBatch(ProblemDbContext db, ConversationSourceOptions sources, RedditOptions reddit)
{
    public static CrawlUrlPreview Preview(string[] urls, ConversationSourceOptions sources, RedditOptions reddit)
    {
        if (urls == null || urls.Length is < 1 or > 50) throw new ArgumentException("Nhập từ 1 đến 50 URL mỗi lần.");
        var seen = new HashSet<string>();
        var rows = urls.Select((input, index) => {
            var url = input?.Trim() ?? "";
            string? source = null;
            try
            {
                if (url.Length > 2048 || !Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != "https" || !uri.IsDefaultPort || uri.UserInfo.Length > 0)
                    throw new ArgumentException("Cần URL bài viết HTTPS đầy đủ.");
                source = uri.Host switch {
                    "facebook.com" or "www.facebook.com" or "m.facebook.com" => "facebook",
                    "threads.com" or "www.threads.com" or "threads.net" or "www.threads.net" => "threads",
                    "tiktok.com" or "www.tiktok.com" or "m.tiktok.com" => "tiktok",
                    "youtube.com" or "www.youtube.com" or "m.youtube.com" or "youtu.be" => "youtube",
                    "reddit.com" or "www.reddit.com" or "old.reddit.com" or "redd.it" => reddit.IsConfigured ? "reddit" : "reddit-archive",
                    "news.ycombinator.com" => "hackernews",
                    _ => throw new ArgumentException("Chưa hỗ trợ tên miền này. Với link rút gọn TikTok, hãy dùng URL video đầy đủ.")
                };
                var id = source == "facebook" ? FacebookUrlInput.Parse(url).Id : SourceIds.Parse(source, url);
                if (!(source == "reddit" ? reddit.IsConfigured : sources.IsEnabled(source)))
                    return new CrawlUrlRow(index + 1, url, source, id, "Disabled", "Nguồn chưa bật trên server.");
                var duplicate = !seen.Add(source + ":" + id);
                return new CrawlUrlRow(index + 1, url, source, id, duplicate ? "Duplicate" : "Ready", duplicate ? "Trùng bài trong danh sách; chỉ thu thập một lần." : null);
            }
            catch (ArgumentException e) { return new CrawlUrlRow(index + 1, url, source, null, "Invalid", e.Message); }
        }).ToArray();
        return new(rows, rows.Count(r => r.State == "Ready"), rows.Count(r => r.State == "Duplicate"), rows.Count(r => r.State is "Invalid" or "Disabled"));
    }

    public async Task<BatchCrawlResult> SubmitAsync(BatchCrawlRequest request, string key, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(key) || key.Length > 128) throw new ArgumentException("Khóa yêu cầu không hợp lệ.");
        if (request.MaxComments is < 1 or > 5000 || request.MaxRequests is < 1 or > 500 || request.Topic?.Length > 250)
            throw new ArgumentException("Giới hạn bình luận/lượt tải hoặc chủ đề không hợp lệ.");
        var preview = Preview(request.Urls, sources, reddit);
        if (preview.Invalid > 0) throw new ArgumentException("Sửa URL lỗi hoặc nguồn chưa bật trước khi gửi danh sách.");
        var rows = preview.Rows.GroupBy(r => r.Source + ":" + r.PostId).Select(g =>
            g.OrderByDescending(r => r.Source == "facebook" && r.Url.Contains("/groups/", StringComparison.Ordinal)).First())
            .OrderBy(r => r.Source, StringComparer.Ordinal).ThenBy(r => r.PostId, StringComparer.Ordinal).ToArray();
        var prefix = "auto:" + RedditParser.Hash(WorkspaceCrawlAccess.Key(db, key)) + ":";
        var hash = RedditParser.Hash(string.Join('|', rows.Select(r => r.Source + ":" + r.PostId)), request.Topic, request.MaxComments.ToString(), request.MaxRequests.ToString());
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={prefix},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Batch busy',1;", ct);
        await WorkspaceCrawlAccess.ValidateSubmissionAsync(db, ct);
        var existing = await db.CrawlRuns.Where(r => r.IdempotencyKey.StartsWith(prefix)).ToArrayAsync(ct);
        if (existing.Length > 0)
        {
            if (existing.Length != rows.Length || existing.Any(r => r.RequestHash != hash)) throw new SourceException("IdempotencyConflict");
            await tx.CommitAsync(ct); return new(existing.Select(r => r.Id).ToArray(), existing.Length, preview.Duplicates, true);
        }
        var runs = rows.Select((r, i) => {
            var facebook = r.Source == "facebook" ? FacebookUrlInput.Parse(r.Url) : null;
            return new CrawlRun { IdempotencyKey = prefix + i, RequestHash = hash, Source = r.Source!, PostExternalId = r.PostId!,
                SourceUrl = facebook?.Url ?? r.Url, CursorJson = facebook?.InitialCursor, Topic = request.Topic, MaxComments = request.MaxComments, MaxRequests = request.MaxRequests };
        }).ToArray();
        db.CrawlRuns.AddRange(runs);
        foreach (var run in runs) WorkspaceCrawlAccess.Pin(db, run);
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return new(runs.Select(r => r.Id).ToArray(), runs.Length, preview.Duplicates, false);
    }
}

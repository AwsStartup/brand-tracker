using Hangfire;
using TopProblem.Infrastructure;
using TopProblem.Core;

namespace TopProblem.Api;

public static class CrawlImportEndpoints
{
    public static void MapCrawlImportEndpoints(this WebApplication app)
    {
        app.MapPost("/api/crawl-import/preview", (BatchCrawlRequest request, ConversationSourceOptions sources, RedditOptions reddit) =>
            AutoCrawlBatch.Preview(request.Urls, sources, reddit));
        app.MapPost("/api/crawl-import/file", async (string format, HttpContext context, ConversationSourceOptions sources, RedditOptions reddit, CancellationToken ct) => {
            if (context.Request.ContentLength > CrawlUrlFile.MaxBytes) throw new ArgumentException("File tối đa 1 MB.");
            using var buffer = new MemoryStream(); var bytes = new byte[8192]; int count;
            while ((count = await context.Request.Body.ReadAsync(bytes, ct)) > 0) {
                if (buffer.Length + count > CrawlUrlFile.MaxBytes) throw new ArgumentException("File tối đa 1 MB.");
                await buffer.WriteAsync(bytes.AsMemory(0, count), ct);
            }
            var urls = CrawlUrlFile.Read(buffer.ToArray(), format);
            return new { Urls = urls, Preview = AutoCrawlBatch.Preview(urls, sources, reddit) };
        });
        app.MapGet("/api/crawl-import/template", () => Results.File(CrawlUrlFile.Template(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "problemradar-urls.xlsx"));
        app.MapPost("/api/crawl-import/submit", async (BatchCrawlRequest request, HttpContext context, ProblemDbContext db,
            ConversationSourceOptions sources, RedditOptions reddit, IBackgroundJobClient jobs, CancellationToken ct) => {
            var key = context.Request.Headers["Idempotency-Key"].FirstOrDefault() ?? throw new ArgumentException("Thiếu khóa yêu cầu.");
            var result = await new AutoCrawlBatch(db, sources, reddit).SubmitAsync(request, key, ct);
            if (!result.Replayed) foreach (var id in result.RunIds) jobs.Enqueue<CrawlJob>(j => j.RunAsync(id, CancellationToken.None));
            return Results.Accepted("/api/runs", result);
        });
    }
}

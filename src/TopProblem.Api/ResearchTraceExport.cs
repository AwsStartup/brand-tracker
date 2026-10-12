using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed class ResearchTraceExport(ProblemDbContext db)
{
    public async Task<object> Read(Guid id, Guid user, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var owner = user.ToString("N");
        var receipt = await db.ResearchAnswerRuns.AsNoTracking().SingleOrDefaultAsync(r => r.Id == id && r.OwnerKey == owner, ct)
            ?? throw new BusinessException(404, "Không tìm thấy lượt nghiên cứu này.");
        var original = receipt;
        if (receipt.CachedFromId is { } origin)
            original = await db.ResearchAnswerRuns.AsNoTracking().SingleOrDefaultAsync(r => r.Id == origin && r.OwnerKey == owner, ct)
                ?? throw new BusinessException(404, "Không tìm thấy lượt nghiên cứu gốc.");
        if (receipt.State == "Stale" || original.State == "Stale")
            throw new BusinessException(409, "Nguồn đã thay đổi hoặc bị gỡ; không xuất trace cũ.");
        var saved = await db.Set<ResearchTraceRow>().AsNoTracking().SingleOrDefaultAsync(t => t.RunId == original.Id, ct)
            ?? throw new BusinessException(404, "Lượt này chưa có trace truy hồi: có thể là lượt cũ, tổng hợp từ kết quả đã lưu hoặc dừng trước khi truy hồi xong.");
        var trace = JsonSerializer.Deserialize<ResearchTraceData>(saved.PayloadJson, Intelligence.Json)
            ?? throw new BusinessException(409, "Trace không hợp lệ.");
        var dependencies = trace.Posts.Select(p => (p.Id, p.Version, p.Hash))
            .Concat(trace.Seeds.Select(p => (p.Id, p.Version, p.Hash)))
            .Concat((trace.CatalogExamples ?? []).Select(p => (p.Id, p.Version, p.Hash)))
            .Concat(trace.Comments.Select(p => (p.Id, p.Version, p.Hash)))
            .Concat(trace.Packed.Select(p => (p.Id, p.Version, p.Hash))).ToArray();
        foreach (var batch in dependencies.GroupBy(p => p.Id, StringComparer.Ordinal).Chunk(256))
        {
            var ids = batch.Select(g => g.Key).ToArray();
            var rows = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id)).ToDictionaryAsync(c => c.Id, ct);
            if (batch.Any(g => !rows.TryGetValue(g.Key, out var c) || !Intelligence.Available(c, DateTime.UtcNow) ||
                g.Any(d => c.Version != d.Version || ContentRevisions.Observation(c) != d.Hash)))
                throw new BusinessException(409, "Nội dung hoặc tương tác đã thay đổi; không xuất trace cũ để chấm điểm.");
        }
        await tx.CommitAsync(ct);
        return new { SchemaVersion = 1, Kind = "research-retrieval-trace", ReceiptId = id, OriginalRunId = original.Id,
            Cached = receipt.CachedFromId.HasValue, ExecutionState = original.State, original.ErrorCode,
            Question = JsonSerializer.Deserialize<ResearchQuestion>(original.QuestionJson, Intelligence.Json), saved.UpdatedUtc,
            LabelingStatus = "pending-human-review", Trace = trace,
            Limitations = new[] {
                "Trace describes bounded retrieval and sampling; omitted corpus records have no relevance judgment.",
                "Priority and ranks are selection signals, not truth probabilities or human labels.",
                "Packed entries identify the input sample, not the final citations or a complete model prompt.",
                "A cached receipt points to the original trace and is not an independent retrieval attempt.",
                "Stage and execution state must be considered separately; a packed sample can precede a failed AI call.",
                "Export includes IDs and the owner's question, but no raw source text, prompts, vectors or account credentials." } };
    }

    public static void Map(WebApplication app)
    {
        app.MapGet("/api/account/research-traces/{id:guid}", async (Guid id, HttpContext c, ResearchTraceExport export, CancellationToken ct) =>
            Results.Json(await export.Read(id, BusinessEndpoints.UserId(c), ct), Intelligence.Json));
    }
}

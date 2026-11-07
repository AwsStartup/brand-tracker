using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record AnalyzeRequest(int MaxUnits = 20);
public sealed record EvidenceView(string ContentId, int Version, string Field, int Start, int Length, string Quote, string? Permalink);
public sealed record ClaimView(string Kind, string Text, EvidenceView[] Evidence);
public sealed record ProblemCard(Guid Id, string PostId, string AnchorId, string Source, string Pain, string Category,
    string? Industry, string? Audience, string? Job, string Stance, string Sentiment, bool? SelfReported,
    string? Account, DateTime? PublishedUtc, EvidenceView[] Evidence, ClaimView[] Claims, string Validation = "StructuralValid-SemanticUnreviewed",
    string TextMode = "generated-description", string? Topic = null, string? Community = null,
    string? Kind = null, bool? ContextComplete = null);
public sealed record IntelligenceView(AnalysisRun? Run, IReadOnlyList<ProblemCard> Problems, string Status, string Grouping = "taxonomy-not-semantic-clusters");

public sealed class ThreadIntelligence(ProblemDbContext db, IntelligenceOptions options, IProblemExtractor extractor, IEmbeddingProvider embeddings)
{
    public async Task<AnalysisRun> SubmitAsync(string postId, AnalyzeRequest request, string key, CancellationToken token)
    {
        if (!options.Ready) throw new AnalysisException("AnalysisUnavailable");
        if (request.MaxUnits is < 1 or > 100 || key.Length is < 1 or > 128 || postId.Length > 180) throw new ArgumentException("Use 1–100 units and an idempotency key up to 128 characters.");
        var requestHash = Intelligence.Hash(JsonSerializer.Serialize(new { postId, request }, Intelligence.Json));
        var existing = await db.AnalysisRuns.AsNoTracking().SingleOrDefaultAsync(r => r.IdempotencyKey == key, token);
        if (existing != null) return existing.RequestHash == requestHash ? existing : throw new AnalysisException("IdempotencyConflict");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, token);
        var resource="analysis-submit:"+Intelligence.Hash(postId);
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource}, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Analysis submission busy',1;",token);
        existing=await db.AnalysisRuns.AsNoTracking().SingleOrDefaultAsync(r=>r.IdempotencyKey==key,token);
        if(existing!=null){await tx.CommitAsync(token);return existing.RequestHash==requestHash?existing:throw new AnalysisException("IdempotencyConflict");}
        var rows = await RowsAsync(postId, token); var now = DateTime.UtcNow;
        var post = rows.SingleOrDefault(c => c.Id == postId && c.Kind == "Post" && Intelligence.Available(c, now)) ?? throw new AnalysisException("ThreadUnavailable");
        var live = rows.Where(c => Intelligence.Available(c, now)).ToArray();
        var eligible = live.Where(c => c.Source == post.Source && Intelligence.Eligible(c)).ToArray();
        var quality = CommentQuality.Assess(post, eligible, now);
        var ranked = CommentQuality.Select(quality, request.MaxUnits);
        var map = rows.ToDictionary(c => c.Id, StringComparer.Ordinal);
        var selected = eligible.Where(c => c.Id == post.Id).Concat(ranked.Select(id => map[id])).Take(request.MaxUnits).ToArray();
        var run = new AnalysisRun { PostId = postId, IdempotencyKey = key, RequestHash = requestHash,
            ContextHash = Intelligence.ThreadHash(rows, now), Provider = options.Extraction.Provider, Model = options.Extraction.Model,
            EmbeddingSpace = options.VectorReady ? options.Embedding.Space : "", PipelineVersion = Pipeline(), MaxUnits = request.MaxUnits,
            Observed = rows.Count, Eligible = eligible.Length, Selected = selected.Length };
        var active=await db.AnalysisRuns.AsNoTracking().Where(r=>r.PostId==postId&&r.ContextHash==run.ContextHash&&
            r.Provider==run.Provider&&r.Model==run.Model&&r.PipelineVersion==run.PipelineVersion&&r.EmbeddingSpace==run.EmbeddingSpace&&
            r.MaxUnits==run.MaxUnits&&!r.CancelRequested&&(r.State=="Queued"||r.State=="Running"))
            .OrderByDescending(r=>r.CreatedUtc).FirstOrDefaultAsync(token);
        if(active!=null){await tx.CommitAsync(token);return active;}
        db.AnalysisRuns.Add(run);
        foreach (var c in selected)
        {
            var context = Intelligence.Context(c, post, map, now, options.MaxContextChars);
            db.AnalysisUnits.Add(new() { RunId = run.Id, AnchorId = c.Id, ContextHash = context.Hash,
                ContextIncomplete = context.Incomplete, DependenciesJson = JsonSerializer.Serialize(context.Dependencies, Intelligence.Json) });
        }
        await db.SaveChangesAsync(token); await tx.CommitAsync(token);
        return run;
    }

    public async Task RunAsync(Guid id, CancellationToken token)
    {
        var now = DateTime.UtcNow;
        var claimed = await db.AnalysisRuns.Where(r => r.Id == id && (r.State == "Queued" || r.State == "Running" && r.LeaseUntilUtc < now))
            .ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Running").SetProperty(r => r.LeaseUntilUtc, now.AddMinutes(20))
                .SetProperty(r => r.UpdatedUtc, now), token);
        if (claimed == 0) return;
        // A crashed in-flight provider call is never silently repeated (it may already have been billed).
        var interrupted = await db.AnalysisUnits.Where(u => u.RunId == id && u.State == "Processing").ExecuteUpdateAsync(p =>
            p.SetProperty(u => u.State, "Failed").SetProperty(u => u.ErrorCode, "AiCallInterrupted"), token);
        if (interrupted > 0)
            await db.AnalysisRuns.Where(r => r.Id == id).ExecuteUpdateAsync(p => p.SetProperty(r => r.UsageIncomplete, true), token);
        var run = await db.AnalysisRuns.AsNoTracking().SingleAsync(r => r.Id == id, token);
        try
        {
            if (!options.Ready || run.Provider != options.Extraction.Provider || run.Model != options.Extraction.Model || run.PipelineVersion != Pipeline() ||
                run.EmbeddingSpace != (options.VectorReady ? options.Embedding.Space : "")) throw new AnalysisException("AnalysisConfigurationChanged");
            var rows = await RowsAsync(run.PostId, token);
            if (Intelligence.ThreadHash(rows, DateTime.UtcNow) != run.ContextHash) { await ObsoleteAsync(run, token); return; }
            var post = rows.Single(c => c.Id == run.PostId); var map = rows.ToDictionary(c => c.Id, StringComparer.Ordinal);
            var units = await db.AnalysisUnits.AsNoTracking().Where(u => u.RunId == id && u.State == "Pending").OrderBy(u => u.AnchorId).ToListAsync(token);
            foreach (var unit in units)
            {
                token.ThrowIfCancellationRequested();
                var current = await db.AnalysisRuns.AsNoTracking().SingleAsync(r => r.Id == id, token);
                if (current.State != "Running") return;
                if (current.CancelRequested) { await FinishAsync(id, "Cancelled", null, token); return; }
                var context = Intelligence.Context(map[unit.AnchorId], post, map, DateTime.UtcNow, options.MaxContextChars);
                if (context.Hash != unit.ContextHash) { await ObsoleteAsync(run, token); return; }
                await db.AnalysisUnits.Where(u => u.Id == unit.Id).ExecuteUpdateAsync(p => p.SetProperty(u => u.State, "Processing"), token);
                try
                {
                    var observer = new ExtractionObserver(async ct =>
                    {
                        var changed = await db.AnalysisRuns.Where(r => r.Id == id && r.State == "Running" && !r.CancelRequested &&
                            r.ProviderCalls < r.MaxUnits * 2).ExecuteUpdateAsync(p =>
                            p.SetProperty(r => r.ProviderCalls, r => r.ProviderCalls + 1)
                                .SetProperty(r => r.LeaseUntilUtc, DateTime.UtcNow.AddMinutes(20)), ct);
                        if (changed == 0) throw new AnalysisException("AnalysisStopped");
                    }, async (input, output, ct) =>
                    {
                        await db.AnalysisRuns.Where(r => r.Id == id).ExecuteUpdateAsync(p =>
                            p.SetProperty(r => r.InputTokens, r => r.InputTokens + (input ?? 0))
                            .SetProperty(r => r.OutputTokens, r => r.OutputTokens + (output ?? 0))
                            .SetProperty(r => r.UsageIncomplete, r => r.UsageIncomplete || input == null || output == null), ct);
                    });
                    var cached = await ExtractionReuse.ReadAsync(db, run, context, token);
                    var output = cached == null ? await extractor.ExtractAsync(context, token, observer)
                        : new ExtractionResponse(cached.Document, 0, 0);
                    var mentions = new List<ProblemMention>(); var rejected = output.ReviewReason == null ? 0 : 1;
                    string? validationError = output.ReviewReason;
                    foreach (var draft in output.Document.Problems)
                    {
                        try { var mention = Intelligence.Validate(draft, context); mention.UnitId = unit.Id; mentions.Add(mention); }
                        catch (AnalysisException e) { rejected++; validationError ??= e.Message; }
                    }
                    var vectors = new List<MentionEmbedding>(); string? embeddingError = null;
                    if (cached != null)
                        for (var i = 0; i < cached.Vectors.Length; i++) vectors.Add(new() {
                            MentionId = mentions[i].Id, Space = run.EmbeddingSpace, Dimensions = cached.Dimensions[i], Vector = cached.Vectors[i] });
                    foreach (var mention in mentions.Where(_ => cached == null && run.EmbeddingSpace.Length > 0))
                    {
                        if (await db.AnalysisRuns.AnyAsync(r => r.Id == id && (r.CancelRequested || r.State != "Running"), token)) break;
                        await db.AnalysisRuns.Where(r => r.Id == id).ExecuteUpdateAsync(p => p.SetProperty(r => r.EmbeddingCalls, r => r.EmbeddingCalls + 1), token);
                        try
                        {
                            var vector = VectorMath.Normalize(await embeddings.EmbedAsync(EmbeddingText(mention), false, token));
                            vectors.Add(new() { MentionId = mention.Id, Space = run.EmbeddingSpace, Dimensions = vector.Length, Vector = VectorMath.Encode(vector) });
                        }
                        catch (AnalysisException e) { embeddingError = e.Message; break; }
                    }
                    db.ChangeTracker.Clear();
                    await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, token);
                    var fresh = await db.AnalysisRuns.SingleAsync(r => r.Id == id, token);
                    if (fresh.State != "Running" || fresh.CancelRequested) { await tx.RollbackAsync(token); await FinishAsync(id, "Cancelled", null, token); return; }
                    var freshRows = await RowsAsync(run.PostId, token);
                    if (Intelligence.ThreadHash(freshRows, DateTime.UtcNow) != run.ContextHash)
                    { await tx.RollbackAsync(token); db.ChangeTracker.Clear(); await ObsoleteAsync(run, token); return; }
                    db.ProblemMentions.AddRange(mentions); db.MentionEmbeddings.AddRange(vectors);
                    if (cached == null && rejected == 0 && embeddingError == null)
                        await ExtractionReuse.WriteAsync(db, run, context, output.Document, vectors, token);
                    await db.AnalysisUnits.Where(u => u.Id == unit.Id).ExecuteUpdateAsync(p =>
                        p.SetProperty(u => u.State, rejected > 0 ? "ReviewRequired" : "Complete")
                            .SetProperty(u => u.ErrorCode, embeddingError ?? validationError), token);
                    fresh.Processed++; fresh.Reused += cached == null ? 0 : 1; fresh.Rejected += rejected; fresh.UpdatedUtc = DateTime.UtcNow;
                    await db.SaveChangesAsync(token); await tx.CommitAsync(token); db.ChangeTracker.Clear();
                    if (embeddingError != null) { await FinishAsync(id, "Partial", embeddingError, token); return; }
                }
                catch (AnalysisException e)
                {
                    if (e.Message == "AnalysisStopped")
                    {
                        await db.AnalysisUnits.Where(u => u.Id == unit.Id).ExecuteUpdateAsync(p =>
                            p.SetProperty(u => u.State, "Cancelled").SetProperty(u => u.ErrorCode, "AnalysisStopped"), token);
                        var cancelled = await db.AnalysisRuns.AnyAsync(r => r.Id == id && r.CancelRequested, token);
                        await FinishAsync(id, cancelled ? "Cancelled" : "Partial", cancelled ? null : "ExtractionBudgetExceeded", token);
                        return;
                    }
                    await db.AnalysisUnits.Where(u => u.Id == unit.Id).ExecuteUpdateAsync(p => p.SetProperty(u => u.State, "Failed").SetProperty(u => u.ErrorCode, e.Message), token);
                    await db.AnalysisRuns.Where(r => r.Id == id).ExecuteUpdateAsync(p => p.SetProperty(r => r.UsageIncomplete, true), token);
                    // Stop after provider errors: do not burn remaining budget on auth, rate limits or malformed payloads.
                    await FinishAsync(id, "Partial", e.Message, token); return;
                }
            }
            var errors = await db.AnalysisUnits.AnyAsync(u => u.RunId == id && (u.State != "Complete" || u.ErrorCode != null), token);
            await FinishAsync(id, errors || run.Selected < run.Eligible ? "Partial" : "Complete",
                errors ? "UnitErrors" : run.Selected < run.Eligible ? "UnitBudget" : null, token);
        }
        catch (AnalysisException e) { await FinishAsync(id, "Failed", e.Message, token); }
        catch (OperationCanceledException) when (token.IsCancellationRequested)
        {
            // Release for recovery; the Processing unit is marked interrupted on the next execution.
            await db.AnalysisRuns.Where(r => r.Id == id && r.State == "Running").ExecuteUpdateAsync(p =>
                p.SetProperty(r => r.LeaseUntilUtc, DateTime.UtcNow.AddSeconds(-1)), CancellationToken.None);
            throw;
        }
    }

    private string Pipeline() => $"{Intelligence.Version}/{Intelligence.PromptVersion}/{options.Extraction.Revision}/{options.MaxContextChars}/{options.MaxOutputTokens}/{CommentQuality.Version}" +
        (options.Jev.Enabled ? "/jev-choice-v1/" + Intelligence.Hash(JsonSerializer.Serialize(new
        { options.Jev.Model, options.Jev.MinConfidence }, Intelligence.Json)) : "");
    public static string EmbeddingText(ProblemMention p) => string.Join("\n", p.Industry, p.Audience, p.Job, p.Pain, p.Category);
    private async Task FinishAsync(Guid id, string state, string? error, CancellationToken token) =>
        await db.AnalysisRuns.Where(r => r.Id == id && r.State == "Running").ExecuteUpdateAsync(p =>
            p.SetProperty(r => r.State, state).SetProperty(r => r.ErrorCode, error).SetProperty(r => r.LeaseUntilUtc, (DateTime?)null)
                .SetProperty(r => r.UpdatedUtc, DateTime.UtcNow), token);
    private async Task ObsoleteAsync(AnalysisRun run, CancellationToken token)
    {
        await using var tx = await db.Database.BeginTransactionAsync(token);
        await IntelligenceLifecycle.InvalidatePostAsync(db, run.PostId, token); await tx.CommitAsync(token);
    }
    public async Task<List<Content>> RowsAsync(string postId, CancellationToken token)
    {
        var rows = await db.Contents.AsNoTracking().Where(c => c.Id == postId || c.PostId == postId).OrderBy(c => c.Id).Take(5002).ToListAsync(token);
        if (rows.Count > 5001) throw new AnalysisException("ThreadScopeTooLarge");
        return rows;
    }
    public async Task<IntelligenceView> ViewAsync(string postId, CancellationToken token)
    {
        if(db.PublicCatalogOnly && !await db.Contents.AnyAsync(c=>c.Id==postId,token))return new(null,[],"Unavailable");
        var run = await db.AnalysisRuns.AsNoTracking().Where(r => r.PostId == postId).OrderByDescending(r => r.CreatedUtc).ThenByDescending(r => r.Id).FirstOrDefaultAsync(token);
        if (run == null) return new(null, [], "NotAnalyzed");
        var rows = await RowsAsync(postId, token); var now = DateTime.UtcNow;
        if (run.State == "Obsolete" || Intelligence.ThreadHash(rows, now) != run.ContextHash) return new(run, [], "Obsolete");
        var pairs = await (from p in db.ProblemMentions.AsNoTracking() join u in db.AnalysisUnits.AsNoTracking() on p.UnitId equals u.Id
                           where u.RunId == run.Id select new { p, u.AnchorId, u.ContextIncomplete }).ToListAsync(token);
        var map = rows.Where(c => Intelligence.Available(c, now)).ToDictionary(c => c.Id, StringComparer.Ordinal);
        var cards = pairs.Select(x => Card(x.p, postId, x.AnchorId, map) is { } card
                ? card with { ContextComplete = !x.ContextIncomplete } : null).Where(c => c != null).Cast<ProblemCard>()
            .Select(c => c with { TextMode = run.PipelineVersion.Contains("-extractive/", StringComparison.Ordinal) ? "source-excerpt" : "generated-description" }).ToArray();
        return new(run, cards, run.State);
    }
    public static ProblemCard? Card(ProblemMention p, string postId, string anchorId, IReadOnlyDictionary<string, Content> rows)
    {
        try
        {
            if (!rows.TryGetValue(anchorId, out var anchor) || !rows.ContainsKey(postId)) return null;
            EvidenceView[] Resolve(EvidenceSpan[] spans) => spans.Select(s =>
            {
                if (!rows.TryGetValue(s.ContentId, out var c) || c.Version != s.Version) throw new AnalysisException("StaleEvidence");
                var text = s.Field == "title" ? c.Title : s.Field == "body" ? c.Body : null;
                if (text == null || s.Start < 0 || s.Length < 1 || s.Start > text.Length - s.Length) throw new AnalysisException("StaleEvidence");
                return new EvidenceView(c.Id, c.Version, s.Field, s.Start, s.Length, text.Substring(s.Start, s.Length), c.Permalink);
            }).ToArray();
            return new(p.Id, postId, anchorId, anchor.Source, p.Pain, p.Category, p.Industry, p.Audience, p.Job, p.Stance, p.Sentiment,
                p.SelfReported, anchor.Author, anchor.CreatedUtc, Resolve(JsonSerializer.Deserialize<EvidenceSpan[]>(p.EvidenceJson, Intelligence.Json)!),
                JsonSerializer.Deserialize<VerifiedClaim[]>(p.ClaimsJson, Intelligence.Json)!.Select(c => new ClaimView(c.Kind, c.Text, Resolve(c.Evidence))).ToArray(),
                Topic: anchor.Topic ?? rows[postId].Topic, Community: anchor.Community ?? rows[postId].Community, Kind: anchor.Kind);
        }
        catch (Exception e) when (e is AnalysisException or JsonException) { return null; }
    }
}

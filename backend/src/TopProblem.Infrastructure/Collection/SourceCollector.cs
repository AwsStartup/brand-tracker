using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class SourceCollector(ProblemDbContext db, ContentStore store, IEnumerable<IConversationSource> sources, ILogger<SourceCollector> logger, FacebookUrlResolver? facebookUrls = null)
{
    public async Task CollectAsync(Guid runId, CancellationToken token)
    {
        var run = await db.CrawlRuns.SingleAsync(r => r.Id == runId, token);
        if (run.State is not ("Queued" or "Running")) return;
        await using var lease = await CrawlExecutionLease.AcquireAsync(db, runId, token);
        if (lease == null) return;
        token = lease.Token;
        var source = sources.SingleOrDefault(s => s.Name == run.Source) ?? throw new SourceException("UnknownSource");
        run.State = "Running"; run.ErrorCode = null; run.UpdatedUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(token);
        var previousRequests = run.RequestCount;
        var budget = new RequestBudget(Math.Max(0, run.MaxRequests - previousRequests), lease.ReserveRequestAsync, lease.ValidateRequestAsync);
        var postKey = SourceIds.PostKey(run.Source, run.PostExternalId);
        var seenCursors = new HashSet<string>();
        try
        {
            while (true)
            {
                token.ThrowIfCancellationRequested();
                if (!await WorkspaceCrawlAccess.CanCollectAsync(db, run, token)) throw new SourceException("WorkspaceUnavailable");
                if (await db.CrawlRuns.Where(r => r.Id == runId).Select(r => r.CancelRequested).SingleAsync(token))
                { run.State = "Cancelled"; break; }
                if (run.Source == "facebook" && run.PostExternalId.StartsWith("url_", StringComparison.Ordinal))
                {
                    if (run.InitialFetched || facebookUrls == null) throw new SourceException("FacebookUrlResolutionUnavailable");
                    var resolved = await facebookUrls.ResolveAsync(run.PostExternalId, run.CursorJson, budget, token);
                    await using var resolvedTx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, token);
                    var reserved = await lease.FencePageAsync(db, token);
                    run.PostExternalId = resolved.Id;
                    run.SourceUrl = resolved.Url;
                    run.CursorJson = null;
                    run.RequestCount = Math.Max(reserved, previousRequests + budget.Used);
                    run.UpdatedUtc = DateTime.UtcNow;
                    postKey = SourceIds.PostKey(run.Source, run.PostExternalId);
                    await db.SaveChangesAsync(token); // Resume will not repeat a successfully resolved URL.
                    await resolvedTx.CommitAsync(token);
                    continue; // Recheck cancellation before collecting the post.
                }
                var known = (await db.Contents.Where(c => c.PostId == postKey && c.Kind == "Comment").Select(c => c.Id).ToListAsync(token)).ToHashSet();
                run.ObservedComments = known.Count;
                // The storage cap limits new comments, not fresh observations of existing rows.
                // Some sources return the post and its comments on separate pages; continue
                // within the request budget until an unseen comment actually exceeds the cap.
                if (!seenCursors.Add(run.CursorJson ?? "initial")) throw new SourceException("SourceCursorRepeated");
                if (source is not GatewayConversationSource && run.CursorJson?.StartsWith("bt-gateway-v1:", StringComparison.Ordinal) == true)
                    throw new SourceException("GatewayUnavailable");
                var page = source is GatewayConversationSource gateway
                    ? await gateway.FetchWithUrlAsync(run.PostExternalId, run.CursorJson, run.SourceUrl, budget, token)
                    : source is PostDetailsSource details
                    ? await details.FetchWithUrlAsync(run.PostExternalId, run.CursorJson, run.SourceUrl, budget, token)
                    : await source.FetchAsync(run.PostExternalId, run.CursorJson, budget, token);
                if (page.Contents.Any(c => c.Source != run.Source || c.PostId != postKey || c.Kind == "Post" && c.Id != postKey))
                    throw new SourceException("CrossThreadPayload");
                if (!run.InitialFetched && !page.Contents.Any(c => c.Id == postKey && c.Kind == "Post")) throw new SourceException("SourcePostMissing");
                var overflow = false;
                await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, token);
                var reservedRequests = await lease.FencePageAsync(db, token);
                foreach (var content in page.Contents.DistinctBy(c => c.Id))
                {
                    if (content.Kind == "Comment" && !known.Contains(content.Id))
                    {
                        if (known.Count >= run.MaxComments) { overflow = true; continue; }
                        known.Add(content.Id);
                    }
                    if (content.Kind == "Post") content.Topic = run.Topic ?? TopicClassifier.Classify(content.Title, content.Body);
                    await store.UpsertAsync(content, token);
                }
                run.InitialFetched = true;
                run.ObservedComments = known.Count;
                // A partly consumed page is re-fetched on resume and deduplicated. Never skip its remaining comments.
                if (!overflow) run.CursorJson = page.NextCursor;
                else if (source is GatewayConversationSource replay) run.CursorJson = replay.ReplayCursor(page, run.PostExternalId, run.CursorJson);
                run.PendingJson = overflow || page.NextCursor != null ? "[{\"Id\":\"page\",\"Kind\":\"cursor\"}]" : "[]";
                run.RequestCount = Math.Max(reservedRequests, previousRequests + budget.Used);
                run.UpdatedUtc = DateTime.UtcNow;
                if (overflow || page.Warning != null) { run.State = "Partial"; run.ErrorCode = overflow ? "CommentBudget" : page.Warning; }
                else if (page.NextCursor == null) run.State = "Complete";
                await db.SaveChangesAsync(token);
                await WorkspaceCrawlAccess.AdmitPageAsync(db, run, token);
                await tx.CommitAsync(token);
                if (run.State != "Running") break;
            }
        }
        catch (BudgetExceededException) { run.State = "Partial"; run.ErrorCode = "RequestBudget"; }
        catch (OperationCanceledException) when (token.IsCancellationRequested)
        { run.State = lease.StopReason is "WorkspaceUnavailable" or "CrawlCancelled" ? "Cancelled" : "Queued"; run.ErrorCode = lease.StopReason; if (lease.StopReason == null) throw; }
        catch (SourceException e)
        { run.State = e.Code is "WorkspaceUnavailable" or "CrawlCancelled" ? "Cancelled" : run.InitialFetched ? "Partial" : "Failed"; run.ErrorCode = e.Code; await lease.DeferAsync(run, e); }
        catch (Exception e) when (e is HttpRequestException or JsonException or TaskCanceledException)
        { run.State = run.InitialFetched ? "Partial" : "Failed"; run.ErrorCode = "SourceTransportFailure"; }
        catch (Exception e)
        { run.State = "Failed"; run.ErrorCode = "PersistenceFailure"; logger.LogError("Source crawl {RunId}: {Type}", runId, e.GetType().Name); throw; }
        finally
        {
            run.RequestCount = previousRequests + budget.Used;
            await lease.FinishAsync(run, run.RequestCount);
            logger.LogInformation("Source crawl {RunId}: {Source} {State}, {Count} comments, detail={Detail}", runId, run.Source, run.State, run.ObservedComments, run.ErrorCode);
        }
    }
}

using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class ThreadCollector(ProblemDbContext db, ContentStore store, IRedditClient reddit, ILogger<ThreadCollector> logger)
{
    public async Task CollectAsync(Guid runId, CancellationToken token)
    {
        var run = await db.CrawlRuns.SingleAsync(r => r.Id == runId, token);
        if (run.State is "Complete" or "Partial" or "Cancelled" or "Failed") return;
        await using var lease = await CrawlExecutionLease.AcquireAsync(db, runId, token);
        if (lease == null) return;
        token = lease.Token;
        run.State = "Running";
        await db.SaveChangesAsync(token);
        var budget = new RequestBudget(Math.Max(0, run.MaxRequests - run.RequestCount), lease.ReserveRequestAsync, lease.ValidateRequestAsync);
        var previousRequests = run.RequestCount;
        var pending = JsonSerializer.Deserialize<List<PendingItem>>(run.PendingJson) ?? [];
        var unavailable = JsonSerializer.Deserialize<HashSet<string>>(run.UnavailableJson) ?? [];
        // An explicit resume may retry items omitted by the source on the previous attempt.
        pending.AddRange(unavailable.Select(id => id.StartsWith("subtree:", StringComparison.Ordinal)
            ? new PendingItem(id[8..], "subtree") : new PendingItem(id)));
        pending = pending.Distinct().ToList();
        unavailable.Clear();
        var processed = new HashSet<PendingItem>();
        var postKey = $"reddit:t3_{run.PostExternalId}";
        try
        {
            while (true)
            {
                token.ThrowIfCancellationRequested();
                if (!await WorkspaceCrawlAccess.CanCollectAsync(db, run, token)) throw new SourceException("WorkspaceUnavailable");
                var cancelled = await db.CrawlRuns.Where(r => r.Id == runId).Select(r => r.CancelRequested).SingleAsync(token);
                if (cancelled) { run.State = "Cancelled"; break; }
                run.ObservedComments = await db.Contents.CountAsync(c => c.PostId == postKey && c.Kind == "Comment", token);
                if (run.InitialFetched && pending.Count == 0)
                { run.State = unavailable.Count == 0 ? "Complete" : "Partial"; run.ErrorCode = unavailable.Count == 0 ? null : "UnresolvedSourceItems"; break; }
                if (run.InitialFetched && run.ObservedComments >= run.MaxComments)
                { run.State = "Partial"; run.ErrorCode = "CommentBudget"; break; }
                if (run.InitialFetched && pending[0].Kind == GatewayRedditClient.PendingKind && reddit is not GatewayRedditClient)
                    throw new SourceException("GatewayUnavailable");

                var batch = !run.InitialFetched ? [] : pending[0].Kind is "subtree" or GatewayRedditClient.PendingKind ? new List<PendingItem> { pending[0] } :
                    pending.Where(i => i.Kind == "more").Take(100).ToList();
                var page = !run.InitialFetched
                    ? await reddit.FetchThreadAsync(run.PostExternalId, budget, token)
                    : await reddit.FetchMoreAsync(run.PostExternalId, batch, budget, token);
                if (!run.InitialFetched && page.Contents.All(c => c.Id != postKey)) throw new SourceException("SourcePostMissing");
                var known = (await db.Contents.Where(c => c.PostId == postKey).Select(c => c.Id).ToListAsync(token)).ToHashSet();
                var accepted = new HashSet<string>();
                var overflow = false;
                await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, token);
                var reservedRequests = await lease.FencePageAsync(db, token);
                foreach (var item in batch) { pending.Remove(item); processed.Add(item); }
                // Stable order avoids response ordering determining which comments survive a budget boundary.
                foreach (var content in page.Contents.OrderBy(c => c.Kind == "Post" ? 0 : 1).ThenBy(c => c.CreatedUtc).ThenBy(c => c.Id))
                {
                    if (content.PostId != postKey) throw new SourceException("CrossThreadPayload");
                    if (content.Kind == "Comment" && !known.Contains(content.Id) && run.ObservedComments >= run.MaxComments)
                    {
                        overflow = true;
                        if (page.Replay == null) pending.Add(new(content.ExternalId[3..]));
                        continue;
                    }
                    if (content.Kind == "Comment" && known.Add(content.Id)) run.ObservedComments++;
                    content.Topic = content.Kind == "Post" ? run.Topic ?? TopicClassifier.Classify(content.Title, content.Body) : null;
                    await store.UpsertAsync(content, token);
                    accepted.Add(content.ExternalId[3..]);
                }
                foreach (var item in overflow && page.Replay != null ? new[] { page.Replay } : page.Pending)
                {
                    if (item.Kind == "more" && known.Contains($"reddit:t1_{item.Id}")) continue;
                    if (item.Kind != GatewayRedditClient.PendingKind && processed.Contains(item)) unavailable.Add(item.Kind == "subtree" ? $"subtree:{item.Id}" : item.Id);
                    else pending.Add(item);
                }
                foreach (var item in batch.Where(i => i.Kind == "more" && !accepted.Contains(i.Id) && !pending.Any(p => p.Id == i.Id)))
                    unavailable.Add(item.Id);
                pending = pending.Distinct().ToList();
                run.InitialFetched = true;
                run.PendingJson = JsonSerializer.Serialize(pending);
                run.UnavailableJson = JsonSerializer.Serialize(unavailable);
                run.RequestCount = Math.Max(reservedRequests, previousRequests + budget.Used);
                run.UpdatedUtc = DateTime.UtcNow;
                await db.SaveChangesAsync(token);
                await WorkspaceCrawlAccess.AdmitPageAsync(db, run, token);
                await tx.CommitAsync(token);
                if (page.Warning != null)
                { run.State = "Partial"; run.ErrorCode = page.Warning; break; }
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
        {
            run.State = "Failed"; run.ErrorCode = "PersistenceFailure";
            logger.LogError("Crawl {RunId} failed with {ExceptionType}", runId, e.GetType().Name);
            throw;
        }
        finally
        {
            // Failed HTTP calls also consume quota. Pending frontier remains checkpointed in the last committed page.
            run.RequestCount = previousRequests + budget.Used;
            run.UpdatedUtc = DateTime.UtcNow;
            // Do not flush tracked content after a rolled-back page transaction.
            await lease.FinishAsync(run, run.RequestCount);
            logger.LogInformation("Crawl {RunId} state {State}, observed {Count}, requests {Requests}", run.Id, run.State, run.ObservedComments, run.RequestCount);
        }
    }
}

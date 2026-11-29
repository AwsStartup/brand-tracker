using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

internal sealed class CrmSourceReader(ProblemDbContext db)
{
    public async Task<Dictionary<Guid, CrmSourceView>> Read(Guid actor, Guid caseId, CancellationToken ct)
    {
        var sources = await db.Set<CrmEvidenceSource>().AsNoTracking().Where(x => x.UserId == actor && x.CaseId == caseId).ToArrayAsync(ct);
        var result = new Dictionary<Guid, CrmSourceView>();
        if (sources.Length == 0) return result;
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var prior = (db.RequireWorkspaceContent, db.ContentWorkspaceId, db.ContentActorId);
        var workspace = await WorkspaceContentAccess.DefaultAsync(db, actor, ct);
        var allowed = workspace != null && (!prior.RequireWorkspaceContent || prior.ContentWorkspaceId == workspace && prior.ContentActorId == actor);
        try
        {
            WorkspaceContentAccess.Bind(db, workspace, actor); var service = new CrmIntakeService(db);
            foreach (var source in sources)
            {
                var view = View("Unavailable");
                if (allowed && source.WorkspaceId == workspace)
                {
                    try
                    {
                        var scope = await service.Authorize(actor, source.BrandId, ct);
                        var current = await service.Load(actor, scope, source.PostId, source.ContentId, ct);
                        var fresh = source.ContentVersion == current.Evidence.ContentVersion && source.SourceRevision == current.Evidence.SourceRevision &&
                            source.ReviewRevision == current.Evidence.ReviewRevision && source.DependenciesJson == current.Evidence.DependenciesJson;
                        view = fresh ? View("Fresh") with { ContentId = source.ContentId, PostId = source.PostId, Quote = current.Evidence.Quote, Url = SafeUrl(current.Url) } : View("Stale");
                    }
                    catch (BusinessException e) when (e.Status is 403 or 404 or 409) { view = View(e.Status == 409 ? "ReviewChanged" : "Unavailable"); }
                }
                result[source.EvidenceId] = view;
                CrmSourceView View(string status) => new(status, null, null, source.ContentVersion, source.ReviewRevision, null, null, source.ContextIncomplete, source.SpanStart, source.SpanLength);
            }
            // Never return a quote after a mid-read access/session revocation.
            var stamp = await db.BusinessUsers.Where(x => x.Id == actor && !x.Disabled).Select(x => x.SecurityStamp).SingleOrDefaultAsync(ct);
            if (!await WorkspaceContentAccess.CurrentAsync(db, ct) || stamp == null || db.AuthenticatedActorStampHash != null && db.AuthenticatedActorStampHash != Intelligence.Hash(stamp))
                foreach (var id in result.Keys.ToArray()) result[id] = result[id] with { Status = "Unavailable", ContentId = null, PostId = null, Quote = null, Url = null };
            await tx.CommitAsync(ct);
        }
        finally { db.RequireWorkspaceContent = prior.RequireWorkspaceContent; db.ContentWorkspaceId = prior.ContentWorkspaceId; db.ContentActorId = prior.ContentActorId; }
        return result;
    }
    private static string? SafeUrl(string value) => Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https" && string.IsNullOrEmpty(uri.UserInfo) ? value : null;
}

using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record AudienceMember(string Source, string Community);
public sealed record AudienceRequest(string Name, AudienceMember[] Members);
public sealed record AudienceView(Guid Id, string Name, AudienceMember[] Members, DateTime CreatedUtc);
public sealed class ResearchAudiences(ProblemDbContext db)
{
    public static AudienceRequest Validate(AudienceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 120 || request.Members is not { Length: >= 1 and <= 30 })
            throw new ArgumentException("Use a name up to 120 characters and 1–30 source/community pairs.");
        if (request.Members.Any(m => m == null || m.Source is not ("reddit" or "reddit-archive" or "youtube" or "hackernews" or "tiktok" or "threads" or "facebook" or "fixture" or "legacy") ||
            string.IsNullOrWhiteSpace(m.Community) || m.Community.Trim().Length > 128 || m.Community.Any(char.IsControl)))
            throw new ArgumentException("Invalid source or community in audience.");
        return new(request.Name.Trim(), request.Members.Select(m => m with { Community = m.Community.Trim() })
            .DistinctBy(m => m.Source + "\n" + (m.Source == "youtube" ? m.Community : m.Community.ToUpperInvariant()), StringComparer.Ordinal).ToArray());
    }
    public async Task<AudienceView> CreateAsync(AudienceRequest request, CancellationToken ct)
    {
        request = Validate(request);
        var row = new ResearchAudience { Name = request.Name, MembersJson = JsonSerializer.Serialize(request.Members, Intelligence.Json) };
        db.ResearchAudiences.Add(row); await db.SaveChangesAsync(ct); return View(row);
    }
    public async Task<IReadOnlyList<AudienceView>> ListAsync(CancellationToken ct) =>
        (await db.ResearchAudiences.AsNoTracking().OrderByDescending(a => a.CreatedUtc).ThenBy(a => a.Id).ToListAsync(ct)).Select(View).ToArray();
    public async Task<AudienceView> GetAsync(Guid id, CancellationToken ct) =>
        await db.ResearchAudiences.AsNoTracking().SingleOrDefaultAsync(a => a.Id == id, ct) is { } row ? View(row)
            : throw new AnalysisException("AudienceNotFound");
    public async Task<bool> DeleteAsync(Guid id, CancellationToken ct) =>
        await db.ResearchAudiences.Where(a => a.Id == id).ExecuteDeleteAsync(ct) > 0;
    private static AudienceView View(ResearchAudience row) => new(row.Id, row.Name,
        JsonSerializer.Deserialize<AudienceMember[]>(row.MembersJson, Intelligence.Json)!, row.CreatedUtc);
}

public static class ResearchIntent
{
    public static readonly string[] Values = ["pain", "needs", "solutions", "counterexamples", "questions", "entities"];
    public static bool Matches(ProblemCard p, string? intent) => intent switch
    {
        null => true,
        "pain" => p.Stance == "ReportsProblem" && p.Sentiment is "Negative" or "Mixed",
        "needs" => p.Claims.Any(c => c.Kind == "Need"),
        "solutions" => p.Stance == "SuggestsSolution" || p.Claims.Any(c => c.Kind == "Solution"),
        "counterexamples" => p.Stance == "Contradicts",
        "questions" => p.Stance == "Asks",
        "entities" => p.Claims.Any(c => c.Kind == "Entity"),
        _ => false
    };
}

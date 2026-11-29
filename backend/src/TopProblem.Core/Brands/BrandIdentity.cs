namespace TopProblem.Core;

// Id is the CRM BrandId: one identity profile per brand, always owned by the same actor.
public sealed class BrandIdentityProfile : ICrmOwned
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string DefinitionJson { get; set; } = "";
    public string DefinitionHash { get; set; } = "";
    public int Revision { get; set; } = 1;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ReviewedUtc { get; set; }
}

public sealed class BrandIdentityVersion : ICrmOwned
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid BrandId { get; set; }
    public int Revision { get; set; }
    public string DefinitionJson { get; set; } = "";
    public string DefinitionHash { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed record BrandIdentityAlias(string Value, string Kind = "Alias", bool RequiresContext = false, string Status = "Candidate");
public sealed record BrandIdentityDefinition
{
    public string CanonicalName { get; init; } = "";
    public bool CanonicalRequiresContext { get; init; }
    public string ReviewStatus { get; init; } = "Draft";
    public BrandIdentityAlias[] Aliases { get; init; } = [];
    public string[] ContextTerms { get; init; } = [];
    public string[] Exclusions { get; init; } = [];
    public string[] Domains { get; init; } = [];
}
public sealed record BrandIdentityReason(string Code, string Message);
public sealed record BrandIdentityMatch(string Kind, string Value, string Origin);
public sealed record BrandIdentityDecision(string Status, BrandIdentityReason[] Reasons, BrandIdentityMatch[] Matches,
    string[] ContextMatches, string[] ExclusionMatches, bool MultipleTargets = false, bool Inherited = false);
public sealed record BrandIdentitySeed(string Query, string Origin);

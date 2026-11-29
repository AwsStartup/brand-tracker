using System.Text.Json;

namespace TopProblem.Core;

// The first workspace is an additive bridge from the existing account-owned CRM.
public sealed class Workspace
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OwnerUserId { get; set; }
    public string Name { get; set; } = "";
    public int IssueSequence { get; set; }
    public int Revision { get; set; } = 1;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class WorkspaceMembership
{
    public Guid WorkspaceId { get; set; }
    public Guid UserId { get; set; }
    public string Role { get; set; } = "Owner";
    public string Status { get; set; } = "Active";
    public string PermissionsJson { get; set; } = "";
    public string BrandScopeMode { get; set; } = "All"; // All | Selected
    public int? QuotaCapPerPeriod { get; set; }
    public Guid? InvitedByUserId { get; set; }
    public int Revision { get; set; } = 1;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class WorkspaceMemberBrand
{
    public Guid WorkspaceId { get; set; }
    public Guid UserId { get; set; }
    public Guid BrandId { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class WorkspaceInvite
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid WorkspaceId { get; set; }
    public string CodeHash { get; set; } = "";
    public string Role { get; set; } = "Responder";
    public string PermissionsJson { get; set; } = "";
    public string BrandScopeMode { get; set; } = "All"; // All | Selected
    public string BrandIdsJson { get; set; } = "[]";
    public int? QuotaCapPerPeriod { get; set; }
    public int MaxUses { get; set; } = 1;
    public int UsedCount { get; set; }
    public string Note { get; set; } = "";
    public DateTime ExpiresUtc { get; set; }
    public DateTime? RevokedUtc { get; set; }
    public Guid CreatedByUserId { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

public static class WorkspacePermissions
{
    public const string KanbanTasksOwn = "kanban.tasks.own";
    public const string KanbanCasesManage = "kanban.cases.manage";
    public const string CrmCasesResolve = "crm.cases.resolve";
    public const string EvidenceRead = "evidence.read";
    public const string EvidenceCurate = "evidence.curate";
    public const string AnalysisRun = "analysis.run";
    public const string CollectionManual = "collection.manual";
    public const string CollectionSchedule = "collection.schedule";
    public const string BrandsIdentity = "brands.identity";
    public const string WorkspaceMembers = "workspace.members";
    public const string WorkspaceBilling = "workspace.billing";

    public static readonly string[] Roles = ["Owner", "Manager", "Analyst", "Responder", "Viewer"];

    public static readonly string[] AllKeys =
    [
        KanbanTasksOwn,
        KanbanCasesManage,
        CrmCasesResolve,
        EvidenceRead,
        EvidenceCurate,
        AnalysisRun,
        CollectionManual,
        CollectionSchedule,
        BrandsIdentity,
        WorkspaceMembers,
        WorkspaceBilling
    ];

    public static readonly string[] MemberGrantableKeys =
    [
        KanbanTasksOwn,
        KanbanCasesManage,
        CrmCasesResolve,
        EvidenceRead,
        EvidenceCurate,
        AnalysisRun,
        CollectionManual,
        CollectionSchedule,
        BrandsIdentity
    ];

    public static string[] Preset(string role) => role switch
    {
        "Owner" => AllKeys,
        "Manager" => [KanbanTasksOwn, KanbanCasesManage, CrmCasesResolve, EvidenceRead, EvidenceCurate, AnalysisRun, CollectionManual, CollectionSchedule, BrandsIdentity],
        "Analyst" => [KanbanTasksOwn, KanbanCasesManage, EvidenceRead, EvidenceCurate, AnalysisRun, CollectionManual, CollectionSchedule],
        "Responder" => [KanbanTasksOwn, EvidenceRead],
        "Viewer" => [EvidenceRead],
        _ => [EvidenceRead]
    };

    public static HashSet<string> Resolve(string role, string? permissionsJson)
    {
        if (role == "Owner") return new HashSet<string>(AllKeys, StringComparer.Ordinal);
        if (!string.IsNullOrWhiteSpace(permissionsJson))
        {
            try
            {
                var parsed = JsonSerializer.Deserialize<string[]>(permissionsJson);
                if (parsed != null)
                {
                    var valid = parsed.Where(k => MemberGrantableKeys.Contains(k, StringComparer.Ordinal)).ToHashSet(StringComparer.Ordinal);
                    return valid;
                }
            }
            catch { }
        }
        return new HashSet<string>(Preset(role), StringComparer.Ordinal);
    }

    public static string SerializeCustom(string role, IEnumerable<string>? permissions)
    {
        if (role == "Owner" || permissions == null) return "";
        var normalized = permissions
            .Where(k => MemberGrantableKeys.Contains(k, StringComparer.Ordinal))
            .Distinct(StringComparer.Ordinal)
            .OrderBy(k => k, StringComparer.Ordinal)
            .ToArray();
        var preset = Preset(role).OrderBy(k => k, StringComparer.Ordinal).ToArray();
        if (normalized.SequenceEqual(preset, StringComparer.Ordinal)) return "";
        return JsonSerializer.Serialize(normalized);
    }
}

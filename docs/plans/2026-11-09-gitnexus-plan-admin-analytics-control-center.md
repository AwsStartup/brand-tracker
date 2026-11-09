# GitNexus Engineering Plan — Admin analytics control center

> Evidence pinned at76668208bdd7e1ce101f8c0f4c63d7d0658fdc0f. Deep scope previously selected by user. Index current CLI1.6.12/schema4, complete PDG. Schema2 provenance follows.

## 1. Objective
[inferred] Systematize Admin control of analytics and website functionality, starting with a complete AI configuration workflow and Twenty-based settings navigation.

## 2. Current Behaviour
[verified] SystemConfigService exposes9 groups,4 editable, providers require restart. AI options and provider are singletons in Program.cs78–90. API status captures startup values. CommentQuality.cs weights are fixed and labelled unvalidated.

## 3. Relevant Architecture
[verified] SQL stores immutable SystemConfigRevision plus CAS pointer, audit and active Admin validation. ValuesJson max4000. AI consumers share IntelligenceOptions, three provider interfaces, bounded cache and fixed official endpoints. Existing frontend uses a native view/controller within actual Twenty Admin.

## 4. GitNexus Findings
[graph] impact(IntelligenceOptions,file_path=AiProvider.cs) reports CRITICAL106 affected,89direct. context(AiProvider) identifies interface dispatch lower bound. impact(SystemConfigService) UNKNOWN0 despite source-confirmed endpoints/tests. [inferred] Preserve options type and consumers, use scoped factory to read one effective snapshot.

## 5. Statement-Level PDG Findings
[graph] pdg_query(controls,Append) confirms publish controls pointer update at126. Initial file:Append anchor was empty and corrected to symbol. [verified] Source113–130 validates expected revision, locks, rechecks active Admin and atomically writes revision/pointer/audit. Apply identical ordering to encrypted provider policy.

## 6. Proposed Changes
[inferred] Add separate intelligence-config command endpoint with strict flat fields, enabled/extraction/embedding/Jev settings, token/context/timeout bounds, Jev confidence. API keys use keep/replace/clear operations, are encrypted with persisted DataProtection keys, and never returned. Persist complete encrypted options in existing revision table with explicit size bound. Server validate checks configuration syntax and readiness without network calls.
[inferred] Add scoped runtime options and provider registrations sharing one SQL snapshot. Keep startup fallback when no published provider revision. Include config revision in model revision identity to invalidate cross-revision reuse. Existing scopes finish with captured values. Shared HttpClient transport retains connection pooling. Embedding cache becomes scope-local.
[inferred] Replace settings view with React Twenty center, group navigation, settings/history tabs, reviewed publish/rollback dialog, masked secret state and explicit status. Codex owns controller actor/route fences and integration. Retain group tab IDs used by recovery panel navigation.

## 7. Implementation Sequence
1. Commit this plan and assign UI batches to actual Gemini4Argon in isolated workspace.
2. Implement encrypted provider policy, Admin endpoints, catalogue and scoped runtime integration. Add SQL/security/concurrency/runtime tests.
3. Integrate Twenty settings center and controller, build assets and browser QC. Convert settings history and confirmation to tabs/dialogs.
4. Run full suite and existing Admin regression. Deploy existing schema, read-only local smoke, record limitations and config-domain roadmap. Commit logical batches, final compare and push main.

## 8. Test Strategy
[inferred] Concrete scenarios and runnable commands in §11. SQL disposable DB handles mutations. Production smoke reads only. Fake HTTP validates provider integration without paid requests. Browser coverage includes secret concealment, dialog focus/Escape, keyboard tabs, stale responses and compact dark/light.

## 9. Risk and Impact Analysis
[verified]89direct options dependencies span AI extraction, discovery, retrieval, topic synthesis and tests. Preserve constructor compatibility. [inferred] All runtime service consumers must resolve same scoped options. Audit contains revision/hash only. Disabled credentials remain encrypted. Key loss must fail closed. Existing DataProtection volume required. Publish never mutates active object or old revisions.

## 10. Files Expected to Change
The exact initial implementation files are listed in §11. New tests, deployment/QC documentation and regenerated assets accompany these changes.

## 11. Reusable Implementation Context
```json
{
  "implementation_context": {
    "task_summary": "Admin analytics control center, runtime AI configuration and Twenty tabs/dialogs",
    "acceptance_criteria": [
      "Admin can validate/draft/publish/rollback AI providers, credentials, token/context/time budgets and Jev confidence",
      "Secrets encrypted at rest, never in read/action/audit payloads, keys support keep/replace/clear",
      "Next DI operation scope sees published config; same scope stays consistent",
      "Actual Gemini4Argon implements Twenty configuration tabs and review dialog",
      "Actor/route fencing, responsive keyboard and light/dark browser checks, SQL regression and main push"
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "76668208bdd7e1ce101f8c0f4c63d7d0658fdc0f",
      "generated_plan_path": "docs/plans/2026-11-09-gitnexus-plan-admin-analytics-control-center.md",
      "global_dirty_digest": {
        "algorithm": "sha256",
        "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
        "value": "0a9c85780067d9afcd0764f307b60891e3cee927ee11eaeb5ec7826d10fd82cd"
      },
      "cited_path_manifest": [
        {
          "path": "AGENTS.md",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7997269be3131a46808fd2e6600b211c53d4a38ddb133c02117c9247ab714a6c",
          "index_digest": "sha256:7997269be3131a46808fd2e6600b211c53d4a38ddb133c02117c9247ab714a6c",
          "worktree_digest": "sha256:7997269be3131a46808fd2e6600b211c53d4a38ddb133c02117c9247ab714a6c",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/Program.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:0e8787fe0b0935cd45199ca7057ede7c5241fd7b68e8a7330d40ff2f40601f1f",
          "index_digest": "sha256:0e8787fe0b0935cd45199ca7057ede7c5241fd7b68e8a7330d40ff2f40601f1f",
          "worktree_digest": "sha256:0e8787fe0b0935cd45199ca7057ede7c5241fd7b68e8a7330d40ff2f40601f1f",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/SystemConfigEndpoints.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:0830fac042e3f9ccfa9a48cebd50c569fd52acb1734b76af77873fcf2e4370e2",
          "index_digest": "sha256:0830fac042e3f9ccfa9a48cebd50c569fd52acb1734b76af77873fcf2e4370e2",
          "worktree_digest": "sha256:0830fac042e3f9ccfa9a48cebd50c569fd52acb1734b76af77873fcf2e4370e2",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Core/CommentQuality.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:eb3debd4dab87c3d803e17a1fd68bd90d56c94d7a9693f60bab4bbf44ca7e63f",
          "index_digest": "sha256:eb3debd4dab87c3d803e17a1fd68bd90d56c94d7a9693f60bab4bbf44ca7e63f",
          "worktree_digest": "sha256:eb3debd4dab87c3d803e17a1fd68bd90d56c94d7a9693f60bab4bbf44ca7e63f",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/AiProvider.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:8decc2f22c33e8361e8b04e2cac555a2a2c2c114d5a6dcf93c222ec4eb98e262",
          "index_digest": "sha256:8decc2f22c33e8361e8b04e2cac555a2a2c2c114d5a6dcf93c222ec4eb98e262",
          "worktree_digest": "sha256:8decc2f22c33e8361e8b04e2cac555a2a2c2c114d5a6dcf93c222ec4eb98e262",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/EvidencePolicyModel.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:864ed2696b13994ccfa4fc4914ecd92dbb287e52619b270a0eff117356066e2d",
          "index_digest": "sha256:864ed2696b13994ccfa4fc4914ecd92dbb287e52619b270a0eff117356066e2d",
          "worktree_digest": "sha256:864ed2696b13994ccfa4fc4914ecd92dbb287e52619b270a0eff117356066e2d",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/JevTriage.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:1ddb66263b822c9f4f8a6f908c590ba42f9fec6d1f04497c8710048e31986b4c",
          "index_digest": "sha256:1ddb66263b822c9f4f8a6f908c590ba42f9fec6d1f04497c8710048e31986b4c",
          "worktree_digest": "sha256:1ddb66263b822c9f4f8a6f908c590ba42f9fec6d1f04497c8710048e31986b4c",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/tests/TopProblem.Tests/EvidencePolicyTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:5ea99915613ce3e1b15ecd2e46b156a45409a491337de7ff9acfea4cf5ee6768",
          "index_digest": "sha256:5ea99915613ce3e1b15ecd2e46b156a45409a491337de7ff9acfea4cf5ee6768",
          "worktree_digest": "sha256:5ea99915613ce3e1b15ecd2e46b156a45409a491337de7ff9acfea4cf5ee6768",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/admin/package.json",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:9578218d83f34fb0c49614a63ee41a9ad5bcb339481bbf85d0e4334799a31cd8",
          "index_digest": "sha256:9578218d83f34fb0c49614a63ee41a9ad5bcb339481bbf85d0e4334799a31cd8",
          "worktree_digest": "sha256:9578218d83f34fb0c49614a63ee41a9ad5bcb339481bbf85d0e4334799a31cd8",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/admin/src/main.tsx",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:94f6f5427533429d3e42846f2e417eafd8be4787ed8d9196640455e8f79aea11",
          "index_digest": "sha256:94f6f5427533429d3e42846f2e417eafd8be4787ed8d9196640455e8f79aea11",
          "worktree_digest": "sha256:94f6f5427533429d3e42846f2e417eafd8be4787ed8d9196640455e8f79aea11",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/system-config-controller.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:f6aa2ad6aba53c35def3ac3111495590f0bdb65afd322e36d8ce2e87dfa5d67c",
          "index_digest": "sha256:f6aa2ad6aba53c35def3ac3111495590f0bdb65afd322e36d8ce2e87dfa5d67c",
          "worktree_digest": "sha256:f6aa2ad6aba53c35def3ac3111495590f0bdb65afd322e36d8ce2e87dfa5d67c",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "SystemConfigService",
        "file": "backend/src/TopProblem.Api/SystemConfigEndpoints.cs",
        "lines": "41-131",
        "role": "existing catalogue and CAS pattern"
      },
      {
        "symbol": "IntelligenceOptions",
        "file": "backend/src/TopProblem.Infrastructure/AiProvider.cs",
        "lines": "17-38",
        "role": "effective runtime options, preserve contract"
      }
    ],
    "related_symbols": [
      {
        "symbol": "AiProvider",
        "relationship": "runtime consumer",
        "relevance": "all three AI interfaces must share scope snapshot"
      }
    ],
    "execution_path": [
      "Admin validated command",
      "transaction lock and active admin recheck",
      "encrypted immutable revision and CAS pointer plus audit",
      "next request/worker DI scope reads published snapshot",
      "provider and retrieval use same snapshot"
    ],
    "pdg_constraints": [
      {
        "description": "Append publish guard controls pointer update, audit and commit remain same transaction",
        "affected_statements": [
          "backend/src/TopProblem.Api/SystemConfigEndpoints.cs:126"
        ],
        "implementation_consequence": "Mirror existing transaction and CAS semantics for provider secrets"
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "append-only revisions and pointer CAS",
        "example_location": "backend/src/TopProblem.Api/SystemConfigEndpoints.cs:113",
        "usage_guidance": "preserve auth within lock and revision conflicts"
      }
    ],
    "files_to_modify": [
      {
        "file": "backend/src/TopProblem.Api/Program.cs",
        "symbols": [],
        "intended_change": "scoped AI registration and live status"
      },
      {
        "file": "backend/src/TopProblem.Api/SystemConfigEndpoints.cs",
        "symbols": [
          "List"
        ],
        "intended_change": "provider catalogue"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/IntelligenceConfiguration.cs",
        "symbols": [],
        "intended_change": "new encrypted snapshot reader and scoped DI registration"
      },
      {
        "file": "backend/src/TopProblem.Api/IntelligenceConfigurationService.cs",
        "symbols": [],
        "intended_change": "new command service and endpoint with redacted receipts"
      },
      {
        "file": "frontend/admin/src/ConfigurationCenter.tsx",
        "symbols": [],
        "intended_change": "new actual Gemini Twenty UI"
      },
      {
        "file": "frontend/admin/src/configuration-center.css",
        "symbols": [],
        "intended_change": "scoped styles"
      },
      {
        "file": "frontend/admin/src/configuration-contracts.ts",
        "symbols": [],
        "intended_change": "typed contract"
      },
      {
        "file": "frontend/admin/src/main.tsx",
        "symbols": [],
        "intended_change": "new view factory"
      },
      {
        "file": "frontend/public/system-config-controller.js",
        "symbols": [],
        "intended_change": "actor-safe API bridge and provider routing"
      },
      {
        "file": "frontend/public/admin-workspace.js",
        "symbols": [],
        "intended_change": "cache version"
      },
      {
        "file": "frontend/admin/build-manifest.json",
        "symbols": [],
        "intended_change": "regenerate with output assets"
      }
    ],
    "tests": [
      {
        "file": "backend/tests/TopProblem.Tests/IntelligenceConfigurationTests.cs",
        "scenarios": [
          "invalid ranges/provider/model/secret operation rejected",
          "draft leaves runtime unchanged, publish activates next scope, rollback appends",
          "same snapshot immutable across publish",
          "concurrent publish exactly one winner",
          "inactive/non-admin forbidden, reads/actions/audit redact secrets",
          "missing protection key fails closed",
          "official provider request gets new configured model/key via fake transport"
        ]
      },
      {
        "file": "frontend/tests/configuration-center-ui.cjs",
        "scenarios": [
          "tabs keyboard and history dialog",
          "publish review and secret masking",
          "stale response after actor/route change ignored",
          "390/768/1440 light dark no overflow"
        ]
      }
    ],
    "verification_commands": [
      "npm --prefix frontend/admin run check",
      "npm --prefix frontend/admin run build",
      "./scripts/dev.sh test",
      "node frontend/tests/admin-workspace-ui.cjs",
      "node frontend/tests/configuration-center-ui.cjs"
    ],
    "risks": [
      "IntelligenceOptions impact CRITICAL106 including89direct constructors/readers/tests; preserve type defaults/validation, change registration only",
      "DI/interface graph incomplete, source authoritative",
      "Per-scope embedding cache reduces cross-request hits, preserves within-job cache and avoids cross-revision reuse",
      "ValuesJson max4000 enforce encrypted size"
    ],
    "assumptions": [
      "User already selected Deep and actual Gemini4Argon and authorized commit/push",
      "OpenAI/Gemini extraction+embedding and TypeSafe Jev are existing supported providers",
      "No new arbitrary provider URLs needed, verify existing fixed endpoints"
    ],
    "open_questions": [],
    "avoid": [
      "Never print credentials or put them in browser storage or catalogue/history",
      "Never mutate singleton options in flight",
      "Preserve CRM ownership and existing persisted purposes",
      "No paid live AI calls during QC",
      "No claims that heuristic weights or ML training have been validated"
    ]
  }
}
```

## 12. Assumptions and Open Questions
[assumed] Existing OpenAI/Gemini/TypeSafe providers satisfy this first batch. Additional providers require an explicit validated adapter.
[inferred] Remaining requested phases are tracked after this batch. A2 adds versioned comment-priority weights with replay comparison and labelled evaluation. A3 adds local semantic model/reranker lifecycle, health, index compatibility and rollback. A4 inventories brand keyword rules, collection/source sessions, website presentation/content, products and delivery with owner, effective timing and audit. A5 replaces remaining long disclosures across user conversation/graph and Admin tables with inspectors, tabs or dialogs. These phases remain visible in the product roadmap and are not claimed complete by this release.

## 13. Definition of Done
All six acceptance criteria in §11 verified for this vertical batch, with actual Gemini receipt, SQL/browser results, deployed smoke and commit/push. Remaining phases explicitly reported.

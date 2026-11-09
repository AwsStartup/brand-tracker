# GitNexus Engineering Plan — Comment quality policy preview

> Evidence9b0448ac5168243ff794192e038c539d07be70f8, current CLI1.6.12/schema4 complete index. Deep continuation A2. Schema2 provenance in §11.

## 1. Objective
[inferred] Admin controls comment ranking and diversity weights with version history and before/after preview.
## 2. Current Behaviour
[verified] CommentQuality.Assess hardcodes feature coefficients10/10/10/7.5/10/5. Select hardcodes seed bonus8 and diversity penalties65/12/8. Results label heuristic-unvalidated. Existing config quality group is Planned.
## 3. Relevant Architecture
[verified] Graph, legacy extraction, automatic research and reviewed synthesis all call Assess. ResearchReuse keys include fixed algorithm version. SystemConfigService provides immutable revisions, CAS pointer, Admin/audit/rollback. AI settings use scoped options.
## 4. GitNexus Findings
[graph] impact Assess HIGH11total5direct. Select LOW5 lowerbound due common Select receiver uncertainty. context Assess and source checks account for endpoint,graph,research,reviewed and legacy dependencies. Navigation query identifies research and intelligence endpoint flows.
## 5. Statement-Level PDG Findings
[graph] Symbol-qualified Select probe unresolved, file-anchored controls probed. [verified] Source101–126 preserves diversity reserves before marginal fill and excludes empty text. Only coefficients are configurable in this release.
## 6. Proposed Changes
[inferred] Immutable10field policy with finite half-step weights. Feature weights0..30, engagement0..10, seed0..30, duplicate0..100, branch/author0..30. Defaults match existing arithmetic. Hash canonical policy and include custom method identity in assessments. Report retains policy for consistent Select.
[inferred] SQL scoped reader, Admin quality catalogue and strict normalization reuse existing CAS transaction. All runtime callers receive same immutable scope policy. Research reuse and legacy pipeline include effective identity. Static helpers accept optional policy for source/test compatibility. Existing human-reviewed snapshots remain human-selected, policy affects annotations only.
[inferred] Admin preview receives title, supplied sample rows, candidate values and expected revision. Bound1..100rows, body<=2000, total<=50000chars, limit1..50. Compare current/candidate priority/rank/selected and roles with hashes. Local CPU only, no writes, no corpus fetch. Reject invalid/cyclic parents? Cycles are accepted and disclosed as incomplete context by existing scorer. Foreign parents remain incomplete.
[inferred] Actual Gemini writes new Twenty comparison view/CSS from typed contract. Codex integrates quality tabs and existing form state, invalidates old comparison on changes and fences route/actor responses.
## 7. Implementation Sequence
1. Commit plan, assign Gemini bounded preview tasks.
2. Core policy, scoped SQL reader, Admin publish and CPU preview, consumer/fingerprint propagation and regression tests.
3. Integrate UI and typed callbacks, build outputs, browser QC, then full suite.
4. Deploy same schema locally, read-only smoke, docs and receipts, staged gates, final compare, push main.
## 8. Test Strategy
[inferred] Explicit cases in context pack. SQL disposable fixtures handle writes, fake models handle analysis. Browser fixtures prove request shape, changed input invalidation and responsive tab workflow. Existing default-quality tests gate parity.
## 9. Risk and Impact Analysis
[verified]5direct Assess dependencies listed in §4 require policy propagation. [inferred] Default constructors and methods retain optional arguments. Policy hash invalidates cache when weights change. No schema migration. Existing queued legacy pipeline already rejects settings mismatch.
## 10. Files Expected to Change
§11 exact files, new test files, generated Admin assets and targeted contract/QC documentation.
## 11. Reusable Implementation Context
```json
{
  "implementation_context": {
    "task_summary": "Admin versioned comment scoring and diversity weights with supplied-sample before/after preview",
    "acceptance_criteria": [
      "Default outputs unchanged",
      "Validated SQL draft publish rollback for10weights",
      "Same scope consistent across graph,research,legacy extraction; reuse and methods fingerprint policy",
      "Admin CPU-only preview with bounded supplied samples, unknown metrics preserved, no writes or provider calls",
      "Actual Gemini Twenty preview panel plus keyboard/responsive/error QC",
      "Full tests and local deployment plus logical commits and main push"
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "9b0448ac5168243ff794192e038c539d07be70f8",
      "generated_plan_path": "docs/plans/2026-11-09-gitnexus-plan-comment-quality-policy-preview.md",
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
          "path": "backend/src/TopProblem.Api/IntelligenceConfiguration.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b2e5d5c0d62e0baef4203b8092ff321f8fe42b83c606d048566c158f6ee4d81a",
          "index_digest": "sha256:b2e5d5c0d62e0baef4203b8092ff321f8fe42b83c606d048566c158f6ee4d81a",
          "worktree_digest": "sha256:b2e5d5c0d62e0baef4203b8092ff321f8fe42b83c606d048566c158f6ee4d81a",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/IntelligenceEndpoints.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:21f78cdb920bd8fa29594cbaf4a3f931cb9f91dad691406ca44cbcba792cce31",
          "index_digest": "sha256:21f78cdb920bd8fa29594cbaf4a3f931cb9f91dad691406ca44cbcba792cce31",
          "worktree_digest": "sha256:21f78cdb920bd8fa29594cbaf4a3f931cb9f91dad691406ca44cbcba792cce31",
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
          "head_digest": "sha256:2a6a0960ed1793be376ede54d3c34cfbf5ceb938c0486c5145a2e4ddeb4dd4bd",
          "index_digest": "sha256:2a6a0960ed1793be376ede54d3c34cfbf5ceb938c0486c5145a2e4ddeb4dd4bd",
          "worktree_digest": "sha256:2a6a0960ed1793be376ede54d3c34cfbf5ceb938c0486c5145a2e4ddeb4dd4bd",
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
          "path": "backend/src/TopProblem.Infrastructure/ConversationGraph.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:5936b27e3f70b9a3ba54b0426830bd82de35aed77d62b130dbff6a8cf14ca4a2",
          "index_digest": "sha256:5936b27e3f70b9a3ba54b0426830bd82de35aed77d62b130dbff6a8cf14ca4a2",
          "worktree_digest": "sha256:5936b27e3f70b9a3ba54b0426830bd82de35aed77d62b130dbff6a8cf14ca4a2",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/ResearchAnswers.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:47c742837d1358d826c2ae6a780a7bbe785556910eaa384da0c5fc8073cd50f4",
          "index_digest": "sha256:47c742837d1358d826c2ae6a780a7bbe785556910eaa384da0c5fc8073cd50f4",
          "worktree_digest": "sha256:47c742837d1358d826c2ae6a780a7bbe785556910eaa384da0c5fc8073cd50f4",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/ResearchReuse.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:6de3548c3c3d724ca3545d83ab19b83834ec43c7ad71042e8cf4c3f59db67d4a",
          "index_digest": "sha256:6de3548c3c3d724ca3545d83ab19b83834ec43c7ad71042e8cf4c3f59db67d4a",
          "worktree_digest": "sha256:6de3548c3c3d724ca3545d83ab19b83834ec43c7ad71042e8cf4c3f59db67d4a",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/ReviewedEvidenceSynthesis.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7f976e36ff1a480de0d850a7ab42b42486d4cd651f007c75a70f7eceaa6fa3e8",
          "index_digest": "sha256:7f976e36ff1a480de0d850a7ab42b42486d4cd651f007c75a70f7eceaa6fa3e8",
          "worktree_digest": "sha256:7f976e36ff1a480de0d850a7ab42b42486d4cd651f007c75a70f7eceaa6fa3e8",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/ThreadIntelligence.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:87bc1c4ccb0236db836a45e71060f8a28ae0c56c50dcdbded32ea144fdbaf518",
          "index_digest": "sha256:87bc1c4ccb0236db836a45e71060f8a28ae0c56c50dcdbded32ea144fdbaf518",
          "worktree_digest": "sha256:87bc1c4ccb0236db836a45e71060f8a28ae0c56c50dcdbded32ea144fdbaf518",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/tests/TopProblem.Tests/CommentQualityTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:27664814b1fa975d15e7aba267d84d28a0e42ca884d1083e4b08db5070d0c12d",
          "index_digest": "sha256:27664814b1fa975d15e7aba267d84d28a0e42ca884d1083e4b08db5070d0c12d",
          "worktree_digest": "sha256:27664814b1fa975d15e7aba267d84d28a0e42ca884d1083e4b08db5070d0c12d",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/admin/src/ConfigurationCenter.tsx",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b9adf34ad1dc64538eed902e7aae2ecbdbbce896c5fe774fa98869a2499330b7",
          "index_digest": "sha256:b9adf34ad1dc64538eed902e7aae2ecbdbbce896c5fe774fa98869a2499330b7",
          "worktree_digest": "sha256:b9adf34ad1dc64538eed902e7aae2ecbdbbce896c5fe774fa98869a2499330b7",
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
          "head_digest": "sha256:9aa2fb15bc95cd78c51a86cd7ce2229c9f6c8c94c06ea97661fef467ae81d5d5",
          "index_digest": "sha256:9aa2fb15bc95cd78c51a86cd7ce2229c9f6c8c94c06ea97661fef467ae81d5d5",
          "worktree_digest": "sha256:9aa2fb15bc95cd78c51a86cd7ce2229c9f6c8c94c06ea97661fef467ae81d5d5",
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
          "head_digest": "sha256:159a590c99361ec0a0935f2a62b5c61b2e44b2f58aa3ebb1b7f83d69cc0414d7",
          "index_digest": "sha256:159a590c99361ec0a0935f2a62b5c61b2e44b2f58aa3ebb1b7f83d69cc0414d7",
          "worktree_digest": "sha256:159a590c99361ec0a0935f2a62b5c61b2e44b2f58aa3ebb1b7f83d69cc0414d7",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "Assess",
        "file": "backend/src/TopProblem.Core/CommentQuality.cs",
        "lines": "22-98",
        "role": "scoring"
      },
      {
        "symbol": "Select",
        "file": "backend/src/TopProblem.Core/CommentQuality.cs",
        "lines": "101-126",
        "role": "diversity"
      },
      {
        "symbol": "SystemConfigService",
        "file": "backend/src/TopProblem.Api/SystemConfigEndpoints.cs",
        "lines": "41-132",
        "role": "CAS revisions"
      }
    ],
    "related_symbols": [
      {
        "symbol": "ResearchReuse.Key",
        "relationship": "identity",
        "relevance": "avoid stale answer reuse"
      }
    ],
    "execution_path": [
      "Admin quality normalization and append CAS",
      "scoped quality snapshot read",
      "assessment scores and hash",
      "Select uses same report policy",
      "research key and legacy pipeline identify policy",
      "preview current versus supplied candidate without saving"
    ],
    "pdg_constraints": [
      {
        "description": "Select reserves seed, counterpoint/solution/experience and uncertain contributions before marginal diversity filling",
        "affected_statements": [
          "backend/src/TopProblem.Core/CommentQuality.cs:108-124"
        ],
        "implementation_consequence": "Only change numeric coefficients, preserve reserve and evidence guards"
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "append-only config pointer CAS",
        "example_location": "backend/src/TopProblem.Api/SystemConfigEndpoints.cs",
        "usage_guidance": "reuse Normalize/Save/Rollback and audit"
      }
    ],
    "files_to_modify": [
      {
        "file": "backend/src/TopProblem.Core/CommentQuality.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Core/CommentQualityPolicy.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/QualityPolicies.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Api/QualityPolicyPreview.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Api/SystemConfigEndpoints.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Api/IntelligenceConfiguration.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Api/IntelligenceEndpoints.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Api/Program.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/AiProvider.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/ThreadIntelligence.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/ResearchAnswers.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/ConversationGraph.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/ReviewedEvidenceSynthesis.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/ResearchReuse.cs",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "frontend/admin/src/QualityComparison.tsx",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "frontend/admin/src/quality-comparison.css",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "frontend/admin/src/quality-contracts.ts",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "frontend/admin/src/ConfigurationCenter.tsx",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "frontend/admin/src/configuration-contracts.ts",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "frontend/public/system-config-controller.js",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "frontend/admin/src/main.tsx",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "frontend/public/admin-workspace.js",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      },
      {
        "file": "frontend/public/index.html",
        "symbols": [],
        "intended_change": "quality policy integration or preview UI"
      }
    ],
    "tests": [
      {
        "file": "backend/tests/TopProblem.Tests/QualityPolicyTests.cs",
        "scenarios": [
          "default parity and custom scoring/diversity deterministic",
          "missing unknown nonfinite outofrange rejected",
          "SQL publish scope capture rollback and concurrent conflict",
          "cache key graph trace reflect policy",
          "preview bounded cycle foreignparent unknownmetrics auth stale revision no writes"
        ]
      },
      {
        "file": "frontend/tests/quality-comparison-ui.cjs",
        "scenarios": [
          "explicit preview only",
          "current candidate rows and selection visible",
          "changing inputs invalidates previous result",
          "error/retry tab keyboard light dark narrow widths",
          "route actor fences inherited configuration controller"
        ]
      }
    ],
    "verification_commands": [
      "npm --prefix frontend/admin run check",
      "npm --prefix frontend/admin run build",
      "./scripts/dev.sh test",
      "node frontend/tests/admin-workspace-ui.cjs",
      "node frontend/tests/configuration-center-ui.cjs",
      "node frontend/tests/quality-comparison-ui.cjs"
    ],
    "risks": [
      "Assess HIGH5direct11total; source callers fully accounted: endpoint,graph,research,reviewed,legacy",
      "Quality weights are selection hints with unvalidated heuristic status",
      "No database schema change",
      "Scope snapshot consistency and cached reuse identity"
    ],
    "assumptions": [
      "User previously chose Deep, actual Gemini4Argon and commit/push",
      "Supplied samples preview supports real runtime scorer without reading customer corpus"
    ],
    "open_questions": [],
    "avoid": [
      "No arbitrary classification label edits or weakened human evidence requirements",
      "No paid provider calls in QC",
      "No claims of trained or calibrated ML accuracy",
      "No rewriting existing plans"
    ]
  }
}
```

## 12. Assumptions and Open Questions
[assumed] Supplied-sample preview is the first evaluation UI. Results measure changes in selection. Ground-truth calibration, editable language rules, ML model lifecycle and public website configuration follow the existing roadmap.

## 13. Definition of Done
All acceptance criteria in §11 verified, pushed and local smoke complete. Evaluation status remains explicit.

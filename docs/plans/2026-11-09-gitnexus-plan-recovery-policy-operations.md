# GitNexus Engineering Plan — Recovery policy and operations

> Continue R2/R6 after completed Twenty Admin release. Evidence HEAD3821dfca765fd75d3bdbee913c87abe424f27c16; current complete CLI1.6.12/schema4 index.
> Deep execution plan; schema2 provenance and sorted cited manifest in §11; exact generated path excluded.

## 1. Objective
[inferred] Admin cấu hình khôi phục có phiên bản và xem số liệu phiên thật trên trang Cấu hình dữ liệu & AI hiện có; phiên đang chạy giữ chính sách đã chốt.

## 2. Current Behaviour
[verified] CrawlExecutionLease dùng3 lần/6 giờ, lease90s và heartbeat15s. Defer chặn live/human-action/budget; Finish có shutdown retry30s. CrawlRecovery xét50ứng viên; DTO dùng max3.
[verified] SystemConfigService có strict allowlist và draft/publish/rollback CAS/audit. Admin có11 trang với actual Twenty UI2.56.0/React19.3.1. Lô thay Minia đã hoàn tất và không chạy lại.

## 3. Relevant Architecture
[verified] Giữ run lock/token/page transaction/admission hiện có. Config mới dùng pointer+revision append-only, cùng cơ chế bảo vệ Admin/CSRF. Aggregate endpoint chỉ đọc metadata của non-live jobs.

## 4. GitNexus Findings
[graph] Acquire LOW2direct (hai collector); Due LOW1; Status LOW1 API; Normalize LOW3 (save/rollback/map); List LOW1 map. Defer UNKNOWN đã đối chiếu hai catch collector; Finish có callback không resolve đầy đủ.
[graph] CrawlRun CRITICAL28direct/13flows. [verified] Thêm trường nullable không đổi constructor/hợp đồng cũ; full suite và migration giữ dữ liệu là gate bắt buộc.

## 5. Statement-Level PDG Findings
[graph] File-anchored controls của lease đã truy vấn trước lập kế hoạch; source xác nhận guard state/lease/not-before và quyền/cancel đi trước token Running. [verified] Defer allowlist/human-action check đi trước schedule; Finish token/lease/cancel có quyền ưu tiên. [inferred] Pinning phải ở transaction giữ khóa; policy không mở rộng quyền hay ngân sách.

## 6. Proposed Changes
[inferred] Kind recovery gồm maxAutomaticAttempts0..5, windowMinutes15..1440, maintenanceBatchSize1..50; mặc định3/360/50. Giá trị0 dừng tự tiếp tục cho cycle mới, không hủy phiên đang chạy. Không cấu hình token/heartbeat/source auth.
[inferred] Thêm nullable RecoveryPolicyRevision/RecoveryMaxAttempts/RecoveryWindowMinutes. First run và explicit manual resume chốt current revision; job đã có deadline/token/attempt/nexttime giữ legacy defaults và nguyên deadline. Automatic continuation giữ snapshot. Status bổ sung revision/window và max đã chốt.
[inferred] GET /api/admin/collection/recovery tổng hợp current-state non-live: Queued,Running(lease valid),Deferred,Due,ExpiredLease,Unconfirmed,Partial,Failed,Complete,Cancelled,Other; tổng và theo nguồn. Không chứa URL/query/token/customer ID; không nhận action.
[inferred] Gemini4Argon trực tiếp làm read-only Twenty RecoveryOperations view+CSS; Codex controller mount cùng system-config route, nút sang tab chính sách hiện có; no auto polling, actor/route invalidation. Không tạo UI publish thứ hai.

## 7. Implementation Sequence
1. Commit plan; branch. Giao Gemini view R01–R06 với hợp đồng typed, không corpus/secrets.
2. Thêm policy/snapshot fields, pinning và aggregation, kind validation/API, migration additive. Kiểm thử SQL/API và RED→GREEN thay policy không đổi cycle đang chạy.
3. Tích hợp view/controller, dựng bundle, browser QC policy/aggregate/error/actor/mobile; hồi quy Admin và collection.
4. Full suite; backup/checksum/verify; Docker+read-only smoke, unchanged corpus. Commit backend/UI/docs qua staged gates; final compare/current graph/clean; mainFF+push.

## 8. Test Strategy
[inferred] Kịch bản cụ thể nằm trong tests pack. Kiểm tra snapshot revision/window/cap, cap0, legacy, shutdown, manual resume, aggregate exclusive/sum/no-sensitive, no mutation and auth. Thay mock bằng SQL disposable cho policy/concurrency.

## 9. Risk and Impact Analysis
[verified]28direct CrawlRun dependents gồm API/import/batch/live/refresh/collector/tests; giữ defaults/constructors. [inferred] Không thay source permit, quota hoặc clockfencing. New policy scan bound áp dụng tick tiếp theo; các cap/window của job đã chốt giữ nguyên. Aggregate snapshot không chứng nhận worker hoặc coverage.

## 10. Files Expected to Change
[inferred] §11 files_to_modify liệt kê chính xác backend, migration, new UI/controller và tests; không sửa source adapters, CRM ownership hay kế hoạch cũ.

## 11. Reusable Implementation Context
```json
{
  "implementation_context": {
    "task_summary": "Continue R2/R6: revisioned Admin recovery policy pinned per run and aggregate recovery operations panel in existing Twenty Admin system-config page",
    "acceptance_criteria": [
      "Strict recovery policy draft/validate/publish/rollback uses existing CAS/audit/active-Admin/CSRF",
      "Default behavior3attempts/360minutes/50candidates remains compatible",
      "New or explicitly manually resumed run captures maxAttempts/window/revision; running/deferred legacy retains original effective limits/deadline",
      "Max0 disables automatic retries, human/challenge/live exclusions unchanged, spent budgets/cursor/grants/fencing preserved",
      "Admin-only aggregate endpoint uses SQL current state, excludes live, no query/content/token/actor IDs",
      "Gemini4Argon directly implements Twenty read-only operations panel, real counts/unknown/snapshot timestamp, no new route",
      "SQL and browser tests plus full suite, backup/Docker/clean staged gates and main push"
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "3821dfca765fd75d3bdbee913c87abe424f27c16",
      "generated_plan_path": "docs/plans/2026-11-09-gitnexus-plan-recovery-policy-operations.md",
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
          "path": "backend/src/TopProblem.Api/Endpoints.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b3580a88a0a202eb6c84952d881be3c1568d21d9754e9428deaacb2f9d64f4c9",
          "index_digest": "sha256:b3580a88a0a202eb6c84952d881be3c1568d21d9754e9428deaacb2f9d64f4c9",
          "worktree_digest": "sha256:b3580a88a0a202eb6c84952d881be3c1568d21d9754e9428deaacb2f9d64f4c9",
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
          "head_digest": "sha256:f3ae02d4c1ee67c180298a83a1578086a765c236657736f480a3b07d66f345cf",
          "index_digest": "sha256:f3ae02d4c1ee67c180298a83a1578086a765c236657736f480a3b07d66f345cf",
          "worktree_digest": "sha256:f3ae02d4c1ee67c180298a83a1578086a765c236657736f480a3b07d66f345cf",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Core/EvidencePolicy.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7ddc207bbe95f26c51fc49e9722dd7facd8bf5441a661ef4e18dbfad221babb1",
          "index_digest": "sha256:7ddc207bbe95f26c51fc49e9722dd7facd8bf5441a661ef4e18dbfad221babb1",
          "worktree_digest": "sha256:7ddc207bbe95f26c51fc49e9722dd7facd8bf5441a661ef4e18dbfad221babb1",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Core/Models.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d98507b9b2abad5eeefe1577c60666db3cf28c78951a84d7481958f94a8a437c",
          "index_digest": "sha256:d98507b9b2abad5eeefe1577c60666db3cf28c78951a84d7481958f94a8a437c",
          "worktree_digest": "sha256:d98507b9b2abad5eeefe1577c60666db3cf28c78951a84d7481958f94a8a437c",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/CrawlExecutionLease.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:8a4e3406f3f4e633df6452039f3dafb056be4843abdf5339ddfcf1e4b8c71240",
          "index_digest": "sha256:8a4e3406f3f4e633df6452039f3dafb056be4843abdf5339ddfcf1e4b8c71240",
          "worktree_digest": "sha256:8a4e3406f3f4e633df6452039f3dafb056be4843abdf5339ddfcf1e4b8c71240",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/CrawlRecovery.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:e74cb54d327147a28fcf8347fbb6c116c8856b360d3e5278f429451712c54163",
          "index_digest": "sha256:e74cb54d327147a28fcf8347fbb6c116c8856b360d3e5278f429451712c54163",
          "worktree_digest": "sha256:e74cb54d327147a28fcf8347fbb6c116c8856b360d3e5278f429451712c54163",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/SourceGovernor.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:646b296efbee50ed9348ba467baa945a0392bd86366f74d1023394734720f6c2",
          "index_digest": "sha256:646b296efbee50ed9348ba467baa945a0392bd86366f74d1023394734720f6c2",
          "worktree_digest": "sha256:646b296efbee50ed9348ba467baa945a0392bd86366f74d1023394734720f6c2",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/tests/TopProblem.Tests/CrawlRecoveryApiTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:58aa4c7ed7b3b615f31f67c7e68673916c3c228c6d8f9bbb7a04e82f432e73eb",
          "index_digest": "sha256:58aa4c7ed7b3b615f31f67c7e68673916c3c228c6d8f9bbb7a04e82f432e73eb",
          "worktree_digest": "sha256:58aa4c7ed7b3b615f31f67c7e68673916c3c228c6d8f9bbb7a04e82f432e73eb",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/tests/TopProblem.Tests/CrawlRecoveryTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:68e80c8bc361abbc1bb7fa148c2ee7170e9a69e0ae2091a58d4e539a6a7d68b1",
          "index_digest": "sha256:68e80c8bc361abbc1bb7fa148c2ee7170e9a69e0ae2091a58d4e539a6a7d68b1",
          "worktree_digest": "sha256:68e80c8bc361abbc1bb7fa148c2ee7170e9a69e0ae2091a58d4e539a6a7d68b1",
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
          "path": "frontend/admin/build.mjs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:99d0b724474dc59ad1b22b17e590617dbae7bbcd74448046df61c0ac80f271f8",
          "index_digest": "sha256:99d0b724474dc59ad1b22b17e590617dbae7bbcd74448046df61c0ac80f271f8",
          "worktree_digest": "sha256:99d0b724474dc59ad1b22b17e590617dbae7bbcd74448046df61c0ac80f271f8",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/admin/src/contracts.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:92a694c67d5fc04e56b783e5ec1df6ca43b3a6f442687f4ba9c002469a9cdca2",
          "index_digest": "sha256:92a694c67d5fc04e56b783e5ec1df6ca43b3a6f442687f4ba9c002469a9cdca2",
          "worktree_digest": "sha256:92a694c67d5fc04e56b783e5ec1df6ca43b3a6f442687f4ba9c002469a9cdca2",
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
          "head_digest": "sha256:30ce2a3e888989fed8c10c8718f6dad97bc58ab0052b677735412f52258e5c4a",
          "index_digest": "sha256:30ce2a3e888989fed8c10c8718f6dad97bc58ab0052b677735412f52258e5c4a",
          "worktree_digest": "sha256:30ce2a3e888989fed8c10c8718f6dad97bc58ab0052b677735412f52258e5c4a",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/admin-workspace.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:8a56f067523758741767c07667442625ea7a3ce0387e9d6d3d28da5f85be97a2",
          "index_digest": "sha256:8a56f067523758741767c07667442625ea7a3ce0387e9d6d3d28da5f85be97a2",
          "worktree_digest": "sha256:8a56f067523758741767c07667442625ea7a3ce0387e9d6d3d28da5f85be97a2",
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
        },
        {
          "path": "frontend/tests/admin-workspace-ui.cjs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:ac89dc838e398f05b2797d7203205aef92bddcc7b900add10ac8757ad1984769",
          "index_digest": "sha256:ac89dc838e398f05b2797d7203205aef92bddcc7b900add10ac8757ad1984769",
          "worktree_digest": "sha256:ac89dc838e398f05b2797d7203205aef92bddcc7b900add10ac8757ad1984769",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "AcquireAsync",
        "file": "backend/src/TopProblem.Infrastructure/CrawlExecutionLease.cs",
        "lines": "36-78",
        "role": "Pin before worker proceeds, preserve old lifetime"
      },
      {
        "symbol": "DeferAsync",
        "file": "backend/src/TopProblem.Infrastructure/CrawlExecutionLease.cs",
        "lines": "111-128",
        "role": "Apply pinned retry cap"
      },
      {
        "symbol": "FinishAsync",
        "file": "backend/src/TopProblem.Infrastructure/CrawlExecutionLease.cs",
        "lines": "130-151",
        "role": "No shutdown reschedule past pinned cap/deadline"
      },
      {
        "symbol": "List/Normalize",
        "file": "backend/src/TopProblem.Api/SystemConfigEndpoints.cs",
        "lines": "43-114",
        "role": "New recovery kind under existing revision contract"
      },
      {
        "symbol": "DueAsync/Status",
        "file": "backend/src/TopProblem.Infrastructure/CrawlRecovery.cs",
        "lines": "9-31",
        "role": "Config scan bound and operational DTO"
      }
    ],
    "related_symbols": [
      {
        "symbol": "CrawlRun",
        "relationship": "ADD nullable snapshot fields",
        "relevance": "28direct dependents,13flows; additive migration and full regressions"
      },
      {
        "symbol": "MapTopProblemEndpoints",
        "relationship": "explicit manual resume",
        "relevance": "Refresh policy snapshot only after user-supplied valid budget"
      },
      {
        "symbol": "SystemConfigService.Append",
        "relationship": "reuse without changes",
        "relevance": "Transactional CAS/admin/audit"
      },
      {
        "symbol": "BrandTrackerAdminUi",
        "relationship": "new view factory in React island",
        "relevance": "Safe persistent slots/controller lifecycle"
      }
    ],
    "execution_path": [
      "Admin saves/validates/publishes recovery revision",
      "Next initial run reads current published policy in one SQL join and pins metadata under run lock",
      "Old executed/deferred jobs receive default3/360 metadata with original deadline retained",
      "Manual resume resets cycle using explicit budget and current policy snapshot",
      "Recoveries enforce pinned cap/deadline plus existing source/access/budget fences",
      "Maintenance reads current bounded batch limit",
      "Admin GET groups non-live current SQL states without mutations",
      "Read-only Twenty panel refreshes on explicit route/refresh only"
    ],
    "pdg_constraints": [
      {
        "description": "Acquire checks state/lease/not-before/cancellation/access before running; token-fenced Finish preserves cancellation",
        "affected_statements": [
          "backend/src/TopProblem.Infrastructure/CrawlExecutionLease.cs:40-76",
          "backend/src/TopProblem.Infrastructure/CrawlExecutionLease.cs:136-149"
        ],
        "implementation_consequence": "Snapshot under existing run transaction, no changes to source permits/page/admission locks; cap0 only blocks automatic continuation"
      },
      {
        "description": "Defer only admits non-live retryable source states and rejects human action/budget exhaustion",
        "affected_statements": [
          "backend/src/TopProblem.Infrastructure/CrawlExecutionLease.cs:113-127"
        ],
        "implementation_consequence": "Policy never enables checkpoint bypass or reopens cancelled/grant-revoked run"
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "Revision pointer joined to immutable published values",
        "example_location": "backend/src/TopProblem.Infrastructure/SourceGovernor.cs:PolicyAsync",
        "usage_guidance": "Same atomic policy read for recovery; defaultrevision0 if no publication"
      },
      {
        "pattern": "View/controller and Twenty React island",
        "example_location": "frontend/admin/src/main.tsx",
        "usage_guidance": "Gemini view callbacks only; Codex owns auth/API/async invalidation and page attachment"
      }
    ],
    "files_to_modify": [
      {
        "file": "backend/src/TopProblem.Core/Models.cs",
        "symbols": [],
        "intended_change": "Three nullable recovery metadata fields"
      },
      {
        "file": "backend/src/TopProblem.Core/CrawlRecoveryPolicy.cs",
        "symbols": [],
        "intended_change": "New typed policy/snapshot/aggregate records"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/CrawlRecoveryPolicies.cs",
        "symbols": [],
        "intended_change": "New policy reader, legacy/default pinning and aggregate query"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/CrawlExecutionLease.cs",
        "symbols": [],
        "intended_change": "Pinned cap/window at acquisition/defer/shutdown"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/CrawlRecovery.cs",
        "symbols": [],
        "intended_change": "Current scan limit and pinned metadata DTO"
      },
      {
        "file": "backend/src/TopProblem.Api/SystemConfigEndpoints.cs",
        "symbols": [],
        "intended_change": "Ninth editable recovery config group and aggregate GET"
      },
      {
        "file": "backend/src/TopProblem.Api/Endpoints.cs",
        "symbols": [],
        "intended_change": "Manual resume captures policy snapshot"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/Migrations/",
        "symbols": [],
        "intended_change": "Additive migration and EF snapshot"
      },
      {
        "file": "backend/tests/TopProblem.Tests/CrawlRecoveryPolicyTests.cs",
        "symbols": [],
        "intended_change": "New unit/SQL/API tests"
      },
      {
        "file": "frontend/admin/src/RecoveryOperations.tsx",
        "symbols": [],
        "intended_change": "New Argon read-only panel"
      },
      {
        "file": "frontend/admin/src/recovery-operations.css",
        "symbols": [],
        "intended_change": "New scoped style"
      },
      {
        "file": "frontend/admin/src/main.tsx",
        "symbols": [],
        "intended_change": "View factory"
      },
      {
        "file": "frontend/public/recovery-operations-controller.js",
        "symbols": [],
        "intended_change": "New Admin route/actor guarded read controller"
      },
      {
        "file": "frontend/public/index.html",
        "symbols": [],
        "intended_change": "Controller and cache version"
      },
      {
        "file": "frontend/public/admin/",
        "symbols": [],
        "intended_change": "Rebuilt bundle/manifest/notices"
      },
      {
        "file": "frontend/tests/recovery-operations-ui.cjs",
        "symbols": [],
        "intended_change": "New UI fixtures"
      },
      {
        "file": "docs/architecture/",
        "symbols": [],
        "intended_change": "Execution/QC/remaining roadmap"
      }
    ],
    "tests": [
      {
        "file": "backend/tests/TopProblem.Tests/CrawlRecoveryPolicyTests.cs",
        "scenarios": [
          "Bounds/type/missing/unknown values rejected,canonical order stable",
          "Draft no effect, published revision applies new run, rollback append/audit",
          "Existing active/deferred keeps cap/deadline when admin changes policy",
          "Legacy expired lease uses default3/360; first unstarted uses current",
          "Max0 no auto deferred/shutdown continuation; cap/deadline respected",
          "Manual resume preserves spent budget/cursor while capturing new policy",
          "Aggregate categories exclusive and sum totals, SQL UTC, exclude live, no sensitive fields/no writes",
          "guest401/member403/disabled401/Admin200/no-store, CSRF for writes"
        ]
      },
      {
        "file": "frontend/tests/recovery-operations-ui.cjs",
        "scenarios": [
          "Real0 vs missing unknown, safe text, current-policy vs per-run limits disclaimer",
          "Explicit refresh/errors/retry, stale response ignored after route/actor change",
          "Existing config tab reached without new route, no mutation on mount",
          "390/768/1440 light/dark/reduced motion and keyboard"
        ]
      }
    ],
    "verification_commands": [
      "npm --prefix frontend/admin run check",
      "npm --prefix frontend/admin run build",
      "node frontend/tests/recovery-operations-ui.cjs",
      "node frontend/tests/admin-workspace-ui.cjs",
      "./scripts/dev.sh test"
    ],
    "risks": [
      "CrawlRun CRITICAL28direct/13flows, additive fields/migration only; do not alter constructors/default budgets",
      "Policy snapshot semantics must not reinterpret existing running/deferred cycles",
      "Batch size only bounds query/enqueue candidates, not source requests or throughput",
      "Aggregate is current database state, not worker health/history/coverage metric",
      "UI counts endpoint must not race after actor change or expose operational metadata to members"
    ],
    "assumptions": [
      {
        "what": "R2 worker fences and Twenty Admin already deployed",
        "how": "3821dfc history/current source and QC reports"
      },
      {
        "what": "Existing policy CAS/audit supports another kind",
        "how": "SystemConfigService Normalize allowlist extension and SQL/API tests"
      }
    ],
    "open_questions": [],
    "avoid": [
      "No modifications to original prior plan bodies",
      "No retroactive policy changes to active/deferred jobs",
      "No live child auto-resume, credential/proxy/checkpoint bypass or budget increases",
      "No source/AI calls in UI fixtures or real smoke",
      "No tenant/SSO/provider secrets editor or AWS staging in this batch",
      "No duplicate Admin route or independent editable recovery form",
      "No customer data or secrets in Gemini workspace"
    ]
  }
}
```

## 12. Assumptions and Open Questions
[verified] User đã cho phép tiếp tục lô, Gemini4Argon, commit/push. Không có quyết định chặn. [assumed] Generic revision service hỗ trợkind mới sau normalize tests. AWS/tenant/team/SSO, provider editor, corpus nhãn AWS/FPT, multi-query và adapter coverage tiếp tục theo roadmap sau.

## 13. Definition of Done
Policy có thể draft/validate/publish/rollback bởi Admin; newcycles pin,oldcycles giữlimits; budget/cursor/grants/live exclusions nguyên. Aggregate SQL/API/UI thật, no fake health/coverage/no data leakage; Gemini receipt; test/build/migration/backup/Docker/corpus gates; staged/currentgraph/main push.

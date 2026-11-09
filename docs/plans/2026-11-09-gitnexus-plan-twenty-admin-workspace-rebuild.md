# GitNexus Engineering Plan — Twenty Admin workspace

> Task: Thay hoàn toàn Minia Admin bằng trải nghiệm B2B dùng thư viện Twenty UI thật; Gemini 4 Argon trực tiếp triển khai UI, Codex tích hợp/QC.
> Evidence verified at commit 95ee6600d078f7a21f61342ee1c47f8b0fb6c163; current complete index CLI1.6.12/schema4.
> Evidence provenance schema2; exact generated-plan path excluded; dirty digest and cited manifest retained in §11.

## 1. Objective
[verified] User yêu cầu bỏ template Admin cũ, thay toàn bộ theo Twenty, tận dụng thành phần phù hợp cho sản phẩm B2B. Quyết định này thay hướng Minia trước đây; BrandTracker và hợp đồng dữ liệu hiện tại được giữ.

## 2. Current Behaviour
[verified] Có 11 route Admin riêng trong `frontend/public/workspace-routes.js:24-34`. Shell `minia-admin.js:160-268` tải Bootstrap/CSS/vendor, di chuyển node nghiệp vụ còn listener vào từng trang. `sync:269-330` bật/tắt CSS và layout theo vai trò. Catalog/template không phải chức năng sản phẩm.
[verified] `business.js:93-153` tải số liệu và render account/plan/order/payment/audit; hành động thanh toán có bước xem trước/căn cứ xử lý. Không được mất điều kiện hoặc handler khi thay UI.

## 3. Relevant Architecture
[verified] Frontend hiện là DOM/JS, .NET phục vụ static assets. Các module Admin động gồm analytics, operations, measurement, provider calls, email, system config. Config có draft/validate/publish/rollback theo revision.
[verified] Twenty upstream pin `f46eb8d9a44d3b461f0b5843073ef1303e5fbd76`; `twenty-ui` MIT, React19. Published package2.56.0 khác main2.57.0. [inferred] Dùng React island riêng cho Admin cho phép tái sử dụng thư viện thật mà không đổi backend hoặc toàn app. Charts hiện có dùng ECharts và dữ liệu SQL; Twenty UI không cung cấp API chart tương đương trong package này.

## 4. GitNexus Findings
[graph] `impact(sync,file=minia-admin.js)` LOW,1 caller boot; `mount` LOW,1 caller sync; `showAdminPage` LOW,2 callers mount/sync. Source xác nhận các callback/MutationObserver cũng tham gia lifecycle.
[graph] `impact(loadAdmin)` CRITICAL:4 trực tiếp (perform,loadAdminOrders,renderPaymentActions,startBusiness),16 nhóm entrypoint; nhiều flow mở rộng do shared UI factories. [verified] Giữ mutation/CSRF và account bootstrap; source ưu tiên hơn các tên factory trùng.
[graph] Template map không có caller resolve được; [verified] Program.cs:284 đăng ký trực tiếp, csproj:24 đóng gói HTML, cần retirement và gỡ đóng gói.

## 5. Statement-Level PDG Findings
[graph] File-anchored controls trả137 cạnh, không truncated. Slice cần giữ: guard return ở minia-admin.js:123 trước route mutation; nhánh `!isAdmin` và kiểm tra lại sau await ở sync; predicate destination/parent ở118 trước append119. Không suy ra dữ liệu cross-function từ PDG.
[inferred] Controller mới phải kiểm tra actor/role trước và sau tải bundle; React chỉ quản lý shell, không reconcile form nghiệp vụ đã bind. Scope layout chỉ tồn tại khi vào Admin.

## 6. Proposed Changes
[inferred] Thêm `frontend/admin` React19 + twenty-ui2.56.0, entry build và manifest. Gemini tạo AdminShell, thư viện widget, CSS/các trạng thái, dùng ThemeProvider applyToRoot=false, buttons/search/menu/tags/tooltips/dialog phù hợp. Không giả dữ liệu hoặc lấp đầy UI bằng demo.
[inferred] Codex tạo `admin-workspace.js` thay shell cũ, giữ BrandTrackerAdmin.navigate, 11 route và các ID nghiệp vụ; đưa module vào host ổn định. Record tables dùng nội dung/controls thật. Bảng dài cuộn nội bộ, thông báo và loading rõ, form không mất dữ liệu khi đổi trang.
[inferred] Bỏ toàn bộ Minia assets/shell/fonts và compiled HTML; endpoint cũ trả410 sau guard Admin. Template gốc người dùng cung cấp và tài liệu lịch sử không bị xóa. Build không đóng gói mẫu.
[inferred] Đồng bộ analytics/chart palette/typography/legends và forms của toàn11 trang. Giữ actual metrics/unknown/denominator, accessible tables và không auto AI/crawl/payment.

## 7. Implementation Sequence
1. Chốt plan, branch, pin dependencies; ghi hợp đồng UI/model và source-reference receipt. Commit plan trước triển khai.
2. Giao trực tiếp Gemini4Argon trong workspace UI cách ly: T01 shell11routes, T02 navigation/mobile/search, T03 primitive/widget/forms, T04 real-data record layout, T05 chart/dashboard treatment, T06 loading/error/status, T07 dark/reduced-motion, T08 accessibility/focus. Không cấp corpus/secrets; Codex giữ bridge và API.
3. Tích hợp actual Twenty bundle, bridge, presenters và analytics. Kiểm tra từng route/action, tài khoản/role change và form persistence.
4. Retire endpoint, gỡ assets/importer/copy directives và đổi tests template thành tests retirement. Test API thật trong SQL disposable.
5. Browser QC toàn11 trang, contrast/touch/keyboard/dark, hồi quy CRM/collection/navigation, full suite. Sửa Gemini output qua impact gates; ghi model/status/hash trung thực.
6. Backup/read-only smoke local, Docker build/serve matching assets, docs/README, staged gates cho từng commit, final compare/clean, fast-forward main và push.

## 8. Test Strategy
[verified] Existing `AdminTemplateTests.cs`, `AdminTemplateEndpointTests.cs` cover authorization and sample response; thay expectation retired while giữ auth/disabled-user assertions. Existing minia browser suite bỏ vì không còn mẫu.
[inferred] New admin browser suite dùng mock API fixture đầy đủ, real data shapes, tác vụ explicit. SQL API test không dùng database sản phẩm. Kiểm thử mạng chậm/actor change, từ chối mutation, native validation, form giữ edits và no JS errors.
[verified] Repo đã có scripts/dev.sh test (SQL/.NET + JS + evaluation), workspace-navigation-ui.cjs (42 combinations). Build/check frontend Admin phải chạy trước browser/Docker. Giữ regression test phân biệt RED→GREEN cho lifecycle khi có lỗi tinh vi.

## 9. Risk and Impact Analysis
[verified] loadAdmin4 callers cần giữ refresh sau hành động; shell2direct page callers và async boot cần thay trọn. Legacy module observers có thể mount sau shell; bridge phải thu nhận node mới một lần, tránh vòng lặp mutation.
[inferred] React island build tăng bước build nhưng tránh rewrite backend; CSS của Twenty phải scoped không sửa :root/body toàn app. Portals/theme, mobile focus trap và charts khi slot bị hidden là các điểm QC bắt buộc. Không có migration dữ liệu.

## 10. Files Expected to Change
[inferred] Xem danh sách `files_to_modify` trong §11: frontend/admin source/build output; new bridge; old template removals; business/analytics integration; retired endpoint/tests; docs/README/package scripts. Không sửa schema/customer corpus.

## 11. Reusable Implementation Context
```json
{
  "implementation_context": {
    "task_summary": "Replace Minia Admin with an actual MIT Twenty UI React island plus native BrandTracker business-module bridge, actual data/chart theme, all eleven routes, direct Gemini4Argon implementation and Codex QC",
    "acceptance_criteria": [
      "Remove Minia runtime, sample catalog, fonts/assets and compiled samples from product",
      "Keep all eleven existing Admin routes, bookmark/back/forward and original mutation/CSRF contracts",
      "Use pinned MIT twenty-ui components with React19 and deterministic bundle build",
      "Every existing Admin module, form, metric/table/chart has cohesive Twenty visual treatment, accessible unknown/loading/error states",
      "No invented revenue/coverage/tenant/team/SSO claims, no auto paid AI or external crawl",
      "Gemini4Argon directly edits isolated UI workspace; Codex controls integrations and tests",
      "Responsive390/768/1440, dark/light, keyboard, reduced motion, no horizontal page overflow",
      "All appropriate checks plus Docker, clean main and ordered commits pushed"
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "95ee6600d078f7a21f61342ee1c47f8b0fb6c163",
      "generated_plan_path": "docs/plans/2026-11-09-gitnexus-plan-twenty-admin-workspace-rebuild.md",
      "global_dirty_digest": {
        "algorithm": "sha256",
        "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
        "value": "0a9c85780067d9afcd0764f307b60891e3cee927ee11eaeb5ec7826d10fd82cd"
      },
      "cited_path_manifest": [
        {
          "path": ".gitnexusignore",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:18f2b682d53115691ceda80299e6be5c0981042e904e51504199fe2e14b2c526",
          "index_digest": "sha256:18f2b682d53115691ceda80299e6be5c0981042e904e51504199fe2e14b2c526",
          "worktree_digest": "sha256:18f2b682d53115691ceda80299e6be5c0981042e904e51504199fe2e14b2c526",
          "untracked_digest": "absent"
        },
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
          "path": "backend/src/TopProblem.Api/AdminTemplateEndpoints.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:be80f55c32e1475c4eb003a7229e5aee51dabed7aff59897c1b262f5eeffd958",
          "index_digest": "sha256:be80f55c32e1475c4eb003a7229e5aee51dabed7aff59897c1b262f5eeffd958",
          "worktree_digest": "sha256:be80f55c32e1475c4eb003a7229e5aee51dabed7aff59897c1b262f5eeffd958",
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
          "path": "backend/src/TopProblem.Api/TopProblem.Api.csproj",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:6cbd79a14cde3b2c97c6281963706059c0c3883770f6e3a4be4ef5a684e39ea5",
          "index_digest": "sha256:6cbd79a14cde3b2c97c6281963706059c0c3883770f6e3a4be4ef5a684e39ea5",
          "worktree_digest": "sha256:6cbd79a14cde3b2c97c6281963706059c0c3883770f6e3a4be4ef5a684e39ea5",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/tests/TopProblem.Tests/AdminTemplateEndpointTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:6b1998edc5e7d046ed749048a7c190b51be458b84101b675bc8a4c3a1b94c574",
          "index_digest": "sha256:6b1998edc5e7d046ed749048a7c190b51be458b84101b675bc8a4c3a1b94c574",
          "worktree_digest": "sha256:6b1998edc5e7d046ed749048a7c190b51be458b84101b675bc8a4c3a1b94c574",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/tests/TopProblem.Tests/AdminTemplateTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:3338e27884d6361afe44831052c29d83d87b0023303707795839608b52ffc94b",
          "index_digest": "sha256:3338e27884d6361afe44831052c29d83d87b0023303707795839608b52ffc94b",
          "worktree_digest": "sha256:3338e27884d6361afe44831052c29d83d87b0023303707795839608b52ffc94b",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/package.json",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d066b3dbd0fe893cb29d19174ef00a6a756c388451ea7d11dd2c747bffda3a6a",
          "index_digest": "sha256:d066b3dbd0fe893cb29d19174ef00a6a756c388451ea7d11dd2c747bffda3a6a",
          "worktree_digest": "sha256:d066b3dbd0fe893cb29d19174ef00a6a756c388451ea7d11dd2c747bffda3a6a",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/business-fragment.html",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:629c52ea94cf34daed971b7fc822ad35eb6cce19f6ec87e49d6e75feb61379ba",
          "index_digest": "sha256:629c52ea94cf34daed971b7fc822ad35eb6cce19f6ec87e49d6e75feb61379ba",
          "worktree_digest": "sha256:629c52ea94cf34daed971b7fc822ad35eb6cce19f6ec87e49d6e75feb61379ba",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/business.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:0f6a8378002d518720072f2df79e09bb7c4aaffceba1a2cc9ce18d8c94b6302b",
          "index_digest": "sha256:0f6a8378002d518720072f2df79e09bb7c4aaffceba1a2cc9ce18d8c94b6302b",
          "worktree_digest": "sha256:0f6a8378002d518720072f2df79e09bb7c4aaffceba1a2cc9ce18d8c94b6302b",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/index.html",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:dbac310f70825bb0cdf3194e6a29a7d272e2a9c51ab5e7e26d504a1e4a9601a1",
          "index_digest": "sha256:dbac310f70825bb0cdf3194e6a29a7d272e2a9c51ab5e7e26d504a1e4a9601a1",
          "worktree_digest": "sha256:dbac310f70825bb0cdf3194e6a29a7d272e2a9c51ab5e7e26d504a1e4a9601a1",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/minia-admin-shell.html",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:13f35d2203b60a6df94c44ef300705eb733b26cd1d136c138e623be972037f6d",
          "index_digest": "sha256:13f35d2203b60a6df94c44ef300705eb733b26cd1d136c138e623be972037f6d",
          "worktree_digest": "sha256:13f35d2203b60a6df94c44ef300705eb733b26cd1d136c138e623be972037f6d",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/minia-admin.css",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:da7f7c7e62bf3057adc51afb1f93fa10653dbc33e03838cd199b29a4b208a146",
          "index_digest": "sha256:da7f7c7e62bf3057adc51afb1f93fa10653dbc33e03838cd199b29a4b208a146",
          "worktree_digest": "sha256:da7f7c7e62bf3057adc51afb1f93fa10653dbc33e03838cd199b29a4b208a146",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/minia-admin.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:373ed028401b0003ca17159ff2d1fa1c05f85a31830a5e28004bd83bd5923547",
          "index_digest": "sha256:373ed028401b0003ca17159ff2d1fa1c05f85a31830a5e28004bd83bd5923547",
          "worktree_digest": "sha256:373ed028401b0003ca17159ff2d1fa1c05f85a31830a5e28004bd83bd5923547",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/studio-analytics.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:5b3b00e8cbc3e7f5bdf47b90ba7a372ca5c69d8788f6f26248ac0345b10cdf7d",
          "index_digest": "sha256:5b3b00e8cbc3e7f5bdf47b90ba7a372ca5c69d8788f6f26248ac0345b10cdf7d",
          "worktree_digest": "sha256:5b3b00e8cbc3e7f5bdf47b90ba7a372ca5c69d8788f6f26248ac0345b10cdf7d",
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
          "path": "frontend/public/workspace-routes.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:0e2257908abbe9afab3ee96b56e10ce29ba787f65692c0d266beba83f3f249a5",
          "index_digest": "sha256:0e2257908abbe9afab3ee96b56e10ce29ba787f65692c0d266beba83f3f249a5",
          "worktree_digest": "sha256:0e2257908abbe9afab3ee96b56e10ce29ba787f65692c0d266beba83f3f249a5",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/tests/minia-admin-ui.cjs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:a505b7d9743f84a4510c350234b61d3667a046e97d3ecb846df304198f94d0fa",
          "index_digest": "sha256:a505b7d9743f84a4510c350234b61d3667a046e97d3ecb846df304198f94d0fa",
          "worktree_digest": "sha256:a505b7d9743f84a4510c350234b61d3667a046e97d3ecb846df304198f94d0fa",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "sync",
        "file": "frontend/public/minia-admin.js",
        "lines": "269-330",
        "role": "Old shell auth/lifecycle"
      },
      {
        "symbol": "mount",
        "file": "frontend/public/minia-admin.js",
        "lines": "160-268",
        "role": "Old shell dependencies and persistent module relocation"
      },
      {
        "symbol": "showAdminPage",
        "file": "frontend/public/minia-admin.js",
        "lines": "122-159",
        "role": "Per-route visibility/focus"
      },
      {
        "symbol": "loadAdmin",
        "file": "frontend/public/business.js",
        "lines": "93-97",
        "role": "Shared authorized business data refresh, preserve behavior"
      },
      {
        "symbol": "MapAdminTemplateEndpoints",
        "file": "backend/src/TopProblem.Api/AdminTemplateEndpoints.cs",
        "lines": "7-29",
        "role": "Retire sample route behind existing Admin guard"
      }
    ],
    "related_symbols": [
      {
        "symbol": "adminPanel",
        "relationship": "CALLS BrandTrackerAdmin.navigate",
        "relevance": "Preserve bridge contract"
      },
      {
        "symbol": "resolve",
        "relationship": "route contract",
        "relevance": "All eleven route names unchanged"
      },
      {
        "symbol": "studio analytics renderCharts",
        "relationship": "DOM module",
        "relevance": "Keep actual SQL data, accessible tables, ECharts disposal/theme"
      }
    ],
    "execution_path": [
      "Business login/role guard",
      "Existing admin modules mount and bind IDs",
      "Admin bridge mounts actual Twenty React shell",
      "Persistent legacy nodes move once into route-specific slots",
      "Route selects exactly one page and focuses title only on navigation",
      "Existing controllers perform authenticated API mutations",
      "Exit Admin releases layout state; role/actor invalidates delayed UI state"
    ],
    "pdg_constraints": [
      {
        "description": "Admin guard dominates route updates; post-async mount guard before enabling UI",
        "affected_statements": [
          "frontend/public/minia-admin.js:123",
          "frontend/public/minia-admin.js:270",
          "frontend/public/minia-admin.js:318"
        ],
        "implementation_consequence": "Require current actor/route before and after loading bundle; keep role boundaries outside React"
      },
      {
        "description": "Move DOM only when destination exists and parent differs",
        "affected_statements": [
          "frontend/public/minia-admin.js:118-119"
        ],
        "implementation_consequence": "Move bound nodes once, no innerHTML serialization of live forms; preserve focus/values/listeners"
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "View/controller split",
        "example_location": "frontend/public/system-config-controller.js",
        "usage_guidance": "Gemini UI callbacks only, Codex owns API/auth"
      },
      {
        "pattern": "Theme and truthful charts",
        "example_location": "frontend/public/studio-analytics.js",
        "usage_guidance": "Reuse existing data, render labels/tables and unknown states, style charts consistently"
      }
    ],
    "files_to_modify": [
      {
        "file": "frontend/admin/",
        "symbols": [],
        "intended_change": "New pinned React19/twenty-ui2.56.0 build and Gemini-authored components/styles"
      },
      {
        "file": "frontend/public/admin-workspace.js",
        "symbols": [],
        "intended_change": "New scoped auth/module bridge replacing old shell"
      },
      {
        "file": "frontend/public/admin/",
        "symbols": [],
        "intended_change": "Deterministic generated JS/CSS/notice bundle"
      },
      {
        "file": "frontend/public/minia-admin.js",
        "symbols": [],
        "intended_change": "Remove old shell"
      },
      {
        "file": "frontend/public/minia-admin.css",
        "symbols": [],
        "intended_change": "Remove global Bootstrap bridges"
      },
      {
        "file": "frontend/public/minia-admin-shell.html",
        "symbols": [],
        "intended_change": "Remove old shell markup"
      },
      {
        "file": "frontend/public/minia/",
        "symbols": [],
        "intended_change": "Remove all vendored template assets"
      },
      {
        "file": "frontend/public/minia-fonts/",
        "symbols": [],
        "intended_change": "Remove unused template fonts"
      },
      {
        "file": "frontend/public/index.html",
        "symbols": [],
        "intended_change": "Load new shell/bundle integration instead of Minia"
      },
      {
        "file": "frontend/public/business.js",
        "symbols": [],
        "intended_change": "Publish safe Admin overview snapshot to view and use record table presenter without changing API actions"
      },
      {
        "file": "frontend/public/studio-analytics.js",
        "symbols": [],
        "intended_change": "Theme chart visuals and lifecycle compatible with new shell"
      },
      {
        "file": "frontend/public/studio-analytics.css",
        "symbols": [],
        "intended_change": "Scope and align dashboard widget treatment"
      },
      {
        "file": "backend/src/TopProblem.Api/AdminTemplateEndpoints.cs",
        "symbols": [],
        "intended_change": "Authenticated410 retirement; no compiled file reads"
      },
      {
        "file": "backend/src/TopProblem.Api/AdminTemplates/",
        "symbols": [],
        "intended_change": "Remove compiled samples"
      },
      {
        "file": "backend/src/TopProblem.Api/TopProblem.Api.csproj",
        "symbols": [],
        "intended_change": "Remove compiled HTML packaging"
      },
      {
        "file": "backend/tests/TopProblem.Tests/AdminTemplateTests.cs",
        "symbols": [],
        "intended_change": "Replace sample-success expectations with retirement and auth assertions"
      },
      {
        "file": "backend/tests/TopProblem.Tests/AdminTemplateEndpointTests.cs",
        "symbols": [],
        "intended_change": "Retired endpoint defense and no file exposure"
      },
      {
        "file": "frontend/tests/admin-workspace-ui.cjs",
        "symbols": [],
        "intended_change": "New eleven-page behavior/CRUD fixture and visual regression"
      },
      {
        "file": "frontend/tests/minia-admin-ui.cjs",
        "symbols": [],
        "intended_change": "Remove retired catalogue-specific browser suite"
      },
      {
        "file": "tools/templates/",
        "symbols": [],
        "intended_change": "Remove obsolete Minia importer/tests"
      },
      {
        "file": "frontend/package.json",
        "symbols": [],
        "intended_change": "Admin build/check/browser commands"
      },
      {
        "file": "README.md",
        "symbols": [],
        "intended_change": "Current Twenty Admin entry points and limits"
      }
    ],
    "tests": [
      {
        "file": "frontend/tests/admin-workspace-ui.cjs",
        "scenarios": [
          "All eleven routes one visible page, reload/deep links/back/forward",
          "Current user controls and plan/order/payment/audit forms remain functional; no writes on mount",
          "Draft invalid inputs/conflicts/errors retain edits",
          "Theme and navigation never affect CRM/source routes; old templates not fetched",
          "Mobile sidebar Escape/focus, semantic labels, reduced motion, charts actual counts",
          "Delayed bundle and actor/role changes do not reveal Admin UI",
          "Malicious record text safe, unknown metrics not zero, real zeros kept"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/AdminTemplateTests.cs",
        "scenarios": [
          "guest401/member403/currentAdmin410/disabledAdmin401",
          "sample URLs and static Minia paths expose no template/PHP files"
        ]
      }
    ],
    "verification_commands": [
      "npm --prefix frontend/admin ci",
      "npm --prefix frontend/admin run check",
      "npm --prefix frontend/admin run build",
      "node frontend/tests/admin-workspace-ui.cjs",
      "node frontend/tests/workspace-navigation-ui.cjs",
      "./scripts/dev.sh test"
    ],
    "risks": [
      "loadAdmin CRITICAL4 direct dependents: perform/loadAdminOrders/renderPaymentActions/startBusiness; preserve mutations and refresh behavior",
      "Shell sync LOW1boot; mount LOW1sync; showAdminPage LOW2mount/sync; dynamic listeners verified in source",
      "React must never reconcile legacy module DOM; use dedicated empty slot hosts and append outside its managed subtree",
      "twenty-ui main2.57 source differs from published2.56; verify installed declarations and typecheck",
      "Generated bundle/CSS reproducible and locally served; keep MIT notices, no wholesale AGPL frontend source copy"
    ],
    "assumptions": [
      {
        "what": "Published twenty-ui2.56.0 exports compatible components and MIT license",
        "how": "Inspect installed package declarations/license and run tsc before integration"
      },
      {
        "what": "All eleven stable route IDs remain valid",
        "how": "workspace-routes.js and browser route matrix"
      }
    ],
    "open_questions": [],
    "avoid": [
      "No customer corpus or secrets in Gemini workspace",
      "No UI mutation of pricing/rights/config on mount",
      "No backend replacement or tenant/SSO/payment launch claims",
      "No template demo catalogue in new product",
      "No old-template destructive cleanup outside explicitly tracked product assets",
      "No AGPL frontend chart code copied into BrandTracker; use MIT UI package and original chart presentation",
      "No plan-body edits after publication"
    ]
  }
}
```

## 12. Assumptions and Open Questions
[assumed] Installed2.56.0 declarations phải khớp component contract; kiểm tra package/license và tsc trước tích hợp. Nếu API khác main, dùng API published đã kiểm chứng.
[inferred] Không có quyết định cần hỏi thêm: user đã chọn deep, cho phép giao Gemini, commit/push và yêu cầu bỏ Minia. Whole-app React migration, tenant collaboration/SSO, AWS staging và billing launch ngoài scope UI này. Tái sử dụng widget phù hợp chức năng, không đưa mọi widget demo vào sản phẩm.

## 13. Definition of Done
- Đủ11 trang Admin có route riêng, deep link/back/forward và thao tác hiện hữu.
- Actual Twenty UI dependency/pin/notice, không tải Minia/Bootstrap cũ/catalog/demo.
- UI Gemini4Argon nhận trực tiếp, hash/model/limitations và QC receipt rõ.
- Mobile/dark/keyboard/reduced-motion, truthful charts/tables, error/loading/empty, không tràn ngang hoặc mất form.
- Quyền/CSRF/revision giữ; full checks, SQL disposable, backup/no corpus changes, Docker/ready, staged/final gates, commits/push main.

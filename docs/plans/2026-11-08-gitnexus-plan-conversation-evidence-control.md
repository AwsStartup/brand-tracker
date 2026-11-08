# BrandTracker — hội thoại, đồ thị 3D và kiểm soát dữ liệu trước AI

> Yêu cầu: nâng cấp chi tiết hội thoại theo Twenty; Gemini làm các lô UI, Codex kiến trúc/QC; đồ thị có 3D và các lớp lọc; gắn nhãn/phân loại trước AI; Admin hiệu chỉnh cơ chế và cấu hình hệ thống.
> Chọn **Deep** ngày 08/11/2026. Evidence tại `98674bb00a1d7317a33e27568cd20c120e2dff12`; GitNexus 1.6.12, runner schema4 khớp CLI/MCP, index up-to-date, incomplete reasons rỗng. Không refresh trong planning vì index hiện hành đã có PDG. Plan gốc thương mại C04/C11/C12/C15/C23 tiếp tục làm roadmap tổng; tài liệu này cụ thể hóa yêu cầu mới.

> Provenance schema2; dirty digest `0a9c85780067d9afcd0764f307b60891e3cee927ee11eaeb5ec7826d10fd82cd`; 18 cited paths.

## 1. Mục tiêu

[inferred] Người phụ trách mở một bài, đọc ngữ cảnh, phân biệt lời khen/phàn nàn/đề xuất, sửa nhãn và chọn dữ liệu cần gửi AI. Đồ thị là một cách khám phá bằng chứng và quan hệ; bảng và hội thoại vẫn là cách đọc chi tiết. Kết quả, nhãn và bản chụp dữ liệu giữ quyền workspace hiện có. Admin publish chính sách có phiên bản, kiểm thử và rollback.

[verified] BrandTracker native, pilot B2C Việt Nam/public sources và CRM riêng theo owner vẫn là ranh giới trong AGENTS.md. Không đưa publishing/DM/sales CRM hoặc cộng tác chưa có backend vào đợt này.

## 2. Hiện trạng

- [verified] `renderThreadOverview`, thread-detail.js:13–59, đổ metadata/post body vào một khối; app.js:111–132 nạp reader, xử lý stale request rồi gọi loadIntelligence. Ảnh người dùng cho thấy form AI nằm giữa chuỗi đọc comment, vùng chính dài và thiếu pane thông tin.
- [verified] analysis-graph.js:7–139 nối GraphLens, GraphAnalytics, GraphWorkspace và GraphMotion. graph-motion.js:1–33 dùng D3 lực 2D, canvas cạnh và SVG node; chưa có tọa độ z/WebGL 3D. Public contract tại244–260 gồm update/fit/select/zoomBy/focusSelected/setLayout/setMotionPreference/togglePause/dispose.
- [verified] graph-lens.js:1–45 đang AND các bộ lọc, giữ parent/quote dưới dạng contextOnly, cap160 primary+40 context+60 nhóm. Các lớp quy tắc/AI chưa phải nhãn người dùng được lưu.
- [verified] CommentQuality.cs:22–98 dùng tín hiệu Việt, giữ Unknown/heuristic-unvalidated; Select:101–120 giữ phản biện, giải pháp, trải nghiệm, một ý chưa chắc và phạt duplicate/nhánh/tác giả. Trọng số hiện cố định.
- [verified] thread-synthesis.js:15–25 gửi focus/question/postIds; chưa có reviewed snapshot. ResearchAnswers.cs:16–69 chạy retrieval và tạo catalog có comment ví dụ trước selection/synthesis. Chỉ lọc ở trình duyệt sẽ không ngăn comment bị loại đi vào AI.
- [verified] Minia đã có route riêng; workspace-routes.js:24–32 và minia-admin.js:1–100/125–165 dùng page containers/role guard. Chưa có control plane publish cấu hình của đợt mới.

## 3. Kiến trúc và tham khảo

[inferred] Giữ .NET modular monolith/SQL + frontend vanilla. Module mới cho policy/review/snapshot, renderer adapter và view components; giữ ID/entry points cũ. Không nhúng Twenty hoặc GitNexus thành iframe/app thứ hai.

| Nguồn đã đọc | Chọn áp dụng | Giới hạn |
| --- | --- | --- |
| [Twenty front-component UI](https://raw.githubusercontent.com/twentyhq/twenty/main/packages/twenty-agent-skills/references/design/front-component-ui.md) | Compact record header, tabs, metadata pane, semantic tokens, loading/empty/error, inline/side-panel forms | [inferred] Dịch nguyên tắc sang HTML/CSS native, không copy React/AGPL source thành app mới |
| [GitNexus web package](https://raw.githubusercontent.com/abhigyanpatwari/GitNexus/main/gitnexus-web/package.json) và [license](https://raw.githubusercontent.com/abhigyanpatwari/GitNexus/main/LICENSE) | Khám phá node/edge, focus vùng liên quan, filter/inspector, fit camera | [verified] Hiện dùng Sigma/Graphology; license PolyForm Noncommercial. Không sao chép code renderer vào sản phẩm thương mại |
| [3d-force-graph](https://github.com/vasturiano/3d-force-graph) | Engine Three.js/WebGL và lực 3D dưới adapter riêng, dependency/version/license được pin và self-host | [inferred] 2D fallback; kiểm tra GPU thực, không hứa FPS khi chưa đo |
| [AnnoABSA, LREC May2026](https://aclanthology.org/2026.lrec-1.634/) | Human annotation, aspect/opinion/sentiment, gợi ý tách khỏi nhãn đã duyệt | [inferred] Không chuyển độ chính xác nghiên cứu thành số đo tiếng Việt của BrandTracker |
| [OASIS, EMNLP Oct2026](https://aclanthology.org/2026.findings-emnlp.769/) | Khía cạnh ngầm cần ngữ cảnh và ý kiến có trích dẫn; giữ Unknown/NeedsReview | [verified] Full tuple extraction vẫn khó; không biến suy luận về aspect thành lời nguồn xác nhận |
| [SemEval2026 uncertainty](https://aclanthology.org/2026.semeval-1.222/) | Dùng bất định để chuyển hàng đợi review và thiết kế đánh giá | [inferred] Chưa hiển thị xác suất tin cậy nếu chưa calibration trên tập chuẩn Việt |
| [Brandwatch](https://www.brandwatch.com/products/consumer-research/features/), [Sprinklr rules](https://www.sprinklr.com/help/articles/rule-engine/types-of-rules/6467a0c38ea3c9635cf37455), [Sprout sentiment](https://support.sproutsocial.com/hc/en-us/articles/18192983640589-Sentiment-for-Messages) | Categories/tags, saved filters, manual override, rule routing và validation | [inferred] Chọn cơ chế hỗ trợ đọc/xử lý; không bổ sung DM/publishing hoặc hứa coverage như vendor |

[inferred] Apple foundations cho web: phân cấp và align, split panes ở regular width, collapsed panels ở compact; body14px/control13–14/metadata12, visible focus, màu không là dấu hiệu duy nhất, mobile hit region44px. Dùng tokens hiện có, đo contrast computed >=4.5 cho chữ thường. Motion có mục đích, pause/reduced motion/hidden/disposal. Không áp đặt menu bar/native Apple conventions lên web.

## 4. GitNexus findings

- [graph] context/impact `renderEvidenceGraph`, depth3: CRITICAL,3 direct dependencies/7 flows; production callers loadIntelligence và graph-post-picker, file entry. Phải giữ callback selection, draw và disposal, kiểm tra cả mở thread/live/follow.
- [graph] impact `renderThreadOverview`: CRITICAL,1 direct dependency/10 flows qua openThread/trackRun/research; source app.js xác nhận contract.
- [graph] impact `CommentQuality.Assess`: HIGH,4 direct consumers: IntelligenceEndpoints, ConversationGraph.Build, ResearchAnswers.ExecuteAsync, ThreadIntelligence.SubmitAsync. Không đổi quy tắc hiện hữu âm thầm; policy mới có snapshot/version và regression defaults.
- [graph] cluster/process resources xác nhận Public/API/Infrastructure/Core/Tests là các ranh giới. Broad query overranked notifications; đã chuyển sang context theo symbol đã biết, không dùng nó làm bằng chứng pipeline mới.

## 5. Statement-level constraints

[graph] pdg controls theo file trả50/125 cạnh graph và50/83 cạnh quality, đều truncated. Đây là slice có giới hạn, không phải chứng minh thiếu guard. [verified] Source vẫn là bằng chứng quyết định.

- [verified] Graph chỉ render dữ liệu GraphLens đã chọn; parent/quote giữ làm context, không tham gia mẫu khớp. Khi chọn/đổi layer, phải cập nhật counter và accessible list cùng inspector; Escape đóng drawer trước fullscreen/selection.
- [verified] Root.disposeGraph phải hủy mô phỏng/listener/timer/observer. 3D phải thêm dispose GPU/context và dừng khi hidden/route/actor đổi.
- [verified] CommentQuality giữ source/post/availability, phát hiện parent thiếu/cycle, nhãn nhiều vai trò, abstain ở phủ định/mỉa mai. Selection đa dạng không được thay bằng top-like thuần túy.
- [verified] Research pipeline catalog có comment ví dụ trước model.Select. Reviewed mode phải có nhánh riêng trước retrieval/catalog và lưu dependencies/snapshot để comment bị loại không đi vào provider hoặc cache/replay khác phạm vi.

## 6. Đề xuất thay đổi

### 6.1 Luồng và bố cục

[inferred] Record header gọn: nguồn, tiêu đề, thời gian, coverage, mở nguồn, tải thêm; tabs Hội thoại/Sàng lọc/Phân tích/Thông tin. Main đọc comment và right properties pane ở desktop, metadata drawer/tab ở compact. Giữ thread/metrics/comments/analysis IDs hiện có. Form tổng hợp vào panel Phân tích; nút chuyển tiếp mở Sàng lọc và preview dữ liệu trước AI. Node/comment selection là cùng contentId, mở lại đúng nhánh.

[inferred] Graph có 2D/3D, legend có shape/label, focus1–2hop, camera fit/zoom/orbit, hover/select halo và particles có giới hạn; nhóm/layer phản hồi, nhãn quy tắc, nhãn người duyệt, diễn giải AI và quan hệ reply/evidence/semantic tách rõ. Màu biểu thị layer đã chọn, không trộn sentiment với like. Graph hiển thị số matched/visible/context/capped và không tạo cạnh ngữ nghĩa khi chưa có vector hợp lệ.

### 6.2 Annotation và preflight

[inferred] Bổ sung proposed FeedbackAnnotation theo workspace+brand+content, owner composite FK, content revision/hash, revision CAS, decision Include/Exclude/NeedsReview, relevance Relevant/Irrelevant/Uncertain, sentiment Positive/Negative/Neutral/Mixed/Unknown, intent Praise/Complaint/Question/Suggestion/Warning/Unknown, aspect/tags và reviewer note. Dữ liệu nguồn giữ nguyên. Source đổi thì nhãn stale. Rule suggestions/human labels/AI-unreviewed có origin riêng. Không tự gán comment vô giá trị hoặc bot chỉ vì trùng/ít like.

[inferred] API review list/update/bulk chỉ nhận ID đã kiểm quyền; bulk tối đa50, brand thuộc owner/workspace, không có implicit Admin bypass. Snapshot chuẩn bị gồm selected anchors, parent contextOnly, policy revision/hash, annotation revisions và content dependencies, expiry và idempotent operation receipt. Thay đổi nội dung/quyền/nhãn làm snapshot stale; không tính lượt AI khi chỉ lọc/preview/label.

[inferred] Reviewed synthesis branch nhận snapshot ID phía server, không tin danh sách loại trừ từ JS. Nhánh này bỏ đường retrieval/catalog chứa comment chưa chọn, chỉ đóng gói anchors+ngữ cảnh đã chốt và kiểm tra lại tại provider boundaries/publish/replay. Nâng version answer/cache; các receipt cũ giữ reader cũ và không tự replay sang scope mới. PreparedTopicEvidence và follow/live hiện hữu giữ contract; hội tụ staged sau khi reviewed mode được nghiệm thu.

### 6.3 Admin control plane

[inferred] Proposed ConfigRevision/ConfigPointer theo kind/schema/version/hash/actor, draft→validate→publish→rollback với serializable/application lock và CAS. Effective policy được pin vào snapshot/run; revocation/kill-switch kiểm tra tại execution boundary. API đọc không trả raw secrets.

| Nhóm cấu hình | Điều chỉnh | Cách áp dụng |
| --- | --- | --- |
| Reader/graph | default2D/3D/auto, node cap, labels, motion, fallback | Effective revision; người dùng vẫn có local view preferences |
| Quality/selection | trọng số, duplicate/branch/author penalties, sample/context caps, Unknown/review policy | Pin policy mới; default regression khớp v2; không sửa lịch sử |
| Taxonomy/review | intents/sentiments/aspects/tags, required review, exclude defaults | Schema allowlist/range; annotation cũ vẫn đọc được |
| Source/crawl | capability, budget/rate, retention, schedules, kill-switch | Catalog nêu Runtime/NextRun/Restart/Planned; nối dần C05–C10 |
| AI | task/model/prompt/config version, token/call caps, provider health/secret references | Giữ allowlist; credential chỉ nhập thay thế/masked; C14 registry riêng |
| Commercial/system | package/entitlements, email, registration, limits | Theo C03/C04/C19/C21; không giả có hot-reload cho environment-only settings |

[inferred] Trước tiên ship cấu hình thật cho graph/feedback/preflight, cùng catalog phạm vi các setting khác. Control chưa có backend phải disabled và ghi rõ áp dụng bằng restart/planned; không hiện "đã áp dụng" khi chỉ lưu UI. Secret rotation/provider registry/AWS không thể hoàn tất bằng một form JSON tùy ý.

### 6.4 Chia trách nhiệm Gemini/Codex

[verified] Model native CLI có `gemini-3.8-flash-high`. [inferred] Gemini nhận nhiều task/lô, viết output pack ngoài repo theo file allowlist: reader chrome/style, graph chrome/style, review view/style và Minia config view/style. Không gửi .env/.secrets/cookie/config riêng hoặc comment thật. Codex sở hữu API/SQL/runtime3D/snapshot, DOM integration, impact, QC và commit/push. Không dùng output chưa QC để overwrite IDE buffers.

## 7. Trình tự triển khai

1. **P00:** Commit plan, tạo API/DOM contracts và 4 lô UI (mỗi lô8–12task); giao Gemini qua CLI đúng model, receipt kết quả và file allowlist. Chỉ dùng public source/synthetic fixtures.
2. **P01:** Typed versioned config/effective policy, Admin API và Minia route độc lập; tests CAS/publish/rollback/validation/secrets, pin behavior. Setting catalog phân biệt cơ chế áp dụng.
3. **P02:** Annotation API/SQL và preflight snapshot có brand/workspace/source-revision; tests owner isolation, stale source/annotation, bulk atomicity, context closure và replay.
4. **P03:** QC/tích hợp Gemini reader/review/admin chrome. Giữ callbacks/ID/lifecycle; bỏ form AI khỏi giữa danh sách comment, hỗ trợ retry/empty/off/blocked.
5. **P04:** Pin và self-host thư viện MIT 3D, viết adapter riêng, wiring vào graph entry. Giữ 2D, keyboard accessible list, WebGL fallback, node budgets và disposal. Tích hợp Gemini graph chrome/layers.
6. **P05:** Server reviewed-AI handoff trước retrieval/catalog, fingerprints/dependencies/cache, quota guard và fake-provider tests chứng minh excluded text không được gửi. Giữ legacy/topic readers; UI chỉ công bố đường đã làm.
7. **P06:** Full SQL/browser/light-dark/mobile/reduced motion; actual GPU/runtime smoke; backup/migration/Docker, đối soát dữ liệu, commit khả năng hoàn chỉnh và push main. Các module Source/AI/billing config chưa nối tiếp tục qua C03–C23 trong roadmap tổng.

## 8. Kiểm thử

[inferred] New proposed tests: PlatformConfigTests (CAS/draft/validation/publish/rollback/defaults); FeedbackReviewTests (same content/two owners/brands, stale revision, invalid labels, atomic bulk); ReviewSnapshotTests (explicit selection/contextOnly, stale snapshot, repeated key, revoked rights); ReviewedResearchTests (capture every fake provider input; excluded comment never appears, cross-workspace receipt/replay denied, no quota before invalid snapshot).

[verified] Existing frontend/tests/thread-detail-ui.cjs kiểm tra source metadata, safe highlight, paging, deep link, lazy statistics và mobile. Existing scripts trong frontend/package.json gồm test/surfaces/motion/monitor/minia. [inferred] Add reader-workspace/review/config UI tests và 3D adapter tests; giữ cả graph-motion 2D tests. 3D tests cần chứng minh tọa độ z, WebGL canvas, camera controls, no XSS, layer counters/context, GPU lost fallback, hidden/dispose/actor cleanup; không chỉ nhìn ảnh.

[verified] Verification commands: `./scripts/dev.sh test`; `npm --prefix frontend test`; `npm --prefix frontend run test:surfaces`; `npm --prefix frontend run test:motion`; `npm --prefix frontend run test:monitor`; `npm --prefix frontend run test:minia`; `node frontend/tests/thread-detail-ui.cjs`; `node frontend/tests/graph-workspace-ui.cjs`; `node frontend/tests/graph-motion-ui.cjs`; `./scripts/dotnet.sh publish backend/src/TopProblem.Api -c Release --no-restore -p:UseAppHost=false -o artifacts/conversation-evidence-release --nologo`. Renderer fixtures dùng thư viện self-host, fake APIs và software-WebGL riêng khi CI cần, không bật paid AI trên dữ liệu thật để QC.

## 9. Rủi ro và tác động

[inferred] Graph/reader CRITICAL do shared entry; rollout adapter giữ engine2D và public callback contract. Quality HIGH ảnh hưởng4 consumers; default policy không đổi kết quả cũ, pin revision vào flow mới. Reviewed handoff phải chặn catalog leakage; UI-only filter không đủ. Annotation/contextOnly không làm mất phản chứng; raw source và provenance không sửa. Snapshot/caches quyền thay đổi fail closed. Admin toàn hệ thống không đọc corpus riêng nhờ quyền config. Browser GPU có thể không hỗ trợ, cần2D fallback. Tải lớn có cap/limit rõ, FPS chỉ báo khi đo.

[inferred] Thư viện/license/version/integrity được ghi notices, không copy GitNexus/Twenty source. Không đưa rules/chạy code/regex vô hạn từ Admin vào worker. Hard caps/ownership/secret boundaries không tắt qua config. Migration additive; Down phải bảo vệ dữ liệu riêng và có backup.

## 10. Tệp dự kiến

| Tệp | Symbols/shape | Trách nhiệm |
| --- | --- | --- |
| frontend/public/thread-detail.js, app.js, index.html | renderThreadOverview/openThread và markup hiện hữu | Gắn record chrome/tab/panes, giữ reader callbacks |
| frontend/public/analysis-graph.js | renderEvidenceGraph/draw/detail | Renderer selection/layer integration |
| frontend/public/graph-motion.js | GraphMotion.create giữ public contract | Engine2D fallback; tránh rewrite khi không cần |
| frontend/public/graph-lens.js | matches/select | Filter annotation/origin và count/context semantics |
| frontend/public/thread-synthesis.js | mountThreadSynthesis | Reviewed snapshot handoff và scope/retry |
| frontend/public/workspace-routes.js, minia-admin.js | route map/container mounting | Config page riêng, compatibility aliases |
| Mới: conversation chrome, review/config views/styles, graph-renderer.js, graph-motion-3d.js | proposed new modules | Gemini UI; Codex adapter/runtime/controllers |
| Mới: Core/Infrastructure config/review/snapshot models + migration; Api services/endpoints | proposed typed entities/services | CAS, ownership, immutable snapshots, audit |
| backend/src/TopProblem.Core/CommentQuality.cs | Assess/Select compatibility overload/policy | Configurable new-flow scoring, unknown/diversity |
| backend/src/TopProblem.Core/ResearchAnswer.cs; Infrastructure/ResearchAnswers.cs; Api/ResearchAnswerEndpoints.cs | ResearchQuestion/ExecuteAsync/Answer | Server reviewed branch, validation before quota/provider |
| docs/design/research/architecture, THIRD_PARTY_NOTICES.md, frontend/package.json | contracts/evidence/dependency/tests | Nghiệm thu và provenance |

## 11. Implementation context

```json
{
  "implementation_context": {
    "task_summary": "Deep native conversation record UI, genuine 3D evidence exploration, brand/workspace annotation and reviewed evidence handoff with typed versioned admin policy. Gemini 3.8 Flash High creates UI packs; Codex implements APIs/runtime/security and integrates after QC.",
    "acceptance_criteria": [
      "Compact readable thread workspace, preserved reader/deep link/paging/source controls",
      "Actual WebGL3D with z/camera/layers/accessible2D fallback and disposal",
      "Per-brand/workspace persistent multi-axis review annotations with CAS and stale source checks",
      "Typed config groups publish/rollback and change applied behavior; truthful settings catalog",
      "Reviewed snapshot enforced before provider/catalog/quota, no excluded text leakage",
      "SQL0skip/browser/lifecycle/theme/mobile/WebGL and Docker verification; atomic commits and push"
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "98674bb00a1d7317a33e27568cd20c120e2dff12",
      "generated_plan_path": "docs/plans/2026-11-08-gitnexus-plan-conversation-evidence-control.md",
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
          "path": "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:ab4aa6c07ecadafb4e338063c28fd2205b66547ab0fe816a0986a1d6029d710c",
          "index_digest": "sha256:ab4aa6c07ecadafb4e338063c28fd2205b66547ab0fe816a0986a1d6029d710c",
          "worktree_digest": "sha256:ab4aa6c07ecadafb4e338063c28fd2205b66547ab0fe816a0986a1d6029d710c",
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
          "path": "backend/src/TopProblem.Core/ResearchAnswer.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d8b3b42dcc08fd2427664e48399553c81ec9d9c6352112b7da7e725e728dde93",
          "index_digest": "sha256:d8b3b42dcc08fd2427664e48399553c81ec9d9c6352112b7da7e725e728dde93",
          "worktree_digest": "sha256:d8b3b42dcc08fd2427664e48399553c81ec9d9c6352112b7da7e725e728dde93",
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
          "head_digest": "sha256:c4ddce28fd5f2b9273de6d4c52e3fe10b77243fd02c6efff52138d86fbf8b856",
          "index_digest": "sha256:c4ddce28fd5f2b9273de6d4c52e3fe10b77243fd02c6efff52138d86fbf8b856",
          "worktree_digest": "sha256:c4ddce28fd5f2b9273de6d4c52e3fe10b77243fd02c6efff52138d86fbf8b856",
          "untracked_digest": "absent"
        },
        {
          "path": "docs/design/brandtracker-gemini-ui-batch-06.vi.md",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:c738b432c6e7b36b20e621ee848e5c36048b217774415c854203ff59f875716b",
          "index_digest": "sha256:c738b432c6e7b36b20e621ee848e5c36048b217774415c854203ff59f875716b",
          "worktree_digest": "sha256:c738b432c6e7b36b20e621ee848e5c36048b217774415c854203ff59f875716b",
          "untracked_digest": "absent"
        },
        {
          "path": "docs/research/comment-graph-analytics.vi.md",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:1c18197944f92b1793f64b60a5bf8c195951b2ee21578918bf60ab65e69c2539",
          "index_digest": "sha256:1c18197944f92b1793f64b60a5bf8c195951b2ee21578918bf60ab65e69c2539",
          "worktree_digest": "sha256:1c18197944f92b1793f64b60a5bf8c195951b2ee21578918bf60ab65e69c2539",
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
          "path": "frontend/public/analysis-graph.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:f7eeab9b2c502932987b2305b3367ee97b2a5bef5b69d4de06e9ab1851e22e35",
          "index_digest": "sha256:f7eeab9b2c502932987b2305b3367ee97b2a5bef5b69d4de06e9ab1851e22e35",
          "worktree_digest": "sha256:f7eeab9b2c502932987b2305b3367ee97b2a5bef5b69d4de06e9ab1851e22e35",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/app.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:3a2b740c26ec07bb2fc6a582abd4c24d92083af6ce12d33f1f85c5083b1f0de4",
          "index_digest": "sha256:3a2b740c26ec07bb2fc6a582abd4c24d92083af6ce12d33f1f85c5083b1f0de4",
          "worktree_digest": "sha256:3a2b740c26ec07bb2fc6a582abd4c24d92083af6ce12d33f1f85c5083b1f0de4",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/graph-lens.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:6b6cf4e204aa066c50caf005b54d89cc9ce0623170a1e9f21ea997ae291e9ef7",
          "index_digest": "sha256:6b6cf4e204aa066c50caf005b54d89cc9ce0623170a1e9f21ea997ae291e9ef7",
          "worktree_digest": "sha256:6b6cf4e204aa066c50caf005b54d89cc9ce0623170a1e9f21ea997ae291e9ef7",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/graph-motion.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d3bb5a4e8b3e2a83742d8b751270b6e07b5acf251cec169cb8194064b4a8e1aa",
          "index_digest": "sha256:d3bb5a4e8b3e2a83742d8b751270b6e07b5acf251cec169cb8194064b4a8e1aa",
          "worktree_digest": "sha256:d3bb5a4e8b3e2a83742d8b751270b6e07b5acf251cec169cb8194064b4a8e1aa",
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
          "head_digest": "sha256:cb9592831edcda03652a603544eb5d13a52307277dc9c281df444d0ebeb9c66a",
          "index_digest": "sha256:cb9592831edcda03652a603544eb5d13a52307277dc9c281df444d0ebeb9c66a",
          "worktree_digest": "sha256:cb9592831edcda03652a603544eb5d13a52307277dc9c281df444d0ebeb9c66a",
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
          "path": "frontend/public/thread-detail.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:cdc56428bd07099c8606dd07e0e2f0629b2d2b0706b01e9a99cee0413ff07f60",
          "index_digest": "sha256:cdc56428bd07099c8606dd07e0e2f0629b2d2b0706b01e9a99cee0413ff07f60",
          "worktree_digest": "sha256:cdc56428bd07099c8606dd07e0e2f0629b2d2b0706b01e9a99cee0413ff07f60",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/thread-synthesis.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:23f9ad08af4e79523729c48ed788d2e5a46edfa58c8cd75c598a15b5ed21c0bc",
          "index_digest": "sha256:23f9ad08af4e79523729c48ed788d2e5a46edfa58c8cd75c598a15b5ed21c0bc",
          "worktree_digest": "sha256:23f9ad08af4e79523729c48ed788d2e5a46edfa58c8cd75c598a15b5ed21c0bc",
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
          "head_digest": "sha256:e9a8bc8e4ee0865fc7ccfca4bff8e3ff89de7256ccede686ebb521170baac8ad",
          "index_digest": "sha256:e9a8bc8e4ee0865fc7ccfca4bff8e3ff89de7256ccede686ebb521170baac8ad",
          "worktree_digest": "sha256:e9a8bc8e4ee0865fc7ccfca4bff8e3ff89de7256ccede686ebb521170baac8ad",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/tests/thread-detail-ui.cjs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d8ee143dc9d678324515f2eab91b8dca459f9c3877b8e4b490ba516aea9fe7da",
          "index_digest": "sha256:d8ee143dc9d678324515f2eab91b8dca459f9c3877b8e4b490ba516aea9fe7da",
          "worktree_digest": "sha256:d8ee143dc9d678324515f2eab91b8dca459f9c3877b8e4b490ba516aea9fe7da",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "renderThreadOverview",
        "file": "frontend/public/thread-detail.js",
        "lines": "13-59",
        "role": "Existing thread metadata/body/metrics rendering"
      },
      {
        "symbol": "renderEvidenceGraph",
        "file": "frontend/public/analysis-graph.js",
        "lines": "7-139",
        "role": "Graph state/layers/inspector/renderer/lifetime entry"
      },
      {
        "symbol": "GraphMotion.create",
        "file": "frontend/public/graph-motion.js",
        "lines": "1-33,244-260",
        "role": "Existing2D renderer public compatibility and disposal contract"
      },
      {
        "symbol": "CommentQuality.Assess",
        "file": "backend/src/TopProblem.Core/CommentQuality.cs",
        "lines": "22-98",
        "role": "Heuristic quality and sentiment abstention;4 shared callers"
      },
      {
        "symbol": "ResearchAnswers.ExecuteAsync",
        "file": "backend/src/TopProblem.Infrastructure/ResearchAnswers.cs",
        "lines": "16-140",
        "role": "Retrieval/catalog includes examples before model; reviewed branch must precede it"
      }
    ],
    "related_symbols": [
      {
        "symbol": "openThread",
        "relationship": "CALLS renderThreadOverview/loadIntelligence",
        "relevance": "stale request/version and reader lifetime"
      },
      {
        "symbol": "GraphLens.select/matches",
        "relationship": "CALLS from graph draw",
        "relevance": "visible/matched/context-only counts and layer filters"
      },
      {
        "symbol": "mountThreadSynthesis",
        "relationship": "sends ResearchQuestion/postIds",
        "relevance": "new UI snapshot handoff"
      },
      {
        "symbol": "CommentQuality.Select",
        "relationship": "consumes heuristic report",
        "relevance": "counterpoint/solution/experience/uncertain diversity"
      },
      {
        "symbol": "ResearchAnswerService.Answer",
        "relationship": "calls ExecuteAsync after transactional quota/cache",
        "relevance": "snapshot authorization before usage/provider and fingerprint compatibility"
      },
      {
        "symbol": "minia-admin collectPages/navigate",
        "relationship": "admin route/container composition",
        "relevance": "independent config page with existing role checks"
      },
      {
        "symbol": "ResearchQuestion",
        "relationship": "serialized input contract",
        "relevance": "optional reviewed snapshot version preserves old readers"
      }
    ],
    "execution_path": [
      "Authenticated workspace/root grant -> openThread version guard -> safe metadata/comment reader",
      "GraphLens selects matched+context nodes -> current2D motion/inspector; new adapter adds bounded3D while preserving callbacks",
      "Brand-owned annotation changes under CAS -> immutable preflight selected anchors+context dependencies+policy revision",
      "Reviewed answer validates snapshot before reserve/provider; bypass broad retrieval/catalog examples; synthesize/verify only selected scope",
      "Admin draft -> validate typed values -> publish CAS audit -> effective policy pinned by new operations"
    ],
    "pdg_constraints": [
      {
        "description": "Graph file slice50/125 truncated; source verifies early empty/library guards, draw through GraphLens and root.disposeGraph cleanup",
        "affected_statements": [
          "frontend/public/analysis-graph.js:7",
          "frontend/public/analysis-graph.js:98",
          "frontend/public/analysis-graph.js:136"
        ],
        "implementation_consequence": "Keep callback/lifetime/accessibility contracts;3D adds GPU/context disposal and fallback. Do not infer safety from absent PDG edges."
      },
      {
        "description": "Quality file slice50/83 truncated; source checks source/post/availability, missing/cyclic parents and abstention",
        "affected_statements": [
          "backend/src/TopProblem.Core/CommentQuality.cs:24",
          "backend/src/TopProblem.Core/CommentQuality.cs:46",
          "backend/src/TopProblem.Core/CommentQuality.cs:80"
        ],
        "implementation_consequence": "Keep Unknown, context and multi-label cues; no calibrated confidence claims. Version changed policies and preserve default regressions."
      },
      {
        "description": "Source pipeline builds catalog examples and calls model.Select before comment sampler",
        "affected_statements": [
          "backend/src/TopProblem.Infrastructure/ResearchAnswers.cs:16",
          "backend/src/TopProblem.Infrastructure/ResearchAnswers.cs:34",
          "backend/src/TopProblem.Infrastructure/ResearchAnswers.cs:66"
        ],
        "implementation_consequence": "Enforce reviewed snapshot before this path; client-only filtering is insufficient."
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "Per-owner/workspace/root access and additive migrations",
        "example_location": "AGENTS.md",
        "usage_guidance": "Reuse existing C01/C02 checks; platform admin config access does not grant private source access."
      },
      {
        "pattern": "Semantic tokens and scoped UI packs from Gemini",
        "example_location": "docs/design/brandtracker-gemini-ui-batch-06.vi.md",
        "usage_guidance": "New views/styles limited to record/graph/review/admin components; keep IDs and no global CSS patches."
      },
      {
        "pattern": "Serializable SQL app lock, key/revision and quota receipts",
        "example_location": "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:82",
        "usage_guidance": "Config publish, bulk annotations and snapshot preparation are atomic/idempotent and validate before quota."
      }
    ],
    "files_to_modify": [
      {
        "file": "frontend/public/thread-detail.js",
        "symbols": [
          "renderThreadOverview"
        ],
        "intended_change": "Integrate compact record panes/header with existing metadata/source IDs"
      },
      {
        "file": "frontend/public/app.js",
        "symbols": [
          "openThread"
        ],
        "intended_change": "Mount/dispose new workspace without stale actor/response"
      },
      {
        "file": "frontend/public/index.html",
        "symbols": [
          "asset registration/thread markup"
        ],
        "intended_change": "Self-host new assets and preserve legacy IDs"
      },
      {
        "file": "frontend/public/analysis-graph.js",
        "symbols": [
          "renderEvidenceGraph",
          "draw",
          "detail"
        ],
        "intended_change": "Renderer choice and review/origin layers with existing graph semantics"
      },
      {
        "file": "frontend/public/graph-lens.js",
        "symbols": [
          "select",
          "matches"
        ],
        "intended_change": "Layer filters/caps with correct context-only counters"
      },
      {
        "file": "frontend/public/thread-synthesis.js",
        "symbols": [
          "mountThreadSynthesis"
        ],
        "intended_change": "Prepare/submit reviewed snapshot and block invalid handoff"
      },
      {
        "file": "frontend/public/workspace-routes.js",
        "symbols": [
          "route map"
        ],
        "intended_change": "Config route and existing aliases"
      },
      {
        "file": "frontend/public/minia-admin.js",
        "symbols": [
          "admin composition"
        ],
        "intended_change": "Independent config page compatible with Minia lifecycle"
      },
      {
        "file": "backend/src/TopProblem.Core/CommentQuality.cs",
        "symbols": [
          "Assess",
          "Select"
        ],
        "intended_change": "Compatibility-preserving policy overloads for new flows"
      },
      {
        "file": "backend/src/TopProblem.Core/ResearchAnswer.cs",
        "symbols": [
          "ResearchQuestion"
        ],
        "intended_change": "Optional reviewed snapshot contract"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/ResearchAnswers.cs",
        "symbols": [
          "ExecuteAsync"
        ],
        "intended_change": "Server reviewed branch before broad retrieval/catalog"
      },
      {
        "file": "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs",
        "symbols": [
          "Answer"
        ],
        "intended_change": "Validate snapshot/fingerprint/dependencies before quota/cache replay"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/ProblemDbContext.cs",
        "symbols": [
          "OnModelCreating"
        ],
        "intended_change": "Proposed new config/review/snapshot mappings"
      },
      {
        "file": "backend/src/TopProblem.Api/Program.cs",
        "symbols": [
          "composition root"
        ],
        "intended_change": "Proposed new services and endpoint registration"
      },
      {
        "file": "frontend/package.json",
        "symbols": [
          "test/dependency scripts"
        ],
        "intended_change": "Pin vendor library/build and UI test entry points"
      },
      {
        "file": "THIRD_PARTY_NOTICES.md",
        "symbols": [
          "third-party notices"
        ],
        "intended_change": "Permissive3D dependency versions/licenses and no copied noncommercial renderer"
      },
      {
        "file": "docs/design/2026-11-08-gemini-conversation-evidence-batches.vi.md",
        "symbols": [
          "proposed new contract"
        ],
        "intended_change": "Bounded UI task packs, DOM/state contracts and receipts"
      }
    ],
    "tests": [
      {
        "file": "backend/tests/TopProblem.Tests/PlatformConfigTests.cs",
        "status": "proposed new",
        "scenarios": [
          "invalid/unrecognized values rejected",
          "concurrent publish CAS one winner",
          "rollback preserves immutable revisions",
          "read exposes no secret values",
          "effective policy changes graph/preflight behavior"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/FeedbackReviewTests.cs",
        "status": "proposed new",
        "scenarios": [
          "same content two workspaces and two brands isolated",
          "source revision makes label stale",
          "invalid labels/foreign IDs reject entire bulk",
          "revision/replay and rights revocation"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/ReviewSnapshotTests.cs",
        "status": "proposed new",
        "scenarios": [
          "selected anchors plus context closure",
          "excluded anchor cannot leak as model target",
          "stale source/annotation/policy and revoked membership fail before usage",
          "same operation key idempotent"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/ReviewedResearchTests.cs",
        "status": "proposed new",
        "scenarios": [
          "record all fake provider inputs, no excluded text",
          "no broad catalog/retrieval in reviewed mode",
          "cross-workspace receipts and stale replay denied",
          "legacy readers remain compatible"
        ]
      },
      {
        "file": "frontend/tests/thread-detail-ui.cjs",
        "scenarios": [
          "metadata/highlight/paging/lazy statistics unchanged",
          "desktop panes/mobile tabs and stale response disposal"
        ]
      },
      {
        "file": "frontend/tests/graph-3d-ui.cjs",
        "status": "proposed new",
        "scenarios": [
          "real WebGL/z/camera",
          "2D/WebGL-lost fallback",
          "layer/context counters and no unsafe labels",
          "hidden/reduced-motion/dispose/actor cleanup"
        ]
      },
      {
        "file": "frontend/tests/feedback-review-ui.cjs",
        "status": "proposed new",
        "scenarios": [
          "save/CAS/retry/preserve selection",
          "policy/annotation/loading/blocked states",
          "no implicit AI call before confirmation",
          "keyboard/dark/mobile"
        ]
      },
      {
        "file": "frontend/tests/platform-config-ui.cjs",
        "status": "proposed new",
        "scenarios": [
          "draft/validate/publish/conflict/rollback",
          "applied versus restart/planned labels",
          "masked settings and admin guard"
        ]
      }
    ],
    "verification_commands": [
      "./scripts/dev.sh test",
      "npm --prefix frontend test",
      "npm --prefix frontend run test:surfaces",
      "npm --prefix frontend run test:motion",
      "npm --prefix frontend run test:monitor",
      "npm --prefix frontend run test:minia",
      "node frontend/tests/thread-detail-ui.cjs",
      "node frontend/tests/graph-workspace-ui.cjs",
      "node frontend/tests/graph-motion-ui.cjs",
      "./scripts/dotnet.sh publish backend/src/TopProblem.Api -c Release --no-restore -p:UseAppHost=false -o artifacts/conversation-evidence-release --nologo"
    ],
    "risks": [
      "Shared reader/graph entries CRITICAL and quality HIGH",
      "Unreviewed comments currently occur before sampler in model catalog",
      "GPU unsupported or large graph/battery costs",
      "Admin config must not disable hard caps/ownership or expose secrets",
      "New policy must version caches/run snapshots and preserve old receipts",
      "Research accuracy does not transfer to Vietnamese brands without a gold evaluation corpus"
    ],
    "assumptions": [
      "Keep frontend vanilla; verify existing DOM/API fixture compatibility",
      "Owner-private workspace/CRM remains; do not open collaboration",
      "Gemini model/CLI available; verify models and bounded task receipt before using UI outputs",
      "Pilot/source/AI/export rights and calibration datasets remain separate gates"
    ],
    "open_questions": [
      "Gold Vietnamese dataset/source rights and target quality thresholds",
      "Which later source/AI/billing fields can genuinely hot-reload versus require rollout",
      "Target3D node caps/FPS after actual target-device measurement; initial preserve bounded caps"
    ],
    "avoid": [
      "Do not repeat full repository discovery",
      "Do not rename persisted TopProblem assemblies/job types/DP purposes/receipt keys",
      "Do not copy GitNexus noncommercial or Twenty app source into commercial runtime",
      "Do not expose .env/.secrets/cookies/private corpus to Gemini",
      "Do not treat rule scores as calibrated confidence or reactions as author sentiment",
      "Do not trust client-side exclusion as AI input control",
      "Do not advertise planned admin settings as applied runtime behavior",
      "Do not overwrite user IDE buffers or run paid source AI to QC UI"
    ]
  }
}
```

## 12. Giả định và phần sau

[assumed] Nền frontend vanilla được giữ cho đợt này, kiểm tra bằng DOM/API hiện có; chưa có yêu cầu chuyển toàn bộ React. [assumed] Workspace vẫn owner-private; team collaboration không được mở. [assumed] Phiên Gemini CLI đã đăng nhập và còn quota: probe task + receipt trước giao UI; nếu không, báo blocker đúng model và tiếp tục phần độc lập.

[inferred] Chưa có tập gold Việt đại diện cho AWS/FPT Software/FPT University và pilot B2C: chưa tuyên bố precision/recall/calibration mới. Cần dataset có quyền, split theo source/brand/time và human agreement; nghiên cứu 2026 chỉ định hướng. Dimensional sentiment/confidence hiển thị số chỉ sau calibration.

[inferred] Toàn bộ secret registry/source rights/retention/billing/SSO/AWS theo roadmap thương mại còn gate riêng. UI control plane catalog ghi rõ phần đã áp dụng và phần cần triển khai; không dùng form giả để tuyên bố cấu hình runtime toàn hệ thống đã hoàn tất.

## 13. Definition of Done

- [ ] Reader compact, tabs/panes rõ, comments/metadata/source/refresh/highlight/paging/deep link hoạt động, không form thừa giữa flow.
- [ ] Gemini thật tạo nhiều task UI với đúng model và receipt; Codex review/integration, không leak private data.
- [ ] Graph3D thật có chiều z, camera/layers/inspector, fallback2D, selection tương ứng reader; labels/origins/context/caps rõ.
- [ ] Nhãn người duyệt lưu SQL theo brand/workspace/revision, stale rules và bulk/CAS đúng.
- [ ] Config nhóm đã ship có version/publish/rollback/validation/audit và thật sự thay đổi cơ chế; phần khác ghi rõ áp dụng/restart/planned.
- [ ] Reviewed AI chỉ nhận snapshot anchor/context đã chốt, quyền/dependencies/cache/quota được kiểm tra server; excluded text không đến provider.
- [ ] Source text giữ nguyên; SQL tests0skip, UI/WebGL/no-XSS/reduced motion/lifecycle/theme/mobile đạt; Docker healthy và dữ liệu đối soát.
- [ ] Commit theo lô đã QC, push main, báo rõ phần hoàn thành và phần còn lại; không tuyên bố sản phẩm hoàn hảo/chính xác tuyệt đối khi chưa có benchmark.

# BrandTracker × Twenty — kế hoạch CRM doanh nghiệp và triển khai AWS

> Nhiệm vụ: tích hợp sâu Twenty vào BrandTracker, giữ chuyên môn theo dõi vấn đề thương hiệu và giải pháp có bằng chứng; triển khai UI theo lô bằng Gemini, Codex kiểm soát và QC.
> Bằng chứng local: HEAD `df7d0501d68906c515cfba482ea7a0e31df218d2`, cộng working tree đang thay đổi; đây KHÔNG phải phân tích chỉ dựa vào HEAD.
> GitNexus 1.6.12: refreshed `analyze --index-only --pdg`, 2026-11-07T05:00:07Z; 568 files, 488 flows. Graph có thiếu cạnh runtime; source được ưu tiên.
> Twenty pin: `twenty/v2.56.1`, commit `60b63bd116c1441ab77d1b14c4f81e8dfe75fe47` (2026-11-05). Main đã đối chiếu ở `d539d31fee6585fe036c5d9ac998954901be813f`; không dùng main làm phiên bản production.
> Evidence schema 2; digest `021d075e848da7d19b2127ad416a686eaeef00bb385ed91f1a1a5eab9325b10f`; 23 cited paths. Exact generated plan path excluded.
> Trạng thái: tài liệu thiết kế/triển khai theo giai đoạn, không tuyên bố đã có tenant CRM, SSO hoặc đã deploy AWS.

## 1. Objective

[inferred] Xây BrandTracker thành ứng dụng CRM chuyên về danh tiếng và xử lý vấn đề: Brand → Monitor → Evidence → Issue → Action → Outcome. Twenty quản lý hồ sơ doanh nghiệp/người liên hệ, người phụ trách và công việc; BrandTracker quản lý thu gom, trích dẫn, đánh giá và đề xuất cải thiện. Không chuyển mọi bình luận mạng xã hội thành lead/contact.

[verified] Yêu cầu mới của người dùng mở rộng scope cũ vốn loại CRM và AWS; vẫn giữ ranh giới thương hiệu/doanh nghiệp/cá nhân có thương hiệu trong `docs/product/brandtracker-product-scope.vi.md:1`. Không mở lại startup discovery hay nghiên cứu chung.

Tiêu chí: cùng trải nghiệm điều hướng và danh tính; dữ liệu không rò giữa workspace; đồng bộ có retry và audit; người dùng duyệt giải pháp trước khi biến thành công việc; cài local tái lập; staging AWS có IaC, rollback và khôi phục đã diễn tập.

## 2. Current Behaviour

| Bằng chứng local | Hành vi và hệ quả |
|---|---|
| [verified] `backend/src/TopProblem.Api/BusinessAccess.cs:19` | Cookie/security stamp + vai trò Member/Admin toàn hệ thống + CSRF; `PublicCatalogOnly` chỉ lọc nguồn công khai. Chưa có workspace membership. Không coi bộ lọc này là tenant isolation. |
| [verified] `backend/src/TopProblem.Api/ResearchTopicEndpoints.cs:16` và `:24` | Topic thuộc UserId; Save có transaction Serializable, lock và revision. Workspace phải bổ sung xuyên suốt, không thay UserId bằng một header tùy ý. |
| [verified] `backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:82` | OwnerKey gắn người dùng/local; quota lock, request receipt, cache reuse, concurrent run và usage cùng một transaction. Chỉ thêm WorkspaceId ở endpoint sẽ vẫn chia sẻ cache/receipt sai. |
| [verified] `backend/src/TopProblem.Api/TopicFollowService.cs:116`, `TopicFollowJob.cs:42`, `LiveResearchEndpoints.cs:212` | Scheduler/worker chạy ngoài HTTP. Phải lưu và kiểm chứng workspace/actor ở job và lần thực thi lại. |
| [verified] `backend/src/TopProblem.Infrastructure/ProblemDbContext.cs:29`, `:101`; `ContentStore.cs:1`; `backend/src/TopProblem.Core/Models.cs:1` | Nhiều bảng nội dung/dữ liệu thu gom dùng ID toàn cục. Cần phân biệt corpus công khai và nội dung riêng, kiểm tra quyền trước retrieval/ranking/export/graph. |
| [verified] `backend/src/TopProblem.Core/Business.cs:1` | User, entitlement và thanh toán theo người dùng hiện tại; workspace billing cần migration riêng. |
| [verified] `frontend/public/index.html:1`, `frontend/package.json:1` | Frontend JS/CSS tĩnh, không phải React/Nx; đang có route hash, data DOM và test browser. Không thể đưa nguyên Twenty React frontend vào đây bằng vài package. |
| [verified] `Program.cs:157`, `compose.yaml:44`, `tools/dev/local.py:14` | SQL Server + EF + Hangfire; Docker local hiện có migration riêng, API và SQL. Không dùng SQL Server cho Twenty. |

## 3. Relevant Architecture

### 3.1 Phân tích Twenty ở phiên bản pin

[verified] Đã đọc source tại tag pin, đối chiếu main; inventory gồm `twenty-server` (NestJS/API/metadata/workspace), `twenty-front` (React), `twenty-ui` (component library), `twenty-sdk`/`twenty-client-sdk`, CLI, `twenty-shared`, apps/examples, renderer, docs và Docker. Repo sử dụng Nx/Yarn/TypeScript; stack khác .NET/vanilla hiện tại. Node/Yarn cần theo root package/lockfile tại phiên bản được chọn, không dùng runtime host của BrandTracker để build Twenty.

[verified] Compose chính thức tại [`packages/twenty-docker/docker-compose.yml`](https://github.com/twentyhq/twenty/blob/60b63bd116c1441ab77d1b14c4f81e8dfe75fe47/packages/twenty-docker/docker-compose.yml) tách server/worker, dùng PostgreSQL 16, Redis, storage và secret/encryption chung. Health `/healthz`; worker `yarn worker:prod`. Server mặc định có migration startup, worker tắt migration/cron. `latest` và mật khẩu ví dụ trong compose không phải cấu hình production.

[verified] SDK hỗ trợ app manifest, custom objects/fields/views, logic functions và front components. Ví dụ thực có `packages/twenty-apps/examples/media-notes/src/objects/media-note.object.ts`. Front component chạy trong sandbox WebWorker/RemoteDOM/iframe, DOM không đầy đủ và còn phát triển: [source docs](https://github.com/twentyhq/twenty/blob/60b63bd116c1441ab77d1b14c4f81e8dfe75fe47/packages/twenty-docs/developers/extend/apps/layout/front-components.mdx). D3/GSAP/browser-global hiện tại cần màn hình riêng hoặc adapter; phải spike trước khi hứa nhúng trực tiếp.

[verified] [LICENSE ở commit pin](https://github.com/twentyhq/twenty/blob/60b63bd116c1441ab77d1b14c4f81e8dfe75fe47/LICENSE): core chủ yếu AGPLv3; vùng đánh dấu Enterprise thuộc commercial license; các toolkit được liệt kê và twenty-ui có MIT; Application Exception cho phép app qua published extension surfaces giữ license riêng nếu không sửa/kết hợp core theo điều kiện của exception. Ngoại lệ không cấp quyền nhãn hiệu. Không mặc định mọi SSO, audit hoặc row permission đều miễn phí; kiểm tra edition và marker của đúng feature trước khi chốt hợp đồng/phân phối.

### 3.2 Quyết định tích hợp

| Phương án | Nhận xét | Quyết định |
|---|---|---|
| Fork toàn bộ Twenty core/frontend | Tích hợp sâu nhưng chi phí rebase/security/license cao; biến thành hai backend khó nâng cấp | Không chọn làm baseline |
| Iframe toàn bộ CRM | Nhanh nhưng kém focus/a11y/session/deep link và khó cảm giác một sản phẩm | Không dùng làm trải nghiệm chính |
| Chỉ nối API ngoài UI | Dễ bảo trì nhưng người dùng chuyển ngữ cảnh nhiều | Dùng làm lớp đồng bộ bắt buộc |
| Official app + native custom objects/views/widgets + connector | Giữ khả năng nâng cấp, tận dụng CRM thật, mở evidence app khi cần | Chọn baseline; P0 chứng minh SDK/edition |

[inferred] Twenty là CRM shell chính sau P2; BrandTracker Evidence Workspace giữ màn hình phân tích chuyên sâu. Tên miền đề xuất `crm.<domain>` và `insights.<domain>`; shared IdP, breadcrumb/record links, design tokens thống nhất. Không giả định cookie hai app tương thích và không phát tán service API key vào browser. Trước khi shared SSO được kiểm chứng, pilot chấp nhận hai lần đăng nhập, ghi rõ hạn chế.

### 3.3 Chủ sở hữu dữ liệu và mô hình nghiệp vụ

| Entity | System of record | Thiết kế |
|---|---|---|
| Workspace membership/CRM role | Twenty + mapping IdP được kiểm chứng | BrandTracker local Workspace/Membership projection; quyền dữ liệu phân tích do backend xác minh |
| Company, Person, Task/Note | Twenty native | Contact cần đồng ý/import có chủ đích; social author không tự tạo Person |
| Brand | Twenty custom object | `kind=business/product/public_person`, optional company/person relation, canonical domain/aliases; không đồng nhất company và brand |
| BrandMonitor / Evidence / AnalysisRun | BrandTracker | Twenty chỉ projection tóm tắt + evidence link; giữ source, timestamp, confidence, suppression |
| BrandIssue | Twenty custom object | brand, severity, state, assignee, dueAt, evidenceSummary, analysisLink, externalId; lifecycle Open→Triaged→In progress→Resolved→Reopened |
| ImprovementAction | Twenty Task hoặc custom object sau spike | owner, approval, due, expectedOutcome, status; chỉ tạo sau người duyệt |
| Recommendation | BrandTracker | Candidate/Accepted/Rejected, lý do và citations; luôn thể hiện đề xuất chưa kiểm chứng |

[inferred] Keys dùng `(workspaceId, provider, externalId)` và mapping record ổn định; Twenty record UUID khác ID nguồn. Sync field ownership rõ: CRM sửa assignee/status; BrandTracker sửa evidence/count/severity suggestion. Không two-way tất cả field. Timestamp không đủ chống ghi đè: dùng revision/ETag được spike hoặc local optimistic revision + reread/merge.

## 4. GitNexus Findings

[graph] Index refresh hợp lệ bằng runner `/Users/game/.npm/_npx/5e786f48223a616c/node_modules/gitnexus/dist/cli/index.js` v1.6.12, `analyze --index-only --pdg`; đã đọc context/clusters/processes. Không build analyzer. Graph điều hướng, không là bằng chứng đầy đủ về runtime.

| Call thực đã chạy, repo=`brand-tracker` | Kết quả | Hành động kế hoạch |
|---|---|---|
| `context(Invoke, file_path=...BusinessAccess.cs)` + `impact(..., upstream, maxDepth=3, summaryOnly=true)` | “LOW”, direct=1, total=6 | Pipeline Program phải regression test auth/CSRF và workspace context |
| `context(Answer, file_path=...ResearchAnswerEndpoints.cs)` + `impact(..., upstream, maxDepth=3)` | “LOW”, direct=2, total=3 | D=1 `MapResearchAnswerEndpoints`, `TopicSynthesisService.Run`; d=2 topic endpoints; mọi entrypoint phải truyền workspace |
| `context/impact(Tick, ...TopicFollowService.cs)` | “UNKNOWN”, direct=0, receiver unresolved | Không kết luận unused; source `TopicFollowJob.cs:42` gọi qua DI |
| `context/impact(Save, ...ResearchTopicEndpoints.cs)` | “UNKNOWN”, direct=0 | Source `ResearchTopicEndpoints.cs:107` có route delegate gọi Save |
| `context/impact(OnModelCreating, ...ProblemDbContext.cs)` | “UNKNOWN”, direct=0 | EF override gọi runtime; mọi DB access/migration bị ảnh hưởng |
| `explain(BusinessAccess.cs, limit=5)` | “totalFindings: 0”; không mô hình đầy đủ closure/field/implicit flows | Vẫn bắt buộc abuse tests tenant/auth |

[verified] Source bổ sung caller bị graph bỏ sót: `LiveResearchEndpoints.cs:212` gọi `Answer`. Plan account cả route trực tiếp, topic synthesis, live job, scheduled follow và EF runtime. Graph LOW không có nghĩa rủi ro tenant migration thấp. Nếu execution thay source phải re-anchor/index lại theo workflow thực thi.

## 5. Statement-Level PDG Findings

[graph] `pdg_query(mode=controls,target=BusinessAccess.cs,limit=30)` chỉ ra: invalid stamp/user→null; unauth→401; non-admin route→403; mutation→antiforgery validation→next. [verified] Source `BusinessAccess.cs:19–44` xác nhận thứ tự. Workspace resolution phải sau identity validation, trước query/handler; webhook có cơ chế xác thực độc lập, không bỏ CSRF toàn `/api`.

[graph] `pdg_query(mode=flows,target=ResearchAnswerEndpoints.cs,variable=owner,limit=25)` ghi nhận owner định nghĩa ở dòng 90 chảy vào lock resource 97, existing receipt 105, cached/new OwnerKey 126/139 (cùng các owner ở reuse helper). [verified] Source `:90–152` cho thấy quota/receipt/cache/new run cùng transaction. Workspace bổ sung đồng thời ở hash partition, cache, uniqueness, usage lock, cancellation/refund, và tất cả retrieval. Không sửa riêng OwnerKey rồi coi như hoàn tất.

[verified] `TopicFollowService.Tick` lấy chủ topic trước transaction và chặn disabled/future/in-flight/brand-scope. Worker không được tin ambient HttpContext. Job payload chỉ workspace+entity+actor identifiers, load lại membership/permission khi chạy, dừng/refund khi membership bị thu hồi; idempotency và locks giữ nguyên semantics.

## 6. Proposed Changes

Các file mới dưới đây là **đề xuất**, chưa tồn tại ở baseline. Source symbol hiện có đã được xác minh; trước từng lần sửa executor vẫn chạy impact theo AGENTS.

### 6.1 Ranh giới workspace — điều kiện trước CRM pilot nhiều doanh nghiệp

- [inferred] Mới `backend/src/TopProblem.Core/Workspaces.cs`: Workspace, Membership, role capabilities, WorkspaceContext; mapping Twenty workspace/user với IdP subject; unique provider IDs, tenant-aware audit.
- [inferred] Mới `backend/src/TopProblem.Api/WorkspaceAccess.cs`: resolve workspace từ route/session có xác minh membership, deny by default; không cho client đổi workspace bằng header mà không authorization. Internal connector dùng token ngắn hạn audience/scopes riêng.
- [verified→change] `BusinessAccess.Invoke`, `ProblemDbContext.OnModelCreating`, `ResearchTopicService.Save`, `ResearchAnswerService.Answer`, `TopicFollowService.Tick`: thêm workspace ở owner/filters/indexes/locks/job payload; giữ UserId như actor/legacy owner; thêm composite unique/indexes và phòng IDOR ở reads/exports/graph/notifications.
- [inferred] Content công khai có thể deduplicate ở corpus chung nhưng chỉ trả data qua grants đã kiểm tra; nội dung riêng bắt buộc WorkspaceId và namespace ID riêng. Suppression/tombstone phải xóa projection/cache/vector ở mọi nơi có bản sao; private uploads không đi global content table thiếu partition.
- [inferred] Migration expand/backfill/validate/contract: mỗi user cũ có personal workspace; không tự gộp theo email domain; user/admin/system content không rõ owner đưa vào quarantine/system corpus có policy, không gán cho workspace đầu tiên. Backfill counts + SQL FK/index + cross-tenant test trước bật enforcement; contract ở release sau.

### 6.2 App Twenty và connector

- [inferred] Mới `integrations/twenty-app/`: manifest pin SDK, objects/fields/views/commands/front-components; stable UUID; widgets “Vấn đề đang mở”, “Bằng chứng mới”, “Giải pháp chờ duyệt”; action “Mở BrandTracker” dùng opaque authorized link. Không nhúng API token vào URL.
- [inferred] Mới `backend/src/TopProblem.Integrations.Twenty/`: typed REST/GraphQL client generated từ schema của bản pin sau spike, mapping, retries/backoff/jitter, rate limit, tenant-scoped credentials, error taxonomy, health/circuit breaker. Không hardcode endpoint/object name chưa introspect.
- [inferred] Outbox ghi cùng transaction với domain event; dispatcher → SQS + DLQ trên AWS, local transport in-process/SQL polling; inbox dedup theo `(workspace,integration,eventKey)`; mapping upsert unique; at-least-once và reconciliation, không hứa exactly-once.
- [verified→constraint] Webhook source pin `.../webhook/jobs/call-webhook.job.ts:38–45,89–100`: khi secret có, HMAC SHA256 của `${timestamp}:${JSON.stringify(payloadWithoutSecret)}`, timestamp milliseconds, nonce header; signature là hex. Payload type chứa eventName/workspaceId/record/objectMetadata, khác ví dụ docs generic. Contract test lưu raw body thực server gửi; verify raw bytes sau kiểm chứng serializer, fixed-time compare, timestamp window, size limit và dedup hash. Nonce không nằm trong chữ ký nên không dùng nonce đơn lẻ làm bảo đảm replay protection.
- [inferred] Mỗi webhook phải có secret; reject unsigned/unknown workspace/payload mismatch; acknowledge sau inbox durable; không thực hiện provider call/CRM write trong request. Có duplicate/out-of-order/deletion/update conflict/suppression path. Outbound allowlist chính xác hostname nội bộ, không wildcard private network.
- [inferred] MVP sync một chiều issues/actions được người duyệt; P3 mới đưa status/assignee từ CRM về với merge rules. AI không tự gửi email, xóa CRM hoặc chạy giải pháp.

### 6.3 UI chuyên nghiệp, triển khai ngay theo lô Gemini

[inferred] Lô A chỉ nâng chất lượng evidence frontend hiện hữu, giữ nguyên ID DOM/route/API/CSRF/quota. Học pattern Twenty (sidebar gọn, toolbar, bảng dense, inspector, neutral surfaces, focus/empty states); không sao chép AGPL twenty-front vào app đóng nguồn. Tái sử dụng twenty-ui MIT khi có React/SDK boundary phù hợp; không thêm React chỉ để tô lại trang JS.

| Task giao Gemini 3.8 Flash High | Deliverable | Tiêu chí QC sau cả lô |
|---|---|---|
| UI-01 foundations | Token màu/chữ/spacing/density/border/radius, dark theme | Contrast, reduced motion, theme consistency |
| UI-02 shell | Sidebar/toolbar/breadcrumb/brand hierarchy | Route/keyboard/mobile drawer còn hoạt động |
| UI-03 tracker workspace | Research form/topic list/filters/table hierarchy | Submit/follow/cancel/revision không đổi |
| UI-04 conversations | Bảng/list/evidence metadata, selection/reader | Source links/content provenance đọc rõ |
| UI-05 evidence & proposals | Inspector/analysis/citations/action proposal states | Không fake CRM persistence; chưa triển khai không có CTA giả |
| UI-06 lifecycle & responsive | Empty/loading/error/form/focus/mobile | 390px, 768px, desktop1440, light/dark, no overflow |
| UI-07 cleanup | Bỏ decorative dashboard quá tải, dùng token thống nhất | Không thêm metric/số liệu chưa có API |

Codex giữ snapshot baseline frontend, giao tất cả task trong một batch có ranh giới file, Gemini dừng sau hoàn thành. Codex review diff cả lô, chạy tests và QC ảnh thực, sửa lỗi rồi rebuild local. Không gửi `.env`, `.secrets` hoặc session providers cho Gemini. Bộ UI này không đồng nghĩa Twenty integration đã xong.

### 6.4 AWS deployment target

[inferred] Baseline ECS Fargate, chưa cần EKS: ALB+ACM+Route53; services riêng Twenty web, Twenty worker, BrandTracker API và connector/worker khi profile đã tách được; image pin tag+digest trong ECR. Chọn linux/amd64 trước cho parity, arm64 chỉ sau kiểm tra manifest/migrations/native deps; local SQL trên M1 giữ amd64 emulation.

| Thành phần | AWS baseline | Điều kiện |
|---|---|---|
| Twenty data | RDS PostgreSQL16 | Extensions/role/schema privilege spike; không assume Aurora interchangeable |
| BrandTracker data | RDS SQL Server2022 | Chọn edition/license phù hợp; Developer local không dùng production; test `sp_getapplock`, Hangfire, migrations/SQL features trên RDS |
| Twenty queue/cache | ElastiCache compatible Redis | noeviction, auth/TLS, cluster config theo BullMQ/version test; SQS không thay thế trực tiếp Redis của Twenty |
| Connector | SQS + DLQ + SQL outbox/inbox | Alarm backlog/age/retry, safe replay có audit, payload không chứa raw sensitive evidence |
| Files | Private S3/KMS | Task role credentials nếu driver bản pin hỗ trợ, prefix/tenant ACL, signed URL ngắn hạn, lifecycle+suppression |
| Secrets | Secrets Manager/KMS | APP_SECRET, encryption key, webhook secrets; rotation có fallback theo Twenty; không log keys |
| Sessions/.NET DP | Shared persistent encrypted key repository | ECS ephemeral local volume không đủ cho nhiều replica; chọn S3/DB implementation được review, key ring stable khi rollout |
| Network | VPC, private tasks/DB/cache | ALB public443, no public DB; controlled NAT/egress cho providers; crawler/browser workers có profile/network riêng |
| Observability | CloudWatch + OpenTelemetry | trace workspace/operation IDs, redact PII; quota/refund/queue lag/sync error/deadletter alarms |

[verified] AWS ECS hỗ trợ ALB cho Fargate ([AWS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-load-balancing.html)); deployment circuit breaker dùng health checks ([AWS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-circuit-breaker.html)). [verified] BullMQ yêu cầu `noeviction` ở production ([BullMQ](https://docs.bullmq.io/guide/going-to-production)); DLQ hỗ trợ cô lập message lỗi ([AWS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html)).

[inferred] Tạo `infra/aws/terraform/` modules network/data/runtime/observability, `environments/{staging,production}`; remote state encrypted+locking theo provider pin; deploy GitHub OIDC→IAM, không access key lâu dài. Pipeline: build/tests/SBOM/scan→ECR digest→backup+one-off migration Twenty→BrandTracker migration→app manifest upgrade→canary→smoke tenant/sync→promote hoặc rollback. Migration entrypoint Twenty phải xác minh đúng tag, không invent command. Chỉ disable startup migrations khi job riêng thành công; không chạy migration đồng thời trên mọi replica.

[inferred] Production Multi-AZ, PITR/backup restore diễn tập, deletion protection, S3 versioning và retention theo yêu cầu. [assumed] Mục tiêu khởi đầu RPO≤15 phút/RTO≤4 giờ, availability99.9%, không phải SLA đã đo. Quy mô, Region và ngân sách cần chốt trước apply; dual DB+NAT+ALB có chi phí nền đáng kể. RDS SQL Multi-AZ phụ thuộc edition ([AWS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_SQLServerMultiAZ.html)).

## 7. Implementation Sequence

| Phase | Công việc theo thứ tự | Gate trước phase kế |
|---|---|---|
| P0 compatibility | Pin release/license; local isolated Twenty PG+Redis; kiểm tra arm image, SDK install/custom object/widget, webhook signed payload, API schema, app permissions, edition/SSO, S3 task role, Lambda logic-function isolation | PoC Company→Brand→Issue→widget→authorized evidence link; document feature/license matrix; không sửa core |
| A UI batch, có thể chạy ngay | Snapshot; giao UI01–07 cho Gemini model đã được người dùng chọn; Codex QC sau cả lô; sửa+rebuild local | Browser fixtures, actual login/tracker, screenshots desktop/mobile/light/dark; không thay backend |
| P1 workspace nền tảng | ADR+scope update; expand schema; backfill personal workspaces; permission context; query/export/cache/job/usage partitions; enforce+audit | Two-tenant abuse suite pass, counts migration khớp, rollback được; chưa mở nhiều doanh nghiệp trước gate |
| P2 CRM vertical slice | Create app manifests/models/views; connector CRUD; inbox/outbox; brand/topic links; user-approved issue/action; shared identity spike integration | Một workflow end-to-end persisted, no duplicate on retries, user removal revokes access |
| P3 reliability | Status/assignee inbound, conflict resolution, deletion/suppression fanout, reconciliation; audit/export; quota workspace contract | Out-of-order, outage, restore, webhook attacks pass; feature/license plan chốt |
| P4 AWS staging | Terraform, ECR, RDS/Redis/S3/SQS, DP shared, migrations jobs, OIDC CI, dashboards | Staging smoke/restore/load/rollback; security/secret scan; budget reviewed before resources |
| P5 production pilot | Small controlled workspace cohort; measured UX/perf and queue age; operational handbook | DOD §13, no unresolved tenant leaks, business owner accepts rollout |

Không ước lượng thời gian chắc chắn trước P0. Không dồn full fork, multi-tenant migration và UI rewrite vào một release. Ranh giới phase cho phép rollback độc lập.

## 8. Test Strategy

[verified] Test hiện có để mở rộng: `ResearchAnswerTests.cs` có `OwnerIsolationAndQuotaApplyToAnswers`, `InFlightDuplicateCannotStartSecondProviderRun`, `SourceSuppressionPurgesStoredAnswerAndStopsReplay`; `ResearchTopicTests.cs` có `TopicsArePrivateIdempotentAndRevisionProtected`; `BrandTrackerScopeTests.cs` có missing-brand/retired-mode guards. CI `.github/workflows/quality-build.yml:60` build .NET10, node contracts, publish assets; SQL/browser/staging là gate riêng.

| Test mới/điều chỉnh (tên file mới là đề xuất) | Input → Action → Expected |
|---|---|
| `WorkspaceIsolationTests.cs` | A và B có cùng brand/request key → query/cache/export/graph/job → B không nhận dữ liệu/usage của A; guessed GUID→404/403 |
| `WorkspaceMigrationTests.cs` | User cũ, dữ liệu không owner, pending job → migrate twice → deterministic personal workspace, quarantine, no lost rows/no duplicate |
| Existing answer/topic/follow tests | Concurrent same request, member revoked giữa queue/execution, refund → đúng một charge/refund, stale projection không lộ |
| `TwentyWebhookTests.cs` | Raw payload thực pin, ms timestamp; wrong/absent sig, old timestamp, altered body, reused nonce/new nonce duplicate body → reject/dedup correctly |
| `TwentySyncTests.cs` | Commit then dispatcher crash; duplicate queue;429/5xx; out of order; CRM deletion→retry/reconcile → one mapping, no loop/no silent resurrection |
| `EvidenceProjectionTests.cs` | Source suppression/private upload/recommendation rejection → CRM/widget/export/cache → no stale citation/private evidence, no automatic action |
| SDK app contract/e2e | Install→upgrade same UUID→uninstall/reinstall → schema consistent; role viewer cannot mutate; unsupported sandbox DOM has working fallback |
| UI batch | Existing browser fixtures + real SQL stack → login, brand scope, select tracker, evidence reader, theme/drawer/keyboard, 390/768/1440px |
| AWS staging | Deployment fails health; DB restore; Redis failover; worker terminate; secret rotate; migration fails → rollback/alerts, no data/quota loss |

Commands đã có: `./scripts/dotnet.sh build BrandTracker.slnx -c Release -p:UseAppHost=false`; `./scripts/dotnet.sh test BrandTracker.slnx -c Release`; `npm --prefix frontend test`; `npm --prefix frontend run test:browser`; `npm --prefix frontend run test:local`; `./scripts/dev.sh up/status` (chạy riêng từng command). SQL/browser tests cần local stack + môi trường theo docs, không ghi secrets vào lệnh/log. SDK/IaC commands bổ sung sau P0 pin toolchain, không coi như hiện có.

## 9. Risk and Impact Analysis

- [inferred] **CRITICAL thiết kế: tenant isolation**. Tất cả d=1 `MapResearchAnswerEndpoints`, `TopicSynthesisService.Run`, Program middleware, và source-only `LiveResearchJob`/`TopicFollowJob`/EF runtime phải được update+test đồng thời. Không tin graph0caller là an toàn.
- [inferred] **HIGH: cache/locks/quota migration**. New workspace billing không vô tình đổi personal plan hoặc double spend; cho phép rollback schema expand trước contract, chạy concurrency trên SQL thật/RDS.
- [inferred] **HIGH: nguồn và suppression**. CRM không lưu bản sao toàn bộ raw comment khi không cần; authorized links kiểm tra quyền lại, exported data có retention và deletion tracking.
- [inferred] **HIGH: license/edition/upgrade**. Không copy core hoặc ngầm unlock Enterprise. Pin SDK/server; compatibility CI cho mỗi upgrade; owner chịu trách nhiệm đánh giá nghĩa vụ phân phối/network modifications.
- [inferred] **HIGH: webhook/SSO trust**. HMAC optional ở upstream phải cấu hình required ở connector; validated identity không tự đồng nghĩa active membership; webhook workspaceId phải match configured credential mapping.
- [inferred] **MEDIUM: two databases and eventual consistency**. UI hiển thị pending/failed sync + lastSyncedUtc, reconciliation có metric; không distributed transaction giữa SQL và PG.
- [inferred] **MEDIUM: sandbox/UI regressions**. Native widget trước, full evidence screen fallback. UI Gemini thay presentation trong file boundary; root QC actual runtime rồi tích hợp.
- [inferred] **MEDIUM: AWS/runtime**. Không chạy Docker-in-Docker để execute untrusted logic trên Fargate; kiểm chứng Lambda driver/isolation hoặc disable custom code cho pilot. SQL local Developer không đưa lên prod. DP keys và encryption key có backup/rotation.

## 10. Files Expected to Change

| Existing file / proposed area | Symbols/responsibility | Phase |
|---|---|---|
| `frontend/public/index.html`, mới `enterprise-*.css` | Scoped presentation; preserve DOM/JS contracts | A |
| `docs/product/brandtracker-product-scope.vi.md`, README | CRM scope mới, boundaries, runbooks | P1/P2 |
| `BusinessAccess.cs`, mới `WorkspaceAccess.cs` | Invoke/identity/membership | P1 |
| `ResearchTopicEndpoints.cs`, `ResearchAnswerEndpoints.cs`, `TopicFollowService.cs`, `TopicFollowJob.cs`, `LiveResearchEndpoints.cs` | Owner/cache/locks/background scope | P1 |
| `ProblemDbContext.cs`, `ContentStore.cs`, mới Core/Workspaces.cs + migrations | Partition/public-private storage/backfill | P1 |
| Mới `integrations/twenty-app/`, `backend/src/TopProblem.Integrations.Twenty/` | Official app and typed connector | P0/P2 |
| `Program.cs`, compose override mới | register workspace/services, split workers/migration profile | P1/P4 |
| Mới `infra/aws/terraform/`, deployment workflow/runbooks | IaC, health, rollout, restore | P4 |
| Existing tests §8 + new workspace/integration suites | Regression/abuse/contract/concurrency | All |

Paths viết tắt trong bảng là các file exact được nêu tại §2/§6. Các vùng mới không được hiểu là đã có implementation.

## 11. Reusable Implementation Context

```json
{
  "implementation_context": {
    "task_summary": "Integrate Twenty official app and tenant-safe BrandTracker evidence service; deliver Gemini UI batch first; AWS ECS delivery in gated phases.",
    "acceptance_criteria": [
      "Tenant isolation",
      "Evidence-linked CRM workflows",
      "Batch UI QC",
      "Reproducible AWS staging and rollback"
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "df7d0501d68906c515cfba482ea7a0e31df218d2",
      "generated_plan_path": "docs/plans/2026-11-07-gitnexus-plan-twenty-crm-aws-integration.md",
      "global_dirty_digest": {
        "algorithm": "sha256",
        "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
        "value": "021d075e848da7d19b2127ad416a686eaeef00bb385ed91f1a1a5eab9325b10f"
      },
      "cited_path_manifest": [
        {
          "path": ".github/workflows/quality-build.yml",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:f13cce5a9b69ea2a45d432573bc9dab4f63c4d8c19e8c5715000d7830d71fef9",
          "index_digest": "sha256:f13cce5a9b69ea2a45d432573bc9dab4f63c4d8c19e8c5715000d7830d71fef9",
          "worktree_digest": "sha256:16b4004b33a99367c7da82a76bc571d4e9ddd69afee3178c7bf82148a47ffb6e",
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
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7354beb309b133f9da8145c61c920182d56598023110d5fa455ad6d51880b583",
          "index_digest": "sha256:7354beb309b133f9da8145c61c920182d56598023110d5fa455ad6d51880b583",
          "worktree_digest": "sha256:4f6ee98787cefac5bed9e4395149da8d1025252689c42e7e3703e3d318d5dbfa",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/BusinessAccess.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:22f2f41840b9e4448d701286b18ac82e613acc2f7cbbe68170557338187b9d25"
        },
        {
          "path": "backend/src/TopProblem.Api/LiveResearchEndpoints.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:1592dbec2fa207a0f76c67e646c1b2dbacfaa7fad22e0c88af8b0afb5b50962e"
        },
        {
          "path": "backend/src/TopProblem.Api/Program.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:0698ce78d81338e0e18d46f5c8803d08a9e5c6cc1f95427ed4bda678ca78d5ac"
        },
        {
          "path": "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:ab4aa6c07ecadafb4e338063c28fd2205b66547ab0fe816a0986a1d6029d710c"
        },
        {
          "path": "backend/src/TopProblem.Api/ResearchTopicEndpoints.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:ebd8994282b050085f30bda28a84545eda7a80182e11091b6ebaebe3ec732e10"
        },
        {
          "path": "backend/src/TopProblem.Api/TopicFollowJob.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:2a42bdab8e57e21b1e480e3f43e5768f0f282f86eaab599fda5b8754b7d91f84"
        },
        {
          "path": "backend/src/TopProblem.Api/TopicFollowService.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:c5185bc48d82d8ba922554e0b1dcde70eeed4351af929ece1b53cc78ad5c86b5"
        },
        {
          "path": "backend/src/TopProblem.Core/Business.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:fa8edd74691528fc4b048393b7acb0ccdc112298137de4e619bd1227c3fe9a33"
        },
        {
          "path": "backend/src/TopProblem.Core/Models.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:93c145022b5798a68424cd11290e4288850bd6b41e62b3c99bc83c9d56d4e0de"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/ContentStore.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:88dc95ce66368dc192b0879b794c063df00ef2266d746612b657c87e4059cf3c"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/ProblemDbContext.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:959394210f262a4cb7acf47690fcb641ca82964f0efe68839243f055a41007e8"
        },
        {
          "path": "backend/tests/TopProblem.Tests/BrandTrackerScopeTests.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:43378eef7d14fcc54298b821c5d9ae6462cf9e5f043a247bf6abccea4b920534"
        },
        {
          "path": "backend/tests/TopProblem.Tests/ResearchAnswerTests.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:f60be584520e41d93099ad1a9efad6f3361582b8ac5ba3cee96ce9cea9a528d9"
        },
        {
          "path": "backend/tests/TopProblem.Tests/ResearchTopicTests.cs",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:a4767a76529bd4c8de136a2ff358f4bba185a4121dffbc1f45d34ff0a37918f8"
        },
        {
          "path": "compose.yaml",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:e7924b4f190484faa9666007f2c62834bea4f25819d03d0d8a6ed85953ec71a4",
          "index_digest": "sha256:e7924b4f190484faa9666007f2c62834bea4f25819d03d0d8a6ed85953ec71a4",
          "worktree_digest": "sha256:344e4cad0f4e9b82a804f4e9e398cd44ad83bab40e29e8d5ead1af43f3379dad",
          "untracked_digest": "absent"
        },
        {
          "path": "docs/architecture/brandtracker-project-audit-2026-11-07.vi.md",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:e2466f427df2a83d9ca29a03d456decd029a13795b1c36b5ceef3a40363803e2"
        },
        {
          "path": "docs/product/brandtracker-product-scope.vi.md",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:03347c177b05e3268a5cab8067014113290179ace31de99e48f7ce2b5a61c19f"
        },
        {
          "path": "frontend/package.json",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:f57ec8647f4ca9746ad266665098cca24f46df49efa87b04d8765e7195a4e102"
        },
        {
          "path": "frontend/public/index.html",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:99d5864b92c22daed341dba96ce84b34e4c07fa8344c3e4078d71d04d29cb9f3"
        },
        {
          "path": "infra/docker/Dockerfile",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:efffc4e1bd4ac11bbf8b0ed7adc72c2fcd1a70db1195d20dc3b3ce80967accfb"
        },
        {
          "path": "tools/dev/local.py",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "regular"
          },
          "state": "untracked",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "sha256:edba6e6aa657bcc4ff8c67c658580f65c56364b732b2a6ea465eddffae9cf97d"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "BusinessAccess.Invoke",
        "file": "backend/src/TopProblem.Api/BusinessAccess.cs",
        "lines": "19-44",
        "role": "identity and CSRF boundary"
      },
      {
        "symbol": "ResearchAnswerService.Answer",
        "file": "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs",
        "lines": "82-155",
        "role": "quota/cache/receipt transaction"
      },
      {
        "symbol": "ResearchTopicService.Save",
        "file": "backend/src/TopProblem.Api/ResearchTopicEndpoints.cs",
        "lines": "24-49",
        "role": "owned revision-protected topic write"
      },
      {
        "symbol": "TopicFollowService.Tick",
        "file": "backend/src/TopProblem.Api/TopicFollowService.cs",
        "lines": "116-153",
        "role": "scheduled scope and run enqueue"
      },
      {
        "symbol": "ProblemDbContext.OnModelCreating",
        "file": "backend/src/TopProblem.Infrastructure/ProblemDbContext.cs",
        "lines": "29-104",
        "role": "constraints and current public-corpus filtering"
      }
    ],
    "related_symbols": [
      {
        "symbol": "MapResearchAnswerEndpoints",
        "relationship": "CALLS Answer",
        "relevance": "direct caller"
      },
      {
        "symbol": "TopicSynthesisService.Run",
        "relationship": "CALLS Answer",
        "relevance": "direct caller"
      },
      {
        "symbol": "LiveResearchJob.RunAsync",
        "relationship": "source-derived CALLS Answer",
        "relevance": "graph omitted runtime path"
      },
      {
        "symbol": "TopicFollowJob.RunAsync",
        "relationship": "source-derived DI CALLS Tick",
        "relevance": "graph unresolved receiver"
      },
      {
        "symbol": "Program",
        "relationship": "middleware/runtime composition",
        "relevance": "Invoke pipeline and EF runtime"
      }
    ],
    "execution_path": [
      "Validated identity→workspace membership→scoped query/command",
      "Save topic with transaction+revision→schedule with explicit workspace",
      "Answer: owner partition→lock→receipt/cache→reserve usage→provider→evidence verification→publish/refund",
      "Approved issue→SQL outbox→queue→Twenty upsert→mapping; inbound webhook→verified durable inbox→merge/reconcile"
    ],
    "pdg_constraints": [
      {
        "description": "Identity/role and mutation CSRF guard precede next handler",
        "affected_statements": [
          "backend/src/TopProblem.Api/BusinessAccess.cs:31",
          "backend/src/TopProblem.Api/BusinessAccess.cs:35",
          "backend/src/TopProblem.Api/BusinessAccess.cs:40"
        ],
        "implementation_consequence": "Resolve authorized workspace after identity, before data; separate signed webhook auth"
      },
      {
        "description": "Owner data flows into lock/receipt/cache/new run",
        "affected_statements": [
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:90",
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:97",
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:105",
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:126",
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:139"
        ],
        "implementation_consequence": "Migrate partition and transaction constraints together"
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "Expand/backfill/validate/contract",
        "example_location": "backend/src/TopProblem.Infrastructure/ProblemDbContext.cs",
        "usage_guidance": "Add workspace without breaking receipts, jobs or source IDs"
      },
      {
        "pattern": "Revision protected ownership write",
        "example_location": "backend/src/TopProblem.Api/ResearchTopicEndpoints.cs:24",
        "usage_guidance": "Retain actor and concurrency guards"
      }
    ],
    "files_to_modify": [
      {
        "file": "frontend/public/index.html",
        "symbols": [],
        "intended_change": "See phases in sections 6/10"
      },
      {
        "file": "docs/product/brandtracker-product-scope.vi.md",
        "symbols": [],
        "intended_change": "See phases in sections 6/10"
      },
      {
        "file": "backend/src/TopProblem.Api/BusinessAccess.cs",
        "symbols": [],
        "intended_change": "See phases in sections 6/10"
      },
      {
        "file": "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs",
        "symbols": [],
        "intended_change": "See phases in sections 6/10"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/ProblemDbContext.cs",
        "symbols": [],
        "intended_change": "See phases in sections 6/10"
      }
    ],
    "tests": [
      {
        "file": "backend/tests/TopProblem.Tests/ResearchAnswerTests.cs",
        "scenarios": [
          "Workspace-scoped receipt/cache/quota; duplicate requests; revoked member; suppression"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/ResearchTopicTests.cs",
        "scenarios": [
          "Personal workspace migration and revision conflicts"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/WorkspaceIsolationTests.cs (new)",
        "scenarios": [
          "Cross-workspace IDOR, exports, private corpus, jobs"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/TwentyWebhookTests.cs (new)",
        "scenarios": [
          "Real raw HMAC contract, millisecond timestamp, replay/dedup, tenant mismatch"
        ]
      }
    ],
    "verification_commands": [
      "./scripts/dotnet.sh build BrandTracker.slnx -c Release -p:UseAppHost=false",
      "./scripts/dotnet.sh test BrandTracker.slnx -c Release",
      "npm --prefix frontend test",
      "npm --prefix frontend run test:browser",
      "npm --prefix frontend run test:local",
      "./scripts/dev.sh status"
    ],
    "risks": [
      "Cross-tenant leakage",
      "Quota/cache transactional regression",
      "AGPL/Enterprise edition obligations",
      "Two-store eventual consistency",
      "Sandbox/SSO compatibility",
      "Production DP/encryption key loss"
    ],
    "assumptions": [
      "P0 verifies official app/SDK/API/edition/SSO against pinned Twenty",
      "P0/P4 verify RDS SQL features, PG privileges, S3 task role, Redis TLS, image architecture and migration entrypoint",
      "AWS Region/budget/domain/scale and workspace billing remain unconfirmed",
      "RPO/RTO/SLA are targets until tested"
    ],
    "open_questions": [
      "Which edition meets required SSO/row-level/audit capabilities?",
      "What production scale and budget/Region?",
      "Use native Task or custom ImprovementAction after object relation spike?"
    ],
    "avoid": [
      "Do not repeat full repository discovery",
      "Do not silently fork/copy Twenty core",
      "Do not trust a workspace header without membership validation",
      "Do not expose API/webhook/provider secrets to browser or Gemini",
      "Do not rename internal TopProblem contracts without migrations",
      "Do not claim CRM/AWS implemented from the UI batch",
      "Do not let AI auto-send messages or execute proposals"
    ]
  }
}
```

## 12. Assumptions and Open Questions

- [assumed] Chọn official-app+connector là baseline kỹ thuật; P0 phải chứng minh SDK widget, app permission scope, API keys và SSO ở edition chọn. Nếu fail, vẫn giữ API/deep link boundary; không tự chuyển sang core fork.
- [assumed] Chưa chốt quy mô, AWS account/Region/domain/budget, entitlement workspace và SLA. Validate bằng traffic model và AWS calculator trước apply; chưa provision tài nguyên trong tác vụ này.
- [assumed] S3 credentials chain, ElastiCache TLS/version, RDS extension privileges, image arm64 và exact migration entrypoint chưa chứng minh runtime; P0/P4 spike phải ghi kết quả.
- [assumed] RPO15m/RTO4h/99.9% chỉ là target ban đầu. Restore/load tests mới chứng minh mức đạt được.
- [verified] UI authoring model người dùng đã chọn Gemini3.8 Flash High do Antigravity không có Gemini3.5 High. Codex là owner QC và tích hợp; model name không thay kiểm tra source/runtime.
- [inferred] Defer: đổi mọi internal `TopProblem.*` namespace/migration/cookie purpose; chuyển toàn bộ SQL sang PostgreSQL; broad marketing automation; tự gửi phản hồi PR; Kubernetes/multi-region/warehouse. Chỉ làm khi có ADR và nhu cầu đo được.
- Giới hạn graph: dynamic DI/lambda/EF caller không đầy đủ; source-only links đã account; no findings từ taint analyzer không phải bằng chứng an toàn. Phân tích repo không phải audit toàn bộ mọi module CRM chưa dùng.

## 13. Definition of Done

1. App Twenty cài/upgrade bằng manifest version pin, Brand/Issue/Action relations và widget chạy với quyền thật; không chỉnh core để đạt MVP.
2. Người dùng mở Company/Brand→monitor→evidence→duyệt issue/action→theo dõi outcome; lưu thật qua reload và audit có actor/workspace/correlation.
3. Two-tenant tests bao phủ API/cache/receipt/quota/jobs/raw/private evidence/export/webhook; không mở pilot multi-business khi còn fail.
4. Outbox/inbox idempotent, outage/reorder/delete/suppression tests pass, queue lag/error có alarm/runbook.
5. UI Gemini qua review diff và desktop/mobile/light/dark/keyboard QC; không route/CTA/metric giả; API contracts không đổi ở lô A.
6. AWS staging deploy từ IaC + OIDC, migration one-off, health/rollback/restore được diễn tập; license/edition/secret rotation/backup rõ owner.
7. README, scope, setup local, AWS ops, architecture ADR và feature/license matrix đồng bộ; báo riêng phần đã triển khai và phần kế hoạch còn lại.

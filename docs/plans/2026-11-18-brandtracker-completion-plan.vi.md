# Kế hoạch hoàn thiện BrandTracker — 18/11/2026

**Mục tiêu triển khai trước:** người dùng theo dõi AWS có thể thu thập phản hồi công khai bằng các đường không yêu cầu cookie hoặc API key, đọc và duyệt bằng chứng, tạo vấn đề/hành động và theo dõi kết quả. Khi một nền tảng chặn truy cập, các nguồn khác và dữ liệu đã lưu vẫn hoạt động; hệ thống trả trạng thái chính xác và có đường xử lý tiếp.

Kế hoạch dựa trên [QC thực tế](../architecture/brandtracker-project-qc-2026-11-18.vi.md), không coi sơ đồ hay số test pass là nghiệm thu toàn bộ sản phẩm. [Backlog máy đọc được](2026-11-18-brandtracker-qc-backlog.json).

**Trạng thái cập nhật 18/11:** đã triển khai Phase0 và phần ưu tiên anonymous crawl của Phase1, cùng runtime publish/CI gates. Backend 948/948 test SQL/.NET pass, UI 13 suite pass; canary API/Hangfire/SQL có bằng chứng YouTube/TikTok. Backlog hiện có 6 closed, 4 partial, 2 open và 2 deferred. [Báo cáo triển khai](../research/public-crawl-integration-2026-11-18.vi.md) ghi rõ phần đã làm và giới hạn. Các phase CRM intake, soak/restore, AI và AWS vẫn tiếp tục theo gate bên dưới; chưa nghiệm thu toàn bộ kế hoạch.

## 1. Quyết định thiết kế

1. Giữ .NET API + Hangfire SQL + SQL Server hiện có; chạy Windows local không Docker. Không thêm queue hoặc microservice mới khi chưa có lý do đo được.
2. Crawl không phụ thuộc AI. Khi AI tắt, đọc content, đánh dấu relevance/aspect thủ công và xử lý CRM vẫn khả dụng.
3. Tách **discovery**, **post**, **comments**, **replies** và **coverage** thành năng lực/kết quả riêng. Link/snippet/metadata không được tính là comment hoặc trải nghiệm khách hàng.
4. YouTube là nguồn anonymous ưu tiên do đã có bằng chứng thật. TikTok là best effort theo URL công khai; Facebook/Threads giữ trạng thái chưa xác minh/không khả dụng, không bật claim đầy đủ.
5. URL đã biết đi vào owned batch/import collector hiện có, không ép search trước. Tôn trọng source gate, RetryAfter và yêu cầu đăng nhập; không reset cooldown, đổi provider hay giả session để vượt chặn.
6. Tạo case từ phản hồi hoặc AI finding luôn qua người duyệt, giữ lineage và chống tạo trùng. Không tự đăng bình luận hoặc xử lý thay người dùng.
7. Mọi mở rộng AI/Bedrock/AWS/SSO là bước sau các gate dữ liệu, quyền và vận hành; không làm chậm pilot không key.

## 2. Luồng đích

~~~mermaid
flowchart LR
    U[Chọn thương hiệu] --> P[Chọn query hoặc URL]
    P --> D[Discovery công khai]
    P --> F[Đọc URL công khai]
    D --> F
    F --> C[Chuẩn hóa và checkpoint]
    C --> S[(SQL Server)]
    S --> R[Lọc và review bằng chứng]
    R --> H[Người dùng duyệt vấn đề]
    R --> A[AI khi được bật]
    A --> H
    H --> K[Case và hành động]
    K --> O[Kết quả và theo dõi lại]
    O --> S
~~~

State cần tách: queued/running/partial/complete/cancelled/failed cho job; ready/unknown/cooling-down/login-required/challenge cho nguồn; discovered/post-only/comments-partial/replies-partial cho coverage. Đừng dùng một cờ enabled để diễn tả cả ba nhóm.

## 3. Phase 0 — Đóng lỗi đã tái hiện và lấy lại gate QC

**Ước lượng:** 2–4 ngày công. Chặn merge phát hành có phạm vi liên quan cho tới khi các AC tương ứng đạt.

| Task | Phạm vi thay đổi | Acceptance criteria |
|---|---|---|
| F0-01 / QC-02 | RedditClient retry/budget; GatewaySocialSearch và LiveResearchJob error boundary | 3 phản hồi lỗi không còn làm văng BudgetExceededException ra search; retry không vượt budget; mã retry/rate/cancel có nghĩa; một nguồn lỗi không bỏ qua nguồn tiếp theo |
| F0-02 / QC-01 | Gateway provenance, ContentRevisions, freshness consumers | Fetch lại dữ liệu hệt nhau giữ answer Complete và run Running; review không stale vì timestamp; đổi text/parent/availability hoặc dữ liệu được policy coi là thay đổi vẫn invalidate đúng |
| F0-03 / QC-03 | enterprise-pages-ui fixture review | Fixture phản ánh DTO thật; suite không pageerror; giữ tất cả assertion |
| F0-04 / QC-04 | conversation-evidence-workspace response boundary | `null`, `[]`, thiếu rows/counts, lỗi HTTP, response cũ sau đổi brand đều hồi phục/hiện lỗi; không update state sai, không mất draft hợp lệ |
| F0-05 / QC-05 | Admin semantic color tokens theo nền thật | Các trạng thái dark/light đang fail đạt contrast đã quy định; TypeScript/build và 132 trạng thái đo lại đạt |

**Trình tự kỹ thuật:**

- Ghi lại working tree hiện hữu và tạo nhánh/patch chỉ cho phần mình sửa; không reset thay đổi đang có.
- Trước sửa symbol phải chạy GitNexus impact; báo direct callers/process/risk, đặc biệt ContentRevisions có phạm vi ảnh hưởng lớn.
- F0-01 phải test 429 với RetryAfter, 503, timeout, hủy và budget; không chỉ thêm catch chung nuốt lỗi.
- F0-02 ưu tiên loại thời gian quan sát khỏi hash stable ở ranh giới provenance. Chỉ đổi semantics Observation toàn hệ thống nếu thật sự cần và đã đánh giá cache/annotation/snapshot/reuse.
- Không chạy paid AI để kiểm tra cache: dùng model fixture + SQL.
- Cập nhật một lần phiên bản cache/pipeline nếu semantics buộc phải đổi; receipt cũ không được tự phát sinh AI call mới.

**Gate G0:** lỗi tái hiện có regression; full SQL không skip; JS/Admin pass; browser surface đạt. Không bỏ/giảm test để qua gate.

## 4. Phase 1 — Crawl đa nguồn không cookie/key

**Ước lượng:** 5–8 ngày công, sau G0. Đây là ưu tiên phát triển chính.

### F1-01 — Capability và health theo operation

API công bố: source, provider, operation, configured, runtimeReady, lastAttempt/lastSuccess, observedError, notBefore, coverageLevel, limitation. “Unknown” là giá trị hợp lệ; không tự đổi thành Ready khi package đã cài.

UI cần hiển thị ngắn, ví dụ: “Tìm được liên kết”, “Đọc được bài”, “20 bình luận đã lưu”, “Reply chưa kiểm tra”, “Nguồn yêu cầu đăng nhập”. Health endpoint live của process không dùng làm bằng chứng crawl thành công.

**AC:** trạng thái đúng trong fixture và probe có dữ liệu/empty/index miss/challenge/login/429/timeout; không lộ cookie, URL nội bộ, raw headers hoặc credential.

### F1-02 — Đưa URL-only vào flow chính bằng chức năng hiện có

Dùng batch/import URLs ở Endpoints/CrawlImportEndpoints và owned collectors; nối UI theo thương hiệu, giữ canonical IDs, admission và idempotency. Chế độ này không gọi social search không cần thiết.

Nếu source đã cooling down, trả thời điểm có thể thử lại; không mở worker để vô hiệu gate. Nếu URL không còn khả dụng, giữ lý do và không sinh issue từ snippet thay cho dữ liệu.

**AC:** AWS URL YouTube đi tới SQL/evidence không cần search/cookie/AI; URL TikTok chỉ coi đạt khi một lượt fetch công khai thật thành công và ghi rõ comments/replies thực có. Cross-owner/invalid host/duplicate URL/expired content/cancel đều có test.

### F1-03 — Làm vững YouTube từ search tới resume

Giữ adapter native; gateway metadata chỉ là kết quả post-only khi cần. Chuẩn hóa cursor/checkpoint, giới hạn comment/request theo lựa chọn user, giữ parent unresolved và partial.

**AC:** happy path, comment-disabled, missing continuation, layout change, duplicate page, page lỗi giữa chừng, restart/resume và tombstone; không nhân đôi content/admission. Chạm budget phải kết thúc có thể hiểu được, không hiển thị “đã lấy tất cả”.

### F1-04 — Discovery dự phòng có thứ tự và phạm vi minh bạch

Dùng native/gateway đã pin theo capability thật. Có thể cho người dùng chọn discovery công khai độc lập khi không có session; đánh dấu nguồn link/snippet. Không giả rằng Exa/public-web không cần key ở máy local thì không có phụ thuộc dịch vụ, hạn mức hay outage bên ngoài.

Provider dùng fetch cursor phải được pin trong run; không nối cursor của nhà cung cấp này sang nhà cung cấp khác. Lỗi pagination cần checkpoint/replay, không tự tìm provider mới rồi ghép phần bình luận không xác định.

**AC:** setup/layout/transport failure chuyển đường hợp lệ; 401/403/429/login/challenge có terminal/backoff đúng policy; gateway rỗng không thành success có dữ liệu; fallback nào chỉ discovery không tính thành collected.

### F1-05 — Ngân sách upstream, cooldown và cách ly lỗi

Quy định riêng số job, gateway invocation, HTTP request đo được, thời gian browser/SDK và comment cap. Worker báo actual/estimated/unknown; unknown không được coi là 0.

Bổ sung shared pacing khi cần scale, đặc biệt Reddit hiện chỉ có limiter trong tiến trình. Một platform hỏng không làm toàn job fail nếu platform khác vẫn có evidence. Request hết budget, quyền bị thu hồi hay cancel phải ngừng thêm network/write.

**AC:** log/receipt thể hiện giới hạn; fault injection nguồn lỗi không vượt cap; kill worker không mất checkpoint; chưa chứng minh rate cross-replica thì khóa deployment ở số replica đã nghiệm thu.

### F1-06 — Canary công khai và bảng nguồn

Chuẩn bị tập URL nhỏ, không chỉ trang marketing AWS: bài có bình luận, bài không có bình luận, nội dung cũ/mới, bài không khả dụng. URL được chọn thủ công để biết phải kiểm tra điều gì; không cố truy cập khi nguồn từ chối.

Công cụ canary không cần model, không tự đăng nhập và không ghi vào database sản phẩm mặc định. Xuất JSON gồm thời điểm/đường đọc/số bài/comment/reply/lỗi/thời gian/request; không lưu vô hạn raw payload.

**Gate G1:**

- Có ít nhất đường YouTube search/URL → SQL/evidence đạt bằng dữ liệu thật.
- TikTok/Reddit/Facebook/Threads được đánh giá từng operation; nguồn không đủ điều kiện giữ Unavailable/Unverified.
- Source lỗi không làm mất dữ liệu của nguồn khác, job luôn có trạng thái kết thúc trong deadline.
- Partial/replay/cancel/restart và quyền sở hữu đạt trên SQL.
- Không dùng số nguồn “đã bật” làm số nguồn “đã hoạt động”.

## 5. Phase 2 — Nối review và vấn đề CRM, không cần AI

**Cập nhật 19/11:** reviewed-feedback intake đã có code/schema/UI, xem trước/xác nhận, create/merge/dedup/first action, source-version lineage và invalidation. Full .NET/SQL: 961 pass/0 skip, intake SQL/HTTP: 13 pass, UI fixture pass. [Báo cáo](../architecture/brandtracker-reviewed-crm-qc-2026-11-19.vi.md). Chưa áp dụng migration local do công cụ duyệt bước backup gián đoạn; người dùng chọn chờ. Browser+SQL thật, operational acceptance và AI finding key vẫn chưa nghiệm thu; không đánh dấu toàn bộ G2 hoàn tất.

**Ước lượng:** 4–6 ngày công, sau nền data contract G1; có thể chuẩn bị schema sau G0.

### F2-01 — Hợp đồng layer và trace chung

Chuẩn hóa trace: CollectionRun/CrawlRun → content/version → quality decision → review/snapshot → optional AnalysisRun/AnswerRun → source-linked issue → case/action.

Với AI tắt: lớp ingest, dedupe, context và review vẫn chạy; sentiment/aspect chưa xác minh giữ Unknown hoặc nhãn do người dùng duyệt. Quy tắc từ khóa chỉ là ứng viên, không biến thành “kết luận AI”.

Không bắt mọi comment chạy đủ hai pipeline AI. Hai nhánh chia sẻ policy về scope, quote, source revision và quyền; UI nói rõ kết quả thuộc nhánh nào.

**AC:** mở issue thấy được nguồn gốc và phiên bản; truy lại lý do loại/giữ; thiếu parent hoặc dữ liệu ngoài sample được thể hiện đúng.

### F2-02 — Intake reviewed feedback → case

Thêm endpoint tạo/ghép case từ tập bằng chứng đã review. Server xác nhận owner/workspace/brand/revision; người dùng xem trước tiêu đề, mô tả, bằng chứng và hành động trước khi lưu.

Schema đề xuất: intake ID, source kind, optional AnswerRunId/FindingKey, BrandId, ContentId, content version/hash, field/span, link, review status, createdBy. FindingKey nếu dùng AI phải là stable server key, không dựa riêng vào index mảng hoặc tên model viết.

Chỉ lưu nội dung nguồn theo retention policy hiện có; source bị xóa phải purge phần dữ liệu cần purge. CRM có thể giữ audit metadata phù hợp và trạng thái “nguồn không còn khả dụng”, không mặc định giữ quote vĩnh viễn.

**AC:** lost ACK/retry chỉ tạo một case/evidence link; cross-brand/cross-owner bị chặn; source đổi giữa preview và save trả conflict; user có thể ghép case cũ; không nhân đôi activity.

### F2-03 — Dedup, ưu tiên và action

Hiển thị case ứng viên trùng theo brand/source references; user quyết định ghép/tạo mới. Priority mặc định có thể chỉnh, không suy severity chỉ từ sentiment tiêu cực hoặc số lượt thích.

Giữ các guard đang có: revision, action status, pending action chặn Resolved, resolution text, reopen audit. Bổ sung cảnh báo khi bằng chứng mới mất hiệu lực, không tự mở lại/đóng case.

**AC:** luồng UI thật “phản hồi→duyệt→case→action→bằng chứng→kết quả”; SQL xác minh các liên kết; không có claim teamwork hoặc giao việc nhiều người khi backend chưa hỗ trợ.

**Gate G2:** người dùng không có AI key hoàn tất được việc phát hiện thủ công một vấn đề có nguồn, tạo hành động và ghi nhận kết quả mà không copy thông tin rời rạc.

## 6. Phase 3 — CI, runtime và release local không Docker

**Ước lượng:** 3–5 ngày công.

| Task | Kết quả cần bàn giao |
|---|---|
| F3-01 | CI SQL integration riêng, database tạm, test fail nếu integration bị skip ngoài dự kiến; không nhận secret từ PR không tin cậy |
| F3-02 | Admin npm ci/typecheck/build + kiểm tra manifest; browser fixture contract; gate enterprise-pages/flow chính |
| F3-03 | SDK matrix theo venv; hash/pin; contract test và dependency vulnerability scan Python; không bật provider cần credential trong anonymous profile |
| F3-04 | Profile local `anonymous` với native YouTube/URL collector và gateway cần thiết; readiness không yêu cầu login cookie/AI |
| F3-05 | Package/publish có runtime scripts đúng path, permission và working directory; Linux package chỉ quảng bá sau smoke riêng |
| F3-06 | Runbook install/setup/start/status/stop/migrate/rollback cho SQL Server có sẵn; kiểm tra trên một thư mục cài mới không dùng .local đã có |

Không thêm secret vào appsettings.json hoặc publish appsettings.Local.json. Không cài/nâng upstream tự động khi job đang chạy. Nâng dependency phải qua bộ regression, protocol và canary.

**Gate G3:** máy cài mới restore theo lock/pin, chạy được anonymous profile và CRM; không có code/bundle drift; artifact có license notice; không cần Docker local; rollback về gói trước không làm mất receipt hoặc chạy lại job trả phí.

## 7. Phase 4 — Ổn định, bảo mật và nghiệm thu pilot

**Ước lượng:** 4–6 ngày công và thời gian quan sát. Dùng tải pilot tham chiếu 100 lượt tìm/ngày; AI vẫn tắt. Không mặc định chuyển tải này thành hàng nghìn request lên mọi mạng xã hội.

### F4-01 — Observability và taxonomy lỗi

Một correlation chain nối run→provider→page/checkpoint→analysis/answer khi có→case. Dashboard cần phân biệt:

- Lượt có dữ liệu / partial / blocked / empty / setup / lỗi nội bộ.
- Discovery link count so với post/comment/reply lưu thật.
- Queue lag, source cooldown, retry, budget consumed, resume/replay và cancellation.
- Duplicate/invalidation bất thường; source freshness; usage unknown.
- Lỗi nội bộ tăng báo operator; blocked do nền tảng hiển thị giới hạn, không tự retry dồn.

Log có redaction, retention và owner scope; không đưa raw cookie, token, full HTML hoặc private case vào telemetry dùng chung.

### F4-02 — Fault/load/soak

Diễn tập: nguồn chậm/timeout/429/503, gateway chết, process bị kill, SQL mất kết nối, restart khi checkpoint vừa save, cancel và revoke quyền giữa fetch/write. Dùng synthetic transport cho fault nguy hiểm; live canary nhỏ cho availability.

Đo baseline trước khi chốt SLO. Soak đề xuất **48–72 giờ** ở tải có kiểm soát và hạn mức nguồn. Theo dõi memory/browser/process con, SQL locks, hàng đợi, request caps và data growth. Thử nhiều replica chỉ sau shared rate/lease phù hợp.

### F4-03 — Security/restore/migration

- Xác minh ownership/CSRF/session expiry/revocation trên endpoint mới; Admin không vượt quyền CRM.
- URL input strict canonicalization, không SSRF; text render an toàn; gateway HTTP không public tùy tiện.
- SQL account runtime quyền tối thiểu; migration qua bước riêng, backup trước bước ngoài transaction.
- DataProtection keys bền vững, mã hóa và dùng chung đúng deployment; session/cookie secure khi ra ngoài local.
- Backup mã hóa; phục hồi database vào môi trường riêng rồi kiểm tra app, job, receipt, source state và quyền.
- Diễn tập rollback package/config; không replay AI đã tính tiền hoặc source request vượt gate.
- Chốt RPO/RTO với chủ hệ thống sau đo restore; chưa ghi “đảm bảo” khi chưa có kết quả.

**Gate G4 — cho pilot anonymous:**

| Tiêu chí | Điều kiện nghiệm thu |
|---|---|
| Quyền | 0 cross-owner read/write trong bộ adversarial SQL/API |
| Toàn vẹn | Không tạo trùng content/case/intake khi replay; checkpoint giữ đúng |
| Hết budget/cancel | Không phát sinh request/write trái trạng thái đã thu hồi; final state có lý do |
| Fallback | Nguồn lỗi không hủy bằng chứng của nguồn khác; không tự vượt login/challenge/rate gate |
| Availability | Công bố nguồn/operation đã quan sát được, không cam kết full mạng xã hội |
| Hiệu năng | Có số đo queue/API/crawl theo source và giới hạn concurrency đã xác minh |
| Vận hành | Soak không leak process/memory không giới hạn; backup restore và rollback có biên bản |
| Tài liệu | Runbook và bảng limitation trùng hành vi UI/API thật |

## 8. Phase 5 — AI và AWS tùy chọn, sau pilot dữ liệu

Phase này không phải điều kiện cho ưu tiên hiện tại. Ước lượng riêng sau G4 và có cấu hình truy cập cần thiết.

### F5-01 — Nghiệm thu AI có bằng chứng

Chuẩn bị khoảng 150–200 phản hồi / 30 hội thoại tiếng Việt và một phần tiếng Anh, chia dev/test, có nhầm brand/negation/sarcasm/multi-issue/reply/counter-evidence. Hai người review một tập giao để đối chiếu nhãn; unknown giữ nguyên nếu chưa đủ dữ liệu.

Đo riêng relevance, phát hiện vấn đề, sentiment/aspect, quote fidelity, attribution, chất lượng giải pháp và mức bỏ sót. Các mục tiêu đề xuất: quote mismatch/cross-owner leakage bằng 0 trong tập nghiệm thu; precision của phát hiện tự động ở nhóm cho phép hiển thị đạt ngưỡng thống nhất trước test, ví dụ 90%. Đây là **mục tiêu đề xuất**, không phải chất lượng đã đạt.

Mở rộng multi-label/multi-issue theo evidence span nếu gold set chứng minh cần; version schema/pipeline/cache và giữ backward compatibility. Giải pháp vẫn là giả thuyết có bước kiểm chứng và người duyệt.

### F5-02 — Bedrock adapter

Tích hợp theo interface extraction/embedding/synthesizer phù hợp, IAM role phía server, model/region đã được cấp quyền; xử lý structured output, token accounting, timeout, 429, cancel và schema validation.

Không cần đưa external AI API key vào máy người dùng, nhưng vẫn cần tài khoản/quyền AWS và chi phí model. Không gọi Bedrock trực tiếp từ trình duyệt. Kết quả quay về ứng dụng/worker, lưu SQL qua lifecycle/freshness hiện có.

**AC:** contract parity, real canary được cho phép, cost receipt/unknown đúng, không vô hiệu grounding/cache/quyền để đổi provider.

### F5-03 — AWS staging và các dịch vụ ngoài

Từ sơ đồ đề xuất, triển khai IaC sau khi chốt profile đã nghiệm thu: routing/TLS, API/Hangfire và gateway private, SQL phù hợp, secret/IAM, log/alarms, backup. Quyết định compute/network/data bằng số đo; tránh thêm dịch vụ chỉ vì có icon trong mẫu.

Google/GitHub login cần implementation và OAuth callback/state/account-linking được kiểm tra; Gmail SMTP cần cấu hình/kiểm thử staging riêng. Không đánh dấu SSO/mail/Bedrock là đang hoạt động từ sơ đồ. Review chi phí theo workload đo được, không lấy 100 search = 100 HTTP request.

**Gate G5:** staging end-to-end, restore/rollback, model/cost và auth security đạt trước production. Thời gian chờ quyền nguồn/model/SSO nằm ngoài ngày công lập trình.

## 9. Phụ thuộc và thứ tự PR

| Thứ tự | PR nhỏ có thể review | Phụ thuộc |
|---|---|---|
| 1 | Reddit retry/error isolation + regression | Không |
| 2 | Stable gateway provenance/freshness + SQL regression | Impact toàn các consumer hash |
| 3 | Fixture review + UI guard + Admin contrast | Gate UI |
| 4 | Capability/coverage DTO và trạng thái frontend | Hợp đồng chung, PR1–3 |
| 5 | URL-only entrypoint dùng owned batch/import + YouTube resume | PR4 |
| 6 | Budget/upstream counters, rate/canary | PR4–5 |
| 7 | Reviewed evidence intake/lineage migration + case UI | Schema ổn định PR4, quyền và revision |
| 8 | CI SQL/Admin/SDK + anonymous release profile | PR1–7 tùy phạm vi gate |
| 9 | Soak/security/restore/rollback | Package staging/local ổn định |
| 10 | Gold AI, Bedrock, AWS/SSO | Gate dữ liệu và cấu hình riêng |

Mỗi PR có trigger/before-after, dữ liệu migration, kiểm thử liên quan, rollback. Không rename TopProblem assemblies/SQL migration/protection purpose để “dọn tên” trong các PR này.

## 10. Ước lượng và bàn giao

Phase 0–4 khoảng **18–29 ngày công kỹ thuật**, chưa tính thời gian chờ dữ liệu/feedback và quan sát soak; khoảng 4–6 tuần cho một người làm liên tục là dự trù, không phải ngày cam kết. AI/Bedrock/AWS/SSO tách estimate sau khi có điều kiện truy cập và lựa chọn deployment. Phát hiện mới qua canary có thể làm thay đổi estimate.

Vai trò cần có: backend/data, frontend, QA/vận hành, người duyệt vấn đề của thương hiệu; một người có thể đảm nhận nhiều vai trò. Không mặc định đã có tổ chức/team assignment trong sản phẩm.

Bàn giao cuối mỗi gate:

- Code và migration nhỏ, có rollback/compatibility note.
- Kết quả test/SQL/browser và canary ghi rõ fake/live.
- Danh sách source operation được phép dùng và limitation.
- Trace từ bằng chứng tới issue/action, không có kết luận thiếu nguồn.
- Runbook xử lý empty/challenge/cooldown/partial/restart.
- Backlog cập nhật finding nào đã đóng, finding nào còn unverified; không đánh dấu hoàn tất vì package đã cài hoặc CI unit test xanh.


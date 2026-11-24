# QC toàn project BrandTracker — 18/11/2026

**Cập nhật sau QC:** đã có đợt sửa lỗi/tích hợp crawler tiếp theo, với 948 SQL/.NET tests pass và các mode anonymous mới. Báo cáo này giữ snapshot phát hiện ban đầu; xem [triển khai và trạng thái thực tế](../research/public-crawl-integration-2026-11-18.vi.md), [backlog đã cập nhật](../plans/2026-11-18-brandtracker-qc-backlog.json) để biết finding nào đã đóng.

**Kết luận:** project có nền tảng chức năng và kiểm thử khá đầy đủ, nhưng chưa đủ bằng chứng để nghiệm thu một hệ thống crawl ổn định trên cả 5 mạng xã hội, rồi tự động chuyển kết quả phân tích thành vấn đề cần xử lý. Đã xác minh được crawl công khai không cookie/key, chạy qua API–Hangfire–SQL; vẫn còn lỗi backend, lỗi gate giao diện và khoảng trống bàn giao sang CRM.

**Ưu tiên đã xác nhận với người dùng:** thương hiệu mẫu **AWS / Amazon Web Services**; chưa có cookie hoặc AI key; tập trung crawl đa nền tảng không cần các thông tin này. AI được QC bằng contract/fixture/SQL; chưa nghiệm thu chất lượng model thật.

- Snapshot: nhánh `main`, HEAD `9c8fa56e92864813f5580516bff7dfe90ce96607`, **bao gồm nhiều thay đổi chưa commit có sẵn**.
- Môi trường: Windows, .NET 10, SQL Server local có sẵn, Node, Chromium/Edge và các Python venv đã cài. **Không sử dụng Docker** trong đợt QC này.
- Chỉ bổ sung công cụ chẩn đoán dưới `artifacts/qc-2026-11-18/` và tài liệu. **Chưa sửa code sản phẩm để đóng các finding bên dưới.**
- Cơ sở đánh giá: [phạm vi sản phẩm](../product/brandtracker-product-scope.vi.md), [audit nền](brandtracker-project-audit-2026-11-07.vi.md), [CRM API](brandtracker-crm-api.v1.md), [các lớp phân tích](ui-and-classification-layers.vi.md).
- [Kế hoạch triển khai theo finding](../plans/2026-11-18-brandtracker-completion-plan.vi.md).

## 1. Phạm vi và kết quả kiểm thử thực tế

| Nhóm | Kết quả | Chứng minh được | Chưa chứng minh được |
|---|---|---|---|
| .NET Release + SQL integration | **934/934 pass, 0 skip**, khoảng 9 phút 40 giây | Các contract hiện có, transaction, quyền, quota, crawl/analysis/recovery/CRM trong suite | Không tương đương 100% code coverage hoặc không còn lỗi |
| JavaScript contracts | **41 pass** | Logic frontend được kiểm thử | Toàn bộ trình duyệt/thiết bị |
| Research scoring Python | **62 pass** | Công cụ chấm và xử lý nhãn unknown | Độ chính xác model |
| Agent Reach bridge | **15 pass** | Protocol, URL/scope, giới hạn và lỗi giả lập | Coverage/uptime nguồn thật |
| Crawl tools Python | **22 test độc lập đều pass ít nhất một lần** qua 4 venv | Hợp đồng SDK đã cài, cookie scope, pagination, xóa dữ liệu, lỗi | Đăng nhập/crawl Facebook SDK, Reddit OAuth hoặc Evil0ctal thật |
| Admin TypeScript | **Pass** sau `npm ci` theo lockfile | Kiểu dữ liệu/build input hiện tại | Toàn bộ hành vi runtime |
| Admin build | **Pass**, xuất riêng vào artifacts | Build React/Twenty/CSS/licenses | Không ghi đè bundle đang có |
| Browser synthetic | **10/11 suite pass**, enterprise-pages fail | Navigation, collection readiness, collection workspace, motion, monitor, Admin, chọn bằng chứng, review→synthesis, recovery, source health | Fixture không thay thế backend thật |
| CRM browser + API + SQL thật | **Pass** | Brand→case→action/evidence→resolution; retry mất ACK; XSS text; quyền; responsive/theme | Tạo case trực tiếp từ AI finding |
| Brand identity browser + API + SQL thật | **Pass** | Template, duyệt hồ sơ, query plan, revision409, race actor/brand/draft | Kết quả social search chắc chắn đúng thương hiệu |
| Crawl thật qua API + Hangfire + SQL | **Pass ở mức có dữ liệu, kết thúc Partial** | 26 bản ghi SQL, 1 hội thoại bằng chứng YouTube, không AI | Thu đủ bình luận hoặc đủ cả 5 nguồn |
| NuGet advisory scan | 4 project, **không có entry vulnerable được báo** | Kết quả feed tại thời điểm kiểm tra, gồm transitive | Không phải pentest |
| npm audit Admin | Production và toàn bộ dependency: **0 advisory** | Kết quả npm audit tại thời điểm kiểm tra | Chưa audit vulnerability database cho toàn bộ Python SDK |

Các lượt SQL dùng database ngẫu nhiên riêng và dọn sau kiểm thử; không dùng database sản phẩm để tạo dữ liệu QC. Không gửi email, không gọi model trả phí, không dùng cookie tài khoản mạng xã hội, không thay cấu hình production. API/browser CRM dùng tài khoản thử nghiệm và session đăng nhập ứng dụng riêng trong database tạm.

Bằng chứng máy đọc được: [summary.json](../../artifacts/qc-2026-11-18/summary.json), [TRX](../../artifacts/qc-2026-11-18/dotnet/project-qc.trx), [browser synthetic](../../artifacts/qc-2026-11-18/ui-results.json), [browser flow](../../artifacts/qc-2026-11-18/ui-flow-results.json), [SQL/browser](../../artifacts/qc-2026-11-18/ui-sql-results.json). Artifacts là file local, đang được gitignore; báo cáo này giữ lại kết luận và cách tái hiện.

## 2. Ma trận crawl không cookie / không API key

Đã chạy mỗi cặp adapter–nền tảng một lần, từ khóa `Amazon Web Services AWS`, giới hạn 2 URL. Browser tạo context ẩn danh; Agent Reach dùng thư mục state cô lập và không nhận biến môi trường credential. Tiếp đó gọi adapter fetch thật với request budget nhỏ. Đây là quan sát tại máy/IP/thời điểm QC, **chưa phải đo độ ổn định nhiều ngày**.

| Nguồn | Search native ẩn danh | Search Agent Reach độc lập | Đọc nội dung/bình luận | Kết luận thực dụng |
|---|---|---|---|---|
| YouTube | 2 URL | 2 URL, discovery only | **1 video + 20 bình luận / 2 request**, còn cursor | Nguồn nên ưu tiên cho pilot không key |
| TikTok | CAPTCHA, `NativeSearchChallenge` | 1 URL, discovery only | Adapter native đọc URL đó được **1 video + 15 bình luận / 1 request** | URL công khai có thể đọc được; tìm kiếm và đọc là hai năng lực khác nhau |
| Reddit | Browser probe không khả dụng; app dùng JSON client riêng | 2 URL, discovery only | PublicJson search của client thật ném `BudgetExceededException` | Có lỗi budget cần sửa; link tìm được chưa chứng minh đọc được thread |
| Facebook | `NativeSearchPageUnavailable` | 0 URL, không có lỗi protocol | Không có URL khả dụng từ probe để kiểm tra fetch | Chưa có căn cứ bật cam kết crawl tự động không đăng nhập |
| Threads | `NativeSearchLoginRequired` | 0 URL, không có lỗi protocol | Không kiểm tra được fetch từ kết quả tìm kiếm | Chưa có đường tự động đã xác minh không đăng nhập |

**Agent Reach search thành công không đồng nghĩa đã crawl bình luận.** Bridge hiện chỉ cho fetch YouTube metadata; trả `GatewayCommentsUnavailable` và không tuyên bố full conversation. Bốn SDK mới cũng không tự trở thành anonymous adapter: Facebook GraphQL cần cookie; TikTok SDK đang kiểm tra msToken; AsyncPRAW cần cấu hình truy cập; Evil0ctal cần server và thông tin kết nối riêng. Cài package thành công chưa làm các provider này ready.

**Đã đối chiếu toàn luồng ứng dụng:** API đăng nhập → gửi live request YouTube/TikTok có URL công khai bổ sung → Hangfire lấy job từ SQL → collector → canonical SQL → API trả evidence. Kết quả:

- `Partial`, 26 bản ghi content trong database tạm, 1 hội thoại YouTube khả dụng, không có answer AI.
- YouTube dừng `RequestBudget`; hệ thống giữ phần đã thu thập. Đây là giới hạn dự kiến, không phải mất toàn bộ lượt chạy.
- TikTok search gặp CAPTCHA; SourceGovernor chuyển nguồn sang cooldown, nên bước fetch sau đó trả `SourceCoolingDown`, kể cả đã có seed URL.
- Điều này giải thích vì sao **probe đọc URL TikTok độc lập thành công nhưng live-search flow chưa thu được TikTok**. Không được báo rằng tích hợp TikTok end-to-end đã đạt.

Bằng chứng: [anonymous-crawl.json](../../artifacts/qc-2026-11-18/anonymous-crawl.json), [anonymous-fetch.json](../../artifacts/qc-2026-11-18/anonymous-fetch.json), [anonymous-live-result.json](../../artifacts/qc-2026-11-18/anonymous-live-result.json), [runner SQL](../../artifacts/qc-2026-11-18/anonymous-live-runner.log).

## 3. Kiến trúc và flow đang có trong code

### 3.1 Thành phần chính

| Thành phần | Vai trò thực tế | Nhận xét QC |
|---|---|---|
| Frontend public JS/CSS | Brand, collection, hội thoại, review, đồ thị, research, CRM | Là app chính; nhiều surface cần kiểm tra contract đồng bộ |
| Admin React 19/Twenty | Configuration, chất lượng, recovery, vận hành | Typecheck/build pass; lỗi contrast dark mode còn tồn tại |
| TopProblem.Api | Minimal API, auth/CSRF, Business/quota, điều phối, CRM | Owner được lấy từ session; không tin ownerId do client gửi |
| TopProblem.Core | Domain, IDs, revision, evidence, quality, DTO | Các tên assembly/JSON cũ là compatibility contract |
| TopProblem.Infrastructure | SQL/EF, native clients, gateway, storage, retrieval/extraction/synthesis | Phần lớn logic data nằm tại đây |
| Hangfire SQL Server | Durable job queue; default/scheduler/notifications | Server Hangfire hiện **cohost trong API**, không phải Agent HTTP tự poll job theo sơ đồ tưởng tượng |
| Native browser / HTTP | Tìm kiếm trang nền tảng và đọc nội dung công khai | Có giới hạn request, timeout, source gate |
| Gateway/Agent Reach/Python workers | Discovery dự phòng, metadata, SDK fetch theo capability | Gọi qua process hoặc HTTP cấu hình; Python worker không tự lấy job Hangfire |
| SQL Server | Canonical content, grants, jobs, receipts, annotations, AI results, CRM | Trục dữ liệu chính, cần giữ semantics revision và quyền |
| AI providers | Extraction/embedding/synthesis qua các adapter hiện có | Local đang tắt; **chưa có Bedrock adapter** trong backend hiện tại |

### 3.2 Từ chọn thương hiệu đến dữ liệu

1. User chọn brand và duyệt identity/query plan. Chế độ identity tạo snapshot bất biến theo owner/revision; luồng legacy Focus vẫn tồn tại.
2. `LiveResearchService.Submit` validate, kiểm tra owner/workspace, idempotency/request hash, quota và giới hạn chạy đồng thời; ghi `LiveResearchRun`, enqueue job.
3. Hangfire SQL claim job. `LiveResearchJob` gắn workspace, kiểm tra quyền/snapshot, deadline và yêu cầu cancel.
4. Theo từng nền tảng: search → hợp seed URL → canonicalize/dedupe URL → chọn số bài → tạo child `CrawlRun`.
5. Reddit dùng `ThreadCollector`; các nguồn khác dùng `SourceCollector`. Lease/fencing, checkpoint, request budget và source governor bảo vệ worker.
6. `ContentStore` upsert nội dung canonical; cấp admission vào workspace ở luồng có quyền; lưu parent/reply, availability và expiry.
7. Khi hết budget/thiếu trang, giữ Partial/checkpoint. Khi không lấy được dữ liệu, hiển thị lý do từng nguồn, không suy ra thương hiệu không có vấn đề.
8. Synthesize là lựa chọn riêng. Không bật AI vẫn có thể lưu/đọc dữ liệu và review thủ công.

Nguồn: [LiveResearchEndpoints.cs](../../backend/src/TopProblem.Api/LiveResearchEndpoints.cs), [SourceCollector.cs](../../backend/src/TopProblem.Infrastructure/SourceCollector.cs), [ThreadCollector.cs](../../backend/src/TopProblem.Infrastructure/ThreadCollector.cs), [CrawlExecutionLease.cs](../../backend/src/TopProblem.Infrastructure/CrawlExecutionLease.cs).

### 3.3 Các layer và hai nhánh phân tích

**Code hiện tại có hai nhánh AI, không có một chuỗi bắt buộc chạy tất cả layer cho mọi bình luận.**

| Layer | Hành vi hiện có | Đầu ra / điểm kiểm soát |
|---|---|---|
| L0 — tiếp nhận | Scope URL/source, schema, canonical ID, pagination, parent, tombstone, TTL | Content có nguồn và phiên bản; dữ liệu bị xóa phải làm mất hiệu lực bằng chứng |
| L1 — thương hiệu/phạm vi | Focus/query seeds, identity snapshot; annotation relevance riêng theo brand | Query giúp thu hẹp; chưa bảo đảm mọi kết quả liên quan đúng AWS |
| L2 — chất lượng/ngữ cảnh | CommentQuality, trùng lặp, chọn nhánh, thiếu parent, giới hạn corpus | Bounded candidates, lý do giữ/loại và coverage |
| L3a — extraction theo thread | Speech-act triage → chọn evidence segments; Report/Request/Agreement/Denial/Workaround… | MetaInstruction/GeneralDiscussion không thành bằng chứng vấn đề; trường chưa rõ cần review |
| L4a — grounding | Kiểm tra quote/field/span/ngữ cảnh/revision, giới hạn claim | ProblemMentions/embedding/AnalysisUnits; không dùng câu do model viết làm quote gốc |
| L3b–L5 — ResearchAnswers | Retrieval → model chọn tối đa 4 post → tối đa 24 anchor/post trong cửa sổ → synthesize → verify | Findings có observation, inference, hypothesis, validationStep, evidence/counterEvidence; tối đa 3 provider calls ở pipeline này |
| L6 — xử lý | CRM case/action/evidence, activity, resolution | Đã có CRUD và state guard; chưa có intake finding→case có lineage |

ResearchAnswers có thể đọc raw conversations chưa chạy extraction theo comment. Đây là thiết kế được code ghi rõ; không phải tự thân là bypass lỗi. Cần hợp nhất policy/trace giữa hai nhánh, tránh UI khiến người dùng tưởng mọi nhãn đã được AI xác nhận.

`ThreadIntelligence` có lease, context hash và trạng thái unit; unit bị gián đoạn không tự chạy lại một AI call có khả năng đã bị tính tiền. `ResearchAnswers` lưu answer tại `ResearchAnswerRuns.AnswerJson`, kiểm tra dependency freshness khi hoàn thành và khi reuse. Những guard này hữu ích nhưng đang bị ảnh hưởng bởi QC-01.

Nguồn: [EvidenceFirstExtraction.cs](../../backend/src/TopProblem.Infrastructure/EvidenceFirstExtraction.cs), [ThreadIntelligence.cs](../../backend/src/TopProblem.Infrastructure/ThreadIntelligence.cs), [ResearchAnswers.cs](../../backend/src/TopProblem.Infrastructure/ResearchAnswers.cs), [ContentRevisions.cs](../../backend/src/TopProblem.Core/ContentRevisions.cs), [FeedbackReviewEndpoints.cs](../../backend/src/TopProblem.Api/FeedbackReviewEndpoints.cs).

### 3.4 Từ bằng chứng đến vấn đề và hành động

- Finding AI hiện chứa tiêu đề, quan sát, suy luận, giả thuyết, bước kiểm chứng và citation.
- UI có “Đối chiếu bằng chứng”. Chưa có endpoint nhập finding thành case với khóa chống trùng và liên kết phiên bản bằng chứng.
- `CrmCase`/`CrmEvidence` lưu title/description/URL/note, chưa có typed relation `AnswerRunId → FindingKey → ContentId/Version`.
- CRM được QC thật: owner riêng, Admin không có bypass sở hữu, optimistic revision, retry không nhân đôi note/activity, chưa xong action không được Resolved; resolution cần nội dung.
- Vì vậy, “crawl→phân tích” và “CRM xử lý” đều có phần chạy được, nhưng **nối hai phần thành một trải nghiệm liên tục còn thiếu**. Với ưu tiên không AI, cần hỗ trợ chuyển một phản hồi đã review thành case trước.

Nguồn: [Crm.cs](../../backend/src/TopProblem.Core/Crm.cs), [CrmService.cs](../../backend/src/TopProblem.Api/CrmService.cs), [topic-synthesis.js](../../frontend/public/topic-synthesis.js).

## 4. Finding đã tái hiện và khoảng trống cần xử lý

Mức ưu tiên: **P1** ảnh hưởng luồng chính/gate phát hành; **P2** cần sửa trong vòng hoàn thiện. Không có finding P0 đã xác minh trong đợt này. “Gap” là thiếu năng lực/nghiệm thu, không được tính thành crash đã tái hiện.

### QC-01 · P1 · Lỗi đã tái hiện bằng SQL — refresh gateway làm stale dù dữ liệu không đổi

**Triệu chứng:** crawl cùng nội dung qua gateway lần thứ hai làm mất answer đã lưu và dừng freshness của lượt AI đang chạy.

**Chuỗi nguyên nhân:**

- `CrawlGateways.cs:251` gán RawJson có `crawlGateway.observedUtc = now` vào mỗi content.
- `ContentRevisions.cs:17` đưa **toàn bộ RawJson** vào Observation hash.
- `ContentStore.cs:45` nhận Observation đổi, gọi `InvalidateResearchAsync`.
- `IntelligenceLifecycle.cs:27` đặt các answer liên quan thành `Stale`, xóa AnswerJson; cả run Running cũng bị ảnh hưởng.

**Kết quả probe:** text/evidence/score/reportedComments bằng nhau; Observation khác nhau. Hai receipt ban đầu `Complete` và `Running` đều thành `Stale`, AnswerJson null, SQL content không đổi. Không có AI call hoặc mạng xã hội trong probe này.

Ngoài answer/cache, review freshness cũng dùng Observation; vì thế annotation của content gateway có nguy cơ stale không cần thiết. Đây là hệ quả đọc code, chưa chạy SQL probe riêng cho annotation.

**Hướng sửa:** giữ thời điểm quan sát ở trường thời gian/provenance riêng; hash phần dữ liệu có ý nghĩa và ổn định. Thay text/context/tombstone thực vẫn phải invalidation; quyết định riêng semantics thay metrics. Kiểm tra transition của cache/annotation cũ trước rollout.

[Probe SQL](../../artifacts/qc-2026-11-18/gateway-cache-sql-probe.log), [mã probe](../../artifacts/qc-2026-11-18/gateway-probe/SqlProof.cs).

### QC-02 · P1 · Lỗi đã tái hiện live và deterministic — Reddit search hết budget thành exception ngoài hợp đồng

`SearchNativePostsAsync` cấp `RequestBudget(3)` ở `RedditClient.cs:85`, nhưng `FetchJsonAsync` thử tới **4 lần** (`:131`). Sau 3 phản hồi lỗi retryable, lần thứ tư gọi TakeAsync và ném `BudgetExceededException` trước khi đến `SourceRetryExhausted`.

- PublicJson probe thật của AWS đã gặp exception này.
- Transport giả lập 503 tái hiện chính xác: **3 request → BudgetExceededException**; không phụ thuộc nguồn ngoài.
- GatewaySocialSearch bắt SourceException/HttpRequestException, không bắt BudgetExceededException.
- LiveResearchJob cũng không chuyển exception này thành lỗi của riêng platform tại khối search; theo control flow, nó đi ra catch tổng và làm `LiveResearchFailed`, có thể bỏ qua các nền tảng còn lại. Hệ quả tổng job này được xác định bằng đọc code; chưa chạy riêng một SQL end-to-end failure fixture cho Reddit.

**Hướng sửa:** thống nhất retry với budget hiện hữu, kết thúc bằng mã nguồn và RetryAfter đúng hợp đồng; cô lập lỗi từng platform. Không tăng số retry không giới hạn. Thêm test 429, 503, transport timeout, budget hết và platform tiếp theo vẫn chạy.

[Probe tái hiện](../../artifacts/qc-2026-11-18/reddit-budget.log), [RedditClient.cs](../../backend/src/TopProblem.Infrastructure/RedditClient.cs), [GatewaySocialSearch](../../backend/src/TopProblem.Infrastructure/CrawlGateways.cs), [LiveResearchJob](../../backend/src/TopProblem.Api/LiveResearchEndpoints.cs).

### QC-03 · P1 gate CI · Lỗi fixture — enterprise-pages-ui không mô phỏng endpoint review

`frontend/tests/enterprise-pages-ui.cjs` trả mặc định `[]` cho API chưa khai báo, thiếu `/api/threads/{id}/review`. Workspace review mới mong object rows/total/counts. Suite gốc phát sinh **6 pageerror** TypeError. Workflow quality-build đang gọi test:surfaces chứa suite này, nên gate giao diện hiện không đạt.

Bổ sung fixture review **trong bộ nhớ của diagnostic**, không sửa file test, loại được pageerror và chạy tới các assertion contrast. Phải cập nhật fixture chuẩn, không bỏ assertion hoặc bỏ suite để làm CI xanh.

[Log suite gốc](../../artifacts/qc-2026-11-18/enterprise-pages-ui.log), [stack](../../artifacts/qc-2026-11-18/enterprise-pages-stack.log), [workflow](../../.github/workflows/quality-build.yml).

### QC-04 · P2 · Lỗi chịu payload sai — review workspace có thể kẹt khi API 200 sai shape

`conversation-evidence-workspace.js:45` gán `current.rows=data.rows` không validate. Khi nhận mảng hoặc thiếu rows, update gọi rows.length; update trong finally của run cũng ném lỗi, nên khối hiển thị lỗi không hồi phục sạch.

Đã tái hiện với payload của QC-03. **Chưa có bằng chứng API thật bình thường trả shape sai**; đây là lỗi defensive boundary, không phải kết luận mọi user mở review đều crash.

**Nghiệm thu:** payload sai/thiếu/null thành lỗi có thể retry, không pageerror; giữ draft/selection hợp lệ; response cũ sau đổi brand/actor không ghi đè state mới.

### QC-05 · P2 · Lỗi hiển thị — contrast Admin dark mode

Sau khi sửa fixture trong diagnostic: 132 trạng thái đo, 13 trạng thái fail, 26 quan sát contrast lặp lại; không có overflow hoặc mobile-target lỗi trong tập đo này.

- `.bt-admin-brand-sub`: 11px, **1.58:1**, ngưỡng test 4.5:1.
- `.bt-admin-brand-name`: 13px, **4.49:1**, sát nhưng thấp hơn ngưỡng.
- CSS tại `frontend/admin/src/admin-theme.css:314,324`; phải kiểm tra token cùng nền thực tế, không đổi text toàn app.

[Verdict diagnostic](../../artifacts/ui-check/enterprise-pages/verdict.json). File này là kết quả **fixture đã hiệu chỉnh trong diagnostic**, không phải suite gốc đã pass.

### QC-06 · P1 cho pilot không cookie · Gap flow — search trước URL đã biết làm mất cơ hội ingest hợp lệ

LiveResearchJob luôn search trước rồi mới dùng seed URLs. Trong lượt thật, CAPTCHA TikTok làm SourceGovernor cooldown và bước đọc seed dừng. Guard hoạt động theo thiết kế; **không đề xuất xóa cooldown để lách CAPTCHA**.

Đã có batch/import URL endpoints trong `Endpoints.cs` và `CrawlImportEndpoints.cs`; nên đưa “Đọc URL công khai” thành lối vào rõ ràng, sử dụng owned collector hiện có, không bắt search khi user đã biết URL. Chỉ chạy khi source gate cho phép; gặp challenge/access denied ở fetch thì dừng. Discovery và fetch cần có trạng thái riêng, để “tìm được link” không thành “crawl thành công”.

### QC-07 · P2 · Gap trạng thái — capability/empty result chưa đủ để vận hành không key

- Enabled/Configured phản ánh cấu hình, chưa phản ánh live success.
- Agent Reach trả search rỗng và limitation null khi không tìm được URL; không phân biệt chắc chắn “nguồn không có dữ liệu” với “index không có post URL phù hợp”.
- `LiveResearchRun.NoResults` gộp trường hợp không bài khả dụng; UI hiện có lý do từng source, nên không phải đã phát hiện UI khẳng định “không có vấn đề”.
- Cần capability theo operation và observed health: discovery, post, comments, replies; unknown/partial/blocked tách biệt, giữ timestamp và provider. Dữ liệu cũ vẫn đọc được theo quyền/hạn lưu.

### QC-08 · P1 trước mở rộng · Gap rate accounting nhiều provider/replica

SQL source gate và request budget là nền tốt. Tuy nhiên một gateway invocation có thể phát sinh nhiều upstream call bên SDK. Facebook worker có cap 16 request nội bộ; TikTok có bootstrap/session, các phép này chưa tương đương “một request” của ngân sách .NET.

Native Reddit đang dùng semaphore/pacing trong tiến trình, không thuộc tập source rows của SourceGovernor. Gateway circuit health cũng process-local. Chạy nhiều replica có thể thay đổi tổng tốc độ nguồn.

**Hướng sửa:** định nghĩa đơn vị budget rõ, report upstreamRequests khi đo được, hard cap và deadline; shared rate/lease cho từng nguồn khi scale; không tuyên bố RPM ở gateway là RPM thật trên social.

### QC-09 · P1 gate đóng gói · Gap release Python adapters

API csproj publish frontend/assembly, Dockerfile API có Node/Playwright/native-search; **không đóng gói Python runtime và tools/crawl-tools**. Gateway image Agent Reach riêng cũng không tự bao gồm cả 4 SDK mới. Venv/lock hiện kiểm thử trên Windows Python 3.10, chưa chứng minh Linux production.

Local không Docker vẫn dùng được runtime hiện có. Trước release cần profile package độc lập, capability probe thực sự, version/pin/hash, kiểm tra path/working directory và rollback. Không bật provider chưa configured.

### QC-10 · P1 gate CI · Gap regression SQL/Admin

Workflow hiện ghi rõ release-build không có SQL integration gate; không cấp TOPPROBLEM_TEST_SQL nên các SqlFact có thể skip. Admin được publish từ prebuilt bundle; chưa có bước typecheck/build từ source trong workflow này.

Đợt QC local đã chạy toàn bộ SQL và xác minh source manifest/bundle không lệch; **không tìm thấy bằng chứng bundle hiện tại stale**. Vấn đề là CI chưa đảm bảo các điều kiện đó cho thay đổi tiếp theo. Cần SQL job bắt buộc 0 skip cho nhóm integration, Admin rebuild/hash verification và crawl SDK matrix.

### QC-11 · P1 sản phẩm · Gap review/finding → case có bằng chứng

Chưa có intake endpoint/UI để tạo hoặc ghép case từ phản hồi đã review hay finding; thiếu stable FindingKey và typed lineage tới nội dung/phiên bản. Người dùng có thể copy thủ công, làm yếu khả năng theo dõi khi nguồn thay đổi.

Ưu tiên hỗ trợ **reviewed feedback → case** không cần AI; sau đó mở rộng finding AI. Tất cả phải có người xác nhận, idempotency, kiểm tra brand/owner/workspace, chống trùng; nguồn stale/xóa phải hiện trạng thái, không âm thầm giữ kết luận cũ.

### QC-12 · P1 trước bật AI tự động · Chưa nghiệm thu chất lượng bằng dữ liệu thật

Evaluation hiện chạy 6 query synthetic; paired packet 8 case có nhãn chưa review/unknown. Công cụ chấm hoạt động nhưng không thể suy ra accuracy, sentiment/aspect quality hoặc precision đề xuất.

Hai nhánh AI có guard quote/version và semantic verifier, nhưng verifier model không thay human review. Cần gold set tiếng Việt, nhầm thương hiệu AWS, phủ định, mỉa mai, nhiều vấn đề trong một câu, reply phụ thuộc parent, phản chứng và prompt injection. Primary-act/một mention hiện còn giới hạn với multi-issue; taxonomy chưa bao quát mọi ngành. Đây là enhancement, không phải crash.

### QC-13 · P2/deferred · Sơ đồ AWS có phần chưa là năng lực runtime

Chưa thấy Bedrock adapter hoặc cấu hình Google/GitHub login trong backend hiện tại. Auth đang là cookie account; SMTP đã có abstraction/config nhưng local tắt. Không coi icon trong draw.io là dịch vụ đã triển khai.

Giữ Bedrock/SSO thành phase tùy chọn sau crawl pilot; không để việc chưa có AI key chặn việc đọc dữ liệu công khai, review và CRM.

### QC-14 · P1 trước production · Chưa nghiệm thu vận hành dài ngày, restore và scale

Chưa chạy soak/load, worker crash trong môi trường nhiều replica thật, backup–restore hoặc AWS staging. Test lease/cancel/ownership hiện có là cơ sở tốt nhưng chưa thay diễn tập vận hành.

Log fixture ghi cảnh báo migration có bước ngoài transaction và DataProtection key chưa encrypt. Đây là **cảnh báo của cấu hình Development/database tạm**, không phải chứng cứ rò key production. Cần kế hoạch migration có backup, shared encrypted DataProtection keys, quyền SQL tối thiểu, secret không publish, health khác readiness và rollback. Python dependency vulnerability scan cũng còn thiếu.

## 5. Đánh giá theo flow chính

| Flow | Đánh giá | Việc còn thiếu |
|---|---|---|
| Đăng ký/đăng nhập, owner/workspace | Contract SQL và browser CRM đạt | SSO Google/GitHub chưa có; không phải điều kiện bắt đầu crawl |
| Brand identity duyệt → collection readiness | Browser/SQL và readiness fixture đạt | Health phải theo operation, không chỉ configured |
| Search 5 nguồn không cookie | Chỉ một số đường có dữ liệu thật | QC-02, QC-06, QC-07; không có cơ sở cam kết Facebook/Threads |
| URL→crawl→checkpoint→SQL | Suite SQL đạt; YouTube thật có evidence | Keyless URL flow rõ ràng, upstream accounting, soak |
| Deletion/expiry/source revision | Contract hiện có pass | Sửa QC-01 mà không làm hỏng invalidation thật |
| Annotation/review/selection | SQL/flow fixture đạt | Defensive DTO và real-data review UX |
| Extraction/embedding | Contract pass, live chưa chạy | Gold set, model/cost acceptance; chưa cần cho ưu tiên hiện tại |
| Research synthesize/verify/cache | Contract pass | QC-01, QC-12; chưa xác minh Bedrock |
| Evidence→case→action→resolution | CRUD thật đạt | QC-11 để nối trực tiếp dữ liệu thu thập vào xử lý |
| Scheduler/recovery/notification | Contract và một số UI pass | Soak thật, restart, SMTP staging, không gửi thử trong QC |
| CI/publish/deploy | Build local đạt, browser gate có lỗi | QC-03, QC-05, QC-09, QC-10, QC-14 |

Không tìm thấy lỗi mới đã chứng minh về owner leak, XSS lưu trong CRM hay mất idempotency trong tập kiểm tra. Không mở rộng kết luận này thành xác nhận bảo mật toàn hệ thống.

## 6. Thứ tự nên xử lý

1. Sửa exception/budget Reddit và stale gateway; đưa lỗi đã tái hiện thành regression test có ý nghĩa.
2. Sửa fixture review, DTO boundary và contrast; khôi phục gate UI.
3. Hoàn thiện keyless collection: YouTube trước; URL-only qua collector sẵn có; discovery tách khỏi post/comment/reply coverage; partial/resume minh bạch.
4. Đưa phản hồi đã review vào CRM có lineage và human confirmation; không phụ thuộc AI.
5. Đo canary/soak và đóng release gates SQL/Admin/runtime/security.
6. Sau khi có cấu hình phù hợp mới nghiệm thu AI, rồi Bedrock/AWS/SSO. Không dùng mock để đánh dấu các phần này hoàn thành.

## 7. Cách tái kiểm tra

Từ root repo, sau khi restore đúng lockfile/runtime:

~~~powershell
dotnet test BrandTracker.slnx -c Release --no-restore -p:UseAppHost=false
node --test frontend/tests/*.test.cjs
npm --prefix frontend/admin run check
python -m unittest discover -s tools/research-evaluation -v
python -m unittest discover -s tools/agent-reach -p test_bridge.py -v
~~~

Full SQL cần TOPPROBLEM_TEST_SQL trỏ tới SQL Server cho phép tạo database test, lấy từ file cấu hình local **trong tiến trình kiểm thử**, không in connection string hoặc đưa vào command history. Các SQL fixture tự tạo database riêng; không đổi tên database sản phẩm thành database test.

Diagnostic của đợt này: `node artifacts/qc-2026-11-18/run-ui.cjs`, `run-flow-ui.cjs`; console probes nằm trong gateway-probe, reddit-budget, anonymous-fetch, crm-browser. CRM/browser harness có cơ chế chỉ xóa database tạm có prefix/GUID đã kiểm tra; không dùng `tools/dev/crm-browser.py` trực tiếp cho máy này vì harness cũ phụ thuộc Docker.

## 8. Nguồn ngoài đã đối chiếu

- [Agent Reach upstream](https://github.com/Panniantong/Agent-Reach): README năng lực tổng quát không thay hợp đồng bridge đã pin trong repo.
- [yt-dlp Extractors](https://github.com/yt-dlp/yt-dlp/wiki/Extractors): nguồn/khả năng extractor và yêu cầu nền tảng có thể thay đổi; probe một lần không bảo đảm uptime.
- [Reddit Responsible Builder Policy](https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy): PublicJson tồn tại trong code không tự đồng nghĩa quyền khai thác cho mọi use case; khi thiết kế production cần xác nhận đường truy cập phù hợp.

Các nguồn ngoài hỗ trợ quyết định năng lực và vận hành; số lượng dữ liệu/test và các finding runtime trong báo cáo dựa trên chính code/probe local nêu trên.


# BrandTracker: phân tích project và tích hợp Agent Reach

**Cập nhật local sau audit, cùng ngày 17/11:** đã sửa migration nền để chạy SQL Server 2019,
khởi tạo `BrandTrackerLocal`, chạy API/native browser/Agent Reach không Docker và kiểm tra đăng nhập Admin.
Bộ hồi quy liên quan đạt 76 SQL tests không skip. Các giới hạn SQL 2019 ghi trong audit bên dưới là kết quả
trước bản sửa; xem [hướng dẫn Windows local](../operations/local-windows.vi.md).

Ngày khảo sát: **17/11/2026**. Baseline BrandTracker `9c8fa56`; checkout ban đầu sạch,
941 file được theo dõi. Agent Reach được clone tại `D:/AWS/agent-reach`, phiên bản **1.6.1**,
commit **`c70ae6da5d39bc90e09ad2ae0575ccc89f31e284`**. Kết quả bên dưới phân biệt code,
test fixture và thử nguồn công khai; số nghiệm thu trong các báo cáo 07–09/11 là lịch sử.

## Kết luận và quyết định

BrandTracker đã có nền tảng thu thập, bằng chứng, phân tích và CRM khá đầy đủ cho pilot.
Điểm nghẽn chính là độ phủ/quyền truy cập dữ liệu thật và vận hành nguồn, không phải thiếu một CLI crawl.
Giữ modular monolith .NET/SQL; thêm gateway ở biên ingestion. Không thay bằng Agent Reach toàn bộ,
không đổi tên `TopProblem.*`, canonical IDs hoặc các kiểu job đã lưu.

Agent Reach hữu ích cho discovery đa nền tảng và đọc metadata. Ở commit khảo sát, upstream
không cung cấp crawler comment Facebook/TikTok/Threads tương đương các adapter BrandTracker đang có.
Upstream còn có các channel ngoài phạm vi hiện tại; thêm chúng cần tích hợp domain/API/ownership riêng.
Nhiều bản sao cùng upstream giúp chịu lỗi tiến trình, không bảo đảm vượt qua sự cố toàn nền tảng.
Không có thiết kế nào cam kết luôn lấy được dữ liệu khi bài bị xóa, không còn công khai, thiếu quyền hoặc nguồn ngừng phục vụ.

## Phương pháp và phạm vi

- Đọc phạm vi sản phẩm, audit nền, CRM API, thiết kế CRM và tài liệu governor/recovery/workspace.
- Tạo GitNexus index tại đúng checkout: nền có 10.262 nodes, 31.291 edges, 375 clusters và 300 flows.
  Không dùng index `TopProblem` cũ ở `D:/APP/laragon/www/problem` để suy diễn bản này.
- Lần theo DI/entry point, CrawlJob, SourceCollector, ThreadCollector, SourceHttp, SocialSearch,
  CrawlExecutionLease, ContentStore, ContentPreservation, ownership, retrieval và synthesis.
- Đọc channel contracts, runtime dispatch/result/state/public_web/CLI và YouTube/Reddit/Facebook
  của upstream; đối chiếu package metadata, license và dependencies.
- Build, test offline, loopback HTTP/process, thử SQL local và smoke metadata YouTube thật.

Đây là phân tích theo kiến trúc và các đường thực thi quan trọng, không phải kiểm toán từng dòng
của vendor assets, pentest hay chứng nhận chất lượng AI/độ phủ của mọi tài khoản social.

## Toàn cảnh kiến trúc

```mermaid
flowchart LR
  User[Brand và câu hỏi] --> API[API: account, CSRF, scope, quota]
  API --> Job[Hangfire và live jobs]
  Job --> Search[Native discovery]
  Search --> Gateway[Chuỗi gateway dự phòng]
  Search --> Collect[SourceCollector / ThreadCollector]
  Gateway --> Collect
  Collect --> Fence[Lease, budget, checkpoint, workspace admission]
  Fence --> SQL[(SQL Server)]
  SQL --> Retrieve[Lexical, vectors, local semantic]
  Retrieve --> Review[Bằng chứng và người duyệt]
  Review --> AI[Extraction / synthesis / citation checks]
  AI --> CRM[Vấn đề, hành động, kết quả]
  SQL --> UI[Hội thoại, đồ thị, Lab, Admin]
```

| Khối | Mã nguồn chính | Đánh giá và hệ quả |
|---|---|---|
| Domain | `TopProblem.Core`: Models, SourceIds, LiveResearch, BrandIdentity, Crm, Workspace* | Contracts dùng chung; giữ ID và JSON/job tương thích quan trọng hơn đổi tên kỹ thuật |
| API/host | `TopProblem.Api/Program.cs`, các `*Endpoints`, BusinessAccess | Cùng origin UI/API; cookie, CSRF, roles và API key tùy mode. DI là điểm gắn adapter phù hợp |
| Discovery | SocialSearch, NativeSearchSpec, `tools/native-search` | Native search giữ URL/ranking/observation context. Browser có thể bị challenge/login; URL tìm được chưa chứng minh đã có comment |
| Ingestion | SourceCollector, ThreadCollector, adapter từng nguồn | Page checkpoint và dedupe đã có. Reddit live dùng collector riêng; không ép đổi sang SourcePage để tránh mất frontier `more/subtree` |
| Điều phối | SourceGovernor, CrawlExecutionLease, CrawlRecovery*, MaintenanceJob | SQL clock, app locks, fencing và request reservation; recovery có bounds. Cần giữ nguyên khi thêm provider |
| Lưu trữ | ProblemDbContext, migrations, ContentStore, ContentRevisions | Canonical content/metrics/revision. Có suppression, TTL/preservation và invalidation extraction; không tạo kho song song thiếu quyền |
| Quyền dữ liệu | WorkspaceContentAccess, WorkspaceCrawlAccess, WorkspaceContentAdmissions, WorkspaceAnalysisAccess | Shared canonical storage + grants/admissions; job phải kiểm tra quyền khi chạy và ghi. Admin không phải ownership bypass cho CRM |
| Nhận diện brand | BrandIdentity*, BrandCollectionSnapshot* | Alias/profile/revision và snapshot query đã có; cần đo đúng đối tượng với tên trùng, không coi keyword là xác minh pháp nhân |
| Retrieval | ResearchRetrieval, SqlExactVectorStore, LocalSemantic* | Tìm ứng viên lexical/vector rồi chọn bằng chứng. Exact vectors và nhiều phép query cần đo khi corpus tăng |
| AI | AiProvider, EvidenceFirstExtraction, ResearchSynthesisProvider, ResearchAnswers | Schema, citation/quote validation và phản chứng. Prompt cấm coi source text là chỉ dẫn; vẫn cần benchmark người duyệt tiếng Việt |
| Tracker/lịch | TopicFollow*, TopicWatch*, CollectionSchedules, ScheduledObservation* | Tự theo dõi có ngân sách và lịch sử. Không đồng nghĩa phát hiện issue liên tục hay đo toàn bộ thị trường |
| CRM | CrmService, CrmModel, `crm-workspace.js/css` | Brand → case → action/evidence/activity; revision/idempotency theo owner. Chưa xem đây là CRM bán hàng/team collaboration đầy đủ |
| UI nghiên cứu | `frontend/public`, graph/reader/lab/studio modules | Vanilla JS cùng các thư viện visualization; cần giữ load order, module scope và trạng thái thiếu dữ liệu |
| Admin | `frontend/admin`, prebuilt `frontend/public/admin` | React/Twenty UI island; manifest kiểm tra exact hashes. EOL Windows là lỗi portability đã xác định và sửa trong đợt này |
| Tài khoản/thương mại | AccountService, BusinessService, Commercial*, Notification* | Có quota/idempotency/payment/email plumbing. AI và checkout vẫn tắt mặc định; crawler không tự bật tính phí |
| Vận hành | Dockerfile, compose, dev tools, data-recovery | API non-root, SQL/migration/health tách bước. Không chứng minh HA/restore chỉ nhờ có compose |
| Kiểm thử/evaluation | xUnit, frontend tests, research-evaluation | Fixture rộng, SQL conditional; test hợp đồng không thay cho đánh giá semantic, source coverage hoặc soak production |

## Luồng dữ liệu chi tiết

### Tìm và thu thập

Request live được kiểm tra brand/focus, nguồn và ngân sách. SocialSearch tìm URL bài;
LiveResearchJob/CrawlJob điều phối collector. `CrawlJob` giữ nhánh Reddit live riêng và
`SourceCollector` xử lý các nguồn khác. `CrawlExecutionLease` khóa theo run, reserve request,
kiểm tra hủy/quyền, fence trang trước commit. Content và cursor cùng transaction với admission.
Chính vì vậy gateway trả dữ liệu về collector hiện hữu, không ghi SQL trực tiếp từ Python.

### Bằng chứng và phân tích

ContentStore duy trì bản chuẩn và lịch sử tương tác; thay đổi evidence làm mất hiệu lực extraction/research liên quan.
Reader/graph dựng quan hệ reply/parent và chỉ ra missing context. Retrieval chọn hội thoại, extraction/synthesis
giữ trích dẫn gốc, phản chứng và tách observation/inference/proposal. Review snapshot là quyền đưa nguồn vào phân tích,
không phải xác nhận phát ngôn trên social là sự thật. Provider snippets không được tự biến thành evidence anchors.

### Theo dõi và hành động

Tracker lưu câu hỏi/lịch sử; TopicFollow/CollectionSchedules chạy các chu kỳ giới hạn. CRM giữ issue/action/result
theo owner và revision. Các phần còn cần đo gồm gom cùng issue xuyên lần chạy, độ chính xác tiếng Việt,
độ mới dữ liệu và kết quả xử lý thực tế. Không dùng số tương tác như tỷ lệ khách hàng gặp lỗi.

## Phân tích Agent Reach

| Thành phần upstream | Điều thực sự cung cấp | Quyết định |
|---|---|---|
| `channels/base.py` | Channel/Action/Param và danh sách backend có thứ tự | Tham khảo thiết kế adapter/capability; giữ domain contracts của BrandTracker |
| `runtime/result.py` | Envelope v1, normalized items, error codes | Bridge đọc `ok/error.code`, không parse lời giải thích hoặc stderr |
| `runtime/dispatch.py` | Validation, deadline, backend health, cooldown, public-first/fallback | Tận dụng public-only route; SQL governor vẫn làm bộ điều phối bền của BrandTracker |
| `channels/youtube.py` | yt-dlp search/read/subtitle, transcription riêng | Chỉ dùng search/read; không chạy transcription và không gọi AI |
| `channels/reddit.py` | Public web và OpenCLI; read có thể nối comment vào text post | Không ingest merged text thành bài gốc/comment; giữ RedditClient/ThreadCollector hiện tại |
| `channels/facebook.py` | Search/profile, experimental; public web route | Discovery bổ sung, chưa phải bộ tải post/comment production |
| TikTok/Threads | Không có channel tương ứng trong registry ở commit này | Bridge dùng web discovery có domain restriction; fetch/comment vẫn qua native hoặc cổng ngoài |
| Browser/session/install/update | Quản lý runtime và phiên tương tác | Không gọi các thao tác này trong job; không nhập phiên cá nhân hoặc tự cập nhật |
| License/dependencies | MIT; yt-dlp pin, dependencies khác có ranges | Lưu provenance/license, chốt commit và dependency snapshot; vẫn cần kiểm chứng trên OS triển khai |

Public web của upstream dùng Exa cho search, Jina/Exa cho read. Đây vẫn là dịch vụ bên ngoài có quota,
độ trễ và chính sách riêng; “không API key” không có nghĩa vô hạn hoặc độc lập nguồn.
Các channel Twitter/Instagram được upstream đánh dấu experimental; chưa có pipeline BrandTracker tương ứng.

Nguồn đối chiếu: [source Agent Reach tại commit đã chốt](https://github.com/Panniantong/Agent-Reach/tree/c70ae6da5d39bc90e09ad2ae0575ccc89f31e284),
[channel contracts](https://github.com/Panniantong/Agent-Reach/blob/c70ae6da5d39bc90e09ad2ae0575ccc89f31e284/agent_reach/channels/base.py),
[YouTube](https://github.com/Panniantong/Agent-Reach/blob/c70ae6da5d39bc90e09ad2ae0575ccc89f31e284/agent_reach/channels/youtube.py),
[Facebook](https://github.com/Panniantong/Agent-Reach/blob/c70ae6da5d39bc90e09ad2ae0575ccc89f31e284/agent_reach/channels/facebook.py),
[dispatch](https://github.com/Panniantong/Agent-Reach/blob/c70ae6da5d39bc90e09ad2ae0575ccc89f31e284/agent_reach/runtime/dispatch.py).

## Ma trận nguồn sau thay đổi

| Nguồn | BrandTracker hiện có | Bổ sung từ bridge | Trạng thái còn thiếu |
|---|---|---|---|
| Facebook | Public/session-aware comment adapter và URL resolver | Public web discovery | Không có fallback comment độc lập đã kiểm chứng |
| TikTok | Public/session comment/reply adapter | Web discovery có domain filter | Không có channel TikTok upstream; parser native vẫn có thể thất bại |
| Threads | Public/session replies adapter | Web discovery hai domain | Không có channel Threads upstream; cần quyền/session phù hợp |
| YouTube | Native browser discovery, post và comment continuations | yt-dlp discovery + metadata post | Bridge không tải comment; metadata fallback luôn Partial |
| Reddit live | OAuth/PublicJson, native search, collector frontier riêng | Public web discovery | Không tự thay thế Reddit pagination bằng merged page text |
| Reddit archive | Arctic Shift qua IConversationSource | Có thể cấu hình HTTP provider hợp đồng v1 | Archive không tự trở thành dữ liệu hiện tại; suppression/tombstone vẫn áp dụng |
| Hacker News | Official API collector | Có thể cấu hình HTTP provider hợp đồng v1 | Bridge Agent Reach này chưa khai báo hỗ trợ |
| X/Instagram/các nguồn khác | Chưa có end-to-end support tương ứng | Chưa bật | Cần IDs, API/capabilities, quyền, parser và kiểm thử riêng |

## Code đã tích hợp

- `CrawlGateways.cs`: options/validation, process/HTTP transport có giới hạn, error taxonomy,
  router/circuit breaker, canonical payload validation, search/conversation decorators và cursor pinning.
- `CrawlGatewayServices.cs`: trang bị các adapter đã đăng ký qua DI; bật/tắt bằng server config;
  endpoint health yêu cầu active Admin, không trả secrets hoặc nội dung.
- SourceCollector nhận decorator và giữ sourceUrl Facebook. Overflow giữ provider/trang đang đọc;
  không thay logic persistence, ownership hoặc job types.
- Python bridge public-only, Docker image và compose hai cổng; requirements/constraints pin.
- Gateway return chưa xác nhận coverage không được đánh dấu complete. Search ranking/position được ghi riêng,
  không gán native DOM positions cho kết quả web.
- API capabilities cho phép chọn nguồn dự phòng đã cấu hình khi thiếu native browser, giữ nguyên source/live switches
  và gate Reddit; UI ghi rõ trạng thái chưa xác minh. Khi chỉ có backup, chỉ quảng bá relevance/all.
- Thêm test unit/transport/SQL fixture và CI bridge; cài native-search dependency trong bước JS contracts.
- Chuẩn hóa EOL Admin qua `.gitattributes`; nội dung source/bundle khớp lại manifest, không sửa hash để bỏ qua test.

## Rủi ro và ưu tiên

| Mức | Phát hiện/giới hạn | Hành động |
|---|---|---|
| P0 | Coverage Facebook/TikTok/Threads chưa có nguồn dự phòng comment độc lập được nghiệm thu | Kết nối provider có quyền; pilot theo URL, đo thực tế post/comment/reply/missing parent |
| P0 | SQL local `15.0.2000.5` không hỗ trợ migration `ISJSON(..., ARRAY)` | Dùng SQL Server 2022+ đúng baseline; không chạy release dựa trên test SQL bị skip |
| P1 | Cổng chính và backup mẫu cùng upstream/egress | Thêm provider/egress hợp lệ độc lập; không tăng replica để quảng cáo coverage |
| P1 | Gateway circuit/counters đang process-local | SQL governor vẫn bền; khi scale nhiều API replica cần shared provider health và SLO riêng |
| P1 | RequestCount gateway đo lời gọi gateway, không đo mọi HTTP request bên trong yt-dlp/provider | Ghi rõ đơn vị, bổ sung provider metering/cost reports trước khi bán hạn mức vật lý |
| P1 | Cursor không thể chuyển backend giữa pagination | Giữ Partial/resume đúng provider; refresh lượt mới để thử đường khác, tránh skip/mix cursor |
| P1 | AI/brand matching chưa có benchmark nguồn thật trong đợt này | Bộ gán nhãn tiếng Việt, tên trùng, phủ định, sarcasm, phản chứng và giải pháp có người duyệt |
| P1 | SQL/restore/Docker/soak chưa nghiệm thu tại máy khảo sát này | Gate deploy trên môi trường đúng engine và architecture, restore drill riêng |
| P2 | Exact vector/lexical queries và JS module/load order có thể khó scale | Đo latency/row counts/memory bằng dữ liệu có quyền trước khi đổi kiến trúc |
| Đã sửa | Manifest Admin fail do CRLF khi checkout Windows | EOL LF cho source/artifact được hash; 40 JS contracts đạt |
| Đã sửa | Release CI chạy native-search JS test khi thiếu Playwright package | Cài dependency từ lockfile trước JS contracts |

Các hàng giới hạn là công việc còn lại, không phải tuyên bố đã tìm thấy lỗ hổng khai thác.
Chưa deploy, thay SQL instance, restore production, thiết lập tài khoản social hoặc bật AI/checkout.

## Kiểm chứng đợt này

| Kiểm tra | Kết quả |
|---|---|
| Build solution | Đạt, 0 warnings/errors trong build đã chạy |
| Release publish | API/frontend đóng gói tại `artifacts/gateway-release`; kiểm tra asset và loại cấu hình local đạt |
| .NET offline cuối | 497 đạt, 400 SQL tests skip, tổng 897 |
| Test gateway mới | 34 unit/HTTP/process/capability đạt; 1 SQL test phụ thuộc môi trường |
| Python bridge | 15 đạt, gồm CLI malformed/oversize và HTTP auth/health loopback |
| JavaScript | 41/41 đạt sau sửa EOL và cài dependency native-search |
| Research evaluation | 62/62 đạt |
| SQL targeted thực tế | 37 đạt, 11 lỗi ở migration nền `ISJSON(..., ARRAY)` trên SQL 2019; chưa chạy tới crawler ở các ca này |
| Agent Reach install | Virtualenv riêng, pinned package + `pip check` đạt |
| Live smoke | Metadata video YouTube công khai thành công; `GatewayCommentsUnavailable`, không xác nhận comment coverage |
| Docker | Có Dockerfile/compose, chưa build/run trên máy này vì không có Docker CLI |

Test logs/TRX nằm tại `artifacts/tests/` (gitignored). Test SQL tạo/xóa database `TopProblemTest_*` riêng,
không chạy migration trên database BrandTracker. Không dùng kết quả test fixture để tuyên bố đã crawl ổn định mọi mạng xã hội.

## Bước triển khai tiếp

Đầu tiên chạy stack trên SQL 2022+ và build hai bridge images, kiểm tra ownership/cancel/overflow khi kill một cổng.
Sau đó nối một provider comment độc lập cho từng nguồn ưu tiên B2C Việt Nam; kiểm chứng trên tập URL công khai có quyền.
Khi có số liệu mới đặt mục tiêu availability/freshness/coverage và cảnh báo. Giữ thao tác review bằng chứng trước AI/CRM.
Xem [runbook và hợp đồng gateway](../operations/crawl-gateways.vi.md) để bật, cấu hình, cập nhật và rollback.

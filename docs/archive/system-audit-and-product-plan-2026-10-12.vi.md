# BrandTracker — kiểm toán sản phẩm và kế hoạch hoàn thiện

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

**Ngày lập báo cáo:** 12/10/2026. **Mốc mã nguồn:** `9bb2cdd821557db3fc524d25c8a221cf5b3065f6`, nhánh `main`. Kiểm kê SQL và phần lớn kiểm thử thực hiện ngày 11/10/2026; các số dưới là snapshot, không phải số liệu cập nhật trực tiếp.

**Phạm vi:** luồng thu thập → lưu trữ → tìm kiếm → phân tích bình luận → tổng hợp → workspace/theo dõi → tính phí/thông báo → vận hành. Đọc mã nguồn các luồng chính, dùng GitNexus để định vị, chạy kiểm thử, kiểm kê SQL chỉ đọc và nghiên cứu tài liệu chính thức của 8 nền tảng. Đây là đánh giá mức sẵn sàng sản phẩm, không phải chứng nhận bảo mật, benchmark toàn thị trường hoặc kiểm thử mọi trường hợp của mọi màn hình.

## 1. Kết luận điều hành

**BrandTracker có nền tảng đủ tốt để tiếp tục làm pilot có kiểm soát, nhưng chưa đủ bằng chứng để mở bán rộng với lời hứa “phân tích đa nền tảng đáng tin cậy”.** Cần khắc phục các cổng kỹ thuật ở phase 0 trước khi mời pilot mới. Không cần xây lại từ đầu. Cần làm sâu chuỗi giá trị đã có, giảm phần không đo được và biến insight thành quyết định người dùng có thể kiểm chứng.

Điểm mạnh hiện tại:

- Đã vượt mức công cụ tìm keyword: có truy hồi hybrid, lựa chọn bình luận có ngữ cảnh, tổng hợp có trích dẫn và phản chứng, tách quan sát/suy luận/giả thuyết.
- Có lưu lịch sử, kiểm tra phiên bản nguồn, cache, idempotency, quota/refund; đây là nền móng tốt để không chạy AI lặp lại vô ích.
- Có studio hội thoại/đồ thị, nghiên cứu theo chủ đề, so sánh/tổng hợp kết quả, theo dõi keyword, lịch crawl, thông báo và nền tảng thanh toán.
- Có bộ kiểm thử đáng kể, công cụ gán nhãn và đánh giá offline. Nhiều ràng buộc quan trọng đã được mã hóa thay vì chỉ nằm trong prompt.

Khoảng cách lớn nhất:

1. **Chưa chứng minh người dùng nhận được kết luận hữu ích trên dữ liệu Việt thật.** Các điểm chất lượng theo rule và kiểm thử fixture không phải độ chính xác phân tích.
2. **Nguồn dữ liệu chưa đủ ổn định và có mất mát lịch sử.** Có adapter không có nghĩa native search, lấy bài, lấy reply và cập nhật tương tác đều hoạt động trên từng nền tảng.
3. **Semantic có thể suy giảm mà API vẫn healthy.** Cấu hình local bật semantic nhưng health của sidecar không truy cập được trong đợt kiểm tra; API readiness chỉ xác nhận SQL.
4. **Theo dõi đang phát hiện thay đổi dữ liệu, chưa phải phát hiện xu hướng đã được xác nhận.** Cần chuỗi thời gian, mẫu số, tính độc lập và baseline.
5. **Chưa đóng vòng kinh doanh/vận hành.** Chi phí chưa bao phủ mọi tác vụ, live+AI chưa giữ đủ quota toàn luồng ngay từ đầu, CI chưa chạy thành công ở SHA kiểm kê, worker/container và SMTP/payment thật còn cần nghiệm thu.

Định vị nên giữ: **studio nghiên cứu nỗi đau và feedback tiếng Việt, cho phép đi từ kết luận xuống đúng bằng chứng và ngữ cảnh**, với hai chế độ Startup và Feedback. Lợi thế cần xây là chất lượng này; số lượng node, biểu đồ hoặc số nền tảng khai báo hỗ trợ chưa tạo ra lợi thế tự thân.

## 2. Bằng chứng kiểm tra và giới hạn

### 2.1. Kết quả chạy trong đợt audit

| Hạng mục | Kết quả quan sát | Diễn giải đúng |
|---|---|---|
| .NET/SQL/HTTP Release, lượt đầu | 511 test báo đạt trước khi test host crash | Suite **không đạt hoàn chỉnh**; `EventLogInternal` bị disposed, stack đi qua logger Hangfire/SlowLogProfiler |
| Chạy lại cùng assembly, SQL test database riêng | **590/590 đạt**, 0 skip; tắt riêng `Logging__EventLog__LogLevel__Default=None` cho tiến trình test | Chứng minh suite chạy hết với workaround; **chưa sửa lỗi lifecycle/logger** trong sản phẩm |
| Bộ đánh giá offline Python | **54/54 đạt** | Kiểm tra công cụ đo, provenance, split, nhãn và scorer; không phải model đạt 54 câu hỏi thật |
| JavaScript business/graph | **13/13 đạt** theo Node test runner | Kiểm tra logic polling/filter/graph; không thay thế kiểm thử thị giác hoặc tải đồ thị lớn |
| `GET /health/ready` local | `ready` | SQL/API đọc được; không xác nhận nguồn crawl, semantic, AI, SMTP hoặc thanh toán |
| Sidecar semantic cấu hình | `LocalSemantic.Enabled=true`, endpoint `127.0.0.1:5191`; `/health` không truy cập được | Nhánh local semantic chưa sẵn sàng tại lần kiểm tra; chưa đo ảnh hưởng qua truy vấn AI thật |
| GitHub Actions tại SHA kiểm kê | `startup_failure` | Chưa có build/test Ubuntu thành công cho SHA này; cần xử lý trước khi dùng CI làm release gate |

Biên bản local: `artifacts/system-audit/system-audit.trx`, `system-audit-no-eventlog.trx`, `retest.log`. Không commit TRX/log đầy đủ vì có thể chứa thông tin môi trường. [Lượt Actions của SHA kiểm kê](https://github.com/huyplay/TopProblem/actions/runs/38144095789). [Biên bản CI trước đó](../operations/ci-quality-build.vi.md) ghi nhận chặn do billing/spending limit; nguyên nhân lượt mới cần xem annotation của chính lượt đó, không suy từ tên trạng thái.

Lệnh kiểm tra chính:

```powershell
# TOPPROBLEM_TEST_SQL trỏ SQL server; fixture tạo database test riêng.
dotnet test backend/tests/TopProblem.Tests -c Release --no-restore -p:UseAppHost=false
# Lượt chạy lại chẩn đoán, chỉ thay môi trường tiến trình test:
$env:Logging__EventLog__LogLevel__Default = 'None'
dotnet test backend/tests/TopProblem.Tests -c Release --no-build --no-restore
python -m unittest discover -s tools/research-evaluation -v
node --test frontend/tests/business-ui.test.cjs tests/graph-lens.test.cjs tests/graph-analytics.test.cjs
```

Không gọi AI tính phí, gửi email, tạo giao dịch thanh toán, crawl mới hay sửa dữ liệu production trong đợt audit. Không thực hiện mới một vòng UI bằng trình duyệt; các nhận xét bố cục dựa trên cấu trúc UI hiện có, kiểm thử logic và biên bản UI trước đó. Không dùng test mock để khẳng định phiên Facebook/Threads/TikTok thật hoạt động.

### 2.2. Kho dữ liệu thực tế

Snapshot SQL lúc **13:45:55 UTC ngày 11/10/2026**:

| Chỉ số | Số lượng | Ý nghĩa |
|---|---:|---|
| Tổng dòng `Contents` | 4.193 | Gồm bài và comment, không phải 4.193 bài |
| Available, còn hiệu lực và có title hoặc body | 2.224 | Trong đó có 7 dòng `fixture`; không đồng nghĩa 2.224 bằng chứng hữu ích |
| Cùng điều kiện, bỏ fixture | 2.217 | Vẫn cần kiểm tra chủ đề, ngôn ngữ, trùng và độ đầy đủ |
| Expired lịch sử, không còn title/body | 1.936 | Không thể phục hồi bằng đổi trạng thái; cần backup hoặc crawl lại |
| Deleted/Removed/Suppressed | 20 | Không tự phục hồi hoặc đưa lại vào bằng chứng |
| Available nhưng không có title/body | 13 | Thuộc Facebook; cần phân biệt media-only, metadata-only hay lỗi parser |
| Available nhưng đã quá `ExpiresUtc` | 0 | Không thấy trường hợp này tại snapshot |

Phân bố dòng có văn bản ở trạng thái Available: Facebook 1.200, Reddit archive 676, YouTube 311, Hacker News 30, fixture 7. Threads và TikTok không có dòng Available có văn bản trong snapshot này; không kết luận adapter không tồn tại. Phần Expired: Reddit archive 1.450, TikTok 205, Hacker News 152, Threads 126, YouTube 3.

**Hệ quả:** kho còn nhỏ và lệch nguồn; chưa có cơ sở kết luận về “xã hội Việt Nam”. `AutoExpireContent=false` và `MetricRetentionHours=0` đã được cấu hình trong [appsettings](../../backend/src/TopProblem.Api/appsettings.json). Phải giữ chính sách không tự xóa dữ liệu đã crawl theo yêu cầu người dùng. Việc cache/receipt hết hiệu lực không được đánh đồng với xóa nội dung gốc.

## 3. Kiến trúc và cách hệ thống tạo câu trả lời

```mermaid
flowchart TD
    A[URL đơn, TXT/XLSX, native search, lịch theo dõi] --> B[Adapter nguồn và worker thu thập]
    B --> C[SQL: bài, comment, parent, phiên bản, quan sát tương tác]
    C --> D[Chuẩn hóa tiếng Việt và chất lượng theo rule]
    C --> E[Lexical + vector mention + semantic corpus]
    E --> F[Chọn bài liên quan]
    D --> G[Chọn comment, cha, phản chứng và nhánh đa dạng]
    F --> G
    G --> H[AI tổng hợp rồi kiểm tra dẫn chứng]
    H --> I[Kết luận, bằng chứng, suy luận, giả thuyết, khoảng trống]
    I --> J[Workspace, dashboard, graph, lịch sử, tổng hợp nhiều kết quả]
    J --> K[Theo dõi thay đổi và thông báo]
    L[Quyền truy cập, quota, journal chi phí, cache] -.-> B
    L -.-> H
    L -.-> J
```

Hệ thống dùng .NET API/Core/Infrastructure, SQL Server/EF Core và Hangfire; native search có Node/Playwright, semantic local có Python/encoder CPU. Frontend hiện là JavaScript với D3 cho graph, ECharts cho dashboard và GSAP cho chuyển động. Chưa có lý do sản phẩm đủ mạnh để thay toàn bộ stack.

### Ba chức năng dễ bị người dùng nhầm

| Chức năng | Nó thực sự làm gì | Không nên diễn giải thành |
|---|---|---|
| Vấn đề và bằng chứng / phân tích đơn vị | Trích xuất các diễn giải vấn đề từ đơn vị hội thoại trong budget, lưu mention/bằng chứng và embedding | Kết luận thống nhất cả bài, số vấn đề đã xác thực hoặc nghiên cứu thị trường hoàn chỉnh |
| Trả lời nghiên cứu | Truy hồi bài/comment, chọn mẫu có ngữ cảnh, tổng hợp theo câu hỏi và kiểm chứng trích dẫn | Đã đọc toàn bộ kho hoặc mọi bình luận ngoài mạng xã hội |
| Tổng hợp chủ đề | Đối chiếu tập trích dẫn gốc từ 2–5 kết quả đã lưu | Chạy nghiên cứu độc lập mới, tự bổ sung nguồn hoặc xác nhận trend |

Ví dụ màn hình cũ “97 đã quan sát / 20 trong budget / 20 đã xử lý / 19 diễn giải”: chỉ cho biết pipeline xử lý một phần đơn vị. `Partial · UnitBudget` là hết hạn mức xử lý; 19 không phải 19 pain point độc lập. 39 lượt AI/19 embedding là tài nguyên đã tiêu thụ, không phải thước đo chất lượng. UI nên đưa phần này vào **Chi tiết xử lý**, còn phần chính phải trả lời “tìm thấy gì, dựa vào đâu, thiếu gì, nên làm gì tiếp”.

Nguồn mã chính: [ResearchAnswers](../../backend/src/TopProblem.Infrastructure/ResearchAnswers.cs), [ResearchRetrieval](../../backend/src/TopProblem.Infrastructure/ResearchRetrieval.cs), [CommentQuality](../../backend/src/TopProblem.Core/CommentQuality.cs), [TopicSynthesisService](../../backend/src/TopProblem.Api/TopicSynthesisService.cs).

## 4. Ma trận tính năng: phần nào ổn, phần nào chưa

**Mức đánh giá:** “Có nền tảng” = đã có triển khai và cơ chế kiểm tra, không bảo đảm production; “Một phần” = hoạt động trong phạm vi giới hạn; “Chưa chứng minh” = cần dữ liệu/đo thực tế; “Thiếu” = cần xây thêm. Các dòng dưới là theo nhóm chức năng, không phải phép đếm mọi endpoint.

| Nhóm | Hiện có / phần làm tốt | Giới hạn hoặc điểm chưa ổn | Mức / ưu tiên |
|---|---|---|---|
| Crawl URL thủ công | Tự nhận nền tảng, preview, dedup, idempotency, batch transaction | Hiện là công cụ quản trị; member self-service cần quyền, budget và sở hữu nguồn | Có nền tảng / P1 |
| Import TXT/XLSX | Mỗi URL một dòng; template; kiểm tra 50 URL, 1 MB, cấu trúc file | Chỉ format hỗ trợ; `.xls` cũ và link TikTok rút gọn chưa hỗ trợ; preview URL không xác minh truy cập | Có nền tảng / P2 |
| Reddit và archive | Adapter riêng; bài/comment/cây reply; archive là đường bổ sung | Phụ thuộc quyền/kết nối và độ mới archive; phần dữ liệu cũ mất body lớn | Một phần / P0 |
| YouTube/Hacker News | Adapter, metadata, budget và pagination | Phải đo completeness/reply/ordering trên nguồn thật; không lấy fixture thay nghiệm thu | Có nền tảng / P1 |
| Facebook bài/group công khai | Parse group permalink, giữ URL nguồn; các nhánh parser/phiên | Không cam kết truy cập mọi group; native search và comment pagination cần kiểm chứng bằng phiên hợp lệ | Một phần / P0 |
| Threads/TikTok | Adapter, phiên, phát hiện login/challenge, test payload | Snapshot kho chưa có văn bản Available; native search thật chưa được chứng minh ở biên bản gần nhất | Chưa chứng minh / P0 |
| Native search 5 nền tảng | Tìm bằng chính nền tảng, có rank/sort/time và trả lỗi từng nguồn | Giới hạn 20 kết quả, lấy 1–2 bài/nguồn, 50 comment/bài; không phải quét toàn mạng | Một phần / P0 |
| Cập nhật bài đã crawl | Refresh/upsert, phiên bản nguồn, cập nhật metrics | Cần đánh giá bao phủ reply mới, resume cursor, chỉnh sửa/xóa và phản ứng ngoài mẫu | Có nền tảng / P1 |
| Lịch crawl quản trị | Cron/job, lịch chủ đề, trạng thái và budget | Chưa có chứng cứ chạy liên tục nhiều ngày sau restart trên staging | Chưa chứng minh / P0 |
| Lưu trữ/recovery | Không tự expire mới; preview phục hồi, audit/idempotency | 1.936 dòng mất văn bản; restore định kỳ và backup ngoài máy chưa nghiệm thu | Một phần / P0 |
| React/share/reply | Mô hình engagement và các lần quan sát, giữ thiếu dữ liệu | Nguồn không cung cấp mọi trường; không được suy null thành 0 hoặc số hiển thị rút gọn thành chính xác | Có nền tảng / P1 |
| Hội thoại | Danh sách bài, đọc riêng, phân nhánh, phân trang, thống kê | Cần usability thật và kiểm thử cây rất sâu, media-only, cha thiếu, cập nhật khi đang đọc | Có nền tảng / P1 |
| Tìm văn bản | SQL lexical/không dấu, seed theo nội dung | Search hội thoại/tìm node và trả lời semantic là các đường khác nhau; cần nhãn UI rõ | Một phần / P1 |
| Truy hồi semantic | Hybrid RRF, embedding mention, index corpus local | Sidecar local không truy cập được khi audit; coverage/index lag/fallback cần hiển thị | Một phần / P0 |
| Việt/teencode | Chuẩn hóa tách khỏi raw text, dấu hiệu phủ định/ngữ cảnh, test | Rule chưa có gold benchmark; tiếng lóng mới, mỉa mai, đa khía cạnh dễ sai | Một phần / P0 |
| Điểm giá trị comment | Specificity, experience, reasoning, actionability, context, engagement nhỏ | Điểm ưu tiên đọc thử nghiệm; không phải xác suất đúng hoặc chuẩn ngành | Một phần / P0 |
| Bot/spam | Tín hiệu trùng/lặp/quảng cáo và unknown | Chưa có cơ sở phân biệt người/bot đáng tin từ text/react; không gắn nhãn chắc chắn | Thiếu xác thực / P2 |
| Trích xuất vấn đề | Mention, bằng chứng, usage, partial budget | Dễ bị hiểu nhầm là sản phẩm cuối; trích xuất rời rạc chưa đủ giá trị quyết định | Có nền tảng / P1 |
| Câu trả lời nghiên cứu | Quan sát/suy luận/giả thuyết, quote chính xác, phản chứng, verifier | Cửa sổ nhỏ; verifier AI không là reviewer độc lập; chưa có tỷ lệ claim support thật | Một phần / P0 |
| Tổng hợp nhiều kết quả | Preview, owner, nguồn gốc, cache, không lấy suy luận cũ làm bằng chứng | Chỉ tập citation đã chọn; không bổ sung tự động ý bị bỏ sót từ các bài | Có nền tảng / P1 |
| Lịch sử/cache | Receipt, replay, freshness, version; follow tái dùng khi corpus không đổi | Cần đo hit/miss và nguyên nhân; không cache gần nghĩa chỉ vì câu hỏi có vẻ giống | Có nền tảng / P1 |
| Chủ đề nghiên cứu | Workspace riêng, tabs, 30 chủ đề/50 kết quả, compare | Chưa có archive/unlink đầy đủ hoặc vòng đời insight/owner/action | Một phần / P1 |
| Theo dõi keyword | Nháp → bật riêng; 1/6/24h; lịch sử, ngân sách, unread | Fingerprint tối đa 500 comment; báo thay đổi, không tự chứng minh chủ đề mới/trend | Có nền tảng / P1 |
| Graph | Nhiều bài, lớp lọc, legend, focus, bằng chứng/ngữ cảnh, motion | Nhánh reply không đồng nghĩa cluster semantic; chưa benchmark tải thật lớn | Có nền tảng / P1 |
| Dashboard | ECharts, overview chủ đề, nguồn, coverage, vận hành/chi phí | Một số biểu đồ là snapshot; chưa có chuỗi thời gian theme ổn định hay tác động kinh doanh | Một phần / P1 |
| Progress animation | Giai đoạn xử lý và chuyển động chuyên biệt | Cần sự kiện backend thật, không phần trăm giả, không lộ dữ liệu nội bộ/khách khác | Có nền tảng / P2 |
| Account/phân quyền | Member/Admin, session/CSRF, owner lịch sử/chủ đề, catalog lọc nguồn | Public corpus dùng chung; chưa là private workspace cho dữ liệu công ty/team | Một phần / P0 khi mở B2B private |
| Gói/quota/discount | Đơn giá snapshot, prepaid, giới hạn, mã ưu đãi, webhook/review/refund quyền | Giá là giả thuyết; chưa chứng minh unit economics, recurring billing, hoàn tiền ngân hàng end-to-end | Một phần / P0 trước mở bán |
| Nhật ký chi phí | AI/embedding journal, usage unknown, đơn giá theo thời điểm | Chưa phủ browser/source/corpus/legacy; bảng giá mặc định rỗng; chưa đối soát hóa đơn | Một phần / P0 |
| Email/thông báo | Opt-in/xác minh, outbox mã hóa, lease/retry/dedup | SMTP/inbox/bounce/complaint thật và phục hồi key chưa nghiệm thu; không có global notification inbox | Một phần / P1 |
| Đánh giá chất lượng | Export snapshot, gán nhãn, agreement, A/B và scorer | Công cụ đã có; gold labels, baseline và cải thiện trên người dùng thật chưa có bằng chứng | Có công cụ / P0 |
| CI/deploy/observability | Workflow, health, Docker .NET, queue riêng | CI startup failure; Docker thiếu browser/Python; ready chỉ SQL; chưa soak/load/rollback | Chưa sẵn sàng / P0 |

Các hướng dẫn chức năng làm bằng chứng bổ sung: [import](../operations/manual-crawl-import.vi.md), [nguồn native](../operations/native-multiplatform-search.vi.md), [nguồn Facebook/Threads/TikTok](../operations/facebook-threads-tiktok-operations.vi.md), [recovery](../operations/data-recovery.vi.md), [engagement/graph](../research/graph-workspace-usability.vi.md), [workspace](../research/research-topics.vi.md), [follow](../research/topic-follow.vi.md), [journal](../operations/provider-call-journal.vi.md).

## 5. Vì sao kết quả vẫn có thể rời rạc hoặc ít giá trị

### 5.1. Nút thắt trước khi model tổng hợp

Trong [ResearchRetrieval](../../backend/src/TopProblem.Infrastructure/ResearchRetrieval.cs), lexical, vector và local semantic được kết hợp; cửa sổ ứng viên tối đa 24 bài, có chỗ cho bài gần đây. Sau đó [ResearchAnswers](../../backend/src/TopProblem.Infrastructure/ResearchAnswers.cs) dùng model chọn tối đa 4 bài, quét nhanh tối đa 2.000 comment/bài cộng seed, chọn tối đa 24 anchor/bài, đóng gói khoảng 26.000 ký tự. Có truy cha tối đa 12 tầng nhưng chỉ đưa tối đa 3 tổ tiên gần cho mỗi anchor trong budget.

Những giới hạn này hợp lý cho bản trả lời nhanh, nhưng tạo bốn điểm mất thông tin: bài không lọt vào 24 ứng viên; bài không được chọn vào 4; comment không lọt vào anchor; mệnh đề quan trọng bị cắt trong excerpt. Đổi model cuối không khắc phục được bằng chứng đã mất trước đó.

Nhánh local semantic dùng `multilingual-e5-small` qua Python; nhánh vector mention phụ thuộc dữ liệu đã trích xuất và còn fresh. Nếu sidecar/index thiếu và mention ít, hệ thống có thể thiên về lexical/recency. **Không nên kết luận hệ thống chỉ search keyword**, nhưng cần cho người dùng và admin biết chính xác đường truy hồi nào đã thực sự chạy.

### 5.2. Đúng quote chưa chắc đúng kết luận

Quote tồn tại trong nguồn chỉ kiểm tra được tính nguyên văn. Vẫn có thể sai đối tượng, gán lời cha cho người reply, bỏ phủ định, biến lời kể thành sự thật, hoặc coi nhiều câu đồng tình cùng một nhánh là nhiều nhân chứng độc lập. Verifier AI giúp phát hiện lỗi nhưng có thể cùng thiên lệch với model tổng hợp.

Ví dụ: “mình cũng vậy” chỉ có nghĩa khi có cha. Nó không tự chứng minh người reply cũng mất đúng 3 giờ/tuần hoặc trả đúng 600.000đ như người trước. Một bài có 300 comment lặp lại cùng tin đồn không tương đương 300 trải nghiệm độc lập.

### 5.3. Dữ liệu tương tác đang thiếu mẫu số

Like, haha, phẫn nộ, share và reply là tín hiệu chú ý/hành vi trên nền tảng; không phải nhãn cảm xúc tác giả hay chứng nhận sự thật. Cần giữ riêng loại react, nguồn, thời điểm, precision và khả dụng. Chỉ so sánh tốc độ tăng khi có ít nhất hai quan sát tương thích; một snapshot không đo được tăng trưởng.

Nguồn tìm kiếm có thứ tự do nền tảng quyết định và thường phụ thuộc phiên/từ khóa/thời điểm. Tận dụng bài gây tranh cãi để khám phá vấn đề là hợp lý, nhưng đó là **mẫu thiên lệch**, không thể biến thành tỷ lệ người Việt đang gặp vấn đề.

### 5.4. Sản phẩm chưa đóng vòng sau insight

Đã có màn hình lưu/đối chiếu, nhưng người dùng vẫn phải tự chuyển kết quả thành: vấn đề ưu tiên nào, ai gặp, hiện dùng workaround gì, ảnh hưởng bao nhiêu, cần xác minh gì và kết quả thử nghiệm ra sao. Thiếu vòng này thì sản phẩm dễ được dùng thử một lần rồi bỏ, dù câu trả lời trông thông minh.

## 6. Đối chiếu 8 nền tảng đáng tham khảo

Đây là shortlist theo mức liên quan đến BrandTracker và có sản phẩm/tài liệu công khai, **không phải bảng xếp hạng thị phần hay kiểm chứng độc lập về độ chính xác**. Nguồn đọc tại đợt audit 11–12/10/2026; mô tả tính năng là công bố của nhà cung cấp. Không mua gói hoặc chạy benchmark trực tiếp với các hệ thống này. “Áp dụng” là đề xuất riêng cho BrandTracker.

| Nền tảng | Khả năng được mô tả chính thức | Bài học áp dụng vào BrandTracker |
|---|---|---|
| **Brandwatch** | Iris AI hỗ trợ đặt câu hỏi, xây truy vấn và tóm tắt biến động/insight. [Iris AI](https://www.brandwatch.com/products/iris-ai/) | Có query builder để người mới kiểm soát đối tượng, thời gian, nguồn; giải thích spike bằng chứng cụ thể. Giữ câu hỏi tự nhiên nhưng hiện phạm vi đã hiểu trước khi chạy. |
| **Talkwalker** | Social listening, conversation clustering, cảnh báo và công cụ theo dõi xu hướng/lan truyền. [Social media listening](https://www.talkwalker.com/social-media-listening) | Tách cluster semantic khỏi cây reply; thêm baseline, thời gian và nguồn lan truyền khi có dữ liệu. Không vẽ graph dày rồi gọi đó là phát hiện trend. |
| **Brand24** | Topic/sentiment analysis, anomaly detection, thông báo và báo cáo email. [Features](https://brand24.com/features/) | Chủ đề theo dõi phải có digest trả lời “đã thay đổi gì, vì sao đáng chú ý”; ưu tiên cảnh báo có hành động thay vì mỗi lần crawl là một noti. |
| **Sprout Social** | Listening theo brand/audience/competitor, query builder và AI hỗ trợ hỏi đáp. [Social listening](https://sproutsocial.com/features/social-media-listening/) | Cung cấp preset theo công việc: khám phá pain, feedback sản phẩm, đối thủ; chia kết quả theo câu hỏi kinh doanh. Chưa cần xây cả hệ quản trị đăng bài. |
| **Dovetail** | Channels 2.0 tách Ideas/Evidence, xếp ý tưởng dựa trên feedback và bối cảnh kinh doanh, có hành động giao việc; tài liệu hiện ghi **beta**. [Channels 2.0](https://docs.dovetail.com/help/channels) | Rất sát mục tiêu founder: thẻ cơ hội → bằng chứng gốc → giả thuyết → người phụ trách → kết quả xác minh. Không suy ARR hay số khách thật từ tài khoản mạng xã hội. |
| **Thematic** | Phân tích theme, sentiment, segment và liên hệ với chỉ số trải nghiệm; cho phép đào sâu dữ liệu nguồn. [Business impact analysis](https://getthematic.com/product/business-impact-analysis) | Tách khía cạnh giá/chất lượng/support, giữ đa cảm xúc trong một comment. Chỉ nối tới doanh thu/NPS khi có dữ liệu liên kết thực; không dùng react thay chỉ số kinh doanh. |
| **VNPT vnSocial** | Giám sát đa kênh, phân tích sắc thái/xu hướng, cảnh báo, báo cáo và GenAI hỏi đáp trên kho. [Tính năng](https://vnptai.io/vnsocial/vi/feature) | Học cách gom monitoring → analytics → alert → report thành một luồng. Khác biệt của BrandTracker nên là pain/feedback có ngữ cảnh và thao tác dễ cho nhóm nhỏ. |
| **YouNet Media SocialHeat G3** | Dashboard tùy biến theo mục tiêu/ngành; cung cấp các gói theo dõi brand/category/topic. [SocialHeat G3](https://younetmedia.com/en/social-heat-g3-en/) | Làm dashboard theo ngành/use case, không một bảng KPI chung cho mọi khách. Chuẩn hóa taxonomy ngành với người review. |

Hai điểm nghiên cứu thêm đáng chuyển thành backlog:

- Thematic mô tả sentiment ở mức đoạn và theme: một nội dung có thể có cảm xúc trái chiều. Đây là lý do nên dùng nhãn **khía cạnh + sentiment + span**, thay vì ép cả comment thành một màu. [Tài liệu sentiment](https://help.getthematic.com/article/81-sentiment).
- SocialHeat công bố ba chiều báo giá: tần suất xử lý, độ sâu và lượng dữ liệu. Có thể học cách diễn đạt quyền lợi này để thay cho “mua N lượt search” khó hiểu. Không sao chép giá hoặc phạm vi dữ liệu của họ sang BrandTracker. [Pricing](https://younetmedia.com/en/socialheat-g3-pricing/).

**Thứ tự học:** Dovetail/Thematic cho giá trị phân tích; Brand24 cho trải nghiệm theo dõi; vnSocial/SocialHeat cho ngữ cảnh Việt và dashboard; Brandwatch/Sprout cho truy vấn; Talkwalker cho trend/graph khi dữ liệu đã đủ. Không ưu tiên auto-seeding, quản lý đăng bài, influencer scoring hay chân dung nhân khẩu suy đoán vì chưa phục vụ trực tiếp hai công việc cốt lõi.

## 7. Chuẩn đầu ra và pipeline phân tích cần hoàn thiện

### 7.1. Đơn vị giá trị là mệnh đề có nguồn

Một comment có thể chứa nhiều ý; một ý có thể cần bài gốc và nhiều reply để hiểu. Đề xuất lưu `Claim` có phiên bản, gắn chính xác source/span/context; claim khác với `Finding` tổng hợp và `Opportunity` người dùng quyết định theo đuổi.

| Chiều phân tích | Đầu ra nên có | Quy tắc sử dụng |
|---|---|---|
| Đối tượng/khía cạnh | Công ty, sản phẩm, tác vụ, giá, support, chất lượng… | Lưu span chứng minh đối tượng; cho phép chưa rõ |
| Liên quan câu hỏi | Trực tiếp / bối cảnh / ngoài phạm vi / chưa rõ | Đánh giá cùng câu hỏi và context, không chỉ text độc lập |
| Giá trị | Trải nghiệm, nguyên nhân, hậu quả, workaround, đề xuất, phản chứng, câu hỏi | Nhiều nhãn; không bắt buộc có/không nhị phân |
| Sentiment | Tích cực / tiêu cực / trung tính / mixed / uncertain | Theo từng khía cạnh; không đồng nhất với react |
| Vai trò nhánh | Nêu vấn đề / bổ sung / đồng tình / phản biện / giải pháp | `reply_to` là cấu trúc thật; support/contradict/resolves cần bằng chứng ngữ nghĩa |
| Độ chắc nguồn | Tự khai trực tiếp / gián tiếp / tin đồn / chưa rõ | Tự khai không đồng nghĩa xác minh bên ngoài |
| Trùng và độc lập | Exact/near duplicate, cùng bài, cùng tác giả quan sát được | Giữ raw; giảm đếm trùng, không khẳng định hai account là hai người độc lập |
| Tương tác | Count theo loại, quan sát lúc nào, exact/approximate/missing | Là tín hiệu phổ biến/phân phối, không làm điểm đúng |
| Ngữ cảnh | Đủ / thiếu cha / thiếu bài / bị cắt / không còn khả dụng | Không trả kết luận tự tin từ câu không đủ nghĩa |
| Nguồn gán nhãn | Rule/model/human, version, time, reviewer | Rule score không hiển thị thành confidence probability |

Đây là schema và rubric nội bộ đề xuất, không phải thang đo khoa học đã được chuẩn hóa. Kế thừa [chuẩn comment hiện có](../architecture/comment-intelligence-standard.vi.md) và [tiếng Việt](../research/vietnamese-comment-intelligence.vi.md); không đổi tên rule thành “đã train AI”.

### 7.2. Các lớp xử lý theo chi phí tăng dần

1. **Dữ liệu:** kiểm tra ID, parent, nguồn, thời điểm, availability; giữ raw và bản normalized riêng. Nội dung thiếu không đưa vào mẫu số “đã phân tích”.
2. **CPU:** chuẩn hóa Việt/teencode, exact dedup, phát hiện context, dấu hiệu spam/giá trị. Chỉ hard-reject lỗi kỹ thuật hoặc nội dung không có văn bản; nhãn noise chưa chắc nên giảm ưu tiên, không xóa.
3. **Mô hình local:** thử baseline trên dữ liệu có nhãn, embedding query–comment–context và reranking. So sánh với hiện trạng trước khi triển khai. Bộ train Python có sẵn không chứng minh đã có model phù hợp production.
4. **Chọn mẫu:** giữ trải nghiệm, phản chứng, giải pháp, ý mới, comment ít react nhưng nhiều thông tin; đa dạng nhánh/tác giả/thời gian. Công bố phần chưa đọc.
5. **AI theo bài:** gom claim → pain/theme, chỉ ra điều kiện và mâu thuẫn. Cache theo revision của bài, model/schema và cấu hình phân tích; nên có chế độ quick/deep rõ budget.
6. **AI nhiều bài:** chỉ tổng hợp claim truy xuất được; kiểm tra trùng/copy, khác thời gian và phạm vi. Không biến summary trước thành nguồn sơ cấp.
7. **Kiểm chứng:** kiểm tra quote/span, entailment theo context, phản chứng, số lượng nguồn độc lập theo định nghĩa thận trọng; hạ kết luận hoặc abstain nếu thiếu.
8. **Vòng phản hồi:** reviewer sửa nhãn/merge-split theme, người dùng đánh dấu hữu ích và hành động đã thực hiện; phiên bản mới không viết lại lịch sử nguồn.

Trước khi thêm model/framework: đo baseline, chọn một lỗi có ảnh hưởng, thử phương án cạnh tranh trên cùng tập test, so cả chất lượng/latency/chi phí. Không thêm nhiều lớp lọc chỉ để có sơ đồ phức tạp: quá nhiều hard filter có thể làm mất tiếng lóng, ý hiếm và phản chứng.

### 7.3. Một kết quả người dùng có thể dùng

Mỗi thẻ phát hiện nên trả đủ: **ai gặp vấn đề — trong hoàn cảnh nào — khó khăn gì — hậu quả tự khai — cách họ đang giải quyết — bằng chứng/ngoại lệ — việc cần xác minh tiếp**. Hiện rõ thời gian và phạm vi mẫu.

Ví dụ minh họa cấu trúc, không phải kết quả thật: “Người bán nhiều kênh có thể mất thời gian đối soát vì đơn không khớp. Có lời kể trực tiếp và một workaround tốn phí; có phản chứng từ người chỉ bán một kênh. Giả thuyết: thử công cụ đối soát cho nhóm nhỏ. Bước tiếp theo: phỏng vấn người bán đa kênh về tần suất, chi phí và mức sẵn sàng trả.” Không tự điền số người, tỷ lệ thị trường hay doanh thu tiềm năng khi nguồn không có.

## 8. Thiết kế trải nghiệm studio và dashboard

### Luồng chính đề xuất

**Chọn Startup/Feedback → chọn đối tượng/phạm vi → xem tình trạng dữ liệu → nhận tổng quan → mở bằng chứng → lưu thành chủ đề → theo dõi → quyết định/kiểm chứng.** Tìm trực tiếp nền tảng là lựa chọn bổ sung có budget, không chạy mặc định sau mỗi câu hỏi.

| Khu vực | Nội dung ưu tiên | Thay đổi cần làm |
|---|---|---|
| Khám phá | Câu hỏi, scope chips, dữ liệu đủ/thiếu/cũ, vài phát hiện quan trọng | Gợi ý thu hẹp “tình hình IT” thành việc làm junior, chi phí cloud, vận hành SME…; preview phạm vi trước AI |
| Nghiên cứu | Tổng quan / Phát hiện / Bằng chứng / Theo dõi / Báo cáo | Giữ lịch sử/so sánh trong workflow phù hợp, không dàn tất cả công cụ ngang hàng |
| Hội thoại | Danh sách bài mới→cũ; chỉ số chính; panel chi tiết | Không expand hàng trăm comment vào list; giữ scroll/selection, mở reader riêng; cây 50 comment/lần |
| Bằng chứng | Quote highlight, bài/cha/reply, nguồn và thời gian | Highlight đúng span đã dùng; click từ chart/finding phải mở đúng context |
| Đồ thị | Khám phá quan hệ quanh một vấn đề đã chọn | Mặc định mức chi tiết vừa đủ; drill-down/focus; legend nêu cạnh thật hay cạnh suy luận |
| Nguồn dữ liệu | Capability, phiên, queue, lỗi, lag, completeness | Tách Admin ops và member workflow; “đã cấu hình” khác “đã kiểm chứng gần đây” |
| Chi phí/tài khoản | Lượt còn, lịch sắp chạy, dự toán, lịch sử dùng | Tránh lộ token/log kỹ thuật trên màn hình insight mặc định |

Dashboard nên ưu tiên 5 câu hỏi: đang nói về vấn đề nào; đối tượng nào gặp; thay đổi gì so với kỳ trước; bằng chứng mạnh/yếu ở đâu; việc gì nên làm tiếp. Mọi tỷ lệ phải có tử số/mẫu số, đơn vị, thời gian và phần missing. Không vẽ zero cho nguồn lỗi.

Biểu đồ nên có: thanh theo khía cạnh; sentiment theo khía cạnh có unknown; timeline chỉ từ quan sát thật; ma trận theme × nguồn/segment; bảng phát hiện có drill-down. Graph dùng để xem nhánh/phản chứng/liên kết claim, không thay bảng kết luận. Dùng D3/ECharts hiện có trước khi thêm thư viện mới.

Chuyển động: tiến độ lấy từ trạng thái backend, hiển thị công việc thật như tìm nguồn/đọc bài/chọn bằng chứng/kiểm chứng; có trạng thái chờ/lỗi/hủy. Không giả phần trăm hoặc “AI đang nghĩ” bằng text nội bộ. Nghiệm thu keyboard, contrast, dark/light, 390px, 1366px, 1920px và reduced-motion. Đo p95 frame trên máy mục tiêu; chỉ cam kết độ mượt sau đo, không gắn “60fps” từ demo ít node.

## 9. Business model nên bán giá trị gì

### 9.1. Chọn phân khúc pilot

Đề xuất ưu tiên **founder/PM hoặc người làm sản phẩm trong nhóm nhỏ có nhu cầu nghiên cứu lặp lại**, chọn một ngành có dữ liệu Việt đủ dùng. Nhóm sinh viên phù hợp học dùng/thử ý tưởng nhưng cần kiểm chứng willingness-to-pay riêng. Feedback doanh nghiệp có cơ hội sử dụng định kỳ hơn, nhưng chỉ mở dữ liệu nội bộ sau khi có cách ly workspace.

Đây là giả thuyết thị trường cần phỏng vấn/pilot, không kết luận đã có product-market fit. Tránh nhận ngay yêu cầu enterprise crisis monitoring 24/7 hoặc phủ mọi mạng xã hội khi nguồn còn best effort.

### 9.2. Gói hiện có và thay đổi đề xuất

Các mức sau là **template trong code**, không khẳng định mọi gói đã publish hay đang bán thật. Nguồn: [CommercialService](../../backend/src/TopProblem.Api/CommercialService.cs), [thiết kế giá](../operations/business-model-and-pricing.vi.md).

| Gói | Template hiện có | Hướng đóng gói nên kiểm chứng |
|---|---|---|
| Free | Mặc định 5 lượt miễn phí | Dùng kho có sẵn, giúp người dùng hoàn thành một quy trình tìm→đọc bằng chứng→lưu; chặn lạm dụng |
| Explorer | 149.000đ / 30 ngày / 30 lượt | Nghiên cứu không thường xuyên; giới hạn automation và live minh bạch |
| Founder | 399.000đ / 30 ngày / 100 lượt | Nghiên cứu và theo dõi chủ đề định kỳ; ưu tiên chứng minh giá trị quay lại |
| Research Pro | 999.000đ / 30 ngày / 300 lượt, cá nhân | Người dùng nặng; cần telemetry/caps trước mở rộng; chưa phải gói Team |

Chưa nên đổi giá trước khi đo. Nên thay cách giải thích quyền lợi: số chủ đề active, chu kỳ cập nhật, lượng dữ liệu được xử lý, độ sâu phân tích và hạn mức live/AI. **Mọi quyền lợi phải được backend thực thi trước khi quảng bá**. Đơn đã mua giữ entitlement snapshot; thay gói không âm thầm giảm quyền cũ.

Credit ledger nội bộ nên tách: nghiên cứu kho; native search/crawl; deep synthesis; lịch theo dõi. Phải preview trước chạy và reserve toàn bộ phần đã chọn, commit/refund theo bước. Cache hit không gọi model không nên thu như một lượt AI mới. Refund quota khách không xóa chi phí thực đã trả provider.

### 9.3. Chi phí và discount

Tính **biên đóng góp** từ tiền thực thu sau ưu đãi, phí thanh toán, AI/embedding, browser/source, lưu trữ biến đổi và hỗ trợ. Thiếu telemetry ghi unknown, không ghi 0. Prepaid 30 ngày không tự trở thành recurring MRR.

Giữ ưu đãi thử nghiệm ngắn, giới hạn người/gói/số đơn; không cộng dồn. Có thể thử giảm 20% kỳ đầu như mẫu đã thiết kế, nhưng chỉ bật khi biên sau giảm vẫn đạt tiêu chí pilot. Ưu đãi sinh viên cần xác minh và giới hạn; chưa triển khai referral/annual trước ledger/top-up/đảo thưởng/refund. Không dùng discount để che kết quả phân tích thiếu giá trị.

Đo tối thiểu: activation thành công; tỷ lệ kết quả có ích với tỷ lệ người phản hồi; số người quay lại nghiên cứu/theo dõi; paid renewal; p50/p95 chi phí mỗi tác vụ và mỗi insight hữu ích; số ticket hỗ trợ; refund. Tách các cohort và không công bố tỷ lệ từ vài lượt hoặc chỉ người đã trả lời khảo sát.

## 10. Rủi ro và cải thiện vận hành

| Vấn đề | Hệ quả | Cách xử lý cụ thể |
|---|---|---|
| Health API chỉ kiểm tra SQL | UI báo khỏe trong khi semantic/crawler hỏng | Health theo capability, timestamp lần kiểm chứng, dependency health và degraded status; không biến lỗi nguồn thành “không có vấn đề” |
| Test host crash EventLog/Hangfire | Kết quả test không ổn định; có dấu hiệu lifecycle chưa sạch | Tái hiện tối thiểu, tách timer/job/log disposal; nghiệm thu trên Windows và Linux. Workaround test không phải bản sửa |
| Worker live tuần tự, khóa `DisableConcurrentExecution(600)` | Một tác vụ chậm gây chờ toàn hàng | Đo queue age/throughput, fairness theo user/source; chỉ tăng concurrency sau khi có budget/rate limit và session isolation |
| Docker chỉ có .NET | Native browser/encoder không chạy giống local | Image worker được pin runtime/model; smoke từ môi trường sạch; resource limits và restart |
| CI `startup_failure` | Không có release check thực thi | Xử lý chặn tài khoản/runner, chạy lại; thêm SQL/browser contract, required checks sau khi thật sự xanh |
| Dữ liệu mất lịch sử | Ít evidence dù còn ID/metadata | Inventory → backup restore có preview → recrawl theo budget; kiểm tra quan hệ và version; không auto đổi trạng thái |
| Shared public corpus | Dễ hiểu nhầm dữ liệu private của doanh nghiệp | Nhãn rõ catalog dùng chung; chưa nhận nguồn bí mật. Tenant boundary phải bao phủ query/cache/vector/export/notification trước gói Team |
| Chi phí chưa phủ toàn pipeline | Bán gói không biết lỗ/lãi | Journal request thống nhất, browser-seconds/source requests, reservation bằng tiền/tài nguyên, đối soát hóa đơn |
| Email outbox phụ thuộc khóa | Restart/mất key có thể không giải mã/gửi được | Persist DataProtection keys; thử restore, lease/retry/unknown state; bounce/complaint/opt-out và age alert |
| Tài liệu có phiên bản mâu thuẫn | Làm lại tính năng đã có, báo nhầm chức năng chưa sẵn sàng | Một capability matrix có owner/ngày/test; giữ biên bản cũ như lịch sử, đánh dấu đã bị thay thế |

Bảo vệ dữ liệu và đầu vào cần nghiệm thu theo use case thực: comment là dữ liệu không đáng tin, không cho nội dung trong comment chỉ đạo công cụ/AI; escape HTML, giới hạn URL/redirect và import; quyền export/log/notification phải theo owner. Đây là hạng mục threat-model cần kiểm thử, **không phải tuyên bố đã phát hiện lỗ hổng cụ thể**. Không suy rằng nội dung công khai cho phép mọi hình thức tái phân phối; cần rà quyền sử dụng nguồn/model/dataset trước hợp đồng thương mại.

## 11. Backlog triển khai có thứ tự

P0 = chặn pilot đáng tin/mở bán; P1 = giúp dùng lặp lại; P2 = mở rộng sau khi chứng minh. Cỡ S/M/L là độ lớn tương đối, không phải cam kết thời gian. Owner dưới đây là vai trò cần phân công. Mỗi task nên một commit/PR có bằng chứng nghiệm thu; không gộp thêm chức năng không liên quan.

### Phase 0 — Khôi phục độ tin cậy của hệ thống

| ID | Ưu tiên / cỡ / owner | Việc cần làm | Điều kiện hoàn tất |
|---|---|---|---|
| AUD-01 | P0 / M / Backend | Sửa lifecycle/logger test host, làm CI chạy thật | Suite không workaround đạt 0 fail/0 skip dự kiến; CI SHA phát hành chạy, không chỉ build test assembly |
| SRC-01 | P0 / M / Platform | Capability health: semantic, browser, source session, AI, scheduler | Hiển thị configured/ready/degraded/last-verified tách biệt; sidecar dừng được phát hiện; query báo đúng fallback |
| DATA-01 | P0 / M / Data | Chốt inventory và phục hồi dữ liệu mất | Mỗi dòng thiếu có lý do/hướng xử lý; restore/recrawl có preview, audit, không khôi phục nội dung suppressed; fixtures tách khỏi metric pilot |
| REL-01 | P0 / L / Platform | Staging API + browser/Python workers + durable keys/backup | Cài từ môi trường sạch, restart/restore không mất dữ liệu/khóa, health phản ánh dependency |

Phase này không cần mọi nền tảng cùng hoạt động. Chọn nguồn thật sự sẵn sàng cho pilot và hiển thị nguồn còn giới hạn.

### Phase 1 — Đo chất lượng trước khi tối ưu model

| ID | Ưu tiên / cỡ / owner | Việc cần làm | Điều kiện hoàn tất / phụ thuộc |
|---|---|---|---|
| QUA-01 | P0 / M / Backend | Trace retrieval đầy đủ có owner: candidates, rank từng nhánh, fusion, selection, excluded reason, revision, fallback | Replay/export được một câu hỏi, không nhầm citation là ranked retrieval; không lộ người dùng khác; nối công cụ evaluation hiện có |
| QUA-02 | P0 / L / Research | Tập pilot tiếng Việt/teencode do 2 người gán nhãn | Tối thiểu đề xuất 80–100 câu hỏi và ≥1.000 đơn vị comment/context; tách bài/copy/time giữa train/dev/test; báo agreement và coverage |
| QUA-03 | P0 / M / ML+Research | Đo hiện trạng lexical/hybrid/selection/synthesis | Báo Recall/nDCG, claim support, phản chứng, abstention, useful rating; đo p50/p95 chi phí/latency; không chỉ báo trung bình |
| QUA-04 | P1 / L / ML | Thử local reranker/classifier có calibration | Chỉ deploy nếu tốt hơn baseline ở lỗi mục tiêu và không giảm nhóm khó quá ngưỡng; fallback và model/version rollback |

QUA-01 đi trước QUA-03; QUA-02 cung cấp gold labels. Không coi 6 case synthetic hoặc test rule là hoàn thành phase này.

### Phase 2 — Làm sâu giá trị trong một bài, rồi nhiều bài

| ID | Ưu tiên / cỡ / owner | Việc cần làm | Điều kiện hoàn tất / phụ thuộc |
|---|---|---|---|
| ANA-01 | P0 / L / Backend+Research | Claim theo span/context, aspect/value/role đa nhãn; hỗ trợ unknown | Có provenance/version, phát hiện gán nhầm cha/người/đối tượng; benchmark trên QUA-02 |
| ANA-02 | P1 / M / Backend | Quick/deep thread synthesis và cache theo revision | Hiện coverage và budget; update một nhánh chỉ invalidate phần phụ thuộc; quote mở đúng nguồn |
| ANA-03 | P1 / L / Research+Backend | Theme ổn định, merge/split bởi reviewer, cross-post dedup và phản chứng | Kết luận nhiều bài không đếm bản sao thành nguồn độc lập; chỉnh taxonomy có audit và phiên bản |
| ANA-04 | P1 / M / Product | Opportunity/feedback card và vòng đời hành động | Lưu hypothesis, owner, validation step, trạng thái và kết quả; từ quyết định mở lại được evidence |

Ưu tiên kiểm chứng ANA-01/02 trên một bài trước. Không đưa graph semantic lên làm kết quả chính khi chất lượng cạnh chưa được đo.

### Phase 3 — Nguồn và theo dõi đáng tin

| ID | Ưu tiên / cỡ / owner | Việc cần làm | Điều kiện hoàn tất / phụ thuộc |
|---|---|---|---|
| SRC-02 | P0 / L / Integrations | Nghiệm thu từng nền tảng: search, bài, comment, nested replies, refresh, reactions | Bộ URL/query thật và báo cáo per-source; xác nhận stop reason/cursor/coverage; lỗi login/challenge có hướng khắc phục |
| MON-01 | P1 / M / Backend | Theo dõi diff đầy đủ hơn giới hạn 500 comment, incremental checkpoints | Không báo lặp vì fetch time; bắt được sửa/react ngoài mẫu; resume không nhân đôi; không xóa raw |
| MON-02 | P1 / L / Data | Time series theme và anomaly với baseline/volume floor | Có ≥2 quan sát cho delta và đủ cửa sổ baseline cho trend; xử lý nguồn mất/late arrival; alert có mẫu số và bằng chứng |
| MON-03 | P1 / M / Product | Digest, threshold, cooldown, inbox và mute/snooze | Cảnh báo không spam; có lý do, severity, link nguồn và action; nhận/thử opt-out được trên email thật |

### Phase 4 — Chi phí, quyền và trải nghiệm trả tiền

| ID | Ưu tiên / cỡ / owner | Việc cần làm | Điều kiện hoàn tất / phụ thuộc |
|---|---|---|---|
| COST-01 | P0 / L / Backend | Reservation toàn luồng live+AI, trần tài nguyên/tiền, ledger idempotent | Không crawl xong mới phát hiện thiếu quyền AI đã chọn; replay/concurrency không vượt hạn mức; unknown cost giữ nguyên |
| COST-02 | P0 / M / Platform | Ghi browser/source/corpus/legacy costs và đối soát | Báo coverage chi phí, failed/refunded costs; không cộng trùng receipt và journal |
| BIZ-01 | P0 / M / Operations | Pilot payment/SMTP, review/refund và account recovery | Giao dịch đúng/sai/trùng/hết hạn; email vào inbox, opt-out, retry/unknown, restore key; runbook xử lý sự cố |
| UX-01 | P1 / M / Design+Frontend | Quy hoạch luồng/tab, scope preview, source health và đọc bằng chứng | Người mới hoàn thành tác vụ không cần hiểu token/embedding; keyboard/mobile/theme được kiểm chứng |
| UX-02 | P1 / M / Frontend | Archive chủ đề, unlink kết quả, save view, report export | Không xóa dữ liệu crawl; thao tác có thể khôi phục khi phù hợp; report giữ nguồn, coverage, thời điểm |
| TEN-01 | P0 trước Team / L / Backend | Workspace/team/nguồn private và quota cấp tổ chức | Test chéo tenant ở SQL/vector/cache/files/export/jobs/email; mới được bán quyền Team/private data |

### Phase 5 — Pilot, đánh giá rồi mở rộng

| ID | Ưu tiên / cỡ / owner | Việc cần làm | Điều kiện hoàn tất |
|---|---|---|---|
| PIL-01 | P0 trước mở rộng / M / Product+Research | 10–20 người đúng phân khúc, một số chủ đề thật, quan sát thao tác | Có baseline thời gian tự đọc, mức ích lợi, case sai và tỷ lệ quay lại; giữ nguyên cả phản hồi xấu |
| PIL-02 | P1 / M / Business | Kiểm chứng gói/discount và unit economics theo cohort | Thu thực, chi phí có coverage, renewal/refund/support; điều chỉnh giá/quota bằng bằng chứng |
| REL-02 | P0 trước public / L / Platform | Soak/load/rollback/incident drill | Tối thiểu 72h lịch liên tục trên staging; xác định SLO/capacity từ đo; khôi phục backup và rollback có biên bản |
| SCALE-01 | P2 / L / Platform | Tăng concurrency, index/vector lớn, thêm nguồn/ngành | Có bottleneck đo được và khách cần; chất lượng/chi phí không suy giảm khi tăng tải |

## 12. Tiêu chí nghiệm thu trước khi gọi là production

Các con số sau là **ngưỡng đề xuất cho pilot**, chưa phải kết quả hệ thống đạt. Cần chốt trước khi nhìn kết quả test để tránh điều chỉnh ngưỡng có lợi.

| Cổng | Mục tiêu đề xuất | Cách đo / giới hạn |
|---|---|---|
| Chất lượng nguồn | Mỗi nền tảng được quảng bá có bộ ca live thành công; stop reason/coverage đúng | Không đòi crawler lấy được comment nền tảng không trả, nhưng không được giả “đầy đủ” |
| Truy hồi | Recall@20 ≥0,85 trên pool đã gán nhãn; không kém baseline ở các nhóm khó | Gold pool không hoàn chỉnh phải báo rõ; tách source/topic/teencode/missing-parent |
| Kết luận | ≥95% mệnh đề thực tế trong mẫu review được nguồn hỗ trợ; 100% quote hợp lệ theo schema/span | Đánh giá cả tiêu đề/overview; báo confidence interval và review coverage; giả thuyết không tính là fact |
| Không có lời đáp | ≥90% ca no-answer được xử lý đúng trong tập pilot | Báo riêng false abstention trên ca answerable; lỗi chạy không được tính là abstain đúng |
| Giá trị người dùng | ≥70% kết quả được review là hữu ích hoặc giúp chọn bước tiếp | Có tỷ lệ phản hồi và số người; đây không thay thế retention/paid renewal |
| Cache/chi phí | Replay/cache hợp lệ không phát sinh call AI; mọi call trả phí có journal hoặc unknown rõ | Trần budget qua test cạnh tranh; chi phí browser/source được tính; không cam kết biên lợi nhuận khi coverage thiếu |
| Độ trễ | Đọc cache p95 ≤2 giây trên môi trường mục tiêu; live có progress/hủy và deadline | Tổng hợp mới đo baseline trước đặt SLA; không gọi live search là tức thời |
| UI | Không mất vị trí/ngữ cảnh, không action dư; keyboard/theme/3 kích thước đạt | Usability ≥5 người mục tiêu cho các tác vụ chính; graph lớn phải có benchmark riêng |
| Vận hành | CI xanh, 72h soak, restore/rollback, source/queue/email alerts | Readiness theo dependency; test logging không crash; test SQL không bị skip |
| Kinh doanh | Payment/email thật nghiệm thu; entitlement/coupon/refund đúng; support rõ | Chỉ mở gói có quyền thực thi; chưa mở Team nếu tenant gate chưa đạt |

## 13. Ba việc nên triển khai ngay sau báo cáo

1. **AUD-01 + SRC-01:** xử lý lỗi test host/CI và health semantic. Đây là lỗi có bằng chứng quan sát, tránh tối ưu phân tích trong môi trường đang fallback không rõ ràng.
2. **QUA-01 + QUA-02:** trace retrieval và tạo baseline Việt thật bằng công cụ gán nhãn đã có. Chọn một nhóm bài phục hồi được, có câu hỏi đúng nhu cầu; đo trước khi thay scoring/model.
3. **COST-01 + nghiệm thu một luồng SRC-02:** bảo vệ ngân sách live+AI và chứng minh một luồng hoàn chỉnh từ native search đến câu trả lời có ích trên nguồn khả dụng. Mở rộng dần nguồn theo kết quả, không đợi tất cả để học từ pilot.

Không ưu tiên ngay: thêm thư viện chart, graph toàn kho hàng chục nghìn node, bot detector nhị phân, demographic inference, sentiment score duy nhất, gói năm/referral, mobile app, rewrite frontend hoặc fine-tune khi chưa có gold labels. Những việc đó có thể quay lại khi có nhu cầu và số đo cụ thể.

## 14. Hồ sơ mã nguồn và tài liệu dùng để tiếp tục

| Phần | Điểm bắt đầu đọc/sửa trong task kế tiếp |
|---|---|
| API/health/jobs/auth | [Program.cs](../../backend/src/TopProblem.Api/Program.cs), [BusinessAccess.cs](../../backend/src/TopProblem.Api/BusinessAccess.cs), [ProblemDbContext.cs](../../backend/src/TopProblem.Infrastructure/ProblemDbContext.cs) |
| Nguồn và import | [AutoCrawlBatch.cs](../../backend/src/TopProblem.Infrastructure/AutoCrawlBatch.cs), [CrawlUrlFile.cs](../../backend/src/TopProblem.Infrastructure/CrawlUrlFile.cs), [SourceCollector.cs](../../backend/src/TopProblem.Infrastructure/SourceCollector.cs), [SocialSearch.cs](../../backend/src/TopProblem.Infrastructure/SocialSearch.cs) |
| Native orchestrator | [LiveResearchEndpoints.cs](../../backend/src/TopProblem.Api/LiveResearchEndpoints.cs), [tools/native-search](../../tools/native-search) |
| Retrieval/semantic | [ResearchRetrieval.cs](../../backend/src/TopProblem.Infrastructure/ResearchRetrieval.cs), [LocalSemanticRetrieval.cs](../../backend/src/TopProblem.Infrastructure/LocalSemanticRetrieval.cs), [CorpusSemanticIndex.cs](../../backend/src/TopProblem.Infrastructure/CorpusSemanticIndex.cs), [tools/local-semantic](../../tools/local-semantic) |
| Chất lượng và tổng hợp | [CommentQuality.cs](../../backend/src/TopProblem.Core/CommentQuality.cs), [VietnameseText.cs](../../backend/src/TopProblem.Core/VietnameseText.cs), [ResearchAnswers.cs](../../backend/src/TopProblem.Infrastructure/ResearchAnswers.cs), [ResearchSynthesisProvider.cs](../../backend/src/TopProblem.Infrastructure/ResearchSynthesisProvider.cs) |
| Cache và follow | [ResearchReuse.cs](../../backend/src/TopProblem.Infrastructure/ResearchReuse.cs), [ResearchAnswerEndpoints.cs](../../backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs), [TopicFollowService.cs](../../backend/src/TopProblem.Api/TopicFollowService.cs) |
| Topic synthesis | [TopicSynthesisService.cs](../../backend/src/TopProblem.Api/TopicSynthesisService.cs), [TopicEvidenceSynthesis.cs](../../backend/src/TopProblem.Infrastructure/TopicEvidenceSynthesis.cs) |
| Giá/quota/email | [BusinessService.cs](../../backend/src/TopProblem.Api/BusinessService.cs), [CommercialService.cs](../../backend/src/TopProblem.Api/CommercialService.cs), [ProviderCallJournal.cs](../../backend/src/TopProblem.Api/ProviderCallJournal.cs), [NotificationService.cs](../../backend/src/TopProblem.Api/NotificationService.cs) |
| Đánh giá | [research-quality-evaluation](../research/research-quality-evaluation.vi.md), [source-annotation](../operations/source-annotation.vi.md), [source-agreement](../operations/source-agreement.vi.md), [paired-synthesis-evaluation](../research/paired-synthesis-evaluation.vi.md), [tools/research-evaluation](../../tools/research-evaluation) |
| Release | [Dockerfile](../../infra/docker/Dockerfile), [workflow](../../.github/workflows/quality-build.yml), [production-roadmap](production-roadmap.vi.md) |

Tài liệu cũ là lịch sử triển khai, có đoạn chưa đồng bộ: README còn mô tả batch/retention/auth cũ; roadmap có snapshot kho 3.507/3.516 dòng trước các cập nhật mới; tài liệu tổng hợp chủ đề từng ghi follow là phase sau trong khi follow đã có. Dùng báo cáo này làm điểm kiểm kê mới, sau đó cập nhật từng tài liệu chức năng khi thực hiện task liên quan. Không dùng số test hoặc số dữ liệu ở tài liệu cũ làm số hiện tại.

**Trạng thái bàn giao:** hoàn thành audit và plan; chưa thực hiện các thay đổi production trong backlog. Khi triển khai, phải chạy GitNexus impact trước sửa symbol, báo HIGH/CRITICAL, kiểm thử đúng phạm vi và `detect_changes` trước commit theo AGENTS.md.

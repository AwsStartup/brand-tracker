# BrandTracker — phân tích toàn project ngày 07/11/2026

Cập nhật KW-06: **725/725 .NET tests,0 skip**,18 JS và62 Python đạt; đã có API live opt-in snapshot hồ sơ/query vào worker, xem [QC hiện hành](brandtracker-brand-collection-qc-2026-11-07.vi.md). Các số641/13 dưới đây giữ lịch sử của đợt rebrand, không phải kết quả mới nhất toàn repo.

## Cập nhật sau khi tổ chức repo và thiết lập Mac M1

Đã tách `backend/`, `frontend/`, `infra/` và các nhóm tài liệu `product/architecture/operations/research/archive`. Project API liên kết asset từ `frontend/public`, phục vụ trực tiếp trong checkout và copy vào `wwwroot` khi publish. Không đổi namespace/assembly persisted. Cập nhật solution, CI, Dockerfile, đường dẫn tool/fixture/test và các liên kết tài liệu. EF tool manifest chuyển về `.config/dotnet-tools.json` đúng quy ước CLI.

Docker Desktop trên máy này đã chạy **SQL Server 2022 CU27-GDR Developer x64** qua giả lập và **API .NET ARM64**. SQL/API có healthcheck; migration đã áp dụng; volume SQL và Data Protection riêng. SQL chỉ mở loopback 14333, giao diện/API tại loopback 5188. Secret và admin bootstrap được sinh riêng trong file gitignored. Xem [hướng dẫn Mac](../operations/local-macos.vi.md).

Kết quả nghiệm thu mới nhất: **641/641 .NET tests đạt, 0 skipped**, gồm migration/SQL/API/quota và các guard chuyển scope; **13 JavaScript tests**, **62 evaluation-tool tests** và **7 comment-quality tool tests** đạt. Đã kiểm tra thực tế SQL/API/UI với đăng nhập, CSRF, seed tổng hợp, lưu/đọc tracker, từ chối mode cũ và giao diện mobile; không gọi AI hoặc crawler bên ngoài. Bảy browser smoke liên quan đến rebrand/scoping cũng đã được chạy với API fixture.

Test SQL đã giúp tìm và sửa lỗi static-web-assets manifest còn trỏ thư mục cũ, cùng cấu hình integration host được nạp quá muộn. `ApiTestFactory` đưa cấu hình DB test qua host configuration trước entry point và tắt local settings/job nền, giữ test cách ly DB phát triển. Đây là sửa hạ tầng test có kiểm chứng, không bỏ bớt assertions hoặc chuyển test SQL thành mock.

Dependency `System.Security.Cryptography.Pkcs` đã được pin lên **10.0.13**, bản vá được nêu trong [advisory của Microsoft](https://github.com/dotnet/runtime/security/advisories/GHSA-846f-f764-76mx). Restore/build/publish sau cập nhật không còn các cảnh báo NU1902/NU1903 đã thấy ở baseline. Docker build và publish API/frontend đã chạy thành công trên máy này. Những đoạn dưới ghi nhận tình trạng theo các bước khảo sát trước đó; số test skipped và cảnh báo cũ không còn là kết quả mới nhất.

Cập nhật cùng ngày: [CRM native và QC](brandtracker-native-crm-qc-2026-11-07.vi.md) mô tả phần đã triển khai sau đợt rebrand. [Quyết định thiết kế](../design/brandtracker-crm-design-research-2026-11-07.vi.md) giữ BrandTracker làm ứng dụng chính; Twenty là nguồn tham khảo/tích hợp tùy chọn.

## Kết luận kỹ thuật và sản phẩm

Project là một **modular monolith cho thu thập và nghiên cứu hội thoại**, đã có nền tảng phù hợp để làm BrandTracker: crawler đa nguồn, lưu ngữ cảnh, extraction, retrieval, tổng hợp có trích dẫn, quota/idempotency, lịch theo dõi và UI đọc bằng chứng. Phần lớn công việc nên là tập trung lại sản phẩm và kiểm chứng chất lượng, chưa cần viết lại bằng stack khác hoặc tách microservice.

Trước thay đổi, nhận diện lẫn nhiều tên và luồng chính chia giữa tìm startup, feedback doanh nghiệp và nghiên cứu bất kỳ. Phạm vi mới tập trung duy nhất vào **vấn đề của đối tượng thương hiệu và giải pháp đề xuất**. Đã chỉnh cả UI, kiểm tra đầu vào, prompt, lịch theo dõi và tài liệu; vẫn còn các khối hạ tầng tổng quát để đọc dữ liệu cũ và phục vụ vận hành.

CRM native đã bổ sung Brand, Case, Action, Evidence và Activity lưu SQL theo owner, revision/idempotency và điều kiện xác nhận kết quả. Đã có hồ sơ identity/alias và matcher rule-based để kiểm tra mẫu, xem [QC identity](brandtracker-brand-identity-qc-2026-11-07.vi.md); API live đã có opt-in [snapshot hồ sơ vào worker](brandtracker-brand-collection-api.v1.md); form UI và lịch theo dõi còn legacy. Chưa có entity resolution trên dữ liệu nguồn thực, tự liên kết phát hiện qua nhiều lần nghiên cứu, assignment nhiều thành viên, cách ly tenant toàn hệ thống hoặc benchmark đo độ đúng giải pháp. Những phần này là khoảng trống có thể ưu tiên sau, không phải tính năng được tạo ngầm trong đợt đổi scope.

## Phạm vi khảo sát và độ tin cậy

Khảo sát checkout `brand-tracker` tại commit gốc `df7d050`, nhánh `main`, ban đầu sạch, gồm 591 file được Git theo dõi: source C#/UI, cấu hình, migration, test, scripts, evaluation, tài liệu, third-party và các bản thiết kế. Đọc theo module và luồng quan trọng; không khẳng định đã kiểm chứng trực tiếp từng adapter trên mạng xã hội hay từng dòng mã bên thứ ba.

GitNexus được tạo lại tại checkout này bằng CLI 1.6.12 vì clone không có index. Index nền: 7.511 nodes, 24.577 edges, 241 clusters và 489 flows. Đây là ảnh chụp trước các chỉnh sửa. Analyzer báo giới hạn xử lý một số luồng và liên kết khác ngôn ngữ; các kết quả `UNKNOWN` đã được đối chiếu route, dependency injection, callback và job qua source. Không coi thiếu cạnh graph là không có ảnh hưởng.

Nguồn xác nhận chính là code, cấu hình và test của repo. Số test/live trong tài liệu tháng 10 là dữ liệu lịch sử; không dùng làm bằng chứng nghiệm thu bản BrandTracker.

## Kiến trúc và luồng dữ liệu

```mermaid
flowchart LR
    UI[UI HTML/CSS/JavaScript] --> API[ASP.NET Core API]
    API --> Scope[Kiểm tra đối tượng và hạn mức]
    Scope --> Jobs[Hangfire jobs]
    Jobs --> Sources[Adapter nguồn và native search]
    Sources --> SQL[(SQL Server)]
    API --> Retrieve[Lexical / vector / local semantic]
    SQL --> Retrieve
    Retrieve --> AI[Chọn hội thoại / tổng hợp / kiểm tra]
    AI --> Report[Vấn đề / bằng chứng / giải pháp đề xuất]
    Report --> SQL
    SQL --> UI
```

| Lớp | Thành phần tiêu biểu | Nhận xét |
|---|---|---|
| Domain/contracts | `Core/Models`, `Intelligence`, `ResearchAnswer`, `ResearchTopic`, `TopicFollow`, `Business` | Tách model khỏi transport tương đối rõ; phần lớn entity còn là model dữ liệu, không phải rich domain |
| Ingestion | `SourceCollector`, `ThreadCollector`, `CrawlBatch`, adapter nguồn, `NativeSourceSession` | Có budget, checkpoint, dedup, resume và trạng thái partial; độ phủ phụ thuộc nguồn |
| Storage | `ProblemDbContext`, migrations, `ContentStore`, `ContentRevisions`, `ContentPreservation` | SQL là nguồn chuẩn; cần giữ migration và kiểm chứng trên SQL thật |
| Intelligence | `AiProvider`, `ThreadIntelligence`, `EvidenceFirstExtraction`, `ExtractionReuse` | Có extraction theo schema và reuse; chất lượng ngữ nghĩa không được chứng minh bởi contract tests |
| Research | `ResearchPlanning`, `ResearchRetrieval`, `ResearchAnswers`, `ResearchSynthesisProvider`, `ResearchReuse` | Tách chọn hội thoại, tổng hợp và audit; giải pháp vẫn là giả thuyết do AI đề xuất |
| Tracking | `ResearchTopicService`, `TopicWatchService`, `TopicFollowService`, `LiveResearchJob` | Đủ cơ chế sổ nghiên cứu/lịch theo dõi để làm tracker ban đầu; chưa phải quản lý vòng đời issue |
| API/operations | `Program`, endpoints, business access, notification, recovery | Có account/Admin/CSRF và công cụ vận hành; cấu hình ảnh hưởng nhiều subsystem |
| UI | `wwwroot` với các file JS chức năng, D3, ECharts, GSAP | Không cần frontend build riêng; global state và file chức năng phụ thuộc thứ tự script cần được kiểm tra khi thay đổi |

Các tên trong bảng là tên file/class, nằm dưới `backend/src/TopProblem.*` vì hợp đồng tương thích. Tên sản phẩm là BrandTracker; solution và metadata đã đổi.

## Thu thập và dữ liệu

Repo có Reddit OAuth/Public JSON, Arctic Shift, YouTube, Hacker News và các adapter Facebook/Threads/TikTok. Native search chạy qua script Playwright hoặc API phù hợp nguồn; một số nền tảng dùng session file trên server. Không thể suy ra nguồn đang hoạt động chỉ từ `Enabled=true` hoặc adapter tồn tại.

Điểm tốt: giữ ID theo nguồn, post/comment/reply, parent và permalink; checkpoint theo trang; lưu budget và pending; bảo toàn nội dung khi refresh; lưu lịch sử tương tác và phân biệt dữ liệu thiếu. Nội dung gốc được giữ để đọc lại bằng chứng thay vì chỉ giữ summary.

Các giới hạn cần hiểu đúng:

- `Complete` hoàn thành frontier trong phạm vi nguồn/budget; không chứng nhận đã thu hết mọi bình luận.
- Snapshot tương tác không đo số khách hàng hoặc mức độ phổ biến của vấn đề trong dân số.
- Auto-expire nội dung mặc định tắt, metric retention mặc định 0; cần kế hoạch dung lượng và chính sách vận hành theo dữ liệu thực tế.
- Chưa có `BrandId` ở mọi bản ghi, kho raw dùng chung. `focus` đang là text, được đưa vào truy vấn trực tiếp và prompt; chưa phải entity resolution có độ chính xác đo được.
- URL người vận hành bổ sung có thể không liên quan thương hiệu. UI và báo cáo cần giữ phạm vi, dữ liệu nguồn và quyền kiểm tra của người dùng.
- Lịch thu thập quản trị kiểu listing/topic tổng quát vẫn còn để vận hành và tương thích; phải rà soát lịch cũ khi chuyển sản phẩm.

Tài liệu liên quan: [schema](sql-schema.vi.md), [bảo toàn dữ liệu](../archive/missing-crawled-posts-audit.vi.md), [refresh](../operations/thread-refresh.vi.md), [nguồn và phiên](../operations/facebook-threads-tiktok-operations.vi.md).

## Phân tích vấn đề và giải pháp

`ThreadIntelligence` và extraction theo bằng chứng phục vụ phân loại nội dung; pipeline research đọc hội thoại gốc để trả lời câu hỏi. Retrieval kết hợp lexical/vector, tùy chọn local semantic/persistent corpus index. Vector SQL là float32 với exact scan có giới hạn, không mặc định là ANN.

Research hiện là phân tích mẫu giới hạn: catalog giới hạn 24 ứng viên và model chọn tối đa 4 hội thoại; sampling bình luận, ngữ cảnh nhánh và budget ký tự có thể cắt mất phần thảo luận. Code giữ coverage, truncation, branch status, data gaps và retrieval trace để giải thích điều đó. Không có cơ sở suy rộng thành thị phần, tỷ lệ khách hàng, quan hệ nhân quả hay mức độ khủng hoảng toàn thị trường.

Điểm mạnh là model chọn quote ID từ các đoạn gốc, validator kiểm tra trích dẫn và có bước model review riêng. Parent context và phản chứng được giữ để tránh biến reply ngắn thành xác nhận. Đầu vào nguồn được coi là dữ liệu không đáng tin để hạn chế prompt injection. Tuy vậy, trích dẫn đúng văn bản vẫn có thể bị diễn giải sai; bước verify của model không thay thế người đánh giá.

Với BrandTracker, prompt mới giới hạn đúng đối tượng thương hiệu, giữ lời khen/phản biện, phân biệt tên trùng và chỉ đề xuất cải thiện dựa trên vấn đề được nêu. Hợp đồng kết quả hiện có đủ chỗ cho giải pháp đề xuất (`hypothesis`) và bước kiểm chứng (`validationStep`). Luồng CRM mới lưu hành động và kết quả người dùng xác nhận; chưa có người nhận việc nhiều thành viên, SLA hoặc đo outcome tự động. Không nên gắn nhãn “đã giải quyết” chỉ vì AI viết ra giải pháp.

Đợt đổi prompt có đổi `ResearchAnswers.Version`; reuse key hiện có chứa version này nên lượt mới không lấy kết quả tổng hợp theo prompt cũ. Lịch sử cũ vẫn đọc được như kết quả ở thời điểm tạo.

## Theo dõi, quota và tác vụ nền

`ResearchAnswerService` kiểm tra plan trước khi kiểm tra AI và reserve quota. Receipt theo owner/request key, transaction, application lock SQL và fingerprint dữ liệu giúp tránh chạy/trừ lượt lặp. `TopicFollowService` có kiểm tra revision chủ đề/bản nháp, nguồn, ngân sách cuốn chiếu và quota trước khi tạo chu kỳ. Các thao tác này phải được kiểm tra trên SQL Server thật; test offline không chạy được `sp_getapplock`.

Sau thay đổi, chủ đề không thuộc `feedback` hoặc thiếu focus không thể bật theo dõi. Tick sẽ đặt `ScopeChanged`, dừng chủ đề cũ không hợp lệ trước khi tạo usage mới. Live job đã queued nhưng thiếu focus bị hủy và hoàn lượt thu thập. Không đổi kiểu/assembly job, lịch sử hoặc dữ liệu của người dùng. Job đang chạy tại thời điểm triển khai và schedule quản trị không bị tự động xóa hàng loạt.

## Nhận diện và trải nghiệm

Trước đây tên sản phẩm, metadata, email, tải file và prompt lẫn nhiều nhận diện; màn hình chính ưu tiên nghiên cứu rộng. Đã đổi tên hiển thị thành BrandTracker, logo chữ B, mô tả sản phẩm, ví dụ, thư email, download names, build metadata, image Docker và solution.

Form nghiên cứu, tạo tracker và tổng hợp một bài có tên đối tượng cụ thể; bỏ lựa chọn startup. Giải pháp được ghi rõ là đề xuất cần kiểm chứng. Dữ liệu cũ được đọc như lịch sử, có nhãn chủ đề cũ; chưa có dashboard riêng theo danh tính Brand/Alias. Graph, community grouping và thư viện vẫn là công cụ hỗ trợ đọc bằng chứng, không phải mục tiêu sản phẩm độc lập.

Các prototype/PNG trong `ui-new` và `ui-2` là tư liệu lịch sử. Việc đổi tên thư mục/HTML không chứng nhận hình ảnh PNG đã được thiết kế lại. Giao diện chạy thực tế nằm trong `frontend/public`.

## Tài khoản, vận hành và phát hành

Code có cookie HttpOnly/SameSite, chính sách Secure theo môi trường, kiểm tra security stamp, password hashing, rate limit tài khoản, lockout, CSRF và phân quyền Member/Admin theo route. Email có Data Protection purpose và dispatch lease; không đổi các identity mã hóa trong đợt rebrand.

Kho hội thoại không cách ly tenant đầy đủ dù topic, history và receipt có owner; không nên mô tả pilot như SaaS có dữ liệu riêng cho từng khách hàng. Khối SePay/subscriptions/discounts vẫn có trong code nhưng checkout mặc định đóng; không thuộc phạm vi phát triển thêm.

Dockerfile có restore/publish/healthcheck, Compose chạy SQL → migration → API. Một tiến trình host API đồng thời chạy các Hangfire server; có thể tách worker khi tải thực tế đòi hỏi, chưa cần tách ngay. Readiness SQL và semantic health là hai khả năng khác nhau. Chưa kiểm chứng container/staging trong đợt này.

Restore/test đã phát hiện `NU1902`/`NU1903` trên dependency bắc cầu `System.Security.Cryptography.Pkcs` 9.0.4/10.0.0 trong dependency graph hiện tại. Đây là cảnh báo NuGet thực tế, không phải kết quả kiểm thử tấn công. Cần có đợt cập nhật dependency và kiểm tra hồi quy trước phát hành; đợt đổi nhận diện không tự thay version package.

## Thay đổi đã thực hiện và ảnh hưởng

| Thay đổi | Tác dụng | Điểm cần chú ý |
|---|---|---|
| BrandTracker trên UI/docs/email/download/build | Một tên sản phẩm và định vị thống nhất | Tên persisted và namespace giữ tương thích |
| `BrandTracker.slnx`, cấu hình connection mới có fallback | Entry point rõ ràng; nâng cấp được DB cũ | Compose phải đặt tên DB cũ nếu muốn dùng dữ liệu cũ |
| Chỉ tạo `feedback`, focus bắt buộc | Bỏ nhánh startup/general ở yêu cầu mới | Client cũ gửi mode đã bỏ phải cập nhật |
| Query chứa tên đối tượng và prompt theo brand | Thu hẹp collection/answer theo đối tượng | Chưa bảo đảm đúng entity bằng thuật toán riêng |
| Giải pháp đề xuất và bước kiểm chứng | Đầu ra phục vụ cải thiện thương hiệu | Không cam kết hiệu quả hoặc tự thực thi |
| Guard cho follow/live job cũ và đổi cache version | Không tạo vòng theo dõi sai scope, tránh reuse prompt cũ | Rà soát riêng lịch thu thập quản trị khi triển khai |
| Tài liệu ưu tiên và banner lịch sử | Roadmap cũ không còn điều khiển scope | Các bản benchmark cũ không trở thành nghiệm thu mới |

Impact analysis của `ResearchPlanning.Plan`: HIGH, 4 callers trực tiếp, 7 symbols trong 3 tầng, ảnh hưởng plan/answer/reuse và topic synthesis. UI edit tracker cũng được graph đánh HIGH do nhiều entry point. Phạm vi thay đổi được kiểm tra bằng build, test và diff; không đổi SQL schema, kiểu job, mật khẩu hay payload đã mã hóa.

## Kiểm chứng đợt này

- Baseline trước sửa: **358 .NET tests đạt, 254 SQL tests skipped, tổng 612**.
- Kết quả sau thay đổi: **369 .NET tests đạt, 256 SQL tests skipped, tổng 625**. Có 11 ca offline mới về scope và 2 ca SQL mới về dừng/hoàn lượt cho tác vụ cũ; hai ca SQL mới chưa được thực thi trong môi trường này.
- **13 JavaScript unit tests** và **62 Python evaluation-tool tests** đạt. Đây là kiểm tra hợp đồng/code, không phải benchmark chất lượng model.
- Browser smoke tự phục vụ static UI với API mô phỏng đã đạt: nhận diện/logo, focus bắt buộc, ví dụ cá nhân, request `feedback`, form tracker chỉ có mode mới, form tổng hợp một bài có đối tượng, không phát sinh paid writes, desktop/mobile và sáng/tối. Đã xem ảnh render; ảnh ở `artifacts/ui-check/brandtracker` (gitignored).
- Release build và publish API thành công; kiểm tra asset BrandTracker và loại `appsettings.Local.json` khỏi gói publish. `docker compose config --quiet` hợp lệ với giá trị mô phỏng; chưa build/chạy container SQL/API.
- JSON/XML cấu hình hợp lệ; không có link Markdown nội bộ hỏng trong README/docs; `git diff --check` không có lỗi whitespace. Script smoke có thêm tham số thương hiệu, chưa chạy live; môi trường không có PowerShell để thực thi script.
- GitNexus `detect-changes` với index nền báo mức CRITICAL do diff rộng qua nhiều module, UI và tài liệu; đây là chỉ báo phạm vi, không phải xác nhận có lỗi. Đã rà diff và kiểm chứng các luồng bị sửa. Index source được làm mới sau đợt thay đổi; graph không chứng minh được đầy đủ các callback/dynamic calls.
- Không gọi AI trả phí, không crawl dữ liệu thật, không gửi email, không tạo thanh toán hoặc sửa database production.

## Ưu tiên sau đợt thu hẹp scope

| Ưu tiên | Công việc | Tiêu chí ra quyết định |
|---|---|---|
| P0 trước phát hành | Chạy SQL integration/migration/job/quota trên DB tách biệt; xử lý cảnh báo dependency | Không mất dữ liệu, không trừ lượt lặp, không còn cảnh báo chưa xử lý trong bản phát hành |
| P1 sản phẩm | Bộ mẫu thương hiệu tiếng Việt: tên trùng, tên sản phẩm, công ty mẹ/con, cá nhân, sarcasm và phản chứng | Đo sai đối tượng, thiếu bằng chứng, suy luận quá mức và tính thực thi giải pháp bằng review độc lập |
| P1 vận hành | Rà soát nguồn/session/coverage và các lịch quản trị cũ | Đối tượng và trạng thái nguồn rõ; budget và lỗi truy cập được quan sát |
| P2 khi pilot chứng minh nhu cầu | Brand/Alias, liên kết nội dung được xác nhận, issue key và trạng thái giải pháp | Có người dùng cần theo dõi cùng vấn đề qua nhiều lần nghiên cứu |
| P2 theo tải | Hạn chế global state UI, tách service khỏi file endpoints; ANN hoặc tách worker | Có số liệu latency/dung lượng/throughput và regression tests cho thay đổi |

Tài liệu điều hành scope: [phạm vi sản phẩm](../product/brandtracker-product-scope.vi.md). Cách nâng cấp an toàn: [hướng dẫn đổi nhận diện](../operations/brandtracker-rename-migration.vi.md).

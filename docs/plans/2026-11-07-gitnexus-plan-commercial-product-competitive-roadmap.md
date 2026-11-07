# BrandTracker — kế hoạch sản phẩm thương mại và đối chiếu đối thủ

> Yêu cầu — hệ thống lại chức năng user/admin, nghiên cứu vnSocial, Brandwatch, Sprinklr, Meltwater, Talkwalker, Sprout Social và chọn khả năng để tích hợp vào BrandTracker.
> Ngày khảo sát 07/11/2026. Baseline mã nguồn `361c2e08fb3f639e9998e46155d0b9af46fde1af`. GitNexus được refresh bằng `analyze --force --index-only --pdg` trong phiên này.
> Evidence provenance schema 2, dirty digest `0a9c85780067d9afcd0764f307b60891e3cee927ee11eaeb5ec7826d10fd82cd`, 26 cited paths. Snapshot chỉ loại trừ đúng đường dẫn kế hoạch sinh tự động.
> Đây là kế hoạch triển khai. Các năng lực đề xuất, gói và mốc thời gian dưới đây cần đi qua tiêu chí nghiệm thu tương ứng.

## 1. Mục tiêu

[inferred] BrandTracker giúp doanh nghiệp phát hiện đúng phản hồi về thương hiệu, hiểu điều gì đang được khen/chê, quyết định việc cần làm và theo dõi kết quả xử lý. Một màn hình có nhiều biểu đồ chỉ tạo giá trị khi người dùng truy ngược được về hội thoại và chuyển phát hiện thành hành động.

[inferred] Định vị thương mại đề xuất là **nền tảng lắng nghe phản hồi và xử lý vấn đề thương hiệu cho doanh nghiệp B2C Việt Nam**, với onboarding được hỗ trợ trong pilot. Khách hàng đầu tiên là đội marketing, chăm sóc khách hàng hoặc quản lý vận hành của bán lẻ, F&B và dịch vụ.

[verified] Pilot đã thống nhất nguồn Facebook, TikTok, YouTube và dữ liệu công khai, chưa kết nối tài khoản doanh nghiệp. Luồng CRM native có ownership theo tài khoản. Các điều kiện này được ghi tại `docs/product/brandtracker-product-scope.vi.md` và `docs/architecture/brandtracker-crm-api.v1.md`. Yêu cầu thương mại hóa mới mở thêm kế hoạch workspace, billing, cấu hình quản trị và triển khai AWS.

[inferred] Giá trị bán cho khách hàng cần thể hiện qua bốn đầu ra.

| Đầu ra | Câu hỏi khách hàng được giải quyết | Bằng chứng thành công |
| --- | --- | --- |
| Hộp phản hồi đúng thương hiệu | Khách hàng đang nói gì về mình? | Danh sách có ngữ cảnh, lý do khớp thương hiệu và bộ lọc đã lưu |
| Vấn đề và điểm mạnh theo khía cạnh | Điều gì cần sửa hoặc tiếp tục phát huy? | Nhóm phản hồi có trích dẫn và phần còn chưa rõ |
| Tín hiệu cần chú ý | Hôm nay có việc gì đáng kiểm tra? | Cảnh báo có nguyên nhân, cửa sổ so sánh và bằng chứng |
| Công việc và báo cáo kết quả | Ai làm gì tiếp theo và đã xử lý đến đâu? | Case có người phụ trách, hành động, hạn xử lý và ghi nhận kết quả |

[assumed] Mục tiêu pilot là 3–5 doanh nghiệp có người phụ trách thật. Chọn một ngành hẹp trước để đo chất lượng tiếng Việt, nguồn dữ liệu và mức sẵn sàng trả tiền. AWS, FPT Software và FPT University tiếp tục là bộ kiểm chứng nhận diện đã được người dùng chọn, tách khỏi dữ liệu khách hàng pilot.

## 2. Hiện trạng đã xác minh

### 2.1 Năng lực có thể tái sử dụng

| Phân hệ | Hiện trạng tại baseline | Khoảng trống thương mại |
| --- | --- | --- |
| Tài khoản | [verified] Cookie, CSRF, security stamp, khóa tài khoản và Member/Admin tại `BusinessAccess.cs:24` | Workspace/membership, quyền theo nghiệp vụ, MFA cho operator và kiểm soát hỗ trợ khách hàng |
| CRM | [verified] `CrmService.cs:15` lọc theo UserId. Brand, case, hành động, bằng chứng, revision và kết quả xử lý đã có | Liên kết tự nhiên với feedback/insight, người phụ trách nhiều thành viên, nhắc việc và đo outcome |
| Nhận diện thương hiệu | [verified] `BrandIdentityService.cs:74` xem trước nhiều truy vấn từ hồ sơ | Form thu thập chưa dùng hồ sơ làm đường chính, thiếu vận hành nhiều query/nguồn |
| Snapshot thu thập | [verified] `BrandCollectionSnapshots.cs:38` chọn một query/source và `Capture:52` chụp owner/revision/hash | Snapshot nhiều query, attribution, dedupe và liên kết monitor xuyên toàn pipeline |
| Theo dõi định kỳ | [verified] `TopicFollowService.cs:116` kiểm tra account, revision, nguồn, budget và quota | Tick vẫn tạo request bằng Focus/SearchQuery tại dòng 140, cần hội tụ vào BrandId và snapshot |
| Nghiên cứu có bằng chứng | [verified] `ResearchAnswerService.Answer:82` có scope, reuse, request key, transaction, quota và hoàn lượt lỗi | Phân tích khen/chê có cấu trúc, phê duyệt insight và đánh giá tiếng Việt theo tập kiểm chứng |
| Dữ liệu hội thoại | [verified] `ProblemDbContext.cs:105` dùng bộ lọc nguồn public | Cổng quyền nội dung xuyên search, thread, graph, export và job cần workspace/grant cụ thể |
| Adapter YouTube | [verified] `YouTubeClient.cs:22` đọc watch HTML, dòng 48 dùng youtubei | Cần xác minh đường truy cập có tài liệu/quyền thương mại và cơ chế quota trước khi bán |
| AI | [verified] `AiProvider.cs:8` có OpenAI/Gemini, model/revision, giới hạn context/token/timeout | Provider registry, secret reference, routing theo tác vụ, ngân sách và publish cấu hình có phiên bản |
| Cấu hình | [verified] `Program.cs:31` đọc Sources/Intelligence/Business khi khởi động | Admin hiện chưa có control plane cấu hình runtime được áp dụng đồng nhất tới worker |
| Thanh toán | [verified] `BusinessService.Receive:73` xử lý webhook idempotent và đối soát trong transaction | SKU/entitlement theo workspace, nhiều meter, lịch sử điều khoản, trải nghiệm nâng cấp và tổng phí rõ |
| Admin UI | [verified] Đã có 10 trang độc lập trong `workspace-routes.js` và `minia-admin.js` | Cần trang cấu hình nguồn, AI, pipeline, chất lượng dữ liệu và hệ thống |
| Triển khai | [verified] Dockerfile, Compose, healthcheck và CI build có sẵn | IaC AWS, môi trường staging, SQL gate CI, restore drill và nghiệm thu vận hành |

[verified] `frontend/public/live-research.js:98` gửi focus, searchQuery và seedUrls. Kết nối hồ sơ nhận diện đã duyệt với giao diện thu thập là công việc còn cần thực hiện. Trang xem trước query hiện tại có thể trả nhiều ứng viên, còn execution snapshot đang chạy một query/source.

[verified] Nghiệm thu local gần nhất được ghi trong `docs/architecture/brandtracker-minia-admin-qc-2026-11-07.vi.md`, gồm 727 kiểm thử .NET có SQL và 0 skip, 19 kiểm thử JavaScript, 62 kiểm thử Python, 132 trạng thái UI và kiểm tra 10 URL admin. Đây là bằng chứng chạy local. Chất lượng dữ liệu live, chất lượng model và staging AWS có gate nghiệm thu riêng.

### 2.2 Các điểm cần giải quyết trước khi mở bán rộng

1. [inferred] Chốt quyền truy cập, lưu, phân tích AI, tổng hợp và xuất dữ liệu cho từng nguồn.
2. [verified] Phạm vi visibility của kho hội thoại hiện rộng hơn ownership của CRM. [inferred] Tenant/grant cần được áp dụng tới mọi đường đọc trước khi nhận dữ liệu nhiều doanh nghiệp.
3. [inferred] Vòng brand → feedback → phát hiện → case → hành động → kết quả cần hoàn chỉnh trong giao diện user.
4. [inferred] Cấu hình và quota cần kiểm soát được chi phí thật khi chạy nhiều worker.
5. [inferred] Cần kiểm chứng khả năng khôi phục, hỗ trợ khách hàng và thu tiền thành công xuyên toàn luồng.

## 3. Kiến trúc sản phẩm và ranh giới

### 3.1 Các khối nghiệp vụ

[inferred] Dùng modular monolith .NET và SQL Server hiện có, chia trách nhiệm rõ để có thể tách worker khi triển khai.

| Khối | Trách nhiệm | Dữ liệu chính |
| --- | --- | --- |
| Identity & Access | Account, workspace, membership và quyền | User, Workspace, Membership, Permission, AccessAudit |
| Brand Intelligence | Định danh brand, alias và query | Brand, IdentityProfile, IdentityVersion, QueryPlan |
| Acquisition | Discovery, crawl, backfill, refresh | Monitor, MonitorVersion, Run, QueryObservation, Cursor, Budget |
| Evidence Store | Chuẩn hóa, version và quyền nội dung | Content, ContentRevision, CollectionItem, ContentGrant, Tombstone |
| Feedback & Analysis | Nhãn nghiệp vụ và insight có bằng chứng | FeedbackAnnotation, Aspect, AnalysisRun, Insight, ReviewDecision |
| Signals & Actions | Cảnh báo, case, hành động và kết quả | Signal, AlertEpisode, Case, Action, OutcomeObservation |
| Commercial | SKU, đơn, quyền mua và usage | PlanVersion, OrderSnapshot, Entitlement, UsageLedger |
| Platform Control | Cấu hình và vận hành | ConfigRevision, SecretReference, ProviderRoute, SourceCapability, Audit |

Tên entity mới trong bảng là thiết kế đề xuất. Các entity hiện có được mở rộng theo migration cộng thêm và các hợp đồng cũ cần bộ đọc tương thích.

### 3.2 Quyền dữ liệu theo workspace

[inferred] Tách hai trục quyền.

- Vai trò trong doanh nghiệp gồm Owner, Analyst, Responder và Viewer.
- Vai trò vận hành nền tảng gồm PlatformAdmin, DataOps, AIOps, BillingOps và Support. Các quyền nhạy cảm có audit và phạm vi cụ thể.

| Hành động | Owner | Analyst | Responder | Viewer | Operator nền tảng |
| --- | --- | --- | --- | --- | --- |
| Quản lý brand/monitor trong workspace | Có | Có theo quyền | Xem | Xem | Qua grant hỗ trợ có hạn |
| Duyệt alias/query | Có | Có theo quyền | Đề xuất | Xem | Chính sách hệ thống và hỗ trợ được cấp |
| Đọc feedback được cấp | Có | Có | Có | Có | Metadata vận hành mặc định |
| Chạy AI trong hạn mức | Có | Có | Theo quyền | Xem kết quả | Test trên fixture hoặc phạm vi được cấp |
| Duyệt insight | Có | Có | Đề xuất | Xem | Theo grant hỗ trợ |
| Tạo/sửa case và action | Có | Có | Có | Xem | Theo grant hỗ trợ |
| Quản lý thành viên và gói mua | Có | Theo quyền billing | Xem hạn mức cần thiết | Xem hạn mức cần thiết | BillingOps theo nghiệp vụ |
| Sửa provider/secret/policy global | Theo vai trò nền tảng riêng | Theo vai trò nền tảng riêng | Theo vai trò nền tảng riêng | Theo vai trò nền tảng riêng | PlatformAdmin/AIOps/DataOps theo policy |

[verified] Ownership CRM hiện được ràng buộc theo UserId. [inferred] Migration tạo workspace mặc định cho từng owner hiện có, backfill bảng con và kiểm tra composite FK. Nội dung legacy dùng chung cần một chính sách grant được duyệt, với vùng chờ phân loại cho dữ liệu chưa xác định quyền. Admin toàn hệ thống có quyền quản lý hạ tầng và metadata, còn việc đọc dữ liệu riêng tuân theo membership hoặc grant hỗ trợ có thời hạn.

[inferred] Canonical content có thể dùng chung về mặt lưu trữ khi quyền nguồn cho phép. Mỗi lần nội dung được đưa vào một workspace phải có CollectionItem và ContentGrant. Search, vector retrieval, cache, graph, export, report và background job đều kiểm tra quyền phía server.

### 3.3 Luồng giá trị đích

```mermaid
flowchart LR
  A[Hồ sơ brand đã duyệt] --> B[Monitor và snapshot query]
  B --> C[Thu thập trong phạm vi được phép]
  C --> D[Feedback có ngữ cảnh và quyền truy cập]
  D --> E[Phân tích khía cạnh và phát hiện]
  E --> F[Người phụ trách duyệt]
  F --> G[Case và hành động]
  G --> H[Ghi nhận kết quả và báo cáo]
  H --> B
```

### 3.4 Điều kiện truy cập nguồn

Khảo sát tài liệu chính thức được thực hiện ngày 07/11/2026. Quyền sử dụng cần kiểm tra trên app/hợp đồng và use case cụ thể trước khi bật connector cho khách hàng.

| Nguồn | Điều đã kiểm tra | Gate đưa vào gói trả phí |
| --- | --- | --- |
| YouTube | Có API commentThreads/comments và truy vấn tìm kiếm. Tài liệu search hiện mô tả quota bucket riêng. Điều khoản có quy định về API được phép, tổng hợp và lưu/refresh dữ liệu | Xác minh use case phân tích phản hồi, lưu trữ, AI, tổng hợp và export; triển khai adapter được phê duyệt; cấu hình quota theo project. [API](https://developers.google.com/youtube/v3/docs/commentThreads/list), [Search](https://developers.google.com/youtube/v3/docs/search/list), [Chính sách](https://developers.google.com/youtube/terms/developer-policies) |
| TikTok | Research Tools đặt điều kiện nghiên cứu phi thương mại cho các tổ chức đủ điều kiện | Đường truy cập và quyền sử dụng thương mại cần được xác nhận qua chương trình/đối tác phù hợp với loại dữ liệu cần đọc. [Research Tools](https://developers.tiktok.com/products/research-api/) |
| Facebook | Meta có các công cụ thư viện dữ liệu cho nghiên cứu và các quyền/API theo use case | Xác nhận phạm vi Pages/posts/comments, đối tượng được cấp quyền, retention và quyền xử lý; hiển thị capability thực tế theo connector. [Meta](https://about.fb.com/news/2023/11/new-tools-to-support-independent-research/) |
| Dữ liệu nhập | Khách hàng hoặc đối tác cung cấp tập dữ liệu với nguồn gốc và quyền sử dụng xác định | Kiểm tra phạm vi, schema, nguồn, quyền workspace, hạn lưu và việc chuyển nội dung cho AI |

[inferred] Bật các cờ capability riêng cho discovery, đọc bài, comment, reply, refresh, backfill, media, phân tích AI và export. Một nguồn có thể đọc được URL đã biết trong khi discovery còn hạn chế. Chỉ hiển thị tỷ lệ coverage khi có denominator cùng đơn vị, cùng cửa sổ và đáng tin cậy; còn lại hiển thị số quan sát, cursor/reply còn chờ và phạm vi chưa xác định. UI trình bày rõ trạng thái hỗ trợ, lý do giới hạn và lần kiểm tra gần nhất.

## 4. Kết quả GitNexus và kiểm tra nguồn

### 4.1 Các điểm vào chính

| Symbol đã kiểm tra | Tool và kết quả | Hệ quả triển khai |
| --- | --- | --- |
| `BusinessAccess.Invoke` | [graph] context và impact depth 1 có một dependent trực tiếp là `Program.cs`, risk LOW | [inferred] Workspace guard được nối vào request pipeline và kiểm tra lại toàn bộ route user/admin |
| `BrandCollectionSnapshots.Capture` | [graph] dependent trực tiếp là `LiveResearchService.Submit` | [inferred] Query snapshot v2 phải cùng transaction tạo run và reserve usage |
| `ResearchAnswerService.Answer` | [graph] callers trực tiếp gồm `MapResearchAnswerEndpoints` và `TopicSynthesisService.Run` | [inferred] Quota, cache và cấu hình AI được kiểm tra từ cả phân tích trực tiếp lẫn tổng hợp theo dõi |
| `BusinessService.Receive` | [graph] dependent runtime trực tiếp là `MapBusinessEndpoints`, risk LOW | [inferred] Thêm meter/entitlement giữ idempotency kích hoạt đơn và bộ kiểm tra đối soát |
| `TopicFollowService.Tick` | [graph] impact không có caller runtime được resolve | [verified] `TopicFollowJob.cs` gọi qua DI. [inferred] Scheduler, re-enqueue và settle cần được nghiệm thu bằng job thật |

[verified] Nhóm module trong index gồm Public, TopProblem.Api, Infrastructure, Core và Tests. Query theo brand/collection/feedback dẫn tới CrmEndpoints/CrmService; query về commercial dẫn tới BusinessService, ResearchAnswerService và bộ snapshot tests.

[verified] Graph được làm mới tại HEAD của kế hoạch bằng CLI 1.6.12 có identity khớp metadata. Query PDG bằng UID ban đầu được tool hiểu thành tên file và trả rỗng. Các kết quả rỗng đó đã được thay bằng truy vấn anchor đường dẫn file có CDG/flows hợp lệ.

### 4.2 Ràng buộc cho người triển khai

- [inferred] Giữ các tên persisted `TopProblem.*`, purpose Data Protection, kiểu Hangfire job, receipt key và reader của snapshot cũ.
- [inferred] Mọi quyết định entitlement/quota nằm ở server và được dùng chung bởi API, scheduler, import và thao tác retry.
- [inferred] Đánh giá impact lại ngay trước mỗi lô code vì quá trình thêm workspace sẽ có phạm vi rộng hơn các phương thức đơn lẻ đang được index.
- [inferred] Tái sử dụng reader, revision, quote/evidence, case/action và payment ledger hiện có. Các khả năng mới được ghép theo domain đã mô tả.

## 5. Ràng buộc ở mức câu lệnh

### 5.1 Request access

[graph] PDG file `BusinessAccess.cs` trả 12/23 cạnh trong slice đã đọc, gồm điều kiện ở dòng 36 đưa user về null, guard 401 tại dòng 40, guard 403 tại dòng 41 và CSRF tại dòng 45. [verified] Source dòng 24–49 xác nhận thứ tự xử lý identity, route access, CSRF và scope DB.

[inferred] Workspace resolution cần được áp dụng sau xác nhận account và trước đọc dữ liệu nghiệp vụ. Account bị khóa, stamp cũ, membership bị thu hồi hoặc grant hết hạn phải dừng request và job trong phạm vi liên quan. CSRF tiếp tục bảo vệ mutation dù client đã có route riêng.

### 5.2 Answer, cache và quota

[graph] Slice controls của `ResearchAnswerEndpoints.cs` có 80/89 cạnh, được lọc theo `functionLine=82`. Flow `owner` xác nhận định nghĩa ở dòng 90 được dùng tại resource lock dòng 97, cache receipt dòng 126 và run mới dòng 139. Đây là slice có giới hạn, cần kết hợp source để đánh giá toàn hàm.

[verified] Source `Answer:82` kiểm tra scope và AI readiness trước reservation. Transaction dùng `sp_getapplock`, request key và fingerprint; quota được reserve trước khi thực thi provider ở dòng 157. Nhánh lỗi cập nhật run và hoàn usage.

[inferred] Workspace, query snapshot, prompt/model/config revision và visibility phải tham gia cache key mới. Legacy receipt được đọc bằng reader cũ. Usage ledger phải tách quyền lợi khách hàng khỏi ngân sách chi phí provider vì lỗi HTTP/timeout vẫn có thể phát sinh chi phí bên provider.

### 5.3 Snapshot và scheduler

[verified] `Capture:52` kiểm tra owner, revision hiện hành, historical definition và hash. `Tick:116` khóa usage, kiểm tra scope/budget và tạo run/cycle cùng transaction. `SourceHttp.cs:20` có pacing singleton theo host.

[inferred] Monitor v2 chụp identity/query/capability/config version cho từng run. Thay đổi cấu hình áp dụng cho run mới. Khi chạy nhiều worker, giới hạn nguồn/provider cần một cơ chế cấp ngân sách dùng chung để tính tổng tải giữa các task.

## 6. Thiết kế sản phẩm được chọn

### 6.1 Phương pháp khảo sát đối thủ

Khảo sát gồm trang sản phẩm/tài liệu chính thức và mẫu review công khai. Chức năng được phân biệt theo sản phẩm hoặc module cụ thể, vì listening, inbox, care, publishing và analytics có thể thuộc các gói khác nhau.

Review công khai tạo ra tín hiệu định tính. Các mẫu có thể do nhà bán mời, được khuyến khích hoặc đã cũ. Mức độ ưa thích của khách hàng Việt Nam cần được kiểm chứng với người dùng pilot và dữ liệu sử dụng của BrandTracker. Các lựa chọn ưu tiên dưới đây là quyết định sản phẩm dựa trên bằng chứng và mức phù hợp với repo.

### 6.2 Sáu sản phẩm được đối chiếu

| Sản phẩm | Năng lực nhà cung cấp công bố | Khả năng phù hợp để áp dụng |
| --- | --- | --- |
| vnSocial | Thu thập đa nguồn, NLP tiếng Việt, phân tích sắc thái, xu hướng từ khóa, cảnh báo, báo cáo và hỏi đáp theo dữ liệu | Từ điển nghiệp vụ tiếng Việt, dashboard theo chủ đề, digest và cảnh báo gắn với vấn đề brand. [Trang tính năng](https://vnptai.io/vnsocial/vi/feature) |
| Brandwatch Consumer Research | Query/segmentation, phân tích hội thoại, AI Iris, phát hiện thay đổi và dashboard. Công bố mới có Query Writer, Query Health, Query Fixer | Query builder có xem trước, kiểm tra truy vấn, rule include/exclude và AI gợi ý cần duyệt. [Consumer Research](https://www.brandwatch.com/products/consumer-research/), [Cập nhật AI](https://www.brandwatch.com/blog/ai-updates-7-new-ways-brandwatch-is-making-our-customers-lives-easier/) |
| Sprinklr | Consumer Intelligence/listening, phân loại sentiment/urgency, visual monitoring và social care workflow; tài liệu alert có điều kiện topic/theme | Cảnh báo theo brand × khía cạnh, phân công case, hàng đợi xử lý và quy trình có audit. [Monitoring](https://www.sprinklr.com/products/consumer-intelligence/social-media-monitoring-tool/), [Smart Alerts](https://www.sprinklr.com/help/articles/listening-smart-alerts/smart-alerts-capabilities-within-listening/645e6d1d0104980882a5b698) |
| Meltwater | Media monitoring, social listening, consumer insights, AI hỗ trợ phân tích, reporting, export và API/integration | Báo cáo quản trị có bằng chứng, saved search, digest và tích hợp dữ liệu sau khi quyền nguồn được xác minh. [Danh mục](https://www.meltwater.com/en/products), [Social listening](https://www.meltwater.com/en/capabilities/social-listening) |
| Talkwalker by Hootsuite | Social listening, Blue Silk AI, sentiment/theme và nhận diện logo/hình ảnh; hệ sinh thái monitoring và alerts | Nhóm hội thoại, so sánh cửa sổ thời gian và cảnh báo có nguyên nhân. Multimodal đưa vào giai đoạn sau. [Blue Silk](https://www.talkwalker.com/products/bluesilkai), [Listening](https://www.hootsuite.com/platform/listening) |
| Sprout Social | Smart Inbox cho profile được kết nối, saved views, tagging, AI intent, care cases, reporting và listening | Feedback Inbox, bộ lọc lưu, trạng thái đã xem/đang xử lý, bulk review và chuyển phản hồi thành case. [Engagement](https://support.sproutsocial.com/hc/en-us/articles/360000576446-Introduction-to-Engagement), [Inbox Views](https://support.sproutsocial.com/hc/en-us/articles/360044492991-Inbox-Views) |

Các chức năng liên quan tài khoản xã hội được kết nối của đối thủ được dùng để tham khảo quy trình làm việc. Phạm vi dữ liệu công khai của BrandTracker cần capability riêng. Việc tích hợp trực tiếp API của một nhà cung cấp listening cần hợp đồng và quyền xử lý tương ứng.

### 6.3 Điều người dùng đánh giá cao và những điểm gây khó

| Nguồn review | Tín hiệu đọc được | Quyết định cho BrandTracker |
| --- | --- | --- |
| Brandwatch trên G2 | Có người khen khối lượng dữ liệu/ngôn ngữ và tính dễ dùng. Một reviewer phản ánh sentiment tiếng Bồ Đào Nha cần cải thiện, người khác nhắc hỗ trợ và thông tin thay đổi | Cho chỉnh nhãn bằng tay, đánh giá từng ngôn ngữ, có release notes và giải thích sự thay đổi. Đây là tín hiệu riêng lẻ. [Review](https://www.g2.com/products/brandwatch-consumer-intelligence/reviews?page=10&qs=pros-and-cons) |
| Sprinklr trên Capterra | Review 2025 khen analytics/dashboard hợp nhất, đồng thời nêu thời gian onboarding, độ phức tạp và giá | Luồng mặc định ngắn, phân quyền theo vai trò, cấu hình nâng cao mở theo nhu cầu. [Review](https://www.capterra.com/p/131274/Sprinklr-Platform/reviews/) |
| Meltwater, review G2 được AWS Marketplace hiển thị | Mẫu tháng 8–9/2026 khen bối cảnh đa nguồn, query và reporting. Có phản ánh nội dung bị bỏ sót, dữ liệu nhiều và UI cần làm quen | Coverage/freshness công khai trên dashboard, truy ngược kết quả, saved views và onboarding theo một vấn đề cụ thể. [Review](https://aws.amazon.com/marketplace/reviews/reviews-list/prodview-wmcwcijkbcnr6?filter=ALL&page=2&sort=NEWEST) |
| Talkwalker trên TrustRadius | Mẫu 2022 khen visualization, dashboard sharing, Boolean/filter và phát hiện vấn đề. Có góp ý về filter, tagging và cách hiển thị số rút gọn | Filter có kiểm thử, bulk action có xác nhận số bản ghi và số liệu có đơn vị/giá trị đầy đủ. Mẫu đã cũ và có nhãn incentivized. [Review](https://www.trustradius.com/products/talkwalker/reviews) |
| Sprout Social trên G2 | Mẫu công khai nhắc Smart Inbox, quản lý tập trung và reporting; trang review cũng ghi nhận quan ngại về giá và chức năng bổ sung | Inbox là điểm làm việc chính, gói hiển thị quyền lợi và tổng phí rõ. Ưu tiên xử lý phản hồi trước các module ít dùng. [Review](https://www.g2.com/products/sprout-social/reviews) |
| vnSocial | Chưa xác lập mẫu review độc lập đủ rõ trong khảo sát này | Dùng năng lực công bố làm tham khảo, kiểm chứng UX/tiếng Việt trực tiếp với pilot; mức độ hài lòng hiện còn cần dữ liệu |

### 6.4 Danh mục được chọn và thứ tự tích hợp

[inferred] P0 là điều kiện để chạy pilot có trách nhiệm. P1 tạo vòng giá trị trả phí. P2 mở rộng sau khi có bằng chứng sử dụng. P3 là hướng nghiên cứu sau. Cột nguồn nêu sản phẩm gợi ý cách làm, còn thứ tự là quyết định cho BrandTracker.

| ID | Khả năng | Nguồn gợi ý | Ưu tiên | Cách áp dụng và nghiệm thu |
| --- | --- | --- | --- | --- |
| F01 | Hồ sơ nhận diện và query builder | Brandwatch, Talkwalker | P0 | Include/exclude, context, alias đã duyệt, preview và lý do kết quả khớp |
| F02 | Query health/gợi ý sửa | Brandwatch | P1 | Phát hiện tên mơ hồ, quá rộng, không có mẫu và truy vấn trùng; lưu suggestion trước khi duyệt |
| F03 | Capability, độ mới và lý do thiếu dữ liệu | Vấn đề xuất hiện trong review Meltwater | P0 | Phân biệt discovery/crawl/analysis và nguồn đang lỗi; số quan sát có thời điểm |
| F04 | Feedback Inbox và saved views | Sprout | P1 | Brand/source/aspect/nhãn/trạng thái, detail panel giữ hội thoại, lưu bộ lọc theo quyền |
| F05 | Tag, bulk review và human correction | Sprout, Talkwalker | P1 | Xác nhận số bản ghi, thao tác idempotent, audit và quyền workspace |
| F06 | Khen/chê theo khía cạnh tiếng Việt | vnSocial, Brandwatch, Sprinklr | P1 | Positive/negative/neutral/mixed/unknown, aspect, intent và vùng cần người duyệt |
| F07 | Nhóm vấn đề và đọc nguyên nhân | Brandwatch, Talkwalker | P1 | Cluster có label/version, chứng cứ đại diện, phản chứng, nhận định cần kiểm chứng |
| F08 | Cảnh báo theo brand × aspect | Sprinklr, Brandwatch | P1 | Ngưỡng, baseline, min sample, cooldown, lý do kích hoạt và đánh giá hữu ích |
| F09 | Case từ phản hồi/insight | Sprout, Sprinklr | P1 | Một thao tác tạo hoặc gắn case, giữ source IDs và xử lý retry |
| F10 | Người phụ trách, hạn và escalation | Sprinklr, Sprout | P1 | Sau membership, rule giao việc có audit; phân biệt hạn nội bộ với SLA bán cho khách |
| F11 | Digest và báo cáo quản trị | vnSocial, Meltwater | P1 | Mẫu báo cáo theo kỳ, scope, độ phủ, việc cần làm và link bằng chứng |
| F12 | Bộ mẫu dashboard theo ngành | Brandwatch, Meltwater | P2 | Chỉ số có định nghĩa, có thể mở danh sách đóng góp, lưu bộ lọc trong workspace |
| F13 | Benchmark nhiều brand | Brandwatch, Talkwalker, Meltwater | P2 | Cùng phạm vi nguồn/thời gian, tên mẫu và denominator rõ; gate quyền nguồn |
| F14 | AI hỏi đáp theo bộ dữ liệu được chọn | vnSocial, Iris, AI trong các suite | P2 | Trả lời có citations, kiểm tra quyền retrieval, kiểm soát ngân sách và thiếu dữ liệu |
| F15 | API/export/webhook | Meltwater, các suite enterprise | P2 | Token có scope, giới hạn tải, audit, retry/outbox và URL tải có hạn |
| F16 | Logo, hình ảnh, OCR, video/transcript | Talkwalker, Sprinklr | P3 | Xác nhận quyền media, chi phí và benchmark trước khi bổ sung pipeline |
| F17 | Publishing/DM và auto-reply | Có trong các suite quản lý mạng xã hội | Đề xuất tách roadmap | Cần thay đổi phạm vi và cơ chế ủy quyền tài khoản trước khi triển khai |
| F18 | PR database/influencer outreach/ad buying | Có trong danh mục các suite | Đề xuất tách roadmap | Chỉ xem xét khi nhu cầu khách hàng gắn rõ với vòng xử lý vấn đề brand |

[inferred] Tiêu chí chọn gồm giá trị cho công việc hằng tuần, khả năng đo kết quả, độ sẵn sàng dữ liệu, mức tận dụng code và tổng chi phí vận hành. Cần dùng pilot để kiểm chứng mức hữu ích của từng tính năng. View đông biểu đồ và số lượng chức năng được đặt sau khả năng tìm đúng, xử lý nhanh và giải thích được kết quả.

### 6.5 Bản đồ chức năng user

[inferred] Điều hướng user đề xuất có sáu trang chính. Các URL mới là hợp đồng đích, cần mapping compatibility cho route hiện có khi triển khai.

| Trang | Mục tiêu và hành động chính | Dữ liệu và trạng thái cần có |
| --- | --- | --- |
| Tổng quan `/` hoặc `#overview` | Hiểu hôm nay cần xem gì, mở cảnh báo/case và tạo việc | Cảnh báo cần duyệt, case quá hạn, thay đổi theo aspect, trạng thái nguồn, thiếu dữ liệu |
| Thương hiệu `#brands` | Tạo brand, sản phẩm/điểm bán, quản lý nhận diện | Alias/context/exclude, preview, lịch sử revision, tên dễ nhầm và trạng thái duyệt |
| Theo dõi `#research` | Tạo monitor, chọn nguồn, phạm vi, ngân sách, backfill và chu kỳ | Query preview, capability, lịch chạy, progress, checkpoint, pause/resume/cancel và stop reason |
| Phản hồi `#conversations` | Đọc, lọc, sửa nhãn, gắn tag và xử lý | Inbox, hội thoại cha/reply, nhãn, provenance, trạng thái review và saved views |
| Vấn đề & hành động `#crm` | Duyệt insight, ưu tiên, phân công và đóng case | Case, evidence/counter-evidence, action, deadline, note, kết quả và lịch sử |
| Báo cáo `#reports` | Tạo báo cáo kỳ, kiểm tra số liệu, xuất và chia sẻ theo quyền | Snapshot/phạm vi, nguồn, quality caveats, trạng thái nguồn và quyết định cần làm |

[inferred] Phân tích AI được đặt tại ngữ cảnh brand, tập phản hồi hoặc case. Graph và nghiên cứu nâng cao mở từ bằng chứng đang đọc. Billing, thành viên, thông báo và thiết lập cá nhân nằm trong khu vực cài đặt. Các route cũ cho phân tích tiếp tục có mapping tới đúng ngữ cảnh khi phát triển điều hướng mới.

[inferred] Mọi trang có một CTA chính, kết quả đang tải theo trạng thái thật, empty state chỉ rõ bước tiếp theo, lỗi có retry phù hợp và kiểm soát request đến muộn. Từng trang có URL, tiêu đề và bộ lọc rõ; layout được kiểm thử ở mobile, sáng/tối và reduced motion.

### 6.6 Bản đồ chức năng admin

[inferred] Giữ Minia cho admin và mở rộng theo các nhóm dưới đây. Các trang hiện có tiếp tục được dùng làm điểm triển khai; đường dẫn mới chỉ được công bố khi backend và quyền tương ứng hoàn tất.

| Nhóm/trang | Vai trò sử dụng | Chức năng cần có | Tiêu chí nghiệm thu chính |
| --- | --- | --- | --- |
| Tổng quan `#admin` | PlatformAdmin, Ops | Sức khỏe hệ thống, queue lag, nguồn lỗi, AI spend, đơn/usage | Chỉ số mở được drill-down, trạng thái lỗi có người phụ trách |
| Hệ thống `#admin/settings` | PlatformAdmin | Environment, đăng ký, email, giới hạn file, feature flags và bảo trì | Draft → validate → publish → rollback, revision và audit |
| Nguồn `#admin/sources` | DataOps | Connector, quyền, capability, quota, allowlist, lịch kiểm tra | Test trên fixture/URL được phép, rõ chi phí và cờ public/commercial |
| Lịch/monitor `#admin/schedules` | DataOps | Theo dõi lịch, backfill, ưu tiên, fairness và tạm dừng | Hiển thị scope owner/workspace, giới hạn và lý do dừng |
| Run/queue `#admin/jobs` | DataOps | Run, cursor, retry, cancel, dead-letter và khôi phục | Retry/cancel theo trạng thái, request đến muộn được xử lý nhất quán |
| Chất lượng `#admin/data-quality` | DataOps, QA | Nhầm brand, duplicate, coverage, taxonomy và phản hồi sửa nhãn | Mẫu lỗi có nguồn gốc, phiên bản và tỷ lệ trên tập đo xác định |
| Provider `#admin/ai` | AIOps | Provider/model registry, secret reference, routing và health | Secret được nhập thay thế qua quyền riêng, UI chỉ trả metadata đã che |
| Pipeline `#admin/analysis` | AIOps, QA | Prompt/schema/taxonomy, benchmark, canary và rollback | Mỗi run pin version; publish qua quality gate |
| Nhật ký AI `#admin/ai-calls` | AIOps | Usage, latency, error, chi phí đã biết/thiếu | Drill-down tới run, trace và model revision |
| Đo lường `#admin/measurement` | Product, AIOps | Chất lượng, useful votes, alert usefulness và funnel | Tách proxy chất lượng, sentiment và phản hồi tự chọn |
| Khách hàng `#admin/customers` | Support, PlatformAdmin | Workspace, trạng thái account, gói và hỗ trợ | Support grant có lý do, hạn dùng và audit |
| Gói `#admin/plans` | BillingOps | SKU, feature, limit, giá, ưu đãi và version bán | Đơn cũ dùng snapshot đã mua, gói nháp có preview |
| Đơn/đối soát | BillingOps | Các trang orders/payments hiện có, lỗi webhook và công nợ | Idempotency, ghi chú điều chỉnh và cơ chế đối soát |
| Email `#admin/email` | Ops | Template/version, outbox, retry và trạng thái chưa xác định | Chống gửi trùng, opt-out và kiểm tra quyền link |
| Audit `#admin/audit` | PlatformAdmin, Auditor | Ai đổi gì, trước/sau và phạm vi tác động | Search/export theo quyền, dữ liệu nhạy cảm được che |
| Thư viện Minia | PlatformAdmin, người triển khai | Tận dụng 93 trang mẫu và widget cho tính năng mới | Nhãn minh họa và quyền Admin rõ, tách navigation nghiệp vụ |

### 6.7 Các flow user cần triển khai hoàn chỉnh

| Flow | Đầu vào và thao tác | Kết quả | Nhánh lỗi và kiểm tra |
| --- | --- | --- | --- |
| U01 Onboarding | Tạo workspace, chọn mục tiêu, tạo brand và duyệt mẫu nhận diện | Monitor đầu tiên có phạm vi và dự toán | Nguồn chưa được duyệt quyền, tên mơ hồ hoặc chưa có dữ liệu → hướng dẫn tiếp |
| U02 Thu thập | Chọn query/nguồn/URL, thời gian và cap, xác nhận chạy | Run có snapshot, progress và coverage | SourceUnavailable/BudgetReached/Partial, retry và cancel giữ usage nhất quán |
| U03 Đọc phản hồi | Lọc inbox, mở hội thoại và đánh dấu | Nhãn đúng, tag và trạng thái review lưu thật | Quyền bị thu hồi, nội dung đã gỡ, concurrent revision và duplicate |
| U04 Tìm vấn đề | Chọn tập phản hồi và khoảng thời gian, chạy pipeline | Aspect, theme, insight có quote/counter-evidence | Mẫu nhỏ hoặc AI lỗi → thể hiện phần chưa biết và giữ bằng chứng |
| U05 Hành động | Duyệt insight, tạo/gắn case, giao việc và hạn | Case có kế hoạch kiểm chứng và lịch sử | Retry tạo case giữ idempotency; assignee phải thuộc workspace |
| U06 Cảnh báo | Mở tín hiệu, kiểm tra lý do, acknowledge/mute/escalate | Quyết định và case hoặc ghi nhận bỏ qua | Nguồn bị gián đoạn → cảnh báo sức khỏe dữ liệu theo kênh riêng |
| U07 Báo cáo | Chọn kỳ, phạm vi, mẫu và người nhận | Báo cáo có số liệu, giới hạn dữ liệu và action/outcome | Kiểm tra retention, quyền export, link hết hạn và nội dung bị gỡ |
| U08 Mua/nâng cấp | Xem entitlement và tổng giá, xác nhận đơn/thanh toán | Quyền được kích hoạt và usage hiển thị | Webhook lặp, sai số tiền, lệch kỳ hoặc refund/credit cần đối soát |

### 6.8 Các flow vận hành

[inferred] A01 publish cấu hình nguồn gồm tạo draft → kiểm tra capability/quyền → test có giới hạn → xem phạm vi ảnh hưởng → publish revision → worker áp dụng cho run mới → theo dõi và rollback.

[inferred] A02 publish pipeline AI gồm chọn model/prompt/schema/rate version → chạy tập benchmark đã duyệt → kiểm tra quality/cost/latency → canary → promote hoặc rollback. UI nêu rõ test có gọi provider và ngân sách trước khi operator khởi chạy.

[inferred] A03 xử lý crawl lỗi gồm xác định ảnh hưởng → tạm dừng đúng nguồn/monitor → kiểm tra cursor/run → sửa cấu hình hoặc adapter → resume có key idempotent → đối soát dữ liệu và usage.

[inferred] A04 phát hành gói gồm tạo SKU nháp → cấu hình quyền/limit/giá → kiểm thử quote → publish version → snapshot vào đơn → nhận thanh toán → cấp entitlement → theo dõi gia hạn/đối soát.

[inferred] A05 hỗ trợ khách hàng gồm nhận ticket → tra metadata → xin/cấp grant theo policy của workspace → kiểm tra có audit → hết hạn/thu hồi grant → ghi kết quả hỗ trợ. Thao tác thay đổi dữ liệu có actor và lý do.

### 6.9 Thiết kế dữ liệu và API

[inferred] Các entity mới dưới đây là đề xuất, cần migration cộng thêm. Giữ UserId/OwnerKey và reader cũ trong thời gian chuyển đổi.

| Nhóm dữ liệu mới | Các trường/ràng buộc quan trọng |
| --- | --- |
| Workspace/Membership | WorkspaceId, UserId, role, status, revision; FK theo scope; uniqueness của thành viên |
| MonitorVersion | BrandId, IdentityRevision, source selection, query list, interval, budget, capability/config versions, immutable hash |
| QueryObservation | RunId, QueryId, source, discovered ID, vị trí kết quả, thời điểm và reason |
| CollectionItem/ContentGrant | WorkspaceId, BrandId, MonitorId, ContentId, admission status, grant basis, expiry và provenance |
| FeedbackAnnotation | ContentRevision, entity/aspect/intent/sentiment, model/taxonomy versions, review status, actor và confidence đã hiệu chỉnh nếu có |
| Insight/EvidenceLink | Scope hash, observation, quote/revision, counter-evidence, inference, proposed action, validation step và trạng thái duyệt |
| AlertEpisode | RuleVersion, baseline/window, min sample, observations, cooldown, ack/mute/case, trạng thái và lý do |
| ConfigRevision | Kind, scope, revision, Draft/Validated/Published/RolledBack, hash, effective time, actor và test result |
| ProviderRoute | Task kind, model config revision, secret reference, timeout/cap/fallback policy và rate version |
| UsageLedger | Workspace, meter, operation key, reservation, actual, release/refund, period và entitlement snapshot |
| ReportArtifact | Workspace, scope/config versions, retention policy, object key, expiry và audit |

[inferred] API đích chia theo scope `/api/workspaces/{id}/...` và `/api/admin/...`, dùng middleware kiểm tra membership/capability. Các API CRUD `/api/crm` hiện hữu được giữ adapter trong quá trình chuyển đổi. Những endpoint đích cần có query preview, monitor dry-run, run progress/cancel, feedback annotation, insight review, alert ack/mute, report request/download và usage breakdown.

[inferred] Mutation dùng request key/revision và trả conflict rõ. Job lấy quyền từ context đã pin, đồng thời kiểm tra việc thu hồi quyền trước bước chạy/đọc/ghi quan trọng. Request payload chỉ chứa các ID được server xác minh theo workspace.

### 6.10 Keyword và độ chính xác

[inferred] Ưu tiên triển khai KW-07 từ nền snapshot hiện có.

1. Chuẩn hóa chữ, dấu, hashtag, boundary và URL; giữ raw text để đối chiếu.
2. Alias có trạng thái Candidate/Approved/Rejected, context bắt buộc cho tên mơ hồ.
3. Compile nhiều query có thứ tự ưu tiên theo nguồn và budget. Query preview thể hiện số query và cap có thể chạy.
4. Ghi attribution từ query tới canonical content. Dedupe theo source/external ID và phiên bản nội dung.
5. Match entity bằng tên/context/URL/ngữ cảnh cha; output Keep/Review/Reject kèm lý do.
6. Người dùng sửa nhãn được lưu audit và đưa vào tập kiểm thử sau khi kiểm tra quyền sử dụng.
7. Scheduler, live collection và URL import cùng dùng một snapshot/version contract.

| Brand kiểm chứng | Trường hợp cần chấp nhận | Trường hợp cần phân biệt |
| --- | --- | --- |
| AWS | Amazon Web Services, AWS cùng ngữ cảnh cloud/EC2/S3 hoặc URL phù hợp | Amazon bán lẻ, ký tự nằm trong từ khác và ngữ cảnh thiếu |
| FPT Software | Tên đầy đủ, FSoft với ngữ cảnh phần mềm/dịch vụ phù hợp | FPT Telecom/FPT Retail và tên FPT chung |
| FPT University | Đại học FPT, ĐH FPT, tên tiếng Anh và context phù hợp | FPT Polytechnic, FPT Schools và các đơn vị FPT khác |

[inferred] Danh sách trên là ca kiểm thử định hướng, cần người duyệt để chốt alias thực tế. Comment ngắn kế thừa ngữ cảnh từ bài/cha khi quan hệ rõ, còn comment nhắc nhiều brand hoặc đổi chủ thể được đưa vào vùng Review.

### 6.11 AI, insight và cảnh báo

[inferred] Pipeline gồm entity match → chất lượng/duplicate → aspect/intent/sentiment → nhóm vấn đề → insight có chứng cứ → đề xuất cần duyệt. Mỗi stage có schema, version, meter và trạng thái lỗi riêng.

[inferred] Schema nghiệp vụ khởi đầu gồm sentiment Positive/Negative/Neutral/Mixed/Unknown; intent Praise/Complaint/Question/Suggestion/Warning/Unknown; aspect theo ngành. Severity, độ tin cậy nguồn, entity relevance và mức lan truyền là các trục riêng. Hệ thống cần tập dữ liệu gán nhãn để hiệu chỉnh confidence trước khi trình bày dạng xác suất.

[inferred] Một insight chứa tối thiểu phạm vi mẫu, observation, evidence, counter-evidence, inference, đề xuất, validation step, dữ liệu còn thiếu và người duyệt. Trích dẫn phải khớp content revision và quyền truy cập. Nội dung nguồn được xử lý như dữ liệu không đáng tin trong prompt.

[inferred] Alert tính trên series có scope cố định, baseline/window xác định, min sample, ngưỡng, cooldown và episode. Nguồn ngừng cập nhật tạo trạng thái sức khỏe dữ liệu riêng. Cảnh báo phát hiện thay đổi để con người kiểm tra, với drill-down tới đóng góp và các yếu tố làm thay đổi mẫu.

### 6.12 Cấu hình, chi phí và secret

[inferred] Tạo ConfigRevision và bộ đọc effective configuration dùng chung. Quy tắc hợp nhất được khai báo theo từng trường, gồm policy toàn hệ thống, capability nguồn, giới hạn plan và cấu hình workspace. Các trần an toàn/chi phí được lấy theo giới hạn chặt nhất áp dụng cho run.

[inferred] Secret lưu qua secret store và chỉ giữ reference trong DB. API đọc cấu hình trả trạng thái và metadata đã che. Test provider dùng fixture tổng hợp có cap, log không chứa key/prompt/nội dung cá nhân. Provider registry giữ host và loại giao thức được cho phép. Custom endpoint cần một quy trình allowlist/egress và kiểm tra SSRF riêng.

[inferred] Config được publish bằng revision/CAS, có lịch sử và rollback. Run pin một effective config; sự kiện kill-switch hoặc thu hồi quyền được kiểm tra ngay ở ranh giới thực thi. Việc đổi secret qua environment injection trên ECS cần rollout task mới theo cơ chế AWS; phương án lấy secret runtime cần resolver và cache policy rõ. [AWS Secrets Manager với ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/secrets-envvar-secrets-manager.html)

### 6.13 Gói thương mại và unit economics

[assumed] Tên gói dưới đây là đề xuất nghiên cứu. Giá và cap cuối cùng phụ thuộc chi phí nguồn được cấp quyền, model, hạ tầng, support và kết quả pilot.

| Gói đề xuất | Công việc phục vụ | Quyền lợi chính | Đơn vị cần kiểm soát |
| --- | --- | --- | --- |
| Pilot | Kiểm chứng một phạm vi brand và quyết định xử lý | Onboarding hỗ trợ, một ngành/use case, inbox, insight duyệt tay và báo cáo kỳ | Phạm vi nguồn, thời gian pilot và ngân sách cố định theo báo giá |
| Monitor | Theo dõi phản hồi hằng ngày | Brand/monitor, inbox, tag, digest và cảnh báo cơ bản | Brand, monitor, nội dung mới được nhận, chu kỳ và retention |
| Action | Vận hành xử lý phản hồi | Aspect/insight, case/action, người phụ trách, báo cáo và quota AI | Thành viên, lượng phân tích, báo cáo và ngân sách nguồn |
| Business | Nhiều nhãn/đội và tích hợp | RBAC nâng cao, API/webhook, điều kiện hỗ trợ và cấu hình theo thỏa thuận | Workspace/brand/seats, integration throughput và SLA đã nghiệm thu |

[inferred] Tách meter cho nội dung mới duy nhất được cấp vào workspace, lượt phân tích thành công, dung lượng/retention, báo cáo và nguồn tính phí đặc biệt. Crawler request/token là chi phí nội bộ dùng để đặt trần. Cùng một nội dung gắn nhiều brand trong workspace được dedupe theo chính sách đã công bố. Refresh kỹ thuật giữ một semantics rõ về việc tính lượt.

[inferred] Reservation → thực thi → finalize hoặc release/refund là chu trình ledger. Retry dùng operation key, webhook dùng event ID, đơn chứa snapshot giá/quyền lợi. Khách hàng xem được đã dùng/còn lại/đang giữ chỗ, tổng phí trước khi mua, cách nâng cấp và các khoản bổ sung theo lựa chọn.

[assumed] Mục tiêu biên gộp thử nghiệm là 65%, cần kiểm tra lại với chi phí đo được. Công thức đề xuất `Giá thuần tối thiểu = COGS / (1 - biên mục tiêu)`. Ví dụ giả định COGS 200.000 VND/tháng dẫn tới khoảng 571.429 VND doanh thu thuần để đạt 65%. Đây là mô hình kiểm chứng giá, cần tính đủ dữ liệu, AI, hạ tầng, support, phí thanh toán và khoản dự phòng. Thuế và điều kiện xuất hóa đơn được chốt theo mô hình kinh doanh thực tế.

### 6.14 AWS và vận hành thương mại

[inferred] Kiến trúc đích ban đầu gồm ALB/HTTPS, ECR cho image, ECS service API, worker Hangfire, worker browser tách task khi cần, RDS SQL Server private, S3 private cho artifact, Secrets Manager, CloudWatch và shared encrypted Data Protection keyring. Một migration task chạy trước rollout; application container dùng user quyền hạn chế. IaC đặt tại `infra/aws/`, với CDK TypeScript là lựa chọn đề xuất cho bước spike, có staging/prod configuration, budget alarms và teardown plan. CI dùng OIDC/IAM role được giới hạn theo môi trường.

[inferred] Chọn kiến trúc task/image tương thích với thư viện browser và runtime đã kiểm tra. ECS hỗ trợ khai báo X86_64 hoặc ARM64, cần pin image digest và nghiệm thu đúng kiến trúc. [AWS RuntimePlatform](https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_RuntimePlatform.html)

[inferred] RDS SQL Server phải có staging compatibility spike cho migrations, Hangfire, `sp_getapplock`, isolation level, collation, full-text theo edition và vector hiện đang lưu trong SQL. Lựa chọn edition/region và chi phí được chốt sau spike vì RDS có danh sách khả năng giới hạn. [AWS SQL Server support](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.FeatureNonSupport.html)

[inferred] Chạy tối thiểu hai API task khi đạt gate HA. Worker có lease/idempotency và cấp ngân sách nguồn/provider chung. Egress browser được kiểm soát; session/secret dùng phạm vi riêng. Shared keyring được thử nghiệm đăng nhập qua replica và qua lần rollout/rotate key.

[inferred] CI thêm SQL integration gate có 0 skip, kiểm tra gói Minia, build image, scan dependency/image, deploy staging, smoke và rollback. Quan sát cần có queue age, failed jobs, source lag, coverage, provider failures, cost unknown, entitlement mismatch và trạng thái email/payment chưa xác định.

[inferred] Backup/restore được diễn tập cùng restore dữ liệu, keyring và artifact. Mục tiêu ban đầu đề xuất RPO ≤24 giờ và RTO ≤4 giờ cho pilot, có điều chỉnh theo nhu cầu và chi phí. Gói thương mại chỉ ghi SLA sau khi đã đo và có người vận hành.

## 7. Trình tự triển khai

### 7.1 Các gate phát hành

| Gate | Điều kiện | Kết quả được phép tiến hành |
| --- | --- | --- |
| G0 Phạm vi và dữ liệu | ICP/use case chốt, capability và quyền nguồn rõ, dataset đánh giá hợp lệ | Pilot kỹ thuật có dữ liệu được phép |
| G1 Cách ly và nền vận hành | Workspace/grant, membership, ledger, audit và config version đạt | Nhiều khách hàng vào môi trường pilot |
| G2 Vòng giá trị user | Brand → monitor → feedback → insight duyệt → case/action hoàn chỉnh | Đánh giá hữu ích và willingness to pay |
| G3 Chất lượng và kinh tế | Threshold đã chốt, cost/quota đo được, package preview rõ | Báo giá và pilot trả phí đúng phạm vi |
| G4 Staging thương mại | Billing, HTTPS, restore, quyền dữ liệu và hỗ trợ đạt | Khởi chạy có kiểm soát trên AWS |
| G5 Mở rộng | Pilot có dùng lại, có quyết định/hành động thật, incident/support vận hành được | Mở rộng khách hàng và nguồn theo cap |

### 7.2 Backlog triển khai có thể giao việc

[inferred] Mỗi lô cần PR nhỏ có migration/API/UI/test đồng bộ theo khả năng được triển khai. Dependency dùng các mã Cxx bên dưới.

| Task | Công việc và deliverable | Phụ thuộc | Nghiệm thu |
| --- | --- | --- | --- |
| C00 | Chốt use case/ICP, 5 cuộc phỏng vấn, một báo cáo mẫu và danh mục nguồn/quyền | — | Người phụ trách pilot, dữ liệu và quyết định cần hỗ trợ được ghi rõ |
| C01 | Workspace/membership + backfill owner legacy | C00 | Migration dry-run, 0 record mồ côi, owner cũ đọc được dữ liệu đúng quyền |
| C02 | ContentGrant và scope xuyên query/cache/export/job | C01 | Cross-workspace API, vector, graph, URL tải và job đều bị chặn khi thiếu quyền |
| C03 | UsageLedger và entitlement resolver | C01 | Concurrent reserve/finalize/refund và retry có đúng một kết quả |
| C04 | ConfigRevision, audit, effective config và publish/rollback | C01 | API/worker dùng cùng revision, thay đổi concurrent trả conflict |
| C05 | Source registry, capability/quota và test connection | C00, C04 | Nguồn chỉ bật những quyền đã kiểm chứng, test có budget |
| C06 | YouTube/đối tác adapter spike và retention policy | C05 | Use case được duyệt, pagination/reply/error/quota/refresh có test |
| C07 | Query snapshot v2 nhiều query/source | C02, C03, C05 | Giữ v1, retry không trùng run/usage, query attribution đầy đủ |
| C08 | UI nhận diện → preview → monitor | C07 | Luồng chính gửi BrandId/revision, sửa profile sau submit giữ run cũ |
| C09 | Scheduler hội tụ cùng snapshot và budget | C07 | Pause/resume, stale job, owner disabled và nguồn mất quyền xử lý đúng |
| C10 | Discovery/crawl checkpoint, dedupe và fairness | C06, C09 | Tiến trình có stop reason, phân phối ngân sách và chống starvation |
| C11 | Feedback API/inbox và saved views | C02, C10 | Lọc/paging server-side, deep link, keyboard/mobile và empty/error rõ |
| C12 | Annotation/tag/bulk review có revision/audit | C11 | Không ghi nhầm tập lọc, retry idempotent và giữ raw text |
| C13 | Bộ nhãn tiếng Việt, dataset và benchmark baseline | C00, C12 | Có train/dev/test separation, hướng dẫn gán nhãn và báo cáo bất đồng |
| C14 | AI provider registry/secret/routing và cost journal | C03, C04 | Key che, host allowlist, model revision, cap và unknown cost rõ |
| C15 | Pipeline entity/aspect/intent/sentiment | C13, C14 | Schema đúng, unknown/review, đo chất lượng theo ngành và nguồn |
| C16 | Cluster/insight có quotes và counter-evidence | C15 | Citation khớp revision, kiểm tra retrieval scope và trường hợp thiếu chứng cứ |
| C17 | Human review → case/action và outcome | C12, C16 | Create/link idempotent, member assignment, resolve/reopen và lịch sử đúng |
| C18 | AlertRule/episode, min sample, cooldown và ack/mute | C10, C15 | Duplicate và source outage được kiểm thử, insight có lý do |
| C19 | Digest/email và preference theo workspace | C18 | Opt-out, outbox dedupe, trạng thái gửi chưa rõ và link đúng quyền |
| C20 | Report artifact/export có scope và expiry | C16, C17 | Số liệu truy được contributors, CSV an toàn, link hết hạn và retention |
| C21 | SKU/plan version, quote, quyền và meter UI | C03, C14 | Gói nháp, tổng phí, đơn snapshot và biên chi phí có mẫu đo |
| C22 | Billing workspace, webhook/reconcile và nâng cấp | C21 | Event lặp, sai tiền, kỳ chờ, thu hồi/credit và concurrency |
| C23 | Menu user sáu trang, admin theo vai trò | C08, C11, C17, C20 | URL riêng, back/forward/reload, permissions và 0 trang chồng mục tiêu |
| C24 | AWS IaC, RDS spike, API/worker và shared keyring | C02, C04, C14 | Staging đúng edition/architecture, migrate/rollback, replica cookie |
| C25 | SQL CI, image/release check và end-to-end staging | C24 | 0 SQL skip, image pin, check asset và các luồng mua/usage có test |
| C26 | Privacy/retention/delete propagation và audit license | C02, C05, C20 | Xóa/thu hồi lan tới cache/index/report/artifact và kiểm tra quyền sử dụng |
| C27 | Dashboard vận hành, alerting nội bộ và restore drill | C24, C25 | Người nhận cảnh báo, runbook sự cố, RPO/RTO đo được |
| C28 | Pilot trả phí và đo usefulness/retention/unit economics | C17–C27 theo gate | Khách hàng dùng dữ liệu thật, có decision/action và chi phí đo được |
| C29 | Benchmark nhiều brand, API/webhook và template ngành | G5 | Có nhu cầu lặp lại và quyền dữ liệu cho từng tính năng |
| C30 | Multimodal/OCR/logo/transcript spike | G5 | Dataset hợp lệ, chi phí và chất lượng đạt trước khi thêm vào gói |

### 7.3 Hướng dẫn cho ba lô đầu tiên

**Lô 1 — C00–C04, nền thương mại.** Chốt nguyên tắc dữ liệu và role matrix, làm migration workspace cộng thêm, grant và ledger. Tạo API kiểm tra scope trước khi nối UI nhiều thành viên. Mỗi owner cũ có mapping được đối soát. Tạo effective config với revision và publish test, ưu tiên nguồn/cap/quota đang dùng.

**Lô 2 — C05–C10, thu đúng dữ liệu.** Chốt một connector đã đủ quyền, triển khai query snapshot v2 và nối UI nhận diện. Dùng ba brand kiểm chứng cùng một tập phản hồi gán nhãn có nguồn gốc. Nghiệm thu live, scheduled và URL import trong cùng contract, có request budget và reason khi thiếu dữ liệu.

**Lô 3 — C11–C17, giá trị user đầu tiên.** Làm inbox, annotation và các tác vụ AI theo batch có trần chi phí, sau đó insight → case/action. Đưa tác vụ người dùng lên trang làm việc riêng. Người dùng pilot phải hoàn thành được một vòng xử lý bằng dữ liệu thật trước khi tăng số widget hoặc mở module mới.

### 7.4 Tiến độ và phân công

[assumed] Ước lượng sơ bộ 10–14 tuần cho nhóm có hai backend, một frontend, một người data/QA chia thời gian và product owner tham gia đều. Đây là giả định để sắp dependency. Thời gian phê duyệt/quyền nguồn và chất lượng dữ liệu có thể nằm trên critical path.

| Giai đoạn | Mốc tham chiếu | Trọng tâm |
| --- | --- | --- |
| Khởi tạo | Tuần 1 | C00, source/legal capability, pricing interview và bộ đo |
| Nền thương mại | Tuần 2–4 | C01–C05, tenant/grant/ledger/config |
| Thu thập và inbox | Tuần 3–6 | C06–C13, query/monitor/feedback |
| Phân tích và hành động | Tuần 5–8 | C14–C17 |
| Báo cáo/cảnh báo/gói | Tuần 7–10 | C18–C23 |
| Staging và pilot | Tuần 9–14 | C24–C28 và xử lý gap theo nghiệm thu |

[inferred] Tiếp tục mô hình Gemini triển khai các lô UI có giới hạn file/DOM contract, Codex phụ trách kiến trúc, API, quyền, migration, QC và tích hợp. Mỗi lô UI giao đủ tập màn hình/trạng thái, sau đó QC theo tiêu chí có số đo. Dữ liệu khách hàng và secret chỉ đi qua luồng đã được phép. Commit theo khả năng hoàn chỉnh, có detect_changes trước commit và kiểm tra deploy sau push.

## 8. Chiến lược kiểm thử và đo sản phẩm

### 8.1 Tiêu chí chất lượng đề xuất

[assumed] Các ngưỡng dưới đây là mục tiêu nghiệm thu, cần xác nhận trên tập dữ liệu có gán nhãn và phạm vi được chấp thuận.

| Chỉ tiêu | Mục tiêu pilot đề xuất | Cách đo |
| --- | --- | --- |
| Entity precision | ≥95% | Mẫu blind stratified theo brand, nguồn, query và loại ngữ cảnh |
| Entity recall | ≥85% trong tập chuẩn đã xác định | So với nội dung được gán nhãn trong cùng phạm vi dữ liệu |
| Aspect/sentiment | Macro-F1 ≥0,80 cho nhãn có đủ mẫu | Test set giữ riêng, mixed/unknown và ngữ cảnh cha được đánh giá |
| Citation validity | 100% link/revision được kiểm tra tự động | Quote span, content availability, workspace grant và dependency freshness |
| Alert usefulness | Theo dõi precision và lý do dismiss | Trong giai đoạn ít mẫu dùng người duyệt; mục tiêu ≥80% trên tập đủ đại diện |
| Chi phí quan sát | Usage/provider status ghi được cho toàn bộ call | Tách known/estimated/unknown, đo chi phí mỗi insight được chấp nhận |
| Quyền dữ liệu | 0 truy cập trái scope trong bộ nghiệm thu | API, job, cache, vector, graph, export, report và grant thu hồi |

[inferred] North-star metric đề xuất là **số workspace có quyết định hoặc hành động xử lý được người dùng duyệt, gắn với bằng chứng hợp lệ trong tuần**. Theo dõi thêm thời gian tới feedback có ích đầu tiên, tỷ lệ hoàn thành onboarding, useful insight, case action completion, tỷ lệ quay lại tuần sau, chuyển đổi trả phí và support load.

### 8.2 Các ca hồi quy bắt buộc

- Account/stamp/member/grant bị thu hồi trong lúc job đang queued hoặc đang chạy.
- Hai người sửa cùng config/profile/case, một người thắng và một người nhận conflict.
- Sửa identity sau submit, retry cùng request key, worker crash và mất acknowledgement.
- Một bài được tìm bởi nhiều query hoặc nhiều monitor, có attribution và dedupe đúng.
- Một nguồn lỗi hoặc hết quota, phần dữ liệu còn lại có coverage/stop reason rõ.
- Comment ngắn, sarcasm, mixed opinion, nhiều brand và ngữ cảnh đổi chủ thể.
- Nội dung nguồn chứa prompt injection, HTML/script hoặc CSV formula.
- Provider timeout/429/5xx, response invalid, chi phí chưa rõ và fallback có giới hạn.
- AI insight thiếu quote, bằng chứng đã gỡ hoặc scope thay đổi làm cache hết hợp lệ.
- Webhook trùng/đến muộn, sai số tiền, concurrency mua gói và thay đổi plan đã publish.
- Báo cáo/link tải sau thu hồi membership hoặc hết retention.
- Rollout nhiều API task dùng chung keyring, worker resume và restore database/artifact.
- UI từng trang có URL riêng, keyboard focus, mobile, dark mode, reduced motion, empty/error/loading, request đến muộn.

### 8.3 Tái sử dụng bộ kiểm tra hiện có

[verified] `BrandCollectionSnapshotTests.cs:72` đã kiểm tra hồ sơ bị sửa sau capture, retry và mất acknowledgement; test hiện tại còn khẳng định đúng một query. `BrandIdentityApiTests.cs` có các ca owner isolation, concurrent save, preview và HTTP session/CSRF. Khi thêm v2, giữ các test v1 và thêm test hợp đồng mới.

[inferred] Mở rộng các bộ CRM, Business, Commercial, TopicFollow và browser theo phần hành vi bị đổi. Thêm các test đề xuất cho workspace/grant, config publication, feedback annotations, alert episode, quota ledger và report access. Tên/path test mới sẽ được chốt cùng implementation.

Các lệnh kiểm tra hiện có đã được xác minh trong repo.

```bash
./scripts/dev.sh test
npm --prefix frontend test
npm --prefix frontend run test:minia
npm --prefix frontend run test:surfaces
npm --prefix frontend run test:motion
npm --prefix frontend run test:monitor
node frontend/tests/workspace-navigation-ui.cjs
python3 -m unittest discover -s tools/templates -v
./scripts/dotnet.sh publish backend/src/TopProblem.Api -c Release --no-restore -p:UseAppHost=false -o artifacts/commercial-release --nologo
```

[inferred] Pipeline staging bổ sung smoke riêng cho nguồn/AI có quyền và budget được cấp, payment sandbox và khôi phục. Fixture UI, SQL test và benchmark chất lượng có mục đích nghiệm thu riêng.

## 9. Rủi ro và tác động

| Rủi ro | Hệ quả | Cách kiểm soát trong kế hoạch |
| --- | --- | --- |
| Quyền nguồn không đáp ứng use case thương mại | Không thể cung cấp khả năng đã quảng bá | G0 source capability/rights và điều kiện gói theo nguồn được kiểm chứng |
| Kho hội thoại dùng chung bị lộ qua đường đọc phụ | Mất cách ly khách hàng | C02 áp grant xuyên search/vector/graph/export/job trước pilot nhiều doanh nghiệp |
| Chuyển OwnerKey/quota sai | Dữ liệu cũ hoặc quyền mua sai | Migration cộng thêm, mapping legacy, dual reader và đối soát trên bản sao |
| Phân tích nhầm entity/sentiment | Cảnh báo và hành động thiếu cơ sở | Bộ nhãn, quality gate, Review/Unknown và con người duyệt |
| Tăng worker làm vượt rate/cost | Chi phí hoặc nguồn bị giới hạn | Shared budgeting, lease, concurrency cap và kill-switch |
| Cấu hình AI thay đổi trong lúc run chạy | Cache/receipt và kết quả khó tái hiện | Effective config immutable và model/prompt/schema/rate versions |
| Nguồn bị gián đoạn nhưng UI trình bày là brand im lặng | Quyết định kinh doanh sai ngữ cảnh | Data-health status tách khỏi thay đổi phản hồi |
| Lỗi tính phí do retry/cancel/webhook | Trừ lượt hoặc cấp quyền lặp | SQL transaction, unique operation key, outbox và reconciliation |
| Retention/xóa thiếu lan truyền | Artifact hoặc kết quả cũ giữ dữ liệu hết quyền | Tombstone, deindex, invalidate dependencies, policy áp tới backup/report theo điều kiện nguồn |
| Nhập quá nhiều chức năng từ suite lớn | Chi phí triển khai và onboarding tăng | P0/P1 theo vòng giá trị, đo adoption trước mở P2/P3 |
| AWS edition/architecture không tương thích | Không chạy được job hoặc migration | RDS/browser staging spike và image architecture pin |

[inferred] Các giá trị graph LOW ở cấp phương thức chỉ phản ánh dependent đã resolve. Lô workspace/config ảnh hưởng pipeline, migration và job dài hạn nên cần review ở mức cao, với impact analysis mới trước mỗi symbol edit.

## 10. Tệp và trách nhiệm dự kiến thay đổi

Các tệp hiện hữu dưới đây đã được khảo sát theo phạm vi kế hoạch. Các tệp ghi “mới” là thiết kế đích cần tạo khi triển khai.

| Tệp/khu vực | Symbol/trách nhiệm | Thay đổi dự kiến |
| --- | --- | --- |
| `backend/src/TopProblem.Api/BusinessAccess.cs` | `Invoke`, route permissions | Nối workspace/capability guard và giữ session/CSRF |
| `backend/src/TopProblem.Api/Program.cs` | Composition root | Đăng ký config resolver, role service và chế độ API/worker |
| `backend/src/TopProblem.Api/BrandIdentityService.cs` | `Queries` | Query health, diagnostics và nối monitor selection |
| `backend/src/TopProblem.Api/BrandCollectionSnapshots.cs` | `Compile`, `Capture`, reader | Snapshot v2 nhiều query, attribution và tương thích v1 |
| `backend/src/TopProblem.Api/TopicFollowService.cs` | `Tick` | Monitor version/snapshot, shared budget và quyền mới |
| `backend/src/TopProblem.Api/TopicFollowJob.cs` | `RunAsync` | Lease/reconcile/enqueue và quản lý phiên bản lịch |
| `backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs` | `Answer` | Scope retrieval, config version và ledger theo workspace |
| `backend/src/TopProblem.Api/BusinessService.cs` | `Receive`, entitlement/quota | Giữ idempotency payment và nối entitlement mới |
| `backend/src/TopProblem.Api/CrmService.cs` | Ownership, case/action | Workspace, assignee, insight link và outcome |
| `backend/src/TopProblem.Infrastructure/ProblemDbContext.cs` và migrations | Mapping/FK/index/filter | Entity mới, grant, ledger và backfill scope |
| `backend/src/TopProblem.Infrastructure/SourceHttp.cs`, `AiProvider.cs` | Source budgets/provider execution | Effective config, secret reference và giới hạn dùng chung |
| `frontend/public/workspace-routes.js`, `live-research.js`, `minia-admin.js` | Điều hướng và điểm vào user/admin | Sáu mục user, các trang admin và monitor theo profile |
| Mới, API/domain workspace/config/feedback/signal/report | Các service/endpoints theo domain | Tạo theo từng lô, có hợp đồng request/version và quyền |
| Mới, frontend inbox/report/config fragments | Màn hình theo API đã duyệt | Minia cho admin, workspace native cho user |
| `.github/workflows/quality-build.yml` | CI | SQL gate, Minia package, image và staging |
| `infra/docker/Dockerfile` và mới `infra/aws/` | Build và IaC | API/worker tasks, migrations, private data/secret và observability |
| Các bộ test hiện có và test mới theo domain | Hợp đồng và hồi quy | Những ca trong §8 cùng bằng chứng nghiệm thu từng lô |

## 11. Implementation context có thể tái sử dụng

Các field sau được lưu để người triển khai bắt đầu từ kế hoạch mà không cần khảo sát lại toàn repo. Evidence provenance bên dưới là output nguyên schema 2 của helper.

```json
{
  "implementation_context": {
    "task_summary": "Commercialize native BrandTracker for Vietnamese B2C public-feedback monitoring. Reuse current owner-private CRM, identity snapshots, billing and Minia admin. Implement selected listening/inbox/insight/case/reporting capabilities informed by six vendors.",
    "acceptance_criteria": [
      "One source-authorized brand-to-feedback-to-reviewed-insight-to-action flow",
      "Explicit user and admin pages with workspace and platform permissions",
      "Versioned source/AI configuration and bounded shared budgets",
      "Measurable Vietnamese entity/aspect/sentiment quality",
      "Workspace billing and exactly-once usage/payment state",
      "Staging AWS deployment, restore and support gates"
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "361c2e08fb3f639e9998e46155d0b9af46fde1af",
      "generated_plan_path": "docs/plans/2026-11-07-gitnexus-plan-commercial-product-competitive-roadmap.md",
      "global_dirty_digest": {
        "algorithm": "sha256",
        "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
        "value": "0a9c85780067d9afcd0764f307b60891e3cee927ee11eaeb5ec7826d10fd82cd"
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
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:f9790d0802c7025d7be84449dce30dbf004922d7d464c97f542c3bf9bfcb95e0",
          "index_digest": "sha256:f9790d0802c7025d7be84449dce30dbf004922d7d464c97f542c3bf9bfcb95e0",
          "worktree_digest": "sha256:f9790d0802c7025d7be84449dce30dbf004922d7d464c97f542c3bf9bfcb95e0",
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
          "path": "backend/src/TopProblem.Api/BrandCollectionSnapshots.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:20d86f862d6bba7304ce4e06e89b36d59b0eee901cb1e36516bd21bc0aa2ac77",
          "index_digest": "sha256:20d86f862d6bba7304ce4e06e89b36d59b0eee901cb1e36516bd21bc0aa2ac77",
          "worktree_digest": "sha256:20d86f862d6bba7304ce4e06e89b36d59b0eee901cb1e36516bd21bc0aa2ac77",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/BrandIdentityService.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:e1253a0aee2f143db10c2e3a28dfb751451a3fe27958ec174aad2f9bcfa4b393",
          "index_digest": "sha256:e1253a0aee2f143db10c2e3a28dfb751451a3fe27958ec174aad2f9bcfa4b393",
          "worktree_digest": "sha256:e1253a0aee2f143db10c2e3a28dfb751451a3fe27958ec174aad2f9bcfa4b393",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/BusinessAccess.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:e9073b841fcc525f0f977800ddfb85cb43fb7ace1c2f419b564425c779c77c35",
          "index_digest": "sha256:e9073b841fcc525f0f977800ddfb85cb43fb7ace1c2f419b564425c779c77c35",
          "worktree_digest": "sha256:e9073b841fcc525f0f977800ddfb85cb43fb7ace1c2f419b564425c779c77c35",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/BusinessService.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:6c81278ef3add6087f2e91cf96f90261f859a8d9de8d9f0ad25f46b0004fe1f4",
          "index_digest": "sha256:6c81278ef3add6087f2e91cf96f90261f859a8d9de8d9f0ad25f46b0004fe1f4",
          "worktree_digest": "sha256:6c81278ef3add6087f2e91cf96f90261f859a8d9de8d9f0ad25f46b0004fe1f4",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/CrmService.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b741c64745d09a6628739be706db42ed0b349e3c5cc13d732318833b309953d3",
          "index_digest": "sha256:b741c64745d09a6628739be706db42ed0b349e3c5cc13d732318833b309953d3",
          "worktree_digest": "sha256:b741c64745d09a6628739be706db42ed0b349e3c5cc13d732318833b309953d3",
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
          "head_digest": "sha256:ad1e1c595f5c935a6ed0894be5c6128fcb65762ddff031e09f470ce2f014f7b4",
          "index_digest": "sha256:ad1e1c595f5c935a6ed0894be5c6128fcb65762ddff031e09f470ce2f014f7b4",
          "worktree_digest": "sha256:ad1e1c595f5c935a6ed0894be5c6128fcb65762ddff031e09f470ce2f014f7b4",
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
          "path": "backend/src/TopProblem.Api/TopicFollowJob.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:2a42bdab8e57e21b1e480e3f43e5768f0f282f86eaab599fda5b8754b7d91f84",
          "index_digest": "sha256:2a42bdab8e57e21b1e480e3f43e5768f0f282f86eaab599fda5b8754b7d91f84",
          "worktree_digest": "sha256:2a42bdab8e57e21b1e480e3f43e5768f0f282f86eaab599fda5b8754b7d91f84",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/TopicFollowService.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:c5185bc48d82d8ba922554e0b1dcde70eeed4351af929ece1b53cc78ad5c86b5",
          "index_digest": "sha256:c5185bc48d82d8ba922554e0b1dcde70eeed4351af929ece1b53cc78ad5c86b5",
          "worktree_digest": "sha256:c5185bc48d82d8ba922554e0b1dcde70eeed4351af929ece1b53cc78ad5c86b5",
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
          "path": "backend/src/TopProblem.Infrastructure/ProblemDbContext.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:fd487025e3ae1aef2d5787987f383fd6a6fb9bcf11b95b79f59b6041f6ffd542",
          "index_digest": "sha256:fd487025e3ae1aef2d5787987f383fd6a6fb9bcf11b95b79f59b6041f6ffd542",
          "worktree_digest": "sha256:fd487025e3ae1aef2d5787987f383fd6a6fb9bcf11b95b79f59b6041f6ffd542",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/SourceHttp.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:f8d4c6d896369b8edf0efdb600497c904cebac369061051256b05809bd26ee2d",
          "index_digest": "sha256:f8d4c6d896369b8edf0efdb600497c904cebac369061051256b05809bd26ee2d",
          "worktree_digest": "sha256:f8d4c6d896369b8edf0efdb600497c904cebac369061051256b05809bd26ee2d",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/YouTubeClient.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:1c3d7b94ed09bcf4285864b5b7b9db9e2c7252574dc25a035fe6914325f74b6d",
          "index_digest": "sha256:1c3d7b94ed09bcf4285864b5b7b9db9e2c7252574dc25a035fe6914325f74b6d",
          "worktree_digest": "sha256:1c3d7b94ed09bcf4285864b5b7b9db9e2c7252574dc25a035fe6914325f74b6d",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/tests/TopProblem.Tests/BrandCollectionSnapshotTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:5a11ec93d58bb00b803ca0125b1ef512e4a5119392c6c46d7b1a092e1615b33f",
          "index_digest": "sha256:5a11ec93d58bb00b803ca0125b1ef512e4a5119392c6c46d7b1a092e1615b33f",
          "worktree_digest": "sha256:5a11ec93d58bb00b803ca0125b1ef512e4a5119392c6c46d7b1a092e1615b33f",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/tests/TopProblem.Tests/BrandIdentityApiTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:1b77951a54873369234d204c649bab4bf65ffd18f76dc93166fff576a905bc28",
          "index_digest": "sha256:1b77951a54873369234d204c649bab4bf65ffd18f76dc93166fff576a905bc28",
          "worktree_digest": "sha256:1b77951a54873369234d204c649bab4bf65ffd18f76dc93166fff576a905bc28",
          "untracked_digest": "absent"
        },
        {
          "path": "docs/architecture/brandtracker-crm-api.v1.md",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:932205bfe84df6f6edb7f9012e548a5f3a919884e06c13677dfff232cb75cdea",
          "index_digest": "sha256:932205bfe84df6f6edb7f9012e548a5f3a919884e06c13677dfff232cb75cdea",
          "worktree_digest": "sha256:932205bfe84df6f6edb7f9012e548a5f3a919884e06c13677dfff232cb75cdea",
          "untracked_digest": "absent"
        },
        {
          "path": "docs/architecture/brandtracker-minia-admin-qc-2026-11-07.vi.md",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:1d706997e6edbedfc2e8b8b4ac308b975efb9c005018354cf1df4c937683d0a1",
          "index_digest": "sha256:1d706997e6edbedfc2e8b8b4ac308b975efb9c005018354cf1df4c937683d0a1",
          "worktree_digest": "sha256:1d706997e6edbedfc2e8b8b4ac308b975efb9c005018354cf1df4c937683d0a1",
          "untracked_digest": "absent"
        },
        {
          "path": "docs/design/brandtracker-crm-design-research-2026-11-07.vi.md",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:0db28f6c42321b895d38d3ceae8a6096d6ebaa4c5eebe106e62a2617d0a7be44",
          "index_digest": "sha256:0db28f6c42321b895d38d3ceae8a6096d6ebaa4c5eebe106e62a2617d0a7be44",
          "worktree_digest": "sha256:0db28f6c42321b895d38d3ceae8a6096d6ebaa4c5eebe106e62a2617d0a7be44",
          "untracked_digest": "absent"
        },
        {
          "path": "docs/product/brandtracker-product-scope.vi.md",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:c6dd175d4414b55ca166dce73a4e51d4a9c865357446df8598dc0283613a3301",
          "index_digest": "sha256:c6dd175d4414b55ca166dce73a4e51d4a9c865357446df8598dc0283613a3301",
          "worktree_digest": "sha256:c6dd175d4414b55ca166dce73a4e51d4a9c865357446df8598dc0283613a3301",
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
          "head_digest": "sha256:a467ceb4daadb73758224c97886492bd2bcccc370758beb9bdd555c0d6606f21",
          "index_digest": "sha256:a467ceb4daadb73758224c97886492bd2bcccc370758beb9bdd555c0d6606f21",
          "worktree_digest": "sha256:a467ceb4daadb73758224c97886492bd2bcccc370758beb9bdd555c0d6606f21",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/live-research.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:375513e2e4325ae2bd2ed381fad1c20ebd2b877ccf0d706d0b844379ca31043a",
          "index_digest": "sha256:375513e2e4325ae2bd2ed381fad1c20ebd2b877ccf0d706d0b844379ca31043a",
          "worktree_digest": "sha256:375513e2e4325ae2bd2ed381fad1c20ebd2b877ccf0d706d0b844379ca31043a",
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
          "path": "infra/docker/Dockerfile",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:efffc4e1bd4ac11bbf8b0ed7adc72c2fcd1a70db1195d20dc3b3ce80967accfb",
          "index_digest": "sha256:efffc4e1bd4ac11bbf8b0ed7adc72c2fcd1a70db1195d20dc3b3ce80967accfb",
          "worktree_digest": "sha256:efffc4e1bd4ac11bbf8b0ed7adc72c2fcd1a70db1195d20dc3b3ce80967accfb",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "BusinessAccess.Invoke",
        "file": "backend/src/TopProblem.Api/BusinessAccess.cs",
        "lines": "24-49",
        "role": "Current authentication, stamp, route permission and CSRF middleware"
      },
      {
        "symbol": "BrandCollectionSnapshots.Capture",
        "file": "backend/src/TopProblem.Api/BrandCollectionSnapshots.cs",
        "lines": "52-69",
        "role": "Immutable owner/revision/hash snapshot inside collection submit transaction"
      },
      {
        "symbol": "ResearchAnswerService.Answer",
        "file": "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs",
        "lines": "82-171",
        "role": "Scope, AI readiness, reuse, transactional quota reservation, execution and failure refund"
      },
      {
        "symbol": "BusinessService.Receive",
        "file": "backend/src/TopProblem.Api/BusinessService.cs",
        "lines": "73-103",
        "role": "Payment idempotency, verification and activation"
      },
      {
        "symbol": "TopicFollowService.Tick",
        "file": "backend/src/TopProblem.Api/TopicFollowService.cs",
        "lines": "116-149",
        "role": "Recurring collection scope, account, source and usage guards"
      }
    ],
    "related_symbols": [
      {
        "symbol": "Program.cs",
        "relationship": "CALLS BusinessAccess.Invoke / composition root",
        "relevance": "Direct access dependent and startup configuration"
      },
      {
        "symbol": "LiveResearchService.Submit",
        "relationship": "CALLS BrandCollectionSnapshots.Capture",
        "relevance": "Direct collection submission dependent"
      },
      {
        "symbol": "MapResearchAnswerEndpoints",
        "relationship": "CALLS ResearchAnswerService.Answer",
        "relevance": "Direct answer HTTP consumer"
      },
      {
        "symbol": "TopicSynthesisService.Run",
        "relationship": "CALLS ResearchAnswerService.Answer",
        "relevance": "Direct synthesis consumer"
      },
      {
        "symbol": "MapBusinessEndpoints",
        "relationship": "CALLS BusinessService.Receive",
        "relevance": "Direct payment consumer"
      },
      {
        "symbol": "TopicFollowJob.RunAsync",
        "relationship": "Source-derived DI invocation of Tick and Settle",
        "relevance": "Runtime scheduler path not resolved by impact"
      },
      {
        "symbol": "BrandIdentityService.Queries",
        "relationship": "Related identity preview",
        "relevance": "Multiple query preview exists, UI/execution still require convergence"
      },
      {
        "symbol": "CrmService.Owned",
        "relationship": "Related ownership pattern",
        "relevance": "Preserve actor privacy and composite ownership migration"
      },
      {
        "symbol": "ConversationSourceOptions / SourceHttp",
        "relationship": "Related source configuration and pacing",
        "relevance": "Source flags and per-host rate gate need effective-config/shared budgets"
      },
      {
        "symbol": "IntelligenceOptions / AiModelOptions",
        "relationship": "Related provider and model contract",
        "relevance": "Current allowlist and budget controls must survive new configuration UI"
      }
    ],
    "execution_path": [
      "Current middleware authenticates the account, validates security stamp, checks member/admin routes and CSRF.",
      "Current identity service previews approved query candidates; single-query snapshots are captured on opt-in live submission.",
      "Current recurring follow creates legacy Focus/SearchQuery runs after transactional owner/quota guards.",
      "Current research answer reserves usage under SQL application lock, validates reuse scope, executes AI and refunds failed user usage.",
      "Current CRM keeps brand/case/action/evidence state private by UserId and revision.",
      "Target flow adds workspace/grants and source rights, then converges monitor execution, feedback annotations, reviewed insights, alerts/actions and reports.",
      "Target control plane publishes immutable effective source/AI/config versions for new runs, while immediate access revocation/kill switches are honored."
    ],
    "pdg_constraints": [
      {
        "description": "Persisted CDG guards plus source confirm account/stamp invalidation and 401/403/CSRF sequence",
        "affected_statements": [
          "backend/src/TopProblem.Api/BusinessAccess.cs:36",
          "backend/src/TopProblem.Api/BusinessAccess.cs:40",
          "backend/src/TopProblem.Api/BusinessAccess.cs:41",
          "backend/src/TopProblem.Api/BusinessAccess.cs:45"
        ],
        "implementation_consequence": "Resolve workspace authorization before data access, retain CSRF and check revoked membership in jobs."
      },
      {
        "description": "Owner definition flows into SQL lock and result receipts; source verifies quota reservation before provider call",
        "affected_statements": [
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:90",
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:97",
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:126",
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:139",
          "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs:157"
        ],
        "implementation_consequence": "Include workspace/visibility/config version in v2 scopes and keep reserve/finalize/refund idempotent with legacy readers."
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "Owner-private records with composite ownership constraints",
        "example_location": "backend/src/TopProblem.Api/CrmService.cs:15",
        "usage_guidance": "Migrate additively to workspace and preserve per-owner legacy access until mappings are reconciled."
      },
      {
        "pattern": "Immutable identity/query snapshots and content-version dependencies",
        "example_location": "backend/src/TopProblem.Api/BrandCollectionSnapshots.cs:52",
        "usage_guidance": "Version the contract for multi-query execution and pin the effective configuration."
      },
      {
        "pattern": "SQL serializable transaction, application lock and idempotency keys",
        "example_location": "backend/src/TopProblem.Api/BusinessService.cs:78",
        "usage_guidance": "Reuse for usage ledger, order activation and concurrent publication decisions."
      },
      {
        "pattern": "Independent admin routes and scoped styles",
        "example_location": "frontend/public/minia-admin.js",
        "usage_guidance": "Build real configuration pages using Minia, keep customer workflows in the native workspace."
      }
    ],
    "files_to_modify": [
      {
        "file": "backend/src/TopProblem.Api/BusinessAccess.cs",
        "symbols": [
          "Invoke",
          "MemberRoute"
        ],
        "intended_change": "Add role/membership/capability boundary through audited service."
      },
      {
        "file": "backend/src/TopProblem.Api/Program.cs",
        "symbols": [
          "composition root"
        ],
        "intended_change": "Register effective config/workspace services and API/worker modes."
      },
      {
        "file": "backend/src/TopProblem.Api/BrandCollectionSnapshots.cs",
        "symbols": [
          "Compile",
          "Capture",
          "Load"
        ],
        "intended_change": "Introduce v2 multi-query attribution while retaining v1 compatibility."
      },
      {
        "file": "backend/src/TopProblem.Api/BrandIdentityService.cs",
        "symbols": [
          "Queries"
        ],
        "intended_change": "Query diagnostics and monitor selection contract."
      },
      {
        "file": "backend/src/TopProblem.Api/TopicFollowService.cs",
        "symbols": [
          "Tick"
        ],
        "intended_change": "Use monitor snapshot and shared budgets."
      },
      {
        "file": "backend/src/TopProblem.Api/ResearchAnswerEndpoints.cs",
        "symbols": [
          "Answer"
        ],
        "intended_change": "Workspace/config/visibility scope and ledger metering."
      },
      {
        "file": "backend/src/TopProblem.Api/BusinessService.cs",
        "symbols": [
          "Receive",
          "Entitlements",
          "ReserveSearch"
        ],
        "intended_change": "Workspace plan/meter integration with old order snapshots intact."
      },
      {
        "file": "backend/src/TopProblem.Api/CrmService.cs",
        "symbols": [
          "Owned",
          "case/action operations"
        ],
        "intended_change": "Workspace migration, assignee and insight/evidence linking."
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/ProblemDbContext.cs",
        "symbols": [
          "OnModelCreating"
        ],
        "intended_change": "Add membership/grant/config/annotation/ledger mappings and migrations."
      },
      {
        "file": "frontend/public/workspace-routes.js",
        "symbols": [
          "resolve"
        ],
        "intended_change": "Customer page map and compatibility aliases."
      },
      {
        "file": "frontend/public/minia-admin.js",
        "symbols": [
          "page composition and routing"
        ],
        "intended_change": "Source/AI/system/config pages by operator permission."
      },
      {
        "file": "frontend/public/live-research.js",
        "symbols": [
          "collection form submission"
        ],
        "intended_change": "Identity profile/monitor snapshot as the primary collection entry."
      },
      {
        "file": ".github/workflows/quality-build.yml",
        "symbols": [
          "CI jobs"
        ],
        "intended_change": "SQL zero-skip, Minia, image and staging release gates."
      }
    ],
    "tests": [
      {
        "file": "backend/tests/TopProblem.Tests/BrandCollectionSnapshotTests.cs",
        "scenarios": [
          "Keep existing v1 single-query regression scenarios",
          "v2 overlapping queries dedupe with full attribution",
          "profile changes after submit preserve snapshot",
          "retries/lost acknowledgement keep one run and quota reservation"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/BrandIdentityApiTests.cs",
        "scenarios": [
          "Owner isolation and composite ownership continue to hold",
          "query health does not start collection or spend quota",
          "concurrent profile publication has one winner"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/WorkspaceAccessTests.cs",
        "status": "proposed new test file",
        "scenarios": [
          "Two workspace memberships and same canonical content still enforce grants",
          "revoked access blocks cached retrieval and queued job",
          "cross-tenant report/export link is denied"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/PlatformConfigTests.cs",
        "status": "proposed new test file",
        "scenarios": [
          "Concurrent publish returns conflict",
          "run pins config revision while revoked source stops execution",
          "secret values never appear in read response/audit/error"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/WorkspaceUsageTests.cs",
        "status": "proposed new test file",
        "scenarios": [
          "Concurrent reserve and repeated finalize charge once",
          "cancel/timeout separates user refund from unknown provider cost",
          "order snapshot protects purchased entitlements"
        ]
      }
    ],
    "verification_commands": [
      "./scripts/dev.sh test",
      "npm --prefix frontend test",
      "npm --prefix frontend run test:minia",
      "npm --prefix frontend run test:surfaces",
      "npm --prefix frontend run test:motion",
      "npm --prefix frontend run test:monitor",
      "node frontend/tests/workspace-navigation-ui.cjs",
      "python3 -m unittest discover -s tools/templates -v",
      "./scripts/dotnet.sh publish backend/src/TopProblem.Api -c Release --no-restore -p:UseAppHost=false -o artifacts/commercial-release --nologo"
    ],
    "risks": [
      "Public visibility does not establish commercial data/AI/export rights",
      "Global corpus read paths need full grant coverage",
      "Legacy serialized jobs and billing snapshots need additive migration",
      "Per-host rate limit is insufficient for multiple workers",
      "AI correctness needs measured Vietnamese labels and human review",
      "Provider timeout can incur external cost without a usable answer"
    ],
    "assumptions": [
      "Confirm VNPT vnSocial is the intended product against the cited official feature page.",
      "Confirm pilot industry, source rights and budget with product owner before G0.",
      "Measure actual source/AI/AWS/support COGS before publishing final prices or capacities.",
      "Confirm team capacity before assigning the indicative 10-14-week schedule.",
      "Validate chosen RDS edition/region, app locks and full-text on staging."
    ],
    "open_questions": [
      "Commercial source/data supplier contracts and permitted AI/aggregation/export use",
      "Availability and rights of a labeled Vietnamese evaluation corpus",
      "Real pilot willingness to pay and required retention/service level",
      "AWS region/edition and support owner"
    ],
    "avoid": [
      "Do not repeat full repository discovery.",
      "Do not rename persisted TopProblem assemblies, serialized job types, Data Protection purposes or browser receipt keys.",
      "Do not infer missing PDG edges as absence of guards or callers.",
      "Do not grant platform operators implicit access to private customer CRM or data.",
      "Do not expose raw secrets or use arbitrary provider endpoints without reviewed allowlist.",
      "Do not treat vendor marketing counts or qualitative review samples as measured BrandTracker quality.",
      "Do not claim full-network coverage, calibrated confidence or commercial access before validation."
    ]
  }
}
```

## 12. Giả định, câu hỏi còn mở và phần nghiên cứu sau

### Giả định để tiếp tục lập kế hoạch

- [assumed] Tên vnSocial trong yêu cầu được hiểu là nền tảng vnSocial của VNPT, dựa trên trang tính năng đã xác minh.
- [assumed] BrandTracker native tiếp tục là sản phẩm chính, Minia phục vụ admin và Twenty/Apple là nguồn tham khảo có chọn lọc cho user UX.
- [assumed] B2C Việt Nam, dữ liệu công khai và ba nền tảng đã thống nhất là phạm vi pilot; đối tác nhập dữ liệu cần provenance/quyền tương ứng.
- [assumed] Mục tiêu 3–5 pilot, 10–14 tuần và năng lực đội nêu ở §7 là cơ sở sắp việc, cần xác nhận khi lập lịch thực tế.
- [assumed] Tên gói, biên gộp 65%, quality thresholds và mục tiêu restore là đề xuất để đo, chưa phải cam kết dịch vụ.

### Quyết định cần chốt trước từng gate

1. Doanh nghiệp pilot và use case ưu tiên thuộc bán lẻ, F&B hay dịch vụ nào?
2. Ngân sách dữ liệu/AI/AWS và các hợp đồng truy cập nguồn hiện có là bao nhiêu?
3. Ai cung cấp tập dữ liệu tiếng Việt có quyền sử dụng và ai duyệt bộ nhãn?
4. Cần dữ liệu theo brand/sản phẩm/điểm bán ở mức nào, chu kỳ chấp nhận được là bao lâu?
5. Giới hạn thành viên, retention, hỗ trợ, hóa đơn và điều kiện gói được khách hàng chấp nhận ra sao?
6. AWS region, SQL edition, phương án keyring và mục tiêu khôi phục được chọn sau staging spike nào?
7. License Minia/thư viện, quyền xử lý AI và phạm vi redistribution/export cần hồ sơ xác nhận nào?

### Hướng xem xét sau khi vòng giá trị được chứng minh

[inferred] Visual listening, OCR, transcript, benchmarking rộng, BI/API ecosystem và kết nối dữ liệu khảo sát/review có thể mở sau G5. Social publishing, auto-reply, DM, PR distribution, influencer outreach và sales CRM được đưa vào roadmap riêng khi có yêu cầu và cơ chế cấp quyền tương ứng.

### Giới hạn bằng chứng khảo sát

- Website nhà cung cấp mô tả năng lực công bố và module thương mại, cần demo/hợp đồng để xác nhận theo từng gói.
- Review công khai đọc được là mẫu định tính. Các mẫu Talkwalker nêu trong tài liệu có tuổi đời từ 2022 và nhãn incentivized; vnSocial còn thiếu review độc lập đủ rõ.
- Khảo sát này đọc nguồn công khai, chưa có phiên dùng thử có đăng nhập hoặc benchmark trực tiếp trên dữ liệu của sáu nhà cung cấp.
- Các lỗi anchor PDG đã được giải quyết bằng query file. Slice vẫn có giới hạn số cạnh và được kiểm chứng bằng source; graph không bao phủ đầy đủ DI/job callback.

## 13. Definition of Done

### Hoàn tất kế hoạch

- [x] Người triển khai đọc được baseline, khoảng trống, vai trò, sơ đồ chức năng và hợp đồng dữ liệu trong một tài liệu.
- [x] Mỗi đối thủ có nguồn tính năng, tín hiệu người dùng hoặc ghi rõ thiếu bằng chứng.
- [x] Danh mục được chọn có priority, dependency và tiêu chí nghiệm thu.
- [x] Scope dữ liệu, chất lượng, chi phí và vận hành có gate và chủ sở hữu quyết định.

### Đủ điều kiện phát hành sản phẩm thương mại

- [ ] Một khách hàng thực đi hết onboarding → thu thập → feedback → insight được duyệt → case/action → kết quả/báo cáo.
- [ ] Toàn bộ dữ liệu truy cập/lưu/AI/export thuộc phạm vi đã được xác minh và được trình bày đúng capability.
- [ ] Kiểm tra tenant/grant, CSRF, session, cache, vector, graph, job và artifact đạt trên staging.
- [ ] Bộ nhận diện/nhãn có tập test và số đo đạt ngưỡng đã chốt; chất lượng thiếu mẫu hiển thị rõ.
- [ ] Quota, provider budget, retry, cancel và payment có đối soát và bằng chứng concurrency/idempotency.
- [ ] Gói mua hiển thị quyền lợi, cap, chi phí bổ sung, thời hạn và điều kiện hỗ trợ rõ ràng.
- [ ] User/admin có menu theo mục tiêu, URL riêng, role guard, mobile và trạng thái tải/lỗi được kiểm chứng.
- [ ] Pipeline CI có SQL integration 0 skip, release package và staging smoke đạt.
- [ ] Backup/restore, keyring rollout, alerting và runbook đã được diễn tập.
- [ ] Pilot chứng minh được hành động hữu ích, chi phí và khả năng hỗ trợ trước khi tăng quy mô.

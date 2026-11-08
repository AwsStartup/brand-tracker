# Nghiên cứu repo và kế hoạch thu thập social ổn định cho BrandTracker

> Ngày khảo sát08/11/2026. Baseline `ca6d855ff8041de3f4e38d3bd8aa709068c5c9a4`. GitNexus1.6.12, index cùng HEAD, runner identity schema4 current và incompleteReasons rỗng.
> Evidence provenance schema2. Global dirty digest `0a9c85780067d9afcd0764f307b60891e3cee927ee11eaeb5ec7826d10fd82cd`,13 cited paths. Tài liệu được ghi qua safe plan writer.
> Quyết định của user ưu tiên hoàn toàn nguồn miễn phí. Pilot Facebook, TikTok, YouTube, dữ liệu public, thương hiệu AWS, FPT Software, FPT University.

## 1. Mục tiêu và mức kiểm chứng

Thu thập hội thoại đúng thương hiệu, giữ cây reply và bằng chứng, giảm yêu cầu lặp gây quá tải, có tiến độ khôi phục được. Kết quả phục vụ đánh giá khen/chê, phát hiện vấn đề và hành động có căn cứ.

[verified] Đã lấy HEAD của17 repo qua Git public, đọc README và16 file license root. Đã đọc thêm9 file code/docs thuộc6 repo để kiểm tra queue, continuation, comment và lỗi. Đây là khảo sát mã/tài liệu. Tỷ lệ checkpoint, throughput và độ đầy đủ là các chỉ số phải đo trong pilot.

Checkpoint nền tảng là yêu cầu xác minh hoặc hạn chế truy cập. Job chuyển sang chờ xác minh hoặc chờ cooldown tương ứng. Điểm lưu tiến độ của worker gồm cursor, ID đã xử lý, revision và retry deadline được lưu bền để khôi phục công việc.

## 2. Hiện trạng project

- [verified] `SourceCollector.CollectAsync` có budget, cursor, Partial, kiểm tra cross-thread và transaction Serializable lưu rows/cursor/quyền vào workspace. Khi tràn giữa trang, cursor cũ được giữ để resume và dedupe. [SourceCollector](../../backend/src/TopProblem.Infrastructure/SourceCollector.cs#L10).
- [verified] `SourceHttp` có semaphore/pacing theo instance, tối đa ba attempt, Retry-After, xử lý403 và429. Thời gian chờ trên30 giây được đưa thành lỗi nguồn. [SourceHttp](../../backend/src/TopProblem.Infrastructure/SourceHttp.cs#L21).
- [verified] DI tạo nhiều SourceHttp dùng chung Facebook session cho client, resolver và PostDetailsSource. [Program](../../backend/src/TopProblem.Api/Program.cs#L132).
- [inferred] Các instance có đồng hồ pacing riêng. Nhiều client/replica có thể tiêu thụ tổng tải vượt giá trị RequestsPerMinute của từng instance. Cooldown trong SourceHttp hiện ở bộ nhớ.
- [verified] YouTubeClient đọc watch HTML và Innertube config. TikTokClient dùng public web comment endpoint với root/reply cursor version1. [YouTube](../../backend/src/TopProblem.Infrastructure/YouTubeClient.cs#L17). [TikTok](../../backend/src/TopProblem.Infrastructure/TikTokClient.cs#L18).
- [verified] `BrandIdentityRules.Match` có Related/Ambiguous/Unrelated, alias được duyệt, domain/context/exclusion và kế thừa parent một đối tượng. Worker live dùng snapshot để chọn một query/nguồn rồi lấy URL giới hạn. Đoạn chọn URL đã đọc chưa áp dụng Match trên từng candidate. [Identity](../../backend/src/TopProblem.Infrastructure/BrandIdentityRules.cs#L94). [Live worker](../../backend/src/TopProblem.Api/LiveResearchEndpoints.cs#L220).

## 3. Kiến trúc mục tiêu và ranh giới

.NET/Hangfire/SQL chịu trách nhiệm tài khoản, hạn mức, job, cursor, admission và nhãn. Adapter nguồn trả dữ liệu chuẩn hóa cùng trạng thái quan sát. Worker Playwright/Crawlee phục vụ các bước browser cần thiết theo capability của nguồn.

```mermaid
flowchart TD
    A[Hồ sơ brand và query đã duyệt] --> B[Discovery theo capability và budget]
    B --> C[Canonical URL và chống trùng ID]
    C --> D[Governor chung và cooldown bền]
    D --> E[Adapter API hoặc public browser]
    E --> F[Transaction nội dung cursor và admission]
    F --> G[Lọc brand chất lượng ngữ cảnh]
    G --> H[Người duyệt và snapshot bằng chứng]
    H --> I[AI phân tích có dẫn chứng]
    G --> J[Lab với nhãn và nguồn gốc]
```

Schema adapter đề xuất có platform, provider, externalId, postId, parentId, canonicalUrl, publishedAt, fetchedAt, sourceRevision, metrics, cursorVersion và coverage. Counter được ghi với observedAt và trạng thái known/unknown. Raw content và nhãn suy ra có vòng đời riêng.

[inferred] Thay thư viện crawl chỉ giải quyết một phần parser/transport. Governor, điểm lưu tiến độ, capability và phép đo chất lượng là phần dùng chung giữa các adapter.

## 4. Kết quả GitNexus và nghiên cứu GitHub

### 4.1. Tác động trong repo

- [graph] `impact(SourceHttp.SendAsync, upstream, depth3)` có CRITICAL,8 direct callers,10 processes. Các direct callers gồm Facebook.FetchAsync, HackerNews.ListAsync, FacebookSessionContext.FormAsync, PostDetailsSource.FetchWithUrlAsync, SourceHttp.GetJsonAsync, Threads.FetchQuery, TikTok.FetchAsync và YouTube.FetchAsync.
- [graph] `impact(SourceCollector.CollectAsync, upstream, depth3)` có HIGH,20 direct dependents,1 process. Có CrawlJob.RunAsync và các regression về Facebook, URL resolution, HackerNews, MultiSource, OwnedCrawlAdmission, OwnedCrawlWorkspace, ScheduledObservation, SourceRefresh, ThreadRefresh, Threads và TikTok. SourceRefresh còn có helper RunAsync.
- [graph] `impact(BrandIdentityRules.Match, upstream, depth3)` có MEDIUM,12 direct dependents. Có API Preview và11 test cases trong BrandIdentityRulesTests. Các cạnh động của CollectAsync/Match là lower-bound, đã đối chiếu source.
- [verified] CrawlJob dispatch Reddit/shared collector và tắt AutomaticRetry. LiveResearchJob được enqueue từ endpoint và MaintenanceJob. Context RunAsync tại file live trả Symbol not found. Phần live này dùng bằng chứng source thay cho suy luận từ graph. [Jobs](../../backend/src/TopProblem.Api/Jobs.cs#L7).

### 4.2. Ma trận17 repo

Các pin trong bảng là HEAD quan sát trong lượt này. License code và quyền sử dụng dữ liệu là hai mục kiểm tra trong adapter manifest. Năng lực trong bảng là quan sát từ source/docs, chưa phải số đo vận hành.

| Repo và pin HEAD | License đã đọc | Khả năng và giới hạn | Chọn lọc cho BrandTracker |
|---|---|---|---|
| [apify/crawlee · 31467aada097](https://github.com/apify/crawlee/tree/31467aada097da7acd3a25dc0e6d06ad8fa2a5d9) | Apache-2.0 | Hàng đợi bền, giới hạn tải, retry và Playwright/HTTP. Mã có sameDomainDelaySecs và maxRequestsPerMinute. | Ứng viên worker browser. Chạy spike trên public URL sau bộ điều phối chung. |
| [microsoft/playwright · 07c7069cdbb1](https://github.com/microsoft/playwright/tree/07c7069cdbb1f5c7331d3f4d2abd864dcfde745a) | Apache-2.0 | Browser automation. Project đã có Playwright1.63 trong native-search. | Nền browser hiện có để kiểm chứng adapter và phân biệt trang nội dung với trang xác minh. |
| [scrapy/scrapy · 1bc0473909e4](https://github.com/scrapy/scrapy/tree/1bc0473909e4e5a3d0b62710715b6383c5641765) | BSD-3-Clause | HTTP crawler, AutoThrottle, JOBDIR lưu queue/dupe/state. Resume có điều kiện dừng sạch và cùng phiên bản. | Ứng viên web/forum HTTP khi cần nhiều domain. |
| [googleapis/google-api-dotnet-client · f277c10b59de](https://github.com/googleapis/google-api-dotnet-client/tree/f277c10b59de4e2f0e715c3896d624afb23e5ada) | Apache-2.0 | Client .NET cho Google APIs. YouTube Data API có commentThreads và comments theo parentId. | Ưu tiên nguồn YouTube API với key và quota miễn phí của project. |
| [LuanRT/YouTube.js · ec7ef07aa194](https://github.com/LuanRT/YouTube.js/tree/ec7ef07aa194e7ecc58634f27932fed1164ebb8f) | MIT | Innertube, getComments và getContinuation được xác minh trong source. | Đối chứng adapter YouTube public hiện có trong pilot có giới hạn. |
| [egbertbouman/youtube-comment-downloader · 3f557bc8023d](https://github.com/egbertbouman/youtube-comment-downloader/tree/3f557bc8023d9e3ab9edda93bcd516ca2b33d3c1) | MIT | Comment/reply dạng JSONL. Source trả object rỗng khi403/413. | Tham khảo parser và fixture. Wrapper phải chuyển lỗi/rỗng bất thường thành trạng thái nguồn. |
| [yt-dlp/yt-dlp · 412e7f0a4b05](https://github.com/yt-dlp/yt-dlp/tree/412e7f0a4b0588fe884a02b344ac66a06538475b) | Unlicense, release bundle có giấy phép bổ sung | Có tùy chọn comment. README nêu các binary bundle có thành phần GPLv3+ và giấy phép khác. | Tham khảo metadata. Giá trị chính của pilot nằm ở hội thoại và cây reply. |
| [davidteather/TikTok-Api · 99630590a2e2](https://github.com/davidteather/TikTok-Api/tree/99630590a2e24997f69822b0541f396424f44d40) | MIT | Có video.comments. Source search.py tại pin chỉ mô tả search user, các loại khác cần auth. README dùng browser session/ms_token. | Pilot comment của video public đã biết. Discovery video cần adapter kiểm chứng riêng. |
| [kevinzg/facebook-scraper · 567711fbab3e](https://github.com/kevinzg/facebook-scraper/tree/567711fbab3e014504a1d4f33f882c2b29d71584) | MIT | README có bài public, comment/reply, cookies tùy trường hợp. | Tham khảo parser và đối chứng public URL. Khả năng vận hành cần pilot riêng. |
| [instaloader/instaloader · 7acd1b6a75d9](https://github.com/instaloader/instaloader/tree/7acd1b6a75d9964b6e7bf91c0769e172e2a64359) | MIT | Công cụ Instagram, metadata/content và chức năng liên quan session. | Nguồn mở rộng sau pilot. Kiểm tra endpoint comment, điều kiện truy cập và phạm vi quyền khi chọn. |
| [vladkens/twscrape · d26aac09325b](https://github.com/vladkens/twscrape/tree/d26aac09325b7873a62c3a6ec92e7dea3c277051) | MIT | README có X search/GraphQL, account pool và session SQLite. | Phạm vi sau pilot khi có cơ chế truy cập được chủ tài khoản phê duyệt. |
| [praw-dev/praw · 31734814d064](https://github.com/praw-dev/praw/tree/31734814d064948a131947bf9d743f8a7792ec4f) | BSD-2-Clause | Client Python cho Reddit API. | Phương án Reddit theo quyền API được cấp. Điều kiện sử dụng thương mại/dữ liệu cần xác minh. |
| [ArthurHeitmann/arctic_shift · 7752f2d2c4e4](https://github.com/ArthurHeitmann/arctic_shift/tree/7752f2d2c4e450a0c333e165a70d270e75b6cfa4) | Chưa xác minh license code | Archive Reddit. README đã đọc, chưa tìm thấy LICENSE theo các tên root chuẩn được thử. | Đánh giá API archive và điều kiện dữ liệu riêng. Pin này chưa đủ bằng chứng cho quyết định nhúng source. |
| [NanmiCoder/MediaCrawler · ded4273a6437](https://github.com/NanmiCoder/MediaCrawler/tree/ded4273a64373004f855c38b34fa8e457e9197e4) | NON-COMMERCIAL LEARNING LICENSE1.1 | Có các nền tảng Trung Quốc và comment. LICENSE yêu cầu đồng ý bằng văn bản cho mục đích thương mại. | Loại khỏi lựa chọn nền tảng thương mại theo license đã đọc. Douyin được đánh giá riêng với TikTok. |
| [rapidfuzz/RapidFuzz · 1d7d2f071c30](https://github.com/rapidfuzz/RapidFuzz/tree/1d7d2f071c30f376bf47b76e06815f870ac420f8) | MIT | So khớp chuỗi gần đúng. | Gợi ý typo/alias để người duyệt chấp nhận. Tên ngắn như AWS cần context. |
| [ekzhu/datasketch · c7eaaeea3f39](https://github.com/ekzhu/datasketch/tree/c7eaaeea3f39909f906a9cf8ad4d21a878cb4e07) | MIT | MinHash/LSH cho nhóm văn bản gần trùng. | Tạo cluster lặp. Duy trì ID, tác giả và metric riêng của từng bình luận. |
| [UKPLab/sentence-transformers · d936d0bd9a48](https://github.com/UKPLab/sentence-transformers/tree/d936d0bd9a484614e047f9dd1214711a904f562e) | Apache-2.0 | Thư viện embedding chạy local. License model weights phụ thuộc model được chọn. | Thử semantic relevance sau khi có corpus Việt đã gán nhãn và baseline rule-based. |


### 4.3. Những giới hạn làm thay đổi lựa chọn

[verified] YouTube `commentThreads.list` và `comments.list` có phân trang, mỗi method được tài liệu hiện hành ghi quota cost1 unit. Tài liệu resource nêu replies trong commentThread có thể là một phần, cần comments.list theo parentId khi cần đầy đủ phần API trả được. Quota discovery được cấu hình theo bucket của project. [CommentThreads](https://developers.google.com/youtube/v3/docs/commentThreads/list). [Comments](https://developers.google.com/youtube/v3/docs/comments/list). [Resource reference](https://developers.google.cn/youtube/data/reference/rest).

[verified] TikTok FAQ cập nhật01/09/2026 loại trừ creator/advertiser/commercial user khỏi Research Tools. Research API có khả năng dữ liệu public nhưng điều kiện này ảnh hưởng trực tiếp tới BrandTracker thương mại. [FAQ TikTok](https://developers.tiktok.com/docs/en/research-api-faq).

[verified] Source TikTok-Api tại pin quan sát mô tả search_type chỉ hỗ trợ user. Video.comments là đường khác đã có trong source. Pilot cần tách discovery video và lấy comment theo video ID. [Search source](https://github.com/davidteather/TikTok-Api/blob/99630590a2e24997f69822b0541f396424f44d40/TikTokApi/api/search.py). [Comment source](https://github.com/davidteather/TikTok-Api/blob/99630590a2e24997f69822b0541f396424f44d40/TikTokApi/api/video.py).

[verified] Fetch tài liệu Meta chính thức trả429 trong lượt này. Eligibility/permissions của API Facebook hiện tại còn cần xác minh bằng tài liệu chính thức và app thực tế. Public URL pilot sẽ ghi chính xác kết quả Accessible, AuthRequired, ChallengeRequired, RateLimited hoặc Unavailable.

[verified] GitHub REST metadata cũng hết hạn mức trong lượt khảo sát. Pin/code/license được thu thập qua public Git và raw files. Tuổi maintenance và star count chưa có dữ liệu tin cậy để chấm điểm.

### 4.4. Chốt shortlist miễn phí

1. Ưu tiên YouTube Data API adapter theo quota miễn phí, với Google .NET client là ứng viên tích hợp. Đối chứng bằng YouTube.js/parser hiện hữu khi capability public phù hợp.
2. Pilot public Facebook URL bằng adapter hiện tại và mẫu parser facebook-scraper, sau đó đo lỗi và completeness theo cùng schema.
3. Pilot public TikTok video đã biết bằng adapter hiện tại/TikTok-Api, kiểm chứng cả root và reply. Discovery chạy trong adapter native search có capability rõ ràng.
4. Spike Crawlee cho queue/browser orchestration với profile budget giống worker Playwright hiện có. Quyết định đưa vào runtime dựa trên số đo và khả năng khôi phục.
5. RapidFuzz và datasketch là ứng viên cho typo suggestion và near-duplicate clusters. Sentence-transformers là lô semantic local sau corpus đã gán nhãn.

## 5. Ràng buộc statement-level PDG

[graph] `pdg_query(controls, SourceCollector.cs)` trả124 quan hệ điều khiển, gồm cancel/budget/cursor và các nhánh cập nhật trạng thái. `pdg_query(flows, SourceCollector.cs, run)` trả22 quan hệ dữ liệu từ run tới guard, routing và state mutations.

[verified] Source xác nhận thứ tự lấy trang, kiểm tra payload, mở transaction, upsert, cập nhật cursor/budget, SaveChanges, AdmitPage, Commit. Check quyền có trước request và trong admission. [Collector](../../backend/src/TopProblem.Infrastructure/SourceCollector.cs#L23).

[inferred] Retry/cooldown mới phải tính từng attempt vào budget. Cursor chỉ tiến sau transaction thành công. Trang xử lý một phần cần replay có dedupe. Hủy hoặc thu hồi quyền phải ngăn việc admission của trang vừa fetch. Những ràng buộc này trở thành test chặn release.

## 6. Thay đổi đề xuất

### 6.1. Governor và trạng thái nguồn

`SourceHttp.SendAsync` nhận governor dùng chung, có tương thích constructor cũ. Khóa theo provider, host và phạm vi credential, kết hợp công bằng theo workspace. Registry SQL có lease, fencing revision, nextAllowedAt, cooldownUntil, reason và policyRevision. Đồng hồ dùng UTC và phép cập nhật atomic để nhiều worker cùng tuân thủ lịch.

429 áp dụng Retry-After theo seconds/date. Header reset được diễn giải theo contract của từng provider.429, timeout/5xx, auth, challenge và schema-change có bộ đếm và cơ chế xử lý riêng. Job mang deferred metadata cùng retry deadline lưu bền. Việc thêm auto-resume cập nhật cả MaintenanceJob và endpoint resume để mọi đường chạy đều kiểm tra notBefore và quyền hiện hành.

Compatibility dùng các trạng thái CrawlRun hiện có cùng reason/deferred metadata versioned. UI hiển thị chờ cooldown, cần kết nối/xác minh, quota hết, dữ liệu một phần và parser thay đổi. Thao tác xác minh thuộc chủ tài khoản. Policy browser nhận biết challenge và tạm dừng. Budget và số attempt giới hạn theo server policy.

### 6.2. Các layer lọc

| Lớp | Xử lý | Đầu ra lưu được và cách kiểm tra |
|---|---|---|
| L0 · Quyền và capability | Workspace/admission, source enabled, public URL, host hợp lệ, loại search và sort/time nguồn hỗ trợ | Capability snapshot, reason code, policy revision. URL riêng tư/khác host dừng trước request. |
| L1 · Discovery | Tên chuẩn, approved aliases, domain, tên sản phẩm kèm brand/context. Mỗi query có provenance. Union theo ID, cân đối query chính và biến thể | Query revision, rank gốc, lý do trùng, budget còn lại. Candidate alias đi vào hàng duyệt. |
| L2 · Toàn vẹn | Parse schema, canonical ID, parent/post boundary, cursor tiến triển, dedupe exact. PublishedAt/fetchedAt/metricObservedAt riêng | Raw/source revision, coverage, missing parent, partial reason. Giữ unknown cho metric chưa có. |
| L3 · Đúng thương hiệu | Tái sử dụng Match và snapshot profile. Kết quả Related/Ambiguous/Unrelated có reason. Reply kế thừa parent khi chỉ một mục tiêu rõ | Matched terms, context, exclusions, inheritedParent, multipleTargets, profileRevision. Ambiguous đi vào hàng xem xét. |
| L4 · Chất lượng và lặp | Empty, URL spam, gần trùng, cùng tác giả lặp. Cluster các bản gần nhau, giữ bằng chứng từng bản | ClusterId, quality signals, representativeId và count. Phản hồi ít like vẫn có thể có giá trị. |
| L5 · Chủ đề và phản hồi | Tiếng Việt, intent complaint/praise/question/suggestion, aspect sản phẩm/giá/hỗ trợ, sentiment đa nhãn và Unknown | Rule/model version, confidence được hiệu chỉnh, input revision, reason/evidence. Từ phủ định và slang giữ ngữ cảnh. |
| L6 · Duyệt và điều kiện AI | Xem parent/context, chỉnh nhãn, exclude/include, chốt snapshot đúng brand và source revision | Quyết định người duyệt tách nhãn nguồn/quy tắc/AI. AI đọc snapshot được phép và trích dẫn evidence IDs. |
| L7 · Lab và quan sát | Hiển thị lọc theo nguồn, brand status, chất lượng, chủ đề, intent, sentiment, người duyệt và fresh/stale | Mỗi điểm có lineage và lý do. Thống kê ghi rõ phần dữ liệu đang được cấp quyền/đã tải. |

[inferred] Chiến lược thu thập hai lượt giúp phân bổ budget. Lượt đầu lấy metadata và mẫu comment để nhận diện đối tượng. Lượt sâu lấy replies/context cho bài phù hợp hoặc đáng xem xét. Các job đều giữ trạng thái phạm vi mẫu. Câu hỏi và phản hồi khen được bảo toàn trong bộ dữ liệu đánh giá vấn đề.

### 6.3. Các brand pilot và quy tắc chống nhầm

- AWS gồm tên đầy đủ Amazon Web Services, AWS có context cloud và các domain được duyệt. S3/Lambda riêng lẻ đi cùng ngữ cảnh để xét đúng sản phẩm. Chỉ so khớp substring với `aws` dễ nhận nhầm một phần của từ khác.
- FPT Software gồm tên đầy đủ, FSOFT đã được duyệt và context dịch vụ phần mềm. FPT Telecom, FPT IS và FPT University được mô tả là các đối tượng khác trong hồ sơ.
- FPT University gồm Đại học FPT, FPT University, campus và context tuyển sinh/học phí theo cấu hình đã duyệt. `FPT` riêng lẻ đi vào vùng mơ hồ.
- Một bài nhắc nhiều đơn vị giữ danh sách đối tượng và reason. Reply chung kiểu “ở đó thế nào” cần đọc parent và quyết định phù hợp. [Các ca hiện có](../../backend/tests/TopProblem.Tests/BrandIdentityRulesTests.cs#L29).

### 6.4. Admin và user

Admin cấu hình capability, concurrency, request/page/comment budgets, cooldown, adapter pin/version, lưu giữ dữ liệu, policy/filter revision và đánh giá corpus. Cấu hình có preview, audit và rollback. Các giá trị nhạy cảm được tham chiếu qua secretRef, quyền CRM vẫn kiểm tra owner/workspace.

User chọn brand/profile đã duyệt, nguồn, phạm vi thời gian mà nguồn hỗ trợ, lịch thu thập và ngân sách của gói. User thấy tiến độ, số đã lấy, phần chưa lấy và nút xử lý chờ/cần xác minh. Từ màn hội thoại sang sàng lọc, snapshot và Lab có cùng evidence IDs.

### 6.5. Model dữ liệu và độ chính xác

Các model dự kiến mới gồm SourceCollectionPolicy, SourceGovernorState, CollectionAttempt và BrandContentAssessment. Migration additive, có foreign keys/revision/index/idempotency. `BrandContentAssessment` gắn workspace, brand, contentId, sourceRevision, profileRevision, method và labels/reasons. Điều kiện truy cập được chiếu từ corpus/admission có sẵn.

Near-duplicate tạo cluster và representative theo revision. Counter sentiment dùng số bản gốc và số cluster với nhãn riêng. Embedding model hoặc thư viện mới đi qua kiểm tra license code/weights, corpus tiếng Việt và giới hạn RAM/CPU trên MacM1.

## 7. Thứ tự triển khai

| Lô | Trạng thái | Deliverable và gate |
|---|---|---|
| R0 · Khảo sát | Hoàn thành trong lượt này |17 repo pin, license/capability matrix, source seams và kế hoạch miễn phí. |
| R1 · Baseline quan sát | Chưa triển khai | Adapter outcome chuẩn, capability matrix, dashboard403/429/challenge/parse/partial. Test giả lập lỗi, corpus trước/sau, giá trị unknown. |
| R2 · Điều phối ổn định | Chưa triển khai | Governor shared, cooldown bền, retry budget, lease/fencing và resume đúng deadline. Test restart, hai worker, revoke/cancel, retry trùng. |
| R3 · YouTube ưu tiên | Chưa triển khai | API key thuộc quota miễn phí, replies theo parent, paging và metrics. Đối chứng Innertube trên các URL public được chọn. Báo riêng quota và truy cập nội dung. |
| R4 · Brand layers | Chưa triển khai | Snapshot nhiều query có bounds, gate candidate, assessment versioned, queue mơ hồ, cluster lặp và UI preview. Bộ mẫu AWS/FPT Software/FPT University. |
| R5 · Facebook/TikTok và browser | Chưa triển khai | Pilot known public URLs, đo root/reply, source errors, parser fixtures. Spike Crawlee có cùng budget. Quyết định adoption từ kết quả. |
| R6 · Vận hành và Lab | Chưa triển khai | Admin policy rollout/audit, dry-run, graph lineage/layers, benchmark báo cáo và triển khai theo từng nguồn. |

Giới hạn1query/nguồn của snapshot live hiện hành được nâng có version và migration contract ở R4. UI preview hiện có nhiều seed là nguồn dùng lại. Bản ghi collection cũ tiếp tục đọc được theo version đã lưu.

## 8. Kiểm thử và tiêu chí đo

- Nâng các ca có sẵn trong MultiSourceTests, BrandIdentityRulesTests, BrandCollectionSnapshotTests, NativeSearchTests, OwnedCrawlWorkspaceTests, SourceRefreshTests và các platform tests. Ca hiện có kiểm tra429/Retry-After và403 một request. [MultiSourceTests](../../backend/tests/TopProblem.Tests/MultiSourceTests.cs#L69).
- Thêm SourceGovernorTests và SourceGovernorSqlTests, kiểm tra hai instance cùng provider, hai replica dùng SQL, HTTP-date Retry-After, long cooldown qua restart, clock skew, retry budget, stale lease và quyền bị thu hồi giữa trang.
- Thêm YouTubeApiTests với root/reply pagination, replies subset, disabled comments, quota exhaustion, cursor invalidation và metric null/zero. Đối chiếu cùng output contract với adapter cũ.
- Thêm BrandCollectionLayerTests và SourcePolicyApiTests. Input thiếu profile/multi-brand/candidate alias/spam/sarcasm, đổi source revision, user khác brand và audit rollback phải có ca cụ thể.
- Browser kiểm tra trạng thái chờ/cần xác minh/partial, lọc có lý do, nguồn không hỗ trợ sort/time, hàng mơ hồ và đúng snapshot AI. Fixture phản hồi chứa HTML và prompt injection được hiển thị/phân tích như dữ liệu nguồn.

[assumed] Pilot chất lượng dùng ít nhất300 phản hồi gán nhãn,100 mỗi brand, có Related/Ambiguous/Unrelated và chia holdout theo bài/thời gian. Mục tiêu đề xuất Related precision≥95% và recall≥90% trên tập mẫu đã gán nhãn. Ngưỡng được hiệu chỉnh theo holdout, báo thêm confusion matrix, abstention và khoảng tin cậy. Đây là mục tiêu nghiệm thu, cần đo thực nghiệm.

Chỉ số collector gồm successful public pages/attempt, challenge/auth-required/429/5xx/schema rates, loaded root/reply, missing-parent, duplicate, recovered-after-restart, p50/p95 time và accepted-relevant-comments/request. Completeness chỉ công bố theo phạm vi API/cursor quan sát được. Khi thiếu ground truth, báo unknown.

Lệnh xác minh hiện có gồm `./scripts/dev.sh test`, `node --test frontend/tests/*.test.cjs` và `python3 -m unittest discover -s tools/research-evaluation -v`. Mỗi lô mới chạy fixtures trước, rồi pilot công khai có bounds. Baseline hiện tại815 .NET/SQL,34 JS và62 evaluation đã đạt ở lô graph trước, các con số đó được dùng làm mốc hồi quy.

## 9. Rủi ro và kế hoạch bao phủ

SourceHttp là CRITICAL qua8 direct callers đã liệt kê ở §4. R2 chạy lại platform và session/detail/redirect tests cùng budget. SourceCollector có20 direct dependents gồm production dispatcher và các SQL ownership/resume tests. Cả tập hồi quy này là gate cho thay đổi trang/cursor. Matcher có12 direct dependents được bao phủ bởi Preview API và11 ca identity đã định danh.

Các job live được kiểm tra từ source do graph chưa resolve được RunAsync. Khi thực thi phải làm lại impact và đọc đúng source tại HEAD mới. Kiểm tra quan hệ mutation/admission bằng source và SQL tests trước khi đưa governor vào request path.

Quota miễn phí có giới hạn theo provider/project. Chính sách quyền và layout public có thể đổi. Các library có pin/license phù hợp vẫn cần benchmark dữ liệu. Phiên bản cursor, thời gian publish/collect/metric, tombstone/retention và quyền workspace là các điểm chặn release. Admin policy được áp dụng qua revision để tránh một job chạy bằng nhiều cấu hình ngầm.

## 10. File dự kiến thay đổi khi triển khai

| File hoặc khu vực | Symbol và trách nhiệm |
|---|---|
| backend/src/TopProblem.Infrastructure/SourceHttp.cs | SendAsync và GetRedirectPageAsync dùng governor, chuẩn hóa outcome và retry semantics. |
| backend/src/TopProblem.Infrastructure/SourceCollector.cs | CollectAsync lưu deferred metadata cùng cursor/budget và kiểm tra quyền trước request/admission. |
| backend/src/TopProblem.Api/LiveResearchEndpoints.cs | LiveResearchJob.RunAsync nối capability và kết quả relevance theo snapshot version. |
| backend/src/TopProblem.Api/Jobs.cs | CrawlJob/MaintenanceJob kiểm tra retry deadline và policy trước resume. |
| backend/src/TopProblem.Infrastructure/BrandIdentityRules.cs | Tái sử dụng Match/QuerySeeds, chỉ mở rộng khi ca hồi quy chứng minh cần. |
| backend/src/TopProblem.Api/Program.cs | Wiring governor chung và adapter theo capability. |
| backend/src/TopProblem.Infrastructure/CollectionGovernor.cs | File mới dự kiến, policy/lease/cooldown và clock abstraction. |
| backend/src/TopProblem.Infrastructure/CollectionPolicyModel.cs | File mới dự kiến, EF mapping và dữ liệu operational/assessment versioned. |
| backend/src/TopProblem.Infrastructure/YouTubeApiClient.cs | File mới dự kiến, official API adapter và paging roots/replies. |
| tools/native-search/providers.cjs | Capability discovery và provenance chuẩn, kết quả phân loại trang. |
| backend/tests/TopProblem.Tests/ và frontend/tests/ | Các tests cụ thể ở §8. |

## 11. Implementation context

```json
{
  "implementation_context": {
    "task_summary": "Free-first public social collection research and staged reliable collection plus brand-filter layers",
    "acceptance_criteria": [
      "R0 research completed with17 pinned repos and16 verified root licenses",
      "Rate limits/cooldowns shared and persisted before expanded load",
      "Cursor/source/brand provenance and private workspace admission preserved",
      "Pilot accuracy measured on AWS, FPT Software and FPT University",
      "Challenge and partial results represented explicitly"
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "ca6d855ff8041de3f4e38d3bd8aa709068c5c9a4",
      "generated_plan_path": "docs/plans/2026-11-08-gitnexus-plan-resilient-social-collection.md",
      "global_dirty_digest": {
        "algorithm": "sha256",
        "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
        "value": "0a9c85780067d9afcd0764f307b60891e3cee927ee11eaeb5ec7826d10fd82cd"
      },
      "cited_path_manifest": [
        {
          "path": "backend/src/TopProblem.Api/Jobs.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:43e605f8a033594c751621caaea3f1163303c7ef9d456c1eb624d6a6f6c5f9e4",
          "index_digest": "sha256:43e605f8a033594c751621caaea3f1163303c7ef9d456c1eb624d6a6f6c5f9e4",
          "worktree_digest": "sha256:43e605f8a033594c751621caaea3f1163303c7ef9d456c1eb624d6a6f6c5f9e4",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Api/LiveResearchEndpoints.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b1adb387e85d725a7aa88fe56a1cbdae6aa33ed9e9200cb30bd34c9c89ec559d",
          "index_digest": "sha256:b1adb387e85d725a7aa88fe56a1cbdae6aa33ed9e9200cb30bd34c9c89ec559d",
          "worktree_digest": "sha256:b1adb387e85d725a7aa88fe56a1cbdae6aa33ed9e9200cb30bd34c9c89ec559d",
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
          "head_digest": "sha256:f1dca8f67dd473034b3aed5b5a3646ec2b05d33b3131dde25ca0539c19ff2d82",
          "index_digest": "sha256:f1dca8f67dd473034b3aed5b5a3646ec2b05d33b3131dde25ca0539c19ff2d82",
          "worktree_digest": "sha256:f1dca8f67dd473034b3aed5b5a3646ec2b05d33b3131dde25ca0539c19ff2d82",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/BrandIdentityRules.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b704ff3596da3451b30287990f85f5c558133172a39124aac4e07a8ab73f2c82",
          "index_digest": "sha256:b704ff3596da3451b30287990f85f5c558133172a39124aac4e07a8ab73f2c82",
          "worktree_digest": "sha256:b704ff3596da3451b30287990f85f5c558133172a39124aac4e07a8ab73f2c82",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/src/TopProblem.Infrastructure/SourceCollector.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7bf0d52daab3abd268e321aca81a311b6e21a215bcbce8c40f4320a8b7245857",
          "index_digest": "sha256:7bf0d52daab3abd268e321aca81a311b6e21a215bcbce8c40f4320a8b7245857",
          "worktree_digest": "sha256:7bf0d52daab3abd268e321aca81a311b6e21a215bcbce8c40f4320a8b7245857",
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
          "path": "backend/src/TopProblem.Infrastructure/TikTokClient.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:37d45dbe8e8414a0be99c51aa1b7627ad2998dbaa911516a5478ac1dede22d6c",
          "index_digest": "sha256:37d45dbe8e8414a0be99c51aa1b7627ad2998dbaa911516a5478ac1dede22d6c",
          "worktree_digest": "sha256:37d45dbe8e8414a0be99c51aa1b7627ad2998dbaa911516a5478ac1dede22d6c",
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
          "path": "backend/tests/TopProblem.Tests/BrandIdentityRulesTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:8c9614525ec4b2bb4f6a2f53d271afa09c9048db68f76d1853cc6c832baa7fda",
          "index_digest": "sha256:8c9614525ec4b2bb4f6a2f53d271afa09c9048db68f76d1853cc6c832baa7fda",
          "worktree_digest": "sha256:8c9614525ec4b2bb4f6a2f53d271afa09c9048db68f76d1853cc6c832baa7fda",
          "untracked_digest": "absent"
        },
        {
          "path": "backend/tests/TopProblem.Tests/MultiSourceTests.cs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:90ef09156560dd422be436ec273c56b54998647c5ff9d72555071615c6a273b7",
          "index_digest": "sha256:90ef09156560dd422be436ec273c56b54998647c5ff9d72555071615c6a273b7",
          "worktree_digest": "sha256:90ef09156560dd422be436ec273c56b54998647c5ff9d72555071615c6a273b7",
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
          "path": "tools/native-search/package.json",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:376bbeaf45d1aac009232d73a3c2724c904c920946c5308e2d8786e7467d294e",
          "index_digest": "sha256:376bbeaf45d1aac009232d73a3c2724c904c920946c5308e2d8786e7467d294e",
          "worktree_digest": "sha256:376bbeaf45d1aac009232d73a3c2724c904c920946c5308e2d8786e7467d294e",
          "untracked_digest": "absent"
        },
        {
          "path": "tools/native-search/providers.cjs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d17388f63b9db43aa298896bc46d7622bb8bfb52b44144b9c3b8951098b7eb20",
          "index_digest": "sha256:d17388f63b9db43aa298896bc46d7622bb8bfb52b44144b9c3b8951098b7eb20",
          "worktree_digest": "sha256:d17388f63b9db43aa298896bc46d7622bb8bfb52b44144b9c3b8951098b7eb20",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "SourceHttp.SendAsync",
        "file": "backend/src/TopProblem.Infrastructure/SourceHttp.cs",
        "lines": "56-88",
        "role": "per-instance pacing and retry"
      },
      {
        "symbol": "SourceCollector.CollectAsync",
        "file": "backend/src/TopProblem.Infrastructure/SourceCollector.cs",
        "lines": "10-96",
        "role": "atomic content/cursor/admission"
      },
      {
        "symbol": "BrandIdentityRules.Match",
        "file": "backend/src/TopProblem.Infrastructure/BrandIdentityRules.cs",
        "lines": "94-105",
        "role": "context-aware brand classification"
      },
      {
        "symbol": "LiveResearchJob.RunAsync",
        "file": "backend/src/TopProblem.Api/LiveResearchEndpoints.cs",
        "lines": "166-292",
        "role": "source-derived query snapshot and bounded live collection"
      }
    ],
    "related_symbols": [
      {
        "symbol": "CrawlJob.RunAsync",
        "relationship": "dispatches SourceCollector or ThreadCollector",
        "relevance": "automatic retry currently0"
      },
      {
        "symbol": "MaintenanceJob.RunAsync",
        "relationship": "requeues old Queued jobs",
        "relevance": "must account for durable notBefore on resume"
      },
      {
        "symbol": "BrandIdentityRules.QuerySeeds",
        "relationship": "approved alias/context queries",
        "relevance": "reuse before multi-query version expansion"
      }
    ],
    "execution_path": [
      "approved brand snapshot",
      "capability-aware discovery",
      "canonical dedupe",
      "shared gate",
      "platform adapter",
      "atomic raw/cursor/admission",
      "versioned relevance and quality",
      "manual snapshot",
      "AI and graph lineage"
    ],
    "pdg_constraints": [
      {
        "description": "run state and cancel/access guards control source page work",
        "affected_statements": [
          "backend/src/TopProblem.Infrastructure/SourceCollector.cs:23",
          "backend/src/TopProblem.Infrastructure/SourceCollector.cs:26",
          "backend/src/TopProblem.Infrastructure/SourceCollector.cs:46"
        ],
        "implementation_consequence": "deferred requests recheck current permissions and cancellation"
      },
      {
        "description": "source cursor and content admission are saved within same transaction",
        "affected_statements": [
          "backend/src/TopProblem.Infrastructure/SourceCollector.cs:69",
          "backend/src/TopProblem.Infrastructure/SourceCollector.cs:75",
          "backend/src/TopProblem.Infrastructure/SourceCollector.cs:77"
        ],
        "implementation_consequence": "advance cursor only with durable page/admission and retain partial-page replay"
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "atomic page storage and workspace grant",
        "example_location": "backend/src/TopProblem.Infrastructure/SourceCollector.cs:54",
        "usage_guidance": "reuse transaction boundary and content IDs"
      },
      {
        "pattern": "approved identity and ambiguous abstention",
        "example_location": "backend/src/TopProblem.Infrastructure/BrandIdentityRules.cs:94",
        "usage_guidance": "reuse current matcher before semantic additions"
      }
    ],
    "files_to_modify": [
      {
        "file": "backend/src/TopProblem.Infrastructure/SourceHttp.cs",
        "symbols": [
          "SendAsync",
          "GetRedirectPageAsync"
        ],
        "intended_change": "shared governor and typed outcomes"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/SourceCollector.cs",
        "symbols": [
          "CollectAsync"
        ],
        "intended_change": "durable deferred metadata, existing atomic page invariants"
      },
      {
        "file": "backend/src/TopProblem.Api/LiveResearchEndpoints.cs",
        "symbols": [
          "LiveResearchJob.RunAsync"
        ],
        "intended_change": "capability/relevance snapshot integration"
      },
      {
        "file": "backend/src/TopProblem.Api/Jobs.cs",
        "symbols": [
          "CrawlJob.RunAsync",
          "MaintenanceJob.RunAsync"
        ],
        "intended_change": "resume deadlines and duplicate queue behavior"
      },
      {
        "file": "backend/src/TopProblem.Api/Program.cs",
        "symbols": [
          "CreateSourceHttp"
        ],
        "intended_change": "shared DI governor"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/CollectionGovernor.cs",
        "symbols": [],
        "intended_change": "proposed new operational governor"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/CollectionPolicyModel.cs",
        "symbols": [],
        "intended_change": "proposed new versioned EF state and assessment mapping"
      },
      {
        "file": "backend/src/TopProblem.Infrastructure/YouTubeApiClient.cs",
        "symbols": [],
        "intended_change": "proposed official API adapter"
      },
      {
        "file": "tools/native-search/providers.cjs",
        "symbols": [],
        "intended_change": "capability and provenance"
      }
    ],
    "tests": [
      {
        "file": "backend/tests/TopProblem.Tests/MultiSourceTests.cs",
        "scenarios": [
          "429 Retry-After and403 no automatic repeat",
          "replayed partial page and unchanged cursor on failure"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/BrandIdentityRulesTests.cs",
        "scenarios": [
          "AWS short aliases and domains",
          "FPT Software vs University vs other units",
          "generic reply in multi-brand post abstains"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/SourceGovernorTests.cs",
        "scenarios": [
          "new test file, shared instances and HTTP-date cooldown",
          "retry budget and stale lease"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/SourceGovernorSqlTests.cs",
        "scenarios": [
          "new test file, two replicas and restart",
          "workspace revocation during fetch"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/YouTubeApiTests.cs",
        "scenarios": [
          "new test file, reply paging/subsets, comments disabled and quota exhausted"
        ]
      },
      {
        "file": "backend/tests/TopProblem.Tests/BrandCollectionLayerTests.cs",
        "scenarios": [
          "new test file, versioned relevance and ambiguous review",
          "duplicate cluster preserves source IDs and metrics"
        ]
      }
    ],
    "verification_commands": [
      "./scripts/dev.sh test",
      "node --test frontend/tests/*.test.cjs",
      "python3 -m unittest discover -s tools/research-evaluation -v"
    ],
    "risks": [
      "SourceHttp CRITICAL direct8 processes10",
      "SourceCollector HIGH direct20 processes1",
      "LiveResearchJob unresolved graph symbol, source-backed seam",
      "free quota and anonymous access may constrain source coverage",
      "Arctic Shift license and current Meta API eligibility unresolved"
    ],
    "assumptions": [
      "API key can be supplied by user for free quota, verify console and bounded request",
      "selected public Facebook/TikTok URLs have enough accessible comments, verify bounded pilot",
      "300 labelled comments can be adjudicated, verify sampling before threshold tuning"
    ],
    "open_questions": [
      "Current Meta API permissions need official verification after429",
      "Arctic Shift code license unresolved",
      "YouTube API key and actual project quotas not yet checked"
    ],
    "avoid": [
      "No paid data provider in selected baseline",
      "No challenge bypass, account rotation or credential sharing",
      "No raw customer corpus or tokens in external tools",
      "No promise of full social coverage or unmeasured checkpoint reduction",
      "No replacement of owned workspace/admission/quota contracts",
      "No production or test code changes in R0 research",
      "No automatic AI analysis outside reviewed evidence path"
    ]
  }
}
```

## 12. Giả định, điểm còn mở và phần tiếp theo

- [assumed] YouTube API key có thể được chủ project cung cấp qua secretRef trong quota miễn phí. Xác minh bằng project quota console và một request công khai có bounds trước khi bật adapter.
- [assumed] Facebook/TikTok có tập URL public đủ để pilot có ích. Khả năng này đo theo từng URL và capability, ghi rõ phần yêu cầu xác minh hoặc bị hạn chế.
- [verified] Quyết định chi phí là ưu tiên hoàn toàn miễn phí. Phạm vi lựa chọn gồm mã nguồn mở, quota API miễn phí và tài nguyên máy hiện có.
- [verified] Meta docs fetch429 và Arctic Shift license code chưa xác minh. Hai mục này cần cập nhật bằng nguồn chính thức trước quyết định tương ứng.
- [assumed] Mẫu300 phản hồi có đủ ví dụ âm/dương/mơ hồ để ước lượng precision/recall. Chốt cách lấy và adjudication trước khi hiệu chỉnh threshold.
- Budget, concurrency và khả năng nhiều query phải có server limits. Retention/xóa dữ liệu phải đối chiếu điều kiện của từng nền tảng trước pilot.
- Mở rộng Instagram, X, Reddit thương mại và crawler browser nhiều domain được tách sau pilot ba nguồn. Timeline cảm xúc theo nhiều quan sát dùng kế hoạch graph riêng.

## 13. Definition of Done

Khảo sát hoàn thành khi có pin17repo, license/capability rõ, quyết định miễn phí,13source-path provenance và danh sách triển khai/kiểm thử. Runtime được nghiệm thu từng lô sau này bằng các tiêu chí dưới đây.

1. Mọi attempt có provider/outcome/retry deadline, số request khớp budget sau retry hoặc restart.
2. Hai worker tuân thủ shared gate. Thu hồi quyền ngăn network/admission và dữ liệu riêng chỉ tới đúng workspace.
3. Resume trang/cursor giữ đầy đủ dữ liệu đã commit và không tạo bản trùng. Comment thiếu/reply thiếu có coverage reason.
4. AWS/FPT Software/FPT University đạt các mục tiêu trên holdout được công bố. Hàng mơ hồ và nhãn người duyệt có lineage.
5. Admin dry-run/audit/rollback và user progress/partial được kiểm tra qua entrypoints thật.
6. Full suite, pilot bounded và corpus-before/after đạt. Từng adapter được bật theo capability và số đo đã nghiệm thu.

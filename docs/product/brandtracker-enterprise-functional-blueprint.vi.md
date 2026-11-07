# BrandTracker — bản đồ chức năng và các luồng phục vụ doanh nghiệp

Ngày 07/11/2026. Baseline code: `3cdc347381548f184c9b3e2ce00282d4bab6bb29`. Đây là **thiết kế đích và kế hoạch sản phẩm**; các phần chưa có được đánh dấu rõ, không phải thông báo đã triển khai.

Lựa chọn đã được người dùng xác nhận: **doanh nghiệp B2C Việt Nam — bán lẻ, F&B, dịch vụ; ưu tiên Facebook, TikTok, YouTube; giai đoạn đầu chỉ dữ liệu công khai, chưa kết nối tài khoản doanh nghiệp**. API key/app credential để đọc dữ liệu public là cấu hình hạ tầng, khác với việc khách hàng cấp quyền tài khoản mạng xã hội. Chưa chốt ngân sách mua dữ liệu/API, số thương hiệu hoặc đội triển khai; không tự đăng ký dịch vụ trả phí.

Tài liệu này điều hành thứ tự phát triển chức năng enterprise/public feedback. [Phạm vi sản phẩm](brandtracker-product-scope.vi.md) tiếp tục giới hạn đối tượng thương hiệu. [Roadmap triển khai](../plans/2026-11-07-enterprise-public-feedback-roadmap.vi.md) chuyển thiết kế dưới đây thành các lô công việc. Giữ BrandTracker native; áp dụng chọn lọc Twenty, không đổi sang CRM bán hàng tổng quát.

## 1. Mục tiêu và giá trị phải tạo ra

BrandTracker giúp doanh nghiệp trả lời liên tục sáu câu hỏi:

1. Khách hàng đang nói gì về thương hiệu, sản phẩm, dịch vụ và từng điểm bán?
2. Điều gì được khen, điều gì bị chê, người dùng đang yêu cầu hoặc gặp khó khăn gì?
3. Ý kiến nào có bằng chứng, ngữ cảnh đầy đủ, ý kiến nào còn mơ hồ hoặc nhầm thương hiệu?
4. Có vấn đề mới, vấn đề tăng nhanh, tín hiệu rủi ro hoặc cơ hội tích cực nào cần chú ý?
5. Doanh nghiệp nên làm gì trước, ai xem xét/thực hiện, và dựa vào đâu để đề xuất như vậy?
6. Sau khi hành động, phản hồi thay đổi thế nào và việc xử lý có đạt mục tiêu không?

Vòng giá trị chính: **thu thập → hiểu phản hồi → phát hiện vấn đề/tín hiệu → đề xuất → người phụ trách quyết định → thực hiện → đo lại**. Lưu nhiều bài viết chỉ là đầu vào; số quyết định/hành động có bằng chứng và được đo kết quả mới là kết quả sản phẩm.

Không biến người bình luận thành lead bán hàng; không tự suy luận danh tính giữa các nền tảng. Pilot chưa thu DM, nhóm kín, nội dung chỉ dành cho người đăng nhập, comment ẩn hoặc dữ liệu tài khoản được cấp quyền. Không tự đăng bài/trả lời khách hàng bằng AI.

## 2. Hiểu đúng mục tiêu “toàn bộ data trên mọi nền tảng”

Đích mở rộng là connector cho mọi nền tảng có nhu cầu và đường truy cập phù hợp. Mỗi connector có khả năng, quyền truy cập và giới hạn riêng; không hứa thu được 100% mọi nội dung trên Internet.

| Lớp | Câu hỏi phải trả lời | Cách thể hiện |
|---|---|---|
| Phạm vi | Những brand, alias, sản phẩm, kênh, URL, vùng/ngôn ngữ và khoảng thời gian nào? | Monitor có phiên bản; người dùng xác nhận |
| Tìm bài | Đã phát hiện những bài nào, bằng truy vấn/kênh/nguồn nào? | Discovery log; kết quả search không đồng nghĩa toàn bộ bài liên quan |
| Đọc hội thoại | Với bài đã biết, đã đi hết trang comment và nhánh reply được phép đọc chưa? | Frontier, cursor, pending/unavailable, lý do dừng |
| Phân tích | Bao nhiêu nội dung đã có nhãn, chưa xử lý, thiếu ngữ cảnh hoặc chỉ được lấy mẫu? | Analysis coverage tách khỏi collection coverage |
| Độ mới | Dữ liệu xuất bản, được thấy lần đầu và đồng bộ thành công lần cuối khi nào? | Ba thời điểm riêng; lag/nguồn lỗi hiển thị trực tiếp |

`Complete` hiện tại là trạng thái kết thúc crawl trong phạm vi run, không chứng nhận đã thu mọi bình luận thực tế. Thiết kế mới nên trình bày “đã đọc hết các trang truy cập được”, “còn reply”, “chạm ngân sách”, “nguồn chặn”, “chưa biết tổng”, thay vì một dấu xanh chung.

Không lấy `collected / số comment hiển thị` làm tỷ lệ bao phủ chắc chắn: hai số có thể khác thời điểm, khác cách tính reply/comment ẩn/đã xóa. Chỉ hiển thị tỷ lệ khi cùng đơn vị, cùng phạm vi và có denominator đủ tin cậy; nếu không thì hiển thị số quan sát được và trạng thái chưa xác định. Không tính được phần trăm bài chưa từng tìm thấy bằng keyword search.

## 3. Bản đồ chức năng hiện có và khoảng trống

Trạng thái **Có nền** nghĩa là code tồn tại, cần kiểm chứng thêm cho pilot public/live; **Có luồng** nghĩa là đã có hành vi end-to-end trong baseline local, không phải chứng nhận enterprise production.

| Nhóm chức năng | Hiện tại trong repo | Cần hoàn thiện cho mục tiêu mới |
|---|---|---|
| Tài khoản/quyền | Có luồng cookie, CSRF, Member/Admin, security stamp | Vai trò nghiệp vụ, workspace/membership; chưa có tenant isolation toàn kho |
| Hồ sơ thương hiệu | Có luồng CRM Brand theo owner | Alias, tên viết sai, hashtag, sản phẩm, điểm bán, thương hiệu trùng tên, phiên bản cấu hình |
| Monitor | Có nền research topics, watch draft, follow và lịch thu thập | Monitor theo BrandId, nguồn public, query preview, backfill và cadence riêng |
| Tìm bài liên quan | Có nền native search và listing tùy nguồn | Độ phủ truy vấn, chống lặp, ghi nguyên nhân tìm thấy, điều kiện truy cập public |
| Nhập bài/URL | Có nền nhập URL/batch/file, post details | Đưa vào flow người dùng theo brand; preview, xác nhận phạm vi và trạng thái lỗi |
| Thu comment/reply | Có nền Reddit/archive, YouTube, Hacker News, Facebook, Threads, TikTok | Capability contract và kiểm chứng live từng nguồn; không coi adapter web là API chính thức |
| Crawl bền vững | Có nền budget, checkpoint, resume/cancel, chống cursor lặp, pending | Lịch ưu tiên, fairness, budget theo monitor, cảnh báo đình trệ và kiểm chứng coverage |
| Lưu nội dung | Có nền bài/comment, parent, permalink, timestamps, revisions và availability | Quan hệ workspace/brand, nguồn gốc thu thập, chính sách lưu/xóa và quyền tái sử dụng |
| Refresh/tương tác | Có nền lịch quan sát, metric snapshots, engagement history | Watermark/reconciliation và so sánh cửa sổ cùng phạm vi |
| Đọc và tìm kiếm | Có luồng thư viện, thread reader, thống kê, lexical/vector, graph | Feedback inbox thống nhất theo brand/aspect/nhãn/trạng thái duyệt |
| Chất lượng comment | Có nền chuẩn hóa tiếng Việt, ngữ cảnh cha, duplicate và selection hints | Nhãn nghiệp vụ được đánh giá; heuristic hiện tại không phải xác suất sự thật/bot detector |
| Khen/chê và khía cạnh | Có polarity cues để hỗ trợ chọn nội dung | Aspect sentiment, mixed/unknown, intent, severity, human review, bộ nhãn tiếng Việt |
| Tổng hợp/giải pháp | Có nền câu trả lời có quote, phản chứng, hypothesis và validationStep | Insight liên tục theo corpus đã xử lý; proposal có phiên bản, tiêu chí và người duyệt |
| Issue theo thời gian | Có luồng tạo case thủ công | Gom cùng vấn đề qua nhiều bài/chu kỳ; merge/split; insight-to-case không tạo trùng |
| Tín hiệu cảnh báo | Có follow phát hiện bài mới/thay đổi và thông báo kết quả | Signal engine theo baseline; tách bất thường kinh doanh khỏi lỗi thu thập |
| Thông báo | Có nền email verification, preferences, hàng đợi/lease/retry | Alert inbox, ack/snooze/escalation, dedupe và nội dung có scope/evidence |
| Thực hiện/đóng việc | Có luồng CRM action, evidence, resolution, activity | Assignment khi có membership; chỉ số trước/sau, xác nhận outcome và review lại |
| Dashboard/báo cáo | Có thống kê hội thoại, vận hành và research | Tổng quan feedback/aspect, trends, rủi ro/cơ hội, bản tin quản trị có denominator |
| Chi phí/chất lượng | Có usage/quota, provider journal, retrieval trace/evaluation tools | Chi phí/1.000 nội dung hợp lệ; mục tiêu chất lượng riêng cho brand/sentiment/signal |
| Vận hành/phát hành | Có luồng Docker SQL/API local, migration, tests, recovery | AWS staging, worker tách biệt, backup/restore drills, quan sát độ trễ và quyền dữ liệu |
| Billing/thương mại | Có code gói/quota/checkout; checkout mặc định đóng | Duy trì tương thích; không ưu tiên mở rộng trong pilot feedback |

### Các điểm kỹ thuật làm cơ sở cho bản đồ

- [`SourceCollector`](../../backend/src/TopProblem.Infrastructure/SourceCollector.cs) và [`ThreadCollector`](../../backend/src/TopProblem.Infrastructure/ThreadCollector.cs): giữ checkpoint và lưu trang trong transaction, phân biệt budget/transport/source failure; chưa có BrandId/workspace trên toàn pipeline.
- [`Models`](../../backend/src/TopProblem.Core/Models.cs): Content, CrawlRun, MetricSnapshot và parent/permalink đã có. [`NativeSearchSpec`](../../backend/src/TopProblem.Core/NativeSearchSpec.cs) cho thấy khả năng sort/time filter khác nhau giữa các nguồn.
- [`YouTubeClient`](../../backend/src/TopProblem.Infrastructure/YouTubeClient.cs), [`FacebookClient`](../../backend/src/TopProblem.Infrastructure/FacebookClient.cs), [`TikTokClient`](../../backend/src/TopProblem.Infrastructure/TikTokClient.cs), [`ThreadsClient`](../../backend/src/TopProblem.Infrastructure/ThreadsClient.cs): hiện dùng web/continuation/protocol adapters; không phải bộ connector API doanh nghiệp đã được phê duyệt.
- [`CommentQuality`](../../backend/src/TopProblem.Core/CommentQuality.cs) tự ghi trạng thái heuristic chưa được đánh giá; sentiment có thể Unknown và MixedCue. Chưa có chất lượng đo được cho aspect sentiment B2C.
- [`ResearchAnswers`](../../backend/src/TopProblem.Infrastructure/ResearchAnswers.cs) chọn tối đa 4 bài để tổng hợp, giới hạn pool comment và lưu coverage/trace. Không dùng câu trả lời lấy mẫu này làm tỷ lệ sentiment của toàn bộ corpus.
- [`TopicFollowService`](../../backend/src/TopProblem.Api/TopicFollowService.cs) tạo chu kỳ research theo budget và fingerprint nội dung; đó chưa phải cảnh báo khủng hoảng. [`NotificationService`](../../backend/src/TopProblem.Api/NotificationService.cs) cung cấp nền gửi thông báo, chưa có vòng đời Signal.
- [`Crm`](../../backend/src/TopProblem.Core/Crm.cs) và [API v1](../architecture/brandtracker-crm-api.v1.md): owner/revision/idempotency đã có; Evidence hiện là URL/note người dùng nhập, chưa là FK đến content version.

Đã dùng GitNexus 1.6.12 để định vị luồng và refresh index tại baseline này; graph có giới hạn interface/dynamic dispatch và truncation execution flows. Mã nguồn là cơ sở xác nhận, không suy từ graph rỗng rằng chức năng không tồn tại. Kiểm thử 641 .NET và các browser ở [QC baseline](../architecture/brandtracker-native-crm-qc-2026-11-07.vi.md) không chứng nhận khả năng truy cập nguồn live hoặc độ đúng AI mới.

## 4. Người dùng, quyền và nhịp sử dụng

| Vai trò nghiệp vụ đích | Công việc | Quyền dự kiến |
|---|---|---|
| Chủ doanh nghiệp/Brand manager | Chọn brand, mục tiêu, nguồn, mức ưu tiên; duyệt quyết định | Cấu hình monitor, duyệt proposal, xem hiệu quả |
| Analyst/CSKH | Duyệt đúng brand/nhãn, đọc ngữ cảnh, gom vấn đề | Review, tạo insight/case; không tự thay quyền hệ thống |
| Người xử lý vận hành | Thực hiện hành động, bổ sung bằng chứng, báo kết quả | Case được giao khi hệ thống có membership |
| Lãnh đạo/Viewer | Đọc tóm tắt, rủi ro/cơ hội và tiến độ | Chỉ đọc dữ liệu được cấp quyền |
| Operator hệ thống | Kiểm tra nguồn, jobs, quota, retry và audit | Quyền vận hành tách với quyền dữ liệu khách hàng |

Đây là vai trò đích. Hiện chỉ có Member/Admin và CRM private theo owner. Pilot trước khi có tenant isolation đầy đủ phải giới hạn một doanh nghiệp trong một deployment; không mở nhiều khách hàng trên kho raw dùng chung rồi giả định public data là đủ cách ly.

Nhịp sử dụng: analyst xử lý inbox hằng ngày; brand manager duyệt cảnh báo/case khi có sự kiện; lãnh đạo đọc bản tin ngày/tuần; operator theo dõi nguồn theo SLA nội bộ. Cảnh báo khẩn cần người nhận xác nhận, không chỉ ghi “đã gửi email”.

## 5. Luồng tổng thể

```mermaid
flowchart LR
  A["Brand và monitor"] --> B["Tìm bài công khai"]
  B --> C["Thu bài, comment và reply"]
  C --> D["Chuẩn hóa và kiểm tra độ phủ"]
  D --> E["Đúng brand, aspect, khen chê"]
  E --> F["Insight và tín hiệu"]
  F --> G["Duyệt giải pháp và tạo case"]
  G --> H["Hành động và kết quả"]
  H --> I["Đo lại phản hồi"]
  I --> F
  C --> Q["Nguồn lỗi hoặc dữ liệu thiếu"]
  Q --> D
```

Hai đường xử lý dùng chung dữ liệu nhưng khác nhiệm vụ: **analytics liên tục** cập nhật nhãn và aggregate trên các bản ghi đủ điều kiện; **hỏi đáp nghiên cứu** lấy mẫu/retrieval để giải thích một câu hỏi, luôn công khai phạm vi mẫu.

## 6. Flow F01 — Khởi tạo thương hiệu và mục tiêu theo dõi

**Mục tiêu:** không trộn phản hồi nhầm đối tượng hoặc các điểm bán khác nhau.

1. Người dùng chọn doanh nghiệp/sản phẩm/thương hiệu cá nhân; khai báo tên chính, ngành, ngôn ngữ/thị trường.
2. Nhập alias, từ khóa/hashtag, tên sản phẩm, URL công khai và địa điểm/chi nhánh nếu có. Cho phép từ loại trừ và các brand dễ nhầm.
3. Chọn điều cần quan sát: chất lượng, giá, phục vụ, giao hàng, đổi trả, an toàn, app/website hoặc nhóm riêng của ngành.
4. Hệ thống preview bài ứng viên, lý do match và ví dụ có thể nhầm; người dùng duyệt trước khi bật monitor.
5. Lưu cấu hình có revision, người sửa và ngày hiệu lực. Đổi alias/query tạo phiên bản mới; đánh dấu chỗ đứt baseline khi so sánh trend.

**Đầu ra:** BrandProfile + BrandAlias + Monitor có scope xác nhận. **Ngoại lệ:** tên chung/trùng tên hoặc thiếu danh tính → yêu cầu bổ sung; chưa bật lịch. Không mặc định tên tỉnh là bằng chứng khách hàng ở tỉnh đó.

## 7. Flow F02 — Chọn nguồn và thử khả năng truy cập public

**Mục tiêu:** biết nguồn nào thực sự thu được trước khi hứa chất lượng phân tích.

1. Với mỗi Facebook/TikTok/YouTube, hiển thị khả năng discovery, đọc bài, root comments, replies, lịch sử, update/delete và trường còn thiếu.
2. Chọn đường thu public đã được xác nhận: API được phép, nhà cung cấp có quyền cung ứng, hoặc đường public reader đáp ứng điều kiện nguồn. Không gắn session/cookie của doanh nghiệp trong pilot này.
3. Operator kiểm thử trên các URL đủ điều kiện, gồm bài nhiều trang, reply, không có comment, comment bị tắt và nguồn không truy cập được.
4. Ghi access mode, phiên bản API/adapter, hạn mức, lưu giữ/tái sử dụng dữ liệu, observed limits, thời điểm kiểm chứng và bằng chứng kiểm thử.
5. Nguồn chưa đạt → hiển thị `Experimental`, `Restricted` hoặc `Unavailable`; vẫn cho chạy nguồn đạt và nhập URL public có nguồn gốc rõ ràng.

**Đầu ra:** SourceCapability/SourceAccessProfile. **Ngoại lệ:** login wall, captcha, giới hạn truy cập → dừng/đánh dấu access restriction; không đổi thành “0 phản hồi”. Chưa có ngân sách hoặc phê duyệt API → lưu blocker, không tự mua quyền truy cập.

## 8. Flow F03 — Tìm bài mới và backfill

**Mục tiêu:** liên tục mở rộng tập bài có thể liên quan, không chỉ crawl một danh sách URL tĩnh.

1. Biên dịch query từ tên, alias, hashtag, sản phẩm và ngữ cảnh ngành; query có version và negative terms.
2. Chạy discovery theo khả năng từng nguồn; bổ sung URL người dùng nhập hoặc import có xuất xứ.
3. Lưu query, thứ tự/ranking nguồn, thời gian, cửa sổ yêu cầu, URL/ID ứng viên và lý do tìm thấy. Search relevance không phải confidence đúng brand.
4. Chuẩn hóa URL/ID; một bài tìm thấy bởi nhiều query chỉ tạo một đầu việc thu, vẫn giữ mọi discovery observation.
5. Xếp bài mới và bài có dấu hiệu thay đổi vào hàng đợi; backfill dùng queue/budget riêng để không chặn theo dõi hiện tại.

**Đầu ra:** DiscoveryCandidate và CollectionTask. **Ngoại lệ:** nguồn không hỗ trợ time filter → ghi phạm vi thực tế, không giả áp dụng filter ở nguồn; lọc local riêng nếu timestamp đáng tin. Search bị cap/ranking → không đánh dấu đã tìm hết bài trên nền tảng.

## 9. Flow F04 — Thu toàn bộ hội thoại truy cập được của bài đã biết

**Mục tiêu:** giữ bài gốc, mọi trang comment/reply trong phạm vi đã khai báo, không chỉ top comments.

1. Đọc metadata và nội dung bài, ID, permalink, author public khi có, thời điểm, số liệu tương tác kèm thời điểm quan sát.
2. Thu từng trang root comments; mỗi root có reply tạo frontier riêng. Thu tiếp các nhánh theo khả năng nguồn, giữ parent và trường hợp chưa phân giải parent.
3. Mỗi trang được chuẩn hóa, kiểm tra source/post ID, upsert và checkpoint atomically. Idempotency chống lặp khi retry/restart.
4. Tiếp tục đến hết frontier hoặc một lý do dừng cụ thể: budget, rate limit, lỗi nguồn, cursor lặp, bị chặn, cancel.
5. Lưu observed/expected khi có, trang đã đọc, pending replies, trường thiếu và bản ghi không truy cập được; trả trạng thái theo nguyên nhân.
6. Refresh đi qua cursor/watermark và cửa sổ overlap; có reconciliation định kỳ để phát hiện comment/reply đến muộn, sửa hoặc bị gỡ.

**Đầu ra:** Post/Comment/Reply + ContentObservation + CollectionCoverage. Thu thập không được bỏ comment ngắn/chê mạnh hoặc spam nghi ngờ; annotation/filter phục vụ phân tích là bước sau. Nội dung không còn được phép giữ phải đi theo chính sách xử lý gỡ/xóa.

## 10. Flow F05 — Chuẩn hóa, nguồn gốc và kiểm soát dữ liệu

**Mục tiêu:** đọc lại được bằng chứng và giải thích chính xác dữ liệu đến từ đâu.

1. Chuẩn hóa thời gian UTC, ngôn ngữ, encoding, URL và quan hệ parent; giữ text nguồn cùng bản chuẩn hóa riêng.
2. Lưu published/first-seen/retrieved/observed time riêng; trường không có giữ null. Không suy ngày tạo chính xác từ nhãn tương đối không chắc chắn.
3. Ghi content hash/version; xác định exact duplicate và nhóm gần giống mà không xóa dấu vết nguồn độc lập.
4. Gắn quyền workspace/brand và trạng thái sử dụng. Hash author chỉ giúp đếm trong nguồn/phạm vi hợp lệ, không đồng nhất người giữa nền tảng.
5. Dữ liệu bị sửa/gỡ/hạn quyền được cập nhật qua workflow retention/tombstone; invalidate nhãn, aggregate, vector, cache và evidence view liên quan. Chỉ giữ lịch sử trong phạm vi được phép.

**Đầu ra:** dữ liệu chuẩn có provenance và dependency version. Audio, hình và video chưa đọc được phải có cờ thiếu ngữ cảnh; không suy luận nội dung video chỉ từ caption/comment. OCR/transcript là adapter mở rộng sau, có điều kiện truy cập riêng.

## 11. Flow F06 — Nhận diện feedback và phân tích khen/chê

**Mục tiêu:** chuyển comment rời rạc thành tín hiệu nghiệp vụ có thể rà lại.

1. Match đúng brand/product/chi nhánh hoặc gắn `Ambiguous/Unrelated`; không ép mọi nội dung vào một brand.
2. Phân loại intent đa nhãn: khen, phàn nàn, yêu cầu, hỏi đáp, so sánh, chia sẻ trải nghiệm, đề xuất, nội dung chưa xác định.
3. Tách từng aspect. Ví dụ “đồ uống ngon nhưng nhân viên chậm” tạo positive cho sản phẩm, negative cho tốc độ phục vụ; mức tổng thể có thể mixed.
4. Xác định severity/urgency và lời nói trực tiếp/trích lại/nghi vấn; không coi một cáo buộc là sự thật đã xác minh.
5. Gắn evidence span, parent context, model/taxonomy version và lý do thiếu chắc chắn. Confidence chỉ gọi là đã hiệu chỉnh khi có calibration thực tế.
6. Nội dung mỉa mai, tiếng lóng, nhiều brand, thiếu parent hoặc rủi ro cao chuyển review; analyst có thể sửa nhãn, ghi lý do và giữ lịch sử.

**Đầu ra:** BrandMention + FeedbackAssessment + AspectAssessment + ReviewDecision. Nhãn đích là `Positive/Negative/Mixed/Neutral/Unknown`, không dùng “không có từ chê” để suy ra neutral. Chưa review không đồng nghĩa không đáng tin; nghi spam/lặp không đồng nghĩa bot.

## 12. Flow F07 — Gom vấn đề và tạo insight

**Mục tiêu:** biết vấn đề/cơ hội lặp lại ở nhiều bài, theo thời gian, không tạo hàng trăm case giống nhau.

1. Gom feedback cùng brand/aspect/chủ đề và ý nghĩa; lưu từng membership và lý do gom.
2. Tách số comment, bài, author được biết, nhóm nội dung trùng và nguồn độc lập; không gọi tổng lượt nhắc là số khách hàng duy nhất.
3. Analyst merge/split cluster, sửa tên vấn đề; không mất membership/lịch sử khi model hoặc taxonomy đổi.
4. Insight nêu quan sát, phạm vi mẫu, điểm khen/chê, phản chứng, câu hỏi chưa có lời giải và dấu hiệu thay đổi.
5. Có insight về thế mạnh/opportunity song song vấn đề tiêu cực: giữ ưu điểm nào, mở rộng điều gì và cần thử nghiệm ra sao.

**Đầu ra:** FeedbackCluster/Insight có phiên bản và evidence. Tách tỷ lệ trên dữ liệu đã gán nhãn khỏi số nội dung còn backlog/Unknown. Khi chỉ một bài hoặc nội dung sao chép chiếm ưu thế phải thể hiện điều đó.

## 13. Flow F08 — Tín hiệu sớm và cảnh báo

**Mục tiêu:** ưu tiên điều cần xem ngay, có bằng chứng và kiểm soát báo động giả.

| Họ tín hiệu | Ví dụ câu hỏi nghiệp vụ | Hành động đích |
|---|---|---|
| Tăng phàn nàn | Khiếu nại một aspect tăng bất thường so với baseline tương đương? | Analyst kiểm tra nguyên nhân và mở case nếu xác nhận |
| Vấn đề mới | Xuất hiện loại lỗi/chất lượng/phục vụ chưa thấy trước đây? | Xác minh với vận hành/sản phẩm |
| Rủi ro cần kiểm tra khẩn | Có phản ánh cụ thể về an toàn, thanh toán hoặc sự cố nghiêm trọng? | Triage khẩn có nhãn chưa xác minh, kể cả volume nhỏ |
| Lan rộng | Vấn đề xuất hiện trên nhiều bài/nguồn độc lập? | Kiểm tra phạm vi; nội dung copy không tự là corroboration |
| Cơ hội tích cực | Khen một sản phẩm/điểm bán tăng đều, có trải nghiệm cụ thể? | Duyệt thử nghiệm nhân rộng/duy trì ưu điểm |
| Tái diễn sau xử lý | Vấn đề đã đóng xuất hiện trở lại? | Đề nghị review/mở lại case, không tự sửa kết quả cũ |
| Chất lượng dữ liệu | Nguồn dừng, backlog tăng, query đổi hoặc coverage tụt? | Báo operator, hạn chế kết luận về xu hướng kinh doanh |

Quy trình: kiểm tra data health → aggregate theo brand/aspect/window → so baseline cùng nguồn/cadence/query version → áp rule có version → kiểm tra ngữ cảnh/evidence → tạo Signal → gửi thông báo theo preference → người nhận ack/triage.

Khởi đầu dùng rule giải thích được, chưa dùng dự đoán khủng hoảng bằng LLM. Ví dụ để **hiệu chỉnh**, không phải ngưỡng đã chứng minh: số phàn nàn ≥3 lần baseline và ≥20 trong2 giờ, ≥10 author được biết; tăng tỷ lệ negative ≥15 điểm phần trăm khi denominator≥100; baseline tối thiểu14 ngày đủ dữ liệu, ưu tiên28 ngày. Với brand nhỏ dùng rule được hiệu chỉnh riêng; một phản ánh nghiêm trọng vẫn có thể tạo task xác minh khẩn mà không gọi đó là “khủng hoảng đã xảy ra”.

Khi thiếu lịch sử hoặc nguồn lỗi: `InsufficientBaseline/DataDegraded`; không coi thiếu dữ liệu là giảm tiêu cực. Signal có level, lý do, số liệu hiện tại/baseline, coverage, evidence, thời điểm, rule version và next step. Deduplicate theo cùng episode; có update/cooldown/snooze/reopen/escalation, không gửi lại mỗi chu kỳ poll.

## 14. Flow F09 — Từ insight/cảnh báo đến đề xuất và case

**Mục tiêu:** doanh nghiệp biết nên thử làm gì và vì sao.

1. Analyst mở insight/signal, kiểm tra nguồn, ngữ cảnh, phản chứng và độ chắc chắn.
2. Sinh Proposal gồm vấn đề/cơ hội, bằng chứng, giả thuyết nguyên nhân, 2–3 phương án phù hợp, effort/impact dự kiến, rủi ro/đánh đổi và dữ liệu cần bổ sung.
3. Mỗi phương án có bước kiểm chứng, baseline, chỉ số mục tiêu, thời hạn xem lại và vai trò phụ trách dự kiến. Không tạo con số ROI/doanh thu khi không có dữ liệu kinh doanh.
4. Người có quyền duyệt/sửa/từ chối; lý do được lưu. Không để AI tự coi đề xuất đã được chấp nhận.
5. Duyệt tạo hoặc liên kết CrmCase hiện có, kèm content ID/version, evidence snapshot được phép giữ và insight/signal ID. Idempotency không tạo trùng khi bấm lại.
6. Tạo action từ phương án được chọn; chưa có team thì owner tự xử lý. Assignment/escalation tới thành viên chỉ bật khi có membership backend.

**Đầu ra:** DecisionRecord + Case + Actions + typed EvidenceLink. “Hypothesis” là giả thuyết/đề xuất; “quan sát” là điều nguồn thực sự thể hiện. Chưa đủ dữ liệu thì next step là xác minh, không cố viết giải pháp chắc chắn.

## 15. Flow F10 — Thực hiện, xác nhận và đo kết quả

1. Case dùng các stage hiện hữu New/InProgress/Waiting/Resolved; action có Todo/InProgress/Done. Thay đổi stage không tự chứng minh tác động kinh doanh.
2. Người xử lý ghi cách làm, chi phí/thời gian thực tế nếu có, kết quả thử nghiệm và bằng chứng.
3. Điều kiện đóng hiện hữu: mọi action Done và có resolution; bổ sung outcome review riêng theo mục tiêu đã duyệt.
4. Theo dõi cửa sổ trước/sau cùng query, nguồn và độ phủ. Nếu campaign, mùa vụ hoặc nguồn thay đổi thì đánh dấu yếu tố gây nhiễu.
5. So phản hồi tái diễn, tốc độ tiếp nhận/xử lý và chỉ số do doanh nghiệp cung cấp nếu có. Không kết luận hành động gây ra thay đổi chỉ dựa tương quan sentiment.
6. Đánh giá `Improved/NoClearChange/Worsened/InsufficientData`; mở review lại khi tái diễn, giữ lịch sử lần đóng trước.

**Đầu ra:** OutcomeReview. Feedback loop cập nhật playbook, taxonomy và các rule sau khi được duyệt; không tự huấn luyện model bằng mọi dữ liệu nguồn.

## 16. Flow F11–F13 — Báo cáo, hỏi đáp và vận hành

**F11 — Báo cáo quản trị:** chọn brand/thời gian/nguồn → tổng hợp volume, aspect sentiment và denominator → top vấn đề/thế mạnh → signals chưa xử lý → actions/outcomes → coverage/data gaps → duyệt → export hoặc gửi bản tin opt-in. Mọi biểu đồ drill-down về các bản ghi tạo nên nó. Không cộng likes/views nhiều nền tảng thành reach duy nhất; tỷ lệ negative là tỷ lệ trong tập feedback phù hợp đã phân loại, không phải tỷ lệ mọi khách hàng.

**F12 — Hỏi đáp có bằng chứng:** người dùng hỏi trong scope brand → retrieval đọc đúng quyền → trả lời từ evidence còn hợp lệ, có phản chứng/coverage → người dùng lưu thành insight/case nháp nếu muốn. Duy trì research hiện tại; bổ sung liên kết với analytics, không lấy sample của một câu trả lời làm mẫu số dashboard.

**F13 — Vận hành và dữ liệu bị gỡ:** operator xem source health, task age, retry/backlog/quota/cost → xác định access/source/transport/schema failure → retry/backoff hoặc dừng connector → reconciliation → rebuild aggregate bị ảnh hưởng. Yêu cầu gỡ/hạn quyền/retention phải lan tới content view, assessment, search/vector/cache/export còn do hệ thống quản lý và bằng chứng liên quan; lưu audit phù hợp, không tiếp tục hiển thị nội dung không còn quyền.

## 17. Các màn hình và điều hướng đích

| Màn hình | Việc chính | Đầu ra hành động |
|---|---|---|
| Tổng quan | Hôm nay cần chú ý gì; dữ liệu cập nhật đến đâu? | Mở signal/case, kiểm tra source gap |
| Thương hiệu | Danh tính, sản phẩm/điểm bán, aliases, mục tiêu | Preview và bật monitor |
| Theo dõi và nguồn | Scope/query, lịch, coverage, source health, budget | Sửa cấu hình, import URL, retry/pause |
| Feedback inbox | Khen/chê/mixed/unknown theo aspect; review queue | Duyệt nhãn, xem thread, gom/tách cluster |
| Insight | Điểm khen, vấn đề lặp, đối chiếu theo thời gian | Tạo proposal/case |
| Tín hiệu | Severity, evidence, trạng thái ack/triage/snooze | Giao review, liên kết case |
| CRM xử lý | Case, action, evidence, activity, outcome | Thực hiện và xác nhận kết quả |
| Báo cáo | Tóm tắt có denominator, drill-down, export | Bản tin cho người được cấp quyền |
| Nghiên cứu | Câu hỏi cụ thể có dẫn chứng | Insight/case nháp có người duyệt |
| Quản trị/vận hành | Membership, audit, connector, jobs, cost/quality | Kiểm soát hệ thống và quyền |

Đây là information architecture đích; chưa đổi route/UI của baseline trong đợt lập kế hoạch. Thư viện thread, graph và provider trace vẫn là công cụ drill-down/analyst; không chiếm vị trí nổi bật hơn feedback/signal/action. Giữ các pattern bảng/panel/context và semantic tokens đã áp dụng từ Twenty/Apple.

## 18. Dữ liệu và kiến trúc đích

| Nhóm | Entity hiện có / đề xuất | Quy tắc quan trọng |
|---|---|---|
| Danh tính | CrmBrand hiện có; BrandAlias, BrandProduct, BrandLocation đề xuất | BrandId ổn định; mọi thay đổi scope có version |
| Quyền | BusinessUser hiện có; Workspace/Membership/ContentGrant đề xuất | Public không đồng nghĩa mọi khách hàng được đọc mọi cấu hình/assessment |
| Theo dõi | Topics/follow/schedules hiện có; BrandMonitor/MonitorVersion đề xuất | Bridge có kiểm soát; không tạo hai scheduler cho cùng tác vụ |
| Nguồn | CrawlRun/Content hiện có; SourceCapability, DiscoveryObservation, CoverageSnapshot đề xuất | Giữ (source, externalId), cursor/frontier và access mode |
| Phân tích | BrandMention, FeedbackAssessment, AspectAssessment, ReviewDecision đề xuất | ContentVersion + model/taxonomy version; corrections có audit |
| Insight/cảnh báo | FeedbackCluster, MetricBucket, SignalRule, SignalEpisode, AlertDelivery đề xuất | Baseline/query version rõ; event idempotent/outbox |
| Hành động | CrmCase/Action/Evidence/Activity hiện có; Proposal, EvidenceLink, DecisionRecord, OutcomeReview đề xuất | Không chỉ URL tự do; liên kết nguồn/version và quyền |

Giữ .NET/SQL Server và modular monolith cho pilot. Tách các bước ingestion, assessment, aggregation, signal, notification thành job/module rõ ràng; dùng hàng đợi/transaction/outbox để xử lý ít nhất một lần an toàn. Không cần tách microservices/Kafka chỉ vì có nhiều connector.

Raw text, normalized text và derived labels là ba lớp riêng, không ghi đè lên nhau. Search/index/vector chỉ phục vụ truy vấn; không thay SQL làm nơi lưu trạng thái chính. Payload lớn có thể chuyển object storage khi có số liệu dung lượng và chính sách nguồn phù hợp. Chi phí được đo theo1.000 nội dung hợp lệ/đã phân loại; không đẩy mọi comment lặp vào LLM.

Trước SaaS nhiều khách hàng: quyền phải đi xuyên HTTP, SQL/FK, jobs, cache/reuse, retrieval/vector, export và notification. Không chỉ thêm WorkspaceId ở UI hoặc CRM rồi tuyên bố toàn bộ pipeline đã cách ly.

AWS ở giai đoạn staging sau: API/worker trên ECS, DB có hỗ trợ SQL Server phù hợp, S3 khi cần, Secrets Manager/KMS, logs/metrics và IaC; sizing/region/license/chi phí xác minh lúc thiết kế triển khai. Không chuyển DB chỉ để khớp Twenty; không dùng image SQL giả lập M1 làm cấu hình production.

## 19. Thứ tự nền tảng và điều kiện tiếp cận dữ liệu

| Nguồn | Vai trò trong kế hoạch public-only | Gate trước production |
|---|---|---|
| Facebook — ưu tiên1 | Bài/URL public về thương hiệu, comment/reply khi đường truy cập được phép hỗ trợ | Adapter web hiện hữu là nền thử nghiệm. Cần xác minh API/nhà cung cấp public data và quyền hiện hành; chưa xác nhận khả năng quét toàn bộ public search |
| TikTok — ưu tiên1 | Video/caption/comment/reply public có scope rõ | Research API không dành cho commercial user; endpoint comment của Accounts API được đọc trong nghiên cứu là owned-video. Đánh giá access mode khác được phê duyệt; không mặc định hai API này đáp ứng public-only [T1], [T2] |
| YouTube — ưu tiên1 | Reference connector public có pagination và reply reconciliation | Thẩm định Data API làm đường chính; hiện repo dùng web adapter. `commentThreads` không luôn chứa đủ reply, cần `comments.list` và page token [Y1], [Y2], [Y3] |
| Threads — tiếp theo | Public keyword discovery và replies khi quyền API cho phép | Meta có endpoint keyword search; kiểm tra app/token/permission và quyền reply cho use case thực tế, chưa coi browser adapter là API official [M1] |
| Instagram — tiếp theo | Đánh giá dữ liệu public/partner phù hợp nhu cầu B2C | Collection Meta mô tả API cho Professional accounts; chưa phù hợp mặc định no-account-connection. Chỉ mở khi đường public access đã kiểm chứng [M2] |
| Reddit/archive — giữ khả năng, mở theo nhu cầu | Feedback quốc tế/community phù hợp brand | Commercial Data API cần thỏa thuận riêng; archive/public web không tự giải quyết quyền sử dụng thương mại [R1] |
| X — mở theo nhu cầu | Mentions/replies public và lịch sử được cấp quyền | Recent và full archive có phạm vi/access khác nhau; xác nhận chi phí và quyền trước tích hợp [X1] |
| LinkedIn — sau pilot B2C | Phù hợp hơn B2B/company-page use case | Product được duyệt và quyền organization/member có giới hạn; không mặc định public web có API đọc tự do [L1] |
| Hacker News/forums và nguồn khác | Giữ HN hiện hữu; thêm bằng connector theo nhu cầu | POC quyền/dữ liệu, IDs, parent, pagination, retention và độ phủ cho từng nguồn |

Zalo/Telegram/Discord/Bluesky/Mastodon và nền tảng khác nằm trong connector registry backlog, chưa có cam kết data access. Reviews/sàn thương mại điện tử có giá trị B2C nhưng là đợt mở rộng riêng, không âm thầm đưa vào định nghĩa MXH của pilot.

Ngày tra cứu07/11/2026. Một số trang Meta Developers trả429/không truy cập được; các quyền Facebook hiện hành chưa được xác minh đủ để thiết kế endpoint production. Bài Meta2018 chỉ là bằng chứng lịch sử cần app review [M3], không phải hợp đồng API2026. Facebook/TikTok vẫn được ưu tiên kiểm chứng ở P0; không lùi việc xác minh nguồn đến sau khi làm dashboard.

## 20. Tiêu chí nghiệm thu sản phẩm

| Lớp | Gate phải đạt | Cách đo |
|---|---|---|
| Đúng đối tượng | Mục tiêu pilot precision≥95% trên bộ brand-match được gán nhãn, báo confidence interval | Theo từng nguồn, ngành, tên trùng; chưa đủ mẫu thì không tuyên bố đạt |
| Thu thập | Bài test có danh sách ID tham chiếu truy cập được phải không mất ID do pagination/retry/restart | Đối chiếu root/reply IDs và lý do thiếu; không dùng tỷ lệ này đại diện mọi bài ngoài nền tảng |
| Nhãn feedback | Mục tiêu macro-F1≥0,80 cho sentiment; intent/aspect/severity đánh giá riêng | Gold set tiếng Việt; có sarcasm, negation, mixed, multi-brand, thiếu context và Unknown |
| Bằng chứng | Mọi quote được hệ thống chấp nhận tồn tại trong content version được phép đọc | Validator kiểm tra span/ID; case mở lại vẫn truy được lịch sử hợp lệ |
| Tín hiệu | Mục tiêu precision≥80% trên episode được human review và giới hạn false alerts/brand/week được thống nhất | Temporal backtest + shadow mode; đủ mẫu, không trộn điều chỉnh rule vào tập kiểm tra |
| Khả dụng | Nguồn bị chặn không hiện như feedback0; restart không tạo trùng action/alert/case | Fault injection, actor/owner/tenant tests, late events và gỡ nội dung |
| Thời gian | Đo source publish→first seen và first seen→insight/alert riêng | Polling/cadence theo quota; không cam kết latency nguồn khi platform chưa index hoặc chặn |
| Tác động | Signal được xem, proposal được duyệt, action hoàn thành, issue tái diễn | Có baseline và review; không tuyên bố tăng doanh thu nếu không có business data |

Các số trên là **mục tiêu đề xuất**, chưa phải kết quả đo. Bộ nhãn đầu tiên nên có khoảng1.000 đơn vị feedback đa dạng, chia theo thời gian/brand/source, reviewer độc lập và adjudication; rare severe cases cần challenge set riêng. Dataset cần đủ quyền sử dụng; không gọi fixture synthetic là accuracy benchmark.

“Tín hiệu báo trước” ở pilot là phát hiện dấu hiệu sớm cần kiểm tra. Dự báo xác suất khủng hoảng, doanh thu/churn hoặc thời điểm sự cố chỉ mở sau khi có lịch sử/outcomes đủ tin cậy, đánh giá temporal không rò rỉ tương lai, calibration và phân tích sai số. Không lấy lời văn tự tin của model làm xác suất.

## 21. Giả định còn mở và quyết định tiếp theo

- Quy mô pilot đề xuất3 brand thuộc3 nhóm bán lẻ/F&B/dịch vụ; phải có đồng ý về scope và dữ liệu mẫu, chưa phải khách hàng đã onboard.
- Facebook/TikTok public access, coverage và chi phí là rủi ro quyết định khả năng giao hàng. Nếu P0 chưa đạt, chỉ phát hành preview phân tích trên nguồn/URL đủ điều kiện và công khai nguồn thiếu; chưa tuyên bố pilot đủ3 nền tảng.
- Chưa chốt ngân sách vendor/API, volume/ngày, mức lag chấp nhận, thời gian giữ dữ liệu và người trực cảnh báo; roadmap có decision gate cho từng điểm.
- Tiếp tục code BrandTracker đã có; chưa triển khai các entity/endpoint/role đích trong tài liệu này. Thứ tự chi tiết và ranh giới giao Gemini/Codex nằm trong roadmap.

## 22. Nguồn chính thức đã đối chiếu

- [Y1 — YouTube commentThreads resource](https://developers.google.com/youtube/v3/docs/commentThreads): reply trong thread response có thể chưa đầy đủ.
- [Y2 — YouTube commentThreads.list](https://developers.google.com/youtube/v3/docs/commentThreads/list), [Y3 — comments.list](https://developers.google.com/youtube/v3/docs/comments/list): pagination, parentId, hạn chế và lỗi nguồn.
- [T1 — TikTok Research Tools FAQ](https://developers.tiktok.com/docs/en/research-api-faq): commercial users không đủ điều kiện Research Tools.
- [T2 — TikTok Business: get comments on an owned video](https://business-api.tiktok.com/gateway/docs/index?doc_id=1760232109619202): phạm vi owned account/video, khác truy cập mọi public video.
- [M1 — Meta Threads: Search for Threads Posts](https://www.postman.com/meta/threads/request/34203612-b3b2c12a-7ce6-4d86-a3c6-6d31e3b66ea1), [Meta Threads authorization](https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api): tài liệu do Meta phát hành.
- [M2 — Meta Instagram API](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api): Professional-account capabilities và giới hạn consumer accounts.
- [M3 — Meta Platform Update,2018](https://about.fb.com/news/2018/07/a-platform-update/): tham khảo lịch sử; không thay việc xác minh API/version/quyền hiện hành.
- [R1 — Reddit Data API Terms](https://redditinc.com/policies/data-api-terms): điều kiện commercial use/thỏa thuận và giới hạn sử dụng.
- [X1 — X Search Posts](https://docs.x.com/x-api/posts/search/introduction): recent/full-archive và điều kiện truy cập khác nhau.
- [L1 — LinkedIn Community Management overview](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview): access review và product tiers.

[Y1]: https://developers.google.com/youtube/v3/docs/commentThreads
[Y2]: https://developers.google.com/youtube/v3/docs/commentThreads/list
[Y3]: https://developers.google.com/youtube/v3/docs/comments/list
[T1]: https://developers.tiktok.com/docs/en/research-api-faq
[T2]: https://business-api.tiktok.com/gateway/docs/index?doc_id=1760232109619202
[M1]: https://www.postman.com/meta/threads/request/34203612-b3b2c12a-7ce6-4d86-a3c6-6d31e3b66ea1
[M2]: https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api
[M3]: https://about.fb.com/news/2018/07/a-platform-update/
[R1]: https://redditinc.com/policies/data-api-terms
[X1]: https://docs.x.com/x-api/posts/search/introduction
[L1]: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview

# BrandTracker: đối chiếu vnSocial và kế hoạch tối ưu

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày kiểm tra: **08/10/2026**. Phạm vi: tài liệu công khai của VNPT, mã nguồn đang có trong workspace và kết quả chẩn đoán dữ liệu đã ghi trong repo. Đây là báo cáo nghiên cứu và backlog triển khai; các thay đổi kiến trúc bên dưới **chưa được triển khai** trong lượt nghiên cứu này.

Cập nhật sau nghiên cứu: đợt triển khai đầu đã đưa một phần OPT-01/02/03/04 vào hệ thống. Xem [biên bản triển khai và các giới hạn còn lại](optimization-implementation-progress.vi.md). Các phát hiện bên dưới mô tả thời điểm audit, không phải trạng thái sau sửa.

## 1. Kết luận cần hành động

BrandTracker có nhiều thành phần hữu ích: crawl nhiều nguồn, tìm trực tiếp trên nền tảng, chuẩn hóa tiếng Việt/teencode, đánh giá comment bằng quy tắc, trích xuất bằng AI, kiểm tra trích dẫn, tổng hợp có phản chứng, lưu tương tác và đồ thị nhiều bài. Tuy nhiên, các thành phần chưa tạo thành một kho tri thức được cập nhật và truy hồi đầy đủ.

Ba điểm nghẽn quan trọng nhất:

1. **Bằng chứng đúng có thể không đến được AI.** Tìm ngữ nghĩa cục bộ lấy tối đa 256 nội dung mới nhất trước khi xếp hạng; các bước sau tiếp tục chọn ít bài và comment. Đổi sang model sinh mạnh hơn không giải quyết được bằng chứng bị loại từ đầu.
2. **Chưa tích lũy đủ giá trị nhỏ trong từng nhánh.** Luồng trả lời đọc một mẫu comment trực tiếp trong lượt hỏi; chưa có tầng kết luận nhỏ được lưu bền vững và tổng hợp dần cho toàn bài.
3. **Theo dõi chưa liên tục đúng nghĩa.** Lịch hiện tại chủ yếu phát hiện bài chưa gặp; cập nhật like/metadata lại có thể vô hiệu hóa phân tích cả bài. Hai hành vi này cản trở cả việc phát hiện xu hướng lẫn tiết kiệm chi phí.

Định vị nên giữ: **tìm vấn đề đáng giải quyết và feedback có thể hành động, kèm bằng chứng và giới hạn kết luận**, phục vụ founder/sinh viên và doanh nghiệp vừa, nhỏ. Lượt nhắc đến, sentiment và biểu đồ là công cụ hỗ trợ quyết định.

## 2. vnSocial cho thấy điều gì?

### Những gì kiểm chứng được từ tài liệu công khai

VNPT mô tả vnSocial với thu thập đa nguồn liên tục, phân tích sắc thái/xu hướng, cảnh báo theo cấu hình, báo cáo và trợ lý GenAI tổng hợp từ dữ liệu của hệ thống. Trang sản phẩm còn liệt kê auto seeding và tương tác Facebook. Đây là **mô tả năng lực của nhà cung cấp**, chưa phải kết quả thử nghiệm độc lập. [Trang tính năng chính thức](https://vnptai.io/vnsocial/vi/feature).

Ứng dụng do VNPT Group công bố tổ chức thông tin theo chủ đề đã cấu hình, dashboard nguồn/sắc thái, nội dung nổi bật và thông báo. Điều đáng học là vòng lặp sử dụng: cấu hình chủ đề → theo dõi biến động → mở nội dung → xử lý. [Ứng dụng vnSocial trên Google Play](https://play.google.com/store/apps/details?hl=vi&id=com.vnptit.ic.vnsocial).

Giá niêm yết công khai: Basic 6 triệu, Standard 9 triệu, Premium 12 triệu đồng/tháng, chưa VAT. Basic có 1 tài khoản, 10 chủ đề, 20 từ khóa; các gói tăng hạn mức tài khoản, chủ đề, từ khóa, cảnh báo và xuất báo cáo. Trang tiếng Việt đang lỗi chuỗi dịch ở đơn vị giá Premium; cần xác nhận báo giá nếu mua. Đây là tham chiếu cách đóng gói, không chứng minh mức sẵn sàng chi trả của khách BrandTracker. [Bảng giá VNPT](https://vnptai.io/vnsocial/vi/price-1).

Case study Lào Cai do VNPT công bố đưa ra thời gian truy vấn 3–6 giây, báo cáo dưới 2 phút và giảm 90% thời gian tổng hợp báo cáo. Không có đủ thông tin công khai về tải, phần cứng, bộ câu hỏi hay cách đo để dùng các con số đó làm benchmark trực tiếp cho project. [Case study chính thức](https://vnptai.io/vi/casestudy/detail/vnsocial-tro-ly-quan-ly-thong-tin-mang-dac-luc-cua-ubnd-tinh-lao-cai).

### Giới hạn của đối chiếu

Chưa đăng nhập dùng thử, chưa đo recall/độ chính xác thực tế, chưa xác minh mức bao phủ reply hoặc lịch sử chỉnh sửa của vnSocial. Không tìm được trong các tài liệu đã đọc một hợp đồng API kỹ thuật, kiến trúc model hoặc bộ đánh giá đủ để tái tạo hệ thống. Không suy ra họ dùng model, database hay thuật toán nào từ tên tính năng.

Các thiết kế từ mục 4 trở đi là **đề xuất riêng cho BrandTracker**, không phải mô tả hệ thống nội bộ của VNPT.

## 3. Điểm yếu còn tồn tại trong mã nguồn

P0: cần giải quyết trước khi mở rộng bán dịch vụ dựa trên độ tin cậy. P1: cần cho sản phẩm phân tích sử dụng thường xuyên. P2: mở rộng sau khi có đánh giá thực tế. Đây là thứ tự sản phẩm, không phải mức độ lỗ hổng bảo mật.

| Mức | Phát hiện và bằng chứng | Tác động | Hướng xử lý |
|---|---|---|---|
| P0 | `LocalSemanticRetrieval` sắp `CreatedUtc` giảm dần rồi `Take(MaxDocuments)`, mặc định 256, trước khi tính embedding | Nội dung cũ đúng nghĩa bị loại ngay từ đầu; lưu lâu hơn chưa đồng nghĩa tìm được tốt hơn | Lập chỉ mục toàn kho ở background; truy vấn lấy ứng viên từ chỉ mục, có bộ lọc nguồn/thời gian/quyền |
| P0 | `ResearchRetrieval` chỉ chạy nhánh embedding ngoài khi local không có seed; local nhận điểm cosine > 0, chưa hiệu chỉnh ngưỡng | Một vài ứng viên local yếu có thể ngăn nhánh tìm rộng hơn | Hợp nhất các tập ứng viên hợp lệ theo ngân sách; đánh giá relevance, độ bao phủ và khử trùng |
| P0 | `Intelligence.Revision` chứa `Score` và `RawJson`; `ContentStore.UpsertAsync` vô hiệu hóa cả bài khi revision đổi | Like hoặc metadata đổi có thể làm mất hiệu lực phân tích text, tăng lượt AI và làm câu trả lời biến mất | Tách phiên bản nội dung, ngữ cảnh và tương tác; invalidation theo loại phụ thuộc |
| P0 | Kho đã từng purge theo TTL 24 giờ; đã tắt tự hết hạn ở lượt trước | Bằng chứng cũ đã mất không tự quay lại sau đổi cấu hình | Khôi phục/crawl lại có kiểm soát; kiểm thử backup/restore; giữ chính sách không tự xóa |
| P1 | `CollectionSchedules.CheckAsync` bỏ qua ID từng có trong `CrawlRuns` hoặc `Contents`, không phân biệt thất bại/đã hết hạn; khóa `auto:source:post` cố định | Bỏ qua bài cần lấy reply mới hoặc retry; chưa có vòng theo dõi diễn biến | Tách khám phá bài mới, refresh bài và tiếp tục phân trang; lịch theo trạng thái/độ hoạt động |
| P1 | Lịch thu thập hiện hỗ trợ danh sách HN/Reddit; `SocialSearch` chỉ 1–2 kết quả/nguồn/lượt, browser dùng semaphore 1 và timeout 50 giây | Có native search nhưng chưa thể gọi là quét toàn bộ nền tảng; một nguồn chậm gây chờ | Job riêng theo nguồn, tiến độ/giới hạn rõ, circuit breaker, phiên đăng nhập và sức khỏe nguồn |
| P1 | `ResearchAnswers` cho AI chọn tối đa 4 bài từ catalog ngắn; lấy pool 2.000 comment theo ID, chọn 24 anchor/bài và giới hạn prompt | Ý kiến ít react, ở nhánh sâu hoặc ngoài mẫu có thể mất; không đại diện toàn bộ bài | Trích xuất theo nhánh ở background, lưu kết luận nhỏ, rồi tổng hợp phân cấp |
| P1 | `CommentQuality` là heuristic; sentiment dựa cue; authenticity luôn `Unknown`; trainer Python vẫn `deployment_approved=false` | Không thể diễn giải điểm ưu tiên thành xác suất đúng, nhãn bot/người hay chất lượng đã kiểm định | Tập nhãn người thật, benchmark theo miền, hiệu chỉnh và quyền từ chối kết luận |
| P1 | `ConversationGraph.GroupId` băm nhãn sau chuẩn hóa; gộp nhiều bài hợp nhất node/edge | Nhãn gần nghĩa khác chữ chưa thành một vấn đề chung; cùng chữ có thể khác đối tượng | Cụm vấn đề có entity/aspect, bằng chứng và kiểm tra gộp/tách |
| P1 | Điểm `ProblemStrength` có tối đa 40 điểm từ tương tác; điểm comment dùng công thức khác | Cùng thang 0–100 nhưng khác ý nghĩa; có thể ưu tiên drama hơn chi tiết hữu ích | Tách mức chú ý, độ chắc của bằng chứng và giá trị hành động |
| P1 | Chart hiện thống kê comment đang hiển thị; graph nhiều bài có quota; `GraphObservations` mới tính chênh lệch snapshot đầu/cuối | Mẫu node không đại diện corpus; delta không tự chứng minh trend | API aggregate độc lập graph; tốc độ, baseline và độ phủ quan sát |
| P1 | `Contents` chưa có phân vùng tenant; query filter hiện theo nguồn công khai. Research run có `OwnerKey` | Chưa đủ nền tảng để bán kho feedback doanh nghiệp riêng tư | Thiết kế quyền dữ liệu nhất quán ở storage/retrieval/graph/export/cache trước gói Team |
| P2 | Các mức giá trong business doc là giá pilot; chưa có số đo willingness-to-pay và chi phí đầy đủ | Tăng crawl/AI có thể vượt ngân sách dù số lượt hỏi thấp | Ledger chi phí, giới hạn công việc, phỏng vấn người dùng và thử gói có kiểm soát |

### Mốc mã nguồn để triển khai

- [LocalSemanticRetrieval.cs](../../backend/src/TopProblem.Infrastructure/LocalSemanticRetrieval.cs): `MaxDocuments`, `RetrieveAsync`, điều kiện `Score > 0`.
- [engine.py](../../tools/local-semantic/engine.py): cache RAM, TTL tối đa 600 giây, tokenizer tối đa 256 token. Context nối cuối có thể bị cắt; cần chunk có ngữ cảnh theo ngân sách token.
- [ResearchRetrieval.cs](../../backend/src/TopProblem.Infrastructure/ResearchRetrieval.cs): điều kiện fallback, RRF, giới hạn ứng viên/seed. Nhánh lexical dùng biểu thức tìm từ, chưa phải BM25.
- [ResearchAnswers.cs](../../backend/src/TopProblem.Infrastructure/ResearchAnswers.cs): catalog, chọn bài, pool, `CommentQuality.Select`, budget 26.000 ký tự, context gần nhất 3 ancestor/anchor, synthesis và verify.
- [Intelligence.cs](../../backend/src/TopProblem.Core/Intelligence.cs), [ContentStore.cs](../../backend/src/TopProblem.Infrastructure/ContentStore.cs), [IntelligenceLifecycle.cs](../../backend/src/TopProblem.Infrastructure/IntelligenceLifecycle.cs): revision và invalidation.
- [CollectionSchedules.cs](../../backend/src/TopProblem.Infrastructure/CollectionSchedules.cs), [SocialSearch.cs](../../backend/src/TopProblem.Infrastructure/SocialSearch.cs): lịch và tìm trực tiếp trên nền tảng.
- [CommentQuality.cs](../../backend/src/TopProblem.Core/CommentQuality.cs), [trainer README](../../tools/comment-quality/README.md): nhãn thử nghiệm và phạm vi model offline.
- [ConversationGraph.cs](../../backend/src/TopProblem.Infrastructure/ConversationGraph.cs), [GraphObservations.cs](../../backend/src/TopProblem.Infrastructure/GraphObservations.cs), [graph-analytics.js](../../frontend/public/graph-analytics.js): nhóm, điểm, phạm vi biểu đồ.
- [ProblemDbContext.cs](../../backend/src/TopProblem.Infrastructure/ProblemDbContext.cs): query filter và ownership.

Điểm tốt cần giữ: kiểm tra quote gốc, kiểm tra nguồn còn hợp lệ, tách bằng chứng/suy luận/giả thuyết, phản chứng, context reply, dữ liệu tương tác chưa biết không biến thành 0, heuristic không tự xóa comment. Bước AI verify hiện dùng cùng abstraction model với synthesis; có ích nhưng không thay thế đánh giá độc lập.

**Không có kết luận rằng đã xảy ra rò rỉ dữ liệu tenant.** Phát hiện ở đây là khoảng trống kiến trúc cho dữ liệu riêng tư. Tương tự, rủi ro bỏ sót do giới hạn ứng viên là xác nhận từ mã; tỷ lệ bỏ sót thực tế cần benchmark.

## 4. Kiến trúc đích: tích lũy bằng chứng trước khi viết câu trả lời

```text
Câu hỏi / chủ đề theo dõi
  → xác định đối tượng, lĩnh vực, thời gian, loại quyết định
  → truy hồi kho bằng chứng đã lập chỉ mục
  → nếu thiếu/cũ: đề xuất tìm trực tiếp trên nguồn người dùng chọn

Thu thập bài + comment + reply + snapshot tương tác
  → lưu bản gốc, phiên bản và tình trạng bao phủ
  → chuẩn hóa tiếng Việt ở bản xử lý riêng
  → khử trùng, khôi phục ngữ cảnh, đánh giá ưu tiên
  → trích xuất mệnh đề nhỏ theo nhánh
  → tổng hợp vấn đề trong bài
  → liên kết vấn đề giữa nhiều bài
  → truy hồi bằng chứng + phản chứng theo câu hỏi
  → AI tổng hợp, kiểm tra trích dẫn, nêu giới hạn
```

### Hợp đồng dữ liệu cần bổ sung

| Đối tượng | Trường tối thiểu | Mục đích |
|---|---|---|
| `ContentRevision` | ContentId, TextRevision, ContextRevision, raw text, normalized text, normalizer version, observed time | Tái hiện nội dung dùng để kết luận; không ghi đè bằng chứng cũ |
| `CollectionCoverage` | job/source/post, reported count nullable, unique fetched, reply coverage, cursor, stop reason, last observed | Phân biệt hết dữ liệu, hết budget, bị chặn, thiếu quyền và chưa lấy hết |
| `MetricObservation` | content, metric/type, count nullable, display value, observed time, adapter version | Theo dõi like/share/react riêng; không suy diễn số ẩn |
| `EvidenceClaim` | quote span, content revision, parent context, target/entity, aspect, assertion, stance, method/confidence | Đơn vị nhỏ có thể kiểm tra và tái sử dụng |
| `ThreadFinding` | issue, supporting/contradicting claims, coverage, context limits, time, provenance | Tổng hợp một bài có phân biệt đồng thuận và tranh luận |
| `IssueCluster` | canonical issue, entity/aspect/scope, member findings, merge/split history | Tổng hợp nhiều bài mà không gộp nhầm thương hiệu/nhóm người |
| `ResearchSnapshot` | question scope, index/model versions, selected evidence, coverage, result, cost | Câu trả lời có thể mở lại và kiểm tra sau khi nguồn đổi |

Tên trên là thiết kế đề xuất. Có thể mở rộng entity sẵn có thay vì tạo toàn bộ bảng mới; quyết định sau impact analysis và thiết kế migration.

### Ví dụ giá trị cần trích xuất

Ví dụ giả lập, không phải dữ liệu đã crawl:

> C1: “App đặt lịch ok nhưng bác sĩ vẫn bắt chờ 2h, mất cả buổi làm.” — 3 like.
>
> C2 reply C1: “Mình cũng vậy, chuyển viện khác vẫn chờ.” — 40 like.
>
> C3 reply C1: “Tôi đi chiều thứ ba thì đúng giờ, chắc tùy khung giờ.” — 1 like.

Phân tích đúng phải giữ được:

- **Bằng chứng:** C1 khen thao tác đặt lịch nhưng mô tả chờ lâu và chi phí thời gian. Sentiment khác nhau theo khía cạnh.
- **Liên kết:** C2 hỗ trợ trải nghiệm chờ; “cũng vậy” cần C1 mới hiểu. C3 đưa điều kiện và phản chứng, không bị loại vì ít like.
- **Suy luận:** độ tin cậy của giờ hẹn là một vấn đề đáng khảo sát; có thể khác theo cơ sở/khung giờ.
- **Giả thuyết:** thông báo trễ và dự báo thời gian chờ có thể có giá trị. Chưa đủ bằng chứng về sẵn sàng trả tiền.
- **Giới hạn:** ba phát biểu trong một hội thoại không đại diện toàn bộ bệnh nhân. Like không phải số người gặp cùng vấn đề, cũng không chứng minh phát biểu đúng.

Kết quả sản phẩm cần là một thẻ vấn đề có đối tượng, hoàn cảnh, tác động, giải pháp đã thử, phản chứng, khoảng trống và bước kiểm chứng tiếp theo.

## 5. Các lớp xử lý tiếng Việt và thang đo

Giữ hai bản: nguyên văn để trích dẫn; bản chuẩn hóa để truy hồi/phân loại. Không xóa emoji, phủ định hoặc sửa toàn bộ viết tắt mơ hồ. Một comment có thể chứa nhiều mệnh đề với nhãn khác nhau.

| Lớp | Xử lý trước AI sinh | Kết quả / giới hạn |
|---|---|---|
| 0. Tính toàn vẹn | kiểm tra ID, reply tree, trùng, thiếu parent, phân trang | context complete/partial; không giả lập parent |
| 1. Chuẩn hóa | teencode có kiểm soát, Unicode, tách câu, giữ emoji và bản gốc | ghi phiên bản và mapping về quote gốc |
| 2. Nhiễu và trùng | exact/near duplicate, URL quảng cáo, mẫu lặp | soft downrank; giữ cluster lặp; không gọi tài khoản là bot |
| 3. Liên quan | lexical + vector + reranker theo câu hỏi/đối tượng | relevance riêng với giá trị; comment hay nhưng lạc đề không được dẫn |
| 4. Chức năng phát biểu | trải nghiệm, khó khăn, nguyên nhân, giải pháp, phản biện, câu hỏi | multi-label theo mệnh đề; có unknown |
| 5. Khía cạnh/sắc thái | entity + aspect + opinion + sentiment; mỉa mai cần context | không gán toàn bộ brand tiêu cực vì một khía cạnh |
| 6. Giá trị bằng chứng | chi tiết cụ thể, tác động, thử nghiệm, context, tính độc lập | vector điểm giải thích được; chưa gọi là xác suất đúng |
| 7. Tương tác/thời gian | react theo loại, reply quan sát, vận tốc thay đổi, nền tảng | chú ý của cộng đồng; tách khỏi nội dung cảm xúc và độ thật |
| 8. Tổng hợp | chọn đại diện mỗi nhánh + phản chứng, AI trích claim/viết kết luận | kiểm tra quote, dependencies, coverage và abstention |

**Không ép một “điểm chất lượng” duy nhất.** UI nên hiển thị riêng: liên quan câu hỏi, độ đầy đủ ngữ cảnh, chi tiết có thể kiểm chứng, giá trị hành động, mức chú ý và mức chắc của phân loại. Điểm ưu tiên chỉ dùng chọn thứ tự đọc; không đổi tên thành “độ tin cậy 92%” khi chưa hiệu chỉnh.

Với bot/người, mặc định chưa xác định. Nội dung lặp hoặc quá nhiều react chỉ là tín hiệu cần kiểm tra; classifier văn bản không đủ để xác nhận danh tính hay điều khiển tài khoản. Cũng không suy ra giới tính, nghề nghiệp hoặc vùng miền của cá nhân chỉ để làm dashboard đẹp hơn.

### Paper và repo có thể học chọn lọc

- **SA2SL / UIT-ViSFD:** minh họa quy trình social listening theo khía cạnh tiếng Việt; dataset 11.122 bình luận về điện thoại. Hữu ích để học schema entity/aspect/sentiment, không đại diện mọi drama, ngành nghề hay startup. Paper nêu mục đích nghiên cứu; cần kiểm tra quyền sử dụng thương mại trước dùng dataset/model trong sản phẩm. [Paper](https://arxiv.org/abs/2105.15079), [repo tác giả](https://github.com/LuongPhan/UIT-ViSFD).
- **ViSoBERT:** encoder cho tiếng Việt trên mạng xã hội, đánh giá nhiều tác vụ phân loại. Phù hợp ứng viên so sánh với baseline nhẹ khi có nhãn project; không tự biến thành bộ trích xuất nỗi đau. [EMNLP 2023](https://aclanthology.org/2023.emnlp-main.315/).
- **ViGoEmotions:** EACL 2026, 20.664 comment và 27 cảm xúc; kết quả cho thấy cách xử lý emoji tác động khác nhau giữa model, giữ emoji tốt với ViSoBERT/CafeBERT. Học cách chạy ablation thay vì mặc định bỏ emoji. Emotion không phải giá trị kinh doanh hoặc sentiment theo thương hiệu. [Paper chính thức](https://aclanthology.org/2026.eacl-long.129/).

Không cần thay toàn bộ stack .NET. Python tiếp tục làm dịch vụ embedding/classifier, job background có hàng đợi và phiên bản artifact. Bắt đầu từ baseline char TF-IDF đã có, đo với encoder tiếng Việt trên cùng tập test; chỉ chuyển model khi có cải thiện có thể tái lập và chi phí chấp nhận được. Các nguồn trên được chọn vì phù hợp, không phải tuyên bố đã rà soát mọi nghiên cứu tới tháng 10/2026.

## 6. Truy hồi toàn kho và cập nhật tiết kiệm

### Tìm kiếm

1. Tạo embedding theo chunk/claim sau khi ingest hoặc text/context đổi, không encode lại tập tài liệu lớn trong mỗi lượt hỏi.
2. Index lưu ContentId, revision, model space, normalizer version, source, thời gian và quyền truy cập. Một model revision không được trộn vector với revision khác.
3. Lấy ứng viên lexical và semantic trên toàn scope được phép; fusion, khử trùng bài/copy, rerank có parent context.
4. Chọn đa dạng bài, nhánh và quan điểm; giữ cả comment ít tương tác và phản chứng.
5. Kiểm tra revision trước khi trả lời; nếu nguồn stale thì báo trạng thái, không dùng quote mới với kết luận cũ.
6. Tách `no relevant evidence`, `insufficient coverage`, `source blocked`, `budget reached`, `index pending`; không biến mọi lỗi thành “không tìm thấy”.

Chưa chọn thêm vector database chỉ vì xu hướng công nghệ. Cần benchmark kích thước kho, RAM, độ trễ và vận hành trước; điều bắt buộc là bỏ cửa sổ 256 nội dung mới nhất khỏi vai trò giới hạn recall của toàn kho.

### Revision và cache

| Thay đổi | Phần phải cập nhật | Phần có thể giữ |
|---|---|---|
| Chỉ like/share/react | metric snapshot, attention/trend, các kết luận có phụ thuộc số liệu | claim văn bản không phụ thuộc metric |
| Sửa text | claim/embedding của nội dung; finding liên quan | nội dung khác không phụ thuộc |
| Thêm reply | claim mới, liên kết nhánh, tổng hợp phạm vi bị ảnh hưởng | claim gốc còn hợp lệ |
| Đổi parent hoặc thiếu context được bổ sung | context revision và claim phụ thuộc ngữ cảnh | claim độc lập đã kiểm tra |
| Nội dung không còn khả dụng hoặc đổi quyền | nguồn, chỉ mục và mọi câu trả lời phụ thuộc theo chính sách | không phục hồi giả bằng cách đổi status |

Chính sách “không tự xóa theo tuổi” vẫn giữ. Phải phân biệt hết hạn cache với xóa dữ liệu crawl. Không để một tối ưu cache vô tình khôi phục tombstone hay vượt quyền dữ liệu.

## 7. Tìm trực tiếp, theo dõi chủ đề và xu hướng

**Tìm trực tiếp trên nền tảng** là luồng riêng: câu hỏi → biến thể truy vấn theo entity/lĩnh vực → chọn nguồn → native search/API hợp lệ → URL bài → crawl comment/reply → hợp nhất với kho → tổng hợp tùy chọn. Không thay bằng web search và gọi đó là tìm mạng xã hội.

Giao diện cần báo từng nguồn: đã tìm, tìm được bao nhiêu bài, lấy được bao nhiêu comment/reply, dừng vì gì, dữ liệu mới tới lúc nào. Không hứa “quét toàn bộ Facebook/TikTok”. Giới hạn nguồn, đăng nhập, rate limit và nội dung không công khai là trạng thái phải thể hiện đúng.

Lịch nên có ba loại job riêng:

- `discover`: tìm bài mới theo chủ đề/nguồn.
- `refresh`: quay lại bài đã biết lấy nội dung/tương tác mới.
- `continue`: tiếp tục cursor của lượt chưa hoàn thành; retry lỗi tạm thời có backoff.

Lịch refresh điều chỉnh theo hoạt động và ngân sách: bài tăng nhanh được kiểm tra thường hơn; bài ổn định giảm tần suất. Không dùng khóa chống trùng vĩnh viễn để chặn mọi lần quan sát sau. Không retry vô hạn lỗi thiếu quyền/CAPTCHA.

Trend cần số quan sát theo thời gian, không chỉ tổng like: tốc độ mention/claim mới, số bài độc lập, độ lan sang nguồn khác, thay đổi cơ cấu khía cạnh và mức bất đồng. Chuẩn hóa theo lượng dữ liệu thu thập và độ phủ nguồn; tăng số job crawl có thể tạo “trend giả”. Với counter giảm/reset, khoảng quan sát lệch hoặc thiếu baseline, trả về chưa đủ dữ liệu.

## 8. UX nên chuyển từ công cụ rời rạc sang quá trình nghiên cứu

| Màn hình | Nội dung chính | Chi tiết mở theo nhu cầu |
|---|---|---|
| Khám phá | Hai mục đích: ý tưởng startup / feedback doanh nghiệp; phạm vi câu hỏi; đáp án tổng quan | ngành/brand, thời gian, nguồn, kho hay tìm mới, giới hạn chi phí |
| Kết quả nghiên cứu | vấn đề chính, ai gặp, tác động, bằng chứng và phản chứng | quote nguyên văn, nhánh reply, phiên bản và phạm vi đã đọc |
| Hội thoại | danh sách gọn, mới nhất trước, trạng thái thu thập/phân tích | mở số liệu; chuyển reader riêng để xem comment |
| Đồ thị | quan hệ giữa bằng chứng và vấn đề; bộ lọc nhất quán | phân biệt edge cấu trúc reply với liên kết ngữ nghĩa suy ra |
| Chủ đề theo dõi | diễn biến và thay đổi kể từ lần xem trước | cảnh báo, nguồn lỗi, lịch cập nhật và budget |

Đồ thị cần có hai chế độ được gọi đúng tên: **mạng hội thoại** (bài/comment/reply) và **bản đồ vấn đề** (claim/aspect/issue/support/contradiction). Màu biểu diễn một chiều phân loại được chọn; kích thước và chú giải không trộn attention với độ chắc của bằng chứng. Aggregate thống kê toàn scope nằm ở server, độc lập số node render để giữ chuyển động mượt.

Các badge kiểu `Partial`, `UnitBudget` cần chuyển thành thông tin có ích: “Đã đọc 24/180 comment có trong kho; 5 nhánh thiếu parent; còn 2 nguồn chưa cập nhật”. Số toàn bộ comment trên nền tảng nếu chưa biết phải ghi chưa biết, không dùng số trong kho thay thế.

## 9. Đo chất lượng trước khi tuyên bố chuẩn

Tạo tập đánh giá do người đọc gán nhãn, có hướng dẫn và phân xử bất đồng. Đề xuất pilot: 1.000 comment thuộc ít nhất 50 hội thoại, 100 câu hỏi thuộc hai mục đích sản phẩm; tăng quy mô sau pilot. Có teencode, phủ định, mỉa mai, quote, reply ngắn, ít react, nhiều chủ đề trong một comment và trường hợp thiếu bằng chứng.

Chia train/dev/test **theo hội thoại, cụm trùng và thời gian**; không để bản sao cùng comment hoặc cùng bài rơi vào cả train/test. Kiểm tra riêng nền tảng/lĩnh vực; không để nhãn quy tắc vừa làm đáp án chuẩn vừa chấm model đã học quy tắc đó.

| Thành phần | Chỉ số / tình huống bắt buộc |
|---|---|
| Thu thập | unique coverage, parent completeness, số trang/cursor, duplicate rate; phân biệt count nguồn và count quan sát |
| Retrieval | Recall@20, nDCG@10 trên nhãn relevance; câu hỏi không trùng từ; bằng chứng đúng nằm ngoài 256 nội dung mới |
| Bộ lọc | recall của comment có giá trị, macro-F1 theo nhãn, lỗi phủ định/mỉa mai; tỉ lệ abstain |
| Cụm vấn đề | độ thuần cụm, false merge cùng từ khác đối tượng, false split khác chữ cùng vấn đề; reviewer kiểm tra |
| Câu trả lời | claim có nguồn hỗ trợ đúng, quote đúng revision, phản chứng, câu hỏi không đủ evidence; không chỉ chấm văn phong |
| Vận hành | p50/p95 tách cold/warm, hàng đợi, freshness, chi phí mỗi kết quả được chấp nhận, lỗi theo nguồn |

Gates kỹ thuật đề xuất: mọi quote có định danh/revision; metric-only update không gọi lại extraction text; API phân trang không lặp/mất comment trên fixture; không rò scope private vào index/cache/export; restore backup thành công ở database tách biệt. Mục tiêu sản phẩm ban đầu để đo, chưa phải SLA: Recall@20 ≥ 0,85 trên tập pilot đã adjudicate, ≥ 95% claim được reviewer xác nhận có bằng chứng hỗ trợ trong audit sample. Phải công bố mẫu, phân bố và độ bất định; vài câu demo không đủ xác nhận đạt chất lượng sản phẩm.

## 10. Backlog có thứ tự và điều kiện hoàn tất

| ID | Ưu tiên | Công việc | Hoàn tất khi | Phụ thuộc |
|---|---|---|---|---|
| OPT-01 | P0 | Chốt snapshot hiện trạng, corpus đánh giá và telemetry coverage | Có baseline câu hỏi, nhãn, latency/cost; giao diện phân biệt partial/blocked | Không |
| OPT-02 | P0 | Tách text/context/metric revision | Metric-only update giữ claim; sửa text/reply/removal vẫn invalidation đúng; kiểm thử SQL | OPT-01 |
| OPT-03 | P0 | Chỉ mục semantic bền vững toàn kho và fusion | Bằng chứng cũ ngoài cửa sổ vẫn được tìm; đo recall/cold-warm; kiểm tra revision/quyền | OPT-01, OPT-02 |
| OPT-04 | P0 | Kế hoạch phục hồi và backup | Không có tự purge theo tuổi; restore thử thành công; báo rõ dữ liệu nào không phục hồi được | Không |
| OPT-05 | P1 | Discover/refresh/continue riêng | Bài đã crawl nhận reply mới; failed run retry được; budget/backoff không nhân job | OPT-02 |
| OPT-06 | P1 | Claim theo nhánh và ThreadFinding incremental | Mỗi kết luận có quote/context; thêm reply cập nhật đúng phạm vi; phản chứng ít like được giữ | OPT-01, OPT-02 |
| OPT-07 | P1 | Reranker và classifier tiếng Việt | Cải thiện held-out theo miền, đo informative recall; artifact version + rollback | OPT-01, OPT-03 |
| OPT-08 | P1 | IssueCluster nhiều bài | Không gộp nhầm brand/aspect; có merge/split và provenance; kiểm tra trên bộ nhãn | OPT-06 |
| OPT-09 | P1 | Dashboard coverage/aggregate, graph hai chế độ | Tổng thống kê không đổi khi giảm node render; màu/edge có ý nghĩa đúng | OPT-06, OPT-08 |
| OPT-10 | P1 | Theo dõi chủ đề và cảnh báo | Có baseline, dedup, cooldown, trạng thái nguồn; không cảnh báo chỉ vì tăng crawl | OPT-05, OPT-08 |
| OPT-11 | P1 | Workspace riêng + cost ledger | Quyền xuyên suốt mọi truy vấn/cache/export; quota không vượt khi chạy đồng thời | Trước khi bán Team |
| OPT-12 | P2 | Pilot thương mại | Có khách trả tiền, báo cáo được sử dụng và gross margin đo từ chi phí thực | OPT-03, OPT-06, OPT-11 nếu Team |

Thứ tự triển khai gần nhất: **OPT-01 → OPT-02 → OPT-03**, xử lý backup song song theo công việc độc lập, rồi OPT-05/06. Không tăng số lớp model trước khi biết lớp nào đang bỏ sót thông tin có giá trị.

Mỗi thay đổi code phải chạy GitNexus impact trước khi sửa symbol, công bố phạm vi ảnh hưởng/rủi ro, thêm regression cho hành vi thực, rồi kiểm tra diff. Báo cáo này chỉ thêm tài liệu nên không thay đổi symbol, schema hay API đang chạy.

## 11. Áp dụng vào mô hình dịch vụ

Giữ giá Explorer/Founder/Research Pro trong [business model hiện tại](../operations/business-model-and-pricing.vi.md) ở trạng thái pilot. Chưa có cơ sở tăng/giảm chỉ từ giá đối thủ. Gói Team tiếp tục chờ tenant isolation và quản lý chi phí.

Nên phân biệt ba loại công việc với hạn mức minh bạch:

1. **Đọc kho:** tìm kiếm và tổng hợp nhanh từ index/finding đã có; trả lời nêu phạm vi và độ mới.
2. **Nghiên cứu mới:** tìm trực tiếp trên nền tảng, crawl thêm và phân tích; hiển thị nguồn, giới hạn, tiến độ, chi phí dự kiến trước chạy.
3. **Theo dõi:** số chủ đề, số nguồn và tần suất cập nhật có ngân sách; chỉ bán cam kết sau khi refresh/alert hoạt động được đo.

Đơn vị giá trị nên là vấn đề có bằng chứng, báo cáo sử dụng được và thay đổi đáng quan tâm. Hạn mức AI/crawl là cơ chế kiểm soát chi phí, không phải lời hứa chất lượng. Tránh “không giới hạn AI/crawl”, giảm giá trọn đời hoặc cam kết quét toàn bộ mạng xã hội. Chỉ thử discount có thời hạn và trần sử dụng sau khi tính margin gồm inference, embedding, browser, storage và hỗ trợ.

Auto seeding không phục vụ mục tiêu hiện tại; bỏ khỏi backlog. Không cần sao chép toàn bộ một nền tảng phục vụ tổ chức lớn để tạo giá trị cho founder/SME.

## 12. Trạng thái sau lượt nghiên cứu

- Đã đối chiếu nguồn VNPT chính thức với các đường xử lý trọng tâm trong repo; đã đọc lại code xác nhận các giới hạn nêu trên.
- Đã tạo backlog có dependencies, tiêu chí hoàn tất và hướng đo chất lượng.
- Chưa thay model, triển khai index mới, tạo bảng mới, chạy thêm AI trả phí hay sửa crawler trong lượt này.
- Chính sách không tự xóa dữ liệu theo tuổi từ lượt sửa trước được giữ. Số liệu mất dữ liệu/kiểm thử của lượt đó ở [báo cáo riêng](../archive/missing-crawled-posts-audit.vi.md); không coi đó là lần đo production mới trong báo cáo này.

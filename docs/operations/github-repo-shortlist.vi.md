# GitHub shortlist cho BrandTracker

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày khảo sát: 03/10/2026. Phạm vi: nguồn Reddit, search hội thoại, topic/semantic analysis. Đây là kết quả nghiên cứu và kiểm tra khả năng tích hợp, chưa cài các package hoặc thay backend hiện tại.

## Kết luận

Ưu tiên thử adapter **Arctic Shift** cho dữ liệu lịch sử, **Lucene.NET** cho search lexical trên C#, **BERTopic** cho gom chủ đề. Giữ SQL Server là nguồn dữ liệu chuẩn và giữ collector hiện tại cho Reddit live khi nguồn chấp nhận request. Không cần chuyển toàn bộ project sang Python hoặc thêm đồng thời nhiều search engines.

### 1. ArthurHeitmann/arctic_shift — ưu tiên thử nguồn dữ liệu

[Repository](https://github.com/ArthurHeitmann/arctic_shift) · [API docs](https://github.com/ArthurHeitmann/arctic_shift/blob/master/api/README.md)

Cung cấp archive, API và scripts xử lý dump. Có post/comment search, ID lookup và comment tree. Dữ liệu comment có link_id/parent_id để dựng hội thoại. API ghi rõ không bảo đảm uptime/performance; search keyword có giới hạn phạm vi. Đây là archive độc lập, không phải cách gọi khác tới endpoint Reddit đang trả 403.

**Đã thử thật:** GET `/api/comments/search?link_id=ptt967&limit=1&fields=id,parent_id,link_id,created_utc` qua host `arctic-shift.photon-reddit.com`, không Authorization, trả HTTP 200 và một record với đủ bốn field. Chỉ lấy metadata, không tải text/author hàng loạt. Một request thành công chưa chứng minh độ đầy đủ, tốc độ hoặc SLA.

**Tích hợp đề xuất:** adapter nguồn riêng và nhãn archive; lưu thời điểm archive, không ghi đè content live mới hơn; mapping parent IDs; checkpoint theo pagination thực tế. Không dùng archive để tự phục hồi text đã suppressed/deleted trong project. Chưa xác minh license toàn bộ code/dataset cho trường hợp thương mại; cần tách quyền dùng code, API và dữ liệu.

### 2. sirkris/Reddit.NET — phù hợp C# khi có OAuth

[Repository](https://github.com/sirkris/Reddit.NET)

.NET Standard, C#, MIT; có models/controllers cho posts/comments, OAuth, rate-limit handling và monitoring. Có thể dùng sau interface nguồn hiện tại hoặc tham khảo typed models/refresh flow. Không giải quyết nhu cầu bỏ OAuth, và các thông số quota trong README không nên coi là chính sách Reddit hiện hành. Cần integration test với .NET 10 trước khi thay client đang có.

### 3. praw-dev/asyncpraw — tham khảo collector và comment forest

[Repository](https://github.com/praw-dev/asyncpraw) · [Quick start](https://github.com/praw-dev/asyncpraw/blob/main/docs/getting_started/quick_start.rst)

Python async wrapper có comment forest và replace_more. Phù hợp worker Python nếu sau này cần hệ sinh thái xử lý dữ liệu, hoặc làm mẫu kiểm tra traversal. Cần OAuth credentials; không phải public-JSON workaround. Với stack hiện tại, thêm Python chỉ để crawl chưa đem lại lợi ích rõ so với client C# đã có checkpoint/request budget.

### 4. Serene-Arc/bulk-downloader-for-reddit — tham khảo archive/import

[Repository](https://github.com/Serene-Arc/bulk-downloader-for-reddit)

Tên repo cũ aliparlakci chuyển hướng tới Serene-Arc. Có CLI download/archive/clone; archive hỗ trợ submission metadata và comments, xuất JSON/XML/YAML. Hữu ích cho adapter import/export và workflow offline. Không coi tuyên bố “không cần login” là bảo đảm không dùng cơ chế API authentication hoặc sẽ vượt được 403. Chưa chạy live. Không cần tích hợp phần media cho mục tiêu search comment.

### 5. apache/lucenenet — ưu tiên search lexical

[Repository](https://github.com/apache/lucenenet)

Thư viện full-text C#, indexing, analyzers, highlighting, faceting/grouping. Có thể thay substring SQL bằng index comment-level với title/topic của parent, lọc metadata và xếp hạng phù hợp. Không cần service search riêng cho MVP một instance. README vẫn đánh dấu dòng 4.8 beta; cần pin version và benchmark.

**Thiết kế đề xuất:** SQL giữ dữ liệu chuẩn; job cập nhật index theo content ID/version; purge đồng thời SQL và index; trường body là trọng tâm, title/selftext là context có trọng số riêng. Đánh giá bằng tập query có kết quả đúng do người dùng gán, không chỉ nhìn response nhanh hơn.

### 6. MaartenGr/BERTopic — ưu tiên khám phá chủ đề

[Repository](https://github.com/MaartenGr/BERTopic) · [License MIT](https://github.com/MaartenGr/BERTopic/blob/master/LICENSE)

Topic modeling bằng embeddings và c-TF-IDF, có transform document mới, đại diện topic và tùy chọn multilingual. Chạy batch Python riêng, nhận title+selftext của post rồi lưu topic assignment/version vào SQL. Reply có thể được phân tích riêng cùng parent context để tránh gán sai câu ngắn như “me too”.

BERTopic khám phá clusters; không tự trở thành bộ phân loại taxonomy cố định, cũng không xác nhận pain point, mức độ nghiêm trọng hay đồng thuận. Cần dữ liệu đánh giá và ngưỡng outlier. Không bắt buộc dùng external LLM cho bước đầu.

### 7. huggingface/sentence-transformers — semantic retrieval/reranking

[Repository](https://github.com/huggingface/sentence-transformers)

Repo UKPLab cũ chuyển hướng sang Hugging Face. Hỗ trợ embeddings/retrieval/reranking. Phù hợp tìm cùng ý khác từ và gom comment tương tự, sau khi có baseline lexical. Chọn model theo ngôn ngữ, latency và license model riêng; embedding comment nên có context được giới hạn. Chưa tải weights, benchmark hoặc chạy GPU trong khảo sát này.

### 8. CornellNLP/ConvoKit — analytics theo hội thoại

[Repository](https://github.com/CornellNLP/ConvoKit)

Toolkit Python MIT phân tích conversational features, có các mô hình cấu trúc hội thoại và ví dụ Reddit. Phù hợp phase analytics sâu; mapping Conversation=post thread, utterance=comment, reply_to=parent, speaker=author khi có. Không nên thêm tất cả metrics học thuật vào dashboard trước khi có câu hỏi sản phẩm cụ thể. License dataset cần kiểm tra riêng.

## Các hướng chưa ưu tiên

- [redlib-org/redlib](https://github.com/redlib-org/redlib): frontend đọc Reddit; tham khảo trình bày cây hội thoại, chưa chứng minh phù hợp ingestion hàng loạt hoặc xử lý được 403 ở môi trường này.
- [opensearch-project/OpenSearch](https://github.com/opensearch-project/OpenSearch): distributed REST search engine; cân nhắc khi cần nhiều replicas/index lớn, hiện tăng chi phí vận hành so với embedded index.
- `wandringspirit/reddit-crawler`: có trong search index nhưng mở trực tiếp GitHub trả 404 trong lần khảo sát. Không xếp vào danh sách có thể dùng cho đến khi xác minh truy cập source.
- Các repo public `.json` tương tự easy-reddit-downloader: đổi wrapper không đủ chứng minh giải quyết giới hạn truy cập của nguồn. Không chọn dựa trên README “no API key” hoặc số sao.

## Thứ tự triển khai đề xuất

1. Arctic Shift POC giới hạn 5–10 threads: kiểm tra post lookup, parent links, missing items, timestamp và coverage. Archive phải hiển thị khác nguồn live.
2. Lucene.NET baseline: cùng một tập dữ liệu, so SQL substring với search theo relevance; bảo đảm purge/tombstones lan sang index.
3. BERTopic batch trên post title+selftext; review nhãn topic thủ công trước khi tự gán topic vào UI.
4. Sentence Transformers và ConvoKit sau khi có tập evaluation và nhu cầu cụ thể.

API GitHub metadata trên IP hiện tại trả 403 rate limit exceeded, nên không báo số sao/ngày commit cuối như dữ kiện đã xác minh. Phần đánh giá dựa trên repository/docs truy cập được qua web và probe Arctic Shift nhỏ nêu trên; không phải audit bảo mật, license hoặc benchmark toàn bộ repos.

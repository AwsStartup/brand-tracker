# Crawl Threads trong BrandTracker

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày kiểm tra: 07/10/2026. Repo tham khảo: [galihkjaya/threadscraper](https://github.com/galihkjaya/threadscraper), commit `2bde447ebbdfabe45198e6267929e60930a9eebc`.

## Kết quả và phạm vi

Đã clone repo vào `.upstream/threadscraper` để phân tích. Phần tích hợp chạy bằng C# trong `ThreadsClient`, qua luồng `CrawlBatch → CrawlJob → SourceCollector → ContentStore`. Không cần chạy CLI Python, cài Playwright, hay cung cấp tài khoản Threads.

Nguồn `threads` hỗ trợ thu thập theo URL bài công khai, lưu nội dung gốc, lượt thích, thời gian, permalink và reply có quan hệ cha xác định. Dữ liệu đi vào thư viện hội thoại, trang đọc comment 50 mục, đồ thị, bộ lọc nguồn và kho phục vụ nghiên cứu. Crawl không tự gọi AI; phân tích/tổng hợp sử dụng các chức năng và ngân sách AI hiện có.

**Đây là adapter cho giao diện web công khai, không phải API chính thức, không bảo đảm lấy toàn bộ reply.** Khả năng truy cập phụ thuộc phản hồi của Threads. Đặc biệt, kiểm tra trực tiếp đã gặp `has_next_page: true` nhưng `end_cursor: null`. Những phần này phải được báo thiếu; không thể suy ra đã lấy đủ chỉ vì HTTP 200.

## Phân tích repo gốc

| Thành phần | Cách hoạt động | Đánh giá và cách áp dụng |
| --- | --- | --- |
| `searcher.py` | Mở Chromium, tìm theo keyword, cuộn tối đa 10 lần; lấy shortcode từ liên kết và phản hồi GraphQL | Hữu ích để tìm ứng viên, nhưng không kiểm tra đầy đủ ngữ cảnh mỗi shortcode. Chưa đưa vào sản phẩm; hiện crawl theo URL rõ ràng. |
| `scraper.py` — session | Chặn request của trình duyệt công khai để lấy LSD/CSRF; sau 3 lỗi 403 sẽ thử làm mới | Tận dụng nguyên lý phiên ẩn danh. Bản C# lấy LSD từ HTML công khai và CSRF trong cookie HTTP cùng phiên; token chỉ ở bộ nhớ, không dùng cookie tài khoản. |
| `shortcode_to_id` | Giải shortcode bằng bảng chữ cái base64-like | Port sang `BigInteger` để ID 19 chữ số không bị mất chính xác. |
| `fetch_post_replies` | POST query `BarcelonaPostPageDirectQuery`, doc ID cố định và Relay flags | Tận dụng request schema và flags; cô lập trong adapter để dễ cập nhật khi nguồn thay đổi. |
| `parse_replies` | Duyệt `data.data.edges[].node.thread_items[].post` | Tận dụng field mapping, thêm kiểm tra ID, bài đích, lỗi GraphQL và trạng thái phân trang. |
| Nhận diện reply | Gán `type=reply` khi vị trí `i > 0` | Không chứng minh comment đang trả lời bài nào. Bản C# không suy ra ID cha từ vị trí preview hoặc username. |
| `cli.py` — nội dung bài | Dùng text của row đầu tiên làm `post_text` | Có nguy cơ biến comment thành ngữ cảnh gốc. Bản C# yêu cầu tìm đúng media ID/shortcode của bài được yêu cầu. |
| `cleaner.py` | Xóa URL, mention, emoji; sửa dấu câu/khoảng trắng; lọc độ dài và chữ ASCII | Không dùng. Các chi tiết này có thể là tên công ty, bằng chứng, sắc thái mỉa mai hoặc phản hồi ngắn có giá trị. Lưu lời gốc; đánh giá tín hiệu sau. |
| Lượt thích/reply count | Giá trị thiếu được chuyển thành 0 | Bản C# giữ `null` nếu không biết; lượt thích bị ẩn cũng là `null`. |
| Phân trang | Chỉ một query cho mỗi shortcode; không đi tiếp cursor hay các nhánh độc lập | Bổ sung hàng đợi nhánh và checkpoint; chỉ thử trang sau nếu nguồn cung cấp cursor hợp lệ. Phân trang cursor hiện chỉ được kiểm thử mô phỏng do mẫu live không có end cursor. |
| Checkpoint/CSV | Ghi CSV và checkpoint riêng; đánh dấu theo bài, bỏ qua cả `failed_posts` khi chạy lại | Có cửa sổ crash tạo trùng/mất tiến độ; bài từng lỗi có thể bị bỏ luôn. Dùng transaction SQL và upsert hiện có. |
| Ngân sách | `--limit` kiểm tra trước cả batch, có thể vượt sau khi thêm toàn bộ rows | `SourceCollector` áp dụng giới hạn comment/request chính xác, kể cả giữa trang. |
| Lỗi | Nhiều nhánh bắt mọi exception rồi trả `None`/`[]` | Phân biệt bị chặn, hết budget, lỗi cấu trúc, thiếu cursor và bài không khả dụng. |

Tám file Python parse cú pháp được. Không tìm thấy test suite trong commit đã kiểm tra. `is_indonesian` có trong cleaner nhưng CLI không gọi; không nên mô tả repo là đã thực hiện lọc ngôn ngữ Indonesia. Keyword tìm kiếm chỉ thay dấu cách bằng `+`, chưa encode đầy đủ ký tự đặc biệt. CSV đếm dòng vật lý, chưa tương đương số record khi text có xuống dòng; checkpoint cũng không gắn chặt với cấu hình/đường dẫn output.

## Cách adapter vận hành

1. Chỉ nhận URL HTTPS trên `threads.com`, `www.threads.com`, `threads.net`, `www.threads.net`, dạng `/@username/post/code` hoặc `/t/code`. Không tải host tùy ý, URL profile/search hoặc link rút gọn.
2. Chuẩn hóa cùng shortcode về `threads:t3_<code>`; `.net` và `.com` không tạo hai bài khác nhau. Comment dùng `threads:t1_<numeric-id>`.
3. Lấy phiên công khai ở host cố định `www.threads.com`. Lượt bootstrap được tính vào request budget. Các job dùng chung giới hạn tốc độ và khóa phiên.
4. Gọi GraphQL TOP. Yêu cầu đúng post ID xuất hiện trên trang đầu; dữ liệu có lỗi GraphQL không được coi là thành công.
5. Tách nhóm chứa tổ tiên + bài đích khỏi các cạnh reply. Item đầu trong cạnh reply được gắn vào bài đang truy vấn. Preview chưa xác định cha được chờ xác nhận qua query nhánh; không lưu quan hệ giả.
6. Những comment có `direct_reply_count > 0` được đưa vào hàng đợi để lấy reply của chính comment đó. Query nhánh xác nhận các liên kết trả lời sâu hơn.
7. Có cursor thì lưu để tải tiếp. Cursor lặp/nội dung trang lặp bị chặn. Thiếu cursor thì ghi nhận nhánh chưa lấy đủ; tiếp tục phần còn lấy được trong budget và trả `Partial` khi kết thúc.
8. Upsert comment và checkpoint trong transaction. Nếu budget cắt giữa trang, lần tiếp tục tải lại trang đó và loại trùng bằng ID, không bỏ phần cuối.

Token/cookie không nằm trong `CursorJson`, `RawJson`, status hoặc log của adapter. Phiên chỉ ở bộ nhớ, hết hạn sau 20 phút; khi gặp 403 sẽ dừng, và lần tiếp tục sau lấy phiên mới. Không chạy vòng refresh 403 liên tục. HTTP 429 và lỗi tạm thời dùng cơ chế retry có giới hạn sẵn có, mỗi lần thử đều tính budget.

## Sử dụng

Vào **Nguồn dữ liệu → Threads · Bài viết và reply**, dán URL bài và chọn budget. Có thể gửi nhiều URL bằng batch hiện có. Trong **Hội thoại**, lọc nguồn Threads rồi mở bài để đọc theo nhánh. Lượt thích dùng làm điểm nguồn, không phải độ đúng của ý kiến.

```json
POST /api/sources/threads/threads/batch
{
  "urls": ["https://www.threads.com/@zuck/post/CuVYy5Fvrrd"],
  "maxComments": 80,
  "maxRequests": 12
}
```

Route có chữ `threads` hai lần vì mẫu route là `/api/sources/{source}/threads/batch`. Cần phiên quản trị/CSRF hoặc API key theo chế độ bảo vệ đang bật. Theo dõi `/api/runs/{id}`; tiếp tục bằng `POST /api/runs/{id}/resume` với budget tổng lớn hơn. Giới hạn mỗi bài vẫn là 5.000 comment, 500 request.

Cấu hình `Sources:ThreadsEnabled` (mặc định bật), `Sources:RequestsPerMinute` và `Sources:RetentionHours` dùng chung chính sách nguồn. Không cần migration schema riêng. Khi bật chế độ tài khoản, Threads được đưa vào public catalog như các nguồn công khai khác; việc thu thập vẫn là chức năng quản trị.

## Trạng thái cần hiểu đúng

| Mã | Ý nghĩa |
| --- | --- |
| `RequestBudget` / `CommentBudget` | Dừng đúng giới hạn do người dùng đặt; còn tiến độ để tiếp tục. |
| `ThreadsPaginationUnavailable` | Nguồn báo còn dữ liệu nhưng không cấp cursor hợp lệ. Đã lưu phần thu được; tiếp tục không bảo đảm sẽ có thêm. |
| `ThreadsRepliesUnverified` | Còn preview chưa xác định cha hoặc thiếu thông tin số reply. Không báo đầy đủ. |
| `ThreadsSessionUnavailable` | HTML/cookie công khai không cung cấp phiên cần thiết. |
| `ThreadsPostUnavailable` | Không xác nhận được bài đích trong phản hồi. |
| `ThreadsQueryFailed` / `ThreadsLayoutChanged` | Query có lỗi hoặc schema thay đổi. |
| `SourceAccessDenied` / `SourceRateLimited` | Bị từ chối hoặc giới hạn tốc độ; giữ tiến độ đã commit. |

`Complete` chỉ có nghĩa đã xử lý xong phần nguồn công khai cung cấp theo metadata và nhánh xác định được; không bao gồm reply bị xóa, ẩn, cần đăng nhập hoặc các dữ liệu nền tảng không trả về.

## Giới hạn và bước cải thiện tiếp theo

- Chưa có discovery theo keyword, theo tài khoản hoặc cron theo xu hướng Threads. Việc tìm bài và việc phân tích nội dung là hai bước khác nhau; keyword discovery không thay cho tổng hợp ngữ nghĩa.
- Query ID/Relay flags là giao thức web không ổn định. Cần theo dõi thay đổi schema và triển khai adapter phân trang phù hợp khi có giao thức đã kiểm chứng; không tự tạo cursor từ số comment.
- Chưa đọc OCR, âm thanh, nội dung ảnh/video hoặc nội dung URL ngoài. Caption là phần bằng chứng có thể dùng, không đại diện toàn bộ ngữ cảnh đa phương tiện.
- Những đoạn preview không biết cha không được gán tùy tiện; có thể giảm số comment được lưu so với UI nguồn, đổi lại tránh dựng sai cây.
- Reply TOP và dữ liệu công khai là mẫu có thiên lệch tương tác. Không suy ra tỷ lệ của toàn xã hội hay độ khả thi startup chỉ từ lượt thích.
- Cộng đồng hiện ghi `Threads`, chưa tự phân nhóm theo creator/chủ đề. Có thể gán chủ đề nghiên cứu khi crawl.

## Kiểm thử

`backend/tests/TopProblem.Tests/ThreadsTests.cs` kiểm tra URL và ID lớn, giữ text, nhận diện bài gốc, reply nhiều cấp, phiên, 403, lỗi payload, cursor lặp/thiếu và resume SQL. Các test unit dùng dữ liệu tự tạo; không trộn vào kho thật.

Kiểm tra trực tiếp đã xác nhận query hoạt động với phiên công khai và bài `CuVYy5Fvrrd`, có nhiều reply và có `has_next_page=true`/`end_cursor=null`. Không coi test mô phỏng là bằng chứng phân trang live đã hoàn chỉnh.

Smoke qua API BrandTracker ngày 07/10/2026 đã lấy **80 comment, gồm 41 reply trả lời comment khác, qua 6 lượt HTTP**, sau một lần tăng budget và tiếp tục. Job `5f120927-2227-42e7-beab-594d0f0677f4` dừng đúng `Partial / CommentBudget`. Không trùng ID; trang đầu trả 50 comment. Nguồn báo 25.682 direct reply ở bài gốc tại thời điểm thử; đây không phải số đã thu thập. Báo cáo ở `artifacts/threads-smoke-summary.json`.

Toàn bộ **244 test .NET đã qua**, gồm 20 test mới cho Threads, không có test bị skip. Test UI hội thoại và nghiên cứu cũng qua. Kiểm tra trình duyệt trên dữ liệu thật xác nhận chọn nguồn Threads, nút crawl được bật, bộ lọc Threads, permalink, trang 50 comment và nút xem thêm hoạt động; không có lỗi JavaScript. Ảnh kiểm tra ở `artifacts/threads-sources-ui.png` và `artifacts/threads-conversation-ui.png`.

Có thể chạy lại bằng `scripts/smoke-threads.ps1`. Script nhận `TOPPROBLEM_SMOKE_EMAIL`/`TOPPROBLEM_SMOKE_PASSWORD` hoặc `TOPPROBLEM_SMOKE_API_KEY` từ môi trường, thực sự tạo job có budget và chỉ kiểm tra cơ chế thu thập; không phát sinh lời gọi AI. Bài mẫu là bài công khai có nhiều reply, không phải tập đánh giá chất lượng insight tiếng Việt.

License và ghi nhận phần sử dụng ở `third-party/threadscraper/`. Bản clone nằm trong `.upstream/` và bị Git ignore; runtime chỉ dùng mã adapter trong project.

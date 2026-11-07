# MVP đa nguồn — 04/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

## Chạy và sử dụng

Tại thư mục project:

```powershell
$env:ConnectionStrings__TopProblem='Server=.\SQLEXPRESS01;Database=TopProblem;Integrated Security=True;TrustServerCertificate=True'
$env:Database__AutoMigrate='true'
dotnet run --project backend/src/TopProblem.Api --launch-profile http
```

Mở http://127.0.0.1:5188. Chọn nguồn ở form thu thập:

1. **Reddit · Arctic Shift archive**: ví dụ `https://www.reddit.com/comments/ptt967/`. Hoặc mở phần lấy danh sách subreddit, nhập `redditdev`, lấy bài và gửi danh sách vào hàng đợi.
2. **YouTube · Comment công khai**: ví dụ `https://www.youtube.com/watch?v=jNQXAC9IVRw`. Hỗ trợ URL watch, youtu.be, shorts, live và embed; chỉ crawl comment công khai của video, không phải live chat.
3. Đặt comment/request budget. Bắt đầu với 25 comment và 8 request để kiểm tra mạng. Batch tối đa 50 URL cùng nguồn, xử lý lần lượt.
4. Theo dõi hàng đợi. Khi `Partial / CommentBudget`, tăng budget trên form rồi bấm tiếp tục. Budget resume là tổng, không phải phần tăng thêm. ID đã lưu được dedup.
5. Chọn nguồn trong search, tìm từ khóa, mở hội thoại và tải JSON. Title/description bài gốc là ngữ cảnh và đầu vào gợi ý topic; kết quả comment vẫn dựa trên nội dung comment.

## Đã tích hợp

`ArcticShiftClient` gọi public archive API, lấy post trước, cây comment sau và mở rộng ID bị collapse. Archive dùng namespace `reddit-archive`, riêng với `reddit` live. `SourceObservedUtc` giữ thời điểm archive; `RetrievedUtc` là thời điểm ứng dụng nhận dữ liệu. Không ghi đè bản live bằng archive. Local suppression áp dụng cho cả hai bản của cùng Reddit ID.

`YouTubeClient` là adapter C# theo phương pháp public page/continuation của youtube-comment-downloader, có MIT notice trong `THIRD_PARTY_NOTICES.md`. Không bundle Python worker. Adapter giữ parent trong reply continuation, hỗ trợ hai dạng comment payload và dừng rõ lỗi khi cấu trúc không nhận diện được. Trường `youTube` trong response chứa thời gian tương đối, likes dạng text và creator heart nếu quan sát được; không biến `114K` thành số chính xác giả định.

`SourceCollector` lưu nội dung và cursor trong cùng transaction SQL. Trang vượt comment budget được đọc lại khi resume và dedup; request thất bại cũng tính vào budget. Khi nguồn trả thiếu ID, checkpoint được giữ và job báo Partial. Rate limit mặc định 20 request/phút/nguồn, chia sẻ giữa job và discovery trong một process; không phải distributed limiter. Chạy MVP với một API instance và một Hangfire worker.

Migration thêm Source/CursorJson vào CrawlRuns, SourceObservedUtc vào Contents, dùng binary collation và EF comparer cho ID có phân biệt hoa/thường. Không thay collation text tìm kiếm. Cấu hình FTS là tùy chọn; môi trường kiểm chứng sử dụng SQL substring.

## API

```http
POST /api/sources/reddit-archive/threads/batch
Content-Type: application/json
Idempotency-Key: my-research-batch-001

{"urls":["https://www.reddit.com/comments/ptt967/"],"maxComments":25,"maxRequests":8}
```

Đổi source thành `youtube` và dùng URL video để thu thập YouTube. Dùng key mới cho batch mới; key cũ replay batch, không crawl lại. Các route run/search/thread/export cũ dùng được cho cả hai nguồn. `/api/status` công bố nguồn đã bật; không phải health probe tới từng nền tảng.

`GET /api/archive/discover?subreddit=redditdev&limit=25&query=api` trả posts và `after`; truyền giá trị `after` vào tham số `before` của trang sau. Pagination theo thời gian có thể bỏ sót bài trùng giây biên; không coi discovery là inventory đầy đủ.

## Kiểm chứng và giới hạn

- Đã crawl live và resume 25 → 80 comment cho mỗi nguồn qua API → Hangfire → SQL → search/thread/export.
- Mẫu Reddit: 80 comment, 72 reply, max depth 5, không thiếu parent.
- Mẫu YouTube: 80 comment, 60 reply, max depth 2, không thiếu parent.
- Kiểm chứng cuối 04/10/2026: **60 tests pass, 0 skipped**, gồm SQL Server integration tests; API smoke pass; multisource live smoke pass. Discovery archive HTTP 200, trả 3 bài và cursor.
- Live smoke cuối tăng lên **100 comment mỗi nguồn**: Reddit 90 reply/2 requests, YouTube 75 reply/9 requests. Đây là request count của job smoke mới, có dùng dữ liệu đã lưu để dedup.
- Cả hai dừng Partial vì budget; không xác nhận tải toàn bộ comment. Bản Release được publish tại `artifacts/publish` (gitignore).
- YouTube có thể trả nội dung xếp hạng; không cam kết thứ tự thời gian, toàn bộ replies hoặc live chat. Timestamp comment không có số chính xác thì để null, giữ chuỗi thời gian nguồn.
- Topic là taxonomy quy tắc tiếng Việt/Anh nhỏ, có thể sai hoặc chưa phân loại. Không phải AI classification, semantic search hay kết luận phân tích đã xác thực.
- TTL mặc định 24 giờ, trong khoảng 1–48 giờ; hết hạn nội dung không còn xuất hiện trong search. Chưa có reconciliation xóa/sửa với toàn bộ nguồn hay index lịch sử vĩnh viễn.
- Không triển khai proxy rotation, CAPTCHA bypass, Crawlee, Facebook/TikTok/X ở MVP này. Hai adapter đã chạy trực tiếp bằng HTTP; thêm browser runtime lúc này không cần thiết.
- Docker chưa được xác thực trên máy này; local .NET và SQL Server là đường chạy đã kiểm chứng.

## Kiểm thử

```powershell
$env:TOPPROBLEM_TEST_SQL='Server=.\SQLEXPRESS01;Database=master;Integrated Security=True;TrustServerCertificate=True'
dotnet test
./scripts/smoke-api.ps1
./scripts/smoke-multisource.ps1
```

Script multisource mặc định chỉ kiểm tra dữ liệu hiện có và validation. Thêm `-Live` để chủ động gọi nguồn, tạo hai job giới hạn và kiểm tra kết quả. Nếu nguồn chặn, script báo lỗi rõ; không tự coi dữ liệu demo là kết quả crawl thật.

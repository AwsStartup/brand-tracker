# Phân tích và tích hợp TikTok comments

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày kiểm tra: 07/10/2026. Nguồn: [maja-829/tiktok-comments-scraper](https://github.com/maja-829/tiktok-comments-scraper), commit `53d6805a8d2dfd849e0e02bcddec5ca1d21b880b`. Clone ở `.upstream/tiktok-comments-scraper`; MIT license và attribution ở `third-party/tiktok-comments-scraper/`.

## Kết luận

Repo có endpoint và mapping trường dữ liệu có thể tận dụng, nhưng không đủ để chạy nguyên bản hoặc bảo đảm crawl hoàn chỉnh. BrandTracker dùng adapter C# `TikTokClient` và cơ chế lưu SQL/budget/resume hiện có, không chạy Python CLI của repo.

**Đã kiểm tra bằng dữ liệu thật qua API BrandTracker:** video `7171782248281165058`, lấy 80 comment, gồm 40 reply, 6 lượt HTTP; job `19d92c09-dd73-4170-99b0-7d66cd151982` dừng `Partial / CommentBudget`. Đã thử tiếp tục sau lần dừng ban đầu, không trùng ID, trang hội thoại trả 50 comment đầu. Nguồn báo 68.739 comment tại thời điểm thử; đây không phải số đã thu thập. Báo cáo máy đọc ở `artifacts/tiktok-smoke-summary.json`.

Video mẫu là nội dung giải trí. Kết quả chứng minh thu thập và giữ cây reply, không chứng minh khả năng tổng hợp insight startup. Chưa gọi AI để phân tích video mẫu.

## Các vấn đề trong repo gốc

| Vị trí | Phát hiện từ mã nguồn | Cách xử lý khi tích hợp |
| --- | --- | --- |
| `extractors/utils.py` | File dừng giữa docstring của `parse_aweme_id_from_url`; `ast.parse` báo `SyntaxError`. Thiếu `iter_unique`, `is_comment_like` được import ở CLI | Không chạy nguyên repo; viết parser URL riêng có kiểm tra host. |
| `outputs/formatter.py` | Relative import `..extractors` không tương thích cách CLI import top-level `outputs` khi chạy `python backend/src/main.py` | Không mang cấu trúc Python vào ứng dụng .NET. |
| `comments_parser.py` | Thử mobile HTML/SIGI_STATE, oEmbed, rồi endpoint comment | Dùng endpoint comment đã thử live. Không phụ thuộc đường dẫn SIGI giả định hoặc oEmbed vốn không trả comment. |
| API comment | Một request với `count=max_items`, không cursor, không gọi endpoint reply | Bổ sung root cursor, hàng đợi reply, phân trang từng nhánh và chống cursor đứng yên. |
| Lỗi mạng/schema | Nhiều trường hợp trả `[]` | Phân biệt lỗi nguồn với hội thoại rỗng đã xác nhận. |
| `main.py` | Khi live không có kết quả, dùng `sampleComments` từ file đầu vào | Không dùng fallback này; dữ liệu demo không được nhập như dữ liệu thật. |
| Formatter | Thiếu score/time chuyển thành 0; dùng `or` mất phân biệt thiếu với 0; `bool("0")` có thể thành true | Giữ unknown là null, số 0 thật vẫn là 0, timestamp không hợp lệ không biến thành năm 1970. |
| Cây hội thoại | Không xuất ID cha reply đầy đủ | Dùng `reply_id` và `reply_to_reply_id`, kiểm tra video ID và quan hệ nhánh. |
| Export/checkpoint | Export JSON/JSONL/CSV, chưa có transaction/idempotency/resume theo trang | Dùng `ContentStore` và `SourceCollector` của project. |

Dependencies được khai báo là `httpx==0.27.0`, `tenacity==8.5.0`. Không tìm thấy test suite. Các số hiệu năng/tỷ lệ thành công quảng bá trong README không được coi là kết quả đã kiểm chứng. Phần probe dùng `httpx.utils.quote` cũng cần kiểm tra tính tương thích dependency nếu định sửa CLI độc lập.

## Cách tích hợp hoạt động

1. Nhận URL HTTPS TikTok đầy đủ trên host cho phép, dạng `/@username/video/id` hoặc `/v/id.html`. Không nhận link `vm`/`vt` rút gọn và không truy cập host do người dùng tùy ý cung cấp.
2. Lấy `https://www.tiktok.com/api/comment/list/` với `aweme_id`, `count=20`, `cursor`, `aid=1988`.
3. Dùng endpoint `list/reply/` với `item_id` và `comment_id` cho nhánh có reply. Xen kẽ trang comment gốc và các nhánh để budget nhỏ vẫn có cả hai loại dữ liệu.
4. `SourceCollector` áp dụng budget, rate limit, upsert và transaction. Khi hết budget giữa trang, giữ cursor cũ để tiếp tục tải lại phần trang chưa dùng, loại trùng bằng ID.
5. Comment lưu `digg_count` làm điểm nguồn, ID tài khoản làm author, thời gian UTC, nội dung nguyên gốc và permalink. Không lưu toàn bộ profile/avatar; metadata nhỏ gồm ngôn ngữ, pin, tên hiển thị và ID cha.
6. Bài gốc dùng title từ `share_info.title` khi nguồn cung cấp; `share_info.desc` là mô tả comment nên không dùng làm nội dung video. Nếu không có title, hiển thị rõ `Video TikTok <id>`. Chưa có transcript/OCR video.
7. Sau crawl, dữ liệu dùng được trong hội thoại, đồ thị, bộ lọc và kho nghiên cứu. Crawl không tự động tạo insight hoặc gọi AI.

## Cách dùng

Trong **Nguồn dữ liệu**, chọn **TikTok · Comment công khai**, dán URL video, đặt giới hạn. Có thể nhập batch nhiều URL. Trong **Hội thoại**, lọc TikTok rồi mở bài; giao diện dùng cây reply, điểm nguồn và từng trang 50 comment.

```json
POST /api/sources/tiktok/threads/batch
{
  "urls": ["https://www.tiktok.com/@_/video/7171782248281165058"],
  "maxComments": 80,
  "maxRequests": 12
}
```

API yêu cầu phiên quản trị/CSRF hoặc API key theo cấu hình. Theo dõi `/api/runs/{id}`, tiếp tục bằng `/api/runs/{id}/resume` với budget tổng lớn hơn. `Sources:TikTokEnabled` mặc định bật; dùng chung `RequestsPerMinute` và `RetentionHours`. Không cần migration riêng.

## Trạng thái và giới hạn

- `Partial / RequestBudget` hoặc `CommentBudget`: dừng đúng budget, tiếp tục được.
- `TikTokCommentsUnavailable`: trang rỗng/chặn, status lỗi, hoặc không xác nhận được comment công khai; không thay bằng demo.
- `TikTokLayoutChanged`: schema không đúng dự kiến.
- `TikTokCursorStalled`: nguồn báo còn trang nhưng cursor không tiến triển hoặc trang không có dữ liệu.
- `TikTokRepliesUnverified`: thiếu metadata số reply, không thể xác nhận đủ nhánh.
- `Complete`: xử lý xong phần endpoint trả, không khẳng định đã lấy mọi comment ẩn/xóa/bị giới hạn.

API web có thể thay đổi, trả challenge, giới hạn vùng/IP, 403 hoặc 429. Chưa có tìm video theo keyword/trending hay cron TikTok. Việc xếp TOP/lượt thích tạo thiên lệch mẫu; cần nhiều bài và phản biện trước khi suy ra nỗi đau phổ biến. Reply tới comment bị thiếu vẫn giữ ID thật; giao diện có thể báo thiếu ngữ cảnh.

## Kiểm thử và cải thiện tiếp

22 test TikTok đã qua; tại thời điểm hoàn tất adapter TikTok, toàn bộ 224 test .NET và test UI hội thoại/nghiên cứu đều qua. Các test bao gồm URL/host, giữ 0 và null, timestamp, reply nhiều cấp, cursor, payload khác video, 403, dữ liệu rỗng thật, tiếp tục giữa trang và public catalog SQL.

Smoke có thể chạy bằng `scripts/smoke-tiktok.ps1` với credentials quản trị hoặc API key qua biến môi trường `TOPPROBLEM_SMOKE_EMAIL`, `TOPPROBLEM_SMOKE_PASSWORD`, `TOPPROBLEM_SMOKE_API_KEY`. Script thực sự tạo job crawl và có giới hạn; không phải test offline.

Ưu tiên tiếp theo: kiểm thử trên video tiếng Việt thuộc lĩnh vực nghiên cứu; tăng tập đánh giá nhiều video; theo dõi schema và độ bao phủ; bổ sung ngữ cảnh video có nguồn gốc rõ ràng. Không suy ra nội dung hình/âm thanh từ comment.

# Repo crawl không OAuth cho BrandTracker

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Khảo sát 03/10/2026. Đọc README, license và một số mã nguồn; chưa chạy live các collector mới. Arctic Shift có probe metadata HTTP 200 ở lượt trước; Reddit public JSON đã trả 403 ngay cả sau khi bật VPN. Không đồng nhất tính năng được tác giả công bố với khả năng vận hành đã kiểm chứng.

## Shortlist

| Repo | Xác thực và dữ liệu | Đánh giá cho project |
|---|---|---|
| [ArthurHeitmann/arctic_shift](https://github.com/ArthurHeitmann/arctic_shift) | API archive Reddit public; post, comment, parent/link IDs, search và cây hội thoại | Ưu tiên backfill không OAuth. Không phải nguồn live; dùng API có giới hạn, hoặc đánh giá import dump cho khối lượng lớn. |
| [apify/crawlee](https://github.com/apify/crawlee) | Framework HTTP/Playwright; xác thực phụ thuộc nguồn | Nền worker đa nguồn, quản lý session/retry. Phải viết extractor cho từng nền tảng; không có sẵn bộ comment connector toàn mạng xã hội. |
| [egbertbouman/youtube-comment-downloader](https://github.com/egbertbouman/youtube-comment-downloader) | Không cần OAuth/API key do người dùng cấp; comment/reply YouTube | Ưu tiên thử nguồn thứ hai. Code duyệt continuation, trả text/votes/heart/reply, có sleep/retry; cần bổ sung batch scheduler, checkpoint và ánh xạ parent. |
| [vladkens/twscrape](https://github.com/vladkens/twscrape) | Không cần OAuth app; cần tài khoản X/cookie đăng nhập | Có search, replies, thread, async, session SQLite và xử lý rate limit. Chỉ lựa chọn nếu chấp nhận tài khoản/session; chưa chạy live. |
| [labrat-0/reddit-scraper](https://github.com/labrat-0/reddit-scraper) | README công bố không Reddit OAuth/login; source Python gắn Apify | Có batch search/subreddit/post URLs, comments, dedup, backoff và budget guard. Hosted API cần Apify token và tính phí. Cần kiểm thử độc lập trước khi tích hợp. |
| [NanmiCoder/MediaCrawler](https://github.com/NanmiCoder/MediaCrawler) | Session Playwright; Xiaohongshu, Douyin, Kuaishou, Bilibili, Weibo, Tieba, Zhihu | Có comments cấp hai và nhiều chế độ thu thập, nhưng LICENSE giới hạn học/nghiên cứu phi thương mại, cấm crawl quy mô lớn. Không chọn làm nền tảng cho yêu cầu hiện tại theo license đang công bố. |

## Các điểm cần kiểm chứng trước khi tích hợp

- Không có repo nào trong khảo sát được chứng minh vừa không đăng nhập, vừa lấy đầy đủ tất cả mạng xã hội, vừa bảo đảm không bị ban.
- [YouTube source](https://github.com/egbertbouman/youtube-comment-downloader/blob/master/youtube_comment_downloader/downloader.py) có retry và delay, nhưng trả kết quả rỗng khi gặp 403/413; không coi job kết thúc bình thường là đã lấy đủ. Chưa có parent_id tường minh trong output đã đọc, phải giữ quan hệ reply lúc parse.
- [Reddit actor README](https://github.com/labrat-0/reddit-scraper) liệt kê depth/postId nhưng không liệt kê parentId cho comment. Depth không đủ dựng cây hội thoại. Cần xác minh xử lý morechildren và thêm parentId trước khi dùng. Source main.py giữ bộ đếm qua migration; chưa chứng minh resume đúng cursor/dedup toàn job. Không suy ra có checkpoint đầy đủ.
- [Crawlee session guide](https://github.com/apify/crawlee/blob/master/docs/guides/session_management.mdx) phân biệt block session với HTTP 429; 429 cần throttle/backoff theo domain, không coi đổi IP là xử lý quota.
- [MediaCrawler LICENSE](https://github.com/NanmiCoder/MediaCrawler/blob/main/LICENSE) là NON-COMMERCIAL LEARNING LICENSE 1.1. Douyin là nguồn riêng, không suy ra hỗ trợ TikTok quốc tế. Checkpoint được quảng bá cho bản Pro không tự động là tính năng bản public.
- [Arctic Shift API docs](https://github.com/ArthurHeitmann/arctic_shift/blob/master/api/README.md): không có bảo đảm uptime/performance; phải đánh giá coverage, độ trễ và quyền sử dụng code/dữ liệu riêng.

## Thiết kế đề xuất

Giữ backend .NET/SQL Server và Hangfire. Thêm Arctic Shift adapter cho backfill trước; sau đó thử YouTube worker Python. Chỉ thêm Crawlee khi cần nhiều extractor browser. Worker xuất schema chung qua JSONL/API nội bộ: platform, source, external_id, post_id, parent_id, title, body, permalink, published_at, fetched_at, engagement snapshot, coverage/completeness.

Lưu score/like/reaction thành metric theo thời điểm; không coi đó là danh sách người tương tác. Index comment/reply riêng, liên kết title/body bài gốc để phân loại chủ đề. Job phải có dedup, cursor, budget, per-domain rate limit, Retry-After/backoff và trạng thái partial/blocked. Đo tỷ lệ 403/429, số trang thành công, reply bị thiếu trước khi tăng tải.

Thứ tự: Arctic Shift → YouTube thử nghiệm → Crawlee cho mở rộng đa nguồn → X nếu có session hợp lệ. Reddit actor là ứng viên thử nghiệm bổ sung, không thay nguồn đang có chỉ dựa vào quảng cáo anti-ban.

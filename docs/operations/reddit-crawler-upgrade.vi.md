# Nâng cấp Reddit-Crawler cho Conversation Search

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

**Cập nhật:** đã bổ sung Public JSON, discovery và batch theo [easy-reddit-downloader integration](easy-reddit-downloader-integration.vi.md). Phần review dưới đây mô tả baseline OAuth ban đầu; cấu hình hiện tại xem README.

Review ngày 03/10/2026: [Akhan521/Reddit-Crawler](https://github.com/Akhan521/Reddit-Crawler), commit `d8dfd98625c6bb8dacbd01936b4b8972237d416b`.

Checkout tham chiếu nằm ở `.upstream/Reddit-Crawler`, đã gitignore. Không tìm thấy LICENSE trong checkout này. Bản C# được viết mới theo yêu cầu sản phẩm và API công khai; không đưa source Python, giao diện hay dataset upstream vào source bàn giao. Chưa chạy script gốc hoặc tự nhập dataset Reddit của repo.

| Thành phần gốc | Khoảng trống với sản phẩm | Nâng cấp hiện tại |
|---|---|---|
| PRAW → NDJSON → PyLucene → Flask | Khác stack C#/SQL Server | Modular monolith ASP.NET Core + SQL + Hangfire |
| Lọc keyword title/selftext trước collect | Bỏ sót tín hiệu chỉ xuất hiện trong reply | Collect thread trong budget, rule signals sau normalize |
| Comment phẳng, thiếu post/parent/time/permalink | Không dựng được hội thoại chính xác | Typed IDs, parent links, provenance, missing-parent state |
| Set seen dùng ID trần từ nhiều thread | Collision post/comment và đồng thời | Source+typed ID unique, page transaction |
| Rate limit quanh thao tác PRAW cấp cao | Không đếm đúng các request ẩn/retry | Limiter trên mỗi data request, headers/quota/budget |
| `replace_more(limit=50)` | Coverage không thể hiện trong file | Frontier, unresolved, Partial, resume/cancel |
| Cộng tổng kích thước file append vào progress | Có thể tính lặp và đạt target sớm | Request count và observed comment count |
| Rebuild Lucene, search body/top 10 | Thiếu filters/incremental/context | SQL upsert, title/body search, metadata, phân trang |
| Helper fetch title từ URL ngoài | Tăng bề mặt fetch nếu bật | Chỉ endpoint Reddit cố định, không redirect/fetch external links |

```mermaid
flowchart LR
    U[Thread URL] --> R[Run + budget]
    R --> J[Hangfire worker]
    J --> A[Reddit OAuth API]
    A --> N[Normalize + rule signals]
    N --> T[SQL page transaction]
    T --> C[Contents + snapshots]
    T --> P[Checkpoint + frontier]
    P --> J
    C --> S[Search + thread context + metrics]
    L[Legacy NDJSON] --> I[Validate + preview]
    I --> C
```

Checkpoint commit cùng page; lỗi page không lưu một phần content, request đã dùng vẫn được ghi nhận. Worker/limiter hiện dành cho một instance. Hangfire phục hồi job chưa hoàn tất khi restart; maintenance bù run Queued bị ngắt giữa SQL commit và enqueue. Chưa có distributed outbox đầy đủ.

Budget comment tính trên số comment đã biết trong thread, budget request là tổng qua các lần resume. Chạm budget giữ pending; omitted items thành unresolved, có thể thử lại khi resume. Complete chỉ phản ánh frontier, không so bằng `num_comments`. Muốn refresh item đã có, tạo crawl mới; resume ưu tiên phần còn thiếu.

Hash/version theo nội dung, chỉ giữ bản mới nhất, chưa lưu lịch sử toàn văn. RawJson là projection một item, không chứa replies lồng nhau để tránh giữ text trong raw của parent. Score snapshot không tương đương số reaction hoặc người đồng thuận.

Legacy namespace riêng tránh ghi đè dữ liệu live bằng record thiếu metadata. Không suy luận quan hệ theo thứ tự file. Comment có PostId nhưng thiếu parent vẫn vào thread với độ sâu chưa biết; thiếu PostId thì không thể đưa vào thread. Permalink/timestamp thiếu được để null.

Search hiện lexical substring, AND tối đa 8 từ, sort mới nhất; chưa có ranking. FTS tùy chọn chưa được kiểm chứng tại đây. Chủ đề gán thủ công ở post. Rule signals chủ yếu tiếng Anh, có false positives/negatives, chưa phải problem đã xác thực. Graph là cấu trúc reply, chưa phải knowledge graph nguyên nhân/giải pháp. Account count không đồng nghĩa số người thật; unknown author không được gán account giả.

Crawler mặc định tắt, cần OAuth và quyền truy cập phù hợp. Không external AI hoặc bypass API. TTL Reddit/legacy mặc định 24 giờ, cho phép 1–48 giờ: đây là guardrail prototype, không tự bảo đảm đáp ứng mọi điều khoản. Search ẩn content hết hạn ngay; maintenance mỗi phút purge payload/metric cũ. Deleted/removed khi quan sát lại xóa text/raw/author/score. Local suppression chống tái nhập cùng source/ID, chưa lan giữa legacy/live namespaces. ID/cấu trúc tối thiểu còn để giữ tombstone.

Chưa có source deletion reconciliation tự động, xử lý yêu cầu xóa, retention log/backup, tenant auth hay production observability. Xem nguồn chính sách trong [research](../archive/research-and-mvp-plan.vi.md).

Đã kiểm thử payload/HTTP tự tạo, SQL integration với database riêng, API và UI fixture. Chưa kiểm thử live Reddit OAuth, FTS, Docker runtime hoặc AWS. Tài liệu SQL/AWS là kiến trúc mục tiêu; migration thực tế là nguồn xác định schema đã triển khai.

Kết quả tại workspace ngày 03/10/2026: `dotnet test` bật SQL integration đạt **28 passed, 0 failed, 0 skipped**; `scripts/smoke-api.ps1` qua health/search/context/metrics/graph/validation/import/suppression; `dotnet publish -c Release` thành công. NuGet audit không báo package có vulnerability theo nguồn hiện tại. Compose parse được YAML nhưng chưa kiểm tra bằng Docker engine. Browser kiểm chứng query `queue` trả 2 comments, thread demo có 6 comments, 4 account đã biết, 3 replies, depth 3 và 1 đường parent thiếu. Ảnh local tại `artifacts/thread-lab.png` (gitignored).

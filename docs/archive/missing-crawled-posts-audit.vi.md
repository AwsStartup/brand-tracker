# Bài crawl bị mất khỏi giao diện — kiểm tra 08/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

## Nguyên nhân đã xác nhận bằng SQL

Hai cấu hình `Reddit:RetentionHours` và `Sources:RetentionHours` đều là 24 giờ. Parser đặt `ExpiresUtc = thời điểm crawl + 24 giờ`. Search, hội thoại, đồ thị và tìm kiếm ngữ nghĩa chỉ sử dụng dữ liệu còn khả dụng, chưa hết hạn.

Hangfire chạy `content-lifecycle` mỗi phút (`* * * * *`). `MaintenanceJob.RunAsync` gọi `ContentStore.PurgeExpiredAsync`, xóa trường title/body/raw/author/permalink/score, đổi `Availability` thành `Expired`, xóa metric và vô hiệu hóa phân tích phụ thuộc. Dòng định danh vẫn còn nhưng văn bản đã mất. Đây không đơn thuần là lỗi order, phân trang hay đồ thị.

Ảnh chụp số liệu trước khi đổi chính sách:

| Nguồn | Bài đã hết hạn | Comment đã hết hạn | Còn văn bản trong các dòng hết hạn |
|---|---:|---:|---:|
| Reddit archive | 17 | 1.611 | 0 |
| Hacker News | 9 | 164 | 0 |
| Threads | 2 | 124 | 0 |
| TikTok | 2 | 203 | 0 |
| YouTube | 2 | 155 | 0 |
| Tổng | 32 | 2.257 | 0 |

Facebook còn 3 bài/209 comment; YouTube còn 3 bài/92 comment tại thời điểm kiểm tra. Demo fixture được giữ 30 ngày nên vẫn hiện. 8 comment legacy có trạng thái `Suppressed`, là nhóm riêng không được tự khôi phục. Trạng thái `Expired` không chứng minh bài gốc trên mạng xã hội bị xóa; không có lịch sử đủ chi tiết để kết luận trạng thái nguồn trước purge của mọi dòng.

Lượt Reddit live ghi lỗi `PublicJsonAccessDenied`, trong khi dữ liệu Reddit đã thu thành công nằm trong namespace `reddit-archive`. Hai lượt archive khác ghi `PersistenceFailure`; đó là các lần crawl thất bại, không phải nguyên nhân tự biến mất sau 24 giờ. Có 12 analysis run `Obsolete`; mã chung `ContentChanged` không đủ để gán nguyên nhân chính xác cho từng run.

## Đã sửa theo yêu cầu “không được xóa”

```json
"ContentStorage": {
  "AutoExpireContent": false,
  "MetricRetentionHours": 0
}
```

- Chính sách được áp dụng ở lớp lưu chung cho tất cả crawler và import. Nội dung `Available` không có quyết định `Purge` được lưu với mốc không hết hạn (`DateTime.MaxValue`).
- Khi khởi động và khi bảo trì, các dòng còn nguyên chuyển sang không hết hạn. Không chỉ thay đổi thời hạn cho lần crawl tiếp theo.
- Bảo trì không tự purge nội dung do tuổi dữ liệu khi `AutoExpireContent=false`; lịch sử tương tác không tự bị xóa theo tuổi khi `MetricRetentionHours=0`.
- API lịch sử tương tác đọc được các snapshot cũ, vẫn phân trang. Trang Nguồn dữ liệu hiển thị chính sách lưu không thời hạn.
- Các tombstone `Expired`, `Suppressed`, `Deleted`, `Removed` không được tự đánh dấu `Available`. Thao tác xóa chủ động và xử lý nguồn xác nhận nội dung không còn khả dụng vẫn là luồng riêng. Thời hạn cache câu trả lời/lượt nghiên cứu không phải thời hạn kho bài viết.
- Các giá trị TTL ở cấu hình parser cũ chỉ còn được dùng cho chế độ tự hết hạn nếu bật lại `AutoExpireContent=true`; khi tắt, chính sách lưu chung ghi đè trước khi lưu SQL. Các lời gọi `ContentStore` cũ không truyền chính sách giữ hợp đồng TTL để tương thích; ứng dụng đăng ký và truyền chính sách đầy đủ qua DI.

## Phục hồi dữ liệu cũ

Đổi cấu hình không thể dựng lại 2.257 comment đã bị purge. SQL ghi nhận một full backup ngày 04/10/2026 tại `BrandTracker_before_fulltext_20261004.bak`; chưa xác minh nội dung hoặc thử restore. Backup đó không thể chứa các lần crawl ngày 07/10. Chưa khôi phục ghi đè database đang chạy.

Các ID bài và lịch sử crawl còn tồn tại, có thể dùng để crawl lại từ nguồn hiện tại với một lượt mới. Không dùng thao tác chỉ đổi `Availability` của dòng rỗng. Crawl lại phụ thuộc bài còn truy cập được, giới hạn nguồn và số comment hiện còn; không bảo đảm khôi phục đúng snapshot cũ. Không tự chạy lại phân tích AI khi sửa chính sách lưu.

## Xác nhận sau áp dụng

SQL xác nhận 314/314 dòng `Available` còn văn bản đã chuyển sang không hết hạn; 0 dòng khả dụng còn mốc hết hạn hữu hạn. 2.289 dòng `Expired` và 8 dòng `Suppressed` không bị phục hồi giả. Maintenance đã chạy lại sau đổi chính sách. API trạng thái và trang Nguồn dữ liệu xác nhận lưu không thời hạn. Bộ hồi quy 393 test .NET/SQL thành công; kiểm thử chính sách riêng xác nhận giữ metric cũ, bảo vệ nội dung chưa purge và giữ hiệu lực xóa chủ động.

# Cập nhật bình luận của bài đã crawl

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày triển khai: 09/10/2026.

## Sử dụng

Trong Hội thoại, mở phần thông số của một bài rồi chọn **Cập nhật bình luận**. Trang chi tiết bài cũng có cùng điều khiển. Chọn số comment mới tối đa và số lượt tải, rồi bấm **Cập nhật từ nguồn**. Mặc định 500 comment mới và 40 lượt tải.

Giao diện theo dõi tiến độ; khi lượt cập nhật dừng, nút **Tải dữ liệu mới** mở lại trang đầu bài. Không tự thay thế cây bình luận đang đọc hoặc cuộn xuống cuối. Danh sách hội thoại vẫn chỉ mở thông số, không tự tải comment vào danh sách.

Khi bật chế độ tài khoản, chức năng dành cho admin giống quyền vận hành crawler hiện có; chưa cấp quyền crawl thư viện chung cho mọi gói khách hàng. POST có kiểm tra CSRF.

## Cách hoạt động

- `POST /api/threads/{id}/refresh`: `requestKey`, `maxNewComments` (1–5.000), `maxRequests` (1–500).
- Tạo CrawlRun mới, bắt đầu từ đầu nguồn; không dùng cursor cũ. Số comment tối đa của run = số comment đã lưu + ngân sách mới, chặn ở 5.000 theo giới hạn collector hiện tại. Bài đã có 5.000 comment chưa hỗ trợ cập nhật qua chức năng này.
- ID bài và nguồn lấy từ nội dung đã lưu. Giữ URL của lượt crawl gần nhất, đặc biệt đường dẫn bài trong group Facebook; giữ chủ đề đã gán.
- Dùng collector hiện có cho Reddit live/archive, YouTube, TikTok, Threads, Facebook và Hacker News, khi nguồn đã được bật/cấu hình. Không gọi AI khi refresh.
- Upsert theo ID: thêm comment/reply mới và cập nhật nội dung, tương tác được nguồn trả về. Comment không xuất hiện trong phản hồi mới không bị coi là đã xóa. Chính sách lưu không thời hạn giữ nguyên; xử lý nguồn xác nhận xóa/ẩn vẫn theo ContentStore hiện có.
- Cùng requestKey và ngân sách trả lại cùng receipt, không enqueue thêm. Cùng key nhưng khác bài/ngân sách bị từ chối. Giao diện giữ key khi chưa nhận xác nhận, kể cả lỗi mạng.
- Không cho tạo lượt mới khi cùng bài có run Queued/Running. Transaction serializable và application lock dùng chung với scheduler; hàng đợi tối đa 50 lượt chờ/chạy. Nếu lưu receipt xong nhưng enqueue lỗi, cơ chế phục hồi queued run hiện có xử lý lại.

## Giới hạn

Refresh không đồng nghĩa đã lấy đủ mọi comment mới: phụ thuộc thứ tự nguồn, truy cập, phân trang, ngân sách và độ trễ của Reddit archive. Nguồn có thể ưu tiên comment nổi bật, nên ngân sách nhỏ chưa chắc tới comment mới. Trạng thái Complete chỉ xác nhận phần nguồn trả về đã được xử lý; Partial và mã nguyên nhân vẫn hiển thị.

Đây là cập nhật thủ công từ bài đã có. Không mở rộng cron đa nền tảng trong thay đổi này. Cập nhật có thể làm kết quả phân tích cũ hết hiệu lực khi bằng chứng thay đổi; người dùng chủ động chạy lại phân tích. Cache trích xuất theo ngữ cảnh của OPT-06 giúp tái sử dụng phần còn hợp lệ.

## Kiểm chứng

- Build .NET không warning/error.
- 433/433 kiểm thử .NET/SQL toàn bộ đạt; sau khi thêm kiểm thử HTTP, 5/5 kiểm thử ThreadRefresh đạt (4 service/collector + 1 HTTP).
- Kiểm thử SQL xác nhận bổ sung reply đúng cha, cập nhật score, giữ comment cũ vắng mặt, không tạo AnalysisRun/ResearchAnswerRun, không đổi retention; giữ URL Facebook group và chủ đề.
- HTTP xác nhận 401/403/CSRF, 202 + Location, replay không tạo job trùng và xung đột khi bài đang crawl.
- Playwright: retry giữ requestKey, ngân sách đúng, tiến độ Partial, chỉ tải lại reader khi bấm, quyền hiển thị và mobile; hồi quy trang chi tiết và cache AI đều đạt. Dữ liệu nguồn trong các kiểm thử là mô phỏng, không chứng minh khả năng truy cập live của từng mạng xã hội.
- GitNexus kiểm tra impact trước sửa; `renderThreadOverview` CRITICAL (1 caller trực tiếp, 7 luồng). Symbol mới chưa có trong index, được kiểm tra qua call site và test. `detect_changes(all)` báo HIGH, gồm cả thay đổi cache OPT-06 từ lượt trước; phạm vi quan sát đúng các luồng crawl/đọc bài/phân tích.

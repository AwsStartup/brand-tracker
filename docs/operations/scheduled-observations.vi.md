# OPT-05 — lịch khám phá và cập nhật hội thoại

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày triển khai: 09/10/2026. Bổ sung cho [backlog tối ưu](../research/vnsocial-benchmark-and-optimization.vi.md).

## Hành vi mới

Lịch HN/Reddit giữ danh sách bài đã gặp vào `ScheduledPost`. Khi bài rời danh sách Top/Hot, lịch vẫn có thể quay lại cập nhật bài đó. Bài cũ trong kho nhưng chưa từng được lịch gặp chưa tự được đưa vào danh sách theo dõi.

- **Khám phá:** bài chưa có được tạo crawl run mới.
- **Cập nhật:** bài đã hoàn tất và đủ thời gian chờ được crawl lại từ đầu bằng run mới. Comment/reply lưu theo ID; tương tác thành snapshot mới, không nhân đôi nội dung.
- **Tiếp tục:** lỗi `CommentBudget`/`RequestBudget` dùng lại run, cursor, pending frontier và số request đã thực hiện. Không bỏ qua phần còn lại của trang.
- **Thử lại:** chỉ các lỗi vận chuyển mạng nằm trong whitelist được thử lại; chờ theo chu kỳ × 1/2/4, tối đa 3 lần. Lỗi quyền truy cập, CAPTCHA, payload, persistence và hủy chủ động cần kiểm tra thủ công.

Danh sách mới bị lỗi vẫn có thể xử lý checkpoint các bài đã theo dõi. Audit ghi `Partial` cùng mã lỗi nguồn, không báo toàn bộ lượt thành công. Source bị tắt trong cấu hình vẫn chặn công việc.

## Hạn mức và chống trùng

- Mỗi lịch tối đa **200 bài theo dõi**. Đạt trần thì không tự thêm bài khác; không xóa dữ liệu để nhường chỗ. Chưa có tự xoay vòng danh sách hoặc UI quản lý từng watch.
- `MaxPosts` là tổng tác vụ mới/cập nhật/tiếp tục/thử lại trong một lượt kiểm tra, không phải hạn mức riêng cho mỗi loại.
- `MaxComments` là số comment mới được cấp thêm mỗi tác vụ. Giới hạn lưu tự động cho một bài: 5.000 comment; dữ liệu đã có vượt trần vẫn được giữ.
- `MaxRequests` là số request mới được cấp cho tác vụ. Resume dùng `RequestCount + MaxRequests`, không cộng dồn phần ngân sách chưa dùng của lần trước. Tổng request một chuỗi resume/retry tối đa 1.000.
- Tối đa 10 lần tiếp tục tự động cho một run, cộng dồn qua các lịch cùng theo dõi run. Tối đa 3 lần thử lại lỗi tạm thời, cũng dùng tổng qua các lịch.
- Run đang Queued/Running ở bất kỳ lịch nào chặn tạo thêm tác vụ cùng nguồn/bài. Khóa giao dịch SQL điều phối các lượt lập lịch; số queued/running được kiểm tra lại trong khóa, trần tự động 50. Người dùng vẫn có thể tạo crawl thủ công theo luồng riêng.
- Tắt lịch ngừng xếp tác vụ tiếp theo; không tự hủy run đã xếp hàng. Suppressed/Deleted/Removed không được lịch tự tải lại. Bản ghi Expired do TTL cũ chỉ được phục hồi bằng crawl thực nếu nguồn còn truy cập được, không tự đổi status thành Available.

Thời gian cập nhật là **sớm nhất**: một lịch có nhiều bài hơn `MaxPosts` cần nhiều lượt để quay vòng. Chưa có ưu tiên theo vận tốc tương tác, SLA độ mới hoặc phát hiện trend.

## Giao diện và API

Trang Nguồn dữ liệu hiển thị số tác vụ theo loại và số bài cần kiểm tra thủ công. Nút **Bài đang theo dõi** mở danh sách ID, thời điểm đến hạn hoặc lý do dừng. Lịch sử vẫn giữ từng lượt kiểm tra.

`GET /api/collection/schedules/{id}/posts` trả tối đa 200 watch của lịch; dùng quyền quản trị hiện có. `CollectionChecks` thêm `RefreshQueued`, `Continued`, `Retried`, `Blocked`, `Monitored`. Trường cũ `SkippedExisting` vẫn tồn tại để tương thích, nay đếm bài trong listing không được xếp hàng ở lượt đó, gồm chưa đến hạn/bị chặn/hết chỗ.

Migration `20261008171016_ScheduledObservations` chỉ thêm bảng watch và các cột audit; không xóa hoặc thay đổi nội dung crawl. Không tự tạo analysis run hay gọi model sinh. Sau khi nội dung được cập nhật, index local tiếp tục xử lý nền theo cơ chế OPT-03.

## Phạm vi còn lại

Chức năng danh sách định kỳ hiện hỗ trợ **Hacker News và Reddit live**. Đây chưa phải scheduler tìm native theo câu hỏi trên Facebook/TikTok/Threads/YouTube. Các nguồn đó giữ luồng thu thập/tìm trực tiếp đã có.

Lượt crawl thủ công mới sau khi giải quyết lỗi có thể mở lại watch bị chặn. Chưa có nút reset retry riêng. Chưa lập lịch backup tự động, chưa triển khai claim theo nhánh (OPT-06) hoặc tổng hợp incremental khi có reply mới; việc text/reply mới làm stale phân tích vẫn theo cơ chế hiện có.

## Kiểm thử

Kiểm thử SQL bao phủ: bài rời trending vẫn refresh, khoảng chờ, resume cùng receipt/checkpoint, hạn mức request/comment, retry/backoff, trần retry qua nhiều lịch, access denied/cancellation, listing lỗi, watch cap và suppression. Kiểm thử nối scheduler → collector xác nhận reply mới có đúng parent và metric thay đổi, không tạo AI work. Dữ liệu mạng mô phỏng; không dùng test này để khẳng định Reddit live truy cập thành công.

Kết quả áp dụng local: **413/413 test .NET/SQL đạt**, không skip; build không warning/error. Đã tạo backup `COPY_ONLY WITH CHECKSUM` và chạy `RESTORE VERIFYONLY` trước migration; biên bản `artifacts/scheduled-observation-backup.json`. Migration đã áp dụng, API đã chạy lại, `/health/ready` trả 200.

Browser đã đọc endpoint watch thực tế với quyền admin (HTTP 200), render các loại công việc/lý do dừng bằng fixture và kiểm tra không có lỗi JavaScript; không tạo lịch thử hoặc gọi AI trên database thật. Ảnh kiểm tra: `artifacts/scheduled-observation-ui.png`. Chính sách lưu không thời hạn vẫn hiển thị đúng. Kết quả test: `artifacts/scheduled-observation-final-results`.

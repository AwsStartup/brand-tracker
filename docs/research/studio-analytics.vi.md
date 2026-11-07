# Analytics Studio: dashboard hệ thống

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 11/10/2026. Đã triển khai dashboard tại **Quản trị → Tổng quan hệ thống**, trước phần quản lý tài khoản và giao dịch. Chỉ Admin xem dữ liệu toàn hệ thống. Hướng release tiếp theo: [lộ trình production](../archive/production-roadmap.vi.md).

## Giao diện và thao tác

- Bộ chọn 7/30/90 ngày lịch Việt Nam, gồm hôm nay. Ngày đang chạy chưa đủ 24 giờ. Bấm **Cập nhật số liệu** để đọc SQL mới; không tự polling liên tục.
- Sáu KPI: nội dung đang dùng, lượt tổng hợp/cache, hữu ích trong số đã đánh giá, tiền gói đã xác nhận, chi phí AI đã biết và tài khoản có gói đang hiệu lực.
- Sáu biểu đồ ECharts: cột dữ liệu trong kho, đường nghiên cứu/cache/lỗi, đường tiền đã xác nhận, thanh ngang nguồn, vòng trạng thái và vòng phản hồi hữu ích. Legend cho phép ẩn/hiện chuỗi; khoảng 90 ngày có zoom timeline.
- Mỗi biểu đồ có **Xem bảng số liệu** sử dụng được bằng bàn phím; tooltip đọc tại chỗ. Không chỉ dùng màu để truyền đạt dữ liệu. Trạng thái trống có chiều cao nhỏ hơn biểu đồ có dữ liệu.
- Coverage & vận hành có call đã ghi/thiếu usage, token, p50/p95 HTTP, thiếu chi phí, nội dung không dùng được, thanh toán cần đối soát và trạng thái filter/crawl.
- Chi tiết nội dung không dùng được tách Expired, Deleted, Removed, Suppressed và Available đã qua ExpiresUtc (`ExpiredByClock`); không tự phục hồi trạng thái hoặc body đã mất.
- Nút liên kết mở nhật ký call, dashboard đánh giá, mô phỏng giá gói và email. Nút Cập nhật quản trị nằm cạnh khu vực tài khoản/giao dịch, có nhiệm vụ riêng với cập nhật dashboard.
- Coverage có nút **Khôi phục dữ liệu** chuyển đến panel recovery trong Nguồn dữ liệu. [Cách phục hồi từ backup hoặc crawl lại](../operations/data-recovery.vi.md).

ECharts **6.1.0** được pin từ npm, phân phối tại chỗ, tải khi mở dashboard Admin; dữ liệu không đi tới CDN. D3 **7.9.0** hiện có tiếp tục phục vụ mạng quan hệ; dashboard không đổi renderer của đồ thị. Giữ thống nhất theme, màu trạng thái và typography. Không thêm thư viện khác cho cùng một nhiệm vụ. Nguồn: [ECharts release](https://github.com/apache/echarts/releases/tag/6.1.0), [SVG renderer](https://echarts.apache.org/handbook/en/best-practices/canvas-vs-svg/), [accessibility](https://echarts.apache.org/handbook/en/best-practices/aria/), [resize/dispose](https://echarts.apache.org/handbook/en/concepts/chart-size/). LICENSE/NOTICE nằm cạnh distribution; SHA-256 ở [third-party notices](../../THIRD_PARTY_NOTICES.md).

Sáng/tối theo theme toàn website; resize theo vùng làm việc, mobile một cột. Animation ngắn khi có thay đổi; tắt theo lựa chọn reduced motion của thiết bị. Rời trang sẽ dispose chart, tránh giữ renderer chạy nền; quay lại trong 30 giây dùng payload trong tab, sau đó đọc lại. Response cũ sau khi đổi bộ lọc/rời trang không ghi đè giao diện. Nếu thư viện lỗi, bảng số liệu còn dùng được; nếu API lỗi, không hiển thị số 0 thay cho lỗi.

## Định nghĩa chỉ số

| Chỉ số | Cách tính / giới hạn |
|---|---|
| Kho đang dùng / phân bố nguồn / filter | Toàn kho `Availability=Available`, `ExpiresUtc>now`, độc lập bộ chọn ngày; nội dung hết hiệu lực/gỡ tính riêng |
| Dữ liệu theo ngày | Nội dung còn dùng được nhóm theo `RetrievedUtc` gần nhất; một lần refresh có thể chuyển nội dung sang ngày mới. Không phải số comment mới crawl hoặc số sự kiện lịch sử |
| Reply | Comment có ParentId khác PostId; chưa chứng minh mọi cha đã thu đầy đủ |
| Có score | Score khác null, gồm 0 và điểm âm; chưa hợp nhất đủ loại react giữa mọi nền tảng |
| Tổng hợp theo ngày | ResearchAnswerRun tạo trong kỳ; tổng gồm cache. Đường cache/lỗi là phần của tổng, không cộng ba đường |
| Trạng thái tổng hợp | Trạng thái receipt hiện tại, không chứng minh accuracy; không gồm trích xuất legacy AnalysisRun |
| Hữu ích | Phiếu Useful / các phiếu trên lượt gốc Complete thuộc Member. Hiện cả số đã đánh giá / đủ điều kiện; admin/cache/stale loại khỏi mẫu. Phản hồi tự chọn, không phải đại diện thị trường |
| Tiền đã xác nhận | AmountVnd của đơn có PaidUtc trong kỳ; vẫn gồm đơn bị thu hồi quyền sau đó. Không trừ chuyển khoản hoàn tiền chưa có ledger; không gọi MRR hoặc lợi nhuận |
| Giảm giá | DiscountVnd của cùng nhóm đơn đã xác nhận, dùng snapshot đơn |
| Gói đang hiệu lực | Số UserId khác nhau có đơn Paid đang trong StartsUtc/EndsUtc; nhiều đơn cùng người không đếm thêm người |
| Thành viên mới | Tài khoản Member được tạo trong kỳ, gồm tài khoản đã khóa sau đó; không phải người dùng hoạt động hoặc khách trả tiền |
| AI chi phí/token | Chỉ ProviderCall thuộc luồng tổng hợp mới; tối đa 10.000 call mới nhất trong kỳ. Báo total/sample/truncated; unknown không biến thành 0 |
| p50/p95 | Nearest-rank trên thời gian HTTP đọc JSON của các call ResponseReceived có duration trong mẫu; loại cache/timeout. Không phải độ trễ đầu cuối hoặc SLO toàn hệ thống |
| Cấu hình dịch vụ | Cờ payment/checkout/email/jobs được cấu hình, không chứng minh thanh toán, inbox hoặc worker heartbeat thật |

Nguồn dữ liệu không đầy đủ thì không suy ra kết luận xã hội. Filter Keep/Review chỉ là quyết định chọn nội dung hiện có, không xác nhận comment có giá trị/bot/người hoặc cảm xúc đã được kiểm chứng. Các phân tích comment/nhánh chi tiết vẫn xem trong hội thoại/đồ thị. Không chạy lại model để dựng dashboard.

Đơn giá trống → chi phí chưa xác định. Khi chỉ vài call có giá, KPI cộng phần đã biết và hiện tỷ lệ coverage; chưa gồm browser, nguồn, lưu trữ, hỗ trợ, thuế và ưu đãi token cache provider. Không cộng thêm tổng receipt và tổng journal. [Cơ chế journal](../operations/provider-call-journal.vi.md).

## API và vận hành

`GET /api/admin/analytics/studio?days=30`, chấp nhận 7/30/90; giá trị khác trả 400. Middleware tài khoản hiện có yêu cầu Admin và `Cache-Control: no-store`. Không thêm API ghi, quota hoặc migration. Truy vấn tổng hợp tại SQL; mẫu chi phí chỉ lấy metadata, không đọc comment body/raw JSON/câu hỏi/email/payload trả lời. Số liệu từ nhiều truy vấn không phải transaction snapshot nguyên tử; dữ liệu mới trong lúc đọc có thể làm tổng chênh nhẹ.

Endpoint dành cho toàn hệ thống; không dùng lại cho dashboard doanh nghiệp trước khi có tenant isolation. Dashboard người dùng cần scope owner/workspace cho toàn bộ query/cache. Cửa sổ thời gian là giới hạn truy vấn, không xóa dữ liệu crawl.

Kiểm thử SQL/HTTP gồm ranh giới ngày UTC+7, bộ lọc inventory, score 0, reply, phản hồi admin/cache, đơn revoked và active account distinct, null/empty/future, sample 10.000, quyền/no-store và không phát sinh receipt/quota. Playwright kiểm tra sáu chart, table, 90-day zoom, response race, lifecycle/cache, sáng/tối, reduced motion, mobile, lỗi và escape metadata. Ảnh minh họa dùng dữ liệu mô phỏng; không phải doanh thu thật.

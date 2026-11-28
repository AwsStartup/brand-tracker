# Quy chuẩn trải nghiệm BrandTracker

Bản đề xuất để duyệt trước khi viết frontend. Dữ liệu Mộc Coffee, ngày, trích dẫn và số liệu trong thiết kế đều là ví dụ. Bắt đầu bằng luồng Cơ bản trên desktop hoặc mobile, sau đó chuyển chế độ ngay trong một hồ sơ để so sánh. [Prototype](https://www.figma.com/proto/NATs9YCYGs6yIYdXMpXKlk/BrandTracker?page-id=0%3A1&node-id=8-1226&starting-point-node-id=8%3A1226) · [Quy chuẩn gốc trong Figma](https://www.figma.com/design/NATs9YCYGs6yIYdXMpXKlk/BrandTracker?node-id=3-2)

## Công việc chính

| Ý định | Đường đi | Tiêu chí thành công |
|---|---|---|
| Bắt đầu | Tạo thương hiệu → thêm liên kết công khai → đọc phản hồi | Người mới đọc được một phản hồi và biết nó thuộc thương hiệu nào. |
| Chọn việc hôm nay | Tổng quan → Việc cần chú ý → mở hồ sơ | Nhìn được hạn, trạng thái, nguồn và hành động tiếp theo. |
| Kiểm tra căn cứ | Hồ sơ vấn đề → trích dẫn → phản hồi và ngữ cảnh | Phân biệt nguyên văn, diễn giải và dữ liệu do người dùng cung cấp. |
| Khép lại việc xử lý | Hành động → hoàn thành → ghi kết quả → lịch sử | Chỉ hiển thị thành công sau khi máy chủ xác nhận. Áp dụng điều kiện đóng hồ sơ của API. |
| Đánh giá mức độ bao phủ | Nâng cao → biểu đồ → lượt thu thập → số đã lưu, số nguồn báo và giới hạn | Giải thích được vì sao một lượt chỉ có một phần dữ liệu. |

**Cơ bản** ưu tiên việc sắp đến hạn và bước tiếp theo. **Nâng cao** thêm nguồn, thời gian và thông tin vận hành. Dùng cùng case ID, permission và bộ lọc tương thích. Lưu chế độ theo người dùng. Điều kiện nghiệm thu khi đổi chế độ giữa chừng là giữ thương hiệu, hồ sơ, nội dung đang nhập và tiêu điểm bàn phím hợp lý.

## Hình thức và dữ liệu

- Geist cho tiêu đề, Inter cho nội dung. Thang chữ 32/24/18/16/14/12 px. Lưới 4 px, khoảng cách nhóm 8/12/16/24/32 px, bo góc điều khiển 8 px và thẻ 12 px. Desktop có sidebar, mobile dùng điều hướng gọn và trang chi tiết toàn chiều rộng. [Apple Layout](https://developer.apple.com/design/human-interface-guidelines/layout) · [Twenty record views](https://twenty.com/releases)
- Cặp màu trong bản thiết kế sáng có tỷ lệ tương phản tính từ sRGB lần lượt là 17,74:1 cho chữ chính trên nền trắng, 7,32:1 cho chữ phụ, 6,11:1 cho chữ trắng trên nút chính, 5,43:1 cho trạng thái đang xử lý, 6,32:1 cho hoàn thành, 5,90:1 cho cảnh báo và 6,13:1 cho lỗi. Mỗi trạng thái có tên bằng chữ.
- Cột theo ngày trả lời thời điểm phản hồi tăng. Thanh theo nguồn trả lời lượng dữ liệu đến từ đâu. Board trả lời việc đang ở bước nào. Hiển thị kỳ, đơn vị và mẫu số ở nơi đọc số. Có dữ liệu bằng 0, chưa có dữ liệu và thu thập một phần cần ba cách hiển thị riêng.

## Chuyển động và thông báo

| Tình huống | Hành vi chuẩn | Khi giảm chuyển động |
|---|---|---|
| Hover, nhấn, focus | Đổi trạng thái 100–120 ms. Focus xuất hiện ngay, có đường viền. | Đổi màu ngay. |
| Đổi chế độ hoặc mở hồ sơ | Crossfade 160 ms. Panel có thể dịch tối đa 16 px trong 200–220 ms. Giữ ngữ cảnh. | Chuyển ngay hoặc fade ≤80 ms. |
| Đang tải hoặc lưu | Khóa gửi lặp, giữ bố cục và bản nháp. Sau 250 ms mới hiện skeleton nếu vẫn bận. | Skeleton tĩnh. |
| Lưu thành công | Toast tối đa 5 giây. Dừng đếm khi hover/focus. Lịch sử giữ kết quả lâu dài. | Hiện ngay, có nút đóng. |
| Lỗi, xung đột hoặc Partial | Hiện cạnh đối tượng bị ảnh hưởng. Nêu nguyên nhân, số đã lưu và hành động còn làm được. Với 409 cho xem lại phiên bản trước lưu. | Thông điệp hiện cho đến khi được xử lý. |
| Sự kiện cần xem lại | Hộp thông báo theo tài khoản, có đã đọc/chưa đọc và liên kết tới đúng hồ sơ. | Giữ nguyên đường đi và ngữ nghĩa. |

Toast thành công dùng vùng thông báo lịch sự. Lỗi chặn thao tác được đọc ngay. Giữ focus ở điều khiển vừa dùng; khi đóng dialog, trả về điểm mở. Tránh lặp thông báo ở mỗi lần poll, dùng operation ID để gộp retry. [Apple Motion](https://developer.apple.com/design/human-interface-guidelines/motion) · [Apple Notifications](https://developer.apple.com/design/human-interface-guidelines/notifications)

## Bằng chứng và điều kiện trước khi triển khai

- Figma xác nhận 45 frame màn hình, trạng thái và hướng dẫn, 5 điểm bắt đầu, 310 liên kết prototype và 0 đích chưa tìm thấy lúc nối. Đã xem ảnh render của Tổng quan Cơ bản. Hover/press, chuyển cảnh, chuỗi loading → thành công, timeout toast và đường thử giảm chuyển động đã được cấu hình. Hạn mức Figma MCP Starter ngắt lượt bổ sung keyframe cho biểu đồ, panel và toast.
- Lượt duyệt tiếp theo cần kiểm tra trực quan trên mobile, bàn phím, focus, bảng cuộn và chữ phóng to 200%. Kiểm tra đặc biệt nút chuyển chế độ mobile: frame bao cao 44 px, một số vùng bấm con chỉ cao 38–40 px. Mức nghiệm thu cho từng vùng bấm là 44×44 px. [Apple hit targets](https://developer.apple.com/design/tips/)
- Hộp thông báo trong ứng dụng và việc nhớ chế độ là tính năng đề xuất. Endpoint thông báo tài khoản hiện có xử lý tùy chọn email; cần hợp đồng riêng cho luồng sự kiện liên hồ sơ và trạng thái đã đọc theo owner. [NotificationEndpoints.cs](../../backend/src/TopProblem.Api/NotificationEndpoints.cs)
- Trước mở rộng theme, ánh xạ màu thiết kế vào token của dự án và kiểm tra cả nền sáng lẫn tối. Bản Figma hiện minh họa nền sáng. Đối chiếu motion với quy tắc reduced-motion đã có. [Enterprise tokens](../../frontend/public/enterprise-tokens.css) · [Workspace motion](../../frontend/public/workspace-motion.css)
- Duyệt bằng một tình huống với mỗi nhóm người dùng. Người vận hành tìm việc tiếp theo, mở đúng nguồn và ghi kết quả. Chuyên viên giải thích chênh lệch giữa số đã lưu và số nguồn báo. Ghi thời gian, điểm vướng và chỗ phải nhờ hướng dẫn trước khi quyết định triển khai.

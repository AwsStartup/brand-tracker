# Không gian đồ thị — 09/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Đã thu gọn trang đồ thị thành một vùng làm việc theo chiều cao màn hình. Không cần cuộn trang để tới phần cuối đồ thị; các bảng nội dung dài có thanh cuộn riêng.

- Thanh tiêu đề một hàng, vùng vẽ dùng phần chiều cao còn lại.
- **Thống kê** và **Chọn bài** nằm trong thanh công cụ, mở thành bảng trên vùng vẽ. Mở một bảng sẽ đóng bảng kia. Công cụ chọn tối đa 8 bài vẫn dùng API và trạng thái lựa chọn hiện có; cũng sử dụng được khi phóng lớn đồ thị.
- Bộ lọc giữ các điều khiển thường dùng: tìm node, màu, ưu tiên và giới hạn số điểm. Chủ đề, cảm xúc, góc nhìn và các điều kiện khác nằm trong **Lọc nâng cao**. Dấu chấm báo có điều kiện lọc; có nút đóng bảng để nhường chiều rộng cho mạng.
- Khung chi tiết desktop nằm cạnh vùng vẽ, không che node. Trên màn hình nhỏ, chi tiết mở ở 55% phía dưới, phần đồ thị phía trên vẫn nhìn thấy.
- **← Toàn mạng** xuất hiện khi xem 1–2 lớp liên kết; thoát phạm vi nhánh nhưng giữ các bộ lọc hiện có. **Đặt lại bộ lọc** bỏ toàn bộ điều kiện.
- Chú giải màu thu gọn ở góc dưới. Escape đóng bảng đang mở trước, rồi thoát chế độ phóng lớn hoặc bỏ chọn node.

Giữ nguyên thuật toán phân loại, màu nhóm, lực mô phỏng, lựa chọn chế độ chuyển động và dữ liệu nguồn. Thay đổi này không bổ sung API, migration hoặc lượt gọi AI.

## Kiểm chứng

Ba bộ Playwright đạt: `graph-workspace-ui.cjs`, `graph-analytics-ui.cjs`, `graph-motion-ui.cjs`. Kiểm tra khung nhìn, thống kê không đẩy canvas, khung chi tiết không đè canvas desktop, quay lại toàn mạng, công cụ trong chế độ phóng lớn, nhiều bài, màu/nhãn, dark/light, 390px và thu hồi listener khi thay graph. Đã xem ảnh desktop và mobile trong `artifacts/graph-workspace-ui`.

Kiểm thử GraphLens: 7/7 đạt; bộ GraphAnalytics đạt. Bộ animation dùng 231 node mô phỏng, xác nhận node chuyển động, dừng/tiếp tục, kéo, zoom, bố cục lực/vòng và chế độ full/system/reduced. Đo frame trong browser kiểm thử không phải cam kết 60fps hoặc benchmark dữ liệu thật.

GitNexus báo `renderEvidenceGraph` CRITICAL: 6 tham chiếu trực tiếp, 6 luồng; đã thông báo trước sửa. `detail`, `draw`, `responsivePanels` LOW. Helper mới chưa có trong index (UNKNOWN), được kiểm tra trực tiếp và qua browser. `detect_changes(all)` còn gồm cache phân tích và refresh comment của các lượt trước; các thay đổi đó được giữ nguyên.

## Cập nhật 10/10/2026 — Tìm node và kiểm soát bộ lọc

Thẻ bộ lọc nằm dưới thanh công cụ và chỉ xuất hiện khi có điều kiện. Bấm × để bỏ riêng từ khóa, cảm xúc, chủ đề, phân loại từ biểu đồ hoặc thay đổi lớp hiển thị. Các điều kiện còn lại được giữ; khi dùng bàn phím, focus chuyển sang thẻ kế tiếp hoặc nút Bộ lọc sau khi bỏ thẻ cuối. Trên màn hình nhỏ, hàng thẻ cuộn ngang trong vùng đồ thị.

Ô tìm node hiện danh sách tối đa 8 comment/vấn đề đang khớp và đang hiển thị, loại các node chỉ giữ làm ngữ cảnh. Bấm một kết quả để chọn node và đưa camera đến vị trí đó. Đây là tìm văn bản trong đồ thị đã tải, chưa tìm toàn kho và chưa phải tìm ngữ nghĩa. Chú thích hướng dẫn tăng giới hạn điểm/thu hẹp từ khóa khi có nhiều kết quả.

Đã kiểm tra bỏ một điều kiện giữ điều kiện khác, khôi phục lớp comment bị ẩn, chọn kết quả tìm kiếm, trạng thái rỗng, bố cục điện thoại và animation. Ba bộ Playwright đồ thị đạt; GraphLens 7/7 và GraphAnalytics đạt. API local khởi động lại, readiness 200. Không sửa backend trong đợt giao diện này.

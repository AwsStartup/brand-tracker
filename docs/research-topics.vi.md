# Nghiên cứu theo chủ đề

Tab **Nghiên cứu** tại `/#research` dành cho người dùng đã đăng nhập. Chủ đề được lưu trong SQL theo tài khoản, gồm tên, câu hỏi trọng tâm, mục tiêu Startup/Feedback và lĩnh vực/doanh nghiệp. Chủ đề là cấu hình nghiên cứu riêng; dữ liệu hội thoại công khai vẫn thuộc catalog chung, chưa phải workspace nhóm hoặc kho dữ liệu doanh nghiệp riêng.

## Cách sử dụng

1. Chọn **Tạo chủ đề**; nhập câu hỏi và phạm vi trong popup, lưu lại.
2. Chọn **Thêm kết quả** để lấy từ lịch sử của chính tài khoản. Kết quả cache gắn về bản gốc nên không tạo nhiều bản giống nhau. Hoặc bấm **Lưu vào chủ đề nghiên cứu** ngay trên kết quả Khám phá.
3. Đọc bốn tab: **Tổng quan**, **Phát hiện**, **Bằng chứng**, **Lịch sử**. Chọn phiên bản khác trong Lịch sử để đổi dashboard.
4. **Nghiên cứu tiếp** điền câu hỏi, mục tiêu và phạm vi vào Khám phá; người dùng kiểm tra rồi bấm Khám phá để thực hiện lượt mới. Thao tác chuẩn bị không gọi AI. Kết quả mới cần được lưu vào chủ đề theo lựa chọn của người dùng.

Mỗi tài khoản tối đa 30 chủ đề; mỗi chủ đề tối đa 50 kết quả. Đợt này hỗ trợ tạo/sửa, chưa có xóa/archive hoặc tự crawl theo lịch cho người dùng. Không tự đăng ký theo dõi nguồn hoặc tự chạy AI sau khi tạo chủ đề.

## Số liệu và thiết kế

- Dashboard hiển thị số phát hiện, số content ID trích dẫn duy nhất (cả evidence và counterEvidence), bài được chọn và comment đã đọc **của kết quả đang chọn**. Không cộng nhiều kết quả có cùng bằng chứng thành số liệu chủ đề hoặc biểu đồ xu hướng giả.
- Biểu đồ ECharts hiển thị phân bố content trích dẫn duy nhất theo nguồn; bảng số liệu luôn có bên dưới. Thanh độ phủ dùng `catalogPosts/availablePosts`, `sampledComments/availableComments` của snapshot kết quả. Không gọi là độ chính xác, thị phần hoặc sentiment.
- Màu xanh dương cho quan sát, tím cho suy luận, vàng cho giả thuyết, xanh ngọc cho bước kiểm chứng. Nhãn chữ vẫn hiện để không phụ thuộc màu. Sáng/tối, mobile, reduced motion, resize/dispose chart được hỗ trợ.
- Tab có `tablist/tab/tabpanel`, liên kết ARIA và phím trái/phải/Home/End. Tạo/sửa/chọn kết quả và đối chiếu trích dẫn dùng native dialog, đóng Escape, trả focus về nút mở. Dẫn chứng trên kết quả Khám phá cũng đổi thành nút mở popup thay cho mở rộng một danh sách bên dưới.
- Khung trái giữ chủ đề, vùng chính ưu tiên nội dung; mobile chuyển danh sách chủ đề thành hàng cuộn ngang. Nội dung lấy từ server dựng bằng text node, không render HTML từ câu hỏi/comment.

## Lưu trữ và quyền

API dưới `/api/account/research-topics`: GET danh sách, GET `/{id}`, PUT `/{id}` để tạo/sửa, POST `/{id}/answers` để gắn kết quả. Middleware hiện hữu yêu cầu phiên hợp lệ, no-store và CSRF cho thao tác ghi. Member và Admin chỉ xem chủ đề của chính tài khoản; biết UUID không cho phép đọc chủ đề hoặc gắn kết quả người khác.

UUID tạo phía client và PUT có revision giúp retry tạo/sửa không nhân bản, không ghi đè bản sửa đồng thời; application lock theo user + transaction serializable giữ giới hạn và chống trùng. Composite key `(TopicId, RunId)` bảo vệ liên kết. Lưu chủ đề không ghi quota, không gọi model và không nhân bản AnswerJson.

Khi gắn/xem kết quả dùng kiểm tra owner/freshness hiện hữu của ResearchHistory. Nếu bài/comment đã đổi hoặc bị gỡ, dashboard xóa số liệu đang xem và hiển thị lỗi, không công bố lại kết luận cũ. Dòng metadata lịch sử vẫn còn. Khi trở lại tab, dữ liệu được kiểm tra lại. Nút mở metadata chưa khẳng định bằng chứng vẫn còn hiệu lực cho đến khi endpoint Read kiểm tra xong.

Migration `20261011045640_ResearchTopics` thêm hai bảng và index, không sửa Contents. Trước áp dụng đã COPY_ONLY/CHECKSUM backup và VERIFYONLY; sau áp dụng kho vẫn 3.516 Contents. Live smoke chỉ đăng nhập/đọc endpoint và mở empty workspace, không tạo chủ đề giả hoặc gọi AI trên kho thật. Các ảnh có dashboard populated sử dụng fixture trong kiểm thử, không phải phát hiện thật.

## Kiểm chứng và phần tiếp theo

Kiểm thử SQL/HTTP bao phủ owner, CSRF/no-store, replay, revision, giới hạn 30 chủ đề, validation, foreign/stale answer, canonical cache và không trừ quota/gọi AI. Playwright bao phủ dashboard đếm đúng, tab/bàn phím, popup evidence/counterpoint, XSS text, tạo chủ đề, chuẩn bị câu hỏi, dark/mobile và stale guard; hồi quy lịch sử/measurement/admin dashboard.

Tiếp theo: lựa chọn nhiều kết quả với khử trùng content và cảnh báo phạm vi/thời gian khác nhau; tổng hợp chủ đề phải là tác vụ AI có budget riêng, có bằng chứng/counterpoint và biết abstain. Sau đó mới bật lịch theo dõi riêng và thông báo có opt-in. Không suy ra trend từ việc người dùng thêm lại các kết quả cũ.

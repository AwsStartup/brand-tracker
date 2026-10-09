# MVP Reddit: theo dõi doanh nghiệp và cá nhân

Quyết định ngày 09/10/2026 theo yêu cầu trực tiếp của chủ dự án. Tài liệu này thu hẹp
đặc tả tham khảo, không yêu cầu triển khai toàn bộ các phase trong tài liệu gốc ngay.

## Luồng nghiệm thu

1. Tạo đối tượng Company hoặc PublicFigure; khai báo tên, aliases, context và từ loại trừ.
2. Chọn Reddit query/subreddit, khoảng thời gian và giới hạn bài/comment/reply.
3. Tạo collection run; worker lấy dữ liệu từ crawler do leader tích hợp.
4. Chuẩn hóa, dedup, lưu provenance/context; phân tích sentiment đối với đúng target.
5. Dashboard hiển thị positive/khen, negative/chê, neutral/trung lập, mixed/hỗn hợp,
   unknown/chưa rõ; kèm số lượng, mẫu số, nguồn và giới hạn mẫu.
6. Mở từng dẫn chứng: bài gốc, comment/reply, target, lý do phân loại, thời điểm thu thập.
7. Người có quyền sửa nhãn với lý do; tạo revision và tính lại aggregate.

## Bao gồm

Reddit là nguồn live duy nhất của MVP. Có import/fixture synthetic để phát triển độc lập.
Nội dung tiếng Anh và tiếng Việt; phát ngôn về công việc/sản phẩm/hoạt động công khai.
Run status, lỗi nguồn, comment truncation và context missing phải hiện rõ.
Rule classifier là baseline kỹ thuật; model được chọn sau evaluation độc lập.
Hai tenant trong integration test; roles Owner/Analyst/Viewer là yêu cầu nghiệm thu, chưa có trong scaffold.
Template report không cần LLM. LLM summary tùy chọn sau core.

## Chưa thuộc MVP

Facebook, TikTok, YouTube; đa phương tiện; dự đoán khủng hoảng; suy diễn tính cách cá nhân;
market share/reach; billing tự động; training trên Reddit data; gửi cảnh báo bên ngoài.
Chỉ tạo extension boundary và backlog cho các mục này, không làm microservices trước.

## Điều kiện live

Các URL đã được cung cấp và ghi tại docs/references/audit.md; leader đã triển khai hai adapter qua
ISocialConnector. Vẫn cần xác minh access scope/use case và live smoke. Không OAuth không tự chứng minh độ bền hoặc quyền dùng dữ liệu.
Không giả định API OAuth bắt buộc cho mọi phương thức; phương thức cụ thể do leader kiểm chứng.
Không tự dùng API key, mua dịch vụ hoặc chạy thu thập diện rộng. Demo fixture không gọi là crawl live.

## Tiêu chí chất lượng

- Target A được khen, B bị chê trong cùng câu: không gán negative cho A.
- Reply thiếu context, mỉa mai không rõ, tên trùng: unknown/review.
- Null score không thành zero; Reddit score có thể âm và không phải likes.
- Một document ở nhiều query chỉ đếm một lần trong cùng analysis scope.
- Zero denominator trả null; unknown không nằm trong classified denominator.
- Dữ liệu chỉ phản ánh tập đã thu thập; không tuyên bố toàn bộ khách hàng hoặc toàn Reddit.

DoD chi tiết: [testing.md](testing.md). Công việc cụ thể: [backlog](planning/backlog.md).

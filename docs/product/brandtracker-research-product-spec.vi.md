# BrandTracker — đặc tả tracker vấn đề và giải pháp

Ngày cập nhật: **07/11/2026**. Đặc tả hiện hành được hợp nhất tại [phạm vi sản phẩm BrandTracker](brandtracker-product-scope.vi.md).

BrandTracker theo dõi một thương hiệu, doanh nghiệp hoặc cá nhân có thương hiệu được chỉ định; thu gom phản hồi, xác định vấn đề bằng trích dẫn, giữ phản chứng và đề xuất giải pháp có thể kiểm chứng.

## Hành vi phải có

1. Người dùng nhập đối tượng cụ thể và câu hỏi, chọn nguồn/thời gian/ngân sách. Thiếu đối tượng thì yêu cầu bổ sung trước khi dùng AI hoặc hạn mức.
2. Tạo nghiên cứu và tracker bằng `mode: "feedback"`; không tạo startup/general mới. Tổng hợp trong một bài cũng cần tên đối tượng.
3. Chọn hội thoại phù hợp từ mẫu giới hạn, đọc ngữ cảnh reply và giữ liên kết đến nguồn. Nội dung không liên quan không được biến thành phát hiện.
4. Hiển thị vấn đề, bằng chứng và phản chứng; tách diễn giải khỏi giải pháp đề xuất, kèm bước kiểm chứng thực tế. Không hứa hiệu quả hoặc suy rộng thành tỷ lệ khách hàng.
5. Lưu kết quả vào tracker, đọc lịch sử và theo dõi bằng chu kỳ/budget; dữ liệu cũ còn đọc được nhưng phải cập nhật phạm vi trước khi theo dõi tiếp.

## Giới hạn triển khai

Đã có pipeline, lịch theo dõi, owner/quota/receipt và evidence graph. Tên thương hiệu hiện là text; chưa có Brand/Alias registry, issue ổn định hoặc workflow giao và xác nhận giải pháp. Không phát triển thêm startup discovery, nghiên cứu ngành, CRM, social publishing hay billing trong scope này.

Xem [audit code và kiểm thử](../architecture/brandtracker-project-audit-2026-11-07.vi.md), [hướng dẫn chuyển đổi](../operations/brandtracker-rename-migration.vi.md) và [đặc tả tháng 10 đã ngừng áp dụng](../archive/research-product-spec-2026-10-07.archived.vi.md).

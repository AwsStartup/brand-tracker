# Vận hành intake phản hồi đã duyệt → CRM

Cập nhật 19/11/2026. Source đã kiểm thử; local chưa migration. Xem [kết quả và giới hạn](../architecture/brandtracker-reviewed-crm-qc-2026-11-19.vi.md).

## Sử dụng sau khi cập nhật thành công

1. Đăng nhập, mở bài đã được thu thập vào workspace và chọn tab **Sàng lọc** cùng thương hiệu.
2. Đọc phản hồi; lưu nhãn **Bao gồm / Phù hợp**. Nhãn phải được lưu và còn đúng phiên bản nguồn.
3. Chọn checkbox của 1–20 phản hồi; bấm **Chuyển thành vấn đề**.
4. Đọc nguồn và ngữ cảnh, chọn tạo mới hoặc ghép vấn đề cùng thương hiệu. Xác nhận riêng nếu thiếu ngữ cảnh hoặc nguồn đã thuộc vấn đề khác.
5. Đặt tên/mô tả/ưu tiên cho vấn đề mới; có thể thêm một hành động đầu tiên và hạn. Bấm xác nhận.
6. Mở tab **Bằng chứng** trong CRM để đọc quote còn hiệu lực và quay lại phản hồi. Hoàn thành hành động trước khi đóng vấn đề, ghi kết quả xử lý.

Nếu mất phản hồi mạng sau khi gửi, bấm lại xác nhận trong cùng hộp; operation/payload được giữ nguyên. Nếu nhận conflict rõ ràng, bấm **Xem trước lại** và đọc thay đổi. Không mở hộp khác tạo vấn đề mới để xử lý một lượt chưa rõ kết quả.

## Cập nhật local không Docker

Thư mục chạy: `D:\AWS\brand-tracker`. Cần quyền SQL đã dùng cho local setup, không gửi connection string vào chat.

1. Hoàn thành bản backup SQL trước khi migration. Script local đã chuẩn bị: `artifacts/intake-2026-11-18/backup-local.ps1`; chỉ cho phép DB tên `BrandTrackerLocal`, tạo file mới trong thư mục backup chuẩn của instance, COPY_ONLY/CHECKSUM và RESTORE VERIFYONLY. Script này chưa được chạy vì cơ chế duyệt bị gián đoạn. Có thể dùng quy trình backup SQL chuẩn của người vận hành thay thế, kiểm tra xong mới tiếp tục.
2. Dừng process local bằng script có kiểm tra PID; không tắt các instance SQL đang dùng.
3. Setup build/migrate, rồi start:

```powershell
cd D:\AWS\brand-tracker
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/local.ps1 -Action stop
# Sau khi backup đã được xác minh:
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/local.ps1 -Action setup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/local.ps1 -Action start
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/local.ps1 -Action status
```

Hai migration mới: `20261118154748_ReviewedFeedbackCrmIntake`, `20261118155253_CrmIntakeRelationshipKeys`. Migration thứ hai thêm ràng buộc khóa ghép cho quan hệ source/evidence/receipt; không xóa các bảng nghiệp vụ cũ. Đối soát `CrmBrands`, `CrmCases`, `CrmEvidence`, `CrmActions`, `Contents` với `local-backup.json` trước/sau; biến động job phải được ghi nhận riêng.

4. Chỉ tiếp tục khi readiness true, migrations đã ghi nhận đầy đủ. Kiểm tra lại màn hình thu thập, duyệt và CRM; dùng dữ liệu thử được đánh dấu rõ ràng, không đổi dữ liệu người dùng để tạo demo.

## Lỗi và rollback

- Preview 403/404: kiểm tra phiên, workspace, quyền nguồn và đúng brand/post. Không tự nới quyền hoặc đổi sang tài khoản Admin để bỏ kiểm tra.
- 409: source/review/brand/case hoặc tập nguồn trùng đã thay đổi; xem trước lại. Case Resolved cần mở lại trước khi thêm Todo.
- Quote không hiện: CRM chỉ giữ liên kết, không giữ bản sao văn bản. Mở nguồn/duyệt lại nếu còn quyền; không phục hồi quote đã bị purge từ cache cũ.
- Nếu startup/migration lỗi, giữ log và dừng nâng cấp. Ưu tiên rollback binary tương thích với schema mở rộng. Không drop bảng intake đã chứa dữ liệu; restore backup vào DB riêng, kiểm tra quyền/xóa/suppression và đối soát trước cutover. RESTORE VERIFYONLY chưa thay thế một buổi diễn tập restore.

Chưa có SLA production, S3 archive hoặc AI finding intake trong đợt này.

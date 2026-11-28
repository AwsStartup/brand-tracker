# Nối phản hồi đã duyệt sang CRM — triển khai và kiểm chứng

Ngày ghi nhận: **19/11/2026**. Bổ sung cho [QC project](brandtracker-project-qc-2026-11-18.vi.md) và Phase 2 của [kế hoạch](../plans/2026-11-18-brandtracker-completion-plan.vi.md).

## Đã triển khai trong source

- Chọn 1–20 phản hồi đã lưu `Include` + `Relevant`, đúng phiên bản nguồn, rồi xem trước và xác nhận tạo vấn đề hoặc ghép vào vấn đề cùng thương hiệu.
- Preview hiển thị quote, phiên bản nguồn/lần duyệt, bài gốc và phần parent đọc được. Thiếu parent, parent bị loại, vòng lặp hoặc vượt giới hạn 6 parent được đánh dấu thiếu ngữ cảnh và yêu cầu xác nhận.
- Có thể tạo một hành động Todo cùng transaction. Case đã Resolved phải được mở lại trước khi thêm hành động chưa hoàn thành; việc gắn nguồn không tự đổi stage.
- Gợi ý trùng dựa trên cùng content reference trong cùng brand/owner. Đây là trùng nguồn chính xác, chưa phải semantic clustering. Tạo liên kết sang vấn đề khác cần xác nhận riêng.
- Mã operation UUID và request hash chống nhân đôi case/evidence/action/activity khi mất ACK hoặc hai yêu cầu đồng thời. Payload khác không được dùng lại mã cũ. Ghép lại cùng nguồn không thêm evidence trùng; nguồn đã được duyệt lại có thể cập nhật liên kết.
- `CrmIntakes` giữ receipt; `CrmEvidenceSources` giữ source ID, post ID, version/hash, review revision, field/span, dependency hashes và trạng thái ngữ cảnh. Không lưu quote nguồn vào bản sao CRM hoặc log activity.
- API CRM kiểm tra quyền và nguồn khi đọc chi tiết. Chỉ trả quote/link nguồn khi còn fresh; nguồn bị sửa, review thay đổi, xóa, hết hạn, purge hoặc thu hồi quyền sẽ ẩn quote. Metadata audit còn lại; không FK cascade từ Content sang lịch sử intake.
- Case có source reference không được chuyển thương hiệu. Khóa ngoại ghép bảo vệ owner và quan hệ evidence/case/intake/workspace/brand.
- UI không cho chuyển từ nhãn chưa lưu. Hộp xác nhận khóa payload trong retry chưa rõ kết quả, giữ nguyên operation; lỗi HTTP dứt khoát yêu cầu xem trước lại. Đổi actor/brand/thread scope sẽ đóng và bỏ quote đang hiển thị.
- Không cần AI, không gọi model và không trừ lượt AI. Chưa thêm intake từ AI finding vì cần stable server finding key và nghiệm thu AI riêng.

## Kiểm chứng đã chạy

| Nhóm | Kết quả |
|---|---|
| Full .NET + SQL integration | **961 passed, 0 failed, 0 skipped**, 8 phút 51 giây; database tạm riêng |
| Intake chuyên biệt | **13 passed**: nguồn/review/brand/case stale, auth/Member/CSRF, admin/owner boundary, FK, duplicate/merge/refresh, retry, concurrency, retention, Unicode và resolution |
| JavaScript contracts | **41 passed** |
| Intake UI synthetic | Pass lost ACK, CSRF, conflict refresh, duplicate merge, thiếu ngữ cảnh, 4 tổ hợp viewport/theme, XSS text, đổi actor, draft guard, CRM quote invalidation và actions |
| Review UI regression | Pass malformed payload → retry → full review/snapshot flow |
| GitNexus | Đã reindex: 11.241 nodes, 34.329 edges, 300 flows |

SQL/HTTP dùng dữ liệu mô phỏng và database cô lập. Browser dùng API fixture. Chưa chạy một bài browser kết hợp SQL thật cho intake mới; các lớp được kiểm tra riêng, không tuyên bố đã nghiệm thu live đầu-cuối.

Log/TRX nằm trong thư mục local bỏ qua Git `artifacts/intake-2026-11-18/`: `full-regression.trx`, `full-regression.log`, `intake-final.log`, `browser.log`, `review-regression.log`, `js-contracts.log`.

## Tình trạng cập nhật local

**Chưa áp dụng hai migration mới vào BrandTrackerLocal.** Bước tạo backup COPY_ONLY + RESTORE VERIFYONLY chưa được thực thi: công cụ duyệt lệnh tự động báo hết hạn mức và không hoàn tất xét duyệt. Đây là lỗi cơ chế duyệt, không phải kết luận thao tác backup không an toàn. Người dùng chọn chờ công cụ hoạt động lại. Không dùng đường khác để né bước duyệt.

Lần kiểm tra gần nhất bằng `scripts/local.ps1 -Action status`: process local không chạy, readiness false. Chưa khởi động binary mới trước migration. Khi có thể tiếp tục, thực hiện [runbook](../operations/reviewed-feedback-crm.vi.md), xác minh số bản ghi và chỉ khởi chạy sau khi migration thành công.

## Phần còn lại

Nghiệm thu local sau backup/migration, browser với SQL thật, kiểm tra tải đồng thời/soak/restore và pipeline CI chạy trên GitHub. Bedrock, SSO và S3 vẫn là các phần tích hợp riêng chưa triển khai. Không tuyên bố toàn project đã sẵn sàng production.

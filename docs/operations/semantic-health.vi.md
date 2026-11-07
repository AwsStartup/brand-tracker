# SRC-01 — trạng thái dịch vụ ngữ nghĩa cục bộ

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 12/10/2026, bước đầu của SRC-01 trong [audit hệ thống](../archive/system-audit-and-product-plan-2026-10-12.vi.md).

## Giao diện và API

`GET /api/status` bổ sung `localSemantic`: `configured`, `ready`, `state`, `checkedUtc`, `validUntilUtc`, `scope`. Giữ nguyên các trường cũ. Quyền member/admin và `Cache-Control: no-store` hiện có vẫn áp dụng; khi chế độ business tắt, dùng cơ chế API key/local của ứng dụng.

Dòng kết nối ở Khám phá hiển thị trạng thái ngữ nghĩa cục bộ. Nguồn đã bật không đồng nghĩa crawler đang truy cập được. Chấm trạng thái chuyển vàng khi semantic được cấu hình nhưng lỗi; xám khi chưa bật. Có chữ giải thích, không chỉ dựa vào màu. Tooltip ghi thời điểm kiểm tra và giới hạn: **worker sẵn sàng không chứng minh toàn bộ corpus đã được lập chỉ mục hoặc truy vấn mới sẽ truy hồi thành công**.

| State | Ý nghĩa |
|---|---|
| `Disabled` | Chưa bật; không gọi worker |
| `Ready` | Worker trả ready và đúng revision/space model |
| `Starting` | Worker báo chưa ready |
| `Unauthorized` | Worker từ chối token bằng HTTP 401/403 |
| `ModelMismatch` | Worker chạy model/space khác contract của API |
| `InvalidResponse` | JSON/schema không hợp lệ hoặc payload vượt giới hạn |
| `Timeout` | Probe quá 2 giây |
| `Unavailable` | Lỗi kết nối/đọc hoặc HTTP không thành công khác |

Khi chưa sẵn sàng, UI nói dùng các đường truy hồi còn khả dụng. Không khẳng định đã fallback về riêng keyword: pipeline còn có lexical và embedding mention tùy cấu hình/dữ liệu. Mode/coverage của từng câu trả lời vẫn lấy từ pipeline thực thi, không lấy health này thay thế.

## Giới hạn tài nguyên và thông tin

[SemanticHealth](../../backend/src/TopProblem.Api/SemanticHealth.cs) chỉ gọi `GET /health` của endpoint loopback đã được `LocalSemanticOptions.Validate` kiểm tra. Gửi token trong header; tắt redirect/cookie/proxy. Giới hạn 2 giây gồm cả đọc body, tối đa 4 KiB. Chỉ xuất mã trạng thái định trước, không xuất token, URL riêng hoặc body/exception upstream.

Kết quả được cache 15 giây trong tiến trình, kể cả trạng thái lỗi; các request đồng thời dùng cùng kết quả. Hủy request không lưu kết quả dở dang. Cache này chỉ là trạng thái vận hành, không chứa câu hỏi hoặc dữ liệu khách. Probe không encode, không gọi AI bên ngoài, không dùng quota và không thay dữ liệu.

`/health/live` và `/health/ready` giữ nghĩa liveness và SQL readiness. Không chặn toàn bộ app khi một năng lực optional ngừng hoạt động; dùng `localSemantic` để biết năng lực đó đang suy giảm. Endpoint health riêng của Python có xác thực: kiểm tra thủ công phải gửi `X-Semantic-Token`; không coi lỗi 401 của probe không token là worker chết.

## Vận hành local và phần còn lại

Đã khởi động lại worker qua `tools/local-semantic/start.ps1`; probe có token xác nhận model CPU đúng revision ngày 12/10/2026. API local được chạy lại với bản Release mới. Đây là trạng thái tại lần kiểm tra, không phải cam kết worker tự lên sau reboot.

Phần SRC-01 còn lại: capability của browser/native search/source session/AI/scheduler, lag và freshness index; dashboard quản trị; supervisor/autostart và health trong container. Có file phiên chưa chứng minh phiên còn hợp lệ. Không đánh dấu toàn SRC-01 hoàn tất chỉ vì health semantic đã có.

Kiểm thử: `SemanticHealthTests` (HTTP giả và API/SQL), `tests/semantic-health-ui.cjs`, cùng regression nguồn dữ liệu. UI fixtures không gọi AI/crawl hoặc thanh toán thật.

Kết quả 12/10/2026: suite .NET/SQL/HTTP **604/604 đạt, 0 skip**; `semantic-health-ui.cjs` và `source-collection-ui.cjs` đều đạt. Health API local trả ready; health Python có token trả ready/CPU/đúng model. CI của commit audit vẫn `startup_failure`, chưa có kết quả runner để coi là production gate đã đạt.

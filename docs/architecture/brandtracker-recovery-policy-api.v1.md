# Recovery policy and operations API v1

Ngày 09/11/2026. BrandTracker native; bổ sung vào cơ chế khôi phục hiện hữu, không thay định danh `TopProblem.*` hoặc các trạng thái SQL cũ.

## Chính sách có phiên bản

Nhóm `recovery` dùng cùng `/api/admin/system-config/{kind}/{validate|draft|publish|rollback}` với hợp đồng `expectedRevision`, CSRF, Admin đang hoạt động, compare-and-swap và audit hiện có. Draft không có hiệu lực. Rollback tạo revision Published mới từ bản Published cũ; không sửa lịch sử.

| Trường | Giới hạn | Mặc định | Ý nghĩa |
|---|---|---|---|
| `maxAutomaticAttempts` | 0–5 | 3 | Số lần tự tiếp tục sau lượt đầu. 0 vẫn cho lượt đầu chạy. |
| `windowMinutes` | 15–1440 | 360 | Thời hạn của chu kỳ, tính bằng đồng hồ SQL. |
| `maintenanceBatchSize` | 1–50 | 50 | Số ứng viên được chọn mỗi lượt maintenance; không phải request/giây. |

Từ chối trường lạ/thiếu, chuỗi thay số, số thập phân và giá trị ngoài giới hạn. Thứ tự khóa không làm đổi hash. Revision 0 là mặc định khi chưa xuất bản.

Migration `20261109104510_AddCrawlRecoveryPolicySnapshot` chỉ thêm ba cột nullable: `RecoveryPolicyRevision`, `RecoveryMaxAttempts`, `RecoveryWindowMinutes`. Phiên mới chưa chạy chốt chính sách dưới khóa thực thi hiện hữu. Phiên đã có deadline/token/lần recovery/lịch hẹn/dữ liệu hoặc lượt dùng, nhưng chưa có metadata mới, chốt mặc định legacy 3/360 và giữ deadline cũ. Tác vụ con live giữ chính sách legacy và không tự tiếp tục độc lập.

Phiên đang chạy/hẹn lại giữ chính sách đã chốt khi Admin xuất bản bản khác. Tiếp tục thủ công sau kiểm tra trạng thái, ngân sách và lease sẽ chốt bản Published mới, đặt chu kỳ mới và giữ request đã dùng, cursor, nội dung và quyền workspace. Hết số lần/thời hạn ngăn cả hẹn lại lúc dừng host. Lease 90 giây/heartbeat 15 giây không được chỉnh trong nhóm này.

`GET /api/runs/` và `/api/runs/{id}` giữ field cũ; `maxRecoveryAttempts` phản ánh giới hạn đã chốt (fallback legacy3). Thêm `recoveryPolicyRevision`, `recoveryWindowMinutes`; null thể hiện metadata chưa chốt, không giả mạo phiên bản đã biết.

## Ảnh chụp vận hành chỉ đọc

`GET /api/admin/collection/recovery` yêu cầu Admin đang hoạt động và trả `Cache-Control: no-store`. Không tạo/hẹn lại/cancel phiên, gọi crawler, AI hoặc thay cấu hình.

```json
{
  "asOfUtc": "2026-11-09T10:00:00Z",
  "policyRevision": 0,
  "policy": {"maxAutomaticAttempts":3,"windowMinutes":360,"maintenanceBatchSize":50},
  "totals": {"total":0,"queued":0,"running":0,"deferred":0,"due":0,"expiredLease":0,"unconfirmed":0,"partial":0,"failed":0,"complete":0,"cancelled":0,"other":0},
  "sources": []
}
```

`asOfUtc` lấy từ SQL ngay trước khi đọc chính sách và truy vấn tổng hợp. Đây là mốc bắt đầu đọc, không phải chứng nhận các nguồn được đồng bộ tại cùng một thời điểm. Mỗi hàng `sources` gồm `{source, counts}` với cùng cấu trúc như `totals`.

SQL nhóm theo nguồn và trạng thái; không tải toàn bộ CrawlRuns về bộ nhớ. Mỗi phiên không phải `live:` thuộc đúng một nhóm:

| Nhóm | Điều kiện |
|---|---|
| queued | Queued, chưa có lịch hẹn |
| deferred | Queued, lịch hẹn sau mốc SQL |
| due | Queued, lịch hẹn bằng/trước mốc SQL |
| running | Running, có token và lease còn hạn |
| expiredLease | Running, có token và lease đã hết hạn |
| unconfirmed | Running, thiếu token hoặc lease |
| partial / failed / complete / cancelled | Trạng thái tương ứng |
| other | Trạng thái còn lại |

Tổng các nhóm bằng `total`. Phiên con live bị loại khỏi cả tổng và từng nguồn. Không trả ID phiên, actor/customer, topic/query, URL, token hay cursor. Không thay quyền đọc CRM: Admin không được đọc CRM của người khác qua endpoint này.

Số liệu là trạng thái hiện đang lưu, không phải lịch sử sự kiện, lưu lượng, độ phủ hoặc sức khỏe worker. `due`/`expiredLease` chỉ là diện được xét; quyền, ngân sách, cancellation và khả năng truy cập nguồn vẫn được kiểm tra khi xử lý. `Partial` không xác nhận đã thu hết bình luận.

# Workspace mặc định — hợp đồng C01

Trạng thái 2026-11-07: nền dữ liệu và API workspace mặc định đã triển khai. Mỗi BusinessUser có một workspace mặc định và membership Owner/Active. Luồng đăng ký tạo account, workspace, membership và audit trong một lần lưu SQL có transaction. Bootstrap Admin dùng cùng luồng. Migration tạo mapping cho cả account cũ, gồm account bị khóa; account bị khóa vẫn bị chặn truy cập.

## Phạm vi dữ liệu

- `Workspaces`: Id, OwnerUserId, Name, Revision, CreatedUtc, UpdatedUtc. OwnerUserId unique trong giai đoạn một workspace mặc định/account.
- `WorkspaceMemberships`: khóa chính WorkspaceId + UserId; Role, Status, Revision và thời điểm tạo/cập nhật. Role hợp lệ: Owner, Analyst, Responder, Viewer; Status hợp lệ: Active, Suspended, Revoked. Lô này chỉ tự cấp Owner/Active.
- `CrmBrands.WorkspaceId` bắt buộc. FK `(WorkspaceId, UserId)` tham chiếu `(Workspaces.Id, OwnerUserId)` chặn gắn brand sang workspace của account khác, kể cả khi ghi trực tiếp qua SQL/EF.
- Case kế thừa workspace qua BrandId + UserId; action/evidence/activity qua CaseId + UserId; identity/profile/version và collection snapshot giữ các FK owner/brand đã có. Giữ một nguồn xác định workspace tại brand để tránh các WorkspaceId ở bảng con lệch nhau.
- Luồng CRM tạo brand có đường tương thích cho account do tích hợp cũ tạo trực tiếp: provision workspace trong transaction và khóa owner hiện có. Unique index chặn tạo trùng.
- Không đổi tên assembly, migration cũ, Data Protection, cookie, receipt, job; giữ nguyên JSON CRM v1 và điều khoản đơn hàng cũ.

## API tài khoản

Cả ba endpoint cần chế độ Business bật, account đăng nhập hợp lệ, account còn hoạt động và security stamp khớp. Mutation cần `X-CSRF-Token`. Response dùng `Cache-Control: no-store` và thời gian UTC ISO 8601.

| Method / đường dẫn | Kết quả |
|---|---|
| GET `/api/account/workspaces` | `WorkspaceView[]`, chỉ membership Active, sắp theo name rồi id |
| GET `/api/account/workspaces/{id}` | Một WorkspaceView; không có membership Active trả 404 |
| PUT `/api/account/workspaces/{id}` | Đổi tên, payload `{ "name": "Đội chăm sóc khách hàng", "revision": 1 }`; chỉ role Owner |

WorkspaceView có đúng các trường: `id`, `name`, `role`, `revision`, `createdUtc`, `updatedUtc`. Không trả email, thông tin account, OwnerUserId hay danh sách thành viên.

Tên được trim, dài 1–120 ký tự và không có ký tự điều khiển. Revision ban đầu 1; tên thay đổi cần revision hiện tại, sau lưu tăng 1. Gửi lại đúng tên hiện tại trả record hiện tại và không tạo audit lặp. Tên khác với revision cũ trả 409; người có membership Active nhưng role khác Owner đổi tên trả 403. Admin toàn hệ thống cần membership như người dùng khác. Đổi tên tạo `WorkspaceRenamed` audit cùng transaction; log không chứa tên workspace.

Các lần đổi tên được tuần tự hóa theo WorkspaceId, gồm hai Owner khác nhau. Hai thay đổi cạnh tranh cùng revision nhận một thành công và một 409, không ghi đè hoặc tạo audit thừa.

API kiểm tra trạng thái membership ở mỗi lần gọi. Suspended/Revoked không xuất hiện trong danh sách và đọc/đổi tên theo ID trả 404. Account Disabled hoặc cookie có stamp cũ trả 401. Không cấp quyền qua WorkspaceId do client gửi trong payload CRM.

## Migration và phục hồi

Migration `20261107140412_CommercialWorkspaces` tạo bảng, seed workspace/membership, backfill brand, đối soát brand chưa gắn và tổng account/workspace, sau đó áp dụng NOT NULL/FK. Toàn bộ chạy trong transaction EF. Seed tạo `WorkspaceBackfilled` audit, không phát sinh usage, AI call, đơn hàng hay ghi lại snapshot thu thập.

Đã kiểm thử nâng từ schema `20261107090003_BrandCollectionSnapshots`, rollback/reapply và chạy deployment script idempotent hai lần trên SQL Server. Rollback giữ brand/case/action/evidence/order, nhưng xóa metadata workspace/membership của migration này. Cần backup nếu muốn phục hồi cả tên workspace và membership đã chỉnh. Không rollback khi API bản mới đang phục vụ request.

## Ranh giới nghiệm thu và bước kế tiếp

Workspace metadata là lớp mới; `/api/crm` vẫn theo ownership UserId của hợp đồng CRM v1. Membership Viewer/Analyst/Responder chưa mở quyền đọc CRM của người khác. Thu hồi membership hiện chặn ba API workspace; policy truy cập toàn bộ nội dung và job sẽ được triển khai trong C02. Không coi C01 là nghiệm thu cách ly toàn hệ thống hay cộng tác nhiều thành viên.

C02 cần ContentGrant và scope kiểm tra xuyên search, vector, thread, graph, export, cache, lịch thu thập và background job; kiểm tra thu hồi quyền khi chạy. Sau gate này mới mở giao diện mời thành viên, chuyển workspace, dữ liệu/chế độ xem dùng chung. Chưa có endpoint tạo thêm workspace, mời thành viên, chuyển owner hoặc sửa role/status. Các gói và hạn mức hiện vẫn theo account, chuyển sang workspace ở C03/C22.

Tham chiếu: [hợp đồng CRM hiện hành](brandtracker-crm-api.v1.md), [kế hoạch thương mại hóa](../plans/2026-11-07-gitnexus-plan-commercial-product-competitive-roadmap.md).

Cập nhật sau C01: [C02a — quyền hội thoại](brandtracker-content-access-api.v1.md) đã bổ sung admission/grant, request filters và guard cho live collection. Ranh giới C02 còn lại được mô tả trong tài liệu này trước khi mở cộng tác nhiều thành viên.

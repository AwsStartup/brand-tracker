# Nghiệm thu C01 — workspace mặc định

Ngày 2026-11-07. Source commits: `6cf71ff` — `feat(workspaces): provision owner workspaces and scope CRM brands`; `8ee86a9` — `fix(workspaces): serialize concurrent owner edits by workspace`.

## Kết quả bàn giao

| Phần | Trạng thái / bằng chứng |
|---|---|
| Account → workspace → Owner | Tạo atomically, gồm bootstrap Admin; lỗi tạo workspace rollback cả account, membership và audit |
| Dữ liệu cũ | Migration cộng thêm cho mọi account; backfill brand trước khi áp dụng NOT NULL và FK owner/workspace |
| CRM và identity | Giữ UserId ownership, composite FK, revision, JSON v1 và snapshot bất biến; case/child kế thừa workspace qua brand |
| API workspace | Danh sách, chi tiết, đổi tên; membership Active, Owner cho mutation; Admin cần membership; cookie/stamp/CSRF như API tài khoản hiện có |
| Ghi đồng thời | Đăng ký trùng email trả một thành công/một 409; provision legacy không trùng; đổi tên khóa theo workspace, có revision và replay không lặp audit |
| Chạy local | Docker API + SQL healthy; migration mới đã áp dụng; smoke API và trình duyệt qua trên cổng 5188 |

Hợp đồng chi tiết: [workspace API v1](brandtracker-workspace-api.v1.md). Kế hoạch gốc: [commercial roadmap](../plans/2026-11-07-gitnexus-plan-commercial-product-competitive-roadmap.md).

## Kiểm thử

| Lệnh / bộ nghiệm thu | Kết quả |
|---|---|
| `WorkspaceTests` trên SQL Server Docker | 12 pass, 0 skip |
| `./scripts/dev.sh test` | 739 .NET/SQL pass, 0 skip; 19 JavaScript pass; 62 Python pass |
| `./scripts/dotnet.sh publish backend/src/TopProblem.Api -c Release --no-restore -p:UseAppHost=false -o artifacts/workspace-foundation-release --nologo` | Thành công; không đóng gói `.env`, local settings hoặc bootstrap credentials |
| EF `migrations has-pending-model-changes` | Model và migration đồng bộ |
| `python3 tools/dev/crm-browser.py --suite crm` | Luồng lưu thật, retry, draft recovery, timeline, rendering, responsive/theme/board qua; SQL cuối: 1 brand, 2 cases, 1 action, 1 evidence, 9 activities |
| `python3 tools/dev/crm-browser.py --suite identity` | Ba mẫu nhận diện, review, preview/query, lost ACK, 409, giới hạn/race và 24 tổ hợp kích thước/theme/tab qua; SQL cuối: 3 profiles, 5 versions |
| Smoke trên Docker thật | Login, Owner workspace sau migration, 404 scope lạ, no-store, PUT cùng tên có CSRF, CRM cũ, sáu trang và reload qua; 0 lỗi JavaScript |

12 ca SQL mới kiểm chứng: đăng ký atomic và audit; đăng ký concurrent; migration legacy/rollback/reapply giữ CRM và commercial terms; script deployment idempotent chạy hai lần; concurrent provision legacy và FK chặn scope lạ; rename revision/replay/concurrent; membership/role và Admin isolation; lỗi provision rollback toàn bộ; constraint owner/member/role/status; thu hồi membership/Disabled qua HTTP; login/CSRF/stamp và response không lộ thông tin account; hai Owner khác nhau đổi tên cùng workspace.

Ca hai Owner đã thất bại trên code trước sửa với SQL deadlock. Sau đổi khóa từ actor sang workspace, chạy tám vòng cạnh tranh mỗi vòng giữ một 200/một 409, tổng tám audit và revision 9. Bộ workspace 12 ca và toàn bộ bộ hồi quy được chạy lại sau sửa; đều qua.

Các bộ trình duyệt dùng database tạm riêng và dọn sau chạy. Smoke trên database local hiện hữu dùng đọc dữ liệu và retry cùng tên, không sửa hồ sơ nghiệp vụ. Không dùng công cụ seed demo vào database đang chạy.

## Đối soát bản chạy

Trước deploy đã tạo bản SQL backup COPY_ONLY, COMPRESSION, CHECKSUM trong vùng secrets; `RESTORE VERIFYONLY WITH CHECKSUM` xác nhận backup hợp lệ. Backup và mật khẩu không vào Git hoặc release artifact. Đây là kiểm tra tính hợp lệ backup; diễn tập phục hồi toàn hệ thống vẫn thuộc C27.

Sau deploy, số account/brand/case/action/evidence/activity/identity-version/collection-snapshot/order khớp trước deploy. Database local có 1 workspace và 1 Owner membership; số brand mất mapping và workspace thiếu Owner đều bằng 0. Bốn FK workspace/membership/brand đều enabled và trusted. Bộ SQL migration riêng kiểm chứng đơn hàng giữ nguyên giá, hạn mức và tên điều khoản snapshot.

Evidence local: `artifacts/test-results/workspace-foundation.trx`, `artifacts/test-results/brandtracker-sql.trx`, `artifacts/workspace-foundation-before.json`, `artifacts/workspace-foundation-after.json`, `artifacts/ui-check/crm-workspace/` và `artifacts/ui-check/brand-identity/`.

## Kiểm soát thay đổi

- Dùng plan digest `sha256:3f7bc041951211b1339b476b7e759fe8923f7debbdee20e42f26c128e3549f4e`. Re-anchor từ pin `361c2e0` sang baseline `08920da`: 26 cited paths không đổi, khác biệt là commit tài liệu. Giữ nguyên plan body.
- Impact trực tiếp: Register → BusinessEndpoints; SaveBrand → CrmEndpoints; CrmModel.Configure → OnModelCreating; DbContext → design-time factory và chỗ tham chiếu. EF gọi model/snapshot qua framework nên không suy luận unused từ graph không có caller.
- Đăng ký mapping workspace tại brand thay vì lặp WorkspaceId trên mọi bảng con. Chuỗi composite FK hiện hữu giữ một nguồn scope và chặn owner sai; bộ workflow/migration kiểm chứng child còn nguyên.
- Pre-commit gate source đầy đủ: 15 file, 85 symbols, 15 execution flows; không partial/truncated. Rủi ro tổng hợp HIGH vì đổi schema dùng chung; các luồng bị ảnh hưởng đều thuộc registration/CRM/model/workspace đã kiểm thử. Runner schema 4, index hiện hành và không incomplete reasons.
- Gate sửa khóa đầy đủ: 2 file, 5 symbols, 4 execution flows, risk MEDIUM; chỉ API workspace và ca regression mới. Không partial/truncated.
- Một lỗi SQL projection được bắt bởi bộ test mới và sửa trước commit; sau sửa, toàn bộ bộ hồi quy chạy lại thành công. Thay đổi fixture security reload entity sau request bị từ chối; giữ các assertion chặn truy cập.

## Trạng thái kế hoạch sau lô này

**C01 bàn giao nền dữ liệu và API workspace mặc định.** Giao diện user/admin giữ luồng hiện tại. Role metadata đã có schema; cộng tác CRM nhiều thành viên, mời thành viên, workspace switcher và gói theo workspace cần các lô tiếp theo.

**C02 là lô tiếp theo:** ContentGrant, quyền xuyên search/vector/thread/graph/export/cache và job; migration chính sách cho kho hội thoại dùng chung; thu hồi quyền trong các đường xử lý. Membership workspace mới chỉ chi phối API workspace; API CRM legacy tiếp tục theo UserId. Gate G1 về cách ly toàn hệ thống chưa nghiệm thu.

**C03–C04:** usage ledger/entitlement và cấu hình revision/publish/rollback, sau nền quyền. **C00 còn các đầu vào ngoài code:** xác nhận quyền nguồn, mẫu pilot, ngân sách và tiêu chí đánh giá. Chúng là điều kiện mở pilot thu thập/AI thương mại. C05–C30 tiếp tục theo phụ thuộc trong roadmap; chưa coi các bước này đã triển khai.

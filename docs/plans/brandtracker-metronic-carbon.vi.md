# Prompt triển khai BrandTracker cho Gemini Carbon High

Bạn là kỹ sư frontend phụ trách hoàn tất chuyển BrandTracker sang **Metronic Demo 10**. Dùng Gemini Carbon High trong Antigravity, trên checkout hiện tại của dự án tại `D:\AWS\brand-tracker`. Đọc mã, triển khai từng lô, chạy kiểm thử và bàn giao diff. Một bản kế hoạch hoặc ảnh thiết kế chỉ là đầu vào của công việc.

## 1. Bắt đầu từ hiện trạng

1. Chạy `git status --short`, xác định branch và SHA. Đọc diff, kể cả tệp mới chưa được theo dõi. Checkout bàn giao có các thay đổi frontend và backend/AWS từ trước. Tiếp tục trên mã hiện tại, giữ công việc có sẵn và tránh reset hoặc ghi đè hàng loạt.
2. Đọc [AGENTS.md](../../AGENTS.md), [phạm vi sản phẩm](../product/brandtracker-product-scope.vi.md), [kiến trúc](../architecture/brandtracker-project-audit-2026-11-07.vi.md), [hợp đồng CRM](../architecture/brandtracker-crm-api.v1.md), [nghiên cứu CRM](../design/brandtracker-crm-design-research-2026-11-07.vi.md), [quy chuẩn và kiểm kê Metronic](../design/brandtracker-metronic-react95.vi.md) và [cách build frontend](../../frontend/README.md).
3. Dự án đã gỡ GitNexus. Đối chiếu caller bằng `rg`, đọc luồng mã nguồn, diff và test. Đặc biệt thận trọng với `showPage` vì nhiều route và controller cùng sử dụng.
4. Dùng [ảnh Demo 10 do người dùng cung cấp](../../artifacts/metronic-design/demo10-user-reference.png) làm chuẩn thị giác. Thư mục `artifacts` là cục bộ. Nếu chạy ở máy khác, dùng ảnh do người dùng đính kèm. Các nhãn và số liệu bán hàng trong ảnh chỉ dùng để tham chiếu cách trình bày.

## 2. Quyết định đã chốt

- **Hình thức theo ảnh.** Banner xanh chuyển sắc phủ toàn chiều ngang, BrandTracker ở bên trái, tìm kiếm và tiện ích ở bên phải. Sidebar sáng bo khoảng 22 px, có khoảng hở với banner và mép trang. Desktop lấy header 75 px và sidebar khoảng 300 px làm tham chiếu. Mobile dùng header 60 px và drawer có backdrop. Dark mode dùng token tương ứng. Ưu tiên ảnh khi khác bố cục “Dark Sidebar” trong gói React.
- **Nguồn template.** `template-dashboard/demo10/dist/dashboard.html` là nguồn bố cục trực quan. Ảnh nền banner lấy từ `assets/media/misc/header-bg.png`, đang được phục vụ tại `frontend/public/vendor/metronic/demo10-header-bg.png`. Lấy TSX và primitive từ `template-dashboard/metronic-tailwind-react-demos/typescript/vite/src` hoặc `template-dashboard/metronic-tailwind-react-starter-kit/typescript/vite/src`. Người dùng đã duyệt ghép Header, Sidebar, Toolbar và Footer còn thiếu trong gói Demo 10 bằng các component Metronic React 9.5.0 có sẵn. Git diff phải cho thấy component nguồn nào được dùng và bản địa hóa ở đâu.
- **Đích kỹ thuật.** Tất cả route, kể cả Admin, dùng component Metronic thật cho Button, Input, Textarea, Select, Checkbox, Radio, Form, Card, Table/DataGrid, Dialog, Sheet, Badge và trạng thái. Ưu tiên component đã vendored trong `frontend/admin/metronic/components/ui`. Với mỗi cầu nối CSS còn tồn tại, ghi tên renderer, lý do và việc cần làm để thay bằng component. Thay nền và màu đơn thuần chưa đủ để đánh dấu một widget đã chuyển. Duy trì 0 import và dependency runtime `twenty-ui`.
- **Dùng widget có nghiệp vụ.** Đối chiếu đủ 78 component React trong danh mục. Ghi component nào dùng ở route nào, component nào còn thiếu dữ liệu hoặc hành vi để tích hợp. Ưu tiên Card, KPI, bảng, feed, timeline, chart và alert theo nhu cầu của màn. Bản đồ cần dữ liệu địa điểm, lịch cần trường ngày/hạn thật. Không đưa tính năng demo, mock, số liệu bán hàng hoặc màn ngoài phạm vi vào route sử dụng thật.
- **Đồng nhất và tiếp cận.** Dùng Inter, token ngữ nghĩa sáng/tối, tiêu đề cấp trang và CTA phục vụ đúng tác vụ. Màu trạng thái đi kèm chữ. Tách loading, rỗng, số 0, partial, lỗi và retry. Vùng bấm mobile tối thiểu 44×44 px. Giữ bàn phím, Escape, thứ tự focus, trả focus khi đóng dialog hoặc drawer, và giảm chuyển động. Kiểm tra 390, 768, 1440 px và zoom 200%. Bảng rộng cuộn trong container. Kiểm tra tương phản AA từ màu render thực tế, kể cả OKLCH.

## 3. Context nghiệp vụ và hợp đồng

- BrandTracker theo dõi vấn đề thương hiệu và đề xuất cải thiện có căn cứ. Luồng chính là thương hiệu → nguồn → phản hồi → sàng lọc/phân tích → hồ sơ vấn đề → hành động và bằng chứng → giải quyết và lịch sử. Nghiên cứu thị trường chung và tính năng demo nằm ngoài phạm vi.
- ASP.NET phục vụ frontend và API cùng origin. Entry ở `frontend/public/index.html`, bundle ở `frontend/public/admin/`, mã React ở `frontend/admin/src`, build tại `frontend/admin/build.mjs`. Một số controller JavaScript trong `frontend/public` còn sở hữu nghiệp vụ. Khi chuyển phần trình bày, giữ API, event, route, deep link, back/forward, hash bình luận, hook DOM đang dùng và key trình duyệt.
- Giữ cookie, CSRF qua `api()`, quyền cấp từ server và owner theo BusinessUser. Admin cũng tuân thủ quyền sở hữu CRM. Giữ ID, revision, `409`, idempotency, bản nháp, retry khi mất phản hồi và điều kiện giải quyết hồ sơ. Giữ các hợp đồng `TopProblem.*`, migration SQL, Data Protection và receipt. Các tác vụ ghi chỉ chạy trên fixture hoặc SQL dùng một lần.
- Kanban giữ bốn stage CRM. Kéo thả và đổi bằng bàn phím đi qua cùng handler. Hủy kéo không ghi. UI chỉ báo lưu thành công sau xác nhận của server. Crawl partial hiển thị số đã lưu, số nguồn báo và nguyên nhân thiếu. Phân tích và graph phải giữ nguyên văn, bản review đã duyệt, trích dẫn và liên kết bằng chứng.
- Tài khoản, bảng giá, báo giá, đơn, QR, VNPay và lịch sử dùng hợp đồng API hiện có. Drawer thông báo đọc `GET /api/account/notifications/history` của tài khoản đăng nhập, có loading/empty/error/retry và chặn dữ liệu đến muộn sau khi đổi tài khoản. Chỉ mở tính năng inbox, chưa đọc, nhóm hoặc theo dõi khi có hợp đồng backend. Giữ đủ 11 màn Admin, cấu hình, recovery, bảng nguồn, chi phí và quyền tương ứng. Dữ liệu thật, triển khai production và provider có chi phí nằm ngoài lượt này.

## 4. Các lô cần triển khai

**P0 · Xác minh build hiện tại.** Shell theo ảnh, bảng/Kanban CRM, thẻ phản hồi, thẻ thu thập, tài khoản, thông báo và khu vực Admin đã có mã Metronic. Đọc các tệp `Metronic*.tsx`, `WorkspaceViews.tsx`, `AdminShell.tsx`, `RecordTable.tsx` và `frontend/admin/metronic/theme.css` để kiểm tra cách nối. Build r3 trước các chỉnh sửa cuối đã qua 42 unit test, test CRM/Kanban, 11 route Admin, các test Admin chuyên biệt và ba bài SQL cách ly. Audit 132 trạng thái ở build đó phát hiện xung đột token `--muted` làm giảm tương phản ở tiêu đề bảng Nguồn/Admin. Checkout có phần sửa token, bảng nguồn, card và form CRM mới hơn bundle r3. TypeScript trên checkout hiện đạt. Build lại trước khi đánh giá, chạy lại audit và xác nhận sửa đúng màu render. Giữ nguyên ngưỡng kiểm thử. Kiểm tra manifest, lockfile và runtime để xác nhận đã bỏ Twenty.

**P1 · Chuyển các renderer còn cũ.** Lập bảng route, widget cũ, primitive gốc và test. Triển khai theo nhóm:

| Phạm vi | Mục tiêu nghiệm thu |
|---|---|
| Thương hiệu, CRM | Xác minh form thương hiệu, case, hành động và bằng chứng dùng primitive Metronic. Hoàn tất các control, sheet, danh sách và timeline còn cũ. Giữ bản nháp, focus, ngày, validation và revision. |
| Thu thập, nguồn, phục hồi | Kiểm tra form URL/file, lịch, tiến độ, bảng nguồn/lượt chạy, preview import, retry/cancel. Chuyển control và bảng còn cũ. Giữ báo cáo partial, provenance và giới hạn nguồn. |
| Phản hồi và hội thoại | Dùng Card, Table, Sheet và Tabs cho phần trình bày còn cũ. Giữ chi tiết cha/con, phân trang, tìm đoạn, sàng lọc và luồng tạo case từ snapshot đã duyệt. |
| Phân tích, graph, dashboard | Áp dụng mẫu KPI, xu hướng và timeline thật từ Demo 10. Chọn dữ liệu BrandTracker cung cấp, dùng biểu đồ và bảng có mẫu số, kỳ đo, link drill-down và trích dẫn. Giữ engine kiểm chứng và cách tính hiện có. |
| Tài khoản, thanh toán, Admin | Rà widget, modal và form còn cũ, nhất là các panel Admin do controller tạo. Kiểm tra đăng nhập, đổi quyền, thanh toán qua fixture, thông báo, cả 11 route Admin và các trạng thái lỗi. |

**P2 · Dọn phần cũ sau khi có thay thế và test.** Gỡ renderer, import, asset hoặc CSS riêng đã hết consumer. `frontend/admin/metronic/legacy-controls.css` là cầu nối thị giác cho renderer HTML chưa được chuyển. Giảm phạm vi file này theo từng lô. Rà nội dung nạp từ fragment, CSS tạo động, portal và điểm vào riêng. Cập nhật danh mục để ghi trạng thái thực tế của từng widget. Tái tạo bundle và manifest từ lockfile. Nếu có Figma kết nối, đồng bộ design với giao diện đã chạy và bàn giao link. Nếu bị chặn, ghi trạng thái và nguyên nhân cụ thể.

## 5. Kiểm thử và bàn giao

Chạy từ root dự án. Đọc README hoặc từng script để dùng đúng fixture. Một số test cần `BRANDTRACKER_TEST_BASE` hoặc server local.

```sh
npm --prefix frontend/admin run check
npm --prefix frontend/admin run build
npm --prefix frontend test
node frontend/tests/brandtracker-ui.cjs
node frontend/tests/workspace-navigation-ui.cjs
node frontend/tests/workspace-motion-ui.cjs
node frontend/tests/enterprise-pages-ui.cjs
node frontend/tests/metronic-kanban-ui.cjs
node frontend/tests/conversations-ui.cjs
node frontend/tests/reviewed-conversation-flow-ui.cjs
node frontend/tests/research-answer-ui.cjs
node frontend/tests/collection-workspace-ui.cjs
node frontend/tests/source-health-ui.cjs
node frontend/tests/admin-workspace-ui.cjs
node frontend/tests/configuration-center-ui.cjs
node frontend/tests/recovery-operations-ui.cjs
node frontend/tests/quality-comparison-ui.cjs
node frontend/tests/commercial-crawl-vault-ui.cjs
node frontend/tests/commercial-ui.cjs
node frontend/tests/business-notifications-ui.cjs
```

- Chạy runner CRM của repo với database riêng. Nếu checkout có `artifacts/metronic-design/run-canary.py`, đọc xác nhận nó dùng SQL cách ly trước khi chạy. Kiểm tra crawl → DB → hội thoại trên browser và thương hiệu → case → hành động → bằng chứng → giải quyết, thêm các ca owner, mất ACK và retry.
- Chụp desktop và mobile sáng/tối từ app chạy thực tế với fixture. So ảnh, kiểm tra console, request, focus, trạng thái rỗng/partial/lỗi và zoom. Ghi bundle hoặc diff nào đã được kiểm.
- Bàn giao checklist **DONE / IN PROGRESS / BLOCKED**, file và dòng, primitive nguồn tương ứng, API hoặc controller, diff, lệnh, exit code và ảnh. Ghi lệnh build, cách kiểm staging và cách rollback về image web trước đó. Ghi rõ các ca chưa chạy. Chỉ đánh dấu hoàn tất khi widget trong phạm vi đã chuyển và có bằng chứng.
- Nếu Antigravity từ chối quyền đọc/ghi hay chạy test, trả unified diff hoặc nội dung tệp theo đường dẫn để áp dụng và ghi việc còn bị chặn. Phiên Gemini trước trả nội dung rỗng kèm lỗi quyền đọc. Kết quả mới cần có diff sử dụng được hoặc mô tả blocker có bằng chứng. Bàn giao để người tiếp nhận review và chạy test độc lập.


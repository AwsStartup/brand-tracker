# BrandTracker · Metronic Tailwind React 9.5.0

Kiểm kê ngày 27/11/2026. Ảnh người dùng cung cấp là chuẩn thị giác của BrandTracker. Demo 10 có banner xanh toàn chiều ngang, sidebar sáng bo góc và nền nội dung trắng ở chế độ sáng. Header lấy hình nền có sẵn từ Demo 10 HTML 8.2.0. Các component tương tác lấy từ bản Metronic Tailwind React 9.5.0.

## Phạm vi nguồn đã kiểm tra

| Nguồn | Kết quả |
|---|---|
| [React Demos TypeScript/Vite](../../template-dashboard/metronic-tailwind-react-demos/typescript/vite/src) | 312 tệp TSX trong `src`. Có 78 component UI, 85 partial TSX, 103 TSX trang tài khoản, 10 layout demo và 1 layout lỗi. Các mục `pages/dashboards`, `auth`, `network`, `store-admin`, `store-client` kiểm kê được 0 TSX trong chính thư mục `pages` tương ứng. |
| [React Starter Kit TypeScript/Vite](../../template-dashboard/metronic-tailwind-react-starter-kit/typescript/vite/src) | 192 tệp TSX trong `src`, gồm 78 component UI, 39 entry layout và 39 entry trang layout. Cả 78 tệp UI có cùng tên và cùng nội dung byte với bản React Demos. |
| [Layout Demo 10](../../template-dashboard/metronic-tailwind-react-demos/typescript/vite/src/layouts/demo10/layout.tsx) | Sidebar rộng 270 px, header mobile 60 px, panel nội dung bo góc phía sidebar trên desktop. Thư mục chỉ có `layout.tsx`; bốn import tương đối trỏ đến thư mục `components/` chưa có trong nguồn. Import topbar Store Client, cấu hình menu và hook mobile của demo cũng không có ở đường dẫn khai báo trong bản Vite được kiểm tra. |
| [Entry Layout 10 của Starter Kit](../../template-dashboard/metronic-tailwind-react-starter-kit/typescript/vite/src/components/layouts/layout-10/index.tsx) | Entry tham chiếu `./components/main` cùng context Layout 1. Hai thành phần phụ thuộc chưa có ở đường dẫn import. |
| ZIP gốc và `dist` Vite | ZIP Demos có đúng một tệp TSX cho `src/layouts/demo10`. ZIP Starter Kit có entry layout và entry trang, và ZIP Concepts không có entry Demo 10 ở đường dẫn tương ứng. `dist/assets` của React Demos là bundle đóng gói, không kèm source map. Dùng TSX và primitive có sẵn để ghép layout, thay vì trích lại logic từ bundle. |

Phương pháp đếm là đệ quy theo đuôi `.tsx` dưới mỗi `src`, đếm từng thư mục bằng cùng tiêu chí, đối chiếu 78 tệp bằng nội dung byte và duyệt danh sách ZIP. Số lượng tệp phản ánh nguồn có ở thời điểm kiểm tra. Từng layout entry được tính là một tệp.

## Danh mục 78 component React

| Nhóm | Số | Tên tệp dưới `components/ui` |
|---|---:|---|
| Khung, menu và đọc hiểu | 16 | accordion-menu, accordion, breadcrumb, collapsible, command, context-menu, dropdown-menu, kbd, menubar, navigation-menu, scroll-area, scrollspy, separator, tabs, tooltip, tree |
| Thẻ, hành động và trạng thái | 16 | alert-dialog, alert, avatar-group, avatar, badge, button, card, dialog, drawer, hover-card, popover, progress, sheet, skeleton-with-pattern, skeleton, sonner |
| Lọc, nhập và thiết lập | 16 | calendar, checkbox, datefield, file-upload, form, input-otp, input, label, radio-group, select, slider, stepper, switch, textarea, toggle-group, toggle |
| Bảng, board và biểu đồ | 14 | chart, data-grid-column-filter, data-grid-column-header, data-grid-column-visibility, data-grid-pagination, data-grid-table-dnd-rows, data-grid-table-dnd, data-grid-table, data-grid, kanban, pagination, resizable, sortable, table |
| Trình bày và hiệu ứng | 16 | aspect-ratio, carousel, code, counting-number, github-button, gradient-background, grid-background, hover-background, marquee, shimmering-text, sliding-number, svg-text, text-reveal, typing-text, video-text, word-rotate |

Thư mục partial của Demos có 29 thẻ, 17 activity, 14 common, 9 dropdown menu, 5 mega menu, 4 dialog, 4 topbar và 3 navbar. Các mẫu Project Card, Notification Sheet và Activity là điểm xuất phát cho thẻ thương hiệu, lịch sử email và lịch sử hồ sơ. Dữ liệu hiển thị lấy theo ngữ nghĩa của từng API BrandTracker. [Nguồn UI](../../template-dashboard/metronic-tailwind-react-demos/typescript/vite/src/components/ui) · [Nguồn partial](../../template-dashboard/metronic-tailwind-react-demos/typescript/vite/src/partials)

## Cấu hình và quy chuẩn thị giác

- Dùng cấu hình Tailwind và token ngữ nghĩa từ `config.reui.css`. Điều phối light/dark bằng cùng một trạng thái chủ đạo để canvas, portal, sheet và tooltip đọc đúng token. Tách phạm vi của UI React và CSS cũ trong thời gian chuyển từng màn, đặc biệt ở các lớp trùng tên như `card`, `container`, `hidden` và `flex`.
- Dùng `Button` và `Badge` cho CTA và trạng thái. Giữ khoảng trống, bố cục Card và mật độ đúng với widget gốc. CTA mobile có vùng bấm tối thiểu 44 px. Hộp thoại xuất hiện theo thao tác, nhận focus và trả focus về nút mở. Tắt hiệu ứng trang trí theo reduced motion.
- Dùng `Calendar` và `Popover` sau khi màn có trường lọc hợp lệ. Dùng action xuất khi màn có hợp đồng xuất dữ liệu tương ứng. Tăng cường keyboard navigation bằng Command, aria-current, menu và Sheet.
- Kiểu ngày, nhãn trạng thái và dữ liệu trống lấy theo nghiệp vụ BrandTracker. Phân biệt zero, đang tải, chưa có dữ liệu và kết quả một phần. Lỗi lưu phải rõ thao tác tiếp theo, giữ bản nháp khi API cho phép thử lại.
- Giữ import primitive nguyên bản khi có thể. `class-variance-authority`, `clsx`, `tailwind-merge`, Radix UI và Lucide dùng cho primitive. Kanban cần dnd-kit. DataGrid cần TanStack Table, Chart cần trình render tương ứng với component, và Calendar cần react-day-picker/date-fns. Chọn dependency theo widget xuất hiện trong màn thực và giữ cài đặt tái lập bằng lockfile.

[Theme React](../../template-dashboard/metronic-tailwind-react-demos/typescript/vite/src/css/config.reui.css) · [Package React Demos](../../template-dashboard/metronic-tailwind-react-demos/typescript/vite/package.json) · [Kanban gốc](../../template-dashboard/metronic-tailwind-react-demos/typescript/vite/src/components/ui/kanban.tsx)

## Ánh xạ màn hình, widget và dữ liệu

| Màn BrandTracker | Widget ưu tiên | Nguồn và tiêu chí đối chiếu | Theo dõi |
|---|---|---|---|
| Shell, điều hướng và mobile | Button, Sheet, NavigationMenu, Command, Tabs, ScrollArea | Giữ 5 nhóm chính và route từ `workspace-routes.js`, nút back, deep link thread/case/checkout, hash liên kết bình luận và điều kiện hiện Admin. Các node dùng bởi `showPage` và workspace hiện hữu cần giữ hợp đồng đến khi màn tương ứng chuyển sang React. | Đã chạy shell Demo 10, rail tối, chế độ cơ bản/nâng cao và bộ theme Tailwind. |
| `/brands`, `/crm`, chi tiết case | Project Card, Badge, DataGrid, Kanban, Select, Dialog, Timeline | `/api/crm/brands`, `/api/crm/brands/{id}/identity`, `/api/crm/cases`, và action/evidence/note/resolution. Owner lấy từ phiên server. Board dùng stage thực, có Select đổi cột qua bàn phím, giữ revision/409 và khả năng thử lại. Reorder trong cột cần API sắp xếp nếu được mở. | Đã chuyển thẻ, KPI và Kanban. Bộ lọc, form, detail và timeline còn dùng renderer hiện hữu. |
| `/research`, `/collect`, `/collected`, `/sources`, `/audiences` | Tabs, DataGrid, FileUpload, Dialog, Progress, Chart | `/api/collection/status` và schedules/checks/posts, `/api/crawl-import/preview` rồi submit, `/api/research/audiences`, endpoint source health theo quyền. Giữ preview, xác nhận và nguyên nhân partial. Badge phạm vi và số lượng phải lấy từ response. | Card tóm tắt phạm vi và số liệu, Badge trạng thái, Alert lỗi đã dùng Metronic. Biểu mẫu và bảng chi tiết đang dùng renderer hiện hữu. |
| `/conversations`, `/threads/:threadId` | DataGrid, Card/Post, ScrollArea, Sheet, Timeline | `/api/search`, `/api/threads/{id}`, comments, statistics, engagement, review và snapshots. Gắn ID bình luận vào deep link. Nhãn review, trích dẫn, revision và provenance cùng đi qua luồng từ phản hồi sang CRM. | Đã chuyển thẻ phản hồi, hội thoại gần đây, hành động mở và trạng thái rỗng. Reader và review còn dùng renderer hiện hữu. |
| `/explore`, `/problems`, `/graph` | Form, Tabs, Card, Chart, DataGrid, Resizable | `/api/discovery/search`, `/api/discovery/network`, `/api/research/history`, answers, `/api/threads/{id}/problem-graph`, status/units của analysis run. Giữ phân biệt thu thập và kết quả AI. Map, media hoặc số dự báo cần dữ liệu thật theo hợp đồng. | Chờ chuyển lớp trình bày quanh engine phân tích và graph. |
| `/account`, `/pricing`, `/checkout/:orderId` | Card, Tabs, Input, Switch, Dialog, Table, Sheet | `/api/account/me`, session cookie, CSRF, `/api/billing/plans`, subscription, orders và quote. Notification Sheet hiển thị email qua `GET /api/account/notifications/history`; cập nhật lựa chọn qua `PUT /api/account/notifications`. | Đã chuyển tài khoản, bảng giá, xem báo giá, chi tiết đơn, cấu hình email và Sheet lịch sử. |
| `/admin` và subroute | DataGrid, Card, Tabs, AlertDialog, Chart | Dùng endpoint Admin tương ứng như overview, users, plans, payments, discounts, provider calls, email và audit. Dùng server xác nhận lỗi, quyền, số liệu và trạng thái thao tác. | Shell chuyển sang rail tối Demo 10 và dùng Button, Badge, Input, Separator. Chờ chuyển widget theo từng subroute. |

[Điều hướng và route](../../frontend/public/workspace-routes.js) · [Hợp đồng CRM](../architecture/brandtracker-crm-api.v1.md) · [API thông báo](../../backend/src/TopProblem.Api/NotificationEndpoints.cs) · [API thương mại](../../backend/src/TopProblem.Api/BusinessEndpoints.cs) · [API thu thập](../../backend/src/TopProblem.Api/CollectionEndpoints.cs) · [API phân tích](../../backend/src/TopProblem.Api/IntelligenceEndpoints.cs)

### Hợp đồng riêng của bảng thông báo

`notifications-sheet.tsx` import các mục thông báo demo `./notifications/item-*` vắng ở đường dẫn tương ứng. Giữ cấu trúc Sheet, header, danh sách cuộn và thao tác bằng bàn phím. Bản ghi lịch sử backend giới hạn 30 email mới nhất theo BusinessUser và trả `id`, `category`, `subject`, `state`, `attempts`, `errorCode`, `createdUtc`, `sentUtc`. Tên trạng thái nói về vận chuyển email. Hộp thư tới, chỉ dấu chưa đọc, nhóm và theo dõi cần hợp đồng dữ liệu riêng. Tải khi mở, có loading/empty/error và retry, bỏ kết quả đến sau khi đã đóng hoặc đổi tài khoản. Cho phép mở cấu hình email qua route tài khoản hiện hữu. [Notification Sheet gốc](../../template-dashboard/metronic-tailwind-react-demos/typescript/vite/src/partials/topbar/notifications-sheet.tsx) · [API thông báo](../../backend/src/TopProblem.Api/NotificationEndpoints.cs)

## Nghiệm thu và đầu ra

1. Kiểm tra typecheck, build và bundle artifact. Kiểm tra dependency, CSS và asset được đóng gói đúng scope. Chạy browser ở 390/768/1440 px và light/dark. Kiểm tra menu, trạng thái đóng/mở bằng bàn phím, focus, phóng to và cuộn cục bộ.
2. Chạy lại `workspace-routes`, `workspace-navigation-ui`, `workspace-motion-ui`, `crm-workspace-ui`, `brand-identity-ui`, `business-notifications-ui`, `collection-workspace-ui`, `reviewed-conversation-flow-ui`, `research-answer-ui` và các bộ test đúng màn thay đổi. Với CRM và collection, xác minh dữ liệu lưu và tải lại trên database tạm.
3. Đánh dấu một màn đã chuyển khi giao diện khớp, component hoạt động với API thật và kiểm thử hồi quy đạt. Sau đó gỡ renderer và CSS cũ riêng của màn đã chuyển. Cập nhật bản Figma khi tạo được project đích và phiên kết nối hoạt động, dùng cùng thông số của React 9.5.0.
4. Phiên Antigravity `6368c4aa-5018-4a2f-a0c9-8fc329e02143` trả `SUCCESS` sau 60,33 giây, song nội dung rỗng và có denial `read_file`. Thư mục làm việc chỉ có các tệp mẫu đầu vào. Phiên này chưa cung cấp mã hay kết quả kiểm thử có thể duyệt.

## Điểm vào trong repository

- `frontend/admin/src/MetronicWorkspace.tsx` dựng shell Demo 10 và nạp theme React. `frontend/admin/metronic/components/ui` giữ các primitive lấy từ gói Vite. Kanban có một thay đổi cục bộ để reset trạng thái khi hủy kéo.
- `frontend/admin/src/MetronicCrm.tsx`, `MetronicAccount.tsx` và `MetronicNotifications.tsx` nhận dữ liệu từ các controller hiện hành hoặc API riêng của tài khoản.
- `npm --prefix frontend/admin run check` kiểm tra TypeScript. `npm --prefix frontend/admin run build` tạo bundle do ASP.NET phục vụ. `node frontend/tests/metronic-kanban-ui.cjs` xác nhận kéo thả, hủy kéo, lưu đúng revision, điều kiện đóng hồ sơ và vùng chạm ở 390, 768 và 1440 px.
- Demo 10 HTML 8.2.0 cung cấp ảnh nền banner. React 9.5.0 cung cấp component, token và tiện ích. `frontend/admin/metronic/legacy-controls.css` áp cùng kiểu Metronic cho các điều khiển HTML do controller đang tạo.

## Đóng gói và hoàn tác

Build từ lockfile bằng `npm --prefix frontend/admin ci`, chạy kiểm tra và build ở trên, rồi dùng cùng bundle qua `infra/docker/Dockerfile.web`. Deploy staging và xác nhận `/brands`, `/crm`, `/account` cùng các asset `/admin/workspace.*` trả đúng phiên bản. Chạy bộ canary trên database dùng một lần trước khi duyệt bản phát hành. Khi hoàn tác, khôi phục image web đã duyệt trước đó cùng toàn bộ asset và HTML của image đó. Đợt chuyển giao diện này không yêu cầu migration SQL.

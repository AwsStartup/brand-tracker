# Lô Minia 01 cho Gemini

## Phạm vi

Chỉ tạo `frontend/public/minia-admin.css`. Đọc các file trên đĩa làm chuẩn. Không Save All, không chỉnh file đang có buffer cũ, không commit hoặc push. Không đọc secrets, cấu hình cục bộ, dữ liệu khách hàng hoặc artifacts.

Người dùng yêu cầu dùng đầy đủ Minia, thay diện mạo Twenty trong khu quản trị. Codex chuyển toàn bộ PHP trình bày thành trang HTML mẫu, copy assets và thực hiện DOM/controller. Gemini làm hết lô CSS rồi bàn giao một lần.

## DOM và CSS contract

- Body có `.minia-admin-active` chỉ khi mở route admin. Các CSS gốc Minia `bootstrap.min.css`, `icons.min.css`, `app.min.css` tải sau stylesheet BrandTracker và bật riêng trong admin. Được dùng màu và biến `--bs-*` của Minia.
- Root `section#minia-admin-workspace.page-view.business-page[data-page=admin]` chứa `#layout-wrapper`, header `#page-topbar`, `.vertical-menu`, `.main-content > .page-content > .container-fluid`, `.footer` và settings `.offcanvas#minia-settings`.
- Header native Minia `.navbar-header`, `.navbar-brand-box`, `.header-item`, logo BrandTracker, nút `#minia-menu-toggle`, `#minia-theme-toggle`, `#minia-settings-toggle`, profile dropdown. Sidebar `#minia-side-menu` gồm link button `.minia-nav-link`, active `.active`, `.menu-title`, gallery link.
- Trong container có `.page-title-box` và `.minia-admin-content`. Toàn bộ DOM admin cũ được di chuyển nguyên node vào content. Giữ mọi ID và handler.
- Nội dung thật `#studio-analytics` với `.analytics-toolbar`, `.analytics-controls`, `.analytics-status`, `.analytics-kpis > .analytics-kpi`, `.analytics-grid > .analytics-card`, `.analytics-chart`, `.analytics-data`, `.analytics-telemetry`, `.analytics-telemetry-grid`. Đọc `studio-analytics.js` cho class chính xác.
- Phần quản trị `#business-kpis.business-kpis > .business-kpi`, `.admin-tabs`, `section.panel[data-admin-panel]`, `.business-form`, `.business-inline`, `.business-columns`, `.billing-filters`, `.business-list > article`, `.business-row`, `.business-actions`, `.business-notice`, `.hint`.
- Các module động `#business-operations`, `#research-measurement`, `#provider-calls`, `#admin-email-outbox` đều nằm dưới root admin, chủ yếu details/summary, table, form và các panel. Có thể đọc JS các module để biết class.
- Controller sẽ gắn `.btn.btn-primary` cho button chính, `.btn.btn-light` cho secondary, `.form-control`/`.form-select` cho control, `.card` cho panel. Tránh xung đột cascade với enterprise-utilities.css bằng scope `body.minia-admin-active #main #minia-admin-workspace ...` khi cần.
- Settings có `#minia-sidebar-density` select. Body `data-sidebar-size=lg|sm`, `data-layout-mode=light|dark`. Mobile body `.sidebar-enable`. Minia backdrop `#minia-sidebar-backdrop`.
- Kho mẫu có trang riêng đầy đủ CSS/JS native, không thuộc scope file này.

## 12 task cần hoàn tất

1. Scope admin, reset max-width/margin/padding của root cũ. Ẩn chrome BrandTracker bên ngoài admin bằng body class, đọc index.html để lấy ID đúng. Content tận dụng đầy đủ chiều ngang.
2. Topbar và sidebar giữ layout Minia gốc, chữ/logo BrandTracker gọn, phân cấp rõ, active/focus tương phản.
3. Page title và breadcrumb, khoảng cách container theo Minia.
4. 6 KPI analytics và 8 KPI quản trị thành card native Minia, grid cân đối, số dài không tràn.
5. 6 chart card, chart height và bảng accessible, tiêu đề/hint rõ.
6. Toolbar lọc khoảng thời gian và refresh, loading/status, animation nhẹ khi dữ liệu về, reduced motion đầy đủ.
7. Tabs quản trị, form/input/select/checkbox, validation, disabled/busy theo Minia.
8. Các danh sách khách hàng, gói, đơn, thanh toán, nhật ký và pagination đồng bộ card/table.
9. Các module vận hành, bảng AI, email, đo lường và pricing simulator đồng bộ, bảng cuộn ngang riêng.
10. Profile dropdown, settings offcanvas, footer, toast/alert dùng style Minia.
11. Desktop 1440/1280, tablet 768, mobile 390/360, sidebar drawer, target mobile tối thiểu 44px, không tràn ngang toàn trang, long text wrap.
12. Light/dark native Minia, contrast chữ chính ≥4.5, keyboard focus, prefers-reduced-motion. Không đổi palette toàn CRM.

## Bàn giao

Ghi rõ file, task hoàn tất và điểm cần Codex kiểm chứng. Không tự xác nhận browser QC nếu chưa chạy. Không đọc hoặc làm lại các trang ngoài admin. Dùng tài nguyên template sẵn có, không thêm thư viện hoặc font ngoài mạng.

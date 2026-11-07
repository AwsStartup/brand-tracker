# Tích hợp toàn bộ Minia vào BrandTracker

Ngày thực hiện 07/11/2026.

## Kết quả kiểm kê

Bộ người dùng cung cấp có 1.662 tệp, 59.588.163 byte, tương đương 56,8 MiB. `Admin` chứa giao diện, tài nguyên và mã PHP mẫu. `Documentation` chứa hướng dẫn gốc. `Auth` chứa ba trình xử lý PHP cho đăng nhập, đăng ký và khôi phục mật khẩu.

Tài liệu changelog ghi Minia PHP 2.1.0, phát hành 01/03/2023, Bootstrap 5.3.0-alpha1. Header `assets/js/app.js` ghi phiên bản 2.0.0. Bản tích hợp giữ bộ tài nguyên được cung cấp và lưu SHA-256 từng tệp gốc trong `frontend/public/minia/manifest.json` để đối chiếu.

Có 93 tệp PHP cấp trang. Trong đó có ba dashboard, 12 layout và một trình xử lý logout. Bản chuyển đổi cung cấp 93 trang HTML, gồm màn hình giải thích logout mẫu. Bảy trang tài liệu cùng một trang danh mục đưa tổng số trang HTML được phục vụ lên 101.

| Nhóm trong danh mục | Số trang |
| --- | --- |
| Ứng dụng | 12 |
| Xác thực | 7 |
| Biểu đồ | 5 |
| Tiện ích mở rộng | 6 |
| Form | 7 |
| Icon | 4 |
| Dashboard | 4 |
| Layout | 12 |
| Bản đồ | 3 |
| Trang tiện ích | 11 |
| Bảng dữ liệu | 4 |
| Thành phần UI | 18 |

## Cấu trúc template và thứ tự tải

- `head-main.php` khởi tạo HTML và lựa chọn ngôn ngữ. Bản tích hợp ghép HTML lúc nhập template, mặc định tiếng Anh cho kho mẫu.
- `head.php` chứa metadata và favicon. `head-style.php` nạp preloader, Bootstrap, icon và app stylesheet.
- `vertical-menu.php` chứa topbar lẫn sidebar. `horizontal-menu.php` phục vụ các biến thể ngang. `menu.php` ghép menu vào layout.
- `body.php` và các trang layout đặt thuộc tính `data-layout`, `data-sidebar-size`, `data-sidebar`, `data-topbar`, `data-layout-mode` và chiều đọc.
- `footer.php` chứa footer. `right-sidebar.php` chứa bộ cấu hình giao diện và overlay.
- `vendor-scripts.php` nạp jQuery, Bootstrap bundle, MetisMenu, Simplebar, Waves, Feather và Pace. Từng trang nạp thêm thư viện và file khởi tạo widget, sau đó `app.js`.
- Bốn bộ icon đầy đủ gồm Boxicons, Dripicons, Font Awesome và Material Design. Feather bổ sung icon SVG.
- Các stylesheet LTR, RTL và tài nguyên theme được giữ trong `frontend/public/minia/assets`. Font IBM Plex Sans được phục vụ tại máy chủ cùng giấy phép OFL. Nguồn font thuộc kho Google Fonts và dự án IBM Plex. [Google Fonts](https://github.com/google/fonts/tree/main/ofl/ibmplexsans), [IBM Plex](https://github.com/IBM/plex).

## Danh mục thư viện

Có đủ 51 thư mục thư viện từ bộ gốc. Các tệp giấy phép và package metadata đi kèm được giữ trong assets.

- `@ckeditor`
- `@curiosityx`
- `@fullcalendar`
- `@simonwep`
- `admin-resources`
- `alertifyjs`
- `apexcharts`
- `bootstrap`
- `chance`
- `chart.js`
- `choices.js`
- `datatables.net`
- `datatables.net-autofill`
- `datatables.net-autofill-bs4`
- `datatables.net-bs4`
- `datatables.net-buttons`
- `datatables.net-buttons-bs4`
- `datatables.net-keytable`
- `datatables.net-keytable-bs4`
- `datatables.net-responsive`
- `datatables.net-responsive-bs4`
- `datatables.net-select`
- `datatables.net-select-bs4`
- `dropzone`
- `echarts`
- `feather-icons`
- `flatpickr`
- `glightbox`
- `gmaps`
- `gulp-rtlcss`
- `imask`
- `jquery`
- `jquery-countdown`
- `jquery-knob`
- `jquery-sparkline`
- `jszip`
- `leaflet`
- `masonry-layout`
- `metismenu`
- `node-waves`
- `nouislider`
- `pace-js`
- `pdfmake`
- `pristinejs`
- `rater-js`
- `simplebar`
- `sweetalert2`
- `swiper`
- `table-edits`
- `twitter-bootstrap-wizard`
- `wnumb`

## Kiến trúc tích hợp

### Dashboard đang dùng

Mở `/#admin` bằng tài khoản Admin. Khung `minia-admin-shell.html` dùng cấu trúc Minia gồm topbar, sidebar, main-content, page-content, container-fluid, footer, profile dropdown, settings offcanvas và toast. Controller `minia-admin.js` di chuyển các node quản trị hiện có vào khung này để giữ ID, trạng thái và handler đang dùng.

Các bộ lọc, form, nút, checkbox và danh sách động nhận class Bootstrap. `minia-admin.css` nối các màn hình hiện có với màu, bố cục và thành phần Minia. CSS Bootstrap, icon, app và lớp tích hợp được bật khi Admin mở dashboard. Khi rời dashboard, controller tắt các stylesheet và khôi phục thuộc tính layout của body.

Dữ liệu dashboard tiếp tục lấy từ các API quản trị của BrandTracker. Sáu biểu đồ dùng ECharts 6.1.0 của dự án. Toàn bộ năm họ biểu đồ Minia vẫn có trang mẫu và tài nguyên riêng trong thư viện.

### Các trang quản trị độc lập

Sidebar chuyển trang theo URL. Tại mỗi thời điểm chỉ hiển thị nội dung của trang được chọn. Tiêu đề, breadcrumb và trạng thái menu bám theo URL. Tải lại, mở đường dẫn trực tiếp, quay lại và tiến tới trong trình duyệt đều đi qua bộ điều hướng có kiểm tra quyền Admin. Các node form được giữ để bảo toàn dữ liệu đang nhập và bộ lọc khi chuyển trang.

| Trang | Đường dẫn |
| --- | --- |
| Tổng quan quản trị | `/#admin` |
| Khách hàng | `/#admin/customers` |
| Gói dịch vụ & ưu đãi | `/#admin/plans` |
| Đơn hàng | `/#admin/orders` |
| Đối soát thanh toán | `/#admin/payments` |
| Nhật ký quản trị | `/#admin/audit` |
| Mô phỏng giá gói | `/#admin/operations` |
| Đánh giá & chi phí | `/#admin/measurement` |
| Nhật ký AI | `/#admin/ai-calls` |
| Email thông báo | `/#admin/email` |

Tổng quan chứa các KPI và biểu đồ. Các màn hình nghiệp vụ và vận hành có vùng nội dung riêng. Những module ghép bất đồng bộ được đưa vào đúng trang khi khởi tạo. Biểu đồ chỉ hoạt động khi mở Tổng quan. Các nút đi tới nhật ký AI, đo lường, email hoặc mô phỏng giá trong dashboard chuyển sang trang tương ứng.

### Kho template đầy đủ

Mở `/api/admin/template/catalog` từ sidebar quản trị. Danh mục có tìm kiếm 93 trang. Link giữa các trang đã chuyển sang namespace được kiểm tra quyền Admin. Tài liệu gốc nằm tại `/api/admin/template/documentation/index`.

`AdminTemplateEndpoints` chỉ phục vụ tên trang có trong danh sách HTML đã tạo lúc khởi động. Middleware `BusinessAccess` xác nhận tài khoản trong SQL, security stamp, trạng thái khóa và vai trò trước khi trả trang. HTTP response dùng `no-store`. HTML được publish ngoài wwwroot. Tài nguyên CSS, JS, ảnh và font dùng đường dẫn `/minia/`.

Mỗi trang mẫu có thanh nhận diện dữ liệu minh họa và link quay về dashboard. Form mẫu có thể thử validation, editor, picker và upload preview tại trình duyệt. Việc lưu dữ liệu nghiệp vụ phải được nối với API BrandTracker theo từng chức năng.

### Chuyển đổi PHP

`tools/templates/import-minia.py` chỉ phân tích chuỗi và ghép partial trình bày trong allowlist. Script bỏ các khối PHP phía máy chủ, đọc từ điển ngôn ngữ bằng biểu thức có giới hạn và kiểm tra đầu ra không còn PHP. Script đồng thời cập nhật link nội bộ, đường dẫn assets và font cục bộ.

Bộ gốc có logic session, truy cập database, SMTP, SQL mẫu và xử lý xác thực. Các phần này được giữ trong thư mục nguồn `Minia_Template` tại máy người dùng. Bản giao diện chạy bằng .NET hiện tại. Source gốc được gitignore, bản HTML và tài nguyên đã chuyển đổi được quản lý phiên bản đầy đủ.

Trang Google Maps giữ các card và file khởi tạo mẫu, hiển thị yêu cầu cấu hình API key của dự án. API key demo trong HTML gốc đã được loại khỏi bản phục vụ. Leaflet, video nhúng và các dịch vụ bản đồ cần kết nối Internet để lấy nội dung bên ngoài.

## Ánh xạ nghiệp vụ

| Chức năng BrandTracker | Thành phần dùng trong admin | API hoặc nguồn dữ liệu |
| --- | --- | --- |
| Tổng quan hệ thống | KPI card, toolbar, chart card, bảng dữ liệu, readiness badge | `/api/admin/analytics/studio` |
| Tổng quan kinh doanh | Tám KPI theo tài khoản, đơn, tiền đã nhận và backlog | `/api/admin/overview` |
| Khách hàng | Form tìm kiếm, danh sách, phân trang, đổi quyền truy cập | API quản trị khách hàng hiện có |
| Gói dịch vụ và ưu đãi | Form, checkbox, control số/ngày, danh sách trạng thái | API gói và mã ưu đãi hiện có |
| Đơn hàng | Bộ lọc, khoảng thời gian UTC, trạng thái, danh sách xử lý | API quản trị đơn hàng hiện có |
| Thanh toán | Tìm kiếm, đối soát, xác nhận có ghi chú, phân trang | API thanh toán hiện có |
| Nhật ký quản trị | Danh sách sự kiện và phân trang | API audit hiện có |
| Mô phỏng gói | Details/card, form tham số và kết quả tính | Module business-operations hiện có |
| Đánh giá và chi phí | Bảng thống kê, filter và trạng thái | Module research-measurement hiện có |
| Nhật ký AI | Bảng call, token và dữ liệu chi phí đã ghi | Module provider-calls hiện có |
| Email | Form vận hành, trạng thái gửi và danh sách | Module admin-email-outbox hiện có |
| Thông báo trên giao diện | Alert/status và toast Bootstrap | Thông điệp kết quả thao tác hiện có |
| Bản mẫu cho chức năng tương lai | Calendar, chat, email inbox, contacts, invoices, blog | Trang minh họa trong thư viện |

Các màn hình ứng dụng mẫu chưa có backend tương ứng được ghi nhãn minh họa. Có thể tận dụng dần contacts cho hồ sơ doanh nghiệp, calendar cho lịch theo dõi, inbox cho phân loại phản hồi và timeline cho lịch sử xử lý. Việc kích hoạt từng chức năng cần xác định API, quyền sở hữu, empty/error/loading state và tiêu chí nghiệm thu trước khi nối dữ liệu.

## Cấu trúc tệp dự án

```text
frontend/public/
  minia-admin-shell.html     Khung admin BrandTracker
  minia-admin.js             Lifecycle, điều hướng, Bootstrap và theme
  minia-admin.css            Lớp tích hợp Minia do Gemini triển khai và Codex QC
  minia/                    Toàn bộ assets, documentation assets, gallery và manifest
  minia-fonts/              IBM Plex Sans cục bộ cùng OFL
backend/src/TopProblem.Api/
  AdminTemplateEndpoints.cs Route phục vụ HTML được phân quyền
  AdminTemplates/           101 trang HTML được publish ngoài wwwroot
tools/templates/
  import-minia.py           Tái tạo HTML/assets từ nguồn cung cấp
  test_minia.py             Kiểm tra inventory, PHP và link nội bộ
frontend/tests/
  minia-admin-ui.cjs         QC layout, theme, lifecycle và thư viện mẫu
backend/tests/TopProblem.Tests/
  AdminTemplateTests.cs     Kiểm tra quyền, khóa tài khoản và đường dẫn
```

## Phát triển và kiểm chứng

```bash
python3 tools/templates/import-minia.py
python3 -m unittest discover -s tools/templates -v
node frontend/tests/minia-admin-ui.cjs
./scripts/dev.sh test
./scripts/dev.sh up
```

Script nhập cần thư mục nguồn `Minia_Template`. Build và publish sử dụng các tệp đã tạo trong repo. Test giao diện chạy trên HTTP fixture nội bộ, chặn việc gọi API nghiệp vụ hoặc dịch vụ ngoài ở kho mẫu. Test SQL sử dụng database cô lập qua bộ công cụ phát triển hiện có.

## Các lô tiếp theo

1. Hoàn thiện tương tác các nghiệp vụ quản trị với dữ liệu thực tế và bổ sung các trạng thái chuyên biệt còn thiếu theo từng API.
2. Chọn thành phần template tương ứng cho mỗi chức năng thu thập, phân loại phản hồi, cảnh báo và xử lý vấn đề đã được duyệt trong kế hoạch sản phẩm.
3. Tách các widget dùng lặp thành fragment khi có từ hai nhu cầu thực tế. Quản lý phiên bản lớp tích hợp tách khỏi tài nguyên Minia gốc.
4. Chạy lại QC quyền Admin, chuyển route, mobile, theme, form validation và kiểm kê publish sau mỗi lô.

## Danh mục toàn bộ 93 trang

| Trang | Nhóm | Đường dẫn trong khu quản trị |
| --- | --- | --- |
| `apps-blog-detail` | Ứng dụng | `/api/admin/template/apps-blog-detail` |
| `apps-blog-grid` | Ứng dụng | `/api/admin/template/apps-blog-grid` |
| `apps-blog-list` | Ứng dụng | `/api/admin/template/apps-blog-list` |
| `apps-calendar` | Ứng dụng | `/api/admin/template/apps-calendar` |
| `apps-chat` | Ứng dụng | `/api/admin/template/apps-chat` |
| `apps-contacts-grid` | Ứng dụng | `/api/admin/template/apps-contacts-grid` |
| `apps-contacts-list` | Ứng dụng | `/api/admin/template/apps-contacts-list` |
| `apps-contacts-profile` | Ứng dụng | `/api/admin/template/apps-contacts-profile` |
| `apps-email-inbox` | Ứng dụng | `/api/admin/template/apps-email-inbox` |
| `apps-email-read` | Ứng dụng | `/api/admin/template/apps-email-read` |
| `apps-invoices-detail` | Ứng dụng | `/api/admin/template/apps-invoices-detail` |
| `apps-invoices-list` | Ứng dụng | `/api/admin/template/apps-invoices-list` |
| `auth-confirm-mail` | Xác thực | `/api/admin/template/auth-confirm-mail` |
| `auth-email-verification` | Xác thực | `/api/admin/template/auth-email-verification` |
| `auth-lock-screen` | Xác thực | `/api/admin/template/auth-lock-screen` |
| `auth-login` | Xác thực | `/api/admin/template/auth-login` |
| `auth-recoverpw` | Xác thực | `/api/admin/template/auth-recoverpw` |
| `auth-register` | Xác thực | `/api/admin/template/auth-register` |
| `auth-two-step-verification` | Xác thực | `/api/admin/template/auth-two-step-verification` |
| `charts-apex` | Biểu đồ | `/api/admin/template/charts-apex` |
| `charts-chartjs` | Biểu đồ | `/api/admin/template/charts-chartjs` |
| `charts-echart` | Biểu đồ | `/api/admin/template/charts-echart` |
| `charts-knob` | Biểu đồ | `/api/admin/template/charts-knob` |
| `charts-sparkline` | Biểu đồ | `/api/admin/template/charts-sparkline` |
| `extended-lightbox` | Tiện ích mở rộng | `/api/admin/template/extended-lightbox` |
| `extended-notifications` | Tiện ích mở rộng | `/api/admin/template/extended-notifications` |
| `extended-rangeslider` | Tiện ích mở rộng | `/api/admin/template/extended-rangeslider` |
| `extended-rating` | Tiện ích mở rộng | `/api/admin/template/extended-rating` |
| `extended-session-timeout` | Tiện ích mở rộng | `/api/admin/template/extended-session-timeout` |
| `extended-sweet-alert` | Tiện ích mở rộng | `/api/admin/template/extended-sweet-alert` |
| `form-advanced` | Form | `/api/admin/template/form-advanced` |
| `form-editors` | Form | `/api/admin/template/form-editors` |
| `form-elements` | Form | `/api/admin/template/form-elements` |
| `form-mask` | Form | `/api/admin/template/form-mask` |
| `form-uploads` | Form | `/api/admin/template/form-uploads` |
| `form-validation` | Form | `/api/admin/template/form-validation` |
| `form-wizard` | Form | `/api/admin/template/form-wizard` |
| `icons-boxicons` | Icon | `/api/admin/template/icons-boxicons` |
| `icons-dripicons` | Icon | `/api/admin/template/icons-dripicons` |
| `icons-fontawesome` | Icon | `/api/admin/template/icons-fontawesome` |
| `icons-materialdesign` | Icon | `/api/admin/template/icons-materialdesign` |
| `index-dark` | Dashboard | `/api/admin/template/index-dark` |
| `index-rtl` | Dashboard | `/api/admin/template/index-rtl` |
| `index` | Dashboard | `/api/admin/template/index` |
| `layouts-boxed` | Layout | `/api/admin/template/layouts-boxed` |
| `layouts-colored-sidebar` | Layout | `/api/admin/template/layouts-colored-sidebar` |
| `layouts-compact-sidebar` | Layout | `/api/admin/template/layouts-compact-sidebar` |
| `layouts-dark-sidebar` | Layout | `/api/admin/template/layouts-dark-sidebar` |
| `layouts-horizontal-boxed` | Layout | `/api/admin/template/layouts-horizontal-boxed` |
| `layouts-horizontal-dark-topbar` | Layout | `/api/admin/template/layouts-horizontal-dark-topbar` |
| `layouts-horizontal-dark` | Layout | `/api/admin/template/layouts-horizontal-dark` |
| `layouts-horizontal-rtl` | Layout | `/api/admin/template/layouts-horizontal-rtl` |
| `layouts-horizontal-scrollable` | Layout | `/api/admin/template/layouts-horizontal-scrollable` |
| `layouts-horizontal` | Layout | `/api/admin/template/layouts-horizontal` |
| `layouts-icon-sidebar` | Layout | `/api/admin/template/layouts-icon-sidebar` |
| `layouts-scrollable` | Layout | `/api/admin/template/layouts-scrollable` |
| `logout` | Dashboard | `/api/admin/template/logout` |
| `maps-google` | Bản đồ | `/api/admin/template/maps-google` |
| `maps-leaflet` | Bản đồ | `/api/admin/template/maps-leaflet` |
| `maps-vector` | Bản đồ | `/api/admin/template/maps-vector` |
| `pages-404` | Trang tiện ích | `/api/admin/template/pages-404` |
| `pages-500` | Trang tiện ích | `/api/admin/template/pages-500` |
| `pages-comingsoon` | Trang tiện ích | `/api/admin/template/pages-comingsoon` |
| `pages-faqs` | Trang tiện ích | `/api/admin/template/pages-faqs` |
| `pages-login` | Trang tiện ích | `/api/admin/template/pages-login` |
| `pages-maintenance` | Trang tiện ích | `/api/admin/template/pages-maintenance` |
| `pages-pricing` | Trang tiện ích | `/api/admin/template/pages-pricing` |
| `pages-recoverpw` | Trang tiện ích | `/api/admin/template/pages-recoverpw` |
| `pages-register` | Trang tiện ích | `/api/admin/template/pages-register` |
| `pages-starter` | Trang tiện ích | `/api/admin/template/pages-starter` |
| `pages-timeline` | Trang tiện ích | `/api/admin/template/pages-timeline` |
| `tables-basic` | Bảng dữ liệu | `/api/admin/template/tables-basic` |
| `tables-datatable` | Bảng dữ liệu | `/api/admin/template/tables-datatable` |
| `tables-editable` | Bảng dữ liệu | `/api/admin/template/tables-editable` |
| `tables-responsive` | Bảng dữ liệu | `/api/admin/template/tables-responsive` |
| `ui-alerts` | Thành phần UI | `/api/admin/template/ui-alerts` |
| `ui-buttons` | Thành phần UI | `/api/admin/template/ui-buttons` |
| `ui-cards` | Thành phần UI | `/api/admin/template/ui-cards` |
| `ui-carousel` | Thành phần UI | `/api/admin/template/ui-carousel` |
| `ui-colors` | Thành phần UI | `/api/admin/template/ui-colors` |
| `ui-dropdowns` | Thành phần UI | `/api/admin/template/ui-dropdowns` |
| `ui-general` | Thành phần UI | `/api/admin/template/ui-general` |
| `ui-grid` | Thành phần UI | `/api/admin/template/ui-grid` |
| `ui-images` | Thành phần UI | `/api/admin/template/ui-images` |
| `ui-modals` | Thành phần UI | `/api/admin/template/ui-modals` |
| `ui-offcanvas` | Thành phần UI | `/api/admin/template/ui-offcanvas` |
| `ui-placeholders` | Thành phần UI | `/api/admin/template/ui-placeholders` |
| `ui-progressbars` | Thành phần UI | `/api/admin/template/ui-progressbars` |
| `ui-tabs-accordions` | Thành phần UI | `/api/admin/template/ui-tabs-accordions` |
| `ui-toasts` | Thành phần UI | `/api/admin/template/ui-toasts` |
| `ui-typography` | Thành phần UI | `/api/admin/template/ui-typography` |
| `ui-utilities` | Thành phần UI | `/api/admin/template/ui-utilities` |
| `ui-video` | Thành phần UI | `/api/admin/template/ui-video` |

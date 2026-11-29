# Quy chuẩn Thiết kế Doanh nghiệp & Bộ 12 Mẫu Widget Chuẩn — BrandTracker

Tài liệu này xác lập **Quy chuẩn Thiết kế Thống nhất (Single Source of Truth)** cho toàn bộ 28 màn hình và 8 lớp phủ của **BrandTracker**, chấm dứt triệt để tình trạng pha trộn rời rạc giữa CSS cũ, giao diện Twenty CRM và Metronic.

---

## 1. Nghiên cứu Đối chuẩn từ 5 Phần mềm Doanh nghiệp Đầu ngành

Qua phân tích các nền tảng dẫn đầu trong lĩnh vực **Customer Feedback Intelligence, Brand Monitoring & Issue Resolution CRM**, BrandTracker chắt lọc 5 quy tắc cốt lõi kết hợp trên khung **Metronic Demo 10**:

| Nền tảng tham chiếu | Bài học thiết kế cốt lõi áp dụng vào BrandTracker | Khắc phục lỗi hiện tại của dự án |
|---|---|---|
| **Enterpret & Dovetail** *(Feedback Intelligence)* | **Trích dẫn nguyên văn gắn liền Insight:** Mỗi thẻ phát hiện hoặc hội thoại dùng nền trắng sạch, phân tách rõ *Lời gốc khách hàng* (khối trích dẫn có viền trái nhấn) và *Giải pháp đề xuất*, kèm mẫu số minh bạch (`n / N mẫu`). | Xóa bỏ các hộp xám lồng nhau 4–5 tầng (*border soup*) trên `/research`, `/collect`, `/conversations` và `/problems`. |
| **Sprout Social & Brandwatch** *(Brand Monitoring)* | **Bento Dashboard mật độ cân bằng:** Thẻ KPI có điểm nhấn số liệu rõ (`tabular-nums`), danh sách nguồn có biểu tượng kênh chuẩn xác (YouTube, Facebook, TikTok, Threads, Reddit), dòng hoạt động không bao giờ cắt cụt chữ giữa chừng. | Sửa dứt điểm lỗi thiếu icon TikTok, lỗi cắt chữ mép phải ở `Nhật ký xử lý CRM`, `Hành động cần thực hiện` và `Hội thoại mới thu thập` trên `/dashboard`. |
| **Attio** *(Modern Relationship & Case CRM)* | **Bảng (Table) & Kanban dùng chung Schema + Slide-Over Inspector:** Khi mở chi tiết bản ghi trên màn hình chuẩn (`1280px–1440px`), bảng chính giữ nguyên chiều rộng đọc được còn Inspector trượt nổi bên phải có chiều cao toàn màn hình, không bóp nghẹt bảng dữ liệu. | Chấm dứt lỗi bảng `/crm` bị cắt đôi cả trái lẫn phải (`elecom Việt Nam...` / `MỨC...`) và lỗi cắt tab `Hoạt động` khi mở Inspector ở `1280px`. |
| **Linear** *(High-Velocity Issue Tracking)* | **Quy tắc "Một Tiêu đề – Một Thanh Công cụ – Một CTA Chính":** Không bao giờ lặp lại 2–3 tiêu đề trang chồng lên nhau; thanh Header gọn nhẹ, phím tắt `Ctrl+K` tức thì, nút hành động đầu trang đổi theo ngữ cảnh từng màn hình. | Loại bỏ các khối tiêu đề lặp dư thừa bên dưới `#kt_toolbar`, sửa lỗi `#kt_header` đè cắt tiêu đề trang khi cuộn, và thay cặp nút cứng nhắc `Thu thập mới / Danh bạ thương hiệu` bằng CTA đúng ngữ cảnh từng màn hình. |
| **Metronic v8.2.0 Demo 10** *(Web Product Shell)* | **App Shell riêng cho Sản phẩm Web Khách hàng:** Header Banner `#130061` họa tiết hình học (`75px`), Sidebar nổi bo góc `22px` trên nền Canvas sáng `#F4F6FA` (Dark `#12131D`), Card trắng `#FFFFFF` viền mảnh `1px solid #DCE3EE` — áp dụng cho toàn bộ màn hình Web Product và Không gian Thương hiệu. | Đồng bộ hóa toàn bộ 16 màn hình khách hàng & trang công khai theo `template-dashboard/demo10/dist/*`. |
| **Metronic v9.5.0 Tailwind Demo 10** *(Dedicated Admin Portal Shell)* | **App Shell tách biệt hoàn toàn cho Quản trị Admin (`/admin/*`):** Khung nền tối Obsidian `#13141c` (`bg-mono`), Sidebar tối cố định `270px` (`#bt-admin-sidebar` kèm `ki-filled` Keenicons, bộ chuyển phân hệ & tìm nhanh), khung nội dung bo góc lồng trong (`rounded-l-xl bg-background border border-input`), `#toolbar`, thẻ `kt-card`, huy hiệu lục giác Hexagon SVG và `kt-table`. | **Quy tắc bắt buộc:** Template của Admin (`Metronic v9.5.0/.../dist/html/demo10/`) và Web Product (`template-dashboard/demo10/dist/`) là **2 bộ riêng biệt tuyệt đối không dùng chung**. |

---

## 2. 7 Quy tắc Bắt buộc về Hình thái & Bố cục (Strict Style Rules)

1. **Quy tắc 1 — Chấm dứt "Border Soup" (Tối đa 2 tầng viền):**
   - Chỉ `Card cấp 1` nằm trên nền `Canvas (#F4F6FA)` mới có viền `1px solid var(--bt-border)` + bóng đổ nhẹ `var(--bt-shadow-card)` + bo góc `12px`.
   - Các nhóm thông tin nằm **bên trong** Card cấp 1 dùng khoảng trắng (`20px–24px`), đường kẻ ngang mảnh `1px dashed/solid` hoặc nền dịu `#F8FAFC` (Dark `#232438`) — **tuyệt đối không vẽ thêm 3–4 lớp hộp viền lồng nhau**.
2. **Quy tắc 2 — Một Tiêu đề Trang Duy nhất (Single Page Header Rule):**
   - `#kt_toolbar` ở đầu mỗi trang là nơi duy nhất hiển thị **Tiêu đề màn hình (`H1 22px Bold`) + Breadcrumb + Cụm CTA ngữ cảnh**.
   - Mọi banner/header con trùng lặp tên trang do module cũ sinh ra (như khối lặp `Vấn đề & hành động` trong `/crm`, 2 hộp tiêu đề trống trên `/brands`, hay hero lặp trên `/collect` và `/conversations`) đều được thu gọn hoặc ẩn bỏ phần tiêu đề trùng.
3. **Quy tắc 3 — Phân cấp Chữ 3 Tầng (3-Tier Typography & Tabular Numerals):**
   - **Tầng 1 (Primary):** `#071437` (Dark `#F5F6FA`), `Inter` SemiBold/Bold — Tiêu đề trang (`22px`), Tiêu đề thẻ (`16px`), Con số KPI (`26px–28px`, `font-variant-numeric: tabular-nums`), Tên bản ghi chính (`14px` SemiBold).
   - **Tầng 2 (Secondary):** `#334155` / `#475569` (Dark `#CBD5E1`), `13.5px–14px` Regular/Medium — Nội dung mô tả, ô dữ liệu bảng, nhãn biểu mẫu (`13px` SemiBold).
   - **Tầng 3 (Metadata):** `#526077` (Dark `#94A3B8`, đảm bảo tương phản WCAG AA `>= 4.5:1`), `12px` Medium — Mốc thời gian, mẫu số thống kê, mã tham chiếu.
4. **Quy tắc 4 — Hệ Nút Bấm & Điều khiển Chuẩn Hóa (Unified Control Sizing):**
   - Desktop: Chiều cao chuẩn `38px` (`sm: 34px`), bo góc `9px`, chữ `13px SemiBold`, `padding: 0 14px`, khoảng cách icon–chữ `6px`.
   - Mobile (`<= 640px`): Mọi nút, ô nhập, `select`, `summary` và liên kết thao tác đều đạt tối thiểu **`44×44 px`**.
   - Mỗi cụm thao tác chỉ có **tối đa 1 nút Primary đặc (`#006AE6`)**; các hành động ngang hàng dùng `Light-Primary` (`#EEF6FF` chữ `#0057C2`) hoặc `Secondary Outline` (`#FFFFFF` viền `#CBD5E1` chữ `#1E293B`).
5. **Quy tắc 5 — Bảng Dữ liệu Không Bao Giờ Bị Cắt Chữ Ngang:**
   - Bảng luôn đặt trong vùng cuộn ngang mượt (`.bt-table-scroll { overflow-x: auto }`), tiêu đề cột `12px SemiBold` có `padding: 12px 16px` rõ ràng (không bao giờ dính chữ hai cột liền nhau), hàng dữ liệu có `hover` dịu và trạng thái chọn rõ.
6. **Quy tắc 6 — Trạng thái & Nhãn Ngữ nghĩa Đồng nhất (`Status Pill`):**
   - Mọi nhãn trạng thái trên Card, Table, Kanban và Admin đều dùng chung 5 cặp màu ngữ nghĩa đạt chuẩn AA (`Neutral`, `Info/InProgress`, `Success/Resolved`, `Warning/Waiting/Partial`, `Danger/Critical/Overdue`) kèm **chấm tròn 6px + chữ tiếng Việt rõ nghĩa**.
7. **Quy tắc 7 — Cuộn & Lớp phủ Chuẩn Xác (`Sticky Offset & Z-Index Scale`):**
   - `html` luôn có `scroll-padding-top: 92px` để thanh `#kt_header` (`75px`) không bao giờ che khuất tiêu đề khi chuyển trang hoặc nhảy neo.
   - Thang `z-index` khóa cứng: Sidebar Desktop `90` < Sticky Subbar `95` < `#kt_header` `105` < Slide-Over Inspector `115` < Mobile Drawer `120` < Modal Dialog / Command Palette `130`.
8. **Quy tắc 8 — Một Chức năng Duy nhất Một Widget Chuẩn (Zero Duplicate Controls & Widgets):**
   - Mỗi thông số cấu hình, chỉ số KPI hoặc phân hệ nghiệp vụ chỉ được có **duy nhất một điều khiển chuẩn trên màn hình và một trang quản trị gốc**.
   - **Cấm đặt hai biểu mẫu chồng nhau làm chung một việc:** Không bao giờ vẽ một thẻ "chọn nhanh model / vùng AWS / chế độ xác thực" nằm phía trên rồi bên dưới lại hiện thêm một biểu mẫu lặp lại chính các ô chọn model, vùng và khóa đó. Mọi danh mục mẫu chọn nhanh phải tích hợp thẳng vào chính ô `<select>` chuẩn của biểu mẫu (chỉ mở ô nhập tay khi chọn `"Tùy chỉnh..."`) và tự động ẩn các trường riêng của nhà cung cấp khác.
   - **Cấm gắn trùng một bảng điều khiển lên nhiều trang Admin hoặc lặp lại dải KPI/Readiness:** Kho API & Phiên Cookie thu thập chỉ đặt tại `/admin/collection`; cổng thanh toán SePay/VNPay chỉ đặt tại `/admin/plans`; bảng khôi phục thu thập chỉ hiển thị đúng ngữ cảnh tab `Khôi phục thu thập`; trang Tổng quan `/admin` phân tách rạch ròi nhóm KPI thương mại và nhóm KPI dữ liệu/AI không trùng số liệu.
9. **Quy tắc 9 — Thực thi & Hiển thị Kết quả Ngay Trên Cùng Trang (Inline Action-to-Result — Không Tách Trang Kết quả Rời):**
   - Mọi luồng thao tác nơi người dùng nhập phạm vi và bấm chạy (như **Phân tích** `/explore`, **Thu thập thủ công** `/collect`, **Chi tiết hội thoại** `#thread`) phải hiển thị tiến độ xử lý và toàn bộ kết quả đầu ra **ngay trực tiếp bên dưới trên chính màn hình đó**.
   - **Tuyệt đối không tách rời trang nhập liệu và trang kết quả** thành hai mục điều hướng riêng (`"Kết quả phân tích"` `/problems`, `"Kết quả thu thập"` `/collected`). Các đường dẫn cũ `/problems` và `/collected` chỉ giữ vai trò bí danh tương thích ngược (route alias) tự động mở về màn hình gốc `/explore` hoặc `/collect` kèm vùng kết quả nội tuyến.

---

## 3. Danh mục 12 Mẫu Widget Chuẩn (Canonical Widget Templates `BT-W01` → `BT-W12`)

Toàn bộ giao diện dự án được quy chuẩn về **12 mẫu Widget gốc**:

| Mã mẫu | Tên Widget Chuẩn | Cấu trúc & Quy tắc Hiển thị | Màn hình áp dụng |
|---|---|---|---|
| **`BT-W01`** | **App Shell & Contextual Page Header** | Header `#130061` (`75px`) + Sidebar nổi bo `22px` (`272px`) + `#kt_toolbar` 1 dòng (Tiêu đề + Breadcrumb bên trái, 2 nút CTA đúng ngữ cảnh trang bên phải) + Thanh 4 Bước Vàng + Footer chuẩn. | Toàn bộ **28/28 màn hình** (kể cả `/admin/*`). |
| **`BT-W02`** | **Executive KPI Stat Card** | Thẻ trắng bo `12px`, padding `18px 20px`: Icon nền dịu `38×38px` góc trên + Con số lớn `26px Bold tabular-nums` + Nhãn chính `13px SemiBold` + Phụ đề mẫu số/kỳ đo `12px`. | `/dashboard`, `/crm`, `/sources`, `/admin`, `/admin/operations`, `/admin/measurement`. |
| **`BT-W03`** | **Brand Project Entity Card** | Lưới tự động `repeat(auto-fill, minmax(360px, 1fr))` theo `user-profile/projects.html` & `apps/projects/list.html`: Header (`symbol-50px` + Badge loại hình + Pill trạng thái CRM), Body (Tiêu đề + `ki-verify` + Website + Mô tả + 2 ô `border-dashed` + Thanh tiến độ `4px` + `.symbol-group` 5 kênh), Footer 5 hành động (`Nhận diện`, `Cài tự động`, `Thu thập ngay`, `Xem vấn đề`, `Chỉnh sửa`). | `/brands` |
| **`BT-W04`** | **Composable Filter & Search Toolbar** | Thanh công cụ gọn trên 1 nền thẻ: Ô tìm kiếm có kính lúp cách chữ `38px` + các `Select` lọc cùng chiều cao `38px` + nút chuyển chế độ xem (`Bảng` / `Kanban`) + bộ đếm tổng bản ghi. | `/crm`, `/conversations`, `/collected`, `/sources`, `/admin/customers`, `/admin/orders`, `/admin/payments`. |
| **`BT-W05`** | **Enterprise DataGrid Table** | Header nền `#F8FAFC` (Dark `#232438`), chữ `12px` tách cột tối thiểu `16px`, dòng cao tối thiểu `52px`, không tràn/ép chữ, kèm thanh phân trang hiển thị rõ phạm vi. | `/crm`, `/dashboard`, `/sources`, `/pricing`, và toàn bộ bảng `/admin/*`. |
| **`BT-W06`** | **4-Stage Kanban Board** | 4 cột đồng đều (`Mới`, `Đang xử lý`, `Chờ phản hồi`, `Đã giải quyết`) nền `#F8FAFC` bo `12px`, thẻ vấn đề trắng nổi khối có mã tham chiếu, độ ưu tiên, hạn xử lý, tiến độ việc, kéo-thả mượt + đổi cột bằng bàn phím. | `/crm` (chế độ Kanban). |
| **`BT-W07`** | **Slide-Over / Split Record Inspector** | Trên màn hình `< 1560px`: Trượt nổi bên phải rộng `460px` có viền & bóng đổ tách lớp để **không làm hẹp bảng chính**; trên màn cực rộng `>= 1560px`: Chia cột `minmax(0, 1fr) 440px`. Tabs bên trong cuộn ngang gọn, không bao giờ cắt chữ `Hoạt động`. | `/crm` (Chi tiết vấn đề), `Notification Sheet`. |
| **`BT-W08`** | **Clean Form Composer & Sticky Launch Bar** | Bố cục 2 cột `minmax(0, 1fr) 300px` sạch thoáng: Khối nhập liệu chia mục bằng tiêu đề nhỏ + đường kẻ mảnh (không lồng hộp xám), thanh `Bắt đầu tìm kiếm` dính gọn bên dưới Header (`top: 87px`), nút chọn file tiếng Việt đồng bộ. | `/collect`, `/research` (Tab Theo dõi), `/sources` (Nhập URL/File), `/admin/plans`, `/admin/system-config`. |
| **`BT-W09`** | **Verbatim Conversation & Comment Card** | Header nguồn (Icon nền tảng chuẩn SVG + Tên kênh + Ngày đăng + Chỉ số tương tác dạng pill gọn), Tiêu đề bài rõ nét, cây bình luận phân nhánh bằng đường dẫn dọc `2px`, thanh tìm từ khóa trong bài rộng thoáng. | `/conversations`, `/threads/:id`, `/collected`. |
| **`BT-W10`** | **Evidence-Linked Insight Card** | Thẻ phát hiện nghiên cứu chia 4 khối rõ thị giác: (1) Vấn đề ghi nhận, (2) Khối trích dẫn gốc có vạch xanh bên trái + nút mở bình luận nguồn, (3) Phản chứng/giới hạn mẫu, (4) Giải pháp đề xuất & Bước kiểm chứng + CTA `Đưa vào xử lý vấn đề (CRM) →`. | `/problems`, `/research` (Tab Phát hiện), `/threads/:id` (Tab Phân tích). |
| **`BT-W11`** | **Analytical Chart & Calendar Card** | Header thẻ có tiêu đề + mẫu số/kỳ quan sát + nút hành động phụ; vùng biểu đồ ApexCharts/SVG/FullCalendar căn lề chuẩn, nhãn sự kiện lịch ngắn gọn có màu ngữ nghĩa, danh sách đối chiếu bên dưới dùng `minmax(0, 1fr)` chống cắt chữ. | `/dashboard`, `/admin` (Tổng quan quản trị). |
| **`BT-W12`** | **Honest State Panel (`Empty / Zero / Partial / Conflict 409`)** | Phân biệt rõ 4 trạng thái bằng icon + tiêu đề + hướng dẫn hành động tiếp theo: `Chưa có dữ liệu` (kèm CTA bắt đầu), `0 kết quả khớp bộ lọc`, `Thu thập một phần (Partial)` (nêu số đã lưu/nguồn báo), và `Xung đột phiên bản 409` (giữ nguyên bản nháp). | Toàn bộ các màn hình có tải dữ liệu và lưu biểu mẫu. |

---

## 5. Hệ thống hóa Component & Widget Metronic 8 HTML Docs (`preview.keenthemes.com/html/metronic/docs`)

Dựa trên tài liệu gốc Metronic 8 HTML Docs và thư mục mẫu `template-dashboard/demo10/dist`, các component sinh động được chuẩn hóa thành 10 nhóm phần tử tái sử dụng xuyên suốt toàn bộ dự án:

| Mã phần tử | Component gốc Metronic 8 Docs | Cấu trúc class / DOM chuẩn | Màn hình áp dụng trong BrandTracker |
|---|---|---|---|
| **`BT-M01`** | **Account Overview Navbar & Profile Details** (`account/overview.html`) | Avatar `symbol-100px symbol-lg-125px` kèm chấm xanh online + 3 ô thống kê `border-dashed` + thanh tiến độ hạn mức + `nav-line-tabs-2x` + bảng `kt_profile_details_view` | `/account` (khi đã đăng nhập) |
| **`BT-M02`** | **Multi-Perspective Dashboard Tabs** (`nav-line-tabs nav-line-tabs-2x`) | Thanh chuyển góc nhìn gạch chân 2px kèm `ki-duotone` | `/dashboard` (4 góc nhìn), `/account` (5 phân mục) |
| **`BT-M03`** | **Projects Executive KPI Suite** (`dashboards/projects.html`) | `Card Widget 16` (`#080655` tiến độ xử lý) + `Card Widget 7` (`.symbol-group.symbol-hover`) + `Card Widget 17` (Donut Ring hành động) + `List Widget 25` (`separator-dashed` Highlights) + `Timeline Widget 3` (7 nút chọn ngày tròn `rounded-pill`) | `/dashboard` (Tab Điều hành & Tab Dự án CRM) |
| **`BT-M04`** | **Website Analytics / Research Suite** (`dashboards/website-analytics.html`) | `Chart Widget 27` (cấu trúc kho bằng chứng) + `Chart Widget 28` (biểu đồ miền thu thập & báo cáo theo ngày) + `List Widget 9` (tỷ trọng phản hồi theo mạng xã hội) + Dải KPI nghiên cứu | `/dashboard` (Tab Nghiên cứu & Bằng chứng) & `/research` |
| **`BT-M05`** | **Marketing & Social Channels Suite** (`dashboards/marketing.html` & `social.html`) | Lưới 5 thẻ `Social Card Widget 2` (`YouTube`, `Facebook`, `TikTok`, `Threads`, `Reddit`) + `Card Widget 1` (`#4318a3` chiến dịch theo dõi tự động) + `List Widget 1 & 2` + `Chart Widget 1` (Bài đăng vs Bình luận) | `/dashboard` (Tab Đa kênh & Truyền thông) |
| **`BT-M06`** | **Dashed Notice Banner** (`Alerts & Notices`) | `.notice.d-flex.bg-light-*.rounded.border-*.border.border-dashed.p-5` kèm `ki-duotone fs-2tx` | `/explore`, `/conversations`, `/graph`, `/account`, `/crm` |
| **`BT-M07`** | **Dashed Metric & Delivery Cards** (`Borders & Cards`) | `.border.border-dashed.rounded` kết hợp `symbol-40px` và `badge-light-*` | `/brands`, `/conversations`, `/collected`, `/research`, `/account` (Đơn hàng) |
| **`BT-M08`** | **Engage Illustration Card** (`Engage Widget 1`) | Minh họa `assets/media/svg/illustrations/easy/1.svg` & `2.svg` kèm cặp nút hành động chính/phụ | `/account`, `/dashboard`, `/conversations` (trạng thái rỗng) |
| **`BT-M09`** | **Hover-Elevate Interactive Card** (`Cards & Hover Effects`) | `.bt-hover-elevate` nâng nhẹ `-2px` và viền sáng khi di chuột, giữ nguyên độ tương phản chuẩn WCAG AA | Thẻ thương hiệu `/brands`, thẻ hội thoại `/conversations`, thẻ kênh `/dashboard` |
| **`BT-M10`** | **Public Landing, Corporate Auth & Table Pricing** (`landing.html`, `corporate/*.html`, `pricing/table.html`) | Full-bleed Landing có sóng SVG & Octagon; Corporate Auth 50/50 có Password Meter 4 vạch; Table Pricing `#kt_pricing` có cột xanh nổi bật | `/`, `/landing`, `/sign-in`, `/sign-up`, `/pricing` |
| **`BT-M11`** | **Brand Portfolio & Project Setup Suite** (`pages/user-profile/projects.html` & `apps/projects/*`) | Portfolio Navbar + Dải 3 thẻ `list.html` + Thẻ thương hiệu `border-hover-primary` trên `/brands`; Hộp thoại `#brand-identity-dialog` chuẩn `project.html` (Navbar 3 ô `border-dashed` + Vòng Donut mức độ sẵn sàng + Thẻ mẫu `files.html` + Cấu hình `settings.html` + Thẻ truy vấn `targets.html` + Dòng thời gian `activity.html`) | `/brands` & Hộp thoại Thiết lập Nhận diện Thương hiệu |

---

## 6. Chuẩn hóa Tái sử dụng Widget Gốc có Icon/Minh họa, Phân cấp Tiêu đề & Tương phản Nền 3 Lớp

> [!IMPORTANT]
> **Quy tắc 0 — Bắt buộc Tra cứu & Tái sử dụng Mẫu Metronic / Twenty có sẵn trước mọi tác vụ UI (Không tự chế khung thuần chữ kiểu AI):**
> Trước khi thêm hoặc chỉnh sửa bất kỳ thành phần nào trên giao diện, bắt buộc tra cứu kho mẫu có sẵn tại `template-dashboard/demo10/dist/*`, danh mục 175 widget `tools/design/metronic/widgets.json` (`M001..M175`), `frontend/admin/metronic/*` và mẫu Twenty CRM (`docs/design/brandtracker-crm-design-research-2026-11-07.vi.md`). Mọi widget, tiêu đề thẻ, ô KPI và trạng thái rỗng phải gắn kèm điểm neo thị giác lấy từ bộ tài nguyên gốc của template: khối `.symbol.symbol-35px`/`.symbol-40px` + `.symbol-label.bg-light-*` + `ki-duotone`, biểu tượng nền tảng `/assets/media/svg/social-logos/*.svg` hoặc tranh minh họa `/assets/media/svg/illustrations/easy/*.svg` (`1.svg`..`9.svg` kèm bản `-dark.svg`), tuyệt đối không dựng các hộp chỉ có chữ đơn điệu.

Nhằm khắc phục triệt để tình trạng thẻ trắng chìm vào nền trắng (*white-on-white washout*) và tiêu đề widget nhỏ/mờ nhạt hơn nhãn trường nhập liệu, toàn bộ giao diện áp dụng bộ quy tắc chốt dưới đây (tích hợp trong skill `.agents/skills/apple-enterprise-design/SKILL.md` và `AGENTS.md`):

### 6.1. Tách lớp Bề mặt 3 Tầng (3-Layer Tonal Surface Hierarchy)
- **Tầng 0 — App Canvas (`--bt-d10-canvas`):** Xám lạnh dịu `#F4F6FA` (Dark `#12131D`) giúp làm nổi bật toàn bộ thẻ chức năng mà không cần bóng đổ dày.
- **Tầng 1 — Functional Widget Surface (`--bt-d10-surface`):** Trắng tinh `#FFFFFF` (Dark `#1B1D2B`), viền mảnh sắc nét `1px solid #DCE3EE` (Dark `#2C3047`), bo góc `12px`.
- **Tầng 1H — Tinted Widget Header (`--bt-d10-card-head`):** Dải đầu thẻ `#F8FAFD` (Dark `#212436`) kèm đường phân cách `1px solid` bên dưới giúp định hình rõ ranh giới từng widget như AWS Cloudscape / Azure Portal.
- **Tầng 2 — Inner Subtle Well (`--bt-d10-subtle`):** `#F6F8FC` (Dark `#151724`) hoặc đường kẻ đứt `1px dashed` cho các cụm con bên trong thẻ (tuyệt đối không lồng 3–4 tầng khung viền).

### 6.2. Thang Chữ Quang học 5 Tầng (5-Tier Optical Typography)
1. **Tầng 1 — Tiêu đề Màn hình (`H1` duy nhất tại `#kt_toolbar` / Admin Header):** `24px` ExtraBold (`800`), `letter-spacing: -0.022em`, `line-height: 1.22`, màu `#071437` / `#F8FAFC`.
2. **Tầng 2 — Tiêu đề Vùng Chức năng Chính & Phân khu Lớn (`H2`):** `17px–18px` ExtraBold (`800`), `letter-spacing: -0.016em`, đi kèm thanh nhấn dọc `4px` màu xanh chính hoặc biểu tượng `.symbol` chuẩn Metronic.
3. **Tầng 3 — Tiêu đề Widget / Card Chức năng (`H2`/`H3`):** `15.5px–16px` Bold (`700`), `letter-spacing: -0.014em`, đặt trên dải `Card Header` có thanh nhấn dọc `3.5px` bên trái (khi không có `.symbol` icon) và nút tiện ích/bộ đếm bên phải. **Bất biến:** Tiêu đề widget luôn lớn hơn và đậm hơn mọi nhãn input bên trong.
4. **Tầng 4 — Tiêu đề Nhóm con (`13.5px–14px` SemiBold) & Nhãn Từ khóa Trường nhập (`12.5px–13px` SemiBold `#1E293B` / `#E2E8F0`):** Ngắn gọn 1–3 từ (`Thương hiệu`, `Vấn đề`, `Chu kỳ`, `Nguồn`).
5. **Tầng 5 — Nội dung (`13.5px–14px` Regular), Metadata / Cột Bảng (`12px` Medium/Bold `#475569` / `#B4BCD0`, tương phản WCAG AA `>= 4.5:1`) & Chỉ số KPI (`20px–28px` ExtraBold `tabular-nums`).**

### 6.3. Phân cấp 3 Hạng Widget & Quy tắc Popover Gốc Chọn lọc
- **Hạng A — Vùng Chức năng Chính (1 vùng/trang):** Nền xanh chuyển sắc nhẹ (`#EAF3FF → #FFFFFF` / Dark `#162B4D → #1B1D2B`), viền `2px solid #2563EB` (`#3B82F6` Dark), tiêu đề `17px` ExtraBold và nút CTA chính nổi bật — **không bao giờ gắn nhãn tự xưng `"VÙNG CHÍNH"` / `"CHỨC NĂNG CHÍNH"`**.
- **Hạng B — Widget Nghiệp vụ & Phân tích:** Nền trắng trên Canvas `#F4F6FA`, dải Header phân tách rõ kèm vạch nhấn dọc `3.5px`, vùng cuộn nội bộ có trần chiều cao (`max-height` + `overflow-y: auto`) để trang nằm gọn trong `1440×1000`.
- **Hạng C — Thanh Điều hướng Ngữ cảnh & Popover Kỹ thuật Chọn lọc:** Thanh `#workspace-context-nav` nổi bật tab đang mở bằng nền xanh đặc chữ trắng đậm; công cụ phụ đặt trong `<dialog>` modal; chỉ gắn icon gốc `ki-duotone ki-information-5 text-gray-500 fs-6` + `data-bs-toggle="popover"` của Metronic cho các trường thật sự mang tính kỹ thuật, hạn mức hoặc quy tắc định dạng file.



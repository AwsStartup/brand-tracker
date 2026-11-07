# UI05 — đồng bộ mọi màn hình và motion theo công việc

Ngày 07/11/2026, baseline `348cd47`. Người dùng yêu cầu tiếp tục nâng cấp toàn diện UI, đặc biệt các trang cũ và animation tìm kiếm/xử lý. Giữ BrandTracker native và5 phân hệ; triển khai theo [10 task giao Gemini](../design/brandtracker-gemini-ui-batch-05.vi.md), Codex sở hữu integration/QC.

## Phát hiện và hướng thiết kế

[Baseline đo trước sửa](../design/brandtracker-ui5-baseline.vi.md):114 trạng thái15 route/admin subtabs/guest ×3 width ×2 theme,197 mẫu chữ thiếu contrast; không runtime error hoặc page overflow trong fixture. Đây không phải precision/recall hoặc dữ liệu doanh nghiệp thật. Trang audiences còn tên/copy nghiên cứu chung, utilities/pricing/admin còn header marketing/spacing/màu cũ; processing studio có motion nhưng chưa cùng ngôn ngữ CRM.

Thiết kế: một workspace đọc phản hồi và bằng chứng, với header/toolbar/row/panel nhất quán; màu nhấn xanh BrandTracker cho hành động chính, phần dữ liệu yên tĩnh. Không thêm dashboard/KPI giả hoặc menu mới. Desktop dùng full content width hữu ích, compact xếp1 cột, table/graph có scrolling riêng khi cần.

Áp dụng [Twenty scoped theming](https://docs.twenty.com/ui/theming), [semantic tokens](https://docs.twenty.com/ui/tokens) và design reference từ tag `twenty/v2.56.1`, commit `60b63bd116c1441ab77d1b14c4f81e8dfe75fe47`: compact CRM, states rõ, visible labels, minmax(0,1fr), hạn chế card lồng nhau. Chỉ tự viết HTML/CSS/JS dùng `--bt-*`; không đưa React/Twenty core vào repo.

Apple Design áp dụng foundations cho web, không mô phỏng chrome/native controls: `motion.md › Providing feedback` — “Aim for brevity and precision in feedback animations”; `loading.md › Best practices` — “Show something as soon as possible”; `progress-indicators.md › Best practices` yêu cầu báo tiến độ chính xác. Đã đọc accessibility/layout/typography/color/designing-for-macos/cross-platform, motion/loading/progress, lists-and-tables và dark-mode. Animation 180–220ms để định hướng, indeterminate khi không biết tổng thời gian; reduced motion giữ text và trạng thái đầy đủ. Không fake percentage/stage/ETA hoặc “AI đang suy nghĩ”.

## Phạm vi mọi màn hình

| Route / nhóm | Công việc |
|---|---|
| brands / crm | Giữ module CRM/identity đã QC; kiểm tra không bị CSS mới lan vào |
| explore / collect | Cùng form cũ theo mode, field/control/panel nhất quán, CTA đúng hành động |
| problems / collected | Results/processing/evidence giữ workflow riêng, trạng thái tải/lỗi/partial/terminal rõ |
| conversations | Search/filter/list/pager compact; skeleton/indicator theo request thật |
| thread | Header/metadata/comment/analysis panel đồng bộ; loader khi mở dữ liệu thật |
| research | Topic rail/table/tabs/history/dialog theo token, không đổi monitor dữ liệu |
| graph | Toolbars/docked inspector cùng surfaces; giữ canvas/fullscreen/layout engine |
| sources | Crawl/schedule/import/jobs/URL forms, thao tác quản trị hiện hữu giữ nguyên |
| audiences | Nhóm nguồn lọc thư viện, form/catalog/list đồng bộ, tên và copy đúng mục đích |
| account | Signed-in/guest/auth/forms/subscription/email/orders cùng component system |
| pricing | Gói/hạn mức/proposals/FAQ/checkout nhất quán; checkout state do backend giữ |
| admin | Customers/plans/orders/payments/audit và analytics/provider/recovery/mail panels |

## Thực hiện và gate

1. Gemini tạo4 file scoped surfaces/utilities/motion; làm đủ10 task trước bàn giao. Không chạm file integration/backend/tests hoặc secrets; không Save All buffer cũ.
2. Codex nối assets, mount loader, handler search/reader, copy static còn lệch phạm vi; giữ ID, permission/CSRF, caching/revision, source/AI call semantics. Không thêm API/polling từ motion module.
3. QC một lô:114 trạng thái hoặc hơn, light/dark390/768/1440, long/empty/error/loading, keyboard/focus,44px mobile controls, computed contrast và overflow. Kiểm tra stale responses/route/actor, reduced-motion/visibility/cleanup và no-write audit.
4. Chạy các browser suites chức năng cũ bị ảnh hưởng,18 JS tests, SQL CRM/identity nếu styles chạm các flow đó; publish/Docker/asset parity. Không chạy nguồn ngoài hoặc AI chỉ để QC animation.
5. detect_changes trước commit, commits theo phần, push main sau QC. Báo phần chưa có backend tách khỏi phần UI đã làm; KW-07 không được coi hoàn tất vì nâng cấp trình bày.

## Trạng thái

Đã triển khai và nghiệm thu UI05. [Báo cáo QC](../architecture/brandtracker-enterprise-ui5-qc-2026-11-07.vi.md):132 trạng thái,42 tổ hợp navigation, motion lifecycle,18 browser regression modules, SQL CRM/identity,18 JS unit tests và90 publish/HTTP assets đạt. KW07 vẫn là lô backend riêng chưa triển khai trong đợt UI.

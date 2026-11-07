# UI05 — nghiệm thu đồng bộ màn hình và animation

Ngày07/11/2026. Baseline `348cd47`. [Plan](../plans/2026-11-07-enterprise-ui-motion.vi.md), [10 task Gemini](../design/brandtracker-gemini-ui-batch-05.vi.md), [repair01](../design/brandtracker-ui5-repair-01.vi.md).

## Phạm vi và thiết kế

Giữ5 phân hệ và15 logical routes; không thêm màn hình/store/API. Ba stylesheet mới đồng bộ legacy pages, tiện ích account/pricing/admin và ProcessingStudio hiện hữu. Scope theo page/component, dùng semantic `--bt-*`, giữ hidden, graph renderer/fullscreen và CRM/identity độc lập. Chọn lọc compact CRM, rõ hierarchy/toolbar/form/list của Twenty và foundations/motion/accessibility của Apple cho web; không copy Twenty core hoặc đổi framework.

`workspace-motion.js` cung cấp begin/finish/dispose/reveal. Search và mở hội thoại lấy loading state từ request hiện hữu. Không thêm fetch/polling/AI/source call, phần trăm/ETA/stage giả. ProcessingStudio vẫn dùng stage/source/count từ backend và giữ luồng cancel/partial/cache hiện hữu. Các copy utility và nhóm nguồn phản ánh cấu hình dữ liệu thương hiệu hiện có.

Gemini3.8 Flash High trong Antigravity triển khai4 file mới theo10 task và các lô sửa; Codex kiểm soát integration, delayed fixtures, regression, publish và QC độc lập. Không gửi credential hoặc dữ liệu khách hàng vào brief.

## Kết quả

| Gate | Kết quả |
|---|---|
| Surface browser |132 trạng thái đạt:114 route/admin/guest và18 ProcessingStudio running/cache/failed;390/768/1440, light/dark.0 mẫu chữ dưới ngưỡng,0 font dưới11px trong mẫu,0 page overflow,0 runtime error và0 write request |
| Navigation |42 tổ hợp responsive/theme;5 phân hệ, guard quyền, Enter/requestSubmit đúng luồng, output riêng, back/forward; placeholder phân tích được khôi phục sau collection, giữ nguyên tiêu đề câu hỏi thật |
| Motion |Delayed search/reader, phản hồi cũ đến muộn, thay query, route/actor/logout, empty/error, finish→begin, XSS plain text, dispose lặp; reduced-motion/offscreen pause và resume, finite reveal cleanup đều đạt |
| Hồi quy |18 bộ đạt: conversations, thread-detail/synthesis, live-research, native-three, research-answer, topic-studio, graph-workspace, source-collection, crawl-url-import, commercial, business-notifications, studio-analytics, provider-calls, data-recovery, processing-studio/analysis và brandtracker |
| SQL CRM |Luồng hoàn chỉnh trong DB tạm:1 brand,2 case,1 action,1 evidence,9 activity; retry/draft recovery/persisted timeline/responsive/contrast đạt |
| SQL identity |3 profile,5 version;24 tổ hợp tab/theme/viewport,409/lost-ACK/actor/brand/draft/query races đạt. Hai DB test đã được harness xóa |
| JS / package |18 unit tests đạt; Release publish0 warning/error;90 assets khớp source/publish/HTTP, đủ assemblies/notices và không có appsettings.Local.json |
| Local runtime |Docker API + SQL healthy, live/ready200; đã xem lại trang nhóm nguồn trực tiếp trong Chrome |
| CI |Thêm job browser-ui dùng Chromium pin trong lockfile, fixtures độc lập; build package bắt buộc4 assets mới. Kết quả CI từ xa phải kiểm tra theo run của commit push |

Các lỗi đã sửa qua QC:197 mẫu contrast baseline; metadata10px;44px mobile targets; terminal session bị trùng; actor logout; pause/resume và reveal không được dọn; tiêu đề collection giữ nhầm trong analysis. CSS panel/header mới từng làm canvas đồ thị tràn viewport: đã scope lại, bỏ viền lồng và thu gọn padding của nhóm nút trên mobile, vẫn giữ vùng bấm44px. Test gốc của graph giữ nguyên, đạt cả canvas height, docked inspector, drawers/fullscreen và mobile sheet.

Một test cũ dùng msedge cố định không chạy trên máy này:10 launcher chuyển sang bundled Chromium với channel tùy chọn. Test biểu đồ cũ đợi mã màu trước design system; đã đổi sang đối chiếu semantic token thực tế và vẫn kiểm tra chart đổi theme. Fixture motion phải khôi phục actor sau logout trước thử resume; không bỏ guard của sản phẩm để làm test đạt.

Không đổi C#/SQL schema; toàn bộ725 .NET tests ở lô KW06 là baseline trước UI05, không coi là lần chạy mới trong lô này. SQL CRM/identity và Release build đã được chạy lại cho integration UI.

Bằng chứng local tạo lại qua các lệnh test: `artifacts/ui-check/enterprise-pages/verdict.json`, `workspace-motion/verdict.json`, `ui5-regressions.json`, `ui5-release-parity.json`; ảnh desktop/mobile tại cùng thư mục và `artifacts/graph-workspace-ui/`. Artifacts không commit. Ví dụ [nhóm nguồn](../../artifacts/ui-check/enterprise-pages/audiences-1440-light.png), [motion mobile](../../artifacts/ui-check/workspace-motion/search-working-mobile-dark.png), [đồ thị mobile](../../artifacts/graph-workspace-ui/mobile.png).

## Phương pháp và giới hạn

Baseline114 trạng thái:15 route×3 width(390/768/1440)×2 theme,20 admin subtab states và4 guest account states. Có197 mẫu chữ dưới ngưỡng WCAG AA, không page overflow hoặc runtime error trong fixture. Đây là số mẫu lặp theo trạng thái, không197 lỗi DOM độc lập. Đo computed foreground/background alpha-composited, normal text≥4.5 và large text≥3; không thay thế audit accessibility toàn diện.

Bộ surface dùng API fixture ghi rõ MÔ PHỎNG, real renderers, không gửi write request hoặc gọi nguồn/AI. Mobile target gate áp dụng controls/summary/CTA; link website nội tuyến trong thẻ CRM được kiểm tra bằng suite CRM riêng. Bộ motion chặn có kiểm soát request để kiểm tra stale results, route/actor, empty/error, reduced-motion và cleanup. Không suy diễn độ chính xác keyword/recall từ UI.

Không thay đổi schema/permission/CSRF/billing quota hoặc triển khai KW07 multiquery/dedupe. Không tuyên bố đã crawl mọi nền tảng; khả năng thu thập vẫn theo connector/backend hiện hữu. SQL test dùng database tạm riêng, không đưa dữ liệu thử vào DB sản phẩm.

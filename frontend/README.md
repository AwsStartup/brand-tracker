# Frontend BrandTracker

React là điểm vào giao diện web. Shell dùng banner xanh và sidebar bo góc của Demo 10 theo mẫu giao diện BrandTracker đã chọn. Card, Button, Sheet, Table và Kanban dùng component trong gói Metronic Tailwind React 9.5.0 tại `admin/metronic`. Kanban tải giai đoạn từ CRM. Ngăn thông báo đọc lịch sử email của tài khoản đang đăng nhập. Admin tải bundle Metronic của khu vực quản trị khi được cấp quyền.

ASP.NET phục vụ frontend cùng origin với `/api`. Shell, widget và các màn React nằm trong `admin/src`. Controller nghiệp vụ của từng tính năng nằm trong `public/`. Build sinh `public/admin/workspace.js`, `workspace.css`, `admin.js` và manifest hash. Docker dùng cùng build.

```sh
npm --prefix frontend/admin ci
npm --prefix frontend/admin run check
npm --prefix frontend/admin run build
```

```bash
cd frontend
npm test
npm run test:browser
```

Browser smoke cần `npm ci` và `npx playwright install chromium` trong `tools/native-search`. Test BrandTracker tự phục vụ UI với API mô phỏng, không cần SQL hoặc AI. Các browser script khác thường dùng server tại cổng 5188 và chặn API bằng fixture.

Bản thiết kế cũ nằm trong [docs/archive/designs](../docs/archive/designs), tách khỏi giao diện chạy thực tế.

## Giao diện doanh nghiệp

`workspace.css` biên dịch token và tiện ích Metronic. `metronic-workspace.css` bố trí shell và định phạm vi cho cầu nối CSS. Các stylesheet nghiệp vụ hiện hành áp dụng cho tracker, graph và các panel bằng chứng vẫn do controller tương ứng render. Giữ `[hidden]`, focus và các biến màu đọc bằng chứng khi chuyển từng panel sang component Metronic.

Gemini triển khai theo lô, Codex review/QC và tích hợp. [Báo cáo nghiệm thu UI](../docs/architecture/brandtracker-gemini-ui-qc-2026-11-07.vi.md) ghi rõ tests, ảnh và giới hạn.

`crm-workspace.js/css` cung cấp `#brands` cho danh bạ thương hiệu và `#crm` cho bảng/board vấn đề và panel hành động/bằng chứng/hoạt động. Module nghe sự kiện `brandtracker:page`, dùng API/CSRF hiện hữu, lưu dữ liệu qua SQL; localStorage chỉ giữ lựa chọn hiển thị. Hợp đồng ở [CRM v1](../docs/architecture/brandtracker-crm-api.v1.md).

```bash
npm --prefix frontend run test:crm
```

Chạy lệnh từ root repo sau khi `./scripts/dev.sh up`. Bộ kiểm tra tạo API tại cổng5189 và database SQL dùng riêng, ghi/đọc qua browser, rồi xóa database test. Không tạo hồ sơ thử trong database BrandTracker đang dùng. Cần SDK.NET10 và Playwright đã cài như hướng dẫn local.

## Điều hướng theo công việc

`workspace-routes.js` là hợp đồng route duy nhất, nạp trước `ui.js`. `showPage` giữ `activePage` vật lý cho module cũ, đồng thời đặt `body.dataset.workspaceRoute/Section/Mode` sau khi kiểm tra quyền. `workspace-navigation.js/css` dùng metadata này cho context links, headings và shared form. Không thêm bản sao form/store để tạo màn hình mới. Các route hash cũ vẫn hoạt động; `#collect` và `#collected` tách collection khỏi corpus analysis.

Xem [ma trận UI và plan keyword](../docs/plans/2026-11-07-ui-consolidation-brand-keywords.vi.md). Kiểm tra navigation không gọi nguồn hoặc AI: `node frontend/tests/workspace-navigation-ui.cjs` từ root repo.

## Hồ sơ nhận diện thương hiệu

`brand-identity.js/css` cung cấp dialog duy nhất mở bằng **Nhận diện** trên thẻ thương hiệu; không thêm route/menu hoặc brand store. Bốn tab Hồ sơ/Kiểm tra/Truy vấn/Lịch sử dùng [API identity v1](../docs/architecture/brandtracker-brand-identity-api.v1.md). Nháp chỉ giữ trong bộ nhớ; đổi tài khoản xóa trạng thái riêng. Mẫu tham khảo chỉ ở `brand-identity-seeds.json`, áp dụng vào nháp với aliases Candidate/profile Draft, không tự ghi SQL. Preview không gọi AI/nguồn; API live hỗ trợ snapshot opt-in của profile Approved, còn form/lịch theo dõi vẫn dùng Focus/query.

```bash
npm --prefix frontend run test:identity
```

Dùng cùng harness SQL/API tạm ở cổng5189 như CRM, kiểm tra ba mẫu, retry mất ACK,409, validation, stale actor/brand/draft/sample/query responses và24 tổ hợp tab/theme/viewport. [QC identity](../docs/architecture/brandtracker-brand-identity-qc-2026-11-07.vi.md) ghi bằng chứng và giới hạn.

## Đồng bộ legacy surfaces và motion

Sau brand-identity.css, nạp enterprise-pages.css, enterprise-utilities.css và workspace-motion.css. Chúng scope vào page/component, không đổi root tokens hoặc CRM/identity. workspace-motion.js nạp defer cuối, cung cấp BrandTrackerMotion.begin/reveal/disposeAll; app.search/openThread sở hữu loading theo request thật. ProcessingStudio giữ stage/counters/cancel từ backend, stylesheet mới chỉ đổi trình bày. Không thêm polling hoặc tiến độ ước lượng.

```bash
npm --prefix frontend run test:surfaces
npm --prefix frontend run test:motion
```

Hai bộ dùng static assets và API fixture mô phỏng, không cần nguồn/AI/SQL. Surface kiểm tra15 routes, admin tabs, guest forms, contrast, mobile targets và overflow; motion kiểm tra delayed responses, terminal replacement, route/actor, reduced-motion/resume và cleanup. Các browser regression cũ dùng Chromium đi kèm; có thể đặt BRANDTRACKER_TEST_BROWSER_CHANNEL khi muốn dùng browser channel khác. [QC UI05](../docs/architecture/brandtracker-enterprise-ui5-qc-2026-11-07.vi.md) chứa kết quả và giới hạn.

## Theo dõi thương hiệu

`topic-studio.js` dựng trang `#research`, tìm chủ đề trong danh sách đã tải và chọn kết quả có thể mở. `monitor-workspace.css` nạp cuối để đồng bộ cột chủ đề, nội dung, sáu tab và các hộp thoại. Styles scope vào trang research hoặc lớp monitor-dialog. Loading dùng BrandTrackerMotion theo request đọc dữ liệu.

```bash
npm --prefix frontend run test:monitor
```

Bộ kiểm tra dùng dữ liệu mô phỏng và kiểm tra tìm tiếng Việt, chọn kết quả, tab, hộp thoại, phản hồi đến muộn, thử lại và chuyển tài khoản. Kết quả nghiệm thu được ghi trong [QC UI06](../docs/architecture/brandtracker-monitor-ui6-qc-2026-11-07.vi.md).

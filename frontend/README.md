# Frontend BrandTracker

`public/` là toàn bộ HTML, CSS, JavaScript và asset được phục vụ trực tiếp. `tests/` chứa unit test JavaScript và các script kiểm tra browser. `package.json` chỉ cung cấp lệnh test; giao diện hiện không cần bundler hay server Node riêng.

ASP.NET phục vụ frontend tại cùng origin với `/api`, giữ cookie/CSRF đơn giản. Khi phát triển trên host, API đọc asset trực tiếp tại `frontend/public`; khi publish hoặc build Docker, project API copy chúng vào `wwwroot`. Chỉnh sửa giao diện tại `public/`, không chỉnh output `bin`, `obj` hoặc `artifacts`.

```bash
cd frontend
npm test
npm run test:browser
```

Browser smoke cần `npm ci` và `npx playwright install chromium` trong `tools/native-search`. Test BrandTracker tự phục vụ UI với API mô phỏng, không cần SQL hoặc AI. Các browser script khác thường dùng server tại cổng 5188 và chặn API bằng fixture.

Bản thiết kế cũ nằm trong [docs/archive/designs](../docs/archive/designs), tách khỏi giao diện chạy thực tế.

## Giao diện doanh nghiệp

Bốn stylesheet `enterprise-tokens`, `enterprise-shell`, `enterprise-workspace`, `enterprise-evidence` được nạp theo đúng thứ tự này, trước `crm-workspace.css`, `workspace-navigation.css` và `brand-identity.css` trong `index.html`. Chúng thống nhất light/dark, navigation, tracker và bằng chứng trên DOM/JS hiện hữu. Chỉnh semantic tokens trước khi thêm override; giữ `[hidden]`, focus và các biến màu riêng của graph. Không sao chép Twenty core/frontend vào đây; tích hợp SDK/app là phase riêng trong [kế hoạch CRM/AWS](../docs/plans/2026-11-07-gitnexus-plan-twenty-crm-aws-integration.md).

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

`brand-identity.js/css` cung cấp dialog duy nhất mở bằng **Nhận diện** trên thẻ thương hiệu; không thêm route/menu hoặc brand store. Bốn tab Hồ sơ/Kiểm tra/Truy vấn/Lịch sử dùng [API identity v1](../docs/architecture/brandtracker-brand-identity-api.v1.md). Nháp chỉ giữ trong bộ nhớ; đổi tài khoản xóa trạng thái riêng. Mẫu tham khảo chỉ ở `brand-identity-seeds.json`, áp dụng vào nháp với aliases Candidate/profile Draft, không tự ghi SQL. Preview không gọi AI/nguồn; lượt thu thập chưa dùng profile.

```bash
npm --prefix frontend run test:identity
```

Dùng cùng harness SQL/API tạm ở cổng5189 như CRM, kiểm tra ba mẫu, retry mất ACK,409, validation, stale actor/brand/draft/sample/query responses và24 tổ hợp tab/theme/viewport. [QC identity](../docs/architecture/brandtracker-brand-identity-qc-2026-11-07.vi.md) ghi bằng chứng và giới hạn.

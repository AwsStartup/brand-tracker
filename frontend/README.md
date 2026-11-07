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

Bốn stylesheet `enterprise-tokens`, `enterprise-shell`, `enterprise-workspace`, `enterprise-evidence` được nạp cuối `index.html`, theo đúng thứ tự này. Chúng thống nhất light/dark, navigation, tracker và bằng chứng trên DOM/JS hiện hữu. Chỉnh semantic tokens trước khi thêm override; giữ `[hidden]`, focus và các biến màu riêng của graph. Không sao chép Twenty core/frontend vào đây; tích hợp SDK/app là phase riêng trong [kế hoạch CRM/AWS](../docs/plans/2026-11-07-gitnexus-plan-twenty-crm-aws-integration.md).

Gemini triển khai theo lô, Codex review/QC và tích hợp. [Báo cáo nghiệm thu UI](../docs/architecture/brandtracker-gemini-ui-qc-2026-11-07.vi.md) ghi rõ tests, ảnh và giới hạn.

`crm-workspace.js/css` cung cấp route `#crm`: brand directory, bảng/board vấn đề và panel hành động/bằng chứng/hoạt động. Module nghe sự kiện `brandtracker:page`, dùng API/CSRF hiện hữu, lưu dữ liệu qua SQL; localStorage chỉ giữ lựa chọn hiển thị. Hợp đồng ở [CRM v1](../docs/architecture/brandtracker-crm-api.v1.md).

```bash
npm --prefix frontend run test:crm
```

Chạy lệnh từ root repo sau khi `./scripts/dev.sh up`. Bộ kiểm tra tạo API tại cổng5189 và database SQL dùng riêng, ghi/đọc qua browser, rồi xóa database test. Không tạo hồ sơ thử trong database BrandTracker đang dùng. Cần SDK.NET10 và Playwright đã cài như hướng dẫn local.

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

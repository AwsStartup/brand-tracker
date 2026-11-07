# Gemini UI batch 01 — BrandTracker enterprise evidence workspace

Owner triển khai: Gemini 3.8 Flash High trong Antigravity. Owner review/QC/integration: Codex.
Trạng thái ban đầu: giao trọn lô 7 task rồi QC cả lô. Không commit hoặc reset working tree.

## Mục tiêu

Nâng frontend hiện hữu thành không gian làm việc doanh nghiệp gọn, dễ đọc, thống nhất, lấy cảm hứng từ Twenty. Đây là web application bằng vanilla JS/CSS, không phải native macOS. Học pattern sidebar, toolbar, list/table, inspector; KHÔNG copy source AGPL twenty-front. Giữ BrandTracker, tiếng Việt và hành trình thương hiệu → vấn đề → bằng chứng → giải pháp đề xuất.

Thiết kế: typography Inter/Geist sẵn có; body14px/line1.5, utility12–13px; neutral surface trắng/xám, text rõ, accent xanh BrandTracker tiết chế, thin borders và radius6–8px. Ưu tiên công việc/bằng chứng, bỏ gradient/shadow/decorative card quá tải. Desktop sidebar khoảng224px và toolbar52px; compact dùng drawer hiện tại. Signature: trích dẫn/bằng chứng và nguồn luôn rõ hơn phần trang trí.

## File boundary bắt buộc

Chỉ tạo/sửa 4 file CSS mới:
- frontend/public/enterprise-tokens.css
- frontend/public/enterprise-shell.css
- frontend/public/enterprise-workspace.css
- frontend/public/enterprise-evidence.css

Chỉ sửa frontend/public/index.html để thêm 4 stylesheet theo thứ tự trên ở CUỐI head. Không thay DOM ids/classes/data-* hoặc text/route/script hiện có. Không sửa CSS cũ. Không sửa bất kỳ JS, backend, tests, config, docs khác. Không thêm package/font CDN/remote assets. Không chạy git commit/reset/clean hoặc commands destructive. Chỉ presentation; nếu cần sửa function hãy ghi blocker để Codex xử lý cùng impact check.

Repo đang có nhiều thay đổi từ công việc trước; không revert hoặc stage các thay đổi đó. Không đọc .env, .secrets, appsettings.Local.json, browser sessions, credential files, hoặc artifacts có nội dung người dùng. Không chạy test:local (test có đọc credential); Codex sẽ QC sau. Có thể đọc frontend/public code/css để hiểu DOM; không cần đọc toàn bộ plan provenance.

## Tasks — hoàn thành toàn bộ rồi báo một lần

1. UI-01 foundations: semantic --bt-* tokens cho surface/text/muted/accent/border/status; light/dark phải theo cơ chế theme hiện tại. Chỉ bridge token cũ có bằng chứng selector đang dùng. Normal text contrast≥4.5, large≥3, focus rõ, reduced motion. Scoped cascade tránh đè visualization semantic colors.
2. UI-02 shell: sidebar compact, brand/name rõ, active nav/focus/hover, toolbar/breadcrumb/quick search thống nhất. Giữ collapse/drawer/backdrop logic, không tạo nav không tồn tại. Không đổi [hidden] thành visible.
3. UI-03 tracker: research form, topic workspace/cards/list/filter/header hierarchy gọn. Các controls dễ đọc và đủ hit area. Giữ submit/follow/revision/cancel và brand focus fields. Không đổi content hoặc hide evidence/metrics thiết yếu.
4. UI-04 conversations: list/table/reader/source metadata/selection styles thống nhất; long URL/title/content wrap; toolbars responsive, đọc bằng chứng không rối. Giữ selection states.
5. UI-05 evidence/proposals: quotes/citations/analysis sections/inspector/panels trình bày như enterprise CRM detail view; đề xuất luôn là đề xuất, không giả có owner/status/persistence CRM. Không thêm CTA giả hoặc KPI mới.
6. UI-06 lifecycle/a11y/responsive: loading/empty/error/message/form invalid/disabled/focus-visible; 390px,768px,1440px; dark mode theo data-theme/class thực tế; no horizontal body overflow, responsive grid minmax(0,...), graph/canvas giữ kích thước và interaction.
7. UI-07 consolidate: kiểm tra các CSS mới không tự mâu thuẫn, tránh !important tràn lan, không global div/section overrides, không transition:all, không overflow:hidden che nội dung. Browser [hidden] luôn có hiệu lực. Không fixed height cho content dài.

## Output

Thực hiện code trực tiếp 5 file được phép, không chỉ lập plan. Hoàn thành cả 7 task rồi dừng, không đợi duyệt từng task. Chạy tối đa npm --prefix frontend test nếu cần kiểm tra nhẹ; Codex sẽ review/QC browser và actual stack sau cả lô. Báo file thay đổi, task checklist, giới hạn cần Codex xử lý. Không tuyên bố Twenty backend/SSO/AWS đã triển khai.

## Kết quả nghiệm thu

Đã triển khai, sửa theo QC và tích hợp local. Xem [báo cáo Codex QC](../architecture/brandtracker-gemini-ui-qc-2026-11-07.vi.md) để biết phạm vi, kiểm thử và giới hạn.

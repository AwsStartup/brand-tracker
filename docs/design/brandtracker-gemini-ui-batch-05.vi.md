# Gemini UI batch05 — đồng bộ legacy surfaces và motion

Baseline `348cd47`, ngày 07/11/2026. Làm **toàn bộ10 task** rồi dừng để Codex QC cả lô. Tiếp tục BrandTracker native, chọn lọc Twenty; không chuyển React hay copy Twenty core. Đọc enterprise-tokens.css, index.html, business-fragment.html, workspace-routes.js, processing-studio.js/css và các stylesheet theo màn hình.

## Quyền file

**Chỉ tạo4 file mới:**

- `frontend/public/enterprise-pages.css`
- `frontend/public/enterprise-utilities.css`
- `frontend/public/workspace-motion.css`
- `frontend/public/workspace-motion.js`

Không sửa bất kỳ file khác, không commit/push. Không đọc `.env`, `.secrets`, appsettings.Local.json, credential/session, artifacts hoặc dữ liệu người dùng. Không Save All các buffer cũ của IDE; source trên đĩa là nguồn chuẩn. Codex sở hữu integration/index, handlers, copy chỉnh lại scope và tests. Không chạy server, crawler/AI, không cấu hình account/billing.

## Design contract

Twenty pin `twenty/v2.56.1` / `60b63bd116c1441ab77d1b14c4f81e8dfe75fe47`: compact rows, semantic tokens, consistent section headers/toolbars, labels and visible states. Có thể đọc design reference ở `/tmp/brandtracker-twenty-stable-20261107/packages/twenty-agent-skills/references/design/front-component-ui.md`; chỉ tham khảo nguyên tắc và tự viết CSS, không chạy skill Twenty CLI.

Apple foundations cho **web**: hierarchy, accessibility, light/dark; motion có mục đích, ngắn và tùy chọn; unknown duration thì indeterminate, không % hoặc tự nhảy stage theo timer. Không native titlebar/glass/marketing hero. Hệ thống hiện tại `--bt-*` giữ palette/canonical brand, body14px, controls13–14px, metadata12px, heading20–24px, border/radius6–8px; compact nhưng không ép text bị cắt.

CSS mới phải scope theo `.page-view[data-page="..."]`/ID cụ thể hoặc body workspace metadata + component selector; **không selector global body/html/button/input/select/table/.panel/.hint**. Không patch CRM/identity dialogs, root theme tokens, router hoặc giá trị hidden. `[hidden]` vẫn hoạt động. Mobile44px chính, keyboard focus rõ; desktop targets28px trở lên; layouts minmax(0,1fr)/min-width:0, long URLs wrap, không overflow:hidden lên body để che lỗi. Giữ5 primary sections,15 routes logical/12 legacy page contracts.

##10 task

1. **Page anatomy:** enterprise-pages.css đồng bộ heading/lead, section header, toolbar, gutters, rows/borders/empty states cho mọi legacy page. Dùng từng scope page; không cứ bọc thêm card/shadow khi đã có surface. Full-width content hữu ích, không giant hero/khoảng trống. Exclude #crm-workspace và #brand-identity-dialog.
2. **Phân tích / thu thập:** explore có2 section vật lý, một form dùng chung ở mode analysis/collect. Style #discovery-form, native controls, results/live-progress/evidence theo mode; giữ mọi input/ID/button/hidden/handlers. Collected và problems là output riêng; không chồng panels hay tạo output mới.
3. **Phản hồi / reader:** conversations/search toolbar/filter/results/pager, thread header/metrics/comments, analysis/synthesis panels; list rows compact cùng typography/border, long values và nested reply vẫn đọc được. Không ép graph/canvas height hay bóp chi tiết.
4. **Monitor / graph:** research topic cards/table/toolbar/drawers/history phù hợp CRM; graph tools/filter/docked inspector dùng cùng surface/controls. Không đổi graph positioning/fullscreen/canvas renderer, không can thiệp visibility của dock/drawer.
5. **Nguồn / nhóm nguồn:** sources crawl/schedule/URL import/run queues và audiences group/community form/list còn rất cũ. Bố cục2 cột hợp lý trên desktop,1 cột compact; buttons/row actions/filter/forms đồng bộ. Không đổi scope nguồn, không ẩn admin controls để giả đã bỏ functionality.
6. **Account / authentication:** enterprise-utilities.css scope .business-page[data-page=account], form/summary/subscription/email prefs/orders; desktop dễ đọc, mobile không tràn. Không đổi password defaults, labels/IDs, submit/cookie/CSRF hoặc quyền. Không chép dữ liệu cá nhân/mật khẩu vào CSS/JS.
7. **Pricing / admin:** utilities CSS cho pricing proposal/plans/FAQ/checkout và admin customers/plans/orders/payments/audit/provider/recovery/analytics panels. Compact data-centric headers/filters/rows; trạng thái disabled/error/empty/saving hiện rõ. Không mở checkout, cấp quyền, thêm package/KPI giả hoặc giả workspace/team.
8. **Observed processing:** workspace-motion.css reskin `.processing-studio`/children theo style CRM: marker nhỏ, track nhẹ, source feed/steps/counts dễ đọc, bớt orb/decoration. GSAP hiện hữu vẫn được phép animate element đang có; không sửa ProcessingStudio hoặc thêm polling. Stages/counts/source text chỉ do component hiện hữu nhận từ server. Terminal states không loop; mobile/reduced motion/contrast đầy đủ.
9. **Presentation-only motion API:** workspace-motion.js IIFE export `window.BrandTrackerMotion={begin,reveal,disposeAll}`. `begin(host,{title,description,kind})` thêm **một** `.wm-operation` vào host, indeterminate indicator + 2–3 skeleton lines aria-hidden, role status/aria-busy hợp lý, trả `{finish({state:'complete'|'error'|'cancelled',title?}={}),dispose()}`. Finish dừng animation, bỏ skeleton và đổi trạng thái; dispose dọn DOM/observer/animation. Cùng host begin lần nữa dispose session cũ. Không tự tính %/ETA/stage hoặc thêm API/fetch/timer/polling. Codex gọi begin/finish trong search/load handlers sau.
10. **Motion lifecycle / accessibility:** reveal(target) entry180–220ms, translation≤4px, không khóa tương tác/focus; nghe brandtracker:page để dispose session không còn đúng route/actor và reveal header hiện hữu (không animate toàn canvas/page contents). visibility/offscreen pause qua IntersectionObserver, reduced-motion CSS/JS tắt motion, giữ text/status. Không monkey-patch fetch/api/history, không rebind form handlers, không private state/localStorage, không broad MutationObserver loop. JS module an toàn nếu GSAP không có và DOM async; mới stylesheet/component có focus rings. Chạy node --check cho JS và18 JS unit tests sau cả lô, báo đúng những gì chưa test rồi dừng.

Codex QC: tất cả routes/roles, empty/error/populated,390/768/1440 light/dark + reduced motion; đo contrast/targets/overflow thật, delayed-search/processing/cancel/stale responses và regression modules. Gemini không tự tuyên bố SQL/browser đạt khi chưa chạy.

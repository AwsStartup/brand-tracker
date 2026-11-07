# Gemini UI batch03 — thống nhất workspace

Đọc [plan](../plans/2026-11-07-ui-consolidation-brand-keywords.vi.md), API CRM v1 và enterprise tokens trước. Triển khai cả8 task, rồi dừng cho Codex QC. Chỉ tạo `frontend/public/workspace-navigation.js` và `workspace-navigation.css`. Không sửa file khác, không commit; không đọc `.env`, `.secrets`, artifacts hoặc session nguồn.

Codex sở hữu `workspace-routes.js`, router/index và CRM bridge. Không đổi state/API/data của legacy modules. Dùng DOM/textContent, semantic HTML, --bt-* tokens. Không thêm npm dependencies.

## Contract

- `window.BrandTrackerRoutes.resolve(routeName)` trả `{route,page,section,title,mode,crmTab?}`. Route names mới `brands`→crm/brands, `collect`→explore/collect, `collected`→problems/collected. Legacy route names còn được giữ.
- 5 sidebar link hiện hữu do Codex sửa index: brands, research, conversations, explore, crm. Không tạo sidebar thứ hai.
- Window event `brandtracker:page` có `detail:{name:physicalPage,route,section,title,mode}`. `window.showPage(routeName)` dùng để điều hướng; không tự đổi activePage.
- Context mount point `#workspace-context-nav` trong #main do Codex thêm. Root data `body.dataset.workspaceSection` và `body.dataset.workspaceMode` được router đặt.
- Context route groups: collection (`research`,`collect`,`collected`; admin thêm `sources`,`audiences`), analysis (`explore`,`problems`,`graph`). `thread` thuộc feedback, không có mục chính riêng. Utilities account/pricing/admin giữ nguyên.
- Member không được hiện admin-only links; API-key/no-account mode (`businessSession?.enabled !== true`) có thể hiện công cụ vận hành, giữ guard server. Account có thể tải async: render lại theo event/page, không giữ private state.
- Form shared `#discovery-form`; primary corpus research button `#discovery-submit`. Native options `.live-research-options`, launch `#live-search-start`. Không thay handlers hoặc tạo bản sao form. Mode collect hiện native controls, mode analysis hiện corpus controls. Capture Enter ở collect để bấm đúng launch; không gọi API trực tiếp.

##8 task

1. Context navigation: render đúng nhóm dưới header, active route có aria-current, anchor href deep link, primary sidebar không bị nhân đôi. Graph là công cụ phân tích theo ngữ cảnh.
2. Workspace headings/help: nhãn phân biệt Theo dõi, Thu thập mới, Kết quả thu thập, Phản hồi và Phân tích; giữ title IDs, không in “AI verified” hoặc KPI giả.
3. Shared form modes: thu thập và phân tích có CTA/phạm vi rõ; collect mở native options, Enter không gọi corpus research. Ẩn help/examples/CTA không liên quan, giữ DOM/value/handler.
4. Output separation: collection results chỉ hiện live output; analysis results chỉ hiện research output. Không xóa dữ liệu để đổi mode; giữ history/resume controls và các ID.
5. CRM presentation: body section brands/cases chuyên biệt cùng module; ẩn `.crm-nav-tabs` trùng sidebar, chỉnh header/subtitle theo section; Brand directory không cần dải KPI case. Header `.crm-heading` title có thể cập nhật nhưng không thay record data.
6. Compact layout: scope CSS vào #workspace-context-nav hoặc body[data-workspace-section] với selector cụ thể; desktop/tablet/mobile390/768/1440; không body overflow guard, không giant empty flex space.
7. Accessibility/state: semantic nav/links, labels, focus ring, targets mobile44px; mode hints có aria-live nhẹ; không auto focus mỗi background refresh, không thêm polling.
8. Lifecycle/integration: DOM modules được tạo theo defer/async; sync trên event và DOMContentLoaded, MutationObserver bounded nếu cần cho form mới được inject. Observer không tự trigger loop, không resubmit requests, không nhân listeners/nodes; light/dark/reduced motion.

## Handoff

Chạy node --check cho JS và npm --prefix frontend test. Báo đúng giới hạn chưa test; không tuyên bố browser/SQL pass khi chưa chạy. Hoàn thành8 task rồi dừng; Codex sẽ chạy full browser, quyền/actor, cũ/mới routes và SQL workflow.

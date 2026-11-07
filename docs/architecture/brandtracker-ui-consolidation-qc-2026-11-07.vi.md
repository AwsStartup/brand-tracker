# QC hệ thống UI và kế hoạch keyword — 07/11/2026

## Thay đổi được nghiệm thu

Năm khu vực chính dùng một route registry: Thương hiệu, Theo dõi & thu thập, Phản hồi, Phân tích, Vấn đề & hành động. Các trang nguồn/nhóm nguồn/đồ thị/kết quả chuyển về context navigation; tài khoản/gói/quản trị là utility theo quyền. Không xóa data module, DOM ID, URL cũ hay backend API để hợp nhất menu.

`#brands` và `#crm` cùng một CRM store/SQL, tách danh bạ đối tượng khỏi xử lý case. `#collect`/`#collected` dùng lại form và output hiện hữu theo mode, không tạo bản sao trạng thái. Enter/submit trong Thu thập đi vào native collection; câu hỏi trong Phân tích dùng corpus. AI vẫn do người dùng chọn, không tự bật theo route. Kết quả tổng hợp tùy chọn có đường mở sau collection.

Router đặt route/section/mode sau auth guard; presentation đọc metadata này thay vì suy từ hash trước xác thực. Đi vào hội thoại rồi quay lại giữ workflow trước đó. Các nhóm quyền backend, ownership và hợp đồng revision không đổi.

## Phân công và vòng review

Gemini3.8 Flash High trong Antigravity triển khai 8 task và lô sửa trong hai file `workspace-navigation.js/css`. Codex quản lý route contract, router/bootstrap/CRM/live integration, tests và review. Nguồn đọc để thiết kế: Twenty scoped semantic theming, Apple HIG thông qua apple-design skill; không nhập Twenty core/React vào ứng dụng vanilla.

Source QC phát hiện và sửa: selector heading CRM không khớp; subtitle mô tả keyword chưa có; context anchors không dùng được toàn bộ bằng Tab; hash sai sau auth guard; Enter trên select/checkbox kích hoạt nhầm thu thập; output hidden bị ép hiển thị; kết quả tổng hợp không có đường mở; listener trùng và trạng thái kết quả giữa các mode. Browser tests được mở rộng để bắt hồi quy các lỗi này.

GitNexus impact của `showPage`: CRITICAL, 20 caller trực tiếp, 73 symbol ảnh hưởng, 23 flows; bootstrap/CRM mount cũng là điểm rộng. Đã thông báo trước khi sửa. Presentation helpers LOW với 1–2 caller trực tiếp; browser fixtures là file nodes không có caller resolved, đã đọc trực tiếp các entry point. Graph không chứng minh được toàn bộ callback/runtime event.

## Bằng chứng kiểm thử

Kết quả trên đợt UI đã chốt:

| Gate | Kết quả |
|---|---|
| JavaScript unit |18/18 đạt, không skip |
| Navigation workflow | PASS:5 mục chính,15 route/alias, quyền Member/Admin/guest/API-key, keyboard, Enter/requestSubmit, Back/Forward, thread return, output/provenance |
| Responsive/theme |42 tổ hợp7 workflow ×390/768/1440 ×light/dark, không overflow; kiểm tra còn bật overflow-x trên body để không che lỗi |
| Tương phản/targets mới |88 mẫu context links và CTA, thấp nhất5,00:1; mobile targets từ44px; đây là spot audit, không phải chứng nhận toàn bộ WCAG |
|9 browser regression cũ | BrandTracker, research-answer, thread-synthesis, topic-studio, retrieval-snapshot, live-research, native-three, conversations, graph-workspace đều đạt |
| CRM SQL/browser |8 nhóm đạt: create/edit/actions/evidence, retry,409 draft, resolve/reload,12 size/theme tổ hợp, late response và đổi actor; DB test có1 brand,2 case,1 action,1 evidence,9 activity |
| Local Docker SQL/API/UI | Readiness, cookie/CSRF, seed mô phỏng, tracker lưu thật, từ chối scope cũ, mobile đạt; AI tắt |
| Release package | `dotnet publish` thành công;73 asset tham chiếu có SHA-256 khớp source/publish/container; không có appsettings.Local.json; DLL/notices đủ |
| Repo/docs | `git diff --check` sạch; không có Markdown link nội bộ hỏng trong README/frontend/docs |

Các browser script graph/conversations chuyển từ Edge cứng và dependency trong artifacts sang Playwright Chromium đã cài; giữ nguyên assertions. Luồng collection được kiểm tra cả fixture capability đầy đủ để bắt lỗi ô query bị co về0px. Đồ thị bỏ hàng tiêu đề lặp bằng context navigation, vẫn giữ heading cho accessibility; canvas mobile/desktop vừa viewport theo assertions cũ. Kết quả thu thập ẩn form và bộ lọc corpus; chỉnh truy vấn qua Thu thập mới, input vẫn được giữ.

Codex bỏ CSRF prefetch ở presentation để API helper tiếp tục quản lý vòng đời token; không tạo request tài khoản trước khi bootstrap biết chế độ. Event `brandtracker:live-result-rendered` liên kết CTA với node câu trả lời của đúng lượt, không nhận nhầm research answer khác. Đã kiểm tra cả tổng hợp0 calls và lượt không có tổng hợp.

Log/ảnh trong `artifacts/ui-check/` là output gitignored; dữ liệu fixture có nhãn mô phỏng. SQL CRM dùng database tạm và dọn sau test, không tạo hồ sơ thử cho ba brand thật. Không sửa C#/SQL schema; không chạy lại toàn bộ641 .NET tests trong đợt UI này, kết quả đó thuộc baseline trước. Không gọi crawler/AI thật hoặc triển khai lên AWS trong QC này.

## Commit và phạm vi

Commit UI: `5bae95e` (`feat(ui): consolidate BrandTracker workflows and navigation`). GitNexus `detect_changes(scope=staged)` trước commit:18 file,91 symbol thay đổi,36 flow ảnh hưởng, risk critical; toàn bộ symbol thuộc frontend/public hoặc frontend/tests. Các symbol router/bootstrap/CRM lifecycle giải thích phạm vi rộng. Không có C# hoặc migration trong diff. Báo cáo graph lưu ở log local, không đưa index hay artifacts vào Git.

## Phần keyword ở mức thiết kế

[Plan tổng thể](../plans/2026-11-07-ui-consolidation-brand-keywords.vi.md) có ma trận disposition cho tất cả màn hình, flow và 12 task keyword theo phụ thuộc. [AWS/FPT Software/FPT University](../design/brand-keywords-aws-fpt.vi.md) có ranh giới đơn vị, aliases, domains, context/exclusions, neutral query seeds và 20 challenge cases tự soạn.

Các tài liệu này **chưa tạo profile SQL, matcher production, multi-query planner hoặc dữ liệu mạng xã hội mới**. Không báo precision/recall từ 20 câu mô phỏng. Pilot live phải xác minh quyền truy cập nguồn, budget và dữ liệu có nhãn thực. Không cam kết lấy toàn bộ bài/bình luận ở mọi nền tảng; search coverage và completeness của comment/reply được đo riêng. Namespace/assembly `TopProblem.*`, migration/job/protection/receipt contracts tiếp tục giữ tương thích.

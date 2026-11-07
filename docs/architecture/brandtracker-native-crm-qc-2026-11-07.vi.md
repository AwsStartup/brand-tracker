# QC BrandTracker native CRM — batch 02

Ngày 07/11/2026. UI: Gemini 3.8 Flash High trong Antigravity, conversation `BrandTracker Native CRM Workspace Implementation`. Kiến trúc, backend/SQL, tích hợp, sửa sau QC và nghiệm thu: Codex.

## Kết quả và phạm vi

Đã triển khai luồng **thương hiệu → vấn đề → hành động/bằng chứng → kết quả/hoạt động** tại `http://127.0.0.1:5188/#crm`. Bảng, board, danh bạ, form và panel đọc/ghi SQL thật; không dùng hồ sơ mẫu thay dữ liệu người dùng. Đánh giá thiết kế **Good** trong phạm vi luồng đã kiểm tra. Đây là CRM quản lý vấn đề riêng theo tài khoản; chưa phải sản phẩm cộng tác nhiều doanh nghiệp đã hoàn thiện.

Gemini nhận trọn [8 task triển khai](../design/brandtracker-crm-gemini-batch-02.vi.md), rồi trọn [8 task sửa](../design/brandtracker-crm-gemini-repair-02.vi.md), chỉ trong `crm-workspace.js/css`. Codex sở hữu API, migration, router/index, kiểm thử và tài liệu. Bản agent đang chờ trong IDE đã được nhận/đồng bộ với đĩa; IDE báo No Problems. Không gửi `.env`, bootstrap credential hoặc session nguồn cho Gemini.

## Dữ liệu và hợp đồng

- Năm bảng mới: `CrmBrands`, `CrmCases`, `CrmActions`, `CrmEvidence`, `CrmActivities`; migration `20261107054813_NativeBrandCrm` chỉ thêm schema CRM. Không đổi namespace, migration cũ hoặc dữ liệu hiện hữu.
- Tất cả truy vấn theo BusinessUser; FK ghép ID + UserId ngăn gắn con sang hồ sơ khác chủ. Admin không có bypass sở hữu CRM. Cookie/security stamp và CSRF đi qua middleware hiện có; CRM yêu cầu bật tài khoản.
- Ghi dữ liệu và activity trong cùng transaction; SQL application lock theo owner tuần tự hóa ghi. Revision chống ghi đè; PUT cùng ID và payload hỗ trợ retry, gồm ghi chú append-only.
- Chỉ giải quyết khi mọi hành động hoàn thành và kết quả ít nhất 10 ký tự. Mở lại giữ lịch sử cũ. UTC đọc lại từ `datetime2` được khôi phục DateTimeKind; lịch hạn là ngày tại Asia/Ho_Chi_Minh.
- URL bằng chứng chỉ HTTP(S), không chứa thông tin đăng nhập, không được server tự fetch. UI dùng text nodes cho dữ liệu người dùng; nguồn được ghi rõ do người dùng cung cấp, chưa xác minh.

[API v1](brandtracker-crm-api.v1.md) là hợp đồng chính thức cho giới hạn, filter, phân trang và DTO.

## Findings đã sửa và kiểm tra lại

| Mức độ | Finding | Sửa và bằng chứng |
|---|---|---|
| Critical | `brandId` rỗng gây HTTP400 thay vì empty state | Bỏ tham số optional rỗng; GET và luồng empty/create chạy thật |
| Critical | State, modal hoặc phản hồi cũ tồn tại khi đổi tài khoản | Actor/generation guards, xóa state và nội dung modal trước tải tài khoản mới; browser giữ request mới để kiểm tra không còn nội dung A |
| High | Phản hồi case A đến muộn có thể thay chi tiết B | Kiểm tra detail generation, actor và selected ID; test trì hoãn A rồi mở B |
| High | Nút tạo hoạt động trước khi xác thực/danh bạ sẵn sàng | Khóa trong giai đoạn khởi tạo; đóng form sau khi ghi và đồng bộ dữ liệu |
| High | `htmlFor` thành thuộc tính sai, textarea edit mất nội dung | Gắn property label/value đúng; kiểm tra label và mô tả khi edit |
| High | 409 giữ nháp nhưng không cập nhật revision để lưu lại | Nút tải phiên bản mới giữ nháp; test thay đổi từ phiên khác rồi lưu thành công |
| High | Retry ghi chú mất ACK có thể tạo trùng | Giữ operation ID qua retry; server lưu một ghi chú/activity |
| High | Lỗi danh bạ bị nuốt, KPI chưa tải hiển thị số0 | Error/retry riêng, dấu — khi chưa biết số liệu |
| Medium | Bảng tràn body ở tablet, tiêu đề bị ép quá hẹp | Table có vùng cuộn và min-width, flex children có width/min-width rõ; 12 tổ hợp list/detail không tràn body |
| Medium | Form/toolbar/tab mobile thừa khoảng trắng hoặc text chồng | Sửa flex basis, tab không co, inspector thay danh sách trên mobile, KPI hai cột; kiểm tra ảnh thực |
| Medium | Alert blocking và biểu tượng không đồng nhất | Phản hồi nội dòng, native dialog, SVG nét và trạng thái có chữ; không có browser alert trong test |

GitNexus impact đã chạy trước sửa symbol. Lifecycle/render được đánh dấu HIGH/CRITICAL và đã thông báo người dùng; source và browser test được dùng để kiểm tra thêm vì graph có giới hạn/truncation. Các thay đổi chỉ trong phạm vi CRM và tích hợp route đã xác định.

## Kiểm thử

| Gate | Kết quả |
|---|---|
| `./scripts/dev.sh test` | **641/641 .NET, 0 skipped**, thêm **13 JavaScript**, **62 evaluation-tool** |
| `CrmTests` | 10 test: SQL persistence, owner/Admin isolation, composite FK, retry/revision, reopen, filters/summary, validation, concurrent writes, HTTP cookie/CSRF/UTC và route whitelist |
| `npm --prefix frontend run test:crm` | 8 nhóm end-to-end đạt, ghi/đọc SQL và reload; không có JS exception, CRM500 hoặc browser alert |
| Đối chiếu SQL độc lập sau browser | 1 brand, 2 cases, 1 action, 1 evidence, 9 activities; tài khoản B không thấy case A |
| Responsive/themes | List và detail ở1440/768/390 ×light/dark; board4cột, mobile scroll trong bảng, không body overflow |
| Contrast runtime | 402 mẫu chữ/nền trong6 tổ hợp; tối thiểu **4,65:1 light**, **4,50:1 dark**, không mẫu dưới ngưỡng |
| Controls | Nút/input/select/tab hiện hữu trong overview mobile đạt ít nhất44px; checkbox dùng label mở rộng vùng bấm; focus ring và native dialog |
| Hồi quy browser | 9 fixture đạt: rebrand, research answer, thread synthesis, topic studio, retrieval snapshot, live research, native providers, conversations, graph workspace |
| Release/Docker | Build/publish đạt; 7 asset nhận diện/CRM/enterprise khớp source, không đóng gói local settings; API/SQL healthy |

Browser CRM chạy API riêng ở5189, database ngẫu nhiên `BrandTrackerUiTest_<uuid>` và tự cleanup. Không ghi hồ sơ thử vào DB sản phẩm. Hai fixture legacy hội thoại/graph dùng bản sao tạm để trỏ Playwright đã cài và Chromium, giữ nguyên assertions. Các cảnh báo migration/fulltext không transactional, Data Protection local chưa có encryptor và truy vấn legacy thiếu OrderBy được ghi nhận trong log; không có exception CRM mới trong luồng nghiệm thu.

Artifacts local bị gitignore: [verdict](../../artifacts/ui-check/crm-workspace/verdict.json), [contrast/targets](../../artifacts/ui-check/crm-workspace/accessibility.json), [hồi quy](../../artifacts/ui-check/crm-workspace/legacy-regression.json), [desktop light](../../artifacts/ui-check/crm-workspace/list-1440-light.png), [mobile dark](../../artifacts/ui-check/crm-workspace/detail-390-dark.png), [board](../../artifacts/ui-check/crm-workspace/board-dark.png). Clone mới cần chạy lại test để tạo chúng.

## Twenty/Apple và giới hạn

Nguồn, version pin và các lựa chọn thiết kế nằm trong [design research](../design/brandtracker-crm-design-research-2026-11-07.vi.md). Apple được áp dụng cho web ở foundations/accessibility, không phải quy ước cửa sổ native. Các reference đã đọc: `accessibility.md › Vision`, `layout.md › Visual hierarchy`, `color.md › Inclusive color`, `dark-mode.md › Dark Mode colors`, `entering-data.md › Best practices`, `generative-ai.md › Best practices`. Contrast đo từ computed styles; không suy từ screenshot. Kiểm tra này chưa phải audit WCAG đầy đủ hoặc kiểm thử mọi screen reader/browser.

Chưa có assignment nhiều thành viên, workspace isolation toàn hệ thống, shared views, contacts/sales pipeline, SSO hoặc đồng bộ Twenty. Kho hội thoại dùng chung; nội dung nghiên cứu chưa tự tạo case hoặc link BrandId. AI/checkout mặc định tắt, nguồn live/chất lượng đề xuất chưa được chứng nhận bằng bộ dữ liệu thật. Docker SQL trên M1 dùng giả lập phục vụ local; AWS staging/IaC/backup/restore/rollback vẫn theo roadmap, chưa deploy cloud.

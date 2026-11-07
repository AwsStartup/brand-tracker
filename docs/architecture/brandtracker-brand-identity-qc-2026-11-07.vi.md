# QC hồ sơ nhận diện thương hiệu — 07/11/2026

## Phạm vi lô KW-PROFILE

KW-01–03: profile SQL theo owner/BrandId, revision, Draft/Approved, aliases Candidate/Approved, context/exclusions/domains, lịch sử snapshot+hash và preview giải thích. KW-04: dialog Nhận diện mở từ thẻ thương hiệu, không thêm mục điều hướng chính. Có primitive query preview cho KW-05: tên/alias trung tính, source capabilities, giới hạn số query, không tự nối canonical name vào mọi alias.

**Lượt thu thập hiện chưa sử dụng profile này.** Preview/query không tạo job, không fetch URL, không gọi AI hay trừ lượt. KW-06 trở đi còn cần immutable run snapshot, multi-query execution, provenance/dedupe, budget và review dữ liệu thật. Không coi kết quả test mô phỏng là precision/recall trên mạng xã hội.

## Thiết kế và kiểm soát dữ liệu

- Hai bảng BrandIdentityProfiles/BrandIdentityVersions; composite FK buộc đúng owner với CRM brand/profile, revision unique; JSON có check constraint và giới hạn kích thước. Không đổi tên namespace/assembly/job/migration persisted.
- Giao dịch serializable dùng cùng khóa `crm-owner:<id>` với CRM. Exact normalized PUT replay không thêm version; thay đổi dữ liệu với revision cũ trả409. Profile revision độc lập với metadata brand.
- Mọi route yêu cầu cookie/account và ownership, kể cả Admin; POST/PUT yêu cầu CSRF. Preview không lưu bản nháp. Domain/alias do operator cấu hình và duyệt, không được xác minh tự động ngoài hệ thống.
- Matcher dùng Unicode normalization riêng, giữ nguyên tên để giải thích, ranh giới token/cụm và parsed URL host; bỏ URL ra khỏi text matching để không match nhầm path/lookalike. Tên ngắn cần context khác chính nó; Product riêng lẻ chưa đủ. So sánh nhiều target không tự gán reply cho mọi brand.
- Ba mẫu AWS/FPT Software/FPT University chỉ được áp vào draft theo thao tác người dùng, aliases Candidate và profile Draft. Không tự tạo các hồ sơ này trong database đang sử dụng.

## Backend đã kiểm chứng

`./scripts/dev.sh test`: **705/705 .NET tests đạt,0 skip**, **18 JS**, **62 Python** đạt. Có64 test/case mới về identity (47 rule scenarios,9 SQL workflow tests và8 policy cases). SQL test dùng database tạm, có dọn dữ liệu. Các ca chính:

1. Đọc profile revision0 không ghi; preview/query không tạo usage/job/history.
2. Lưu/duyệt/reload, UTC, snapshot hash, replay mất ACK không nhân version;409 không ghi đè bản mới.
3. Hai actor và Admin đều bị404 trên brand của người khác, kể cả history/preview/queries.
4. Composite FKs và unique revision chặn liên kết sai owner và history lặp.
5. Hai save đồng thời chỉ một thành công và một409.
6. Sort/time/platform/budget không hỗ trợ bị từ chối; nguồn chưa bật hiện đúng trạng thái.
7. Migration rollback về NativeBrandCrm rồi áp lại giữ nguyên brand CRM.
8. Cookie/CSRF/no-store và cấm delete/unknown identity operations.
9. AWS đa nghĩa, FPT cha/con, tên không dấu, substring/URL lookalike, candidate, context tự khớp chính nó và parent nhiều brand.

Test `ShortNamesAlwaysNeedContextAndCannotSupplyTheirOwnContext` đã thất bại trước khi sửa (AWS đơn lẻ bịRelated khi context có chính AWS), rồi đạt sau sửa; đây là regression có phân biệt lỗi thực.

Commit backend `c8a6169`; `detect_changes(scope=staged)`15 file,145 symbol,12 flows, HIGH. Diff chỉ gồm entity/model/migration/service/contracts/access/endpoint/test và spec liên quan. Graph có name fallback và giới hạn process ranking; đã đọc source và kiểm chứng SQL thay vì coi graph là chứng minh đầy đủ.

## UI và vận hành

Gemini3.8 Flash High triển khai8 task + các lô sửa; Codex sở hữu API, integration, tests, review, migration và commits. UI dùng semantic tokens đang có, chỉ áp dụng foundations Apple cho web. UI mới không phải frontend Twenty hoặc ứng dụng native Apple.

Source/browser QC đã yêu cầu sửa label htmlFor, chống cắt input âm thầm, stale draft/brand/actor callbacks, token-await và401 cũ, conflict comparison, template canonicalName, Save button sau render và một nguồn seed JSON. Các lỗi này đã được sửa và kiểm tra lại bằng SQL/browser thật.

### Browser trên SQL riêng

`npm --prefix frontend run test:identity`: **PASS7 nhóm**,24 tổ hợp4 tab ×3 viewport390/768/1440 ×2 theme. Database tạm có3 profile/5 version, được xóa sau test. Ba mẫu lưu/reload SQL qua UI; lost-ACK retry không nhân version; save button tiếp tục dùng được; đóng dialog trả focus; keyboard tabs. Preview/query trả kết quả thật từ rule engine nhưng dùng văn bản mô phỏng, không crawl hoặc AI.

Kiểm tra409 giữ nguyên nháp và hiển thị đầy đủ hai cấu hình; payload HTML chỉ là chữ.31 context lines bị chặn mà không cắt mất input; preview không bỏ qua validation. Response cũ của draft/sample/query/brand/actor bị bỏ; đổi actor và401 hiện hành xóa dữ liệu riêng;401 của actor cũ không đóng dialog mới. Không có JS runtime error hoặc page mutation ra ngoài identity endpoints.

Đo chữ theo computed style, kể cả kết quả preview/query đã render: contrast thấp nhất **4,84:1**; mobile controls tối thiểu44px, không tràn dialog. Đã xem ảnh profile/query desktop/mobile light/dark. CSS có selector `#brand-identity-dialog` để không bị global button rules ghi đè hoặc lan ra phân hệ khác. Artifacts ở `artifacts/ui-check/brand-identity` (gitignored), có `verdict.json`, ảnh và `release-assets.json`.

Gemini hoàn thành8 task ban đầu và8 task sửa theo brief. Lô sửa cuối còn thiếu; Codex đã nhận phần việc này, dừng Gemini trước khi tích hợp, sửa guard/render/selection/invalidation/comparison và tự chạy QC. Không coi báo cáo tự kiểm tra của Gemini là nghiệm thu.

### Hồi quy và release local

- CRM browser SQL riêng:8 nhóm đạt,5 bảng CRM đọc/ghi đúng. Navigation:42 tổ hợp route/viewport/theme đạt.9 browser suites cũ đạt: BrandTracker, research answer, thread synthesis, topic studio, retrieval snapshot, live research, native three, conversations và graph workspace.
- Retrieval snapshot đã thất bại trước sửa fixture: account503 trong startup ghi đè Member được test gán thủ công. Fixture hiện trả account/subscription mô phỏng nhất quán, chờ businessReady; giữ nguyên assertions về download, pending labels, stale409, Escape/mobile và không POST. Không đổi code sản phẩm để bỏ kiểm tra quyền.
- `./scripts/dev.sh up`: build ARM64 API/migrator thành công; SQL Server x64 emulated và API đều healthy. Database local có migration `20261107080527_BrandIdentityProfiles` và hai bảng mới. Local-stack smoke đạt với đăng nhập, CSRF, seed mô phỏng, tracker lưu SQL và scope guard; AI vẫn tắt.
- Publish Release đạt, không warning/error.73 asset (HTML references và seed JSON) khớp byte giữa source/publish/HTTP Docker;3 file identity khớp SHA256 trong container. Assemblies/notices có đủ; không đóng gói `appsettings.Local.json`. CI yêu cầu đủ3 asset identity.

Các gate còn mở: KW-05 execution compiler/worker, KW-06 immutable run snapshot, KW-07 dedupe/provenance, KW-08 comment checkpoints, KW-09 review, KW-10 dữ liệu thật có nhãn và KW-11/12 metrics/pilot. Không có kết quả precision/recall thực hoặc bằng chứng đã thu toàn bộ mạng xã hội. AWS deployment và tenant/team collaboration không nằm trong lô này.

UI/integration commit `48509b7`: trước commit đã chạy `detect_changes(scope=staged)`,10 file/127 symbol/74 flows, CRITICAL. Phạm vi thực gồm dialog mới, nút CRM, script/CSS integration, seed JSON, SQL browser harness, regression fixture và package gate. Một số flow như RenderAnswer→CloseDialog là name-fallback giữa private IIFEs; đã đối chiếu call sites và browser regression, không coi đồ thị là chứng minh đầy đủ hoặc tự bỏ qua cảnh báo.

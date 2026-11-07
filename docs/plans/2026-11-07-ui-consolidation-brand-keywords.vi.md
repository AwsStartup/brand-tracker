# BrandTracker — thống nhất UI và nhận diện keyword thương hiệu

Ngày 07/11/2026; baseline `e9c07ce`. Tiếp nối [blueprint](../product/brandtracker-enterprise-functional-blueprint.vi.md). Người dùng yêu cầu bắt đầu, tổ chức toàn UI không thừa/chồng nhau, sau đó tập trung nhận diện keyword để tăng dữ liệu đúng thương hiệu.

## 1. Kết luận audit và thứ tự thực hiện

Có12 route legacy,13 section DOM vì explore có hero và recent riêng,8 mục điều hướng nghiệp vụ và3 utility links. Một form `discovery-form` được research-answer/live-research nâng cấp chung; đây không phải3 form độc lập. Vấn đề là phân tích kho đã có, tìm phát hiện và thu trực tiếp xuất hiện cùng ngữ cảnh, trong khi tracker nghiên cứu/CRM cùng đóng vai trò điểm bắt đầu.

Thực hiện tuần tự:

1. UI-IA: chốt một nhiệm vụ cho từng trang,5 mục chính, xử lý mọi route legacy và công cụ phụ.
2. UI-SHELL: triển khai điều hướng/context/mode của form, brand-first, giữ dữ liệu và handler; QC rồi commit/push.
3. KW-SPEC: chốt hồ sơ keyword, logic match/query và nghiệm thu theo brand thật.
4. KW-ENGINE: lưu hồ sơ theo owner/revision, preview giải thích đúng/nhầm và query plan có budget.
5. KW-COLLECT: nối query plan đã duyệt vào discovery đa truy vấn, dedupe và candidate review; chỉ chạy trên nguồn public đủ điều kiện.

Không xóa handler hoặc migration vì gộp menu; không thêm trang signals/reports khi backend chưa có. Giữ pattern bảng/panel theo Twenty và foundations Apple trên web, không mô phỏng cửa sổ native.

## 2. Điều hướng nghiệp vụ đích

| Mục chính | Nhiệm vụ duy nhất | Entry point |
|---|---|---|
| Thương hiệu | Hồ sơ đối tượng và cấu hình nhận diện | `#brands` — directory CRM hiện có |
| Theo dõi & thu thập | Monitor, cấu hình/lượt thu trực tiếp và công cụ nguồn theo quyền | `#research`, `#collect`, `#collected`, công cụ admin |
| Phản hồi | Kho bài/comment đã thu, tìm nội dung và đọc ngữ cảnh | `#conversations`, thread reader |
| Phân tích | Hỏi/tra cứu trong kho, kết quả có dẫn chứng và graph drill-down | `#explore`, `#problems`, `#graph` |
| Vấn đề & hành động | Case, action, evidence, resolution và timeline | `#crm` — case view |

Giữ URL legacy làm hợp đồng tương thích; physical view có thể dùng lại nhưng menu/breadcrumb chỉ có một cha. `activePage` vẫn là physical page cho những module hiện hữu; route name và workflow bổ sung tách biệt. Điều hướng Back/Forward không gọi thêm thao tác ghi dữ liệu.

## 3. Disposition cho mọi trang và panel

| Hiện tại | Xử lý | Đích và quy tắc |
|---|---|---|
| explore/Khám phá | Chuyển thành trang câu hỏi phân tích; bỏ vị trí landing chung | Phân tích; giữ form một bản, recent chỉ là shortcut dữ liệu |
| research/Nghiên cứu | Đổi ngữ cảnh thành monitor và lịch sử theo dõi | Theo dõi & thu thập; không phải một trang hỏi đáp thứ hai |
| problems/Vấn đề | Đổi ngữ cảnh thành kết quả phân tích/phát hiện | Phân tích; không gọi đây là case đã được doanh nghiệp xử lý |
| conversations/Hội thoại | Giữ kho dữ liệu thực | Phản hồi; reader/filters/coverage ở đây |
| thread/Chi tiết | Công cụ con theo ngữ cảnh, không menu riêng | Phản hồi; quay lại màn hình trước bằng handler hiện có |
| graph/Đồ thị | Công cụ drill-down trong Phân tích | Không mục chính; giữ canvas/filters và các deep link |
| audiences/Nhóm nghiên cứu | Công cụ nhóm nguồn nâng cao | Theo dõi & thu thập, theo quyền admin hiện có |
| sources/Nguồn dữ liệu | Công cụ quản trị connector, nhập URL và jobs | Theo dõi & thu thập, giữ quyền Admin server-side |
| crm/cases | Chuyên biệt xử lý vấn đề/hành động | Vấn đề & hành động; không lặp brand directory trong tab chính |
| crm/brands | Tách entry point cùng module dữ liệu CRM | Thương hiệu; không dựng một brand registry giả thứ hai |
| account | Utility tài khoản và preferences | Footer/sidebar utility; không trộn với nghiệp vụ |
| pricing | Utility gói/hạn mức hiện hữu | Giữ tương thích billing/đơn cũ, không mở rộng checkout |
| admin | Utility vận hành có kiểm soát quyền | Admin tabs hiện có; không giả membership/workspace mới |
| live options/output | Chuyển sang workflow thu thập riêng qua route alias | Một form được dùng lại theo mode; kết quả collection không lẫn output research |
| history/comparison/synthesis | Panel/modal của monitor hoặc phân tích | Một nơi lưu trạng thái, mở lại bằng ID; không copy kết quả vào trang mới |
| notifications/provider costs/recovery | Account/admin context tương ứng | Không đưa thành menu chính cho mọi người dùng |

Mỗi mục phải có entry point, owner role, empty/loading/error/retry, đường quay lại và test. Không có trang chỉ tồn tại trong DOM mà không có đường mở theo quyền, cũng không thêm link mở trang trống.

## 4. Form và trạng thái không chồng nhau

- Mode phân tích: đối tượng + câu hỏi + phạm vi bằng chứng; một CTA tổng hợp trong kho. Native collection có đường chuyển sang mode Thu thập, không nằm như tùy chọn dễ nhầm của CTA phân tích.
- Mode thu thập: cùng input đối tượng/câu hỏi nhưng hiển thị platform/query/time/budget/URL và CTA thu thập; Enter dùng đúng CTA. Không tự bật AI khi đổi mode.
- Kết quả phân tích và kết quả collection có workflow khác nhau, mỗi lần chỉ hiện output phù hợp; giữ underlying data để mở lại.
- CRM Brand và Case dùng chung SQL/module nhưng khác mục điều hướng; loại bỏ tab chính trùng với sidebar. Hành động “Xem vấn đề” chuyển đúng case view và giữ BrandId filter.
- Header/breadcrumb/selected nav/title phải nhất quán. Mỗi trang nghiệp vụ chỉ một mục chính có aria-current; modal công cụ không trở thành menu ngang hàng.
- Light/dark,390/768/1440, keyboard/focus/44px targets; DOM ID và các handler hiện có được giữ. Không dùng overflow hidden trên body để che bố cục lỗi.

## 5. Brand keyword profile đích

Keyword không chỉ là một ô tên brand. Một hồ sơ nhận diện có:

| Nhóm | Nội dung | Tác dụng |
|---|---|---|
| Tên chính | Canonical name và BrandId ổn định | Hiển thị/tham chiếu; không bắt mọi query đều chứa nguyên tên này |
| Alias đã xác nhận | Tên viết tắt, tên cũ, cách gọi thông dụng | Mở rộng discovery mà vẫn có chủ đích |
| Biến thể chữ | Có/không dấu, khoảng trắng, hashtag, handle | Bắt biến thể; giữ nguồn gốc từ tên nào |
| Sản phẩm/dịch vụ/điểm bán | Tên model/menu/chi nhánh, domain/kênh public đã xác nhận | Bổ sung ngữ cảnh, phân biệt tên trùng |
| Điều kiện cần | Ngữ cảnh phải có khi alias quá chung | Tránh match từ ngắn hoặc tên phổ thông một cách độc lập |
| Loại trừ theo ngữ cảnh | Tên trùng ngành/địa danh/brand khác | Không dùng một từ phủ định chung để xóa sạch bài có cả đối thủ và brand |
| Quy tắc nguồn | Nguồn, ngôn ngữ, time range, query budget và ranking hỗ trợ | Không gửi cú pháp Boolean giả sang mọi nền tảng |

Hồ sơ thuộc actor/brand, có revision, review status, người sửa và phiên bản hiệu lực. Candidate alias do model/nguồn gợi ý phải chờ duyệt; không tự thêm alias từ một comment rồi thu nhiễu theo vòng lặp.

## 6. Nhận diện và mở rộng để lấy nhiều dữ liệu đúng

1. Discovery ưu tiên recall: tên chính, từng alias, handle/hashtag, sản phẩm có ngữ cảnh; truy vấn trung tính để lấy cả khen và chê, không chỉ các từ “lừa đảo/lỗi/tệ”.
2. Tạo query độc lập theo từng ý định, nguồn và time/ranking khả dụng; giới hạn tổ hợp thay vì nhân tất cả keyword với mọi tính từ.
3. Canonicalize URL/ID và gộp kết quả giữa query; giữ query đã tìm thấy và chi phí để đo marginal yield.
4. Candidate match ưu tiên precision: ranh giới token/phrase, context, URL/kênh, nhiều brand, nguyên văn và bản chuẩn hóa tách biệt.
5. Kết quả `Related/Ambiguous/Unrelated` có lý do/evidence. Fuzzy match chỉ là tín hiệu hỗ trợ; tên ngắn/đa nghĩa không tự đủ để nhận diện.
6. Đọc comment/reply không chứa tên brand khi parent/post đã được xác nhận liên quan; không bắt mọi reply lặp tên thương hiệu.
7. Không gán toàn bộ comment trong bài so sánh nhiều brand cho một brand; match target theo đoạn/ngữ cảnh và chuyển mơ hồ sang review.
8. Thu bài/query có yield tốt trước nhưng vẫn giữ exploration budget để không mất các cách gọi mới. Budget request/comment/chi phí là ràng buộc; không tuyên bố đã tìm mọi bài.

Điểm cần sửa khi triển khai: `ResearchPlanning.BrandSearchQuery` hiện thêm Focus vào SearchQuery nếu thiếu. Khi query là alias, việc luôn thêm canonical name có thể thu hẹp sai. Cần immutable keyword-profile snapshot được server xác nhận và đường query compiler riêng; không thêm cờ client để bỏ kiểm tra scope.

Độ phủ search và độ đầy đủ comment của bài đã biết đo riêng. Precision đo bằng mẫu được gán nhãn; recall chỉ ước lượng trên reference corpus đã biết, không lấy search result count làm tổng số bài của nền tảng.

## 7. Các lô triển khai và nghiệm thu

| Lô | Đầu ra | Gate |
|---|---|---|
| UI-IA/SHELL | Route matrix,5 mục chính, context navigation, form workflows và CRM section bridge |12 route legacy + alias đi đúng nơi; không mất dữ liệu/handler; browser/SQL regression |
| KW-PROFILE | SQL profile theo owner/revision; form alias/context/exclusions; preview match/query | Cross-owner404, CSRF,409 giữ draft; không gọi nguồn/AI chỉ để preview |
| KW-DISCOVERY | Query planner theo capability, immutable snapshot, dedupe, budget và candidates | Không rò profile; retry không nhân run/usage; canonical name không làm hỏng query alias |
| KW-REVIEW | Duyệt đúng/nhầm; yield/precision theo query; đề xuất alias có người duyệt | Gold set brand thật, không chỉ fixtures; wrong-brand không làm tăng metric |

Các case bắt buộc: tên chung/tên ngắn; có/không dấu; substring false positive; brand trong URL nhưng không trong text; bài so sánh; reply không nhắc tên; alias bị đổi khi job đang chạy; cùng URL qua nhiều query; source không hỗ trợ time/sort; source chặn; query lặp; actor đổi trong lúc preview; content bị gỡ.

## 8. Phân công và bằng chứng

Gemini triển khai 8 task UI theo brief riêng, chỉ new presentation JS/CSS. Codex sở hữu router/index/CRM integration, backend keyword contract, impact checks, tests/QC và commits. Không gửi `.env`, `.secrets`, session nguồn hay dữ liệu thực tế cho Gemini. Không copy React/Twenty core vào vanilla frontend.

Apple references đã đối chiếu cho web: `layout.md › Visual hierarchy` — “Group related items to clearly express related information or functions”; `searching.md › Best practices` — “Clearly display the current scope of a search”; accessibility, typography/color, sidebar, lists/tables và entering-data. Đo thực tế contrast/target/overflow khi nghiệm thu; không suy từ screenshot.

Twenty: [semantic tokens và scoped theming](https://docs.twenty.com/ui/theming). Query compiler phải theo contract nguồn; ví dụ [YouTube search.list](https://developers.google.com/youtube/v3/docs/search/list) có q/filter riêng, không đồng nghĩa web search của mọi nguồn hỗ trợ cùng cú pháp.

Người dùng đã chọn **AWS, FPT Software, FPT University**. [Hồ sơ keyword và challenge cases](../design/brand-keywords-aws-fpt.vi.md) phân biệt tên tập đoàn, đơn vị, tên trùng và domain. Các mẫu logic ghi rõ mô phỏng; không tạo comment hoặc kết luận thật về doanh nghiệp và không tự bắt đầu crawl thiếu scope/access.

## 9. Backlog keyword theo thứ tự triển khai

Cập nhật lô KW-PROFILE: **KW-01–04 đã triển khai**, KW-05 có query preview/capability/budget và execution một query/nguồn qua API. **KW-06 đã có snapshot bất biến cho live worker**; **KW-07–12 chưa triển khai**. [Hợp đồng collection snapshot](../architecture/brandtracker-brand-collection-api.v1.md) nêu rõ UI/lịch theo dõi hiện còn legacy. [API](../architecture/brandtracker-brand-identity-api.v1.md) và [QC](../architecture/brandtracker-brand-identity-qc-2026-11-07.vi.md) là bằng chứng chi tiết. Không ghép dữ liệu keyword vào `Brand.description` hoặc localStorage rồi gọi đó là cấu hình thu thập đã lưu.

| ID | Chủ trì | Việc cần làm | Nghiệm thu cụ thể |
|---|---|---|---|
| KW-01 | Codex | Chốt DTO/schema `BrandIdentityProfile`, aliases có loại/rule, domains, context và exclusions; owner/brand/revision | Spec và migration review; không đổi tên assembly/job persisted |
| KW-02 | Codex | API GET/PUT profile theo owned BrandId, CSRF, revision, validation và audit | Hai actor + Admin không đọc/sửa profile của nhau; retry giống nhau không tạo audit lặp;409 giữ draft |
| KW-03 | Codex | Normalization Unicode, token/phrase boundary, domain suffix và explainable matcher | AWS đa nghĩa, FPT cha/con, tên không dấu, URL lookalike, nhiều brand và parent context có test độc lập |
| KW-04 | Gemini/Codex QC | Dialog Nhận diện mở từ thẻ thương hiệu: aliases/context/domains, preview Related/Ambiguous/Unrelated | Một entry point trong Thương hiệu, không tạo menu riêng; preview không gọi AI/nguồn; keyboard, lỗi lưu và actor switch |
| KW-05 | Codex | Query compiler theo capability nguồn, dedupe seed, per-source budgets và preview | Alias query không bị thêm canonical name vô điều kiện; unsupported sort/time hiện rõ; không nhân Cartesian queries |
| KW-06 ✓ | Codex | Snapshot profile revision/query plan khi tạo run; worker nhận snapshot do server xác nhận | Sửa profile giữa run không đổi scope đã duyệt; client không thể bỏ qua brand scope; job cũ tương thích |
| KW-07 | Codex | Hợp nhất post theo source ID/canonical URL, lưu nhiều discovery observations | Một post ở ba query chỉ tải một lần; giữ ba provenance; retry/resume không trừ lượt lặp |
| KW-08 | Codex | Thu comment/reply theo post đã xác nhận; checkpoint và partial coverage | Reply không tên vẫn được đọc đúng context; parent thiếu/nhiều target vào review; không đánh complete khi bị cap/chặn |
| KW-09 | Gemini/Codex QC | Bộ lọc related/ambiguous và màn hình review trong Phản hồi | Nhãn/lý do và đoạn liên quan rõ; không tự gán mọi comment cho brand của toàn bài so sánh |
| KW-10 | Codex + reviewer nghiệp vụ | Dataset ba brand từ dữ liệu thực có quyền dùng, nhãn độc lập/adjudication | Tách development/holdout; đo từng brand/source; không lấy 20 câu mô phỏng làm benchmark nguồn thật |
| KW-11 | Codex | Dashboard vận hành query yield, duplicate rate, coverage gaps và budget | Unique relevant yield thay raw result count; có mẫu review và khoảng chưa biết; không tự tuyên bố recall toàn nền tảng |
| KW-12 | Codex | Pilot giới hạn ngân sách, source access, rollout và rollback | Bắt đầu một nguồn đã kiểm chứng rồi mở rộng Facebook/TikTok/YouTube; lỗi nguồn không mất dữ liệu; rollback không xóa hồ sơ |

Đề xuất gate pilot để thẩm định: precision của nhóm tự chấp nhận Related tối thiểu95% trên holdout có nhãn (báo cả cỡ mẫu/khoảng tin cậy); nếu chưa đạt thì chuyển candidate sang review. Đây là **mục tiêu**, chưa có kết quả đo. Recall đo riêng trên tập bài đã biết; không đặt mục tiêu100% mọi mạng xã hội. Nâng số comment/bài chỉ khi checkpoint, budget và coverage đã kiểm chứng.

## 10. Trạng thái bàn giao

UI-IA/SHELL đã triển khai và được kiểm chứng trong [báo cáo QC](../architecture/brandtracker-ui-consolidation-qc-2026-11-07.vi.md). KW-01–04 đã có SQL/API, matcher giải thích và dialog Nhận diện trong Thương hiệu. KW-05 có preview và API execution một query/nguồn; KW-06 chụp profile/query plan bất biến trong SQL cùng usage/run và worker dùng snapshot. Form UI/lịch TopicFollow vẫn legacy. Tiếp theo là KW-07 discovery đa query/dedupe/provenance, rồi nối UI chọn hồ sơ bằng hợp đồng đã QC. Xem [API snapshot](../architecture/brandtracker-brand-collection-api.v1.md) và [plan KW-06](2026-11-07-brand-collection-snapshot.vi.md).

```mermaid
flowchart LR
    B[Thương hiệu] --> C[Theo dõi và thu thập]
    C --> F[Phản hồi và ngữ cảnh]
    F --> A[Phân tích có bằng chứng]
    A --> I[Vấn đề và hành động]
    I --> R[Kết quả xử lý]
    R --> C
    B --> K[Hồ sơ SQL: alias, context, domain]
    K --> S[Snapshot SQL: API live opt-in]
    S --> C
    S -. Đa query/dedupe: KW-07 .-> F
```

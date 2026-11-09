# Admin B2B với Twenty UI

Ngày 09/11/2026. Baseline `95ee6600d078f7a21f61342ee1c47f8b0fb6c163`. Triển khai theo [kế hoạch đã chốt](../plans/2026-11-09-gitnexus-plan-twenty-admin-workspace-rebuild.md), digest `sha256:1294028dab5b9dacff3ef30b07aede4db9c3a51754c52772dbea38d7123aac07`. Yêu cầu mới thay quyết định dùng Minia trước đây. BrandTracker tiếp tục là ứng dụng chính.

## Kết quả và bản đồ trang

Mở `/#admin` bằng tài khoản Admin. Khung mới có sidebar theo nhóm nghiệp vụ, tìm mục điều hướng, breadcrumb, toolbar, menu tài khoản, giao diện sáng/tối và menu mobile. Mỗi chức năng có route riêng; form và node nghiệp vụ không bị dựng lại khi chỉ đổi trang.

| Trang | Route | Chức năng hiện hữu được giữ |
|---|---|---|
| Tổng quan | `/#admin` | KPI từ SQL, sáu biểu đồ và bảng số liệu, trạng thái vận hành |
| Khách hàng | `/#admin/customers` | Tìm kiếm/phân trang, khóa/mở khóa, vai trò, mã khôi phục |
| Gói dịch vụ & ưu đãi | `/#admin/plans` | Tạo/sửa gói nháp, giá, hạn mức và ưu đãi |
| Đơn hàng | `/#admin/orders` | Bộ lọc, phân trang, thời hạn và thu hồi quyền có lý do |
| Đối soát thanh toán | `/#admin/payments` | Dữ liệu giao dịch, xem trước quyền sẽ cấp, xác nhận hoặc ghi nhận xử lý ngoài hệ thống |
| Nhật ký quản trị | `/#admin/audit` | Thời gian, hành động, căn cứ, người thực hiện và đối tượng |
| Mô phỏng giá gói | `/#admin/operations` | Số liệu 30 ngày và kịch bản dựa trên giả định nhập rõ |
| Cấu hình dữ liệu & AI | `/#admin/system-config` | Bản nháp, kiểm tra, xuất bản, hoàn tác và nhóm chỉ đọc cần khởi động lại |
| Đánh giá & chi phí | `/#admin/measurement` | Phạm vi mẫu, mức hữu ích và phần chi phí đã biết |
| Nhật ký AI | `/#admin/ai-calls` | Bộ lọc/phân trang, usage/token, trạng thái HTTP/provider |
| Email thông báo | `/#admin/email` | Trạng thái SMTP, hàng đợi và lịch sử gửi |

Khách hàng, đơn hàng, thanh toán và audit dùng bảng rõ cột; các thao tác hiện hữu được đặt trong phần chi tiết. Bảng có control chỉnh sửa dùng bộ lọc server hiện có, tránh thêm bộ lọc cục bộ làm mất trạng thái nhập. Các bảng chỉ chứa giá trị có thể lọc trên tập bản ghi của trang hiện tại. Số không và dữ liệu chưa ghi nhận được phân biệt.

Nguồn, lịch thu thập và khôi phục phiên tiếp tục ở `/#sources`, liên kết từ sidebar Admin. Không tạo trang thu thập trùng lặp. Dashboard không tự crawl, phân tích AI, thay giá, cấp quyền hay xuất bản cấu hình khi mở trang.

## Thành phần Twenty được dùng thật

Đã khảo sát [Twenty upstream](https://github.com/twentyhq/twenty) tại commit `f46eb8d9a44d3b461f0b5843073ef1303e5fbd76`, kiểm tra SKILLS.md và ranh giới package. Các skill tạo app Twenty dùng cho app cài vào Twenty; không thay thế kiến trúc native BrandTracker trong đợt này.

Giao diện mới dùng package **`twenty-ui@2.56.0`** được khóa phiên bản, React/React DOM **19.3.1**, TypeScript và esbuild. Dùng ThemeProvider, Button/LightButton/IconButton, SearchInput, Avatar, Badge/Tag, Dropdown, Tooltip và hệ icon của thư viện. ThemeProvider không ghi theme vào root toàn app. Package nguồn main có phiên bản 2.57.0; hợp đồng API triển khai được kiểm chứng với declaration của package đã cài 2.56.0.

`twenty-ui` có giấy phép MIT riêng. Không sao chép mã frontend/server AGPL hoặc phần thương mại của Twenty. License các dependency được đóng gói trong `frontend/public/admin/THIRD_PARTY_LICENSES.txt`; chi tiết tại [third-party notices](../../THIRD_PARTY_NOTICES.md). Charts tiếp tục dùng Apache ECharts hiện có, với typography/palette/tooltip/animation được đồng bộ. Thư viện Twenty UI được chọn không cung cấp API chart thay thế tương đương; không trình bày ECharts như chart được copy từ Twenty.

## Cấu trúc và quy trình build

| Vị trí | Trách nhiệm |
|---|---|
| `frontend/admin/src/AdminShell.tsx` | Khung điều hướng, 11 slot ổn định, menu, theme, focus và loading/error/status |
| `frontend/admin/src/RecordTable.tsx` | Bảng semantic, giá trị an toàn và cell chứa node native còn handler |
| `frontend/admin/src/admin-theme.css`, `admin-modules.css` | Tokens/layout và trình bày toàn bộ module trong scope Admin |
| `frontend/admin/src/main.tsx` | React root API và lifecycle bảng/khung |
| `frontend/public/admin-workspace.js` | Kiểm tra actor/role/route, tải bundle, nối các module và thông báo |
| `frontend/public/admin-integration.css` | Chỉ thay workspace chrome trong trạng thái Admin được phép |
| `frontend/public/admin/` | Bundle JS/CSS và dependency notices được phục vụ local |
| `frontend/admin/build-manifest.json` | Hash mã nguồn, dependency lock và bundle để phát hiện bản build cũ |

```bash
npm --prefix frontend/admin ci
npm --prefix frontend/admin run check
npm --prefix frontend/admin run build
node frontend/tests/admin-workspace-ui.cjs
./scripts/dev.sh test
```

Bundle được quản lý cùng mã nguồn để .NET/Docker phục vụ trực tiếp. Node/npm cần khi thay UI và tạo lại bundle. Docker không tải dependency UI từ CDN lúc người dùng mở trang. Build giữ lockfile và notice; bước PostCSS nâng named layer của Twenty bằng AST để class có độ ưu tiên đúng khi tích hợp với CSS unlayered hiện hữu. Cấu trúc layer thay đổi sẽ làm build dừng để kiểm tra; lỗi cú pháp CSS được coi là lỗi build. Kiểm thử artifact phát hiện source/lock/bundle lệch nhau.

Controller di chuyển node đã bind một lần vào slot React để giữ form, listener và quyền API. React không serialize hoặc dựng lại nội dung của slot. Thay actor/thu hồi vai trò làm hủy giao diện đã mount và xóa các mã khôi phục đang hiển thị; bundle tải muộn không được mount nếu role/actor/route đã đổi. Backend vẫn kiểm tra quyền, CSRF, revision và quyền sở hữu CRM theo hợp đồng cũ; Admin không được thêm quyền đọc CRM của người khác.

## Gỡ Minia

Đã gỡ **1.642 file được theo dõi** của template khỏi sản phẩm: shell, CSS/JS, thư viện/font, compiled HTML và importer/test mẫu không còn áp dụng. Template nguồn `Minia_Template` do chủ dự án cung cấp và tài liệu lịch sử vẫn được giữ. Không còn đóng gói `AdminTemplates/**/*.html` vào API.

Đường dẫn `/api/admin/template/...` giữ response retirement sau kiểm tra quyền: guest 401, Member 403, Admin hợp lệ 410; tài khoản bị khóa 401. Endpoint không đọc file template. Các tài nguyên static Minia cũ trả 404. Kiểm thử mẫu được đổi thành kiểm thử retirement/auth thay vì tiếp tục yêu cầu demo còn tồn tại.

## Giao việc trực tiếp cho Gemini và QC

Gemini **4 Argon High**, effort high, chạy trực tiếp qua Antigravity `agy` trong workspace UI riêng và tự ghi bốn file, kiểm tra TypeScript. T01–T08 bao gồm shell, điều hướng, slot/module bridge contract, bảng, widget/form/chart treatment, trạng thái, responsive/dark và accessibility. [Brief](../design/2026-11-09-gemini-argon-twenty-admin-brief.md) và [biên nhận model, trạng thái, hash file](../design/2026-11-09-gemini-argon-twenty-admin-receipt.json).

Lần khởi chạy đầu bị từ chối đọc file và chưa ghi UI. Tiếp tục cùng cuộc hội thoại với quyền sửa workspace đã được giao, model giữ `gemini-4-argon-high`, kết quả **SUCCESS**, không có denied actions trong lượt triển khai. Đây là source được Gemini ghi trực tiếp, không phải đề xuất rồi Codex tự viết thay. Context chỉ gồm hợp đồng, token, markup/CSS tĩnh và package declaration; không gửi secrets hoặc corpus khách hàng.

Codex kiểm tra độc lập, nối backend/UI và sửa các lỗi QC: xung đột cascade của nút, thông báo nổi cũ che thao tác, phản hồi làm mới thuộc trang trước, bộ lọc kép trên bảng có form, nhãn/breadcrumb/icon trùng và landmark main lồng nhau. Biểu đồ giữ số liệu/denominator/unknown; không tự đổi chi phí chưa biết thành 0 hoặc gọi “tiền đã nhận” là MRR/lợi nhuận.

GitNexus đã cảnh báo các loader nghiệp vụ CRITICAL với hai điểm gọi trực tiếp mỗi loader; cầu nối navigate cũ HIGH với hai điểm dùng. Các caller/luồng được đối chiếu nguồn và browser trước khi sửa. Một lần index incremental trả UID/cạnh không khớp nguồn; không dùng kết quả đó để commit, đã rebuild đầy đủ bằng cùng CLI1.6.12/schema4 và kiểm tra lại status/context. Staged gate commit UI `d9da7fa` nhận đủ 205 symbol/38 flow, không partial/truncated; một số flow suy đoán qua tên chung được kiểm tra lại từ nguồn. Gate gỡ template nhận 8 symbol, 0 flow và 1.643 file thay đổi, gồm notices và tests.

## Kiểm thử và vận hành

Full suite đạt **848 .NET/SQL, 40 JavaScript và 62 evaluation tests**, không skip. Kiểm thử retirement gồm role/session/disabled account và không lộ file. Kiểm thử artifact mới kiểm tra source/lock/bundle/notice khớp nhau. Typecheck/build từ clean npm install đạt; build cuối không có cảnh báo cú pháp.

Browser fixture đạt 11 trang riêng, thao tác khóa/mở và mã khôi phục, tạo gói nháp, giữ form khi chuyển trang, lỗi conflict vẫn giữ ghi chú, payment preview trước apply, config revision và nhóm chỉ đọc. Có kiểm tra nhãn dạng HTML không thực thi; không ghi dữ liệu lúc mount; deep link/reload/back-forward; tìm điều hướng bỏ dấu; menu/Escape/focus; zoom 200%; 390/768/1440 trong light/dark. Bundle tải chậm sau khi actor bị thu hồi không được mount. Ca lỗi thông báo che nút thất bại trước bản sửa và đạt sau bản sửa.

Hồi quy workspace navigation đạt 42 tổ hợp; collection workspace và các view sàng lọc/config/graph đều đạt. Một assertion ban đầu đếm cả alert trong trang đang hidden; đã đối chiếu DOM và sửa fixture kiểm tra trạng thái nhìn thấy. Ca tải bundle cần đổi URL query để tạo navigation thực, vì đổi hash cùng URL không tải lại app; sau điều chỉnh fixture đã kiểm chứng đúng ranh giới async.

Trước triển khai đã tạo SQL COPY_ONLY backup **23.195.648 byte**, checksum và RESTORE VERIFYONLY đạt; không có crawl Running/Queued. Không reset volume hoặc thay schema trong release UI này. Docker build/deploy và health/ready đạt. Smoke thật đọc đủ 11 trang, 8 nhóm cấu hình, bảng/biểu đồ, bundle phục vụ khớp byte, assets cũ 404/template 410; không lỗi JavaScript, không có request ghi phát sinh khi mở/chuyển trang. Không chạy crawl bên ngoài hoặc AI tính phí.

Độ tương phản semantic text/panel được đo trong browser: light primary **18,08:1**, muted **5,38:1**; dark primary **16,39:1**, muted **5,77:1**. Kiểm tra này không chứng nhận toàn bộ thành phần bên thứ ba theo mọi trạng thái trợ năng.

Corpus trước/sau giữ **937 Contents, 13 CrawlRuns, 8 WorkspaceContentGrants, 0 AnalysisRuns, 0 ProblemMentions**. Các thay đổi dữ liệu trong browser fixture là giả lập; kiểm thử API dùng SQL disposable. Kho chính chỉ được đọc trong smoke, ngoài đăng nhập và vận hành hệ thống vốn có.

## Giới hạn sản phẩm còn lại

Đợt này thay giao diện Admin và nối đầy đủ các chức năng hiện có. Các native form/controller nghiệp vụ được giữ để bảo toàn hành vi; đây không phải chuyển toàn app sang React hay triển khai backend Twenty. Cấu hình secret/nguồn cần khởi động lại tiếp tục chỉ đọc theo quyền backend hiện tại. Quyền tenant/team, SSO, mở bán, AWS staging và độ phủ nguồn thực vẫn cần các release chức năng riêng; UI mới không tự chứng nhận sản phẩm đã đủ điều kiện mở bán.

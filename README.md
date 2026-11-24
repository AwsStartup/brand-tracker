# BrandTracker

**Theo dõi vấn đề. Cải thiện thương hiệu.**

**Windows không Docker:** [cấu hình SQL Server local và lệnh setup/start/stop](docs/operations/local-windows.vi.md). Stack đã kiểm chứng trên SQL Server 2019 tại `http://127.0.0.1:5188`.

**Crawl đa cổng (17/11):** đã thêm gateway dự phòng process/HTTP và bridge Agent Reach pin commit, giữ checkpoint/budget/quyền dữ liệu hiện có. [Phân tích toàn project và phạm vi tích hợp](docs/architecture/brandtracker-agent-reach-audit-2026-11-17.vi.md) · [Cài đặt và vận hành](docs/operations/crawl-gateways.vi.md). Module mặc định tắt; Agent Reach bổ sung discovery/metadata, chưa thay crawler bình luận Facebook/TikTok/Threads.

**Tool từ research:** đã bổ sung adapter Facebook GraphQL, TikTok-Api, AsyncPRAW và connector Evil0ctal v5, có nhập cookie và venv riêng không Docker. [Quyết định tích hợp từng repo](docs/architecture/crawl-research-integration-2026-11-17.vi.md) · [Cấu hình, bật/tắt và kiểm thử](docs/operations/crawl-tools.vi.md). Chỉ bật provider sau khi có cookie/API phù hợp; chưa xác minh dữ liệu live khi thiếu credential.

BrandTracker thu gom bài viết, bình luận và phản hồi về **thương hiệu, doanh nghiệp và cá nhân có thương hiệu**; liên kết vấn đề với bằng chứng gốc và đề xuất cách cải thiện có thể kiểm chứng. Sản phẩm tập trung vào phản hồi về sản phẩm, dịch vụ, vận hành, truyền thông và hoạt động nghề nghiệp công khai.

Luồng chính: **chọn đối tượng → thu gom hội thoại → xác định vấn đề → đối chiếu bằng chứng/phản chứng → đề xuất giải pháp → theo dõi tiếp**. Tìm ý tưởng startup và nghiên cứu thị trường tổng quát đã ra khỏi phạm vi sản phẩm.

## Hội thoại và phòng lab dữ liệu

Phòng lab có thanh tìm điểm trên tập đang hiển thị, phím `/`, lịch sử điểm trước/sau và lệnh camera. Trong 3D, điểm chọn cùng lân cận được làm nổi, nhãn gắn theo camera và đổi màu giữ nguyên vị trí. [Kế hoạch nâng cấp phòng lab](docs/plans/2026-11-08-gitnexus-plan-premium-graph-lab.md). [Phạm vi và QC bản đầu](docs/architecture/brandtracker-premium-graph-lab-qc-2026-11-08.vi.md).

Mở bài trong **Phản hồi → Đồ thị bằng chứng → Phòng lab** để khám phá bài viết và cây reply, đọc lời gốc, ghim đối chiếu, lọc cảm xúc/tương tác/thời gian, truy vết liên kết và chuyển 2D/3D. Chọn **Nhãn người duyệt → Thương hiệu** trong bộ lọc để tải nhãn đã lưu của các phản hồi trong đồ thị. Có lớp màu cảm xúc người duyệt và bộ lọc trạng thái, quyết định, liên quan, ý định, thẻ. Nhãn còn hiệu lực, nguồn đã đổi và chưa có nhãn được hiển thị riêng. [Hướng dẫn và QC nhãn đồ thị](docs/architecture/brandtracker-graph-review-labels-qc-2026-11-08.vi.md).

Chỉ số nguồn thiếu hiện “Chưa có”, không biến thành 0. Ghim và cách xem được giữ trong phiên; mọi thống kê giới hạn ở tập đã tải.

Trong **Đối chiếu**, chọn **Sàng lọc … phản hồi đã ghim** để chuyển đúng các bình luận gốc, tách theo từng bài và gộp các nút trùng dẫn chứng. Ghim không tự duyệt nhãn. Banner cho biết tập đã chọn; chỉ phản hồi được duyệt đưa vào trong tập này mới được chốt cho AI. **Mở toàn bộ bài** là thao tác riêng và xóa bản chốt cũ. [Luồng chọn → sàng lọc → AI và hợp đồng API](docs/architecture/brandtracker-evidence-selection-qc-2026-11-08.vi.md).

Ở tab **Sàng lọc**, chọn thương hiệu và lưu đánh giá; xác nhận bài gốc/câu cha để chốt bằng chứng trước AI. Tab **Phân tích** trong hội thoại hoặc phòng lab dùng đúng bản chốt, giữ dẫn chứng và phản chứng. Admin có trang **`/#admin/system-config`** để quản lý phiên bản chính sách đồ thị/sàng lọc, kiểm tra, xuất bản và hoàn tác. Các nhóm cần restart/chưa triển khai được ghi rõ.

[Ánh xạ tính năng GitNexus và kế hoạch Lab](docs/design/2026-11-08-data-lab-gitnexus-mapping.vi.md) · [Phạm vi triển khai, QC và hướng dẫn](docs/architecture/brandtracker-evidence-lab-qc-2026-11-08.vi.md).

## Dashboard quản trị Twenty UI

Mở `/#admin` bằng tài khoản Admin để dùng giao diện B2B với thư viện **Twenty UI 2.56.0** và React 19.3.1. Có 11 trang riêng cho tổng quan, khách hàng, gói dịch vụ, đơn hàng, đối soát, nhật ký, mô phỏng giá, cấu hình dữ liệu/AI, đánh giá/chi phí, nhật ký AI và email. Bảng quản trị giữ các thao tác thực; biểu đồ dùng số liệu SQL và có bảng số liệu để đối chiếu. Hỗ trợ tải lại, quay lại/tiến tới, mobile, dark mode và bàn phím. Minia cùng thư viện trang mẫu đã được gỡ khỏi bản sản phẩm. [Thiết kế, phạm vi và QC](docs/architecture/brandtracker-twenty-admin-qc-2026-11-09.vi.md).

Sau khi sửa UI Admin: chạy `npm --prefix frontend/admin ci`, `npm --prefix frontend/admin run check` và `npm --prefix frontend/admin run build` trước khi build Docker. Bản bundle và manifest được quản lý cùng mã nguồn; kiểm thử sẽ phát hiện bundle chưa cập nhật.

Trong **Theo dõi & thu thập → Nguồn & vận hành**, Admin có bảng **Tiến độ thu thập** để xem lịch sử, dừng và tiếp tục từ phần đã lưu. Phiên bị gián đoạn hoặc chờ nguồn mặc định tự khôi phục tối đa 3 lần trong 6 giờ, giữ ngân sách đã dùng; phiên cần đăng nhập/xác minh và phiên con tìm trực tiếp cần xử lý riêng. UI do Gemini 4 Argon High triển khai, Codex tích hợp và QC. [Hướng dẫn, giới hạn và kiểm thử](docs/architecture/brandtracker-crawl-recovery-qc-2026-11-09.vi.md). Admin có thể xuất bản chính sách khôi phục theo phiên bản và xem số phiên theo nguồn tại `/#admin/system-config`; phiên đang chạy giữ giới hạn đã chốt. [Chính sách và số liệu vận hành](docs/architecture/brandtracker-recovery-policy-qc-2026-11-09.vi.md).

## Chạy ngay trên Mac M1

Docker Desktop đang chạy, từ root repo:

```bash
./scripts/dev.sh up
./scripts/dev.sh status
```

Mở **http://127.0.0.1:5188**. Admin bootstrap nằm trong `.secrets/local-admin.txt`; mật khẩu SQL/API key nằm trong `.env`. Cả hai đều bị gitignore. SQL Server Developer chạy qua Docker tại `127.0.0.1:14333`, database `BrandTracker`; dữ liệu và Data Protection có volume riêng. `./scripts/dev.sh down` dừng stack và giữ dữ liệu. [Hướng dẫn đầy đủ cho Mac, SQL, test và debug host](docs/operations/local-macos.vi.md).

Mở **http://127.0.0.1:5188/#brands** để tạo hồ sơ thương hiệu; **/#crm** để xử lý vấn đề, hành động, nguồn bằng chứng và kết quả. Dữ liệu CRM lưu trong SQL theo tài khoản; giao diện bảng/board và lịch sử dùng dữ liệu thật. [Hợp đồng CRM](docs/architecture/brandtracker-crm-api.v1.md) và [nghiên cứu thiết kế Twenty/Apple](docs/design/brandtracker-crm-design-research-2026-11-07.vi.md).

UI có 5 khu vực chính: **Thương hiệu → Theo dõi & thu thập → Phản hồi → Phân tích → Vấn đề & hành động**. Trong Thu thập, chọn **Thu thập mới** để tìm trực tiếp; trong Phân tích, đặt câu hỏi trên kho đã có. Đồ thị, kết quả và công cụ nguồn nằm trong phân hệ tương ứng. [Bản đồ màn hình và kế hoạch keyword](docs/plans/2026-11-07-ui-consolidation-brand-keywords.vi.md) phân biệt phần triển khai với các lô tiếp theo.

UI/motion đã đồng bộ trong [UI05](docs/plans/2026-11-07-enterprise-ui-motion.vi.md): các trang thu thập, phản hồi, hội thoại, nhóm nguồn và tiện ích dùng cùng giao diện CRM; animation theo trạng thái tìm/tải thực tế. [Báo cáo QC](docs/architecture/brandtracker-enterprise-ui5-qc-2026-11-07.vi.md) ghi phạm vi nghiệm thu.

Trong thẻ thương hiệu, chọn **Nhận diện** để cấu hình tên chuẩn, alias, ngữ cảnh và tên miền; lưu hồ sơ SQL theo tài khoản và revision. Có mẫu AWS/FPT Software/FPT University, kiểm tra nhận diện có giải thích và xem trước truy vấn theo nguồn. **API live đã hỗ trợ tùy chọn dùng hồ sơ đã duyệt qua snapshot bất biến**; form UI và lịch theo dõi hiện vẫn dùng Focus/query cũ. Chế độ snapshot chạy một query/nguồn; đa query/dedupe là lô tiếp theo. [Hợp đồng collection snapshot](docs/architecture/brandtracker-brand-collection-api.v1.md). Xem [API nhận diện](docs/architecture/brandtracker-brand-identity-api.v1.md) và [QC](docs/architecture/brandtracker-brand-identity-qc-2026-11-07.vi.md).

## Thư mục dự án

```text
backend/               C# API, domain, infrastructure, migrations và xUnit
frontend/public/       HTML, CSS, JavaScript, fonts và vendor assets
frontend/tests/        JavaScript unit tests và browser tests
infra/docker/          Dockerfile và cấu hình local Apple Silicon
docs/product/          Phạm vi và đặc tả BrandTracker hiện hành
docs/architecture/     Kiến trúc, schema, audit kỹ thuật
docs/operations/       Cách chạy, nguồn dữ liệu, Docker, backup và recovery
docs/research/         Pipeline bằng chứng, retrieval và evaluation
docs/design/           Nghiên cứu UI, design system và các lô Gemini
docs/plans/            Kế hoạch triển khai và quyết định tích hợp
docs/archive/          Roadmap, báo cáo và designs lịch sử
scripts/               Lệnh phát triển và smoke scripts
tools/                 Native search, evaluation, ML tùy chọn và dev helpers
evaluation/            Dataset và kết quả đánh giá tổng hợp
third-party/           Nguồn bên thứ ba và thông tin license
artifacts/             Output sinh ra, không đưa vào Git
```

Frontend hiện được ASP.NET phục vụ chung origin với API, không cần chạy Node server riêng. Hướng dẫn từng phần: [backend](backend/README.md), [frontend](frontend/README.md), [infrastructure](infra/README.md), [tools](tools/README.md).

## Tài liệu cần đọc

- [Phạm vi BrandTracker hiện hành](docs/product/brandtracker-product-scope.vi.md) — nguồn ưu tiên khi tài liệu cũ mâu thuẫn.
- [Bản đồ chức năng enterprise và 13 flow](docs/product/brandtracker-enterprise-functional-blueprint.vi.md) — B2C Việt Nam, public feedback Facebook/TikTok/YouTube, khen/chê theo khía cạnh, tín hiệu sớm và vòng xử lý giải pháp; phân biệt chức năng hiện có với thiết kế đích.
- [Kế hoạch triển khai public feedback](docs/plans/2026-11-07-enterprise-public-feedback-roadmap.vi.md) — các gate nguồn dữ liệu, backlog theo phụ thuộc, phân công Gemini/Codex, nghiệm thu và AWS staging.
- [UI và keyword](docs/plans/2026-11-07-ui-consolidation-brand-keywords.vi.md) — nơi duy nhất của mỗi màn hình và flow; [hồ sơ AWS/FPT Software/FPT University](docs/design/brand-keywords-aws-fpt.vi.md) và các mẫu nhận diện tùy chọn.
- [Phân tích chi tiết toàn project](docs/architecture/brandtracker-project-audit-2026-11-07.vi.md) — kiến trúc, dữ liệu, AI, UI, bảo mật, chất lượng và ưu tiên.
- [Thiết kế CRM hiện hành và roadmap](docs/design/brandtracker-crm-design-research-2026-11-07.vi.md) — giữ BrandTracker làm ứng dụng chính, chọn lọc Twenty/Apple và triển khai theo lô.
- [Phân tích tích hợp Twenty CRM và AWS](docs/plans/2026-11-07-gitnexus-plan-twenty-crm-aws-integration.md) — tài liệu nền về phiên bản pin, license, workspace, đồng bộ và AWS; quyết định native CRM mới được ưu tiên.
- [Lô UI giao Gemini, Codex QC](docs/plans/2026-11-07-gemini-ui-batch-01.vi.md) — 7 task UI và ranh giới thay đổi.
- [Kết quả triển khai và QC UI](docs/architecture/brandtracker-gemini-ui-qc-2026-11-07.vi.md) — lô sửa, kiểm thử browser/SQL, số đo tương phản và ảnh thực tế.
- [QC hệ thống UI](docs/architecture/brandtracker-ui-consolidation-qc-2026-11-07.vi.md) — 5 phân hệ, mode collection/analysis, keyboard, quyền và hồi quy.
- [QC luồng CRM lưu thật](docs/architecture/brandtracker-native-crm-qc-2026-11-07.vi.md) — SQL, quyền sở hữu, xung đột, lỗi mạng và trình duyệt.
- [Chuyển nhận diện và tương thích](docs/operations/brandtracker-rename-migration.vi.md) — cấu hình mới, database/job cũ và các tên kỹ thuật được giữ.
- [Mục lục tài liệu kỹ thuật](docs/README.md).

## Những gì có trong code

| Khối | Khả năng hiện có |
|---|---|
| Thu gom | Adapter Reddit live/archive, YouTube, Hacker News, Facebook, Threads, TikTok; URL batch/file import, checkpoint, budget, retry và resume |
| Nhận diện | Hồ sơ keyword theo brand/owner/revision, lịch sử, matcher giải thích, query preview và snapshot opt-in cho live worker; form UI/lịch theo dõi chưa nối |
| Bằng chứng | Bài gốc, comment/reply, parent, permalink, thời gian, tương tác, bản sửa nội dung, cây hội thoại và graph dẫn xuất |
| Phân tích | Trích xuất có cấu trúc, tìm lexical/vector, tổng hợp đa hội thoại, kiểm tra trích dẫn, phản chứng và retrieval trace |
| Tracker | Lưu câu hỏi theo đối tượng, lịch sử, tổng hợp kết quả, bản nháp lịch theo dõi và chu kỳ giới hạn ngân sách |
| CRM | Hồ sơ thương hiệu, vấn đề, ưu tiên/hạn xử lý, hành động, nguồn tham chiếu, kết quả và lịch sử; chống ghi đè và lưu lặp |
| Workspace | Workspace mặc định/account, Owner membership, backfill CRM và API đọc/đổi tên có revision; [hợp đồng và phạm vi C01](docs/architecture/brandtracker-workspace-api.v1.md) |
| Phân tích theo workspace | Job pin owner/stamp, kết quả riêng theo workspace và chặn AI sau thu hồi; [hợp đồng C02b phân tích](docs/architecture/brandtracker-owned-analysis-api.v1.md) |
| Crawl theo workspace | URL import, batch, crawl Reddit và refresh tự đưa dữ liệu vào đúng Hội thoại; [hợp đồng C02b lô đầu](docs/architecture/brandtracker-owned-crawl-api.v1.md) |
| Quyền hội thoại | Admission từ live run, grant theo workspace/root/source, thu hồi và cách ly query; [phạm vi C02a và phần còn lại](docs/architecture/brandtracker-content-access-api.v1.md) |
| Khôi phục & tìm trực tiếp | Review kho crawl cũ có audit; Docker có Node/Chromium và probe thực; [cách dùng, phiên đăng nhập và giới hạn nguồn](docs/operations/conversations-native-search-recovery.vi.md) |
| Giải pháp | Đề xuất cải thiện gắn vấn đề có bằng chứng, tách khỏi quan sát, kèm bước kiểm chứng; cần người dùng đánh giá |
| Vận hành | ASP.NET Core 10, EF Core/SQL Server, Hangfire, tài khoản/Admin, hạn mức, email tùy chọn, recovery và export |

Tình trạng một adapter có trong code không bảo đảm nguồn đang truy cập được. Các nguồn có thể yêu cầu phiên truy cập hoặc trả lỗi/giới hạn; hệ thống giữ trạng thái thiếu dữ liệu. **AI mặc định tắt, checkout đóng.** Hồ sơ CRM và kết quả cá nhân có owner; Admin không bỏ qua quyền sở hữu CRM. Kho canonical dùng chung về lưu trữ; các request đọc nguồn đã kiểm tra grant theo workspace. Nội dung legacy chưa xác định owner được giữ lại; Admin có thể review và tiếp nhận phần chưa từng gắn workspace bằng biên nhận riêng, không mở lại quyền đã thu hồi. C02 còn phần background job/email/artifact và staging; chưa nghiệm thu cách ly toàn hệ thống hoặc cộng tác nhiều thành viên.

## Chạy local

Cần **.NET SDK 10** và **SQL Server 2019+** có thể truy cập. Solution là `BrandTracker.slnx`; các project `TopProblem.*` giữ tên assembly để tương thích migration và job đã lưu.

```bash
dotnet restore BrandTracker.slnx
export ConnectionStrings__BrandTracker='Server=localhost,1433;Database=BrandTracker;User Id=<user>;Password=<password>;TrustServerCertificate=True'
export Database__AutoMigrate=true
dotnet run --project backend/src/TopProblem.Api --launch-profile http
```

PowerShell dùng `$env:ConnectionStrings__BrandTracker='...'` và `$env:Database__AutoMigrate='true'`. Mở **http://127.0.0.1:5188**. Local mặc định có tài khoản; bootstrap admin bằng `dotnet run --project backend/src/TopProblem.Api -- --bootstrap-admin`, đọc thông tin ở `artifacts/admin-bootstrap.txt` và đổi mật khẩu. Chỉ bootstrap khi database chưa có admin.

Cấu hình riêng có thể đặt trong `backend/src/TopProblem.Api/appsettings.Local.json`; file bị gitignore và không được publish. Biến môi trường ghi đè cấu hình file. API/EF vẫn đọc connection string cũ khi khóa mới chưa đặt; xem hướng dẫn chuyển đổi trước khi dùng DB hiện có.

## Bắt đầu một tracker

Để xử lý vấn đề đã biết, mở **Thương hiệu** tạo hồ sơ, rồi mở **Vấn đề & hành động** tạo vấn đề. Thêm hành động và nguồn bằng chứng; hoàn thành mọi hành động, ghi kết quả rồi chuyển sang **Đã giải quyết**. Tab Hoạt động giữ lịch sử và ghi chú sau khi tải lại. Hồ sơ riêng theo tài khoản; CRUD CRM không cần AI hoặc lượt nghiên cứu.

1. Nhập tên cụ thể: doanh nghiệp, sản phẩm/dịch vụ hoặc tên định danh công khai của cá nhân có thương hiệu.
2. Đặt câu hỏi, ví dụ “Khách hàng phản ánh vấn đề gì về kết nối FPT Internet và cách khắc phục?”.
3. Chọn nguồn/phạm vi thời gian. Người vận hành có thể thêm URL tại Nguồn dữ liệu; tìm trực tiếp cần bật `LiveResearch` và cấu hình nguồn/phiên phù hợp.
4. Bật AI trên server khi cần tổng hợp: cấu hình `Intelligence:Extraction` provider/model/key rồi đặt `Intelligence:Enabled=true`. Embedding có cấu hình riêng; không cần embedding để đọc hội thoại.
5. Đọc bằng chứng, phản biện, giải pháp đề xuất và cách kiểm chứng; lưu kết quả vào tracker để theo dõi tiếp.

Plan thiếu đối tượng trả `needs_scope`, chưa gọi AI hoặc trừ lượt. Yêu cầu mới chỉ dùng `mode: "feedback"`; `startup` và `general` không còn được hỗ trợ. Đây là ví dụ hợp đồng JSON, không tự chạy:

```json
{
  "question": {
    "q": "Khách hàng phản ánh vấn đề gì về kết nối và nên cải thiện thế nào?",
    "mode": "feedback",
    "focus": "FPT Internet",
    "source": "youtube"
  },
  "requestKey": "<unique-request-key>"
}
```

`hypothesis` trong báo cáo là giải pháp đề xuất; `validationStep` là cách thử và đánh giá. Không coi đề xuất là kết quả đã đạt hoặc phản ánh của một người là kết luận về toàn bộ thương hiệu. Tên đối tượng hiện là text do người dùng chỉ định, chưa có entity registry/alias resolution riêng.

## Docker local

```bash
./scripts/dev.sh up
```

Image ứng dụng là `brandtracker:local`; database mặc định `BrandTracker`. Script dùng `compose.yaml` kèm `infra/docker/compose.local.yaml`, mở SQL ở loopback 14333, API ở 5188 và bật tài khoản local. Với DB cũ, đặt `BRANDTRACKER_DATABASE` đúng tên trước khi khởi động. Volume không bị xóa khi `down`. File compose cơ sở riêng là chế độ HTTP/API key; dùng script cho cấu hình Mac đã kiểm chứng.

## Kiểm thử và giới hạn

```bash
dotnet test BrandTracker.slnx
node --test frontend/tests/*.test.cjs
python3 -m unittest discover -s tools/research-evaluation -v
# Browser smoke với API mô phỏng, không cần SQL:
cd tools/native-search && npm ci && npx playwright install chromium && cd ../..
node frontend/tests/brandtracker-ui.cjs
# CRM end-to-end với SQL Docker; tự tạo/xóa database test riêng:
npm --prefix frontend run test:crm
```

Trên Mac đã setup, dùng **`./scripts/dev.sh test`** để chạy toàn bộ với SQL Docker: **806 .NET tests đạt, không skip**, thêm 25 JavaScript và 62 evaluation-tool tests. Lệnh tự đọc credential và đặt connection test qua môi trường con. Nếu chạy trực tiếp `dotnet test`, cần đặt `TOPPROBLEM_TEST_SQL` tới instance có quyền tạo/xóa DB test riêng; thiếu biến này thì test SQL bị skip. Tên biến test cũ giữ tương thích.

Kết quả kiểm tra và cảnh báo dependency của đợt thay đổi được ghi trong [audit](docs/architecture/brandtracker-project-audit-2026-11-07.vi.md). Fixture/evaluation offline không chứng nhận độ chính xác AI, độ phủ social hoặc hiệu quả giải pháp thực tế.

## Cấu trúc và API

`backend/src/TopProblem.Core` chứa model/contracts; `backend/src/TopProblem.Infrastructure` chứa nguồn dữ liệu, storage, retrieval, AI; `backend/src/TopProblem.Api` chứa routes/jobs và host frontend. Giao diện nằm trong `frontend/public`; test C# nằm trong `backend/tests`, test JavaScript/browser trong `frontend/tests`. `evaluation` và `tools` phục vụ kiểm chứng; `third-party` giữ provenance và license.

| Luồng | Route chính |
|---|---|
| Kiểm tra phạm vi / tổng hợp | `POST /api/research/plan`, `POST /api/research/answers` |
| Thu gom trực tiếp | `POST /api/research/live`, `GET /api/research/live/{id}`, `POST /api/research/live/{id}/cancel` |
| Tracker và theo dõi | `/api/account/research-topics`, `/api/account/research-topics/{id}/follow` |
| Hội thoại và bằng chứng | `GET /api/search`, `/api/threads/{id}`, `/api/threads/{id}/export` |
| Thu gom quản trị | `POST /api/sources/{source}/threads/batch`, `/api/runs`, `/api/schedules` |
| CRM riêng theo tài khoản | `/api/crm/brands`, `/api/crm/cases`, `/api/crm/cases/{id}/actions`, `/evidence`, `/notes` |
| Trạng thái | `/health/live`, `/health/ready`, `/api/status` |

CRM yêu cầu bật tài khoản và phiên đăng nhập hợp lệ. Khi bật tài khoản, thao tác thay đổi cần CSRF và quyền theo route; khi tắt tài khoản, API dùng `X-Api-Key` nếu được cấu hình. Ngoài Development, chế độ không tài khoản bắt buộc key. Xem [third-party notices](THIRD_PARTY_NOTICES.md) và tài liệu vận hành trước khi triển khai.

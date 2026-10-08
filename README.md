# ProblemRadar / TopProblem

Công cụ nghiên cứu vấn đề từ hội thoại mạng xã hội. Màn hình Khám phá có hai mục tiêu: **ý tưởng startup** và **phản hồi doanh nghiệp**. Luồng mới tổng hợp một mẫu hội thoại thành góc nhìn chung, tách bằng chứng / suy luận / giả thuyết cần kiểm chứng, và cho mở trích dẫn về bài gốc. Màn hình Hội thoại vẫn dùng để duyệt bài và cây bình luận.

**Nghiên cứu có dẫn chứng (07/10/2026):** tìm ứng viên trong nội dung gốc trên toàn phạm vi đã chọn, kết hợp vector đã lưu còn hiệu lực và bài mới; AI chọn hội thoại theo nghĩa, tổng hợp và kiểm tra kết luận. Bình luận ít tương tác có thể đưa bài cũ vào danh sách. Dùng hạn mức hiện có, lưu kết quả ngắn hạn theo từng người dùng. Lượt nhanh vẫn giới hạn 24 bài ứng viên/4 bài được chọn; chưa nhúng toàn bộ kho hay chạy nghiên cứu sâu nền. Xem [cách vận hành, kiểm thử và giới hạn](docs/research-answer-mvp.vi.md) cùng [đặc tả phát triển tiếp](docs/problemradar-research-product-spec.vi.md).

Đã có **MVP đa nguồn: Reddit archive + YouTube + Reddit live tùy khả năng truy cập**: ASP.NET Core 10, EF Core, SQL Server, Hangfire và giao diện tiếng Việt. Điểm khởi đầu là luồng collect → index → search của [Akhan521/Reddit-Crawler](https://github.com/Akhan521/Reddit-Crawler). Backend được viết mới bằng C# theo stack dự án, có bộ nhập NDJSON tương thích dữ liệu crawler cũ; không phải bản sửa trực tiếp các script Python.

## Chạy local

**Tài khoản và kinh doanh:** đã có đăng ký/đăng nhập, gói trả trước, hạn mức tìm kiếm, đơn hàng, webhook SePay và trang quản trị khách hàng/gói/đối soát/nhật ký. Local mặc định yêu cầu đăng nhập. Thông tin admin ban đầu nằm ở `artifacts/admin-bootstrap.txt`; xem [hướng dẫn tài khoản, SePay và mở bán](docs/business-subscriptions.vi.md). Checkout vẫn đóng, gói Starter là bản nháp. **153 tests .NET và 5 tests JavaScript đạt**, chưa kiểm chứng thanh toán thật. Chế độ nghiên cứu dùng chung; chưa có dữ liệu riêng từng khách hàng.

**Tỷ lệ trực quan và lịch tự động:** kết quả có phần trăm tiêu cực/nhu cầu/giải pháp/phản biện kèm số đếm và nút xem bằng chứng. Có lịch lấy bài nổi bật HN/Reddit, lưu SQL và lọc quy tắc mà không gọi AI; AI chỉ chạy từ tìm kiếm hoặc thao tác phân tích của người dùng. Xem [hướng dẫn tỷ lệ, lịch thu thập và chính sách AI](docs/metrics-and-automatic-collection.vi.md).

Nâng cấp theo GummySearch và `update-vip.txt`: có **Nhóm nghiên cứu** đa nguồn, sáu mục đích tìm hiểu, bản tổng hợp nhu cầu/giải pháp/phản biện và adapter **Hacker News API chính thức** không cần OAuth. Xem [phân tích chi tiết, kiến trúc, cách chạy và phần còn thiếu](docs/gummysearch-lessons-and-upgrade.vi.md). Bảng đánh giá chưa chấm điểm cơ hội hoặc phần trăm tăng trưởng khi thiếu dữ liệu kiểm chứng. Kiểm thử kỹ thuật đạt chưa đồng nghĩa nghiệm thu chất lượng nhãn AI.

Giao diện mới theo thiết kế `ui-new` đã tích hợp các màn hình Khám phá, Vấn đề, Hội thoại, Đồ thị và Nguồn dữ liệu. Bộ lọc phân loại dùng nhãn đã lưu; vector câu hỏi được cache ngắn hạn. Có adapter Jev tùy chọn, mặc định tắt. Xem [hướng dẫn giao diện, các lớp lọc và cấu hình Jev](docs/ui-and-classification-layers.vi.md).

**Mạng phân tích hội thoại:** nối bình luận, phản hồi, vấn đề, chủ đề, nhu cầu và giải pháp; lọc nhiều lớp, ưu tiên tương tác, mở vùng liên quan và đọc trích dẫn ngay trên sơ đồ. Mở/lọc sơ đồ không gọi AI mới. Có mạng trong một hội thoại và mạng nhiều bài từ kết quả tìm kiếm: nối nhãn chung, so sánh vector đã lưu, giữ riêng bằng chứng và ý kiến trái chiều. Chưa gộp toàn kho. Xem [cách dùng và công thức điểm](docs/conversation-network.vi.md). Kiểm tra hiện tại: **164 tests .NET (gồm SQL) và 12 tests JavaScript đạt**, không có test bị bỏ qua trong lần chạy có SQL.

Cần .NET SDK 10 và SQL Server 2019+ đang chạy. SQL account cần quyền tạo database khi migration lần đầu. Từ root repo:

```powershell
dotnet restore
$env:ConnectionStrings__TopProblem='Server=.\SQLEXPRESS01;Database=TopProblem;Integrated Security=True;TrustServerCertificate=True'
$env:Database__AutoMigrate='true'
dotnet run --project src/TopProblem.Api --launch-profile http
```

Đổi SQL instance cho phù hợp. Mở **http://127.0.0.1:5188**, vào **Nguồn dữ liệu → Tạo dữ liệu mô phỏng**, rồi dùng màn hình **Hội thoại** để tìm `queue`, `paid` hoặc `Me too`. Demo là nội dung tự tạo, không phải Reddit thật. Profile Development chỉ bind loopback.

Cấu hình riêng có thể đặt ở `src/TopProblem.Api/appsettings.Local.json` (gitignore và loại khỏi Docker context); biến môi trường ghi đè file này. Không commit credentials.

## MVP không cần OAuth

Chọn **Reddit · Arctic Shift archive** hoặc **YouTube · Comment công khai** trong form thu thập. Dán một URL hoặc danh sách tối đa 50 URL cùng nguồn, đặt budget và gửi vào hàng đợi. Không cần cài Python hay đăng nhập tài khoản mạng xã hội cho hai adapter này; cả hai được tích hợp bằng C#.

- Reddit archive: bài viết, comment/reply, parent IDs, score và thời điểm archive; có tìm bài theo subreddit.
- YouTube: title/description, comment/reply, likes dạng nguồn hiển thị và creator heart khi nguồn trả về. Giữ thời gian tương đối của comment, không tự coi đó là timestamp chính xác.
- Checkpoint SQL theo trang, resume/dedup, giới hạn tốc độ theo nguồn, retry có budget và dừng khi 403/429 kéo dài.
- Search theo nguồn, cộng đồng/kênh, topic; xem cây hội thoại, metric và export JSON.
- Gợi ý topic từ title/body bằng `topic-rules-v1`; topic nhập tay được ưu tiên. Phân loại vấn đề bằng AI nằm trong luồng Thread Intelligence riêng bên dưới.

Cấu hình `Sources:ArcticShiftEnabled`, `Sources:YouTubeEnabled`, `Sources:RequestsPerMinute` (mặc định 20) và `Sources:RetentionHours` (24). `Reddit:Mode` chỉ ảnh hưởng adapter Reddit live.

Kiểm chứng live: thử resume từ budget 25 lên 80; smoke test cuối đã lưu 100 comment mỗi nguồn (Reddit 90 reply, YouTube 75 reply). 60 tests pass, gồm SQL integration tests. Các job này là **Partial / CommentBudget**, không phải tải đủ thread. Nguồn public vẫn có thể thay đổi hoặc từ chối truy cập.

Xem [hướng dẫn MVP đa nguồn](docs/multisource-mvp.vi.md) và [third-party notices](THIRD_PARTY_NOTICES.md).

## Thread Intelligence và tìm kiếm vấn đề

Đã triển khai adapter **OpenAI / Gemini** để trích xuất vấn đề theo ngữ cảnh comment/reply, phân loại hành vi hội thoại, category, sentiment và nhu cầu/giải pháp/tác động kèm trích dẫn. Pipeline hiện tại giữ nguyên văn anchor/claim; industry/audience/job để null, chưa tự diễn giải lại. UI có budget, progress, hủy phân tích, thẻ vấn đề và graph bằng chứng. AI mặc định tắt; điền provider/model/key trên server rồi bật `Intelligence:Enabled`.

Form **Tìm vấn đề** tìm trong dữ liệu đã phân tích bằng lexical ranking + embeddings + RRF. Ví dụ “ý tưởng startup IT năm 2025” lọc năm đăng bằng chứng. Vector float32 lưu trong SQL Server hiện tại, cosine scan giới hạn 10.000 mentions/scope qua `IVectorStore`; chưa phải ANN hoặc semantic clustering. Không cần Full-Text để chạy vector. Full-Text đã cài, tạo chỉ mục và bật trên máy local ngày 04/10/2026.

Xem **[hướng dẫn cấu hình, API và giới hạn MVP](docs/thread-intelligence-mvp.vi.md)**. Đã gọi OpenAI thật với extraction và embedding; HTTP contract tests và SQL integration tests dùng dữ liệu tổng hợp.

**[Kiểm tra nghiệm thu MVP 0](docs/mvp0-acceptance.vi.md):** 92 tests đạt. [Đánh giá v9](docs/mvp0-v9-evaluation.vi.md): demo 7/7 nhãn/count; bộ phát triển 21/23, mẫu mới 7/8 qua tiêu chí nhãn và loại claim. Đã hỗ trợ bài dài trong ngân sách ngữ cảnh. Còn lỗi claim/selfReported; chưa nghiệm thu chất lượng MVP 0, chưa chuyển sang MVP 1 hoặc MVP 2.

## Đã triển khai

- OAuth Reddit, limiter trên từng data request, bounded retry/Retry-After/quota headers và mở rộng `morechildren`.
- Crawl một thread, budget comment/request, checkpoint SQL theo page, dedup typed ID, hủy/tiếp tục job và trạng thái Partial.
- Lưu post/comment/parent/time/permalink và score snapshots; giữ reply ngắn, đánh dấu parent thiếu.
- Search title/body, metadata filters, phân trang, comment kèm tiêu đề/chủ đề của post. Mặc định SQL substring, AND tối đa 8 từ, sort mới nhất; chưa có relevance rank.
- Thread view, graph REPLIES_TO, account/reply/depth metrics trên tập đã quan sát.
- Rule signals cho câu hỏi, khó khăn, cách đã thử, tiền/thời gian. Chủ đề nhập tay hoặc được gợi ý bằng quy tắc từ title/body bài gốc.
- Preview/import NDJSON cũ theo transaction, namespace legacy riêng; không đoán parent từ thứ tự dòng.
- Kho crawl mặc định lưu không thời hạn (`ContentStorage:AutoExpireContent=false`, `MetricRetentionHours=0`). Chính sách chung ghi đè TTL parser khi lưu; dữ liệu còn nguyên được chuyển sang không hết hạn khi khởi động. Nội dung đã purge không tự phục hồi. Local suppression giữ tombstone chống nhập lại. Xem [báo cáo bài bị mất và thay đổi chính sách](docs/missing-crawled-posts-audit.vi.md).

## Public JSON và thu thập hàng loạt

Đã tích hợp phương thức `.json` từ [easy-reddit-downloader](https://github.com/josephrcox/easy-reddit-downloader) vào backend C#. Mặc định **PublicJson** không cần ClientId/Secret/token. UI có danh sách tối đa 50 URL, lấy bài subreddit theo trang, hàng đợi và tải hội thoại JSON. Public JSON giới hạn 10 requests/phút; chỉ gọi nguồn khi bấm crawl/discover.

```powershell
$env:Reddit__Mode='PublicJson'
$env:Reddit__Enabled='true'
```

Xem [phân tích repo và integration](docs/easy-reddit-downloader-integration.vi.md). Source gốc chỉ lấy reply đầu tiên của mỗi top-level comment trong self post; bản này duyệt cây và mở rộng pending trong budget. Thử live sau khi bật VPN Singapore nhận HTTP 403/HTML, chưa xác nhận live download tại mạng hiện tại. Client báo lỗi và dừng khi bị từ chối.

## Cấu hình OAuth (tùy chọn)

Chỉ bật sau khi có quyền truy cập phù hợp. `AccessApproved` là xác nhận của người vận hành, không phải hệ thống tự cấp hoặc xác minh quyền.

```powershell
$env:Reddit__Enabled='true'
$env:Reddit__Mode='OAuth'
$env:Reddit__AccessApproved='true'
$env:Reddit__ClientId='<client-id>'
$env:Reddit__ClientSecret='<client-secret>'
$env:Reddit__UserAgent='<platform>:<app-id>:<version> (by /u/<account>)'
# Nếu loại ứng dụng cần OAuth người dùng:
$env:Reddit__RefreshToken='<refresh-token>'
```

Khởi động lại API. Không có refresh token thì dùng `client_credentials`. Budget đếm **data requests**, gồm retries; token requests được quản lý riêng. Không có proxy/cookie scraping hay vượt giới hạn truy cập. Chưa kiểm chứng live OAuth vì chưa có credentials.

## Docker local

```powershell
Copy-Item .env.example .env
# Điền SQL_SA_PASSWORD mạnh và TOPPROBLEM_API_KEY riêng.
# Đọc license SQL Server và tự đặt ACCEPT_SQL_EULA=Y nếu chấp nhận.
docker compose up --build -d
```

Compose chạy SQL Server Developer → migration → API tại port 5188. Nhập key trong mục **Kết nối API** trên UI. SQL không mở port ra host; database nằm trong named volume. Nếu local API đang chiếm port 5188, dừng nó trước.

Đây là cấu hình phát triển với SQL `sa`, certificate tự ký và image tag cập nhật. Production cần user tối thiểu quyền, TLS, secret manager, image digest, authentication người dùng và SQL edition phù hợp. Docker **chưa build/run trên máy hiện tại** vì thiếu CLI. Tham chiếu: [SQL containers](https://learn.microsoft.com/en-us/sql/linux/quickstart-install-connect-docker?view=sql-server-ver17), [.NET containers](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/docker/building-net-docker-images?view=aspnetcore-10.0).

FTS tùy chọn qua `Search__FullTextEnabled=true`, chỉ bật khi SQL instance đã cài Full-Text Search; chạy `dotnet run --project src/TopProblem.Api -- --migrate` để tạo catalog/index. FTS dùng tokenizer tiếng Anh, index bất đồng bộ. Local SQLEXPRESS01 đã bật và kiểm chứng bằng API smoke; container vẫn cần kiểm tra capability riêng.

## Kiểm thử

```powershell
dotnet test
# Bật SQL integration tests; account cần quyền tạo/xóa database test riêng:
$env:TOPPROBLEM_TEST_SQL='Server=.\SQLEXPRESS01;Database=master;Integrated Security=True;TrustServerCertificate=True'
dotnet test
# Kiểm tra tự cập nhật thanh toán, mất kết nối và phản hồi đến chậm:
node --test tests/business-ui.test.cjs tests/graph-lens.test.cjs
# API đang chạy, chỉ tạo và tìm nội dung tổng hợp:
./scripts/smoke-api.ps1
./scripts/smoke-intelligence.ps1
```

Không có `TOPPROBLEM_TEST_SQL` thì SQL tests được skipped. Khi bật, tests tạo/xóa database `TopProblemTest_<guid>` riêng. HTTP smoke nhận `-BaseUrl`/`-ApiKey`, tạo demo và một legacy tombstone thử nghiệm trong database ứng dụng.

## API

Nếu có `Security__ApiKey`, mọi `/api/*` cần header `X-Api-Key`. Ngoài Development, key là bắt buộc; chưa có tenant/RBAC.

| Method | Route | Chức năng |
|---|---|---|
| GET | `/health/live`, `/health/ready` | Process / database readiness |
| GET | `/api/status` | Nguồn, chế độ search/phân tích |
| POST | `/api/sources/{source}/threads/batch` | `source`: `reddit-archive`, `youtube`, `reddit`; `{urls,topic?,maxComments,maxRequests}` |
| GET | `/api/archive/discover?subreddit=redditdev` | `query`, `before`, `limit`; danh sách bài archive |
| GET | `/api/reddit/discover?subreddit=redditdev` | Listing có `sort`, `time`, `limit`, `after` |
| POST | `/api/reddit/threads/batch` | `{urls,topic?,maxComments,maxRequests}`, tối đa 50 URL, `Idempotency-Key` |
| GET | `/api/search?q=queue&kind=Comment` | `source`, `community`, `topic`, `from`, `to`, `page`, `pageSize` |
| POST | `/api/reddit/threads/crawl` | `{url,topic?,maxComments,maxRequests}`; header `Idempotency-Key` tùy chọn |
| GET | `/api/runs`, `/api/runs/{id}` | State, counts, pending/unresolved |
| POST | `/api/runs/{id}/cancel` | Dừng ở ranh giới page |
| POST | `/api/runs/{id}/resume` | `{maxComments,maxRequests}` là tổng budget qua các lần resume |
| GET | `/api/threads/{id}` | Ví dụ ID `reddit:t3_abc123` |
| GET | `/api/threads/{id}/export` | Download JSON post/comment/parent/metrics/coverage |
| GET | `/api/threads/{id}/graph` | Tối đa 100 comment nodes + post, có cờ truncated |
| POST | `/api/imports/legacy/preview` | `{ndjson}` |
| POST | `/api/imports/legacy` | `{ndjson,rightsConfirmed:true}` |
| POST | `/api/demo/seed` | Fixture tổng hợp, ID ổn định |
| DELETE | `/api/contents/{id}` | Purge/suppress local, không xóa trên Reddit |

`to` là mốc không bao gồm, nên truyền ISO UTC. `Complete` nghĩa là đã xử lý frontier API trả về, không cam kết đã có mọi comment trên Reddit. Score không phải số người đồng ý, reaction riêng lẻ hay số người gặp vấn đề.

`Core` chứa model/tree/filter/contracts; `Infrastructure` chứa client/parser/collector/storage/search/AI; `Api` chứa routes/jobs/UI. Ngoài Contents, CrawlRuns, MetricSnapshots, migration mới bổ sung AnalysisRuns, AnalysisUnits, ProblemMentions, MentionEmbeddings; Hangfire dùng schema riêng.

## Thiết kế và phần tiếp theo

**Quyết định mới nhất — ProblemRadar, 04/10/2026:**

- [Rà soát research](docs/problemradar-research-review.vi.md): xác minh paper, giới hạn áp dụng, SQL/AWS và thiết kế evaluation.
- [Kiến trúc MVP được chọn](docs/problemradar-architecture.vi.md): Thread Intelligence trước, SQL là nguồn chuẩn, evidence/version/outbox, vector qua interface ở bước discovery, graph dẫn xuất và tiêu chí nghiệm thu. Phạm vi đã triển khai và khác biệt với thiết kế được ghi tại [MVP hiện tại](docs/thread-intelligence-mvp.vi.md).

Các blueprint trước đó dưới đây giữ làm tham khảo; khi khác với quyết định mới, ưu tiên tài liệu kiến trúc ProblemRadar:

- [Research và MVP plan — đầy đủ 15 phần](docs/research-and-mvp-plan.vi.md): thị trường, Reddit API/quyền xử lý AI, search/filter/scoring, graph, UI, candidates dataset, roadmap và Definition of Done.
- [Đánh giá crawler gốc và phạm vi nâng cấp](docs/reddit-crawler-upgrade.vi.md): provenance, thay đổi, semantics và giới hạn kiểm chứng.
- [SQL Server schema](docs/sql-schema.vi.md): ERD, data dictionary, indexes, provenance, parent-child, search và deletion.
- [Docker và AWS deployment design](docs/deployment-design.vi.md): Dockerfile/Compose/environment templates, migration contract và kiến trúc AWS; chưa build/test runtime.

Sequence hiện tại: **MVP 0 — Thread Intelligence → MVP 1 — Problem Discovery (100–300 posts/domain) → MVP 2 — Temporal Intelligence khi corpus và coverage phù hợp**.

Tiếp theo: cải thiện và đánh giá chất lượng AI trên mẫu VI/EN độc lập, source refresh/deletion reconciliation, semantic clustering/scoring, ANN khi vượt phạm vi pilot và dashboard đa nguồn. Chưa có reaction cấp account, Facebook/TikTok, backup deletion workflow hay AWS deployment. TTL local chưa thay thế quy trình xóa/đối soát production. Fixture demo là dữ liệu mô phỏng; kiểm chứng live Reddit hiện có qua Arctic Shift, không phải Public JSON trực tiếp.

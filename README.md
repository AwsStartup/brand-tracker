# TopProblem

Công cụ tìm kiếm và phân tích hội thoại mạng xã hội: comment/reply là kết quả tìm kiếm chính; tiêu đề và nội dung bài viết cung cấp ngữ cảnh và chủ đề; reaction là metadata tương tác. Problem Intelligence là lớp phân tích có bằng chứng phía trên search.

Đã có **bản chạy được cho một thread**: ASP.NET Core 10, EF Core, SQL Server, Hangfire và giao diện tiếng Việt. Điểm khởi đầu là luồng collect → index → search của [Akhan521/Reddit-Crawler](https://github.com/Akhan521/Reddit-Crawler). Backend được viết mới bằng C# theo stack dự án, có bộ nhập NDJSON tương thích dữ liệu crawler cũ; không phải bản sửa trực tiếp các script Python.

## Chạy local

Cần .NET SDK 10 và SQL Server 2019+ đang chạy. SQL account cần quyền tạo database khi migration lần đầu. Từ root repo:

```powershell
dotnet restore
$env:ConnectionStrings__TopProblem='Server=.\SQLEXPRESS01;Database=TopProblem;Integrated Security=True;TrustServerCertificate=True'
$env:Database__AutoMigrate='true'
dotnet run --project src/TopProblem.Api --launch-profile http
```

Đổi SQL instance cho phù hợp. Mở **http://127.0.0.1:5188**, bấm **Tạo dữ liệu mô phỏng**, tìm `queue`, `paid` hoặc `Me too`, rồi mở hội thoại. Demo là nội dung tự tạo, không phải Reddit thật. Profile Development chỉ bind loopback.

Cấu hình riêng có thể đặt ở `src/TopProblem.Api/appsettings.Local.json` (gitignore và loại khỏi Docker context); biến môi trường ghi đè file này. Không commit credentials.

## Đã triển khai

- OAuth Reddit, limiter trên từng data request, bounded retry/Retry-After/quota headers và mở rộng `morechildren`.
- Crawl một thread, budget comment/request, checkpoint SQL theo page, dedup typed ID, hủy/tiếp tục job và trạng thái Partial.
- Lưu post/comment/parent/time/permalink và score snapshots; giữ reply ngắn, đánh dấu parent thiếu.
- Search title/body, metadata filters, phân trang, comment kèm tiêu đề/chủ đề của post. Mặc định SQL substring, AND tối đa 8 từ, sort mới nhất; chưa có relevance rank.
- Thread view, graph REPLIES_TO, account/reply/depth metrics trên tập đã quan sát.
- Rule signals cho câu hỏi, khó khăn, cách đã thử, tiền/thời gian. Chủ đề hiện gán thủ công ở post; chưa tự phân loại.
- Preview/import NDJSON cũ theo transaction, namespace legacy riêng; không đoán parent từ thứ tự dòng.
- TTL Reddit/legacy mặc định 24 giờ, loại nội dung hết hạn khỏi search ngay; maintenance mỗi phút purge text/raw/author/score và metric cũ. Local suppression giữ tombstone chống nhập lại.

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

FTS tùy chọn qua `Search__FullTextEnabled=true`, chỉ bật khi SQL instance đã cài Full-Text Search; chạy `dotnet run --project src/TopProblem.Api -- --migrate` để tạo catalog/index. FTS dùng tokenizer tiếng Anh, index bất đồng bộ, chưa được kiểm thử trên instance hiện tại. Chế độ đã xác thực là substring search.

## Kiểm thử

```powershell
dotnet test
# Bật SQL integration tests; account cần quyền tạo/xóa database test riêng:
$env:TOPPROBLEM_TEST_SQL='Server=.\SQLEXPRESS01;Database=master;Integrated Security=True;TrustServerCertificate=True'
dotnet test
# API đang chạy, chỉ tạo và tìm nội dung tổng hợp:
./scripts/smoke-api.ps1
```

Không có `TOPPROBLEM_TEST_SQL` thì SQL tests được skipped. Khi bật, tests tạo/xóa database `TopProblemTest_<guid>` riêng. HTTP smoke nhận `-BaseUrl`/`-ApiKey`, tạo demo và một legacy tombstone thử nghiệm trong database ứng dụng.

## API

Nếu có `Security__ApiKey`, mọi `/api/*` cần header `X-Api-Key`. Ngoài Development, key là bắt buộc; chưa có tenant/RBAC.

| Method | Route | Chức năng |
|---|---|---|
| GET | `/health/live`, `/health/ready` | Process / database readiness |
| GET | `/api/status` | Nguồn, chế độ search/phân tích |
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

`Core` chứa model/tree/filter/contracts; `Infrastructure` chứa client/parser/collector/storage/search; `Api` chứa routes/jobs/UI. Migration hiện có 3 bảng nghiệp vụ Contents, CrawlRuns, MetricSnapshots cộng schema Hangfire.

## Thiết kế và phần tiếp theo

Tài liệu ngày **03/10/2026**, rộng hơn phần đã triển khai:

- [Research và MVP plan — đầy đủ 15 phần](docs/research-and-mvp-plan.vi.md): thị trường, Reddit API/quyền xử lý AI, search/filter/scoring, graph, UI, candidates dataset, roadmap và Definition of Done.
- [Đánh giá crawler gốc và phạm vi nâng cấp](docs/reddit-crawler-upgrade.vi.md): provenance, thay đổi, semantics và giới hạn kiểm chứng.
- [SQL Server schema](docs/sql-schema.vi.md): ERD, data dictionary, indexes, provenance, parent-child, search và deletion.
- [Docker và AWS deployment design](docs/deployment-design.vi.md): Dockerfile/Compose/environment templates, migration contract và kiến trúc AWS; chưa build/test runtime.

Sequence: **MVP 0 — một thread → MVP 1 — một subreddit/~100 posts → MVP 2 — một domain/nhiều subreddit → MVP 3 — scale có kiểm soát**.

Tiếp theo: source refresh/deletion reconciliation, ranking/semantic search, tự phân loại topic, AI extraction/evaluation, problem clustering/scoring, dashboard đa nguồn. Chưa có reaction cấp account, Facebook/TikTok, backup deletion workflow hay AWS deployment. TTL local chưa thay thế quy trình xóa/đối soát production. Không coi fixture demo là live Reddit MVP đã xác thực.

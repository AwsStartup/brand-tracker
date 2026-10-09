# Thu thập Reddit từ URL — operator workspace

Issue #44, mở rộng #37/#38. Website ASP.NET Core/Blazor SSR; worker riêng; PostgreSQL + EF Core.
Trang `/` giữ dashboard synthetic. Trang `/reddit` là luồng lưu trữ thật, yêu cầu operator login.

## Crawler không OAuth — #46

Repo tham khảo chính là [josephrcox/easy-reddit-downloader, lib/api.js tại commit đã audit](https://github.com/josephrcox/easy-reddit-downloader/blob/a4f452cde63a80e3be5f936b69a11abb9cde2f76/lib/api.js).
Hàm `downloadFromPostUrl` gọi GET permalink + `.json`, đọc post trong listing đầu tiên, không truyền OAuth.
Brand Tracker triển khai cùng phương thức bằng C# `RedditThreadSource`; không cài/chạy Node hoặc PRAW.

| Phần nguồn | Cách dùng trong Brand Tracker |
|---|---|
| Upstream `downloadFromPostUrl` | Chuẩn hóa post ID rồi GET `https://www.reddit.com/comments/{id}.json` |
| Upstream listing/search và `after` | `RedditPublicConnector` dùng public JSON/fullname cursor; CLI search |
| Comment/reply, `morechildren`, checkpoint, queue/DB | Phần mở rộng riêng của Brand Tracker; upstream downloader không cung cấp persistence này |
| Arctic Shift | Adapter archive riêng trong CLI, không tự dùng thay thế khi URL collection bị từ chối |

Không cần Reddit client ID, client secret, access token, tài khoản hay cookie. HTTP client không lưu/gửi cookie,
không dùng credentials hệ thống và từ chối default Authorization/Cookie/Proxy-Authorization trước khi gọi nguồn.
Client dành riêng cho source, không dùng chung HTTP handler có authentication do bên khác cấu hình.
`Operator__AccessKeyHash` và cookie đăng nhập **chỉ bảo vệ website Brand Tracker**, không gửi tới Reddit.
Akhan521/Reddit-Crawler dùng PRAW/OAuth nên chỉ tham khảo luồng collect/store/search, không chọn làm runtime.

Không OAuth mô tả phương thức truy cập, không đảm bảo Reddit chấp nhận request từ mọi môi trường.
HTTP 401/403 vẫn là `blocked / AccessDenied`; cấu hình nhầm header auth là `SourceAuthenticationNotAllowed`.
Không chuyển sang OAuth, archive hoặc browser session khi gặp lỗi này. Kết quả live hiện có được ghi cuối tài liệu.

## Chức năng

Nhập permalink HTTPS `reddit.com/r/.../comments/ID/...`, `reddit.com/comments/ID/` hoặc `redd.it/ID`.
`old.reddit.com`/`np.reddit.com` được chuẩn hóa; request thực chỉ tạo từ post ID vào `www.reddit.com`.
Không đi theo redirect; link `/s/` cần mở bài và copy permalink. Query tracking không được gửi đi.

Web tạo run và enqueue job trong cùng transaction. Worker đọc bài gốc + comment tree, mở rộng `morechildren`
tuần tự tối đa 100 IDs mỗi trang, giữ parent/root IDs, text, nullable score, thời gian và provenance.
Mỗi batch và checkpoint ghi chung transaction có kiểm tra lease token. Restart tiếp tục checkpoint;
replay cùng request ID không tạo run/job/document trùng. Lượt thu thập mới tạo snapshot run mới có chủ đích.

Mặc định 1.000 documents (gồm bài), 30 trang dữ liệu thành công, depth 10, deadline 3 phút mỗi attempt.
HTTP tối đa 3 lần cho timeout/network/5xx; queue tối đa 5 attempts, nên số request vật lý có thể lớn hơn
số trang đã nhận. 429 lưu RetryAfter và không thử ngay; 403/redirect/parser changed dừng, không đổi identity hoặc fallback.
Tất cả replica Worker dùng PostgreSQL advisory lock để serialize nguồn Reddit; không phải queue fairness nhiều tenant.

`reddit_runs`: tenant/brand/run, job, permalink, status, limits/checkpoint JSONB, timestamps.
`reddit_documents`: PK tenant/brand/run/externalId, root/parent/kind/origin và SourceDocument JSONB.
Comment/reply có thể thiếu cha; lưu evidence hiện có và đánh dấu thiếu context/partial. Không tự suy sentiment.
`GET /api/reddit/runs/{id}` trả dữ liệu đã lưu trong workspace server, không nhận tenant ID từ client.
Nội dung render thành text đã encode. Không lưu cookies/session Reddit/author profile hay chạy chỉ dẫn trong text.

## Chạy local

Cần .NET SDK theo global.json và PostgreSQL 17. Chạy từ repo root với PowerShell.

```powershell
$env:PATH = (Join-Path $env:LOCALAPPDATA 'BrandTracker/dotnet') + ';' + $env:PATH # máy khởi tạo
# Dùng PostgreSQL của bạn hoặc docker compose up postgres -d --wait sau khi điền .env.
$env:BRANDTRACKER_DB = 'Host=127.0.0.1;Port=5432;Database=brandtracker;Username=brandtracker;Password=<local-password>'
dotnet restore BrandTracker.slnx --locked-mode
dotnet build BrandTracker.slnx -c Release --no-restore
dotnet run --project src/BrandTracker.DeveloperCli -c Release --no-build -- migrate
pwsh -File scripts/new_operator_key.ps1
$operator = Get-Content -Raw local-data/operator.json | ConvertFrom-Json
$env:ConnectionStrings__BrandTracker = $env:BRANDTRACKER_DB
$env:Reddit__Enabled = 'true'
$env:Operator__AccessKeyHash = $operator.AccessKeyHash
$env:Operator__TenantId = $operator.TenantId
$env:Operator__BrandId = $operator.BrandId
$env:ASPNETCORE_ENVIRONMENT = 'Development' # chỉ localhost HTTP
# Chạy Worker trong terminal khác với cùng ConnectionStrings__BrandTracker và Reddit__Enabled.
dotnet run --project src/BrandTracker.Web -c Release --no-build --no-launch-profile --urls http://127.0.0.1:5090
```

Worker: `dotnet run --project src/BrandTracker.Worker -c Release --no-build --no-launch-profile`.
Mở http://127.0.0.1:5090/reddit, lấy AccessKey từ file local vừa tạo để đăng nhập, dán URL và gửi.
Không đưa file khóa vào git/chat. Operator key ngẫu nhiên ít nhất 32 ký tự, server giữ SHA256; đây là khóa entropy cao,
không phải password người dùng. Cookie HttpOnly/SameSite Strict, production Secure, hết hạn 4 giờ;
đổi hash hoặc workspace ở server làm session cũ không còn hợp lệ. Login/submit có rate limit, POST bắt buộc CSRF.

Trên máy triển khai hiện tại đã cài PostgreSQL 17.11 riêng tại `.tools/postgres17`, chỉ bind 127.0.0.1:55432,
DB `.tools/pgdata`; credentials/khóa operator ở `.tools/reddit-local.json` (ignored). Không sửa PostgreSQL hệ thống.
File này dùng các trường Connection/AccessKeyHash/TenantId/BrandId như ví dụ trên. Không commit database hoặc dữ liệu live.

## AWS và quyền

Chạy migration trước. ECS Web: Reddit__Enabled=true, Operator__TenantId/BrandId, Operator__AccessKeyHash
qua Secrets Manager; execution role chỉ đọc secret cần thiết. Worker: Reddit__Enabled=true và DB connection.
CloudFormation hiện giữ collection **disabled** mặc định; cần thêm operator secret ARN vào task/IAM trước khi bật staging.
Không có secret ARN/account thật nên không tự provision hay inject placeholder secret.

ALB TLS: Hosting__BehindHttpsProxy=true, Hosting__TrustedProxyCidr là network của proxy đáng tin.
Services template yêu cầu parameter TrustedProxyCidr; App SG chỉ nhận từ ALB. Chỉ tin X-Forwarded-Proto từ network này,
không chấp nhận forwarded headers từ mọi nguồn. Production cookie Secure cần HTTPS; không dùng Development trên AWS.

Operator chỉ một workspace cấu hình server; **chưa có** hệ thống account/membership/Owner-Analyst-Viewer cho nhiều tenant (#7).
Schema collection tối thiểu ở #44 không thay toàn bộ target/annotation/domain persistence của #6.
Không tuyên bố sản phẩm production-ready; shared DataProtection XML chưa có lớp mã hóa riêng ngoài encrypted DB.

## Kiểm thử và kết quả live

```powershell
dotnet test BrandTracker.slnx -c Release --no-build --filter 'Category!=Postgres'
$env:BRANDTRACKER_TEST_DB = $env:BRANDTRACKER_DB
dotnet test tests/BrandTracker.Tests -c Release --no-build --filter 'Category=Postgres'
# HTTP smoke trên instance kiểm thử, Worker tắt để không gọi nguồn với synthetic URL:
$env:BRANDTRACKER_OPERATOR_KEY = $operator.AccessKey
$env:BRANDTRACKER_WEB_URL = 'http://127.0.0.1:5090'
python scripts/smoke_reddit_web.py
```

Unit/DB tests dùng synthetic responses gắn Synthetic trước persist; không dùng kết quả đó chứng minh crawl live.
HTTP smoke chỉ enqueue, không gọi Reddit: dùng DB kiểm thử riêng, không bật Worker cho synthetic URL.

Ngày 09/10/2026 đã thử URL người dùng gửi, post ID `1wzv6fv`, qua website → queue → Worker → PostgreSQL:
Reddit trả HTTP 403, run lưu `blocked / AccessDenied`, 0 documents và NoData. Desktop/mobile browser pass.
Đây là **kiểm chứng luồng lỗi live**, chưa phải thành công thu thập live, connector chưa Ready.
Không thử bypass hoặc tự chuyển sang Arctic Shift; archive adapter hiện chỉ nằm trong CLI flow cũ.
Khi có môi trường truy cập hợp lệ, chạy lại một lượt mới; verify post/comment/reply/coverage trước đánh dấu Ready (#27).

Tham khảo: [Reddit morechildren](https://www.reddit.com/dev/api/#GET_api_morechildren),
[ASP.NET cookie authentication](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/cookie?view=aspnetcore-10.0).

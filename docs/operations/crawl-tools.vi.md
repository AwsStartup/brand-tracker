# Crawl tools local — không Docker

Chạy PowerShell ở `D:\AWS\brand-tracker`. SQL Server hiện tại không cần thay đổi. Cần Python 3.10+ và .NET 10; cấu hình local qua `scripts/local.ps1` như trước. Các môi trường Python đã được cài riêng trong `.local/crawl-tools/` trên máy này.

## Cài / kiểm tra

```powershell
./scripts/crawl-tools.ps1 -Action install -Browsers
./scripts/crawl-tools.ps1 -Action probe
```

Installer chỉ tải các commit/checksum đã pin. Windows/Python 3.10 dùng dependency constraints đã kiểm thử; môi trường khác lưu dependency lock thực tế vào `.local` và cần kiểm thử trước khi đưa vào vận hành. Có thể chọn riêng `-Provider facebook-gql`, `tiktok-api`, `asyncpraw` hoặc `evil0ctal`. Venv Evil0ctal chỉ có HTTP client; dịch vụ Evil0ctal không được cài cùng project.

`installed` khác `configured`, `ready` và `liveVerified`. Probe chỉ kiểm tra package/cấu hình/browser; luôn giữ `liveVerified=false` vì chưa gọi nội dung thật. `ready=true` cũng không chứng minh cookie còn hợp lệ hoặc API trả đầy đủ dữ liệu.

## Nhập cookie tài khoản

Có thể dùng cửa sổ đăng nhập đã có trong project để tạo storageState, không cần xuất cookie bằng tiện ích khác. Người vận hành tự nhập thông tin trên trang của nền tảng, rồi nhấn Enter trong terminal để lưu:

```powershell
node tools/native-search/session.cjs facebook
python tools/crawl-tools/import_cookies.py --source facebook --cookies .secrets/native-search/facebook.json
node tools/native-search/session.cjs tiktok
python tools/crawl-tools/import_cookies.py --source tiktok --cookies .secrets/native-search/tiktok.json
node tools/native-search/session.cjs threads
```

Các lệnh mở Edge có giao diện; chạy từng lệnh và hoàn tất đăng nhập trước khi chuyển sang lệnh tiếp theo. Threads dùng trực tiếp storageState vừa lưu. Đây là lựa chọn thay cho việc nhập file đã xuất bên dưới.

Xuất file JSON cookie, Playwright storageState hoặc Netscape từ tài khoản do người vận hành quản lý. Không gửi cookie/token vào chat, không lưu vào file đang theo dõi bởi Git. Lệnh dưới đọc file xuất do người vận hành chọn; không đọc trực tiếp kho mật khẩu trình duyệt.

```powershell
python tools/crawl-tools/import_cookies.py --source facebook --cookies "D:\duong-dan\facebook-cookies.json"
python tools/crawl-tools/import_cookies.py --source tiktok --cookies "D:\duong-dan\tiktok-cookies.json"
python tools/crawl-tools/import_cookies.py --source threads --cookies "D:\duong-dan\threads-cookies.json"
```

Importer lọc cookie theo domain, bỏ cookie hết hạn và ghi vào `.secrets/native-search/<source>.json` cho adapter/browser hiện tại. Facebook tạo thêm file cookie đúng định dạng SDK và cache GraphQL riêng. TikTok lấy `msToken` nếu file xuất có cookie đó; thiếu msToken thì adapter SDK vẫn chưa ready. Threads tiếp tục dùng module native, không có tool mới từ research.

`--source reddit` chỉ nhập storageState cho browser khi được sử dụng; **không thay cho OAuth comment API** và không tự bật Reddit. Để lấy bình luận Reddit qua AsyncPRAW, điền OAuth đã được duyệt.

## File cấu hình riêng

Mở `.secrets/crawl-tools.json` trên máy. File mẫu không chứa credential: `tools/crawl-tools/config.example.json`.

| Provider | Cần điền |
|---|---|
| facebook-gql | `cookiesFile`, `stateFile` — importer điền tự động |
| tiktok-api | `msToken`, `cookiesFile` — importer ghi file cookie và lấy token nếu có |
| asyncpraw | `accessApproved`, `clientId`, `clientSecret`, `userAgent`; `refreshToken` tùy loại OAuth |
| evil0ctal | `baseUrl` origin của server v5 riêng và `apiKey` chỉ có quyền đọc TikTok |

Reddit còn cần `Reddit.Enabled=true` và cấu hình hợp lệ ở appsettings riêng của ứng dụng; OAuth cần `AccessApproved=true`. Nếu chọn native PublicJson thì vẫn chịu hạn mức/khả năng truy cập của Reddit; không tự chuyển từ lỗi 403 sang cookie/API khác. Không đưa password tài khoản vào file này.

Cookie chỉ dùng cho phản hồi công khai về thương hiệu và URL được phép thu thập trong workflow hiện tại. Không tạo tác vụ đọc inbox hay tự khám phá group kín. File cookie và GraphQL state đều nhạy cảm, cần giữ quyền truy cập giới hạn cho tài khoản chạy app. Trên AWS dùng secret/volume riêng của service thay vì copy vào image.

Evil0ctal yêu cầu HTTPS hoặc HTTP loopback khi chạy cùng máy; không nhận URL server từ người dùng API. Server riêng cần cập nhật, API key read-only, không public admin/Redis/PostgreSQL và không bật caller proxy/download ở đường tích hợp. Connector không dùng API demo công cộng hoặc key miễn phí không rõ chủ sở hữu.

## Bật vào hệ thống / chạy lại

```powershell
./scripts/crawl-tools.ps1 -Action probe
./scripts/crawl-tools.ps1 -Action enable
./scripts/local.ps1 -Action stop
./scripts/local.ps1 -Action start
```

`enable` chỉ thêm provider ready vào `appsettings.Local.json`, giữ provider khác đang có. Trước mỗi lần sửa tạo backup riêng trong `.secrets/`. Provider thiếu credential bị bỏ qua và được báo bằng tên, không in secret. Thứ tự TikTok mặc định SDK trước, Evil0ctal sau. Các provider mới chỉ bổ sung fetch; nút tìm kiếm tiếp tục đi qua luồng discovery hiện tại.

Để gỡ một provider mới khỏi cấu hình:

```powershell
./scripts/crawl-tools.ps1 -Action disable -Provider tiktok-api
```

Cần restart API sau thay đổi provider. Refresh cookie ở storageState có thể được native adapter nhận theo revision; worker process đọc file cấu hình riêng mỗi lần gọi.

Job đã có cursor của một provider cần provider đó để tiếp tục. Nếu tắt provider, checkpoint vẫn được giữ và có thể deferred trong giới hạn policy; bật lại provider hoặc dùng thao tác resume sau khi xử lý cấu hình. Không đổi trực tiếp giá trị cursor trong SQL để ép chuyển tool.

## Kiểm thử

```powershell
python -m unittest discover -s tools/crawl-tools -p 'test_*.py' -v
./.local/crawl-tools/facebook-gql/Scripts/python.exe -m unittest discover -s tools/crawl-tools -p 'test_tools.py' -v
dotnet test backend/tests/TopProblem.Tests/TopProblem.Tests.csproj --filter 'FullyQualifiedName~Gateway|FullyQualifiedName~ResearchCrawlTool|FullyQualifiedName~CrawlRecovery'
```

Test SQL cần `TOPPROBLEM_TEST_SQL`; fixture tạo và xóa database có tên `TopProblemTest_<GUID>`, không dùng bảng dữ liệu app để test. Không in connection string. CI `crawl-tools.yml` kiểm tra protocol/SDK đã pin bằng fixture, không đưa credential vào CI.

Kiểm thử live sau khi điền credential: chọn một URL công khai có comment/reply đã biết cho từng nguồn, crawl với ngân sách nhỏ; đối chiếu bài, parent của reply, Partial/Complete, cancel và resume. Không đánh dấu đã live-verify chỉ nhờ mock fixture. Các phiên đăng nhập chưa được cung cấp trong workspace ở thời điểm bàn giao nên chưa thể xác nhận live Facebook/TikTok/Threads/Reddit.

## Khi có sự cố

| Tình trạng | Hành động |
|---|---|
| Login required / cookie hết hạn | Xuất và nhập lại cookie; không retry đổi tài khoản tự động |
| 429 | Chờ Retry-After/cooldown; giữ ngân sách/checkpoint; không chuyển tool để né hạn mức |
| CAPTCHA / quyền truy cập | Dừng, kiểm tra kết nối và phạm vi được phép |
| Timeout / service unavailable | Router thử provider tiếp theo ở trang đầu; trang đã pin chỉ phục hồi qua provider đó. Background run có retry SQL giới hạn |
| Cursor/schema lỗi | Giữ dữ liệu đã commit, cập nhật adapter và kiểm thử pin mới; không giả vờ kết thúc đầy đủ |
| Coverage unverified | Giữ Partial; đối chiếu dữ liệu với nguồn. Facebook GraphQL có giới hạn comment ranking |

Không cam kết luôn lấy được dữ liệu từ mạng xã hội. Mục tiêu của module là không treo vô hạn, không mất checkpoint đã commit, không ghi trùng và báo đúng khoảng trống dữ liệu. SDK mã nguồn mở không đồng nghĩa API hoặc tài nguyên compute luôn miễn phí.

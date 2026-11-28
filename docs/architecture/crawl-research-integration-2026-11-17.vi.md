# Tích hợp research crawler vào BrandTracker — 17/11/2026

Đã đối chiếu báo cáo HTML người dùng cung cấp với README, license, metadata và các đoạn source liên quan ở commit cố định của repo gốc. Nội dung báo cáo là tài liệu tham khảo; không dùng số sao, phiên bản hoặc lời quảng cáo “self healing” làm bằng chứng crawler đang hoạt động trên máy.

## Quyết định theo từng repo

| Repo trong research | Quyết định | Lý do / phạm vi |
|---|---|---|
| [XD-MHLOO/facebook-gql-scraper](https://github.com/XD-MHLOO/facebook-gql-scraper) | Tích hợp `facebook-gql` | Bài, bình luận, reply; cookie do người vận hành xuất; phân trang qua iterator được pin. Kết thúc báo phạm vi chưa xác minh vì comment ranking có thể bỏ sót. |
| [davidteather/TikTok-Api](https://github.com/davidteather/TikTok-Api) | Tích hợp `tiktok-api` | SDK Playwright, metadata, comment và reply; msToken từ cookie. Một session, không tự đổi tài khoản khi bị chặn. |
| [Evil0ctal/Douyin_TikTok_Download_API](https://github.com/Evil0ctal/Douyin_TikTok_Download_API) | Tích hợp connector `evil0ctal` | Chỉ ba route đọc v5 TikTok: video, comments, replies; cần server riêng + key. Không cài nguyên dịch vụ kèm PostgreSQL/Redis vào local. |
| [praw-dev/asyncpraw](https://github.com/praw-dev/asyncpraw) | Tích hợp `asyncpraw`, release 8.0.3 | Reddit OAuth đã được duyệt; bảo toàn `morechildren` và `continue thread`. SDK thay thế phần client, không tạo một nguồn dữ liệu Reddit độc lập. |
| [praw-dev/praw](https://github.com/praw-dev/praw) | Không cài thêm bản sync | Trùng upstream và xác thực với AsyncPRAW/native; không tăng dự phòng khi Reddit từ chối truy cập. |
| [FaustRen/facebook-graphql-scraper](https://github.com/FaustRen/facebook-graphql-scraper) | Chưa bật | Thêm một biến thể GraphQL cùng nền tảng không chứng minh dự phòng độc lập; ưu tiên adapter có iterator/cursor kiểm thử được. |
| [NanmiCoder/MediaCrawler](https://github.com/NanmiCoder/MediaCrawler) | Không đưa vào runtime | License trong snapshot là **NON-COMMERCIAL LEARNING LICENSE 1.1**; các nguồn Trung Quốc/Douyin không thay cho TikTok quốc tế. |
| [JoeanAmier/TikTokDownloader](https://github.com/JoeanAmier/TikTokDownloader) | Chưa bundle | GPL-3.0, thiên về pipeline tải/lưu nội dung và CLI riêng; không cần tải media cho phản hồi thương hiệu. |
| [MEOMcGill/pytok](https://github.com/MEOMcGill/pytok) | Chưa bật | Không đưa auto CAPTCHA/anti-detect vào luồng hiện tại; metadata license chưa xác định rõ trong audit. |
| [JosephLai241/URS](https://github.com/JosephLai241/URS) | Không cài thêm | CLI/wrapper Reddit trùng client OAuth; không thêm quyền hoặc upstream độc lập. |
| [Coding-Doctor-Omar/reddrix](https://github.com/Coding-Doctor-Omar/reddrix) | Chưa đưa vào runtime | Source có Camoufox/wreq, retry khi anti-bot và bắt cả `asyncio.CancelledError`; chưa có hợp đồng cursor và cookie nhập ngoài phù hợp luồng hiện tại. Cần wrapper kiểm soát hủy/phân trang trước khi bật. |
| [ksanjeev284/reddit-universal-scraper](https://github.com/ksanjeev284/reddit-universal-scraper) | Chưa bật | Thêm wrapper HTML/JSON không giải quyết hạn quyền Reddit; chưa đủ bằng chứng checkpoint/reply coverage để thay đường đang kiểm thử. |
| [datavorous/yars](https://github.com/datavorous/yars) | Chưa bật | Trùng public JSON; giữ native PublicJson và AsyncPRAW để tránh nhiều parser cùng endpoint thiếu kiểm chứng. |

Repo `kevinzg/facebook-scraper` được báo cáo nhắc như phương án cũ; không bổ sung parser CSS cũ vào đường production.

## Điều chỉnh các nhận định trong research

Không thể quy đổi “nhiều tool” thành cam kết luôn lấy được dữ liệu. Các tool cùng dùng Facebook GraphQL hoặc TikTok web API có thể hỏng cùng lúc. Cookie có thể hết hạn, mạng xã hội có thể thay schema, trả 429, yêu cầu đăng nhập hoặc chặn tài khoản.

Advisory chính thức của Evil0ctal [GHSA-q3h8-73xx-gwqx](https://github.com/Evil0ctal/Douyin_TikTok_Download_API/security/advisories/GHSA-q3h8-73xx-gwqx) mô tả thêm lỗi SSRF của tham số proxy ở v5.0.0–5.1.1 và bản vá 5.1.2. Vì vậy nhận định “lên v5 là đủ an toàn” không phù hợp. Connector được đối chiếu với source 5.1.11, không truyền `url`, `proxy`, `identity`, download hoặc refresh; URL server chỉ đến từ file cấu hình riêng. Đây không thay thế việc cập nhật và bảo vệ server Evil0ctal.

Không dùng hash thay ID bài/bình luận: SQL đang cần ID gốc để liên kết reply, nhận biết nội dung đã có và thực hiện retention/suppression. Không dùng Redis làm nguồn checkpoint thứ hai; SQL Server hiện hữu tiếp tục giữ state và quyền workspace.

## Đường chạy sau tích hợp

`API / live research / Hangfire → adapter native → router gateway → process Python riêng → tool đã pin → SourcePage chuẩn hóa → collector → SQL Server`.

Facebook: native → `facebook-gql`. TikTok: native → `tiktok-api` → `evil0ctal` nếu server đã cấu hình. Reddit: native → `asyncpraw` khi lỗi đủ điều kiện và nguồn Reddit đã bật/được cấu hình. Threads giữ adapter và browser session hiện có; research không cung cấp tool Threads đã được kiểm chứng để thay thế.

Các adapter bổ sung ở lần này có **fetch**, chưa quảng cáo có tìm kiếm từ khóa. Discovery tiếp tục dùng luồng tìm kiếm native/Agent Reach hiện hữu. Không lấy snippet tìm kiếm làm bình luận. Cookie Reddit nhập vào storageState không biến thành Reddit OAuth và không tự mở quyền fetch comment.

## Các cơ chế bảo toàn dữ liệu và phục hồi

- ID, PostId, ParentId, loại nội dung, nguồn và permalink được kiểm tra trước khi ghi. Không gộp toàn bộ comment vào Body của bài.
- Cursor gắn provider/nguồn/bài/phiên bản; có frontier reply. Cursor cũ tiếp tục qua adapter cũ, cursor của tool không chuyển sang tool khác giữa chừng.
- Reddit dùng frontier `gateway-page` bên cạnh `more`/`subtree` cũ. Khi vượt MaxComments, đọc lại đầu trang qua đúng provider; SQL dedupe giữ những comment đã ghi.
- Trang chưa xác minh đủ dữ liệu có Warning, trạng thái Partial và cursor đọc lại; không đánh dấu Complete chỉ vì tool trả danh sách rỗng.
- Tombstone Reddit chỉ được chấp nhận khi đã xóa text/author/metrics; đi qua ContentStore hiện hữu để xóa cache và metric cũ. Tắt provider không làm chuyển cursor của tool sang native parser.
- Không retry/failover vì 401/403, hết hạn cookie, CAPTCHA, lỗi quyền, cursor, hết ngân sách hoặc cancellation. Lỗi terminal vẫn được giữ trong thời gian circuit cooldown.
- Lỗi transport/timeout/unavailable của gateway có thể được deferred bằng policy SQL hiện có: mặc định tối đa ba lần trong sáu giờ, backoff có jitter, vẫn giữ ngân sách và checkpoint. Lượt `live:` không tự đưa vào hàng đợi khôi phục nền.
- Router có circuit breaker và kiểm soát đồng thời theo process; SQL lease/fencing, quyền workspace, budget, retention và SourceGovernor hiện có tiếp tục áp dụng. Circuit không phải health dùng chung cho mọi replica.
- Worker một request/process; parent .NET có deadline 45 giây và kill process tree. Worker giới hạn response 1,5 triệu ký tự, cursor 60.000 ký tự; không log cookie/token/query/raw payload/traceback. Facebook thêm giới hạn 16 lần gọi HTTP SDK mỗi page và timeout từng request.

`MaxRequests` hiện đếm lần gọi adapter/gateway, không phải mọi asset HTTP mà browser/SDK tải bên trong. SDK có retry nội bộ bị chặn bởi deadline process; không dùng con số request này như hóa đơn upstream chính xác. TikTok data request đặt retries=1, không bật tự phục hồi session. Với pilot cần giới hạn song song ở nguồn và xem mức tài nguyên Chromium thực tế.

## Phạm vi thay đổi và kiểm tra tác động

Trước sửa đã gọi GitNexus impact. Chỉ mục ban đầu báo đăng ký adapter 11 phụ thuộc trực tiếp/6 flow (CRITICAL), collector Reddit 7/2 (HIGH), fetch có URL 11/4 (HIGH), NormalizeError và record payload ít phụ thuộc. Đã cảnh báo trước khi sửa và kiểm tra lại bằng source + test. Lượt cập nhật chỉ mục gặp lỗi FTS và đã được dựng lại bằng `analyze --force`; kết quả partial/không tìm thấy symbol không được coi là bằng chứng an toàn. Manual references xác nhận DeferAsync được gọi từ hai collector và các test recovery.

Sau dựng lại chỉ mục, phân tích theo UID xác định mỗi collector có một phụ thuộc trực tiếp/một flow được nhận diện (LOW); ValidatePage một phụ thuộc/một flow (LOW); các helper SDK có tối đa một caller được nhận diện (LOW). `detect_changes(scope=all)` báo HIGH cho toàn bộ working tree vốn đã có thay đổi frontend/Agent Reach/local setup trước yêu cầu này; kết quả không bao gồm đầy đủ file untracked, nên adapter mới được rà soát source và test riêng. Không commit hoặc reset những thay đổi trước đó.

Không thêm migration SQL, không đổi tên assembly, job payload cũ, dữ liệu CRM, quyền owner hoặc registry source. Không thay đổi AI/Bedrock ở lần tích hợp crawler này.

Manifest SHA/checksum nằm ở `tools/crawl-tools/upstream-pins.json`; dependency constraints Windows/Python 3.10 ở `tools/crawl-tools/locks/`; license ở `third-party/crawl-tools/licenses/`. Venv và bản source tải về nằm trong `.local`, không commit cookie hoặc secret.

Hướng dẫn cấu hình, nhập cookie, bật/tắt và giới hạn kiểm thử ở [runbook](../operations/crawl-tools.vi.md).

## Kết quả xác nhận trên máy

- Build API thành công, 0 warning/0 error; API được khởi động lại ở `http://127.0.0.1:5188`, readiness và trang chủ trả 200.
- **92/92 test .NET/SQL thành công**, bao gồm gateway, Reddit frontier, budget overflow, tombstone, provider tắt và durable recovery; fixture SQL tách riêng dữ liệu ứng dụng.
- **22 trường hợp Python/SDK được kiểm tra qua các venv tách biệt**; một venv chủ động skip test của SDK không cài trong venv đó. Có kiểm tra iterator Facebook thực, cookie không gửi sang CDN, giao diện SDK TikTok, AsyncPRAW raw request và HTTP fixture Evil0ctal.
- Checksum ba archive SDK đúng manifest; `pip check` cả bốn venv thành công. AsyncPRAW được cài release ổn định 8.0.3 thay cho development HEAD.
- Cả bốn worker chạy process thật với cấu hình còn trống đều trả JSON schema 1 / `NEED_SETUP`, stderr sạch. `enable` không đăng ký provider thiếu credential.
- **Chưa có live verification**: chưa nhận file cookie, Reddit OAuth hoặc server/key Evil0ctal trên workspace. Bốn adapter mới đã cài nhưng chưa bật; provider Agent Reach đang có được giữ nguyên.

TRX và tổng hợp kiểm thử cục bộ: `artifacts/crawl-research/test-results/crawl-research.trx`, `artifacts/crawl-research/verification.json` (gitignored).

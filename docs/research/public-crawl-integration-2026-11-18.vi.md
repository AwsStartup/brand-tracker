# Research và triển khai crawler công khai — 18/11/2026

Phạm vi đợt này: triển khai phần ưu tiên crawl của [kế hoạch hoàn thiện](../plans/2026-11-18-brandtracker-completion-plan.vi.md), với AWS làm mẫu, **không cookie đăng nhập mạng xã hội, không API key và không Docker local**. Không bật AI, SMTP hoặc deployment AWS.

## 1. Repo đã nghiên cứu, clone và pin

Source clone đầy đủ nằm tại `.upstream/public-crawl/` (gitignored). Gói tích hợp dùng commit bất biến + SHA256 archive, không cài từ nhánh main tại runtime.

| Repo | Commit clone/pin | License | Vai trò được tích hợp |
|---|---|---|---|
| [yt-dlp](https://github.com/yt-dlp/yt-dlp/tree/2d596f4882a2d6e6414836bccd9fd3fb1e1534a2) | `2d596f4882a2d6e6414836bccd9fd3fb1e1534a2` | Unlicense | YouTube metadata và mẫu tối đa 20 bình luận gốc; không tải video/audio |
| [youtube-comment-downloader](https://github.com/egbertbouman/youtube-comment-downloader/tree/3f557bc8023d9e3ab9edda93bcd516ca2b33d3c1) | `3f557bc8023d9e3ab9edda93bcd516ca2b33d3c1` | MIT | YouTube comments/replies có parent khi SDK cung cấp; tối đa 50 mục và hard request cap |
| [DDGS](https://github.com/deedy5/ddgs/tree/8e74959141106702645020dcb853c6453b5e5195) | `8e74959141106702645020dcb853c6453b5e5195` | MIT | Tìm liên kết bài công khai trên 5 nguồn, lọc URL/canonical ID; không giả lập comment từ snippet |

[Manifest pin/checksum](../../tools/public-crawl/upstream-pins.json), [worker](../../tools/public-crawl/worker.py), [installer](../../tools/public-crawl/install.py), [license notices](../../third-party/public-crawl/NOTICE.md).

Các repo/đường khác đã đối chiếu:

- [facebook-scraper](https://github.com/kevinzg/facebook-scraper): README có public-page use case và hướng dẫn cookie. Không chọn làm đường chính cho yêu cầu anonymous vì không có căn cứ đủ chắc về đọc bình luận công khai ổn định trên máy này. Chưa tích hợp thêm một wrapper chỉ để tăng số provider.
- [TikTok-Api](https://github.com/davidteather/TikTok-Api), [facebook-gql-scraper](https://github.com/XD-MHLOO/facebook-gql-scraper), [AsyncPRAW](https://github.com/praw-dev/asyncpraw), [Evil0ctal](https://github.com/Evil0ctal/Douyin_TikTok_Download_API): giữ các adapter đã nghiên cứu/tích hợp trước, nhưng không tự bật vì chưa có session/token/server tương ứng.
- [Agent Reach](https://github.com/Panniantong/Agent-Reach): giữ cổng discovery public hiện có. YouTube fetch của bridge này chỉ là metadata; được xếp sau adapter bình luận.

DDGS là metasearch phụ thuộc dịch vụ bên ngoài, không phải nguồn dữ liệu xã hội đầy đủ. Nhiều package không biến các đường cùng dựa vào YouTube continuation thành hạ tầng độc lập; fallback vẫn có khả năng cùng hỏng khi nền tảng đổi.

## 2. Các thay đổi sản phẩm

### Sửa lỗi QC

- Reddit search dùng tối đa 3 attempt trong budget 3; 429 giữ trạng thái rate limit/RetryAfter, 5xx trả SourceUnavailable, timeout cuối không bị hiểu thành user cancel.
- Search budget lỗi của một nền tảng được ghi tại nền tảng đó; không làm mất cơ hội xử lý nền tảng tiếp theo.
- Bỏ observedUtc khỏi RawJson provenance gateway; thời điểm vẫn nằm ở RetrievedUtc/SourceObservedUtc. Refresh giống nhau không làm stale answer/review chỉ vì thời gian.
- Validate DTO review trước khi đổi UI state; malformed 200 hiển thị lỗi và có thể retry.
- Sửa fixture enterprise review; sửa cascade của nút chuyển workspace Admin trong dark mode bằng CSS scoped, không sửa theme toàn app.

Có regression cho saved/in-flight answers, retry/budget, malformed response hồi phục tới review/snapshot, identity revision và source isolation.

### Ba use case thu thập trên UI/API

| UI | API CollectionMode | Hành vi |
|---|---|---|
| Tìm trên nền tảng | Bỏ trường / null | Tìm native, fallback theo policy hiện có |
| Tìm liên kết công khai | `public-web` | Gọi public-index provider trực tiếp; không mở native search trước |
| Đọc URL công khai | `urls` | Bỏ search; dùng URL đã biết và collector/lease/admission hiện có |

CollectionMode null bị bỏ khỏi JSON để giữ hash/receipt cũ tương thích. URL-only có thể đi cùng identity AWS đã duyệt; URL và mode tham gia request hash, trong khi snapshot vẫn kiểm tra owner/revision và phiên bản hồ sơ đã chụp. Profile đổi sau khi submit không làm job âm thầm đổi phạm vi.

UI tự nhận diện nguồn từ URL để chọn checkbox, vẫn validate canonical URL ở backend. URL-only vẫn chạy khi thiếu browser native nếu nguồn fetch được bật.

Khi server có public-index provider, UI ưu tiên Tìm liên kết công khai lúc mở lần đầu; lựa chọn mode của người dùng được giữ khi cập nhật capability. Không có public provider thì tiếp tục mặc định native như trước.

### Chạy nhiều nguồn có giới hạn

- `LiveResearch.MaxParallelSources`: mặc định **2**, cho phép 1–3.
- Tìm kiếm giữa các nguồn khác nhau có thể overlap; native search cùng nguồn vẫn có semaphore riêng.
- Query đợi slot được kiểm tra lại workspace/cancel bằng DbContext riêng trước khi thực hiện.
- Collector, checkpoint và ghi nhận evidence của một live run vẫn tuần tự trên DbContext chính. Không dùng Task.WhenAll để cùng ghi một EF context.
- Public-index provider có hàng đợi/gate chung và cooldown chung; rate limit ở chỉ mục không bị ghi thành rate limit của TikTok/Facebook.
- Hangfire default worker vẫn là cấu hình hiện hữu một worker; không quảng bá đã scale nhiều replica hay song song toàn bộ write pipeline.

### Cổng dự phòng và ngân sách

Fetch priority: native → youtube-comments → yt-dlp → metadata-only Agent Reach, khi lỗi cho phép fallback. 401/403/404/429/login/challenge không được biến thành cơ hội thử vòng provider để vượt chặn.

Gateway truyền `maxRequests` bằng budget còn lại, tối đa 6. Worker public chặn trước mỗi request, pace theo nguồn, có deadline process và không retry vô hạn. Sau phản hồi metered, số HTTP attempt được ghi nhận qua authorizer của request budget/lease. Probe thực chứng minh native 1 + SDK 5 = tổng SQL RequestCount 6.

Response có usage riêng; health có UpstreamRequests và UnmeteredCalls cho phản hồi legacy không có usage. Đây chưa phải ledger bền vững cho mọi process bị kill hoặc mọi SDK cũ; QC-08/14 còn phần vận hành cần hoàn thiện.

Cursor đang pin provider không được đổi sang provider khác để nối dữ liệu. Hai adapter SDK mới trả mẫu bounded và warning; không cung cấp pagination đầy đủ thay cho native collector. Mẫu hết cap vẫn Partial và có thể cần crawl mới/chọn phạm vi khác; không hứa resume sẽ lấy thêm được mọi comment.

## 3. Bằng chứng thực tế

Không sử dụng credential xã hội hay gọi AI. Data integration test nằm trong database SQL ngẫu nhiên, tự dọn sau mỗi lượt.

| Kiểm tra | Kết quả |
|---|---|
| youtube-comment-downloader standalone | 1 video + 25 comment/reply, 6 HTTP attempts; Partial do budget |
| yt-dlp sau điều chỉnh client | 1 video + 20 bình luận, 3 HTTP attempts; GatewaySampleLimit |
| DDGS | Probe gặp 429; giữ RATE_LIMITED và cooldown, chưa nghiệm thu live success |
| URL-only qua API/Hangfire với AWS identity đã duyệt | Bằng chứng từ cả YouTube và TikTok, Partial, khoảng 30 giây ở lượt đo |
| Public-web qua API/Hangfire | Bằng chứng từ cả YouTube và TikTok, Partial, khoảng 28 giây; đường Agent Reach đã cấu hình |
| SQL hai mode ở lượt canary | 107 canonical content records, không answer AI; API chỉ hiển thị một số comment mẫu trong receipt |
| Cố tình làm native YouTube lỗi layout | Fallback SDK thật → gateway → leased collector → SQL: **1 video + 23 bình luận, RequestCount=6**, stable provenance |
| Python SDK contracts | 8 test độc lập chạy qua 3 venv; test SDK khác skip theo isolation, hợp các lượt phủ đủ |
| PowerShell profile | Kiểm tra giữ cấu hình cũ và serialize source lists rỗng/một phần tử thành array, không scalar/null |
| Full Release SQL/.NET | **948/948 pass, 0 skip**, 8 phút 42 giây ở lượt cuối |
| JavaScript / Admin | **41 contracts pass**, TypeScript và build pass |
| UI | **13 suite pass**; enterprise audit 132 trạng thái, 0 lỗi contrast/overflow/pageerror trong tập đo |
| Local API | Đã khởi động, health/ready trả ready; không Docker |

[Canary API](../../artifacts/implementation-2026-11-18/live-api-results.json), [fallback SQL + SDK](../../artifacts/implementation-2026-11-18/gateway-live-result.json), [probe ban đầu](../../artifacts/implementation-2026-11-18/live-public-probes.json), [yt-dlp sau điều chỉnh](../../artifacts/implementation-2026-11-18/live-yt-dlp-tuned.json).

Mốc thời gian/đếm ở đây là quan sát một lần trên máy/IP hiện tại, không phải throughput hoặc uptime cam kết. Không suy ra độ chính xác insight, đầy đủ reply hoặc tỷ lệ phản ánh trên toàn nền tảng.

[Tổng hợp máy đọc được](../../artifacts/implementation-2026-11-18/implementation-summary.json), [TRX cuối](../../artifacts/implementation-2026-11-18/dotnet/implementation-final.trx). Một lượt test readiness phát hiện race ở fixture ghi đè session giả trước khi bootstrap 503 hoàn tất; đã thêm điều kiện đợi bootstrap rồi chạy lại đủ các UI suite thành công.

## 4. Các use case được hỗ trợ rõ hơn

1. **Có URL AWS:** chọn AWS đã duyệt → Đọc URL công khai → YouTube/TikTok → evidence; không search nên không tự tạo search CAPTCHA trước khi đọc URL.
2. **Chỉ có tên/query:** chọn Tìm liên kết công khai; link từ index vẫn phải qua fetch/validation và review relevance, không biến snippet thành lời khách hàng.
3. **Native lỗi layout:** adapter bình luận được thử trước metadata, theo budget còn lại; dữ liệu có warning được giữ Partial.
4. **Một nguồn lỗi:** nguồn khác vẫn chạy, dữ liệu đã lưu vẫn đọc được; search stage có tối đa 2 nguồn overlap.
5. **Nguồn yêu cầu đăng nhập hoặc CAPTCHA:** trả lý do, dừng/backoff đúng scope. URL-only không được dùng để reset cooldown đang có.
6. **Facebook/Threads không có session:** public discovery có thể tìm URL nhưng chưa có đường đọc comments đã nghiệm thu; giữ unverified/unavailable.
7. **Không có AI:** thu thập, đọc hội thoại, review thủ công và CRM hiện có vẫn dùng được; không sinh nhãn/giải pháp AI giả.

## 5. Đóng gói và CI

- Public runtime scripts, pin và constraint được đưa vào publish; không copy venv, cookie hoặc appsettings.Local.json.
- Installer tạo venv riêng bằng Python 3.11+, profile đã kiểm tra với 3.12; bootstrap pip pin 26.2.
- Advisory metadata ban đầu chỉ ra pip 24.0 từ ensurepip còn advisory. Ba venv mới đã cập nhật bootstrap; PyPI metadata của pip26.2 không có advisory tại lúc đối chiếu. Đây không phải pentest/source audit; youtube-comment-downloader dùng snapshot GitHub có version 0.1, không đủ metadata PyPI release tương ứng.
- CI thêm matrix Windows/Linux cho SDK contracts, Admin source build trước browser checks, UI collection modes và SQL integration không chấp nhận silently skipped tests.
- Image SQL CI được pin digest từ Microsoft Container Registry; chỉ là service tạm trên GitHub runner, không yêu cầu Docker trên máy local.
- Workflow đã viết nhưng chưa push/chạy GitHub Actions trong phiên này. Linux runtime, soak, restore và AWS staging vẫn cần nghiệm thu riêng.

## 6. Phần kế hoạch còn mở

Đợt này ưu tiên Phase0 và phần crawl của Phase1, cùng một số gate đóng gói/CI. Không đánh dấu toàn bộ kế hoạch 18–29 ngày công là đã hoàn thành.

Còn mở: typed intake từ review/finding sang CRM; health/ledger bền vững cho mọi provider và replica; gold AI; soak dài ngày; restore/rollback môi trường vận hành; Linux/AWS deployment; Bedrock và SSO. Xem [backlog hiện hành](../plans/2026-11-18-brandtracker-qc-backlog.json) để phân biệt closed/partial/deferred.


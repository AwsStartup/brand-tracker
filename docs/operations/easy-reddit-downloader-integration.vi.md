# Public JSON và thu thập Reddit hàng loạt

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Repo: [josephrcox/easy-reddit-downloader](https://github.com/josephrcox/easy-reddit-downloader), commit `a4f452cde63a80e3be5f936b69a11abb9cde2f76`, review ngày 03/10/2026. Checkout đọc source tại `.upstream/easy-reddit-downloader` (gitignored); không chạy downloader hay cài dependencies upstream. GitNexus chưa index repo nên review trực tiếp source.

## Kết quả phân tích

`lib/utils.js` dựng URL listing `https://www.reddit.com/r/{subreddit}/{sort}/.json?limit=...&after=...`. `lib/api.js` gọi Axios không có OAuth, phân trang theo fullname của bài cuối, hỗ trợ subreddit/user/search và file danh sách URL. Đây là endpoint JSON của website Reddit, không phải API proxy bên thứ ba. [Source utils](https://github.com/josephrcox/easy-reddit-downloader/blob/a4f452cde63a80e3be5f936b69a11abb9cde2f76/lib/utils.js), [source API](https://github.com/josephrcox/easy-reddit-downloader/blob/a4f452cde63a80e3be5f936b69a11abb9cde2f76/lib/api.js).

Nhưng repo **không tải toàn bộ cây reply**: `downloadSelfPost` chỉ duyệt top-level children rồi lấy `replies.data.children[0]` của mỗi comment. Không đệ quy mọi nhánh, không mở rộng `morechildren`, không lưu ID/parent/time vào text. Luồng comment dành cho self/text post; link/media downloader chỉ tập trung link/file media. Vì vậy output tiện đọc offline nhưng thiếu cấu trúc cho search/analytics hội thoại. [Source downloader](https://github.com/josephrcox/easy-reddit-downloader/blob/a4f452cde63a80e3be5f936b69a11abb9cde2f76/lib/downloaders.js).

Delay cố định 250 ms giữa bài không phải limiter trên từng HTTP request. Không có cơ chế quota/checkpoint tương đương backend hiện tại. Output source hiện dùng `.txt`, dù README mô tả `.md`. Package ghi MIT nhưng checkout không có LICENSE riêng. Integration này viết mới bằng C#, không sao chép Node source hoặc chạy Node sidecar.

## Implementation trong BrandTracker

| Khả năng | Cách tích hợp |
|---|---|
| Không cần OAuth | `Mode=PublicJson`, host cố định `www.reddit.com`, `.json` trước query, không Authorization/cookies |
| Giữ OAuth | `Mode=OAuth` dùng token flow hiện có; không tự đổi mode/host khi bị từ chối |
| Batch | Tối đa 50 URL, normalize/dedup, validate toàn bộ trước SQL transaction |
| Chống job lặp | `Idempotency-Key`: cùng payload trả IDs cũ, khác payload trả 409 |
| Subreddit discovery | Sort/time/limit/after, API 1–100 bài/page; UI lấy 25 bài/page vào danh sách chờ |
| Comments/replies | Duyệt toàn bộ nhánh trong response, mở rộng morechildren/subtree trong budget, giữ parent/frontier |
| Bài link/media | Lấy discussion bằng thread ID, không cần tải media |
| Hàng đợi | 100 run gần nhất, auto-refresh, xem/cancel/resume từng run |
| Export | JSON post/comments/parent/metrics/coverage/truncated, có redaction nội dung hết hạn |

Discovery chỉ trả URL; bấm đưa vào hàng đợi mới lấy/lưu comments. Budget áp dụng **từng thread**, tổng tối đa là số thread × budget. Listing có tối đa 4 attempts/page và dùng cùng limiter singleton, nhưng request discovery không thuộc budget của crawl run. Worker xử lý tuần tự. Public JSON giới hạn tối đa 10 requests/phút; đây là giới hạn ứng dụng, không phải quota Reddit cam kết.

`morechildren` batch tối đa 100 IDs. Nguồn không cho truy cập thì run Partial/Failed, giữ pending. Complete chỉ phản ánh frontier đã quan sát, không bảo đảm toàn bộ lịch sử. [Reddit API reference](https://www.reddit.com/dev/api/#GET_api_morechildren).

## Cách dùng

Prototype mặc định `Reddit:Enabled=true`, `Mode=PublicJson`. Không có request nguồn cho đến khi người dùng bấm crawl/discover.

```powershell
$env:Reddit__Mode='PublicJson'
$env:Reddit__Enabled='true'
$env:Reddit__UserAgent='TopProblem/0.1 (conversation search prototype)'
$env:Reddit__RequestsPerMinute='10'
dotnet run --project backend/src/TopProblem.Api --launch-profile http
```

PublicJson không cần ClientId, ClientSecret, RefreshToken hoặc AccessApproved. OAuth vẫn cần cấu hình tương ứng. Đổi mode cần restart; resume dùng mode hiện tại. Chỉ chạy một replica với limiter này.

```http
GET /api/reddit/discover?subreddit=redditdev&sort=new&time=all&limit=25
POST /api/reddit/threads/batch
Content-Type: application/json
Idempotency-Key: my-batch-001

{"urls":["https://www.reddit.com/comments/abc123/","https://redd.it/def456"],"topic":"Research","maxComments":500,"maxRequests":40}
```

ID ví dụ là placeholder. Trang tiếp theo gửi `after` do listing trả về. Mọi `/api/*` vẫn cần `X-Api-Key` nếu server bật key. Export: `GET /api/threads/reddit:t3_abc123/export`. Không dựng cây từ `.txt` upstream vì đã mất các nhánh và quan hệ; dùng lại thread URL. File tải xuống nằm ngoài TTL database, cần tự quản lý thời hạn lưu.

## Khả năng truy cập thực tế

Không cần OAuth để gửi request không đồng nghĩa endpoint luôn chấp nhận request hoặc cấp quyền tái sử dụng dữ liệu. README upstream không bảo đảm truy cập hiện tại. Client báo rõ 401/403, bounded retry cho 429/5xx, tôn trọng Retry-After, không tự đổi host/proxy/cookie. Production cần đối chiếu [Reddit Data API Terms](https://redditinc.com/policies/data-api-terms) theo trường hợp sử dụng.

Probe trước VPN bị lỗi Windows 10061, chưa nhận HTTP. Sau khi người dùng bật VPN Singapore, request trực tiếp tới `/comments/ptt967.json?limit=5&sort=old&raw_json=1` đã nhận **HTTP 403, Content-Type text/html**. VPN giải quyết được kết nối tới HTTP server trong lần thử này, nhưng chưa mở quyền truy cập JSON cho request. Không kết luận endpoint public luôn hỏng ở mọi IP; cũng chưa tuyên bố live download thành công.

Kiểm thử hiện tại: **41 passed, 0 failed, 0 skipped**, gồm HTTP fixtures cho public headers/endpoints/cursor/retry/errors và SQL Server thật cho batch/dedup/idempotency/checkpoint/resume/tree/search. Ứng dụng chạy local dùng client thật; fixture chỉ dùng trong tests và demo được gắn nhãn.

Luồng thật qua API ứng dụng cũng xác nhận `Failed`, `PublicJsonAccessDenied`, 1 request đã dùng, 0 comments ở lần thử VPN; không retry 403. HTTP smoke kiểm tra thêm export và validation batch/discovery đã qua. Release publish thành công. Browser đã kiểm tra chế độ PublicJson, validation URL, hiển thị queue/lỗi và nút export; công cụ browser không xác nhận được download event, nên file JSON được kiểm chứng riêng qua HTTP tại `artifacts/thread-demo-export.json`.

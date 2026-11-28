# Vận hành cổng crawl dự phòng

Ngày 17/11/2026. Module mặc định tắt; bật bằng cấu hình server sau khi có runtime phù hợp.
Không có migration mới. Không thay assembly, payload Hangfire, owner/workspace hoặc canonical content IDs.

Cập nhật local cùng ngày: đã sửa tương thích migration nền và chạy host trên SQL Server 2019,
native browser/gateway bật, 76 SQL tests đạt. Xem [Windows không Docker](local-windows.vi.md).
Các ghi nhận chưa nghiệm thu SQL 2019 ở cuối tài liệu là trạng thái trước bản sửa này.

## Cách cổng hoạt động

1. Native adapter hiện có chạy trước, tôn trọng source enabled/disabled.
2. Chỉ lỗi transport/layout/setup hoặc discovery không có URL sử dụng được mới mở chuỗi fallback.
3. Các provider chạy theo thứ tự `Providers`. Tối đa 8 cổng, mỗi lần gọi có deadline 1–50 giây.
4. HTTP 429, 401/403, login/challenge, not-found, budget, quyền workspace, lease và cursor không hợp lệ dừng chuỗi.
5. Retry-After đang có hiệu lực dừng lần thử hiện tại. Không chuyển cổng để lách giới hạn nguồn.
6. Cổng lỗi liên tiếp được circuit breaker tạm ngưng; cổng tiếp theo có thể phục vụ. Sau cooldown chỉ một lời gọi được probe tại mỗi tiến trình.
7. Khi đã nhận một trang, cursor khóa theo source/post/provider. Job cũ dùng cursor raw tiếp tục vào native.
8. Khi tràn comment budget, giữ điểm bắt đầu của trang và provider để đọc lại/dedupe; không nhảy sang trang tiếp theo.

Không chuyển provider giữa một pagination đã bắt đầu. Khi cổng đó mất lâu dài, giữ run Partial và dùng
luồng refresh/thu thập mới hiện có để bắt đầu lượt mới; không sửa tay cursor trong SQL.
Không xóa provider đang giữ checkpoint cho đến khi các run của nó đã được xử lý.
Giữ module bật khi còn cursor `bt-gateway-v1:`; tắt ngay sẽ khiến native không hiểu cursor mới.
Rollback image cần giữ bản có hỗ trợ đọc cursor này hoặc hoàn tất/dừng các run mới trước.

## Local hoặc Docker

Local: cài virtualenv và ghép nhóm cấu hình ở [README bridge](../../tools/agent-reach/README.md).
Không ghi đè toàn bộ `appsettings.Local.json` nếu đã có cấu hình database/tài khoản.

Docker từ root repo, thêm vào `.env` một `CRAWL_GATEWAY_API_KEY` ngẫu nhiên ít nhất 32 ký tự:

```bash
docker compose -f compose.yaml -f infra/docker/compose.crawl-gateways.yaml up -d --build
```

Compose mẫu gồm `crawl-primary` và `crawl-backup` trên mạng nội bộ; không publish port ra host.
API tự bật nhóm `CrawlGateways` qua môi trường trong override này. Dùng SQL Server 2022+.
Nếu dùng compose local khác, áp dụng cùng override và giữ cấu hình DB/volume/keyring của stack đó.
Hai replica có thể phục hồi lỗi tiến trình, nhưng vẫn chung upstream, DNS và egress; không xem đây là hai nguồn dữ liệu độc lập.

Bridge container chạy non-root, root filesystem chỉ đọc, tmpfs hữu hạn, giới hạn RAM/CPU,
Python 3.12 và Node 24 cho runtime JavaScript của yt-dlp,
API key và không có phiên đăng nhập. State upstream public-only nằm trong tmpfs; cooldown platform dùng SQL governor của API.
HTTP nội bộ plaintext được opt-in qua `AllowInsecureInternalHttp`; kết nối bên ngoài dùng HTTPS.
Các gateway URL/executable chỉ được lấy từ cấu hình server; HTTP request khách hàng không được chỉ định chúng.

## Thêm nhà cung cấp độc lập

Một provider là HTTP endpoint hoặc process JSON. Không cần đổi collector để thêm cổng tương thích:

```json
{
  "Id": "licensed-provider",
  "Endpoint": "https://crawler.example.invalid/v1/execute",
  "SearchSources": ["facebook", "tiktok", "threads"],
  "FetchSources": ["facebook", "tiktok", "threads"],
  "TimeoutSeconds": 40
}
```

Đây là mẫu hợp đồng, chưa phải connector của một dịch vụ đã hoạt động. Đặt `ApiKey` bằng môi trường/secrets manager.
Provider phải có quyền lấy nguồn và chuyển output thật sang hợp đồng bên dưới. Không bật khả năng chưa kiểm chứng.
Các channel X/Instagram/Xiaohongshu của upstream chưa được thêm vào BrandTracker: cần SourceIds,
capabilities, parser, ownership, retention và test riêng trước khi sử dụng.

## Hợp đồng v1

Request process: một dòng JSON trên stdin; response: một JSON trên stdout và exit 0.
Không dùng shell; query là dữ liệu JSON, không phải tham số thực thi tùy ý.
HTTP dùng POST endpoint cấu hình, header `X-Api-Key`, body/response cùng schema.

```json
{"operation":"search","source":"youtube","query":"FPT Software","limit":10,"sort":"relevance","timeRange":"all"}
```

```json
{"operation":"fetch","source":"youtube","postId":"jNQXAC9IVRw","cursor":null,"sourceUrl":null}
```

Response search:

```json
{"schemaVersion":1,"source":"youtube","operation":"search","search":{"urls":["https://www.youtube.com/watch?v=jNQXAC9IVRw"],"limitation":"GatewayDiscoveryOnly","ranking":"gateway-discovery","timeRange":"all"}}
```

Response fetch:

```json
{"schemaVersion":1,"source":"youtube","operation":"fetch","complete":false,"page":{"contents":[{"id":"youtube:v_jNQXAC9IVRw","source":"youtube","externalId":"v_jNQXAC9IVRw","kind":"Post","postId":"youtube:v_jNQXAC9IVRw","permalink":"https://www.youtube.com/watch?v=jNQXAC9IVRw","title":"Tiêu đề gốc","body":"Mô tả gốc"}],"nextCursor":null,"warning":"GatewayCommentsUnavailable"}}
```

`complete:true` chỉ dùng khi provider thực sự kết thúc tập có thể truy cập; không chứng minh bao phủ toàn mạng xã hội.
Thiếu xác nhận và không còn cursor/warning được đổi thành `GatewayCoverageUnverified`, nên run giữ Partial.
Trang đầu bắt buộc có post gốc; source/post ID phải khớp request. Một trang tối đa 1.000 content.
Comment IDs dùng `c_` cho YouTube/TikTok, `t1_` cho Facebook/Threads/Hacker News/Reddit archive;
giữ ID gốc nền tảng để dedupe xuyên provider. Không hash ID tùy tiện hoặc gộp bình luận vào body post.
Parent thuộc cùng source, postId thuộc đúng root. Comment permalink chỉ là dữ liệu tham khảo, không được backend truy cập lại tùy ý.

Response lỗi:

```json
{"schemaVersion":1,"source":"youtube","operation":"fetch","errorCode":"RATE_LIMITED","retryAfterUtc":"2026-11-17T10:00:00Z"}
```

Nhận `RATE_LIMITED`, `NEED_LOGIN`, `PLATFORM_BLOCKED`, `NOT_FOUND`, `NEED_SETUP`, `TIMEOUT`,
`UPSTREAM_BROKEN`, `GatewayUnsupportedScope`. Không trả message chứa token/cookie hoặc nội dung khách hàng.
Transport đọc tối đa 2 triệu ký tự stdout/body và 32.000 ký tự stderr; JSON sai hoặc quá cỡ bị từ chối.
Child process timeout/hủy bị kết thúc; HTTP không tự theo redirect, không gửi token sang URL trả về.

## Ngân sách, quyền và provenance

- Mỗi gateway fetch attempt tiêu thụ một đơn vị `RequestBudget`, kể cả thất bại. Một đơn vị là **lời gọi gateway**;
  số HTTP request do Agent Reach/nhà cung cấp thực hiện bên trong không được instrument ở bản này.
  Không dùng `RequestCount` để quảng cáo giới hạn chính xác số request upstream hoặc chi phí dịch vụ bên thứ ba.
- Search vẫn dùng giới hạn/budget của luồng live hiện có; không đưa trích đoạn discovery vào ContentStore.
- Gateway calls dùng cùng SQL SourceGovernor cho sáu nguồn đã có; Reddit search giữ cơ chế upstream riêng.
- Bài/comment hợp lệ đi qua SourceCollector → lease/fencing → ContentStore → admission transaction hiện có.
- Raw response bên thứ ba không lưu lại; chỉ giữ `crawlGateway.provider`, thời điểm quan sát và `completenessVerified:false`.
  Hash/filter/TTL được backend tính lại; chính sách ContentStorage và suppression vẫn có hiệu lực.
- Không cung cấp cơ chế đọc cache cũ giả làm dữ liệu mới. Dữ liệu đã lưu tiếp tục đọc theo grant/expiry hiện hữu.

## Quan sát và khôi phục

Admin đã đăng nhập: `GET /api/admin/collection/gateways` trả provider/source/action, successes/failures,
lastError, trạng thái Ready/Degraded/CoolingDown và thời điểm thử lại. Không trả endpoint, executable, key, query hoặc body.
`healthScope:"process-local"`: counter/circuit của cổng reset khi restart, mỗi API replica có snapshot riêng.
SQL source pause, budget, checkpoint, lease và run recovery vẫn bền qua restart. Chưa có SLO dashboard cho gateway.

Capabilities trong UI cho chọn source có gateway đã cấu hình ngay cả khi thiếu native browser;
trạng thái là chưa xác minh, không phải lời hứa truy cập thành công. Source/live disabled và cấu hình Reddit
vẫn có hiệu lực. Khi chỉ dùng backup, capabilities chỉ quảng bá relevance/all để tránh bỏ qua bộ lọc.

`GET /health/live` của bridge không gọi upstream, không xác nhận parser, session hay độ phủ.
Theo dõi riêng số discovery URL hợp lệ, post/comment nhận được, tỷ lệ Partial và tuổi của observation.

Backup dữ liệu: giữ backup SQL và keyring theo quy trình hiện có; dùng
[công cụ kiểm tra/phục hồi](data-recovery.vi.md) cho snapshot. Chỉ restore vào DB riêng trước khi đối chiếu;
không khôi phục nội dung bị Suppressed/Deleted từ bản sao. Gateways không thể khôi phục dữ liệu chưa từng thu được.

## Gate trước production

1. Build/test offline và test SQL trên 2022+; thử overflow/resume, revoked workspace, cancel và budget.
2. Build Docker trên kiến trúc triển khai; health và kill/restart một gateway khi có run.
3. Smoke một URL/truy vấn công khai cho từng nguồn có quyền sử dụng; ghi số bài/comment/partial thực tế.
4. Thử provider độc lập thay vì chỉ replica cùng upstream; giữ checkpoint và dữ liệu đã commit.
5. Chạy restore drill SQL/keyring, sau đó canary và giám sát lỗi/chi phí.

Ngày 17/11 đã smoke metadata YouTube thành công trên host. Docker chưa chạy ở máy này;
SQL local 2019 không chạy được migration nền dùng `ISJSON(..., ARRAY)`. Không coi kết quả host là nghiệm thu production.

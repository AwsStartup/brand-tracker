# Public crawl local — không cookie/key, không Docker

Profile bổ sung ba adapter đã pin: DDGS public discovery, youtube-comment-downloader và yt-dlp YouTube comments. Native clients và Agent Reach hiện có vẫn được dùng. [Research và giới hạn](../research/public-crawl-integration-2026-11-18.vi.md).

## Cài và bật

Từ `D:\AWS\brand-tracker`, dùng SQL Server local đã cấu hình:

~~~powershell
.\scripts\public-crawl.ps1 -Action install
.\scripts\public-crawl.ps1 -Action probe
.\scripts\public-crawl.ps1 -Action enable
.\scripts\local.ps1 -Action start
~~~

Installer mặc định gọi Python3.12 qua `py -3.12`. Nếu cần chỉ định:

~~~powershell
.\scripts\public-crawl.ps1 -Action install -Python "C:\Users\admin\AppData\Local\Programs\Python\Python312\python.exe"
~~~

`probe` chỉ xác nhận package có trên máy, không phải live coverage. `enable` giữ cấu hình SQL/AI khác, tạo backup riêng trong .secrets và ghi profile atomic. Nếu API đang chạy, stop/start để áp dụng:

~~~powershell
.\scripts\local.ps1 -Action stop
.\scripts\local.ps1 -Action start
.\scripts\local.ps1 -Action status
~~~

Mở [BrandTracker local](http://127.0.0.1:5188/#collect). Ba provider mới và public discovery của Agent Reach đã cấu hình được bật trên máy phát triển trong đợt triển khai này. Không thay đổi hạn mức gói hoặc bật AI.

## Chọn use case

- **Đọc URL công khai:** chọn brand/hồ sơ đã duyệt, chọn mode, dán URL. Checkbox nguồn nhận diện từ URL; backend kiểm tra URL và quyền lần nữa. Không gọi social search trước.
- **Tìm liên kết công khai:** dùng public-index provider đã cấu hình. Chỉ hỗ trợ relevance/all; chỉ mục có thể cũ hoặc thiếu URL phù hợp.
- **Tìm trên nền tảng:** giữ native search, có thể yêu cầu session/login/challenge theo nguồn.

YouTube là nguồn anonymous đã kiểm tra. TikTok có URL công khai đọc được trong canary nhưng chưa có bảo đảm mọi video/bình luận. Facebook/Threads chưa có full-comment access đã xác minh không đăng nhập.

Khi public provider đã cấu hình, giao diện ưu tiên mode này lúc mở; có thể đổi lại native hoặc URL-only bất cứ lúc nào.

## Đa luồng có giới hạn

Có thể cấu hình server:

~~~json
{
  "LiveResearch": {
    "MaxParallelSources": 2
  }
}
~~~

Chấp nhận 1–3; mặc định 2. Chỉ discovery giữa các nguồn overlap. SQL/checkpoint của một lượt vẫn tuần tự và source gate giữ giới hạn riêng. Không tăng worker/replica nếu chưa kiểm tra rate, memory và SQL lease tương ứng.

## Khi gặp lỗi hoặc thiếu dữ liệu

| Trạng thái | Cách xử lý |
|---|---|
| Partial / sample limit | Đọc phần đã lấy được; kiểm tra số comment/reply, chọn URL/phạm vi khác nếu cần |
| Request budget | Không tự tăng/retry vô hạn; xem số request và checkpoint của lượt |
| RATE_LIMITED | Chờ RetryAfter/cooldown; không khởi động lại cổng để xóa hạn mức |
| Login/challenge/access denied | Nguồn chưa phù hợp anonymous; giữ trạng thái và dùng nguồn khác |
| Native layout error | Cổng comments được thử trước metadata, trong budget còn lại |
| Chỉ có metadata | Có bài không đồng nghĩa đã có comment; không dùng snippet làm evidence khách hàng |
| DDGS không trả URL | Index có thể thiếu hoặc bị giới hạn; không kết luận thương hiệu không có vấn đề |

Không import cookie trình duyệt, tự động login, giải CAPTCHA, tải video/audio hoặc gọi model trong profile này.

Health Admin tại `/api/admin/collection/gateways` yêu cầu quyền Admin. Usage mới có upstream HTTP attempts; response legacy không có số liệu được đánh dấu unmetered. Health process-local chưa thay telemetry/ledger nhiều replica.

## Kiểm tra và rollback

~~~powershell
.\scripts\tests\public-crawl-config.ps1
node frontend/tests/public-collection-modes-ui.cjs
.\scripts\public-crawl.ps1 -Action disable
~~~

Disable bỏ các provider public được chọn; các adapter đã có trước vẫn giữ. Muốn khôi phục chính xác cấu hình cũ, dùng file backup .secrets do enable tạo, kiểm tra đúng file rồi khôi phục khi API đã dừng. Không chia sẻ nội dung backup vì có cấu hình riêng.

Pin cập nhật ở `tools/public-crawl/upstream-pins.json`; review commit/hash/license, chạy contracts và canary trước khi nâng. Không cài trực tiếp main.zip tại mỗi lần job chạy.

Gói publish có installer/worker/pin/lock nhưng chưa chứa Python/venv. Máy triển khai phải cài runtime và dùng executable/path của máy đó; không copy đường dẫn Windows sang Linux. Stock API Docker image chưa tự có các venv này.


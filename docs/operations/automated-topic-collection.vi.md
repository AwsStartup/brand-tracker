# Thu thập tự động theo chủ đề — 10/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

## Kết quả kiểm tra lỗi hiện tại

Hangfire vẫn kiểm tra lịch mỗi phút. Database có hai lịch Reddit đang bật nhưng các lượt gần nhất thất bại với `PublicJsonAccessDenied` hoặc `SourceTransportFailure`; lịch Hacker News đã bị tắt trước lần cập nhật này. Không có crawl đang chờ/chạy tại thời điểm kiểm tra. Nhãn “Đang bật” trước đây chỉ nói cấu hình lịch, không chứng minh nguồn đã trả bài/comment.

Một worker duy nhất trước đây xử lý cả crawl, phân tích và kiểm tra lịch. Crawl dài có thể trì hoãn lịch. Hiện đã tách một worker `scheduler` và một worker `default`, cùng Hangfire SQL; kiểm tra log trạng thái job xác nhận queue `scheduler` được xử lý thành công. Việc tách queue dùng cơ chế [Hangfire QueueAttribute và cấu hình worker](https://docs.hangfire.io/en/latest/background-processing/configuring-queues.html).

Không thay đổi hoặc tự bật/tắt ba lịch cũ. Reddit vẫn cần quyền truy cập nguồn phù hợp; việc sửa bộ lập lịch không làm hết lỗi từ chối public JSON.

## Cách dùng

1. Mở **Nguồn dữ liệu → Tạo / chỉnh lịch thu thập**.
2. Chọn **Tìm bài theo chủ đề**, nhập tên và từ khóa cụ thể, ví dụ `sinh viên IT tìm việc`.
3. Chọn YouTube, Reddit, Facebook, Threads hoặc TikTok. Mỗi lịch theo dõi một nền tảng; tạo thêm lịch cho cùng chủ đề để theo dõi các nền tảng khác.
4. Chọn thứ tự và thời gian bài đăng theo khả năng nguồn. YouTube/Reddit mặc định form là ngày gần đây; có thể đổi mọi thời điểm. Facebook/Threads/TikTok chỉ hỗ trợ mọi thời điểm trong adapter hiện có, không giả lập bộ lọc mới.
5. Chọn mỗi giờ, 2/6/12 giờ, mỗi ngày hoặc mỗi tuần; đặt số tác vụ, comment mới và lượt tải. Bấm **Bật lịch thu thập** để lưu SQL và yêu cầu kiểm tra đầu tiên.
6. Xem trạng thái worker, lỗi nguồn, lịch sử kiểm tra, bài đang theo dõi và hàng đợi crawl. Có **Chạy ngay**, **Chỉnh lịch**, **Tắt lịch/Bật lại lịch**.

Ví dụ bắt đầu: YouTube, `sinh viên IT tìm việc`, bài trong ngày, mỗi 6 giờ, 2 tác vụ, 50 comment mới và 30 lượt tải mỗi tác vụ. Từ khóa quá rộng có thể trả bài lạc đề; đây là kết quả search của nền tảng, chưa phải kết luận ngữ nghĩa đã được AI xác minh.

Chỉnh lịch thay đổi tên, thứ tự, thời gian bài, chu kỳ và budget. Để đổi chủ đề, nguồn hoặc subreddit, tạo lịch mới và tắt lịch cũ nếu cần; dữ liệu/bài theo dõi và lịch sử cũ được giữ riêng. Lưu thay đổi đặt lần kiểm tra tiếp theo từ thời điểm lưu; **Chạy ngay** có thể đưa lịch đến hạn sớm hơn. Bật lại giữ thời điểm đến hạn hiện có.

## Cơ chế chạy

- Bộ lập lịch kiểm tra mỗi phút, lấy tối đa ba lịch đến hạn. Mỗi lịch có lease SQL 15 phút; các worker không nhận trùng cùng lịch. Mỗi lịch dùng scope/DbContext riêng để lỗi ở một lịch không làm hỏng scope của lịch tiếp theo.
- Topic mode gọi `ISocialSearch` hiện có, dùng search của chính nền tảng hoặc API tìm kiếm Reddit được cấu hình. Không gọi công cụ tìm kiếm web. Tìm tối đa 20 ứng viên, chuẩn hóa/dedup URL/ID và giữ thứ hạng nền tảng khi chọn các bài mới cùng thời điểm đến hạn.
- Lưu URL thật vào CrawlRun, gồm đường dẫn Facebook group/permalink. Bài mới được gắn chủ đề lịch; refresh tiếp tục giữ chủ đề đã lưu của bài/lượt trước nếu có.
- Dùng lại `ScheduledObservationPlanner`: thêm bài mới, cập nhật bài đã hoàn tất, tiếp tục checkpoint khi hết budget và thử lại có giới hạn. Nội dung đi qua collector/storage hiện có, giữ comment/reply, liên kết cha/con và các metric mà nguồn trả về. Không khẳng định thu được tất cả comment nếu nguồn hoặc budget không cho phép.
- Lỗi tìm bài mới vẫn cho phép kiểm tra/cập nhật các bài đã theo dõi độc lập, ghi `Partial` kèm mã lỗi. Không dùng kết quả search bị challenge/login wall để báo thành công.
- Khám phá nguồn có deadline hai phút. Lỗi được ghi trong lịch sử; không lặp lại mỗi phút vì lịch đã được chuyển sang kỳ tiếp theo. Request chạy ngay chỉ cho một yêu cầu đang chờ và ít nhất một phút giữa hai lần kiểm tra.
- Các lượt crawl đã ghi SQL nhưng chưa enqueue do gián đoạn được cơ chế Maintenance hiện có phục hồi. Tắt lịch ngăn thêm việc; không tự hủy job đã xếp hàng.
- Không có dependency AI trong dịch vụ lịch. Không tạo AnalysisRun, embedding hay tính quota AI từ lịch. Phân tích AI tiếp tục theo thao tác người dùng.

Chu kỳ là khoảng cách theo phút từ lúc bắt đầu kiểm tra, không phải giờ cố định trên lịch như 08:00 mỗi ngày. Server phải hoạt động và `Jobs:Enabled=true`. Khi khởi động lại, lịch quá hạn được nhận dần, không chạy bù toàn bộ kỳ bị bỏ lỡ. [Hangfire kiểm tra recurring job theo phút và yêu cầu server hoạt động](https://docs.hangfire.io/en/latest/background-methods/performing-recurrent-tasks.html). Để vận hành 24/7 cần triển khai API dưới service/container hoặc cấu hình host luôn chạy; một tiến trình local không chạy khi máy tắt.

## Giới hạn và quyền truy cập

- Tối đa 20 lịch/workspace; 60–10.080 phút; 1–10 tác vụ, 1–200 comment mới và 1–100 lượt tải/tác vụ. Lịch theo dõi tối đa 200 bài. Kết quả tìm mới ngoài giới hạn theo dõi không được tự thêm vô hạn.
- Backlog 50 crawl thì hoãn nhận thêm việc. Các giới hạn tiếp tục/thử lại/cap 5.000 comment hiện có vẫn áp dụng; bài cần kiểm tra thủ công được ghi lý do dừng.
- Các API lịch/trạng thái chỉ dành cho admin khi hệ thống tài khoản bật; thao tác ghi phải có CSRF. Không ghi cookie hoặc mật khẩu vào lịch.
- Facebook/Threads/TikTok có thể cần phiên đăng nhập hợp lệ hoặc yêu cầu xác minh. Chưa xác nhận crawl có đăng nhập ở các nền tảng này; giữ nguyên lựa chọn trước đó của người dùng là kiểm thử phần độc lập. Không có cam kết vượt chặn hay lấy đủ mọi reply.
- Lịch không tự xóa dữ liệu đã thu thập. Chính sách lưu không thời hạn hiện tại được giữ nguyên.

## API

```json
POST /api/collection/schedules
{
  "name": "Tìm việc IT — YouTube",
  "mode": "topic",
  "source": "youtube",
  "query": "sinh viên IT tìm việc",
  "sort": "relevance",
  "timeRange": "day",
  "intervalMinutes": 60,
  "maxPosts": 2,
  "maxComments": 50,
  "maxRequests": 30
}
```

- `GET /api/collection/status`: Jobs bật/tắt, heartbeat worker lịch/crawl, backlog, số lịch đến hạn và lần kiểm tra gần nhất. Worker online không đồng nghĩa nguồn crawl được.
- `GET /api/collection/schedules`: lịch và lượt kiểm tra gần nhất; `Complete` nghĩa là kiểm tra/xếp hàng hoàn tất, kết quả tải bài/comment xem ở CrawlRun.
- `PUT /api/collection/schedules/{id}`: cùng cấu trúc request, giữ nguyên phạm vi nguồn/chủ đề; lỗi `ScheduleBusy` nếu đang có lease.
- `POST /api/collection/schedules/{id}/run` với `{}`: 202 khi đưa đến hạn; 409 nếu đã chờ/đang chạy/vừa chạy hoặc tắt lịch; 503 nếu Jobs tắt.
- `POST /api/collection/schedules/{id}/enabled` với `{"enabled":true|false}`.
- `GET /api/collection/schedules/{id}/checks` và `/posts`: lịch sử, bài theo dõi.

## Kiểm chứng

- Build 0 warning/error. Bộ đầy đủ **501/501 .NET/SQL/HTTP đạt**, 0 skipped trước thay đổi ưu tiên thứ hạng cuối cùng; sau thay đổi đó **27/27 kiểm thử lịch đạt**, gồm test mới hai worker cùng nhận lịch và ưu tiên top của nền tảng. Bộ topic mới **12/12 đạt lại** sau hoàn thiện test SQL theo môi trường.
- Kiểm thử bao gồm 5 nền tảng bằng dữ liệu mô phỏng, URL group Facebook, ngăn gọi AI, lỗi đăng nhập, refresh bài đã biết khi search lỗi, scope bất biến, cooldown, lease, cách ly lỗi từng lịch, admin/CSRF và Jobs tắt.
- Playwright `tests/topic-schedules-ui.cjs` đạt: tạo/sửa lịch giờ/ngày, bộ lọc đúng nền tảng, chạy ngay, lịch sử, tắt lịch, escape nội dung, dark/light/mobile không tràn ngang. `tests/research-history-ui.cjs` đạt hồi quy.
- Tìm YouTube thật với `sinh viên IT tìm việc` trả hai URL/video liên quan từ trang search YouTube, không có limitation. Đây là kiểm chứng bước discovery, chưa phải kiểm chứng toàn luồng lịch mới tải comment thật hằng giờ trong nhiều ngày.
- API thực tế `/api/collection/status`: `Ready`, schedulerOnline/crawlerOnline đều true. Log Hangfire xác nhận các lượt ScheduledCollectionJob được enqueue `scheduler`, xử lý bởi worker `scheduler` và Succeeded.
- Database COPY_ONLY/CHECKSUM đã RESTORE VERIFYONLY trước migration `20261010160125_TopicCollectionSchedules`; **3.507 Contents giữ nguyên**, ba lịch cũ giữ trạng thái. Migration chỉ thêm Mode/Query/TimeRange, chuyển lịch cũ thành listing/all.

Ảnh giao diện và kết quả kiểm thử nằm trong `artifacts/topic-schedules-ui`, `artifacts/topic-scheduler-full-tests`, `artifacts/topic-scheduler-final-tests`, `artifacts/topic-scheduler-delivery-tests`; không commit artifact hoặc thông tin phiên đăng nhập.

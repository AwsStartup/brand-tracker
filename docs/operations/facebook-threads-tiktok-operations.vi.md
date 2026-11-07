# Facebook / Threads / TikTok — triển khai và kiểm chứng

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 10/10/2026. Bản này nối phiên do quản trị viên tạo vào cả native search và bộ tải bài/bình luận. Chưa có phiên đăng nhập trên máy kiểm tra; chưa xác nhận crawl có đăng nhập thành công. Người dùng đã chọn tiếp tục kiểm thử phần độc lập trước.

## Những điểm đã sửa

| Nguồn / lớp | Hành vi hiện tại |
|---|---|
| Facebook search | Giữ permalink bài trong nhóm; bỏ link trỏ trực tiếp đến bình luận; không loại nhầm nội dung `data-ad-preview="message"` là quảng cáo. Tiêu đề lấy nội dung bài thay vì chỉ nhãn thời gian. Loại card có nhãn Sponsored/Được tài trợ nhận diện được. Đây chưa phải bộ nhận diện mọi loại quảng cáo. |
| Facebook collection | Phiên được dùng cho resolver, tải nội dung và bình luận. Khi có phiên đăng nhập, bootstrap lấy token từ trang của nền tảng và gửi `av`, `__user`, `fb_dtsg` nhất quán với phiên. Bootstrap tính vào request budget, token cache 5 phút và đổi khi thay file phiên. |
| Threads search | Nhận link `/t/` trong cả hai loại main landmark; gộp URL khác tài khoản/host nhưng cùng shortcode; lấy nội dung card và ngày đăng nếu có `time[datetime]`. Không thêm fallback feed có thể lẫn bài không thuộc kết quả search. |
| Threads collection | Dùng cookie container của phiên riêng; lấy lại LSD khi đổi phiên; trạng thái đăng nhập trong biến Relay và header được điều chỉnh. Schema, kiểm tra ID bài, quan hệ parent/reply và checkpoint giữ nguyên. Nhánh có đăng nhập mới được kiểm thử bằng fixture. |
| TikTok search | Quan sát response native `/api/search/item/full/` đúng keyword; nhận lượt thích, số bình luận và thời điểm đăng từ dữ liệu nguồn. Giữ số 0, không suy ra số đếm từ nhãn viết tắt. |
| TikTok collection | Tải thông tin video, comment và reply dùng cùng cookie container và User-Agent được lưu từ trình duyệt. Không tạo chữ ký giả hay giải CAPTCHA; có phiên cũng chưa bảo đảm endpoint trả dữ liệu. |
| Kết quả một phần | Khi vòng tìm tiếp theo gặp đăng nhập/xác minh/timeout, giữ kết quả đã quan sát và trả limitation cùng thông tin truy vấn. Nội dung bài có câu “Something went wrong” hoặc “log in to see” không làm bỏ kết quả hợp lệ. |
| Giao diện | Hiển thị giới hạn của kết quả một phần; số TikTok được ghi “lượt thích”; lỗi phiên có thông báo tiếng Việt cả trong crawl thường và live research. |
| Tiếng Việt trên Windows | Ép UTF-8 cho stdin/stdout/stderr của tiến trình Node. Kiểm thử xuyên tiến trình đã phát hiện bảng mã mặc định làm hỏng tiêu đề tiếng Việt; có regression test giữ nguyên “Mất mạng”. |

## Tạo và kiểm tra phiên

Chạy từ thư mục repo:

```powershell
node tools/native-search/session.cjs facebook
node tools/native-search/session.cjs threads
node tools/native-search/session.cjs tiktok
node tools/native-search/doctor.cjs facebook threads tiktok --query "FPT"
```

Mỗi lệnh session mở cửa sổ trình duyệt để quản trị viên đăng nhập trực tiếp trên nền tảng, rồi nhấn Enter trong terminal. Chưa thấy cookie đăng nhập thì không ghi đè phiên cũ. Có cookie chỉ là điều kiện lưu phiên, không chứng minh phiên truy cập được search/comment. `doctor` thực sự mở native search, trả số kết quả và mã giới hạn; `collection: NotProbed` nghĩa là chưa thử tải bình luận.

Mặc định CLI và API cùng dùng `.secrets/native-search/{platform}.json`, tính từ vị trí script. Không cần sửa cấu hình khi dùng vị trí mặc định. Thư mục này đã được gitignore và phải nằm ngoài thư mục static public. File chứa thông tin phiên riêng của quản trị viên; không chia sẻ qua chat hoặc commit. Script ghi file tạm rồi đổi tên; mode 0600 áp dụng nơi hệ điều hành hỗ trợ, quyền Windows phụ thuộc ACL của thư mục.

Nếu dùng vị trí riêng, cấu hình cùng một thư mục tuyệt đối ở hai phía:

```powershell
$env:TOPPROBLEM_NATIVE_SESSION_DIRECTORY="D:\private\brandtracker-sessions" # CLI session/doctor
$env:LiveResearch__SessionDirectory="D:\private\brandtracker-sessions"     # tiến trình API
```

API đọc lại khi file đổi hoặc bị xóa, không cần restart chỉ để đổi phiên. Cookie được giới hạn đúng nguồn, HTTPS và host cho phép. Phiên sai định dạng báo `NativeSessionInvalid`; phiên có cookie xác thực hết hạn báo `NativeSessionExpired`, không âm thầm đổi sang ẩn danh. Khi xóa file, cookie tài khoản cũ được loại khỏi container. Không có endpoint cho người dùng thường tải lên cookie hoặc chọn đường dẫn phiên server.

## Kiểm tra live chưa đăng nhập, 10/10/2026

| Nguồn | Từ khóa | Kết quả |
|---|---|---|
| Facebook | FPT | 0 kết quả, `NativeSearchPageUnavailable` |
| Threads | FPT | 0 kết quả, `NativeSearchLoginRequired` |
| TikTok | FPT | 0 kết quả, `NativeSearchChallenge` |

Không thử vượt xác minh. Không báo ba nguồn đã hoạt động đầy đủ hoặc đã thu thập dữ liệu thật có đăng nhập.

## Kiểm chứng độc lập

- `dotnet build backend/tests/TopProblem.Tests --no-restore -p:UseAppHost=false -o artifacts/native-three-build`.
- `NativeSourceSessionTests`: cô lập cookie/host, bỏ cookie hết hạn, thay/xóa/khôi phục file, không giữ tài khoản cũ, expiry giữa các request, bootstrap Facebook tính budget/cache và form đi vào collector, Threads bỏ header logged-out và dùng CSRF, metadata TikTok giữ nguyên qua server.
- `node tests/native-search-providers.cjs` và `node tests/native-three-providers.cjs`: URL/rank, card Facebook thường và quảng cáo, group permalink, Threads shortcode, TikTok metadata, atomic save, phiên sai/hết hạn, lỗi trong nội dung bài và giữ kết quả một phần. Ca search loop chạy Edge với request được chặn và trả fixture, không phải kiểm chứng nền tảng thật.
- `node tests/live-research-ui.cjs`: native controls, quyền nguồn, retry/idempotency, progress, bằng chứng escape, resume/cancel, theme/mobile.
- `node tests/native-three-ui.cjs`: kết quả một phần, tiếng Việt, 0 lượt thích TikTok, số bình luận, thông báo phiên, escape và mobile.

Kết quả cuối: **474/474 kiểm thử .NET/SQL/HTTP đạt** (`artifacts/native-three-verified-tests`); build 0 warning/error. Các bộ Node/Playwright nói trên được kiểm tra riêng. API local khởi động lại với `/health/ready` trả `ready`.

## Phần còn cần kiểm chứng / cải thiện

1. Đăng nhập từng nguồn và chạy lại doctor; sau đó crawl bài thật có root comment và reply, đối chiếu nội dung, số đếm, cursor, parent và dữ liệu lưu. Session search thành công không đồng nghĩa collection thành công.
2. Facebook vẫn dùng public-web query/doc_id; continuation của một số nhánh reply chưa được xác minh. Giữ `FacebookRepliesUnverified`/`FacebookPublicCoverageLimited`, không gắn nhãn “đủ toàn bộ”. Token/bootstrap authenticated có thể cần cập nhật theo HTML thật.
3. Threads vẫn phụ thuộc schema Relay/doc_id. Không phỏng đoán parent khi nguồn thiếu dữ liệu; giữ cảnh báo phân trang/reply và cần kiểm tra relevance của search bằng mẫu thật.
4. TikTok có thể yêu cầu ngữ cảnh/chữ ký của trình duyệt dù cookie còn hạn. Lớp phiên HTTP không giải quyết mọi trường hợp này. Cần kiểm chứng hoặc bổ sung adapter quan sát comment response do giao diện native tạo, kèm budget và checkpoint; chưa triển khai adapter đó trong bản này.
5. Live research vẫn giới hạn 20 kết quả, 1–2 bài và 50 bình luận/bài, 6 request/bài. Không tự mở rộng toàn mạng hoặc tự gọi AI khi bị chặn. Các post/comment đã lưu không bị tự xóa.

Nguồn đối chiếu: [TikTok-Api search](https://github.com/davidteather/TikTok-Api/blob/main/TikTokApi/api/search.py), [threads-cli search](https://github.com/tamnd/threads-cli/blob/main/threads/search.go), [facebook_post_comment_scraper](https://github.com/mohdtalal3/facebook_post_comment_scraper). Các repo giúp đối chiếu giao thức/schema; không chứng minh các endpoint hoạt động với mọi phiên hoặc mọi bài viết.

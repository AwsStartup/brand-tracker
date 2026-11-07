# Tìm kiếm trực tiếp nhiều nền tảng

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 10/10/2026. Mục tiêu: gửi nguyên từ khóa đến chức năng search của Facebook, Threads, TikTok, YouTube và Reddit; lấy danh sách kết quả theo thứ tự nền tảng trả về, rồi thu thập một phần để phân tích bình luận. Không có provider Google/Bing hoặc search web thay thế.

## Nghiên cứu GitHub và lựa chọn

| Nguồn | Repo / mã tham khảo | Nhận định và áp dụng |
|---|---|---|
| YouTube | [yt-dlp — YouTube search extractor](https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/youtube/_search.py) | Có native search và tham số lọc video `EgIQAfABAQ==`. Dùng tham số này trên trang YouTube search; chỉ đọc video renderer trong vùng kết quả, bỏ quảng cáo và mục ẩn. Không thêm cả thư viện downloader. |
| TikTok | [TikTok-Api — keyword search example](https://github.com/davidteather/TikTok-Api/blob/main/examples/video_keyword_search_example.py) | Ví dụ dùng endpoint `/api/search/item/full/`, keyword, cursor và `item_list`. Tận dụng hiểu biết về schema: quan sát response do chính trang search gửi, chỉ chấp nhận đúng host, endpoint và keyword hiện tại. Có fallback đọc card hiển thị. Không tự sinh chữ ký hay thêm plugin vượt xác minh. |
| Reddit | [PRAW](https://github.com/praw-dev/praw), [tài liệu search](https://praw.readthedocs.io/en/stable/code_overview/models/subreddit.html#praw.models.Subreddit.search) | Search native có sort relevance/top và time filter. Giữ client Reddit sẵn có, sort relevance, tăng giới hạn từ 10 lên 20. Hiện nhánh API trả URL và rank; tiêu đề lấy sau khi tải bài, không tự tạo tiêu đề. |
| Threads | [threads-cli](https://github.com/tamnd/threads-cli), [workflow native keyword search](https://github.com/browser-act/skills/blob/main/solutions/social-listening/threads-keyword-search/SKILL.md) | Repo CLI lưu ý anonymous search có thể là feed lọc lỏng. Chuyển native URL sang `serp_type=top`, lấy permalink trong vùng main; chưa tuyên bố đã chứng minh mọi kết quả liên quan chính xác. Cần phiên truy cập và đánh giá relevance thực tế trước triển khai rộng. |
| Facebook | [facebook-scraper](https://github.com/kevinzg/facebook-scraper), [repo comment đang tham khảo](https://github.com/mohdtalal3/facebook_post_comment_scraper) | Có ích cho tải nội dung/bình luận, không thay thế được native keyword search. Dùng trang `/search/posts/`, bổ sung permalink bài trong group. Truyền SourceUrl gốc đến collector để giữ ngữ cảnh group. Phiên truy cập vẫn là điều kiện thực tế. |

Đây là tham khảo giao thức và thiết kế adapter; không nhập toàn bộ code các repo hoặc cài dependency mới. Nhánh TikTok response dùng schema đã đối chiếu ví dụ upstream; cần kiểm tra lại khi nền tảng thay đổi.

## Hành vi đã triển khai

1. Trong Khám phá → Nâng cao, nhập câu hỏi nghiên cứu và từ khóa riêng nếu muốn. Ví dụ câu hỏi “Khách hàng gặp khó khăn gì khi dùng mạng FPT?”, từ khóa “FPT lỗi mạng”. Nếu để trống từ khóa, dùng nguyên câu hỏi, không nối thêm Focus và không tự viết lại bằng AI.
2. Chọn các nguồn, chọn 5/10/20 kết quả mỗi nguồn (mặc định 10). API nhận SearchLimit 1–20, SearchQuery tối đa 650 ký tự; câu hỏi vẫn tối đa 500 ký tự.
3. Giữ thứ tự kết quả quan sát được từ nền tảng, loại link trùng và URL không hỗ trợ. Rank là thứ tự trong danh sách đã lọc, không phải vị trí tuyệt đối gồm quảng cáo, không phải “nhiều like nhất toàn nền tảng”. Không gộp rank giữa các nền tảng thành một thang điểm giả.
4. Hiển thị danh sách theo từng nguồn: tiêu đề nếu có, snippet nếu có, URL gốc, từ khóa và link mở native search. Nội dung này dùng textContent, không render HTML từ nguồn.
5. Chỉ tải bình luận từ 1–2 bài/nguồn, 50 bình luận và 6 request/bài. URL bổ sung được ưu tiên trước kết quả search. Danh sách kết quả search vẫn hiện khi một số collector chưa lấy được bài. Số tìm được và số đã tải là hai số riêng.
6. AI tổng hợp là lựa chọn rõ ràng, mặc định tắt; chỉ dùng các bài thực sự đã tải. Giữ quota, idempotency, cancel và deadline 6 phút hiện có. Không phát sinh lượt gọi AI trong kiểm tra này.
7. ProgressJson lưu danh sách, rank, keyword, thời điểm quan sát và search URL. Không cần migration. Receipt tìm trực tiếp giữ thời hạn 1 giờ hiện có; khi hết hiệu lực, API ẩn cả metadata kết quả. Đây không phải thao tác xóa bài hoặc bình luận đã lưu trong kho.

## Kiểm chứng thực tế và giới hạn

Kiểm tra headless Edge, phiên ẩn danh, từ khóa “FPT lỗi mạng” ngày 10/10/2026:

| Nền tảng | Kết quả |
|---|---|
| YouTube | Trả 5 video, có title/snippet và rank 1–5 từ native search. Ví dụ video hướng dẫn khắc phục đường truyền FPT và lỗi modem. Không chứng minh dữ liệu phản ánh tình hình mới nhất: relevance có thể đưa video cũ lên đầu. |
| Facebook | Trang search trả tình trạng không khả dụng (`NativeSearchPageUnavailable`). Chưa xác minh tìm kiếm thật với phiên đăng nhập. |
| Threads | Yêu cầu đăng nhập (`NativeSearchLoginRequired`). |
| TikTok | Hiện xác minh (`NativeSearchChallenge`). Dừng và báo đúng trạng thái. Chưa xác minh nhánh response bằng truy cập live thành công; đã kiểm thử schema bằng fixture. |
| Reddit browser | Không truy cập được (`NativeSearchUnavailable`). Nhánh API sẵn có được kiểm thử tự động, chưa xác minh live trong lượt này. |

Kết quả không đảm bảo đúng nguyên cụm từ: search native tự quyết định relevance, cá nhân hóa, ngôn ngữ và phạm vi truy cập. “Top” là thứ tự của phiên tìm kiếm, không phải cam kết bao phủ toàn bộ mạng xã hội.

## Hạng mục còn lại theo ưu tiên

- P0: vận hành phiên truy cập hợp lệ cho Facebook/Threads/TikTok; test hồi quy live bằng cùng bộ từ khóa tiếng Việt. Công cụ quản trị: `node tools/native-search/session.cjs <platform>` và `doctor.cjs`; CLI/API đã dùng chung thư mục phiên mặc định, có thể cấu hình override. Chưa tạo phiên hoặc đăng nhập thay người dùng. Xem [search và collection dùng chung phiên](facebook-threads-tiktok-operations.vi.md).
- P1: xác minh thêm time window cho Facebook/Threads/TikTok. Sort riêng đã bổ sung ở bước 2; thời gian Reddit/YouTube ở bước 3.
- P1: đo chất lượng relevance với tập truy vấn startup/feedback tiếng Việt có đánh giá thủ công; hiển thị độ phủ và tuổi dữ liệu. Không dùng số like để chứng minh nội dung đúng.
- P1: selector health check và fixture theo phiên bản, thông báo nguồn đang lỗi; kiểm tra Threads không lẫn feed đề xuất.
- P2: mở rộng lấy nội dung theo quota gói dịch vụ, tải tiếp kết quả với cursor khi nguồn hỗ trợ; giữ provenance và dedup theo source ID. Chưa có pagination search vượt 20 kết quả trong bản này.

## Kiểm thử tự động

- Build .NET không warning/error.
- Toàn bộ 436/436 kiểm thử .NET/SQL/HTTP đạt sau khi ghép với các thay đổi cache, refresh và đồ thị đang có trong workspace.
- 25 kiểm thử LiveResearch/Reddit đạt, gồm SQL: keyword không bị nối Focus, SearchLimit độc lập với crawl budget, lưu rank, SourceUrl, quota và receipt hết hiệu lực.
- `node tests/native-search-providers.cjs`: encoding, video/top URL, link ngoài nguồn, canonical dedup, thứ tự, quảng cáo, mục ẩn, group permalink, TikTok response đúng/sai keyword.
- `node tests/live-research-ui.cjs`: input mới, limit 20 nhưng crawl 1, danh sách kết quả chưa tải, XSS, retry idempotent, resume, cancel, dark mode và mobile.

## Bước 2 — thứ tự theo nguồn và thông tin kết quả (10/10/2026)

### Thứ tự đã hỗ trợ

| Nền tảng | Lựa chọn trong giao diện | Tham số native |
|---|---|---|
| Reddit | Liên quan, Mới nhất, Top | `sort=relevance`, `sort=new`, `sort=top`; nhánh API dùng `t=all` |
| Threads | Top, Mới nhất | `serp_type=top`, `serp_type=recent` |
| YouTube | Liên quan, Phổ biến | Video-only `sp=EgIQAfABAQ==`; popularity/video `sp=CAMSAhAB` |
| Facebook, TikTok | Nền tảng xếp hạng | Giữ thứ tự mặc định, chưa thêm sort chưa được xác minh |

Đã đọc dữ liệu filter của chính trang YouTube ngày 10/10/2026, với video-only bật: mục Popularity trả `CAMSAhAB`. Kiểm tra live từ khóa “FPT lỗi mạng”, sort popular, lấy được 3 video với `platform-popular`, không có limitation. Không đưa “Upload date” vào lựa chọn YouTube vì dữ liệu filter phiên kiểm tra không trả mục đó. Điều này không chứng minh mọi phiên/tài khoản đều thiếu lựa chọn này.

Sort nằm trong `LiveResearchRequest.Sorts`, dictionary theo ID nền tảng. Server kiểm tra source đã chọn và sort được hỗ trợ; không âm thầm fallback nếu client gửi sort sai. Sort mặc định relevance được chuẩn hóa về null; các khóa khác sắp xếp trước khi tạo hash để thay đổi thứ tự JSON không gây mất tính idempotent. Job và adapter nhận đúng sort; số bài tải bình luận, quota và AI opt-in giữ nguyên.

### Kết quả Reddit

Nhánh API hiện trả title, snippet từ selftext, subreddit, score, num_comments và created_utc trực tiếp từ listing. Không lấy URL đích của link post làm permalink; luôn dựng permalink Reddit từ ID hợp lệ. Giữ thứ tự listing, bỏ ID trùng/không hợp lệ và các item không phải post. Title giới hạn 500 ký tự, snippet 1000; dữ liệu đầy đủ vẫn do collector tải sau.

Score là điểm Reddit do API báo, **không gọi là tổng lượt like**; có thể âm. `num_comments` là số bình luận nguồn báo, không phải số đã tải. Số 0 giữ nguyên; trường vắng mặt hiển thị thiếu dữ liệu, không tự đổi thành 0. Timestamp vượt phạm vi được bỏ qua. Các trường này chỉ là quan sát tại thời điểm search, không chứng minh bài đang trend hay kết luận đúng.

### Trạng thái cấu hình nguồn

Capabilities trả `sorts` và `setup`, không trả cookie, đường dẫn phiên hoặc thông tin tài khoản. UI phân biệt API chưa cấu hình, script thiếu, phiên chưa có, có file phiên nhưng chưa kiểm tra hiệu lực, và phiên ẩn danh chưa kiểm tra truy cập. Không gọi đây là health check live. Máy kiểm tra hiện chưa có file phiên native search; Facebook/Threads/TikTok vẫn cần kiểm tra lại bằng phiên truy cập hợp lệ.

Khi provider trả URL trang search, thẻ tiến độ có link “Kiểm tra search gốc” để người dùng mở đúng query/sort trên nền tảng, kể cả chưa có bài tải được.

Kiểm chứng bước 2: build không warning/error; **449/449 kiểm thử .NET/SQL/HTTP đạt**. Hai bộ Node/Playwright cho native provider và live search UI đạt. Các ca mới kiểm tra sort không hỗ trợ bị từ chối trước network, sort truyền tới job, hash ổn định, metadata Reddit giữ điểm âm/số 0, thiếu trường/date bất thường, canonical URL và thứ tự. Kiểm tra live YouTube popular thành công; Reddit metadata và Threads recent mới được kiểm thử bằng fixture/URL, chưa xác minh live thành công trong lượt này.

## Bước 3 — khoảng thời gian và trạng thái thu thập (10/10/2026)

### Thời gian tìm bài

| Nguồn | Khoảng thời gian hỗ trợ |
|---|---|
| Reddit | Không giới hạn, giờ, ngày, tuần, tháng, năm |
| YouTube | Không giới hạn, ngày, tuần, tháng, năm |
| Facebook, Threads, TikTok | Không giới hạn; không hiện bộ chọn thời gian chưa được xác minh |

Reddit gửi `t=hour/day/week/month/year/all` đến chính API search; link mở native search dùng cùng `t`. Đối chiếu với [PRAW search time_filter](https://praw.readthedocs.io/en/stable/code_overview/models/subreddit.html#praw.models.Subreddit.search).

Đã đọc bộ lọc của trang YouTube video-only + popularity: Today/This week/This month/This year lần lượt trả `CAMSBAgCEAE=`, `CAMSBAgDEAE=`, `CAMSBAgEEAE=`, `CAMSBAgFEAE=`. Adapter kết hợp sort, cửa sổ thời gian và video-only trong tham số native, không lọc sau bằng ngày phỏng đoán từ snippet. Kiểm tra live “FPT”, Popularity + This week trả 3 video, không limitation; biên nhận lưu trong artifacts kiểm tra nội bộ. Đây là xác minh trang search trả kết quả cho bộ lọc đã gửi, không phải chứng minh mọi ngày đăng trong nguồn đều chính xác.

Khoảng thời gian áp dụng cho **bài đăng**, không phải ngày bình luận hay thời điểm bài cũ có tương tác mới. Ranh giới thời gian do nền tảng quyết định; không khẳng định Today của YouTube tương đương chính xác rolling 24 giờ của nguồn khác. Không có bộ chọn ngày bắt đầu/kết thúc tùy ý.

Giao diện chọn thời gian riêng cho từng nền tảng có hỗ trợ. Kết quả hiển thị khoảng thời gian đã yêu cầu và thời điểm quan sát search; không gọi thời điểm quan sát là ngày đăng. URL bổ sung thủ công vẫn được ưu tiên và **không qua bộ lọc thời gian của search**; giao diện thông báo ngay trong mục URL bổ sung.

`LiveResearchRequest.TimeRanges` là dictionary theo nguồn. Server từ chối khoảng thời gian không hỗ trợ hoặc nguồn chưa chọn; job truyền đúng tham số đến adapter. Giá trị all được chuẩn hóa bỏ khỏi dictionary, khóa sắp xếp trước hash. Khi không có khoảng thời gian riêng, field null không serialize, giữ tương thích hash của yêu cầu bước 2. Không đổi quota, ngân sách crawl hoặc AI opt-in.

### Đánh dấu bài đã thu thập

Progress ghi `CollectedUrls` khi collector đã tải bài khả dụng thành công. UI dùng danh sách này để đánh dấu “Đã tải bài trong lượt tìm này”, thay vì suy ra bằng phép so permalink vốn có thể bị chuẩn hóa/đổi tham số theo dõi. Khi job bị ngắt, các URL đã xác nhận vẫn ở tiến độ cuối. Dữ liệu cũ chưa có trường mới dùng so permalink như trước.

Đánh dấu này nói về lần tải lịch sử, không cam kết bài vẫn khả dụng vĩnh viễn; không dùng trạng thái tải bài để khẳng định đã tải hết bình luận. Kết quả chưa tải vẫn ghi “chưa xác minh nội dung”. Các thay đổi được lưu trong JSON biên nhận, không cần migration và không thay đổi chính sách giữ bài/bình luận trong kho.

Kiểm chứng bước 3: build không warning/error; **463/463 kiểm thử .NET/SQL/HTTP đạt**, hai bộ Node/Playwright cho provider và giao diện đạt. Kiểm thử mới bao gồm tổ hợp YouTube popularity/time khớp filter quan sát, Reddit gửi đúng `t`, phạm vi không hỗ trợ bị từ chối, tương thích hash cũ, thời gian truyền qua job, CollectedUrls chỉ chứa bài thực sự đã tải, permalink khác tham số vẫn đánh dấu đúng, và không tràn ngang trên mobile. Reddit time filter mới xác minh bằng fixture/request; chưa có kiểm tra live thành công cho nguồn này.

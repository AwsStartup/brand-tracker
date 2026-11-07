# Học từ GummySearch và nâng cấp BrandTracker

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật: 04/10/2026. Đối chiếu `Phan-tich-gummysearch.md` và `update-vip.txt` với tài liệu công khai. Hai file này là đầu vào sản phẩm, không phải bằng chứng về công nghệ nội bộ hoặc kết quả kinh doanh của GummySearch.

## 1. Điều đã biết và điều chưa được xác nhận

| Nhận định | Kết quả đối chiếu | Ảnh hưởng đến quyết định |
|---|---|---|
| GummySearch giúp nghiên cứu người dùng Reddit | Có tài liệu chính thức về nhóm cộng đồng, khám phá nhu cầu và tìm mẫu lặp lại | Học quy trình sử dụng, không chỉ giao diện tìm kiếm |
| Hơn 140.000 người đã dùng | Nhà sáng lập tự công bố; không đồng nghĩa 140.000 khách trả tiền | Có dấu hiệu được đón nhận; chưa suy ra doanh thu, lợi nhuận hoặc khả năng giữ khách |
| Đóng cửa vì chi phí API vượt doanh thu | Chưa có bằng chứng cho kết luận này. Thông báo nêu trở ngại thỏa thuận sử dụng thương mại và chính sách Reddit | Giảm phụ thuộc vào một nhà cung cấp, theo dõi cả khả năng truy cập và điều kiện sử dụng |
| Đã tắt toàn bộ sản phẩm từ 2025 | Đóng kinh doanh mới ngày 30/11/2025; có giai đoạn phục vụ khách cũ | Các trang hướng dẫn còn tồn tại không chứng minh sản phẩm vẫn nhận khách mới |
| Sử dụng BERT, Elasticsearch, công thức time-decay cụ thể | Chưa tìm được công bố kỹ thuật chính thức xác nhận | Chỉ xem là những phương án kiến trúc, không gán cho GummySearch |
| Có overlap người dùng, webhook và pipeline firehose đúng như file mô tả | Các nguồn đã kiểm tra chưa xác nhận chi tiết triển khai | Không hứa những khả năng này dựa trên suy đoán |

Thông báo đóng kinh doanh và số người dùng: [GummySearch, 30/11/2025](https://gummysearch.com/closing-time/). Lý do và lộ trình đóng hoàn toàn được trình bày trong [The Final Chapter](https://gummysearch.com/final-chapter/). Đây là tường thuật của nhà sáng lập, không phải phân tích tài chính độc lập.

## 2. Giá trị sản phẩm đáng học

### Bắt đầu từ người cần hiểu

GummySearch đặt nhóm cộng đồng trước bộ lọc khám phá. Trong nhóm đó, người dùng tìm các lời nhờ giải pháp, khó khăn, ý tưởng, trao đổi tiền bạc và lời xin tư vấn. Sau đó họ đọc bài và bình luận gốc, lưu kết quả và ghi chú. [Hướng dẫn customer discovery](https://gummysearch.com/docs/customer-discovery-using-reddit-y1p4c).

Áp dụng cho BrandTracker: câu hỏi “ý tưởng startup IT” quá rộng. Người dùng nên chọn “lập trình viên độc lập”, chọn những cộng đồng/kênh phù hợp, rồi lần lượt xem khó khăn, nhu cầu và cách đang giải quyết. Một vấn đề của sinh viên học code có thể rất khác vấn đề của nhóm vận hành doanh nghiệp, dù đều thuộc IT.

### Phân loại theo mục đích tìm hiểu

Danh mục “công nghệ” chỉ trả lời nội dung nói về lĩnh vực nào. Nhãn “cần giải pháp” trả lời tại sao nội dung này hữu ích khi nghiên cứu sản phẩm. Hai lớp cần tồn tại cùng nhau. Không nên gom câu hỏi, lời chê, giải pháp và phản biện thành một loại tiêu cực duy nhất.

BrandTracker đã có nhãn góc nhìn và claim có trích dẫn. Bản nâng cấp dùng lại chúng để tạo sáu cách xem: khó khăn, nhu cầu, giải pháp được nhắc, phản biện, câu hỏi, sản phẩm/đối tượng. “Sản phẩm/đối tượng” chưa tự động mang nghĩa đối thủ cạnh tranh. “Nhu cầu” cũng chưa tự động mang nghĩa sẵn sàng trả tiền.

### Tìm mẫu lặp lại có phạm vi rõ

Tài liệu pattern analysis của GummySearch mô tả việc quan sát vấn đề, cách giải quyết và cách nói lặp lại trong một audience. Họ nhấn mạnh tần suất, tính nhất quán và ngữ cảnh, cùng sự xuất hiện qua nhiều cộng đồng/thời điểm; không công bố công thức xếp hạng. [Hướng dẫn patterns](https://gummysearch.com/docs/how-to-analyze-reddit-for-patterns-28e0v).

Áp dụng: năm bình luận trong cùng một thread không mạnh bằng năm cuộc trao đổi độc lập, nhưng cũng chưa thể quy đổi thành tỷ lệ thị trường. Topic giống nhau không đảm bảo là cùng một vấn đề. Muốn thống kê toàn bộ cần có phạm vi thu thập, số nội dung chưa phân tích, phần bị loại và phiên bản bộ phân loại.

### Tạo lý do quay lại

GummySearch hướng dẫn theo dõi từ khóa cho thương hiệu, đối thủ và vấn đề người dùng. Giá trị là quay lại các cuộc trò chuyện mới thay vì chỉ chạy một câu hỏi. [Keyword tracking](https://gummysearch.com/docs/how-to-track-keywords-on-reddit-x9sh8).

Với BrandTracker, bước hợp lý tiếp theo là lưu truy vấn và hiển thị bằng chứng mới trong ứng dụng. Chưa gửi email/webhook trong bản này. Mỗi cảnh báo sau này cần nêu cái gì mới, so với lần nào và có bao nhiêu hội thoại thật sự độc lập.

## 3. Định vị đề xuất cho BrandTracker

“Từ hội thoại trên nhiều nguồn, tìm vấn đề đáng nghiên cứu và biết bằng chứng nào còn thiếu trước khi quyết định làm sản phẩm.”

Đây là định hướng sản phẩm, chưa phải tuyên bố đã chứng minh lợi thế cạnh tranh. Lợi thế nên xây ở chất lượng ngữ cảnh reply, bằng chứng có thể kiểm tra lại, đối chiếu góc nhìn và chi phí nghiên cứu đo được. Số nguồn nhiều hơn tự nó chưa tạo ra giá trị nếu dữ liệu trùng, không cùng vấn đề hoặc không đủ bối cảnh.

Luồng sử dụng:

1. Chọn nhóm người dùng và cộng đồng phù hợp.
2. Tìm vấn đề bằng từ khóa và ý nghĩa câu hỏi.
3. Xem riêng nhu cầu, giải pháp và phản biện.
4. Mở lời gốc và hội thoại để kiểm chứng cách hiểu.
5. Xem những gì đã quan sát và những gì chưa đủ bằng chứng.
6. Dùng các câu hỏi gợi ý để chuẩn bị phỏng vấn, rồi mới quyết định giải pháp và mô hình kinh doanh.

## 4. Đã cập nhật trong code

### Nhóm nghiên cứu lưu trong SQL

Trang **Nhóm nghiên cứu** cho phép đặt tên, chọn các cộng đồng đang có dữ liệu hoặc nhập tên thủ công, tối đa 30 cặp nguồn/cộng đồng. Một nhóm có thể chứa Reddit, YouTube và Hacker News. Đây là cấu hình phạm vi tìm kiếm; tạo nhóm không tự khởi chạy crawler.

API:

- `GET/POST /api/research/audiences`: liệt kê, tạo nhóm.
- `GET/DELETE /api/research/audiences/{id}`: đọc, xóa cấu hình nhóm.
- `GET /api/research/communities`: cộng đồng có bài còn hạn trong thư viện, tối đa 200 mục.

Xóa nhóm không xóa hội thoại. Nhóm hiện dùng chung trong workspace; chưa có tài khoản riêng hay phân quyền nhiều nhóm người dùng. Migration `ResearchAudiences` chỉ thêm bảng mới. Không chuyển cơ sở dữ liệu hay sao chép trích dẫn sang bảng nhóm.

`POST /api/discovery/search` nhận thêm `audienceId` và `intent`. Phải khớp đúng cặp nguồn/cộng đồng: nhóm chứa Reddit A và YouTube B sẽ không tự lấy Reddit B. Mã kênh YouTube phân biệt chữ hoa/thường. Nhóm không tồn tại trả 404, không âm thầm mở rộng tìm kiếm ra tất cả dữ liệu.

### Các mục đích nghiên cứu

| Giá trị `intent` | Điều kiện hiện tại | Cách đọc đúng |
|---|---|---|
| `pain` | Nêu vấn đề, cảm xúc tiêu cực hoặc pha trộn | Dấu hiệu khó khăn, chưa phải thiệt hại định lượng |
| `needs` | Có claim Need | Nhu cầu được nhắc, chưa phải ý định mua |
| `solutions` | Đề xuất giải pháp hoặc có claim Solution | Giải pháp được nhắc, chưa chắc đã dùng hoặc thành công |
| `counterexamples` | Góc nhìn Contradicts | Phản biện theo nhãn hiện có, cần đọc lời gốc |
| `questions` | Góc nhìn Asks | Có câu hỏi, không mặc định là vấn đề kinh doanh |
| `entities` | Có claim Entity | Đối tượng được nhắc, chưa xác nhận quan hệ cạnh tranh |

Lọc nhóm thực hiện trước giới hạn 10.000 ứng viên. Lọc claim/mục đích thực hiện trên thẻ đã kiểm tra bằng chứng, trước gọi embedding. Các bộ lọc kết hợp theo điều kiện AND. Sau bước tìm ngữ nghĩa, hệ thống đọc lại bằng chứng và phạm vi nhóm để tránh trả nội dung đã thay đổi/hết hạn trong lúc chờ.

### Nguồn Hacker News

Bổ sung adapter dùng [API chính thức Hacker News](https://github.com/HackerNews/API), không cần OAuth. API trả item, danh sách con `kids` và liên kết `parent`; adapter giữ cấu trúc reply và ngày đăng do nguồn cung cấp. Đây là phần triển khai riêng của BrandTracker, không phải công nghệ được suy ra từ GummySearch.

Chọn **Nguồn dữ liệu → Hacker News**, dán URL `https://news.ycombinator.com/item?id=...` của một bài. Thu thập nhiều URL dùng cùng hàng đợi hiện có. Mỗi lượt tải thường lấy một item nên 40 lượt tải tương ứng tối đa khoảng 39 bình luận sau bài gốc, trừ khi có retry hoặc item không khả dụng. Tăng ngân sách và tiếp tục job để lấy thêm. Giới hạn hiện tại vẫn tối đa 500 lượt/job; không có chế độ tải vô hạn.

Đã có: giới hạn tốc độ, ngân sách, checkpoint từng item, tiếp tục cây reply, xử lý xóa/ẩn, kiểm tra parent, chống vòng lặp và URL host cố định. Không tải nội dung trang ngoài được liên kết trong bài HN. Chưa có tìm danh sách bài HN tự động. Nhãn `Complete` nghĩa là xử lý hết cây mà API trả trong lượt quan sát, không chứng minh đã bao phủ toàn bộ lịch sử chỉnh sửa.

### Bảng hỗ trợ đánh giá cơ hội

Kết quả tìm kiếm có thêm `brief`, được tính bằng code từ bằng chứng đã trả về, không gọi LLM để viết lại. UI hiển thị:

- Số nội dung gốc, số hội thoại và nền tảng; loại dữ liệu mô phỏng.
- Nhu cầu, giải pháp, phản biện kèm trích dẫn và nút mở ngữ cảnh.
- Số nội dung theo tháng đăng và số nội dung thiếu ngày.
- Bảy tiêu chí trong `update-vip.txt`, trọng số đề xuất và phần dữ liệu còn thiếu.
- Các câu hỏi chuẩn bị kiểm chứng ý tưởng.

Reddit live/archive được gộp khi đếm nền tảng và anchor trùng. Dữ liệu nhập không có nguồn gốc xác định không được tính là một nền tảng độc lập. Chỉ đếm trong các kết quả trả về, mặc định 10, tối đa 50; không phải báo cáo toàn bộ corpus. Một nội dung có nhiều claim chỉ đóng góp một lần vào thống kê nội dung, nhưng vẫn hiển thị các claim khác nhau.

`opportunityScore`, `growthPercent`, `confidence` hiện là `null`, trạng thái `insufficient-validated-inputs`. Không biến thiếu dữ liệu thành số 0 hoặc phần trăm đoán. Bộ lọc phản biện có thể làm mất kết quả nhu cầu và ngược lại; bảng luôn ghi rõ chỉ tổng hợp tập đang xem.

## 5. Kiến trúc và chi phí AI

Giữ SQL Server và lớp vector hiện có cho MVP. Full-Text phục vụ tìm từ khóa, không phải điều kiện để lưu vector. `pgvector` trong tài liệu mới là phương án thay thế, chưa có lý do đủ mạnh để chuyển toàn bộ database khi quy mô và chất lượng truy xuất chưa được đo.

Chuỗi xử lý hiện tại:

`Thu thập → chuẩn hóa quan hệ reply → lọc nội dung → trích xuất có bằng chứng → lưu nhãn và vector → lọc nhóm/ngữ cảnh → tìm từ khóa + ngữ nghĩa → kiểm tra lại bằng chứng → bảng nghiên cứu`.

Không cần gọi AI lại để tạo nhóm, đổi góc nhìn hoặc tính bảng nghiên cứu. Tìm ngữ nghĩa có thể gọi embedding cho câu hỏi mới; cache câu hỏi đã có giữ trong bộ nhớ 10 phút và tách theo model/không gian vector. Phạm vi không có vector phù hợp thì không gọi embedding. Báo cáo hiện không sinh văn bản tự do, nhờ đó tránh thêm chi phí và tránh biến giả thuyết thành kết luận.

Jev vẫn là tùy chọn phân loại đã có adapter, cần key TypeSafe riêng nếu bật. Bản này không tự bật Jev, đổi nhà cung cấp AI hoặc gán số liệu hiệu năng chưa benchmark. Các nhãn AI vẫn chưa được người đánh giá xác nhận toàn bộ.

## 6. Áp dụng các mục trong update-vip.txt

| Hướng nâng cấp | Trạng thái sau đợt này | Điều kiện tiếp theo |
|---|---|---|
| Multi-source | Reddit, YouTube hiện có; thêm HN vào crawler/UI/nhóm nghiên cứu | GitHub issues, reviews, Product Hunt, forums cần adapter và kiểm tra truy cập riêng |
| Conversation Graph | Graph bằng chứng trong từng thread đã có | Chưa có nối thực thể/sản phẩm xuyên thread; không tự nối danh tính cùng tên giữa nền tảng |
| Temporal Intelligence | Thống kê tháng đăng trong tập kết quả, không phát biểu tốc độ tăng | Cần lịch thu thập ổn định, mẫu số và khoảng thời gian so sánh được |
| Opportunity Score | Có hợp đồng bảy tiêu chí/trọng số/phần thiếu; chưa xuất điểm tổng | Xác nhận nhóm cùng vấn đề, đo ý định mua, gap và hiệu chuẩn với đánh giá người dùng |
| Noise và giá trị vấn đề | Có góc nhìn, nhu cầu/giải pháp/phản biện, ngữ cảnh và bản thân/người khác | Cần tập đánh giá thủ công tách lời chê chung với vấn đề cụ thể và thiệt hại |
| Evidence | Giữ nguồn, trích dẫn, ngữ cảnh; kiểm tra thay đổi và hạn lưu | Tiếp tục chất lượng ngữ nghĩa của nhãn, không chỉ khớp trích dẫn |
| Cross-source validation | Đếm đa dạng nền tảng, không gọi là xác thực độc lập | So khớp cùng vấn đề và phát hiện nội dung sao chép giữa nguồn |
| Market Opportunity | Bản tổng hợp điều đã biết/chưa biết | Chưa có quy mô thị trường, mức sẵn sàng trả tiền hoặc danh sách đối thủ đã xác minh |
| Startup Generator | Có câu hỏi kiểm chứng từ bằng chứng | Sinh ý tưởng sau; mỗi đề xuất phải ghi là giả thuyết và dẫn nguồn riêng |
| Gói Free/Pro/Team | Giữ như giả thuyết kinh doanh, chưa có billing | Đo chi phí thực tế mỗi nghiên cứu, người dùng quay lại và mức chấp nhận giá |

Không nên bán “unlimited AI” trước khi biết chi phí mỗi câu hỏi và mỗi thread. Có thể tách giới hạn thu thập, phân tích mới và truy vấn dữ liệu đã phân tích. Các mức giá trong file là đề xuất để phỏng vấn khách hàng, không phải mức giá đã kiểm chứng hoặc báo giá hiện tại của GummySearch.

## 7. Thứ tự triển khai tiếp

1. Hoàn thiện chất lượng MVP0: tập đánh giá có người gán nhãn, đo riêng nhu cầu, phản biện, trải nghiệm bản thân và reply thiếu ngữ cảnh. Các test phần mềm không thay thế bước này.
2. Nhóm vấn đề xuyên hội thoại: so khớp theo ý nghĩa, lưu lý do ghép, cho phép tách/ghép và kiểm tra mẫu bằng tay. Không dùng category làm định danh một vấn đề.
3. Bổ sung GitHub issues và nguồn review phù hợp sau khi xác nhận phạm vi truy cập; tách rõ issue, comment, review, reply và loại tương tác.
4. Thêm sự kiện quan sát theo nguồn, lịch crawl, số item thấy/đủ điều kiện/đã phân tích. Xác định cách lưu tổng hợp phù hợp với vòng đời dữ liệu trước khi kéo dài lịch sử.
5. Tính tăng trưởng trên các kỳ có độ bao phủ tương đương, giảm trọng số thread quá lớn và xử lý trùng. Thiếu kỳ trước thì trạng thái “chưa đủ dữ liệu”, không chia cho 0.
6. Chấm cơ hội theo tiêu chí công khai, có phiên bản trọng số, giải thích và khả năng truy về bằng chứng. Kiểm tra thứ hạng với người nghiên cứu trước khi hiển thị như kết luận.
7. Lưu nghiên cứu, theo dõi bằng chứng mới trong ứng dụng, sau đó mới mở rộng cảnh báo và cộng tác.

Hạn lưu nội dung hiện 1–48 giờ. Không thể lấy dữ liệu còn lại của hôm nay làm chuỗi thị trường nhiều tháng. Tháng đăng của các bài cũ vừa tải về là thông tin khác với việc liên tục quan sát xu hướng trong từng tháng.

## 8. Chạy bản nâng cấp

Trong thư mục project:

```powershell
dotnet run --project backend/src/TopProblem.Api -- --migrate
dotnet run --project backend/src/TopProblem.Api
```

Mở `http://127.0.0.1:5188/#audiences`, tạo nhóm, bấm **Nghiên cứu nhóm này**, nhập câu hỏi và chọn mục đích. Nếu thư viện chưa có thẻ phân tích, thu thập một hội thoại rồi mở **Phân tích thread** trước. Nhóm cộng đồng chỉ giới hạn phạm vi; không tự tạo ra dữ liệu.

Ví dụ API sau khi có ID nhóm:

```json
{"q":"khó khăn với công cụ lập trình AI","audienceId":"<id nhóm>","intent":"needs","limit":10}
```

Giữ `appsettings.Local.json` để cấu hình AI riêng. Nguồn HN có thể bật/tắt bằng `Sources:HackerNewsEnabled`; không cần thêm key. Các test tích hợp dùng SQL database tạm riêng, không seed hoặc xóa dữ liệu nghiên cứu thật.

## 9. Kết quả kiểm tra bản cập nhật

- 126 kiểm thử đạt, không bỏ qua; gồm SQL thật trong database tạm, lưu nhóm, sai cặp nguồn/cộng đồng, dữ liệu đổi trong lúc tìm kiếm, dữ liệu mô phỏng và cây reply HN khi tiếp tục job.
- Đã áp dụng migration vào database local và kiểm tra endpoint sẵn sàng.
- Đã tải thật bài HN `8863`: 3 lượt tải đầu lưu 2 bình luận rồi dừng `RequestBudget`; tăng ngân sách tiếp tục đến 4 bình luận/5 lượt tải rồi dừng `CommentBudget`. Không báo đã tải đủ 71 bình luận do nguồn thông báo.
- Chạy AI thật với ngân sách 2 nội dung: có 2 thẻ, 4 lượt gọi trích xuất, 3.456 input/99 output token; không tính embedding. Trạng thái `Partial` do chỉ phân tích phần trong ngân sách, không phải toàn bộ thread.
- Tìm `Dropbox` trong nguồn HN trả 2 thẻ theo từ khóa kết hợp vector, tổng hợp 1 hội thoại và 1 nền tảng. Điểm cơ hội vẫn `null`.
- Kiểm tra giao diện tạo nhóm từ cộng đồng demo, dùng nhóm để tìm riêng khó khăn, và bảng nghiên cứu loại demo khỏi đánh giá thị trường. Thẻ hiển thị ngày đăng; thread HN thử nghiệm là dữ liệu lịch sử năm 2007.
- Đã kiểm tra giao diện desktop và chiều rộng 390px: trang nhóm không tràn ngang; tìm HN hiển thị đúng 2 thẻ/1 hội thoại. Không ghi nhận lỗi JavaScript trong phiên kiểm tra. Ảnh lưu tại `artifacts/ui-check/research-audiences-final.png`; kết quả API tại `artifacts/ui-check/hackernews-research-smoke.json`.

Các kiểm tra trên xác nhận luồng chạy và cấu trúc dữ liệu. Chưa xác nhận độ chính xác toàn bộ nhãn AI: trong mẫu HN có claim Entity quá rộng; không nên coi đó là tên sản phẩm/đối thủ đã xác minh. Nghiệm thu chất lượng MVP0 vẫn cần tập đánh giá độc lập có người kiểm tra.

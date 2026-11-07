# Tỷ lệ dễ hiểu và thu thập tự động

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

> Cập nhật 09/10/2026: phần lịch bỏ qua mọi bài đã có bên dưới là hành vi cũ. Lịch hiện đã hỗ trợ cập nhật, tiếp tục và thử lại có giới hạn; xem [OPT-05](scheduled-observations.vi.md). API lịch hiện dùng quyền quản trị của hệ thống tài khoản.

Bản cập nhật 04/10/2026 gồm hai phần: đọc kết quả qua số liệu có thể kiểm tra và tự động lưu hội thoại trước khi dùng AI.

## Đọc kết quả tìm kiếm

Sau khi tìm, trang Vấn đề có bốn thẻ: **Ý kiến tiêu cực**, **Có nêu nhu cầu**, **Nhắc đến giải pháp**, **Có ý kiến phản biện**. Mỗi thẻ hiển thị phần trăm, số đếm và mẫu số. Ví dụ 3/10 = 30%. Bấm vào thẻ để chỉ xem những bằng chứng đã góp vào số đó; bấm **Xem lại tất cả** để trở về.

Thanh cảm xúc chia thành tiêu cực, pha trộn, tích cực, trung lập và chưa rõ. Tổng số nội dung của năm nhóm bằng số nội dung gốc đang tính. Phần trăm làm tròn một chữ số nên tổng hiển thị có thể lệch 0,1%. Nếu các thẻ của cùng một nội dung có cảm xúc khác nhau, nội dung đó vào nhóm pha trộn; thiếu nhãn không tự trở thành trung lập.

**Tài khoản tự nêu nhu cầu** chỉ đếm tài khoản có claim Need và nhãn trải nghiệm bản thân. Mỗi tài khoản được tính một lần trong một nền tảng. Cùng tên trên Reddit và YouTube không được coi là cùng một người. Tài khoản thiếu, đã xóa hoặc dữ liệu nhập chưa rõ nguồn bị loại khỏi mẫu số tài khoản; giao diện hiển thị số nội dung chưa xác định được tài khoản. Đây chưa phải tỷ lệ người muốn mua hoặc sẵn sàng trả tiền.

Phần **Những nhóm khó khăn được nêu** hiển thị tỷ lệ theo nhóm vấn đề và trích đoạn ví dụ. Các nhóm có thể chồng lấp: cùng một nội dung có thể nói về chi phí và quyền riêng tư. Chỉ những thẻ có góc nhìn ReportsProblem góp vào danh sách này.

Quy tắc chung:

- Mẫu số là nội dung gốc trong kết quả tìm kiếm đang trả về, không phải tổng lượt crawl hay toàn bộ dân số. Kết quả mặc định giới hạn 10 thẻ.
- Một nội dung có nhiều thẻ vẫn chỉ được tính một lần; Need/Solution được xét trên tất cả thẻ của nội dung đó.
- Bản Reddit live/archive cùng ID gốc tính một lần. Demo không góp vào các tỷ lệ thị trường.
- Không có dữ liệu thì phần trăm là `null`, UI hiển thị “—”; có mẫu số nhưng không có nhãn phù hợp thì hiển thị 0%.
- Tìm kiếm và phân tích đã chọn lọc nội dung, nên tỷ lệ này mang tính mô tả tập đang xem. Bộ lọc nhãn làm thay đổi tỷ lệ; UI có nút **So sánh mọi góc nhìn** để bỏ các bộ lọc nhãn, giữ câu hỏi và phạm vi nguồn.
- AI chưa được kiểm chứng toàn bộ chất lượng gán nhãn. Tỷ lệ khớp nhãn không phải xác suất nhận định đúng.

**Tỷ lệ giải pháp thành công** chưa tính vì chưa có nhãn và mẫu số xác nhận người đã dùng giải pháp, thành công/thất bại và thời điểm đánh giá. **Xác suất startup thành công** cũng chưa thể suy ra từ cảm xúc. Không dùng tỷ lệ tích cực làm tỷ lệ thành công. Các trường API giữ `null` và lý do `outcomes-not-measured`.

API `POST /api/discovery/search` trả thêm `brief.dashboard`, gồm `signals`, `sentiments`, `accountNeeds`, `problems`. Mỗi chỉ số có `numerator`, `denominator`, `percent`, `unit`, `mentionIds` để truy về thẻ bằng chứng. Phần tính bảng này chạy bằng code, không phát sinh lượt gọi LLM.

## Thu thập tự động

Vào **Nguồn dữ liệu → Tạo lịch thu thập**. Đặt tên, nguồn, danh sách theo dõi, chu kỳ, số bài và ngân sách mỗi bài rồi bấm **Bật lịch thu thập**.

Nguồn hỗ trợ:

- Hacker News: Top, Best hoặc New, lấy tối đa 50 ID đầu danh sách. [API chính thức](https://github.com/HackerNews/API) cung cấp các danh sách này. Top/Best không phải phép đo tăng trưởng của BrandTracker.
- Reddit live: Hot, Top trong ngày hoặc New của subreddit đã chọn. Dùng chế độ truy cập đang cấu hình trên server; gặp 403/429 thì ghi lỗi và chờ kỳ sau, không đổi nguồn để vượt chặn.
- Reddit archive và YouTube vẫn thu thập thủ công; chưa gán nhãn “trending” cho archive hoặc tự suy ra danh sách video xu hướng.

Lịch được lưu SQL, kiểm tra mỗi phút bằng Hangfire khi server chạy. Mỗi lượt kiểm tra tối đa ba lịch đến hạn. Không cần Task Scheduler của Windows hoặc cron hệ điều hành riêng. Máy/server tắt thì lịch không chạy; khi mở lại, lịch quá hạn được kiểm tra ở lượt kế tiếp, không chạy bù hàng loạt các kỳ đã bỏ lỡ.

Giới hạn:

- Tối đa 20 lịch trong workspace, chu kỳ 60–10.080 phút.
- Mỗi kỳ tối đa 10 bài mới; mỗi bài tối đa 200 bình luận và 100 lượt tải.
- Hàng đợi crawl đang chạy/chờ từ 50 job trở lên thì hoãn việc lấy thêm bài; giới hạn này áp dụng phần tự động, không chặn người dùng gửi job thủ công.
- Bài đã có job hoặc đã có bản ghi nội dung sẽ không được tự thêm lại, kể cả bản ghi đã hết hạn hay bị ẩn. Muốn tải lại/tiếp tục job thất bại, người dùng thao tác riêng.
- Tắt lịch ngừng tạo job mới; các job đã được tạo vẫn tiếp tục. Có thể dừng từng job trong phần chi tiết.

## Những gì chạy tự động và được lưu

| Công việc | Tự động | Lưu ở đâu | Gọi AI |
|---|---|---|---|
| Lịch và lần kiểm tra kế tiếp | Có | CollectionSchedules | Không |
| Lịch sử thấy bài, bỏ trùng, xếp hàng, lỗi | Có | CollectionChecks | Không |
| Danh sách bài cần tải, ngân sách, tiến độ | Có | CrawlRuns + Hangfire | Không |
| Bài, comment, reply, thời gian, liên kết nguồn | Có | Contents | Không |
| Bộ lọc quy tắc, lý do lọc, tín hiệu đơn giản | Có khi chuẩn hóa | FilterDecision, FilterReasons, SignalLabels | Không |
| Chủ đề gợi ý từ quy tắc và số liệu tương tác | Có | Topic, MetricSnapshots | Không |
| Phân tích ngữ nghĩa thread, gán nhãn AI, vector nội dung | Khi bấm Phân tích thread | AnalysisRuns, AnalysisUnits, ProblemMentions, MentionEmbeddings | Có nếu chưa có kết quả tái sử dụng |
| Tìm từ khóa trong thư viện Hội thoại | Khi người dùng tìm | Đọc chỉ mục SQL | Không |
| Tìm theo ngữ nghĩa trong Vấn đề | Khi người dùng tìm | Đọc vector đã có, cache vector câu hỏi trong bộ nhớ | Có thể gọi embedding khi cache chưa có |
| Phần trăm và biểu đồ kết quả | Khi xem kết quả | Tính từ nhãn trong SQL | Không |

Không có đường gọi trích xuất AI từ lịch thu thập. Bảo trì chỉ tiếp tục các lượt phân tích mà người dùng đã tạo trước đó; không tự tạo lượt phân tích cho bài mới. Tìm Vấn đề hiện dùng các nội dung đã phân tích, chưa tự phân tích hàng loạt toàn bộ thư viện khi nhập câu hỏi. Người dùng có thể tìm từ khóa ở Hội thoại, chọn bài liên quan rồi bấm Phân tích thread với ngân sách cụ thể.

Bộ lọc quy tắc chỉ là dấu hiệu ứng viên, chưa phải nhãn vấn đề đã xác minh. Một số quy tắc hiện ưu tiên tiếng Anh. Thu thập không gọi AI nhưng vẫn sử dụng mạng, SQL và tài nguyên máy; không có cam kết toàn bộ hạ tầng miễn phí.

## API và vận hành

`POST /api/collection/schedules`:

```json
{"name":"Hacker News nổi bật","source":"hackernews","sort":"top","intervalMinutes":360,"maxPosts":2,"maxComments":20,"maxRequests":30}
```

- `GET /api/collection/schedules`: lịch, trạng thái bật/tắt và lượt kiểm tra gần nhất.
- `POST /api/collection/schedules/{id}/enabled` với `{"enabled":false}`: tắt; `true`: bật lại. Bật lại không bỏ qua khoảng chờ đã đặt.
- `GET /api/collection/schedules/{id}/checks`: 30 lần kiểm tra gần nhất.

Migration `ScheduledCollection` thêm hai bảng mới. Các API dùng cơ chế API key chung của workspace hiện tại. Chưa có phân quyền theo tài khoản người dùng hoặc gói trả phí.

```powershell
dotnet run --project backend/src/TopProblem.Api -- --migrate
dotnet run --project backend/src/TopProblem.Api
```

Lượt kiểm tra thành công chỉ có nghĩa đã đọc danh sách và xếp hàng; xem CrawlRuns để biết từng thread đã tải được bao nhiêu. Lease SQL ngăn hai worker xử lý một lịch đồng thời, giao dịch kiểm tra lại trạng thái bật/tắt trước khi xếp hàng, và bảo trì phục hồi job SQL bị gián đoạn trước khi enqueue Hangfire.

## Kết quả kiểm chứng ngày 04/10/2026

- Bộ kiểm thử: **137 đạt, 0 lỗi, 0 bỏ qua**, có SQL integration. Bao gồm chống trùng, lease, giới hạn hàng đợi, tắt lịch trong lúc đọc nguồn, lỗi nguồn và lịch sử kiểm tra, tỷ lệ theo nội dung/tài khoản và loại dữ liệu mô phỏng.
- Lịch thật `Hacker News nổi bật` đang bật: danh sách **best**, mỗi **6 giờ**, tối đa **2 bài/lượt**, **20 bình luận và 30 lượt tải/bài**. Lượt lúc 19:11 ngày 04/10/2026 (UTC+7) tìm thấy 50 bài, đưa hai bài `49942706` và `49937276` vào hàng đợi.
- Database lưu **2 bài + 40 bình luận**; cả hai job là `Partial / CommentBudget`, mỗi job dùng 21 lượt tải. Đây là dừng đúng giới hạn, chưa thu thập toàn bộ hội thoại.
- Kết quả bộ lọc đã lưu cho 42 nội dung; 23 nội dung có tín hiệu quy tắc. Hai bài này có **0 AnalysisRuns**. Tổng lịch sử phân tích giữ nguyên 9 lượt, 148 lượt gọi provider và 67 lượt embedding trước/sau cron; tìm kiếm ngữ nghĩa có thể phát sinh embedding câu hỏi riêng, không được tính trong số liệu AnalysisRuns này.
- Giao diện tạo lịch, lịch sử, tắt và bật lại đã được kiểm tra. Bật lại giữ nguyên thời điểm kiểm tra kế tiếp.
- Dashboard thử với câu hỏi `Dropbox`, nguồn Hacker News: 2 nội dung đã phân tích, 2 tiêu cực; bấm nhóm quyền riêng tư chỉ còn đúng 1 thẻ, xem lại toàn bộ trả về 2 thẻ. Đây là dữ liệu lịch sử năm 2007, không phải kết luận về thị trường hiện tại.
- Đã kiểm tra desktop và viewport 390 × 844; trang không tràn ngang, không ghi nhận lỗi console trong phiên kiểm tra.

Ảnh kiểm chứng: dashboard (`../artifacts/ui-check/metrics-dashboard-final.png`, artifact lịch sử không được lưu trong Git), điện thoại (`../artifacts/ui-check/metrics-dashboard-mobile.png`, artifact lịch sử không được lưu trong Git), lịch tự động (`../artifacts/ui-check/schedule-final.png`, artifact lịch sử không được lưu trong Git). Lịch và audit API được lưu tại `artifacts/ui-check/scheduled-collection-live.json` trong workspace. Các artifact này không thuộc source được commit.

Lịch Reddit đã có code và kiểm thử bằng nguồn giả lập; chưa xác nhận chạy live trong lần kiểm tra này. Chưa có tự phát hiện video xu hướng YouTube. Phân tích AI và embedding nội dung mới vẫn cần người dùng chủ động yêu cầu; không chạy tự động theo cron.

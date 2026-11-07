# Nội dung và tương tác của bài viết, comment, reply

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 08/10/2026. Các nội dung đã lấy được vẫn lưu nguyên văn trong `Contents.Body`, giữ ID, ID bài gốc, ID cha, tác giả, permalink và thời gian. Phần hiển thị tiêu đề có giới hạn riêng; nội dung body không bị cắt để tạo tiêu đề. Cây reply và trình đọc 50 bình luận/trang tiếp tục hoạt động như trước.

## Lưu trữ và hiển thị

`Contents.RawJson.engagement` lưu các chỉ số chuẩn hóa, từng loại reaction, tên tác giả hiển thị, trạng thái creator heart nếu có và thời điểm quan sát. `sourceMetrics` giữ những trường đếm gốc được adapter nhận để có thể sửa ánh xạ sau này. Không lưu toàn bộ response chứa token hoặc thông tin phiên.

Mỗi số có `count` (số nguyên chính xác, hỗ trợ 64 bit) và `display` (chuỗi hiển thị do nguồn cung cấp). `1.2K` không bị biến thành số chính xác 1200; `0` khác với trường không được nguồn trả về. Score Reddit là điểm nguồn, không gán thành số lượt thích. Share, repost, crosspost và quote là các chỉ số riêng.

Thông số có trong API tìm kiếm, chi tiết bài, trang bình luận và thống kê hội thoại. Web hiển thị dòng tương tác cùng bài/comment/reply; mở **Chi tiết tương tác & dữ liệu** để xem số còn thiếu và thời điểm ghi nhận. Reaction chưa biết tên vẫn giữ mã nguồn; các mã Facebook thông dụng được đặt nhãn theo [bảng reaction ID của ScrapeIn](https://scrapeinapp.readme.io/reference/get_api-v1-social-facebook-posts-node). Tên/nhãn/nội dung từ nguồn chỉ được render dạng text.

## Phạm vi thực tế theo nguồn

| Nguồn | Những trường đã nối vào bộ thu thập |
|---|---|
| Facebook | Tổng reaction, số hiển thị rút gọn, từng loại trong `top_reactions.edges`, số reply; share/comment tổng nếu payload có. Đọc thêm trang bài công khai và chỉ nhận nội dung khi ID bài khớp. |
| TikTok | Like và số reply của comment; tên hiển thị. Đọc item có ID khớp từ JSON trang video để lấy caption, tác giả, ngày và thống kê like/comment/share/view/save. |
| Threads | Nội dung caption/fragments, like, reply, repost, quote, share và view khi nguồn có trường tương ứng; tôn trọng cờ ẩn like/view. |
| YouTube | Mô tả video, lượt xem, tác giả; like comment dạng số hoặc chuỗi nguồn, creator heart ở schema hỗ trợ. Share và dislike không được tự suy ra. |
| Reddit | Nội dung, score, ups/downs, tỷ lệ upvote, crosspost và award nếu có trong payload. Arctic Shift chỉ cung cấp các trường đang yêu cầu trong truy vấn archive; không suy ra trường thiếu. |
| Hacker News | Nội dung, điểm nguồn và số bình luận nguồn cung cấp. |

Trường được hỗ trợ trong parser không có nghĩa nền tảng luôn trả trường đó. Không tự điền 0, không lấy nội dung comment làm bài gốc, không suy tổng reaction từ một danh sách reaction có thể chỉ là “top”. Trang yêu cầu đăng nhập, redirect, lỗi hoặc hết budget vẫn giữ comment đã lấy và ghi nội dung gốc chưa khả dụng.

## Kiểm chứng

- Build thành công; 295 kiểm thử backend qua, không bỏ qua. Có kiểm tra SQL → API → trình đọc, dữ liệu hết hạn/xóa, số lớn, số rút gọn, 0/chưa biết, reaction, đúng ID bài, lịch sử phân trang và bảo vệ nội dung cũ. Sáu kiểm thử mới kiểm tra làm mới khi đầy kho, cập nhật qua nhiều trang, checkpoint khi vượt giới hạn, request budget, hủy, ID bài và bảo vệ nội dung đã ẩn; kết quả ở `artifacts/refresh-tests/`.
- Kiểm thử giao diện tương tác, Hội thoại, nghiên cứu và tìm trực tiếp qua; kiểm tra sáng/tối và mobile.
- Facebook bài mẫu `474452582312241`: chạy thật 3 request, lưu 11 comment/reply. API trả tổng reaction và số reply; một số reply có reaction theo loại. Vẫn `Partial / FacebookRepliesUnverified`.
- Sau cập nhật lịch sử, đã thu lại bài mẫu và đọc API lịch sử của comment: 3 bản ghi (cũ và mới), bản mới có chi tiết reaction/reply. Kết quả tóm tắt ở `artifacts/engagement-history-live-smoke.json`. Kiểm thử giao diện lịch sử xác nhận tải khi mở, retry, phân trang 20 + 2, giữ ngày giờ nội dung cũ và không tràn ngang mobile.
- Lần thử đó chưa lấy được nội dung bài gốc và chỉ số bài. Không cam kết đã thu đầy đủ Facebook. TikTok metadata được kiểm thử bằng dữ liệu mô phỏng; chưa xác nhận luồng trang video thật trong lần cập nhật này.

## Dữ liệu cũ, thời hạn và độ đầy đủ

Bài cũ vẫn đọc được bằng trường score/metadata cũ, nhưng các chỉ số trước đây không lưu cần **thu thập lại bài** để bổ sung. Không có cách khôi phục chính xác giá trị lịch sử chưa từng lưu. Từ migration `20261008033252_EngagementObservationHistory`, mỗi lần ghi nhận lưu thêm `MetricSnapshots.EngagementJson`, gồm những chỉ số và reaction mà lần đó thực sự nhận được. Bản ghi lịch sử cũ không bị điền ngược bằng số hiện tại.

### Thu thập lại khi đã chạm giới hạn bình luận

Bộ thu thập chung cho Facebook, TikTok, Threads, YouTube, Hacker News và Reddit archive vẫn cập nhật bài/comment/reply đã có khi số bình luận lưu bằng hoặc vượt `MaxComments`. Trước đây, điều kiện dừng trước khi gọi nguồn khiến một lượt crawl mới không cập nhật được bất kỳ chỉ số nào trong trường hợp này. Hiện tại giới hạn này chỉ chặn thêm ID bình luận mới; các hàng đã có trên trang nhận được vẫn được cập nhật và có thêm lịch sử tương tác.

Bài và bình luận có thể nằm ở các trang riêng (ví dụ YouTube). Bộ thu thập tiếp tục phân trang trong giới hạn request. Nếu gặp ID mới vượt giới hạn, nó cập nhật các ID đã biết trên cùng trang rồi dừng `Partial / CommentBudget`, giữ cursor để tiếp tục khi tăng giới hạn. Hết request dừng `Partial / RequestBudget`; các cảnh báo thiếu reply của nền tảng vẫn được giữ. Không đảm bảo đã làm mới tất cả bình luận cũ nằm ở các trang chưa tới. Mỗi request làm mới vẫn tính vào ngân sách.

Để làm mới từ đầu, tạo lượt thu thập mới cho URL bài. Tiếp tục một lượt cũ chỉ chạy từ checkpoint đang lưu. Nội dung đã bị ẩn (`Suppressed`) không được khôi phục khi nguồn trả lại. Bộ thu thập Reddit trực tiếp có luồng riêng và vốn đã cho phép làm mới trang đầu của lượt mới.

Mở **Chi tiết tương tác & dữ liệu → Lịch sử tương tác** tại bài viết hoặc comment/reply để xem. Lịch sử chỉ tải khi mở, mỗi lần 20 bản ghi, có nút xem thêm và thử lại khi lỗi mạng. API `GET /api/threads/{postId}/engagement?contentId={contentId}&offset=0` kiểm tra nội dung thuộc đúng bài và còn hiệu lực. Nội dung bị xóa, ẩn hoặc hết hạn không trả lịch sử; lịch sử tuân theo thời hạn lưu metric hiện có.

Khi một lượt Facebook/TikTok chỉ trả placeholder, nội dung bài gốc còn hiệu lực từ lần trước được giữ, kèm nhãn **Nội dung bài giữ từ lần thu thập trước** và thời điểm cũ. Cơ chế này không kéo dài thời hạn của nội dung cũ, không khôi phục nội dung đã xóa/ẩn, và không coi văn bản rỗng rõ ràng là lỗi thu thập. Chỉ số cũ không được trộn vào lần quan sát mới; có thể xem riêng trong lịch sử.

Đã mở rộng parser bài Facebook lồng trong `comet_sections`, kiểm tra ID bài và feedback trước khi lấy nội dung/tương tác. Kiểm thử bằng dữ liệu mô phỏng bao gồm bài sai ID và feedback của bài khác. Lần thử public ngày 08/10 vẫn gặp redirect đến đăng nhập; chưa xác nhận lấy được bài gốc thật. Thử thêm cursor reply trả lại 10 ID cũ, không có ID mới; cơ chế chưa được đưa vào vòng crawl để tránh tải lặp. Giới hạn `FacebookRepliesUnverified` vẫn được giữ.

Thời hạn lưu hiện tại vẫn áp dụng (mặc định 24 giờ theo cấu hình nguồn). Khi hết hạn hoặc xóa, nội dung và metadata được xóa/ẩn cùng nhau. Đây chưa phải kho lưu trữ vĩnh viễn. Số lượng comment thực tế vẫn chịu budget, phân trang và khả năng truy cập nguồn; “đã lưu đủ trường nhận được” không đồng nghĩa “đã thu mọi comment của nền tảng”.

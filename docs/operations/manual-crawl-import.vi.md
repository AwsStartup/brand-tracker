# Crawl thủ công từ URL và file

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Triển khai 11/10/2026 tại **Nguồn dữ liệu**. Nguồn mặc định là **Tự nhận diện từ URL** cho cả một bài và danh sách nhiều bài. Có thể trộn Facebook, Threads, TikTok, YouTube, Reddit, Hacker News trong cùng danh sách. Các lựa chọn nguồn cũ vẫn có để chỉ định rõ Reddit live/archive hoặc lấy danh sách subreddit.

## Cách dùng

1. Dán một URL vào form thu thập, hoặc nhiều URL vào danh sách, mỗi dòng một URL.
2. Hoặc chọn file, bấm **Nhập danh sách**. Các URL được thêm vào danh sách hiện tại, không ghi đè và không tự crawl.
3. Bấm **Kiểm tra danh sách** để chuyển sang nhận diện tự động và xem từng nền tảng, dòng lỗi, dòng trùng và nguồn chưa bật.
4. Sửa hoặc xóa dòng lỗi rồi bấm **Đưa danh sách vào hàng đợi**. Giới hạn bình luận/lượt tải và chủ đề bên trái áp dụng cho từng bài. Gửi một URL cũng được server kiểm tra lại trước khi tạo job.

## Format file

- **TXT**: UTF-8, mỗi dòng một URL đầy đủ. Bỏ qua dòng trống, dòng bắt đầu bằng `#`; có thể có dòng đầu `URL`.
- **Excel .xlsx**: một sheet, A1 là `URL`, URL dạng văn bản từ A2 trở đi. Cột khác để trống. Không dùng công thức `HYPERLINK`; URL phải là giá trị thật trong ô. Không đọc mục tiêu của hyperlink có nhãn thay thế URL. File `.xls` cần lưu lại thành `.xlsx`.
- Nút **Tải mẫu Excel** cung cấp workbook đúng format. Thay các URL minh họa trước khi nhập.
- Tối đa **1 MB và 50 URL** mỗi file/danh sách. Import cộng dồn không được vượt 50 dòng, kể cả URL trùng. Không tự cắt bỏ dòng dư.

Ví dụ TXT:

```text
https://www.youtube.com/watch?v=abcdefghijk
https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/
```

## Nhận diện và xử lý

- Server xác minh hostname, HTTPS, port và cấu trúc bài bằng parser nguồn hiện hữu; không dò mạng ở bước preview/import. Nhận diện URL không xác nhận bài đang công khai, có comment hoặc phiên đăng nhập còn hiệu lực.
- Reddit ưu tiên live nếu đã cấu hình; nếu chưa dùng `reddit-archive`. Tên nguồn thực tế được hiển thị. Không tự thử lại bằng nguồn khác nếu nguồn đã chọn gặp lỗi khi crawl.
- Facebook giữ link group, hỗ trợ ID số, pfbid và share/p theo bộ phân giải hiện có. Những URL khác nhau chỉ biết cùng bài sau khi phân giải chưa được loại trùng ở preview.
- TikTok hiện yêu cầu URL video đầy đủ; vm/vt short link được báo lỗi và yêu cầu thay URL đầy đủ. Profile, search và URL ngoài nền tảng hỗ trợ không được nhận.
- Loại trùng theo nguồn + ID bài. YouTube watch/youtu.be hoặc các alias Facebook ID số cùng bài chỉ tạo một job. Nếu có alias group Facebook thì ưu tiên giữ URL group.
- Toàn bộ danh sách được kiểm tra trước khi lưu. Một dòng lỗi hoặc nguồn chưa bật chặn cả batch; giao diện giữ danh sách để sửa. Transaction và khóa batch bảo vệ gửi đồng thời. Retry khi chưa có xác nhận dùng lại Idempotency-Key; click mới sau khi nhận xác nhận tạo lượt thu thập mới có chủ đích.
- Worker, giới hạn tải, tiếp tục/dừng và bảo trì phục hồi enqueue dùng pipeline hiện hữu. Không gọi AI và không thay đổi thời hạn lưu dữ liệu.
- Quyền giống trang Nguồn dữ liệu hiện hữu: Admin khi bật chế độ kinh doanh; chế độ local dùng API key nếu cấu hình. POST giữ kiểm tra CSRF hiện hữu. Không mở rộng quyền crawl cho tài khoản member.

## API và kiểm chứng

- `POST /api/crawl-import/preview`: JSON `{urls:[...]}`; trả từng dòng và số ready/duplicates/invalid.
- `POST /api/crawl-import/file?format=txt|xlsx`: body là byte file; trả URLs và preview. Giới hạn byte áp dụng cả khi không có Content-Length.
- `GET /api/crawl-import/template`: tải workbook mẫu.
- `POST /api/crawl-import/submit`: JSON `{urls,topic,maxComments,maxRequests}` và header `Idempotency-Key`; nhận `BatchCrawlResult` giống luồng cũ.

Không cần migration hay dependency Excel mới. Đọc XLSX chỉ hỗ trợ format trên bằng ZIP/XML tiêu chuẩn, chặn DTD/external entity, công thức, đường dẫn sheet bất thường, ZIP quá lớn và nhiều sheet; không giải nén ra đĩa hoặc thực thi nội dung file.

Kiểm thử dùng SQL database riêng và nguồn/job giả lập: xác minh đa nền tảng, link group, duplicate, atomic/concurrent replay, file sai/oversize/formula/multisheet, quyền/CSRF và import không tạo job. Browser kiểm tra append, lỗi chặn submit, retry cùng key, chọn nguồn cũ và màn hình nhỏ. Chưa kiểm chứng khả năng truy cập mạng xã hội thật bằng các URL minh họa.

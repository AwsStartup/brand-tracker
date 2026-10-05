# Mạng phân tích hội thoại

Mở **Hội thoại → chọn một bài → Mở mạng phân tích**. Màn hình Đồ thị kết nối bài viết, bình luận, phản hồi, vấn đề, chủ đề, nhóm người dùng, nhu cầu và giải pháp trong cùng một hội thoại.

## Cách dùng

1. Chọn chủ đề, loại vấn đề, nhóm người dùng, góc nhìn, cảm xúc hoặc dấu hiệu. Các điều kiện được kết hợp: kết quả phải khớp tất cả điều kiện đã chọn.
2. Chọn **Điểm / lượt thích cao** để ưu tiên tương tác, hoặc **Đáng chú ý tổng hợp** để kết hợp tương tác, phản hồi và bằng chứng.
3. Chọn một nút để đọc nội dung, lý do được ưu tiên, trích dẫn và đường dẫn nguồn. Bình luận dài được rút gọn trong sơ đồ; dùng **Đọc trong hội thoại** để đọc đầy đủ.
4. Dùng **Xem 1 lớp liên kết** hoặc **Xem 2 lớp liên kết** để tập trung vào vùng quanh nút; **Toàn mạng** bỏ chế độ tập trung nhưng giữ bộ lọc.
5. Kéo nút để sắp xếp, kéo nền để di chuyển, cuộn để phóng to, chọn **Vừa khung** để xem toàn bộ phần đang lọc. Có danh sách văn bản và hỗ trợ chọn nút bằng bàn phím.

Nút mờ là bằng chứng hoặc bình luận cha được giữ làm bối cảnh, dù không khớp bộ lọc. Bỏ chọn **Giữ bằng chứng / câu cha làm bối cảnh** nếu cần xem tập kết quả nghiêm ngặt. Đường đỏ đứt chỉ phản biện của bình luận được gắn nhãn; bình luận cha được trích dẫn không tự thừa hưởng nhãn phản biện đó.

## Các lớp dữ liệu

| Lớp | Dữ liệu được dùng | Khi nào gọi AI mới? |
|---|---|---|
| Nội dung nguồn | Bài viết, bình luận, câu cha, điểm nguồn | Không |
| Dấu hiệu | Nhãn quy tắc đã lưu, như câu hỏi hoặc nhắc đến tiền | Không |
| Phân loại | Vấn đề, cảm xúc, góc nhìn, nhóm người dùng từ phân tích còn hợp lệ | Không khi mở sơ đồ |
| Nhóm kết nối | Nhãn hoặc mô tả giống nhau sau chuẩn hóa chữ và khoảng trắng | Không |
| Ưu tiên | Công thức điểm từ dữ liệu đã lưu | Không |
| Bộ lọc và vùng liên quan | Tính trên mạng đã tải trong trình duyệt | Không |

Phân tích AI mới vẫn chỉ chạy qua hành động phân tích hiện có. Hội thoại chưa phân tích vẫn có mạng bình luận, phản hồi, tương tác và dấu hiệu quy tắc. Dữ liệu AI hết hiệu lực không được đưa vào sơ đồ.

## Mức đáng chú ý không phải xác suất

Phiên bản công thức: `attention-v1`. Với `s` là điểm tương tác và `M` là điểm bình luận cao nhất trong phần dữ liệu được đọc:

`I(s) = ln(1 + max(0, s)) / ln(1 + max(1, M))`

- Bình luận: `60 × I(s) + 25 × min(số phản hồi / 5, 1) + 15 × min(số dấu hiệu / 3, 1)`.
- Vấn đề: `40 × I(điểm bằng chứng cao nhất) + 25 × min(số bình luận bằng chứng / 4, 1) + 20 × min(số tài khoản có tên / 3, 1) + 15 nếu ngữ cảnh đầy đủ`.

Điểm được làm tròn một chữ số thập phân. Trích dẫn lặp lại không tăng số bình luận; một tài khoản xuất hiện nhiều lần chỉ được tính một lần. Tài khoản không đồng nghĩa với người duy nhất. Điểm nhóm kế thừa mức cao nhất của nút liên quan, không phải độ tin cậy AI.

Đây là cách ưu tiên đọc, **chưa được hiệu chỉnh bằng đánh giá người dùng**. Không dùng làm tỷ lệ đồng tình, tỷ lệ tiêu cực của thị trường hoặc xác suất startup thành công. Điểm thiếu vẫn hiển thị “chưa có”; nó đóng góp 0 vào thành phần tương tác nhưng không bị đổi thành dữ liệu nguồn bằng 0. Điểm âm được giữ khi hiển thị.

Reddit cung cấp điểm upvote trừ downvote, không phải số người phản ứng ([tài liệu Reddit](https://developers.reddit.com/docs/api/redditapi/models/classes/Comment)). YouTube có trường số lượt thích ([tài liệu YouTube](https://developers.google.com/youtube/v3/docs/comments)); bộ thu thập hiện có chỉ dùng số xác định được, không tự suy ra từ chuỗi viết tắt. Không so sánh trực tiếp điểm giữa các nền tảng.

## Phạm vi và giới hạn

- Hiện kết nối **trong một hội thoại**, chưa gộp toàn kho hoặc tự suy ra các câu gần nghĩa là cùng một vấn đề.
- Nhãn chung được chuẩn hóa Unicode, chữ hoa/thường và khoảng trắng. Hai mô tả khác nhau vẫn là hai nút. Đường nối không xác nhận quan hệ nhân quả hoặc tính đúng của nhận định.
- API đọc tối đa 5.000 bình luận theo điểm nguồn. Nếu vượt giới hạn, trả trạng thái `ScopeLimited`, chỉ dựng mạng nguồn trong phần được đọc và báo dữ liệu bị giới hạn; số đếm khi đó không đại diện toàn bộ bài viết.
- Server chọn tối đa 40 vấn đề và 180 bình luận, thêm câu cha đến tối đa 220 bình luận; toàn mạng tối đa 500 nút. Ưu tiên dành chỗ cho bình luận nổi bật và bằng chứng.
- Trình duyệt mặc định hiển thị tối đa 80 điểm chính, có thể chọn 40 hoặc 160; thêm tối đa 40 nút bối cảnh và 60 nút nhóm. Số khớp bộ lọc, số đang hiển thị và phạm vi dữ liệu luôn nằm trên sơ đồ.
- Nội dung hết hạn, bị loại bỏ hoặc bằng chứng sai phiên bản/vị trí trích dẫn không được dùng. Quyền truy cập và bộ lọc dữ liệu công khai hiện có vẫn áp dụng.

## Triển khai và kiểm tra

API: `GET /api/threads/{postId}/problem-graph`. Trả `nodes`, `edges`, `status`, các số đếm, `truncated`, `recommendations` và `rankingVersion`. Các cạnh bằng chứng chứa trích dẫn, phiên bản và vị trí trong nội dung gốc. Đây là cấu trúc trả về mới thay cho sơ đồ vấn đề đơn lẻ trước đây.

Sơ đồ được dựng khi đọc từ SQL Server, không tạo bản sao Graph DB và không ghi kết quả mới mỗi lần đổi bộ lọc. D3 7.9.0 được phục vụ tại chỗ; giấy phép nằm trong `wwwroot/vendor/d3.LICENSE`.

Kiểm tra tự động nằm ở `ConversationGraphTests.cs` và `graph-lens.test.cjs`: xếp hạng tương tác, gộp nhãn, trích dẫn phản biện, chống đếm lặp, loại dữ liệu hết hạn/ngoại lai, giới hạn kích thước, quyền xem dữ liệu, giao nhiều bộ lọc, điểm thiếu và vùng liên kết. Kiểm tra giao diện dùng hội thoại mô phỏng trong database thử riêng, không dùng làm bằng chứng nghiên cứu thị trường.

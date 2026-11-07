# Đồ thị giá trị comment và phân tích nhiều bài

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 08/10/2026. Mở **Đồ thị → Chọn bài để phân tích chung**, chọn 1–8 bài rồi bấm **Phân tích chung**. Danh sách bài có tìm kiếm và phân trang 30 bài/lần. Bài chưa chạy AI vẫn có mạng reply và thang đánh giá tiếng Việt.

## Các lớp hiện có

| Lớp | Dữ liệu và ý nghĩa |
|---|---|
| Vai trò theo quy tắc | Khó khăn, trải nghiệm, cách giải quyết, phản biện, câu hỏi, đồng tình cần ngữ cảnh, dẫn nguồn, giả định, nói bóng/đùa, trích lời. Giữ tất cả vai trò của một comment. |
| Giá trị thông tin | Có chi tiết đáng đọc / chưa đủ dấu hiệu / thiếu văn bản. Không đồng nghĩa có ích/vô ích tuyệt đối. |
| Cảm xúc theo quy tắc | Dấu hiệu tích cực / tiêu cực / trái chiều / chưa xác định. Không có dấu hiệu không có nghĩa trung tính. |
| Nhãn AI đã lưu | Góc nhìn và cảm xúc của các diễn giải đã lưu, có kiểm tra lại phiên bản và trích dẫn. Không truyền nhãn của reply sang câu cha chỉ vì câu cha được trích dẫn. |
| Ngữ cảnh và chất lượng | Cụ thể 0–3, trải nghiệm 0–2, lý lẽ 0–2, hành động 0–2, đủ chuỗi ngữ cảnh, số reply đã thu thập, số văn bản trùng và lý do. |
| Tương tác nguồn | Các metric nguồn cung cấp: likes, reactions, replies, shares, views…; từng loại react và lịch sử trong bảng chi tiết. Thiếu số chính xác giữ trạng thái chưa biết. |

Chọn **Màu điểm theo** để đổi lớp. Comment nhiều nhãn dùng màu tím nhạt, chưa xác định dùng xám. Bấm một thanh trong **Biểu đồ** để lọc; bỏ lọc bằng nút xuất hiện trong bảng bộ lọc. Câu cha được giữ làm bối cảnh có nhãn riêng và không vào mẫu tính biểu đồ. Vai trò tạo nút nhóm riêng, nối bằng `HAS_ROLE_CUE`; cạnh này không phải bằng chứng về cùng một nỗi đau.

Điểm kích thước comment chuyển từ ưu tiên tương tác sang `comment-quality-v2-vi-social`: chi tiết cụ thể tối đa 30, trải nghiệm 20, lý lẽ 20, hành động 15, đủ ngữ cảnh 10, tương tác tối đa 5 và chỉ khi có nội dung cụ thể. Chuẩn hóa teencode dùng chung với lớp đánh giá tiếng Việt; văn bản gốc vẫn được giữ. Điểm vấn đề vẫn dùng công thức chú ý riêng, được giải thích trong chi tiết; hai thang không phải xác suất đúng.

## Gộp bài và phạm vi

- API `POST /api/discovery/network` nhận `{ "postIds": ["..."] }`; tối đa 8 bài, không trộn với `problemIds`. Cách gọi `problemIds` cũ vẫn giữ nguyên.
- Chỉ đọc dữ liệu còn khả dụng theo quyền truy cập. Không gọi thêm model trích xuất, embedding hay tổng hợp AI; không phát sinh lượt AI mới.
- Một bài đánh giá tối đa 5.000 comment hợp lệ. Vượt giới hạn lấy phần có điểm nguồn cao nhất và thông báo giới hạn; không khẳng định đây là mẫu đại diện.
- Một bài giữ tối đa 180 comment chính, thêm cha đến 220, tối đa 500 nút. Khi gộp, chia khoảng 800 chỗ cho nút chính theo số bài, tối đa 30 nút nhóm thêm mỗi bài. Giữ bao đóng cha/bằng chứng trong quota. Không bỏ toàn bộ bài chỉ vì một bài lớn chiếm hết chỗ.
- Bộ lọc hiển thị tối đa 40/80/160 điểm chính, tối đa 40 comment bối cảnh và 60 nút nhóm. Biểu đồ thống kê đúng phần comment khớp bộ lọc đang hiện, đồng thời ghi số đã tải và số trong nguồn.
- Nhóm cùng chủ đề/nhu cầu/giải pháp theo nhãn chuẩn hóa không xác nhận cùng vấn đề. Mạng chọn bài không tự tạo cạnh gần nghĩa. Mạng kết quả tìm kiếm cũ vẫn dùng các vector đã lưu và điều kiện đối chiếu cũ.

## React và xu hướng

Tổng tương tác tách theo **nền tảng × bài viết/bình luận × metric**. Không cộng likes với shares, không cộng điểm Reddit với like Facebook, không cộng tổng react với từng loại react. Các thanh react so sánh số đếm đã biết trong cùng nguồn và loại nội dung; không giả định phân bố nguồn trả về là đầy đủ. React buồn/tim/phẫn nộ là phản ứng của người đọc, không tự gán cảm xúc cho người viết hay chứng minh tính đúng của lời nói.

Biến động dùng tối đa 100 snapshot gần nhất của từng bài: so cùng metric ở ít nhất hai thời điểm khác nhau có số chính xác. Hiện số trước/sau, chênh lệch và khoảng thời gian; cho phép giảm vì nguồn có thể điều chỉnh. Không đủ snapshot thì hiển thị chưa đủ dữ liệu, không tạo trend giả. Chủ đề liên quan nhiều bài chỉ là gợi ý đào sâu.

Chưa triển khai: mô hình đã hiệu chỉnh để kết luận bot/người, phát hiện chủ đề mới theo cửa sổ thời gian có điều chỉnh độ phủ, hoặc kết luận xu hướng xã hội có độ tin cậy thống kê. Cần dữ liệu gán nhãn và đánh giá riêng trước khi dùng các nhãn quy tắc như kết luận. Chức năng này là phân tích tương tác và nhãn đã có; không phải một lần AI tổng hợp đa bài mới.

## Kiểm chứng

- Kiểm thử .NET/SQL: chất lượng ưu tiên hơn tương tác rỗng; không suy cảm xúc từ react; chặn nguồn lẫn; nhiều bài chưa AI vẫn được giữ; quota và cạnh hợp lệ; quyền catalog; số thiếu và snapshot trùng thời điểm.
- Kiểm thử JavaScript/UI: nhiều nhãn, lọc biểu đồ, màu, bảng chi tiết, lựa chọn bài, sáng/tối/mobile và hồi quy chuyển động.
- Smoke dữ liệu thật trong kho: 3 bài, 209 comment, 257 nút, 607 cạnh, 8 nhóm vai trò. Không có snapshot đủ để tính biến động, giao diện báo thiếu dữ liệu. Không gọi AI mới.

# Giao diện và lớp phân loại — 04/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

## Giao diện đang chạy

Mở http://127.0.0.1:5188. Bản dựng dùng màu, khoảng cách, kiểu chữ Geist/Inter, thẻ nội dung, ô tìm kiếm và thanh điều hướng từ `ui-new`. Font được phục vụ tại máy chủ, không cần tải Google Fonts khi người dùng mở trang.

- **Khám phá:** nhập câu hỏi hoặc chọn gợi ý. Các thẻ hội thoại dùng dữ liệu đang có, có đánh dấu dữ liệu mô phỏng.
- **Vấn đề:** kết quả phân tích có trích dẫn, thông tin phạm vi và bộ lọc. Mở từng trích dẫn để đọc đúng ngữ cảnh.
- **Hội thoại:** tìm từ khóa trong bài viết và bình luận; lọc nguồn, loại nội dung, cộng đồng và chủ đề.
- **Chi tiết hội thoại:** nội dung gốc, cây phản hồi, thống kê đã quan sát, xuất JSON, đặt giới hạn phân tích và theo dõi tiến độ.
- **Đồ thị:** chọn vấn đề của hội thoại đã mở; chọn nút để đọc bằng chứng/nhu cầu/giải pháp. Có phóng to, thu nhỏ và đặt lại. Tối đa 8 nhánh được vẽ cho mỗi vấn đề; danh sách chi tiết giữ toàn bộ liên kết API trả về. Không phải đồ thị toàn thị trường.
- **Nguồn dữ liệu:** thu thập một bài hoặc tối đa 50 URL, tìm bài từ subreddit, hàng đợi, nhập NDJSON và kết nối API. Nút Phân tích mới dẫn đến màn hình này.

Ctrl/Cmd + K đưa con trỏ vào ô khám phá. Giao diện có bố cục cho điện thoại, máy tính bảng, màn hình lớn và hỗ trợ giảm chuyển động.

Thiết kế tham chiếu có thống kê tăng trưởng, độ tin cậy, xu hướng, tổng hợp thị trường, avatar tài khoản và nguồn chưa triển khai. Bản dựng điều chỉnh các phần đó theo chức năng và dữ liệu thật; **không phải bản sao từng pixel hoặc xác nhận mọi chức năng trong mẫu đã tồn tại**.

## Các lớp lọc và tiết kiệm chi phí

1. Quy tắc lọc nội dung trước khi phân tích: tiếp tục dùng hệ thống hiện có.
2. Xác định hành vi của người viết, giữ ngữ cảnh bình luận cha.
3. Gán nhóm vấn đề/cảm xúc và chọn đoạn lời gốc chứa nhu cầu, giải pháp, ảnh hưởng hoặc đối tượng.
4. Đối chiếu trích dẫn với dữ liệu nguồn; giữ trạng thái cần xem lại nếu chưa đủ căn cứ.
5. Tìm kiếm kết hợp từ khóa và vector, sau khi thu hẹp theo các nhãn đã lưu.

`POST /api/discovery/search` bổ sung các trường tùy chọn `category`, `stance`, `sentiment`, `claimKind`. Giá trị không hợp lệ trả lỗi 400. Các điều kiện kết hợp bằng AND; lọc trước xếp hạng và giới hạn kết quả. Lọc claim thực hiện trên bằng chứng đã được kiểm tra. Những trường cũ vẫn hoạt động.

Bổ sung tiếp các lớp ngữ cảnh, không cần phân tích AI lại hoặc migration:

| Trường | Giá trị / cách dùng |
| --- | --- |
| `topic` | Khớp chủ đề đã gán, tối đa 250 ký tự; nếu bình luận chưa có thì kế thừa bài gốc |
| `community` | Khớp tên cộng đồng/mã kênh đã lưu, tối đa 200 ký tự; kế thừa bài gốc khi cần |
| `kind` | `Post` hoặc `Comment`; reply thuộc `Comment` |
| `experience` | `self`, `other`, `unknown`; nhãn AI về trải nghiệm bản thân/người khác/chưa rõ |
| `contextComplete` | `true` nếu ngữ cảnh không bị đánh dấu thiếu trong lần phân tích; `false` nếu còn thiếu; bỏ trống để lấy tất cả |

`contextComplete=true` không có nghĩa đã tải toàn bộ bình luận của nền tảng; chỉ phản ánh ngữ cảnh đầu vào của lần phân tích trong giới hạn số tầng và ký tự. Bộ lọc trải nghiệm dùng nhãn `selfReported` hiện có, vốn còn lỗi ở đánh giá v9; UI ghi rõ đây là nhãn AI. Không coi những lớp này là bằng chứng nghiệm thu chất lượng model.

API trả thêm `overview`: đếm ý kiến, hội thoại, nhóm vấn đề, góc nhìn, chủ đề và loại thông tin **chỉ trong các kết quả trả về**. Mỗi ý kiến được đếm một lần cho mỗi loại claim, dù có nhiều claim cùng loại. Không gọi model viết tổng hợp. Không hiển thị tỷ lệ tăng trưởng, quy mô thị trường hay coi thiếu phản biện là đồng thuận. Metadata được kiểm tra lại sau khi embedding hoàn tất để nội dung đổi chủ đề không lọt qua bộ lọc cũ.

Ví dụ:

```json
{
  "q": "khó khăn về phần mềm IT",
  "category": "Workflow",
  "stance": "ReportsProblem",
  "sentiment": "Negative",
  "claimKind": "Impact",
  "limit": 10
}
```

Lọc theo nhãn không gọi model phân loại lại. Vector câu hỏi được lưu trong bộ nhớ tối đa 256 mục, hết hạn sau 10 phút; khóa gồm không gian model/revision và nội dung câu hỏi. Đổi bộ lọc mà giữ câu hỏi có thể dùng lại vector. Không lưu kết quả tìm kiếm hoặc bằng chứng trong cache này: vẫn đọc và kiểm tra phiên bản/hạn lưu mỗi lần. Lỗi, nội dung embedding tài liệu và lần gọi bị hủy không được cache. Các yêu cầu đồng thời cùng khóa được xếp chờ để dùng chung vector khi lần gọi đầu thành công; hủy một yêu cầu đang chờ không hủy các yêu cầu khác. Nếu lần đầu lỗi/hủy, yêu cầu sau có thể thử lại. Cache chỉ dùng chung trong một tiến trình, chưa chia sẻ giữa nhiều server.

Chưa bổ sung gom cụm thị trường, nhãn ngành đa cấp, trích xuất nhiều hành vi trong một bình luận hoặc câu trả lời tổng hợp dài bằng AI. Các nhãn tìm kiếm vẫn phụ thuộc chất lượng phân tích hiện tại; không thay thế đánh giá MVP0.

## Jev của TypeSafe

Đã đối chiếu [API chính thức](https://docs.typesafe.ai/api) và [website TypeSafe](https://typesafe.ai/). Jev có thể trả lựa chọn có cấu trúc cùng xác suất và độ tin cậy. Adapter gọi trực tiếp endpoint chính thức, dùng key TypeSafe riêng. Không gửi key OpenAI/Gemini sang TypeSafe.

Tích hợp hiện tại dùng **Choice thay thế lần gọi phân loại đầu tiên**. Bước chọn đoạn bằng chứng vẫn chạy OpenAI/Gemini. Độ tin cậy thấp đưa nội dung sang `ReviewRequired`, không tự gọi thêm model để đoán lại. Lỗi mạng/quota dừng lượt chạy để giữ ngân sách. Từng lần gọi và token do nhà cung cấp trả về được ghi nhận. Cấu hình Jev/model/ngưỡng là một phần phiên bản pipeline.

Mặc định Jev **tắt**. Để thử nghiệm, bổ sung vào `backend/src/TopProblem.Api/appsettings.Local.json`, giữ nguyên những cấu hình khác:

```json
{
  "Intelligence": {
    "Jev": {
      "Enabled": true,
      "Model": "jev-1.13.0",
      "ApiKey": "YOUR_TYPESAFE_KEY",
      "MinConfidence": 0.8
    }
  }
}
```

Có thể dùng biến môi trường `Intelligence__Jev__ApiKey` thay cho file. Cần model được tài khoản TypeSafe cấp quyền. Khởi động lại API sau khi cấu hình. Đặt `Enabled: false` để quay lại bộ phân loại OpenAI/Gemini đang dùng.

Ngưỡng 0.8 là điểm khởi đầu có thể cấu hình, **chưa được hiệu chỉnh trên dữ liệu Việt/Anh của project**. Chưa có key TypeSafe để kiểm thử live; đã kiểm tra bằng phản hồi giả lập đúng hợp đồng API. Chưa đo mức tiết kiệm chi phí, độ trễ hay độ chính xác của Jev; không mặc định rằng thay model sẽ cải thiện các chỉ số này. Không đánh dấu MVP0 đạt chỉ vì giao diện và adapter đã hoàn thành.

## Kiểm tra

- Backend: kiểm thử SQL bằng database tạm riêng, bộ lọc trước xếp hạng, cache query, hợp đồng Jev, key riêng, ngưỡng xem lại, lỗi quota và ghi nhận token.
- UI: đọc dữ liệu thật để mở hội thoại; phản hồi tìm kiếm giả lập để kiểm tra bộ lọc mà không tốn AI; điều hướng và kiểm tra tràn ngang 390/768/1280 px.
- Không tự tạo lại demo hoặc chạy phân tích AI hàng loạt trong kiểm thử giao diện.
- Lượt kiểm tra sau nâng cấp ngữ cảnh: **107 tests đạt, không skip**, gồm SQL, kế thừa metadata, lọc unknown riêng với false, hết hạn bài gốc, đổi chủ đề trong khi embedding, đếm overview và cache đồng thời. Không thay đổi prompt hoặc kết luận nghiệm thu AI của MVP0.
- Kiểm tra Browser với backend thật: `queue` + nguồn mô phỏng + chủ đề `EV charging queues` + cộng đồng `demo_ev` trả 5 ý kiến / 1 hội thoại; tổng quan hiển thị cả phản biện và giải pháp. Mobile 390 px không tràn ngang, nút xóa bộ lọc xóa đủ các trường, không thấy lỗi console. Đây là dữ liệu mô phỏng đã có, không seed lại và không chạy lại extraction. API trả 400 cho `experience` không hợp lệ. Bộ 23 mẫu đánh giá được kiểm tra định dạng không gọi AI.

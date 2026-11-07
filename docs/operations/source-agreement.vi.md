# Đối chiếu hai phiếu gán nhãn nguồn

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Sau khi hai người làm độc lập trên cùng [phiếu nguồn](source-annotation.vi.md), đối chiếu các file đã tải:

```powershell
python tools/research-evaluation/agreement.py --cases artifacts/private/annotations-new/cases.draft.json --left artifacts/private/source-labels-lan.json --right artifacts/private/source-labels-minh.json --output-dir artifacts/private/agreement-new
```

Hai file phải cùng hash draft, đủ danh sách ca/nội dung, đúng schema và có mã người gán nhãn khác nhau sau chuẩn hóa Unicode/chữ hoa/khoảng trắng. Có thể so sánh cả phiếu đang làm; nhãn `null` vẫn là chưa biết. Mã khác nhau không chứng minh hai người thật hoặc họ đã làm độc lập.

Lệnh tạo `agreement.json` và `agreement.html`, không ghi đè output cũ. HTML chứa câu hỏi/ngữ cảnh gốc để xem xét cùng hai cột nhãn, có bộ lọc bất đồng/chưa chấm/cần xem lại, 20 nội dung mỗi trang và nút xem parent khác trang. Report chạy offline, không có câu trả lời AI, không gửi mạng, không tự thay đổi nhãn.

## Đọc số liệu

| Chỉ số | Mẫu số và giới hạn |
|---|---|
| Đồng ý về đủ căn cứ | Số ca cả hai chọn cùng boolean / số ca cả hai đã chọn. Nếu chưa có ca cùng chấm, kết quả là null |
| Đồng ý về mức liên quan | Số nội dung cùng grade 0–3 / số nội dung cả hai đã chấm. Không gộp 2 và 3; nhãn trống không thành 0 |
| Độ phủ hai người | Số nội dung cả hai đã chấm / tổng nội dung. Luôn đọc cạnh tỷ lệ đồng ý |
| Ma trận 0–3 | Hàng là nhãn người trái, cột là người phải; chỉ tính mục cả hai đã chấm |
| Ca có bất đồng | Có bất kỳ khác biệt đã chấm ở đủ căn cứ, danh sách ý, nhóm ca, tập dữ liệu hoặc relevance. Đây không phải tỷ lệ lỗi model |
| Ca cần xem lại | Có bất đồng, phần chưa chấm, lỗi kiểm tra hoàn tất hoặc dữ liệu trùng giữa hai tập |

Hai bên cùng `null` là chưa chấm, không tính đồng ý. Danh sách ý so sánh chính xác theo tập văn bản, bỏ thứ tự; không dùng model để tự coi hai cách diễn đạt là tương đương. Danh sách rỗng chỉ là lựa chọn đã xác định khi ca được gán không đủ căn cứ; chọn đủ căn cứ nhưng chưa có ý vẫn là chưa hoàn tất. Tập dữ liệu là cấu hình đã có giá trị mặc định, không đưa vào các tỷ lệ đồng ý về nội dung.

Một ca có thể đồng ý mọi nhãn nhưng vẫn sai cấu trúc: ví dụ cả hai chọn không đủ căn cứ trong khi vẫn giữ các ý bắt buộc. Báo cáo giữ nguyên hai phiếu và hiển thị lỗi `completion_issues`. Kiểm tra trùng group/content giữa hai tập chạy riêng cho mỗi người, cả khi hai người cùng chia tập sai hoặc phiếu còn đang làm. Cần cung cấp chung mọi ca của development/test để phát hiện trùng; file khác ngoài đầu vào không được kiểm tra.

## Xử lý điểm khác biệt

Đọc lại câu hỏi và nhánh parent/reply, đối chiếu rubric và ghi lý do cho lựa chọn cuối. Dùng phiếu nguồn để lưu một bản nhãn sau xem xét với mã người phụ trách, không ghi đè hai phiếu độc lập ban đầu. Giữ biên bản cùng hash hai phiếu và báo cáo. Sau đó chạy `annotate.py finalize` để kiểm tra toàn bộ nhãn trước khi chuẩn bị A/B. Công cụ chưa tự phân xử, chưa gộp thành nhãn chuẩn và chưa tự xuất một bộ nhãn “được hai người xác nhận”. Ghi chú của người gán nhãn ở hai file đầu vào; báo cáo JSON/HTML không sao chép ghi chú.

`agreement.json` không chứa câu hỏi hoặc nguyên văn nguồn/ghi chú, nhưng có ID và các ý do người gán nhãn nhập. HTML có văn bản nguồn. Giữ cả hai trong kho nội bộ phù hợp; hash giúp phát hiện nhầm file, không phải chữ ký xác thực.

## Kiểm chứng

54 kiểm thử Python của bộ evaluation đã đạt, trong đó 8 ca mới kiểm tra mẫu số, null, ma trận, cùng nhãn nhưng không hợp lệ, trùng tập, mã người chấm, thiếu/sai trường và chống ghi đè. Kiểm thử trình duyệt kiểm tra lọc, phân trang/parent, trạng thái rỗng, an toàn text, bàn phím, mobile/light/dark và không có mạng. Dữ liệu kiểm thử đều mô phỏng. Không có ngưỡng production pass, kappa, kiểm định thống kê hay accuracy được suy ra từ báo cáo này; đồng ý cao chưa chứng minh rubric hoặc kết luận đúng.

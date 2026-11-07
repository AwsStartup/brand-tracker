# Gán nhãn nguồn trước khi đánh giá A/B

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Phiếu này giúp người gán nhãn đọc câu hỏi và ngữ cảnh gốc, xác định nguồn có đủ trả lời hay không, mức liên quan của từng nội dung và các ý bắt buộc. Không nhúng câu trả lời, suy luận hay nhãn của AI trong HTML. Công cụ chạy offline, không gọi model, không sửa dữ liệu website.

## Tạo và dùng phiếu

Ngoài snapshot tổng hợp chủ đề bên dưới, đã hỗ trợ [snapshot nguồn từ trace truy hồi](retrieval-source-evaluation.vi.md). Workflow này tạo cùng `cases.draft.json`; phiếu ẩn score/likes và không đưa rank/rule/model choices vào nguồn người review. Dùng khi đánh giá bài ứng viên, seed và mẫu comment của một lượt nghiên cứu.

Trước tiên [xuất snapshot từ dashboard và nhập các file](../research/topic-evaluation-export.vi.md) để có `cases.draft.json` và `pairs.json`. Chỉ gửi file HTML nguồn cho người gán nhãn; giữ `pairs.json` riêng để tránh xem đáp án AI trước.

```powershell
python tools/research-evaluation/annotate.py prepare --cases artifacts/private/annotations-new/cases.draft.json --output-dir artifacts/private/source-form-new
```

Mở `artifacts/private/source-form-new/annotate.html` bằng trình duyệt. Điền mã người gán nhãn, chọn ca và đọc nguồn. Mỗi trang có tối đa 20 nội dung; lọc các mục chưa chấm hoặc có liên quan, bấm **Xem bình luận cha** để chuyển tới parent kể cả khi ở trang khác. Parent không có trong bộ dữ liệu được ghi là thiếu, không tự suy diễn.

Mức liên quan là nhãn phục vụ bộ đánh giá này, chưa phải thang đo đã được xác thực:

| Nhãn | Cách dùng |
|---|---|
| Chưa chấm | Giữ `null`, khác với không liên quan |
| 0 | Không liên quan câu hỏi hoặc nhiễu |
| 1 | Cùng chủ đề, hỗ trợ gián tiếp |
| 2 | Liên quan trực tiếp, hỗ trợ một phần |
| 3 | Dẫn chứng then chốt cho câu trả lời |

Đọc liên kết reply, phủ định, mỉa mai, teencode và đối tượng được nói tới. Phản chứng có thể là dẫn chứng then chốt. Like/score cao không tự làm nội dung đúng hoặc liên quan hơn. **Chưa đủ căn cứ trả lời** vẫn có thể đi cùng một số nội dung liên quan.

Nếu chọn đủ căn cứ, nhập từng ý nguồn hỗ trợ trên một dòng; phải có ít nhất một nội dung liên quan. Nếu chưa đủ, để danh sách ý bắt buộc rỗng và ghi lý do trong ghi chú. Không tự xóa các ý khi đổi lựa chọn; bước finalize sẽ báo trường hợp mâu thuẫn để người gán nhãn kiểm tra lại.

Nhóm ca giúp phân tích lỗi, ví dụ `startup-teencode`, `feedback-phủ-định`, `thiếu-parent`. Tập phát triển/kiểm thử phải tách theo hội thoại và nhóm sao chép. Công cụ giữ nguyên câu hỏi, context và group ID; không cho sửa chúng trong phiếu. Trước chia tập, người tổ chức cần chuẩn bị đầy đủ group ID cho các bản sao khác ID mà máy chưa phát hiện.

**Tải nhãn đang làm** xuất cả phần chưa hoàn tất để tiếp tục sau. **Nạp nhãn đã lưu** kiểm tra hash bản draft, danh sách ca và kiểu dữ liệu trước khi thay trạng thái. File không khớp bị từ chối và giữ nguyên công việc đang mở. Nạp file hợp lệ thay toàn bộ nhãn hiện tại, nên tải tiến độ trước nếu muốn giữ cả hai phiên bản. Không tự lưu vào trình duyệt; có nhắc khi rời trang với thay đổi chưa tải xuống. Khi đang lọc, các hàng vừa chấm vẫn giữ vị trí; bấm **Áp dụng bộ lọc** để lọc lại mà không bị nhảy hàng lúc thao tác.

## Kiểm tra và tạo bộ ca đã gán nhãn

```powershell
python tools/research-evaluation/annotate.py finalize --cases artifacts/private/annotations-new/cases.draft.json --labels artifacts/private/source-labels-lan.json --output-dir artifacts/private/labeled-new
```

Lệnh từ chối nhãn còn trống, sai kiểu/ngoài 0–3, thiếu ca/nội dung, ý trùng, thiếu ý cho câu có thể trả lời, không có bằng chứng liên quan, hoặc cùng hội thoại/nội dung xuất hiện ở hai tập. Kiểm tra tất cả ca trước khi ghi file, không ghi đè output cũ.

Kết quả gồm `cases.reviewed.json` và `annotation-audit.json` có mã người gán nhãn, ghi chú và hash draft/labels/output. `label_source=human:<mã>` là khai báo của người dùng; không phải chứng minh danh tính, tính độc lập, sự đồng thuận hay nhãn đúng. Không có AI tự gán hoặc phân xử nhãn ở đây. Có thể phát cùng phiếu cho hai người làm độc lập; đã có [báo cáo đối chiếu nhãn nguồn](source-agreement.vi.md) để tìm bất đồng, phần chưa chấm và lỗi chia tập. Quyết định phân xử vẫn cần người phụ trách và biên bản riêng.

```powershell
python tools/research-evaluation/paired.py prepare --cases artifacts/private/labeled-new/cases.reviewed.json --pairs artifacts/private/annotations-new/pairs.json --split all --review-source human --output-dir artifacts/private/ab-new
```

Tiếp tục [quy trình hai người chấm câu trả lời A/B](../research/paired-synthesis-evaluation.vi.md). Người gán nhãn nguồn và người chấm câu trả lời có nhiệm vụ khác nhau; không dùng nhãn AI hay kết quả A/B để chỉnh đáp án chuẩn cho đẹp điểm. CLI kiểm tra hash để phát hiện nhầm dữ liệu, không phải chữ ký chống giả mạo. Kiểm tra leakage cần cung cấp chung cả tập development/test; chạy riêng từng tập không phát hiện dữ liệu nằm trong file khác.

## Kiểm chứng và giới hạn

54 kiểm thử Python của bộ evaluation hiện tại và Playwright cho phiếu nguồn đã đạt local. Có kiểm tra vòng prepare → lưu/nạp → finalize → chuẩn bị A/B, dữ liệu thiếu/sai hash/sai kiểu, XSS, parent khác trang, bàn phím và mobile/light/dark. HTML có CSP chặn kết nối mạng; dữ liệu ngoài chỉ hiển thị bằng text.

Đây là công cụ hỗ trợ xây bộ nhãn thật. Các fixture kiểm thử vẫn là mô phỏng; chưa có kết quả đánh giá chất lượng model từ đợt triển khai này. Phiếu chứa dữ liệu nguồn trên máy; chỉ chia sẻ trong phạm vi được phép. Câu quá rộng hoặc thiếu nguồn nên giữ kết luận chưa đủ và ghi phạm vi còn thiếu, không ép chọn đáp án có ích.

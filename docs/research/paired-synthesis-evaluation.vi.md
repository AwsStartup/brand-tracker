# Đối chiếu chất lượng tổng hợp A/B

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Triển khai ngày 11/10/2026. Công cụ offline tại `tools/research-evaluation/paired.py` so sánh **đọc tập 2–5 kết quả nguồn** với **một bản tổng hợp chủ đề**. Nó chuẩn bị phiếu HTML có tab A/B cho hai người chấm, kiểm tra hợp đồng nhãn và xuất báo cáo JSON. Không gọi model, đọc SQL, crawl hoặc gửi nội dung qua mạng. Chưa tích hợp vào dashboard khách hàng.

## Chuẩn bị và mở phiếu

```powershell
python tools/research-evaluation/paired.py prepare --cases evaluation/research-quality/vi-paired-cases.json --pairs evaluation/research-quality/vi-paired-outputs.json --output-dir artifacts/paired-review-new --review-source synthetic
```

Mở `artifacts/paired-review-new/review.html` bằng trình duyệt. Các file được tạo:

- `review.html`: phiếu tự chứa dữ liệu, có ngữ cảnh gốc, hai tab, chấm từng khẳng định và độ phủ, chọn phương án hữu ích hơn. Sáng/tối theo hệ thống, mobile, phím trái/phải/Home/End ở tab. Nội dung nguồn dựng bằng text node.
- `packet.json`: tập dữ liệu A/B; không chứa ánh xạ baseline/synthesis và run ID. Giữ nhãn nguồn synthetic/recorded-output để tránh hiểu nhầm provenance.
- `review-a.json`, `review-b.json`: mẫu nhãn **đều null**, hai mã reviewer khác nhau. Không được coi mã khác nhau là bằng chứng đã có hai người độc lập chấm.
- `private-key.json`: ánh xạ A/B và hash đầu vào. Người điều phối giữ riêng file này, không gửi cho reviewer cùng packet.

Dùng hai bản độc lập của cùng HTML cho hai người đọc. Nhập mã người chấm, đọc bài/parent/comment trước khi đánh giá và **Tải phiếu JSON** trước khi đóng. Có thể **Nạp phiếu đã lưu** để tiếp tục; phiếu khác packet bị từ chối. Không có autosave, gửi máy chủ hoặc khôi phục nhãn khi đóng mà chưa tải. Không ghi đè file đã tồn tại; dùng thư mục đầu ra mới mỗi đợt.

Bản mẫu có **8 ca tự tạo**, gồm dòng tiền/teencode, phủ định trong reply, phản chứng ít like, nhầm thương hiệu, thiếu dữ liệu thị trường, nhu cầu tiềm ẩn/giả thuyết, mỉa mai và copy tạo đồng thuận giả. Cả source answers và synthesis đều do người phát triển dựng để kiểm thử, có câu cố ý sai; không phải output model hay dữ liệu khách. Hiện chưa có người độc lập gán nhãn pilot. File `pending-report.json` của lần smoke có 0 cặp được chấm đủ, mean delta null; không phải điểm 0 hoặc pass.

## Chuẩn dữ liệu thật

`cases` dùng hợp đồng của [quality.py](research-quality-evaluation.vi.md): `id`, `question`, `slice`, `label_source`, `split`, `group_ids`, `answerable`, `required_aspects`, `judgments`, kèm `context` chứa toàn bộ ID đã gán nhãn và text gốc. Giữ source namespace trong ID, bài/copy group, parent_id và metadata thời gian cần cho câu hỏi. Đánh giá toàn bộ splits trước lọc; cùng group/evidence/context parent không được rò giữa development/test. Công cụ không phát hiện copy chưa gán nhóm hoặc test đã bị người phát triển xem.

Mỗi phần tử `pairs`:

```json
{
  "id": "case-id",
  "provenance": "recorded-output",
  "source_answers": ["2–5 đối tượng ResearchAnswer đầy đủ, không phải chuỗi này"],
  "execution_status": "complete",
  "synthesis": "đối tượng ResearchAnswer có topicSynthesis.answerIds và fingerprint"
}
```

Ví dụ trên chỉ minh họa cấu trúc, không phải đầu vào chạy được. Xem `vi-paired-outputs.json` cho JSON hợp lệ. Source IDs phải khác nhau, không trùng canonical cache; `topicSynthesis.answerIds` phải đúng tập nguồn. Câu hỏi synthesis phải bằng câu hỏi case. Nếu tác vụ lỗi, giữ case với `execution_status=failed`, `synthesis=null`, không loại khỏi mẫu hoặc biến thành abstention. Đã có [xuất snapshot từ dashboard chủ đề](topic-evaluation-export.vi.md), kiểm tra owner và hiệu lực dependency tại thời điểm xuất. Công cụ import tạo draft nhãn null, không tự gán đáp án; giữ dữ liệu thật ở artifacts/kho nội bộ. Bản xuất chỉ có kết quả hoàn tất đã lưu nên không dùng riêng nó để đo tỷ lệ thất bại toàn hệ thống.

Baseline là **toàn bộ source answers**, không phải chọn kết quả tốt nhất sau khi xem synthesis. Chưa cung cấp ablation theo từng lượt hoặc kiểm định thống kê. A/B tráo vị trí ổn định theo salt/case; nhãn ẩn phương pháp nhưng độ dài/số phần có thể làm lộ loại phương án. Người chấm không thấy đáp án answerable/relevance grade; vẫn thấy required aspects để chấm độ phủ. Dữ liệu synthetic giữ nguyên nhãn, không đổi sang human-adjudicated khi chưa thực hiện.

## Quy tắc chấm

- `title`, `observation`, `inference` và `overview` được đưa vào phiếu để tránh bỏ sót khẳng định sai ở phần tóm tắt. Mỗi field là một đơn vị chấm, **không phải phép tách mệnh đề nguyên tử**; nếu một phần không được hỗ trợ, chấm Không và giữ chú thích ngoài phiếu nếu cần. Lời giải thích abstention vẫn được đọc/chấm, không mặc định đúng vì `status=insufficient`.
- Hypothesis hiển thị nhưng không nhận nhãn factual support. Bước kiểm chứng và data gaps giữ cho reviewer đọc. Kiểm tra riêng sự không chắc chắn để phát hiện giả thuyết được diễn đạt như sự thật.
- `Có`: reviewer xác nhận nội dung được nguồn hỗ trợ, đúng người/đối tượng/phủ định/phạm vi. `Không`: đã kiểm tra và không đạt. `Chưa chấm`: null. Có quote không có nghĩa claim đúng. Nếu thiếu original context hoặc quote không khớp nguyên văn, scorer không nhận nhãn support=true cho fact/inference.
- Mỗi phương án có nhãn theo từng required aspect và bốn check: đúng câu hỏi/đối tượng, giữ phản chứng, không đồng thuận giả từ copy/react/reply, giữ giới hạn. Nguồn không có phản chứng không bắt buộc AI bịa phản chứng; reviewer cần kiểm tra liệu đã bỏ qua phản chứng quan trọng hay chưa.
- Hai người chỉ chấm độc lập trước khi xem nhãn nhau. Bất đồng được báo, không majority vote từ hai người và không tự phân xử bằng model. Phân xử sau đó cần một biên bản riêng; scorer hiện giữ bất đồng là unknown.

## Xuất báo cáo

```powershell
python tools/research-evaluation/paired.py score --packet artifacts/paired-review-new/packet.json --key artifacts/paired-review-new/private-key.json --review-a artifacts/paired-review-new/review-a.json --review-b artifacts/paired-review-new/review-b.json --output artifacts/paired-review-new/report.json
```

Thay hai đường dẫn review bằng phiếu đã tải của hai reviewer. Dùng `--review-source human` khi **chuẩn bị phiếu cho người thật**, không coi flag này là xác minh danh tính hoặc độc lập.

Báo cáo có từng case/slice, completion, abstention sai, trả lời khi thiếu dữ liệu, số claim đã chấm/được hỗ trợ, review coverage, độ phủ và bốn checks. Chỉ nhãn hai người cùng chấm giống nhau mới được tính; null/bất đồng giữ unknown. Claim support luôn đọc cùng review coverage. Aspect delta là synthesis trừ baseline, chỉ tính trên case có tất cả aspects được cả hai người chấm thống nhất ở cả hai phương án; ca không có required aspect không vào mẫu số. Preference cần hai người đồng ý và hai phương án đều chạy xong; các trường hợp còn lại là pending.

Hash input/packet/key/reviews giúp tái lập và phát hiện chọn nhầm file, không chứng minh nội dung hay nhãn đúng. Report không sao chép question/raw text; packet và HTML có chứa dữ liệu gốc. Không xuất recall/nDCG vì citation không phải ranking truy hồi. Không tự đặt ngưỡng production pass, không tuyên bố thắng từ 8 ca synthetic. So sánh support rate giữa baseline dài và synthesis ngắn còn chịu cách chia field, cần đọc theo ca thay vì dùng một điểm tổng.

## Kiểm chứng và bước tiếp

35 kiểm thử Python (13 mới) và Playwright kiểm tra export/import, mismatch, XSS text, keyboard, mobile/light/dark, không có request HTTP. CI có prepare/score bằng nhãn trống để kiểm tra hợp đồng; GitHub runner hiện vẫn có blocker billing đã ghi trong tài liệu CI.

Đã bổ sung xuất snapshot theo owner, import offline, [phiếu gán nhãn chỉ từ nguồn](../operations/source-annotation.vi.md) và [báo cáo đối chiếu hai người gán nhãn](../operations/source-agreement.vi.md), cùng 54 kiểm thử Python hiện tại. Tiếp theo: hai người gán nhãn trên ca thực tế, ghi bất đồng, phân tích lỗi theo slice rồi mới đổi prompt/layer. Công việc độc lập có thể tiếp tục là preview/cấu hình lịch theo dõi chủ đề, nhưng chưa tự chạy lịch, AI hoặc gửi email khi chưa opt-in và chưa reserve budget.

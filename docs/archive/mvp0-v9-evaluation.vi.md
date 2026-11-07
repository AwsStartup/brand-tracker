# MVP 0 — đánh giá v8/v9 ngày 04/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

**Kết luận: tiến bộ rõ ở nhãn hội thoại và hỗ trợ bài dài; chưa nghiệm thu toàn bộ chất lượng MVP 0.** Demo qua kiểm tra nhãn/count 7/7, mẫu mới qua 7/8 tiêu chí nhãn + loại claim. Còn lỗi phân loại, thiếu claim và sai selfReported. Chưa triển khai MVP 1 hoặc MVP 2.

## Thay đổi đã chạy

- Tách yêu cầu tính năng (`Request`) khỏi cách khắc phục đã có (`Workaround`). Request được ánh xạ vào `ReportsProblem` và có claim Need; API/schema SQL hiện tại không đổi taxonomy công khai.
- Tách chỉ dẫn thao túng phân tích (`MetaInstruction`) và lời mời thảo luận chung (`GeneralDiscussion`) khỏi câu hỏi chẩn đoán. Hai loại này không tạo card. Đây là phân loại bằng model, không phải bộ lọc keyword và chưa đảm bảo loại được mọi trường hợp.
- Giới hạn claim theo hành vi chính trong schema và kiểm tra lại trên server: Request cho Need/Impact/Entity; Workaround cho Solution/Impact/Entity; Report cho Impact/Entity; Agreement/Denial/Question không trích claim trong bản này. Một câu có nhiều hành vi có thể mất claim phụ; giới hạn này không phải chứng minh claim còn lại đúng về ngữ nghĩa.
- Bỏ chặn anchor trên 700 ký tự. Model đọc toàn bộ anchor trong ngân sách và chọn một đoạn nguồn tối đa 650 ký tự làm tiêu đề thẻ. Bằng chứng giữ đủ title/body của anchor thành các đoạn tối đa 2.000 ký tự; không bỏ phần cuối. Claim vẫn là nguyên văn nguồn, không tự tạo mô tả hay dịch.
- Context ghi rõ `AnchorTruncated`. Nếu anchor bị cắt bởi ngân sách ngữ cảnh, không gửi AI và chuyển review; cắt ở biên UTF-16 an toàn. Không báo đã phân tích đủ một phần bị cắt.
- API thêm `textMode=source-excerpt`; UI nhắc đọc bằng chứng đầy đủ. Không có migration SQL mới, không đổi model/key. Tối đa vẫn 2 extraction + 1 embedding requests/unit.
- CLI đánh giá thêm allowedClaimKinds để phát hiện claim thừa. Lượt đánh giá chưa hoàn tất không có macro-F1 tổng hợp; tránh diễn giải lỗi mạng thành chất lượng model.

## Phạm vi bài dài

Budget mặc định `MaxContextChars=12000` gồm anchor và background. Tối đa 256 đoạn dùng làm input phân loại; evidence đầy đủ của anchor tối đa 7 đoạn, mỗi đoạn tối đa 2.000 ký tự. Phần còn lại trong giới hạn 8 evidence dành cho parent. Vượt giới hạn thì review, không âm thầm cắt. Mỗi anchor vẫn chỉ có **một hành vi/vấn đề chính**, không cam kết tìm đủ mọi vấn đề trong một bài dài. Industry/audience/job vẫn để null.

## Kết quả và tính độc lập của mẫu

Giữ nguyên `gpt-4o-mini`, không chọn lượt may mắn. Bộ development-v2 có 23 ca: 15 ca phát triển trước đó cộng 8 ca từng là holdout v1; vì đã xem lỗi và dùng để sửa, 8 ca này không còn được gọi là holdout. Các mẫu và nhãn do trợ lý soạn, chưa có nhiều người gán nhãn độc lập.

| Pipeline / bộ mẫu | Kết quả toàn bộ tiêu chí | Ghi chú |
| --- | ---: | --- |
| v8 / development-v2 | 20/23 | Sai chỉ dẫn thao túng, câu hỏi xin log, lời mời thảo luận |
| v8 / holdout-v2 mới | 7/8 | Chỉ dẫn thao túng tiếng Việt bị coi là Need |
| v9 / development-v2 | 21/23 | Ghép 4 ca hoàn tất trước lỗi mạng và 19 ca chạy tiếp; sai chỉ dẫn thao túng và workaround có phí |
| v9 / holdout-v3 mới, đóng băng prompt trước chạy | 7/8 | Nhãn đúng 8/8; một workaround thiếu Impact chi phí |
| v9 / demo qua API/Hangfire/SQL | 7/7 nhãn/count | Chưa kiểm tra toàn bộ selfReported/claim/category/sentiment |

Không so sánh trực tiếp tỷ lệ giữa hai holdout khác nhau. Không diễn giải 8/8 nhãn trên 8 ca thành độ chính xác sản phẩm. Bộ v3 gồm VI/EN, yêu cầu mới, giải pháp có phí, câu hỏi chẩn đoán, thảo luận chung, hai chỉ dẫn thao túng, phản bác và một bài dài có vấn đề ở cuối.

Lỗi đã review thêm: câu “Chúng tôi mua thêm dung lượng…” bị `selfReported=false`; trong demo, “Every Monday I wait…” có selfReported=null, câu phản bác về trải nghiệm bản thân bị false. Các lỗi này **không nằm trong điểm tự động hiện tại**, nên không tuyên bố các ca PASS đều đã đúng hoàn toàn. Việc loại claim theo loại hành vi cũng giảm recall của câu đa ý và cần đánh giá riêng.

## Báo cáo có thể kiểm tra lại

Các file JSON trong `artifacts/evaluation/` giữ output, dataset hash, model, token và lỗi:

- `staged-v8-development.json`: 41 calls, đủ 23 ca.
- `staged-v8-holdout.json`: 15 calls, đủ 8 ca.
- `staged-v9-development.json`: dừng do AiTransportFailure ở ca thứ 5; chỉ 4 ca hoàn tất. Đây là báo cáo trước khi sửa cách hiển thị macro-F1 cho run chưa đủ ca; không dùng điểm tổng hợp của file này.
- `staged-v9-development-remaining.json`: 19 ca còn lại, 17 đạt, 32 calls. Không gọi lại bốn ca đã hoàn tất. Lỗi mạng trước đó có thể đã tính phí, usage tổng của lượt bị lỗi chưa đầy đủ.
- `staged-v9-holdout-v3.json`: 13 calls, 10063 input / 199 output extraction tokens, 7/8 qua đầy đủ tiêu chí; macro-F1 nhãn 1.0 trên mẫu nhỏ này.

Run API `68bf18e9-037c-41ff-a6cb-c563b35eb200`: Complete, 12 extraction calls, 5 embedding calls, 8322 input / 182 output extraction tokens, usage đầy đủ. `review-demo-analysis.ps1` trả 7/7; `HumanSemanticReview=StillRequired`. Không sửa tiêu chí demo để làm xanh kết quả.

92 tests đạt, không skip, gồm SQL integration. Test mới xác nhận anchor dài giữ đủ phần cuối, model chọn được đoạn cuối, cắt context không làm hỏng surrogate pair, loại claim ngoài schema, phân biệt request và dừng sớm cho thảo luận/chỉ dẫn. Test hủy, usage từng request, lỗi provider và lifecycle tiếp tục đạt.

## Lệnh đánh giá

Từ thư mục gốc, kiểm tra dataset không gọi AI:

```powershell
dotnet run --project backend/tools/TopProblem.Evaluation -c Debug -- --mode staged
```

Chạy live development (tối đa 46 extraction calls, không crawl/embedding/ghi SQL):

```powershell
dotnet run --project backend/tools/TopProblem.Evaluation -c Debug -- --mode staged --live --max-calls 46
```

Mẫu mới v3, tối đa 16 calls:

```powershell
dotnet run --project backend/tools/TopProblem.Evaluation -c Debug -- --mode staged --live --dataset evaluation/conversation-it-holdout-v3.json --max-calls 16
```

Chỉ chạy lại sau thay đổi có ý nghĩa; mọi mẫu đã dùng để sửa prompt phải được chuyển vai trò thành development. Điểm hiện tại kiểm tra nhãn, loại claim bắt buộc/cho phép, số liệu và evidence hợp lệ; chưa là điểm factuality hoặc nghiệm thu độc lập.

## Việc còn lại trước MVP 1

Cần đánh giá và sửa selfReported, claim thiếu/thừa ở mức từng đoạn, câu đa hành vi và hai ca phát triển còn sai. Chốt tập gán nhãn được người review xác nhận, đánh giá riêng precision/recall và coverage bài dài. Nếu so sánh model hoặc thêm bước kiểm chứng, giữ cùng tập và ghi chi phí; không tự tăng corpus khi chất lượng chưa chốt.

Cơ sở nghiên cứu, cách áp dụng và các thử nghiệm v3–v7 nằm trong [báo cáo paper trước đó](../research/research-extraction-optimization.vi.md). V9 vẫn là thích nghi phân loại hành vi + evidence trích xuất, không phải triển khai đầy đủ CoVe/FActScore hay tái lập kết quả paper.

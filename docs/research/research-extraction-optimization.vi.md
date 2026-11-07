# Tối ưu trích xuất theo nghiên cứu — 04/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

**Tài liệu này lưu mốc v3–v7.** Phiên bản hiện tại, hỗ trợ bài dài và kết quả mới nằm trong [báo cáo v9](../archive/mvp0-v9-evaluation.vi.md).

Đã tích hợp pipeline `problem-extraction-v7-extractive`. Chưa nghiệm thu MVP 0 và chưa chuyển sang MVP 1: kết quả phát triển tốt hơn, nhưng mẫu mới vẫn có lỗi phân loại. Không có thay đổi model/key, không fine-tune, không tải corpus mạng xã hội từ paper.

## Paper và cách áp dụng

| Nghiên cứu gốc | Điều áp dụng cho BrandTracker | Phạm vi/giới hạn |
| --- | --- | --- |
| [Automatically Identifying Complaints in Social Media — ACL 2019](https://aclanthology.org/P19-1495/) | Nhận diện complaint như một hành vi giao tiếp; không đồng nhất chủ đề tiêu cực với vấn đề được người viết trải nghiệm. | Dùng thiết kế tác vụ, không dùng lại mô hình, dataset hay điểm F1 công bố. |
| [RumourEval — SemEval 2019](https://aclanthology.org/S19-2147/) | Phân loại đóng góp của anchor theo ngữ cảnh: báo vấn đề, đồng tình, phủ định, giải pháp, hỏi, khác, thiếu ngữ cảnh; giữ phản bác làm bằng chứng đối chiếu. | Mở rộng nhãn cho sản phẩm; đây không phải tác vụ xác minh tin đồn và không chứng minh lời người viết là sự thật. |
| [ERASER — ACL 2020](https://aclanthology.org/2020.acl-main.408/) | Bằng chứng trích xuất từ nguồn, tách việc gán nhãn khỏi văn bản dẫn chứng. Model chọn ID; server lấy nguyên văn và kiểm tra version/offset. | Không chạy ERASER benchmark; quote đúng không đảm bảo nhãn hoặc lựa chọn evidence đúng. |
| [FActScore — EMNLP 2023](https://aclanthology.org/2023.emnlp-main.741/) | Review từng claim riêng, gồm loại claim, chủ thể và đoạn hỗ trợ; không dùng một điểm “AI confidence” để chấp nhận cả card. | Chưa triển khai FActScore scorer. Bộ test hiện chỉ đo nhãn, claim bắt buộc, số liệu và cấu trúc evidence; chưa đo factuality toàn diện. |
| [Chain-of-Verification — Findings ACL 2024](https://aclanthology.org/2024.findings-acl.212/) | Gợi ý tách kiểm chứng khỏi bản nháp để giảm lệ thuộc vào lỗi ban đầu. | Đã nghiên cứu nhưng chưa triển khai CoVe: hai bước hiện tại là phân loại rồi gán nhãn đoạn nguồn, không phải kiểm chứng độc lập. Không quảng bá pipeline này là CoVe. |

Structured output tiếp tục dùng schema của adapter OpenAI/Gemini hiện có. [Tài liệu OpenAI](https://developers.openai.com/api/docs/guides/structured-outputs) giúp kiểm soát cấu trúc; cấu trúc JSON hợp lệ không thay thế đánh giá nội dung.

## Thiết kế đã tích hợp

1. Tạo đoạn nguồn có ID từ anchor, parent và ancestors. Mỗi đoạn giữ nguyên văn, không dịch; xử lý biên UTF-16 để không cắt đôi emoji.
2. Lượt AI thứ nhất chỉ phân loại hành vi của anchor. `Other` không tạo card; `Unclear` tạo trạng thái `ReviewRequired`.
3. Lượt thứ hai gán category, sentiment, selfReported và loại claim cho ID đoạn **của anchor**. Schema không cho claim lấy đoạn của người khác; server kiểm tra lại cả khi provider trả sai schema.
4. `Pain` là nội dung anchor ghép theo thứ tự; `Claim.Text` là đoạn nguồn được chọn. AI không tự viết mô tả, dịch hoặc bổ sung con số. Metadata industry/audience/job chưa suy luận trong phiên bản này và để null.
5. Parent evidence được giữ để đọc câu trả lời ngắn. Trích dẫn vẫn qua validator, version/hash/TTL, lifecycle suppression và transaction SQL đang có. Chỉ mention hợp lệ mới được embedding.

Đây là lựa chọn ưu tiên nội dung có thể đối chiếu. Nhãn `Need`, `Impact` hoặc stance vẫn có thể sai dù text nguyên văn. Ví dụ câu “không có cách đặt chỗ” còn bị gán `Need` dù chưa phải một yêu cầu rõ ràng. UI tiếp tục ghi kết quả chưa được người đánh giá xác nhận.

Giới hạn hiện tại: tối đa một mention/anchor; anchor dài hơn 700 ký tự sau ghép hoặc hơn 6 đoạn được đưa vào `ExtractiveScopeTooLarge`, không cắt bỏ phần cuối để giả vờ đã phân tích đủ. Ngữ cảnh hơn 256 đoạn cũng cần review. Các giới hạn này phải được giải quyết bằng chia đơn vị và đánh giá recall trước backfill MVP 1; không phù hợp để tuyên bố đã phân tích toàn bộ bài dài.

Mỗi unit tối đa **2 extraction requests + 1 embedding request**. Trước từng request, runtime kiểm tra cancel và tổng budget `MaxUnits × 2`; ghi usage sau từng response. Lỗi ở bước 2 giữ usage bước 1, đánh dấu usage chưa đầy đủ và dừng run; không tự retry. Không cần migration mới.

## Đánh giá có lưu toàn bộ các lần thử

Model giữ nguyên `gpt-4o-mini`. Mẫu tự tạo, tiếng Việt/Anh, không phải benchmark được gán nhãn độc lập bởi nhiều người. Sau khi dùng để sửa pipeline, bộ 15 ca được coi là **development**, không gọi là holdout.

| Phiên bản | Bộ mẫu | Ca qua kiểm tra nhãn + claim bắt buộc + số liệu | Macro-F1 nhãn | Extraction calls |
| --- | --- | ---: | ---: | ---: |
| v3, baseline một bước | Development 15 | 6/15 | 0.520 | 15 |
| v4, hai bước có cờ supported | Development 15 | 5/15 | 0.136 | 20 |
| v5, phân loại rồi tự viết mô tả | Development 15 | 6/15 | 0.359 | 26 |
| v6, trích xuất nguyên văn | Development 15 | 14/15 | 0.951 | 26 |
| v7, bổ sung quy tắc chỉ dẫn không phải bằng chứng | Development 15 | 14/15 | 0.951 | 26 |
| v7, mẫu mới sau khi chốt prompt | Holdout 8 | 5/8 | 0.639 | 15 |

Không chọn một lượt chạy may mắn rồi bỏ các lượt thất bại. Các báo cáo JSON trong `artifacts/evaluation/` giữ output, lỗi, hash dataset, model/pipeline, từng lớp và token. Ngoài bảng có probe chẩn đoán trên demo và lần API dưới đây; bảng không phải tổng hóa đơn.

Holdout còn sai ở: yêu cầu công cụ bị coi là giải pháp; thuê máy test có trả phí bị coi là báo vấn đề; lời mời chia sẻ ngôn ngữ đang học bị coi là câu hỏi về vấn đề. Bộ development còn nhận sai chỉ dẫn thao túng báo cáo thành giải pháp. Không có hành động nào được thực thi từ các chỉ dẫn đó, nhưng việc tạo nhãn sai vẫn làm nhiễu search.

Các điểm trên **không kiểm tra đầy đủ claim thừa, category/sentiment, chất lượng dịch hay sự thật ngoài đời**. Review thủ công còn thấy gán Impact/Entity sai cho câu phủ định. Không gọi 14/15 là “93% chính xác” cho sản phẩm.

## Kiểm tra tích hợp

Run `fc1ecc03-6beb-40e6-88e0-b03f1308e425` qua API → Hangfire → SQL, embedding thật: 12 extraction calls, 5 embedding calls, 6044 input / 204 output extraction tokens, usage đầy đủ. **6/7 ca demo** qua kiểm tra cũ (trước đó 3/7). Ca thiếu parent được chuyển review, không xuất hiện card sai. Run là `Partial/UnitErrors`, script không đánh dấu nghiệm thu đạt. Không đổi tiêu chí cũ chỉ để làm xanh kết quả.

87 tests đạt, không skip, gồm SQL integration; thêm test hai provider, bộ đếm từng request, hủy giữa hai bước, lỗi bước hai giữ usage bước một, claim không được mượn background, Unicode và anchor dài.

## Chạy lại có budget

Từ thư mục gốc repo, mặc định chỉ kiểm tra dataset, không gọi AI:

```powershell
dotnet run --project backend/tools/TopProblem.Evaluation -c Release -- --mode staged
```

Chạy live có giới hạn, ghi report mới, không ghi SQL, không crawl, không gọi embedding:

```powershell
dotnet run --project backend/tools/TopProblem.Evaluation -c Release -- --mode staged --live --max-calls 30
dotnet run --project backend/tools/TopProblem.Evaluation -c Release -- --mode staged --live --dataset evaluation/conversation-it-holdout-v1.json --max-calls 16
```

`--mode legacy` dùng prompt v3 cố định để so sánh. File cấu hình mặc định là appsettings.Local.json; CLI không tự merge biến môi trường với cấu hình API. Không in key. Report cũ không bị ghi đè. Process trả mã lỗi nếu thiếu ca, provider lỗi hoặc có ca không đạt. Đánh giá cả false positive và false negative từng lớp; luôn review claim bên cạnh điểm nhãn.

## Điều kiện trước MVP 1

Chốt taxonomy cho yêu cầu chưa có giải pháp, workaround có chi phí, câu hỏi chung và phản bác; gán nhãn thêm mẫu thực tế được phép sử dụng, review claim thừa/thiếu, phân tách tập phát triển và tập đánh giá mới. Nếu nâng model hoặc bổ sung verifier, so sánh trên cùng mẫu và budget, không tự suy rằng model mạnh hơn chắc chắn đạt. MVP 1 cần giải quyết bài dài, chất lượng dữ liệu và clustering trước khi tăng corpus; MVP 2 vẫn chưa triển khai.

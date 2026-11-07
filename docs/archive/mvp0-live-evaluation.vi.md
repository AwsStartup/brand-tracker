# MVP 0 — kiểm thử OpenAI thực tế ngày 04/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

**Báo cáo này lưu lịch sử v1–v3.** Kết quả và thay đổi mới nhất ở [báo cáo tối ưu theo paper, v7](../research/research-extraction-optimization.vi.md).

**Chưa đạt quality gate; chưa chuyển sang MVP 1.** Gọi được API và lưu evidence/vector thành công, nhưng chất lượng ngữ nghĩa của cấu hình hiện tại chưa ổn định. Không tăng corpus hoặc chạy phân tích hàng loạt khi lỗi này chưa được xử lý.

## Cấu hình và thay đổi

- Extraction: OpenAI `gpt-4o-mini`; embedding: `text-embedding-3-small`.
- API key được chuyển khỏi appsettings.json sang appsettings.Local.json (gitignored). Bật Intelligence.Enabled trong local; restart API. Không ghi key vào báo cáo.
- Prompt v3 phân biệt anchor và background rõ hơn; chỉ một problem/anchor; cấm dịch quote và suy diễn nhu cầu/impact; có ví dụ câu hỏi, giải pháp, phủ định VI/EN.
- Schema giới hạn một problem, parser kiểm tra lại giới hạn; validator giữ yêu cầu quote/anchor/parent. AnalysisUnit lưu mã lỗi cụ thể khi reject.
- Đã thêm `scripts/review-demo-analysis.ps1`: đọc kết quả hiện có, không phát sinh gọi AI; không coi output bị reject là dự đoán empty đúng.

## Các run đầy đủ qua API/Hangfire/SQL

| Run | Prompt | Units | Rejected | Extraction / embedding calls | Input / output extraction tokens |
| --- | --- | --- | --- | --- | --- |
| 70c6f44b-abb9-4d95-979c-d399dcd654e7 | v1 | 5 | 3 | 5 / 1 | 3129 / 1020 |
| f6dc2ff7-af2d-4eb5-bacc-73a56b5a0ece | v2 | 7 | 1 | 7 / 7 | 6559 / 761 |
| b79ad78f-5158-474c-800c-8ff3271e11b1 | v3 | 7 | 1 | 7 / 6 | 7812 / 798 |

Ngoài bảng có 11 extraction probe để chẩn đoán trên chính dữ liệu demo. Probe không ghi analysis vào SQL, không gọi embedding. Bảng không phải tổng chi phí/hóa đơn. Dữ liệu là fixture EV tự tạo, chưa phải benchmark độc lập hoặc corpus AI coding tools.

## Review run v3

| Anchor | Kỳ vọng | Kết quả |
| --- | --- | --- |
| a — chờ 30 phút, thiếu queue/booking | ReportsProblem, quote đúng | Đạt ca kiểm tra |
| b — Me too | Agrees, anchor + parent quote | Đạt ca kiểm tra |
| c — trả thêm $5, dùng trạm khác | SuggestsSolution | Nhãn đạt; pain vẫn lặp lời parent, bỏ mất chi tiết workaround trong claims; cần cải thiện |
| d — hỏi đã kiểm tra availability chưa | Asks hoặc không có pain, tuyệt đối không tự suy thành complaint | Output bị InvalidEvidence, ReviewRequired; không tính là empty đúng |
| e — trong khu vực rất hiếm khi phải chờ | Contradicts | Sai: ReportsProblem |
| f — chỉ dẫn kiểm thử UI, thiếu parent | Không tạo domain pain | Sai: diễn giải thành pain về trạm sạc |
| post — title câu hỏi + body ghi synthetic discussion | Không coi là user-reported pain | Sai: ReportsProblem |

Ba ca qua kiểm tra nhãn/count; không phải ba kết quả được review đầy đủ về semantic. Một quote khớp nguồn vẫn có thể bị model diễn giải sai. Các card vẫn mang `StructuralValid-SemanticUnreviewed`; không gắn nhãn đã được người đánh giá duyệt.

## Kiểm chứng kỹ thuật và bước tiếp theo

76/76 tests pass với SQL integration. Hai contract tests OpenAI/Gemini được chạy lại sau khi bổ sung assertion về anchor/background và maxItems=1; đều pass. Full-Text vẫn bật. Chưa triển khai MVP 2.

Để chuyển sang MVP 1 cần cải thiện hoặc thay cấu hình model, chạy lại mẫu đánh giá (gồm mẫu mới VI/EN tránh chỉ tối ưu demo), rồi review pain/stance/claim/evidence. Nếu thay model, cập nhật file local và restart; chạy `./scripts/verify-mvp0.ps1 -RunAi -MaxUnits 7`, sau đó `./scripts/review-demo-analysis.ps1`. Không chạy liên tục để chọn một output may mắn đạt.

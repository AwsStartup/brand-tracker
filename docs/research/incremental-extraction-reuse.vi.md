# Tái sử dụng trích xuất theo comment và chuỗi cha — OPT-06, bước 2

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Triển khai ngày 09/10/2026. Áp dụng cho **Phân tích hội thoại / Vấn đề và bằng chứng** (`ThreadIntelligence`). Không đồng nghĩa đã cache được kết luận tổng hợp toàn bài trong **Tổng hợp bài này**.

## Hành vi

- Kết quả trích xuất đã vượt qua kiểm tra cấu trúc/trích dẫn được lưu trong `ExtractionCache`, kèm vector và danh sách nội dung phụ thuộc trong `ExtractionCacheDependency`.
- Khóa cache gồm hash ngữ cảnh thực tế, provider, model, phiên bản pipeline/prompt/cấu hình, không gian embedding và phiên bản cache. Ngữ cảnh gồm anchor, chuỗi cha và bài gốc; chưa gồm các reply con. Tín hiệu tương tác không nằm trong đầu vào trích xuất text nên like/react thay đổi không làm mất cache này.
- Chỉ cache đơn vị **đủ ngữ cảnh**, không có kết quả cần xem lại, không có lỗi kiểm chứng hoặc embedding. Kết quả rỗng hợp lệ cũng được lưu để tránh gọi lại AI cho nội dung đã đọc mà chưa tìm được vấn đề. Không diễn giải kết quả rỗng thành “comment vô giá trị”.
- Mỗi lần dùng lại đều đọc lại nguồn từ SQL, kiểm tra còn khả dụng, đúng phạm vi bài/nguồn, fingerprint còn khớp; giải mã và kiểm tra lại trích dẫn, vector. Không tin bản đồ ngữ cảnh cũ giữ trong bộ nhớ. Cache hỏng chuyển sang phân tích mới trong ngân sách của lượt người dùng đã yêu cầu; kết quả mới hợp lệ thay cache hỏng.
- Cache và mentions/vector được công bố trong cùng giao dịch serializable, sau kiểm tra lại trạng thái run, hủy và thread hash. Nội dung bị sửa/xóa trong lúc provider chạy không được ghi cache rồi hồi sinh bằng chứng.

## Khi dữ liệu thay đổi

| Thay đổi | Cache trích xuất | Kết luận toàn bài |
|---|---|---|
| Thêm reply | Giữ đơn vị cũ có ngữ cảnh còn khớp; reply mới chưa có cache | Vô hiệu hóa để xem xét phản chứng mới |
| Sửa comment cha | Bỏ cache của comment đó và các đơn vị có phụ thuộc vào nó; giữ nhánh khác | Vô hiệu hóa |
| Sửa bài gốc | Bỏ các cache phụ thuộc bài | Vô hiệu hóa |
| Đổi like/react | Giữ kết quả text; lựa chọn comment ở lượt sau có thể đổi | Vẫn theo lifecycle observation hiện có |
| Đổi model/prompt/revision hoặc không gian embedding | Khóa mới, không dùng cache cấu hình cũ | Theo phiên bản luồng hiện có |
| Suppression/xóa bởi nguồn hoặc hết hạn khi TTL được bật rõ ràng | Loại cache chứa nội dung phụ thuộc trong giao dịch cập nhật nguồn | Vô hiệu hóa |

Chính sách mặc định **không tự xóa nội dung, không tự xóa lịch sử tương tác** giữ nguyên. Việc xóa ở đây là dữ liệu suy ra không còn hợp lệ, hoặc thực thi thao tác xóa chủ động/nguồn đã xóa. Nội dung nguồn không bị xóa vì không được chọn phân tích.

## Tiến độ và chi phí

- `AnalysisRun.Reused` đếm số đơn vị đã dùng lại. `Processed` gồm cả đơn vị mới và đơn vị dùng lại; `ProviderCalls`, `EmbeddingCalls`, input/output tokens chỉ ghi cuộc gọi thực tế của lượt hiện tại.
- Giao diện có chỉ số **Tái sử dụng** và giải thích cache không gọi lại AI/embedding cho các đơn vị đó. Không tự tạo lượt phân tích khi mở trang hoặc khi crawler nhận reply mới.
- `MaxUnits` vẫn giới hạn **tổng số đơn vị được chọn**, không chỉ số cache miss. Không mở rộng ngầm tới toàn bộ bài hoặc tăng trần `2 × MaxUnits` lượt provider. Người dùng cần chọn đủ ngân sách nếu bài có nhiều nhánh chưa nằm trong mẫu.
- Receipt/idempotency, hủy và cơ chế không tự gọi lại một request bị ngắt vẫn giữ nguyên. Cache chỉ tái sử dụng kết quả đã commit; chưa gộp những request AI đang chạy đồng thời ở các run khác nhau.

## Triển khai và kiểm chứng

- Migration `20261009085252_ExtractionReuse`: thêm hai bảng cache/dependency và cột `AnalysisRuns.Reused`, mặc định 0. Không thay đổi hoặc xóa bảng nội dung nguồn.
- Đã sao lưu `COPY_ONLY WITH CHECKSUM`, kiểm tra `RESTORE VERIFYONLY WITH CHECKSUM` trước áp dụng. Biên bản local: `artifacts/extraction-reuse-backup.json`.
- Build không warning/error. **429/429 test .NET/SQL đạt**, không skip; kết quả `artifacts/extraction-reuse-final`. Nhóm trọng tâm trước đó 47/47 đạt.
- Test kiểm tra thêm reply chỉ phát sinh một lượt extraction/embedding mới, dùng lại qua DbContext mới; sửa cha chỉ bỏ cache phụ thuộc; đổi model; like không đổi text; suppression/expiry; nguồn bị sửa trực tiếp ngoài store; kết quả rỗng; dữ liệu cache hỏng và tự sửa sau phân tích mới; thiếu cha; lỗi embedding; race trong provider; hủy run.
- Các test dùng model giả, không gọi AI trả phí. Đây là kiểm chứng tính đúng của cache và ngân sách, không chứng minh chất lượng diễn giải của model thực.
- GitNexus impact đã chạy trước sửa: `RunAsync` HIGH (16 caller/1 luồng), `UpsertAsync` HIGH (10 caller/4 luồng); `AnalysisRun` và UI `loadIntelligence` CRITICAL do dùng chung. Helper mới chưa có trong index, được rà soát bằng test. Không có thay đổi code model trích xuất hoặc policy auth.

## Phần chưa hoàn tất

- Cache bắt đầu được tạo từ các lượt trích xuất thành công sau bản này; chưa chuyển đổi mọi kết quả legacy đã lưu thành cache. Lượt đầu chưa có cache vẫn có thể gọi AI như trước.
- Đây là cache extraction theo anchor/ngữ cảnh, **chưa phải MicroClaim/ThreadFinding semantic cache theo nhánh**. Chưa đưa cache này vào prompt của `ResearchAnswers` như một nguồn sự thật; tổng hợp cuối vẫn đọc bằng chứng gốc và đối chiếu phản chứng.
- Khi reply mới xuất hiện, toàn bộ snapshot trình bày analysis cũ vẫn bị obsolete; lượt phân tích mới dựng snapshot từ cache còn hợp lệ và phần mới. Chưa hiển thị ngay toàn bộ kết quả hợp lệ của các run cũ trong khi chờ cập nhật.
- Chưa backfill tự động, chưa phân tích nền trả phí, chưa hiệu chỉnh chất lượng với bộ nhãn người đánh giá, chưa có ngưỡng hoặc thang đo “đúng/sai” mới. Các revision model cũ có thể còn chiếm dung lượng cache; chưa có quota/eviction theo dung lượng.

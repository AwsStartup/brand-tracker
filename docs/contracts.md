# Shared contracts v1 — điểm bắt đầu cho member

Implementations: Domain/Contracts.cs, Application/Contracts.cs, IngestionContract.cs.
JSON schema: `schemas/ingestion-envelope.v1.schema.json`. Example: `fixtures/synthetic/valid-envelope.json`.

## SE: persistence/API/UI

1. Tiếp tục #6 với BrandTrackerDbContext. Migrations nền đã có jobs/job_receipts và DataProtectionKeys.
   Không tạo DbContext/schema thứ hai cho các bảng này. Chưa có bảng tenant/target/document.
2. #7 cung cấp authenticated membership; tạo ProcessingScope sau authorization. Không deserialize tenant/brand/run từ import.
   ProcessingScope chỉ chứa IDs, không tự chứng minh authorization. Worker cũng phải kiểm tra ownership resource.
3. #8/#11 nhận IngestionEnvelope, gọi IngestionContract.Parse/Bind, persist và EnqueueAsync cùng transaction.
   Schema kiểm tra cấu trúc; validator C# kiểm tra IDs, parent cycle, window và metric availability.
4. #20 mở rộng trang Blazor hiện có; metric snapshot do Application tính, không đếm lại trong UI/LLM.
5. Live collection chưa expose qua HTTP. CollectionService/ISocialConnector được worker handler gọi sau authorization.

## AI: classifier độc lập với crawler

Implement ISentimentClassifier trong adapter riêng, đầu vào ClassificationInput: scope đã authorize,
TargetDefinition, document, context và taxonomy version. Đầu ra ClassificationResult: relevance nullable,
sentiment, needsReview, reasons, evidence spans và classifier version. Evidence offsets là UTF-16 C# string indices;
AI service Python nếu có phải chuyển offsets đúng quy ước này. Không kế thừa parent sentiment.
Đầu ra phải được validator tương lai đối chiếu text/revision; interface hiện không tự xác minh model output.

`fixtures/synthetic/annotations.json` là hand-defined metric input, không phải classifier đã chạy và không dùng
làm benchmark sản phẩm. Member AI tiếp tục #9/#10/#16/#17, làm golden dataset độc lập theo thread.
Không cần Transformers/PyTorch/scikit-learn để build C# core. Nếu dùng local inference, thêm HTTP/ONNX adapter có version.

## Identity và dữ liệu

- Canonical source ID Reddit dùng fullname `t3_...`/`t1_...`, string; uniqueness tenant/platform/id.
- API query time `[fromUtc,toUtc)`; normalized timestamp UTC, null không tự thay bằng giờ hiện tại.
- Score có thể âm; availability observed khi có giá trị, notProvided khi null. Score không phải likes.
- `origin=archive` khác `live`; Arctic Shift không được gọi là theo dõi realtime.
- ContentRevision do persistence gán sau đối chiếu hash; adapter trả revision khởi đầu 1, không quyết định lịch sử.
- Parent thiếu phải contextMissing; cycles/parent khác root bị reject. Import không fetch SourceUrl.
- Body chứa HTML/prompt injection được giữ như text, Blazor encode khi render.
- `PaginationComplete` chỉ nghĩa đã hết trang/response trong phạm vi connector, không chứng minh toàn bộ Reddit.

## Metrics

MetricCalculator nhận effective annotations của một tenant/brand/version; reject lẫn scope/revision conflict.
Caller phải chọn effective revision từ DB trước. Posts riêng; comments/replies relevant, không deleted và đúng event window.
Pending review và unknown riêng. Classified = positive+negative+neutral+mixed; denominator 0 → null.
Dedup exact annotation; khác revision không silently chọn mới nhất. Chưa persist immutable metric snapshot (#19 partial).

## Queue

PostgresJobQueue: idempotent enqueue, SKIP LOCKED claim, renew, fenced completion+receipt, retry tới 5 attempts.
Enqueue có thể dùng transaction của caller. Không hoàn thành business write ngoài fencing transaction;
CompleteAsync hiện chỉ commit receipt, cần mở rộng cùng transaction khi handler lưu domain data.
Chưa có dispatcher, scheduler, per-tenant fairness, heartbeat loop, cancellation command hay DLQ UI.
Không chạy worker với dummy handler rồi mark dữ liệu đã xử lý.

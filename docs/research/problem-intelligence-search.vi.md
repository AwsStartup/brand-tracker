# Thiết kế tìm kiếm vấn đề và cơ hội — 04/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Trạng thái: đề xuất triển khai dựa trên code MVP hiện tại; chưa cài Qdrant, tải model hoặc gửi dữ liệu tới AI bên ngoài.

**Cập nhật sau rà soát bản BrandTracker:** [kiến trúc MVP được chọn](../architecture/brandtracker-architecture.vi.md) thay thế phần thứ tự triển khai và lựa chọn vector mặc định bên dưới. MVP 0 ưu tiên Thread Intelligence; MVP 1 dùng SQL exact vector baseline qua `IVectorStore`, chuyển Qdrant khi scope/benchmark yêu cầu. Phân loại đa chiều, query intent và evidence trong tài liệu này vẫn là tham khảo thiết kế. [Research review](../archive/brandtracker-research-review.vi.md).

## Quyết định đề xuất

Giữ ASP.NET Core + SQL Server + Hangfire. Bổ sung Qdrant làm chỉ mục tìm kiếm vector, dịch vụ embedding đa ngôn ngữ và bộ trích xuất có cấu trúc sau crawl. SQL là nguồn dữ liệu chuẩn; Qdrant là chỉ mục có thể tạo lại. Phân loại đa chiều, tìm kiếm hybrid và tổng hợp bằng chứng là ba phần riêng, không thay tất cả bằng một phép vector similarity.

Code hiện tại: TopicClassifier chỉ chọn một nhãn từ regex title/body; SignalFilter đánh dấu candidate theo regex; Queries.SearchAsync dùng SQL Contains/FTS với AND từ khóa và sort thời gian. Chưa có embeddings, extraction, cluster hay query intent. Compose đang dùng SQL Server 2022; không giả định có vector index native trên instance local.

## Mô hình phân loại

Một comment có thể có nhiều ngành/chủ đề và nhiều problem mention. Một mention có:

- Industry/subdomain: IT → DevOps, Cloud/FinOps, Security, Developer Experience, Data Engineering, SaaS Operations...
- Audience: vai trò được người viết nêu, phân khúc tổ chức nếu có; không suy đoán tuổi/thu nhập/nhân khẩu học từ profile.
- Job/context: công việc muốn hoàn thành và bối cảnh gặp khó khăn.
- Problem: mô tả ngắn, cụ thể, tách symptom/cause nếu nguồn thực sự nêu.
- Type: chi phí, độ tin cậy, workflow, thời gian, integration, learning, unmet need, feature request, complaint, comparison, solution, counterevidence.
- Sentiment và stance: negative/neutral/positive; xác nhận/phản bác/đưa giải pháp/đặt câu hỏi. Sentiment không thay thế problem.
- Impact: thời gian, tiền, tần suất, rủi ro như người viết nêu; null khi không có. Lưu đơn vị và currency gốc.
- Existing solutions/attempts: đã dùng gì, vì sao không phù hợp, vấn đề có được giải quyết không.
- Willingness-to-pay: chỉ ghi explicit khi có bằng chứng; lời gợi ý của model phải tách inferred, không tính như nhu cầu trả tiền đã xác nhận.
- Evidence: content ID, version, exact quote/offset, parent context IDs, language, published time + precision, source và confidence/model/taxonomy version.

Giữ unknown/multi-label. Không bắt comment nào cũng phải chứa vấn đề. Những câu như “same here” cần comment cha; không suy ra vấn đề nếu thiếu context. Phân biệt chuyện giả định/trích dẫn với trải nghiệm của người viết.

## Đơn vị phân tích và chỉ mục

Tạo ConversationUnit từ title + phần body liên quan + ancestor chain giới hạn token + comment mục tiêu. Với câu trả lời ngắn cần context, thêm reply liên quan khi có. Không nối ngẫu nhiên các comment kế nhau hay embed toàn bộ thread thành một vector duy nhất.

Trích xuất JSON theo schema, validate quote tồn tại đúng trong content version và ID thuộc unit. Nội dung crawl là dữ liệu, không được coi là chỉ dẫn cho model. Model không có quyền gọi tool hoặc sửa dữ liệu vận hành từ nội dung comment. Output không hợp lệ → retry có giới hạn → Failed/ReviewRequired; không tự biến thành nhãn chắc chắn.

Qdrant có hai nhóm points: conversation unit (ngữ cảnh) và problem mention (vấn đề chuẩn hóa). Có thể tách hai collections để quản lý vòng đời rõ. Payload tối thiểu: unit/mention ID, anchor content ID, content version/context hash, source, platform, taxonomy version, labels, confidence, published range/precision, expires_at, embedding_model_version. SQL lưu text/evidence; hạn chế nhân đôi raw text trong vector store. Nếu sản phẩm có workspace thì tenant_id phải được filter bắt buộc phía server.

Embedding candidate: BAAI/bge-m3, đa ngôn ngữ và hỗ trợ dense/sparse; phải benchmark tiếng Việt hỏi ↔ comment tiếng Anh, latency và RAM trên môi trường thật trước khi chốt. Dùng cùng model/version và preprocessing cho query/document; đổi model tạo collection mới và rebuild, không trộn vector khác không gian. Model extraction dùng interface độc lập, hỗ trợ local hoặc provider; chọn theo chất lượng JSON, tiếng Việt/Anh, chi phí và chính sách dữ liệu.

## Luồng truy vấn

Ví dụ “ý tưởng startup về IT năm 2025” được đề xuất hiểu là tìm cơ hội từ các vấn đề IT được ghi nhận trong năm 2025. UI hiển thị cách hiểu để sửa được: ý định tìm cơ hội · ngành IT · thời gian bằng chứng 2025 · ưu tiên vấn đề chưa giải quyết.

Query planner chỉ trả JSON giới hạn schema, không sinh SQL tùy ý. Tách intent, ngành, audience, thời gian, nguồn, truy vấn tìm kiếm. Nếu người dùng muốn đánh giá cơ hội tại thời điểm cuối 2025, cần chế độ as-of riêng: không sử dụng thông tin phát sinh sau mốc đó.

1. Scope nguồn, quyền, availability, expiry, thời gian trước retrieval. Ngành có confidence thấp nên ưu tiên mềm hoặc đưa vào nhóm mở rộng; không loại mọi unknown.
2. Sinh các truy vấn sát tác vụ: recurring developer pain, costly manual IT workflows, unresolved cloud cost problems... Giữ truy vấn gốc và exact entity/tool names.
3. Dense semantic retrieval và lexical/sparse retrieval song song, hợp nhất bằng RRF. Không lấy top keyword rồi mới chạy vector vì sẽ mất bài không trùng từ khóa.
4. Rerank ứng viên theo query + context, rồi gom theo problem cluster; giới hạn dominance của một thread/account, giữ bằng chứng phản bác.
5. Hydrate và kiểm tra lại source/version/expiry trong SQL trước khi trả nội dung. Không dùng stale vector để hiển thị nội dung hết hạn.
6. Trả ProblemCard có bằng chứng. Có thể sinh OpportunityHypothesis riêng, luôn gắn nhãn giả thuyết cần kiểm chứng.

Năm phải lọc theo thời gian nội dung được đăng, không theo thời gian crawl hoặc từ “2025” trong text. Comment 2026 dưới bài 2025 không tự thành bằng chứng 2025. YouTube không có timestamp chính xác: giữ khoảng thời gian/precision và xếp nhóm “không xác định năm” thay vì gán năm video. Không có dữ liệu phù hợp → trả thiếu bằng chứng, không tạo vấn đề hư cấu.

## Gom cụm và xếp hạng

Cluster theo audience + job + pain + context, không chỉ vector gần nhau hoặc cùng cảm xúc tiêu cực. Ví dụ cloud đắt vì tài nguyên dư khác với chi phí khó dự báo. Dùng vector tìm cluster candidate, rồi kiểm tra tương thích các trường; lưu membership/version và cho phép tách/gộp có review.

Dedup theo platform + external ID trước, phát hiện crosspost/near-duplicate sau. Reddit live/archive là hai observation của cùng evidence; không đếm hai lần. Một người có nhiều comment không thành nhiều người độc lập; không đồng nhất tài khoản xuyên nền tảng nếu thiếu bằng chứng.

Tách relevance score với research-priority score. Priority gồm số thread/account khác nhau đã quan sát, cụ thể của impact, workaround, nhu cầu còn tồn tại, counterevidence và chất lượng nguồn. Không coi số likes là số khách hàng cần giải pháp; không gọi score là xác suất startup thành công. Chưa chốt trọng số trước evaluation. Growth chỉ hiện khi độ phủ crawl và cửa sổ thời gian có thể so sánh; nếu không, chỉ trình bày volume trong mẫu.

## Dữ liệu và tích hợp

SQL tables đề xuất: ConversationUnits, AnalysisRuns, ProblemMentions, EvidenceSpans, ProblemClusters, ClusterMembers, SearchIndexOutbox. Dùng migration bổ sung, không ép nhãn mới vào cột Topic đơn hiện tại.

Sau commit page crawl → outbox transactional → Hangfire AnalysisJob → JSON extraction/validation → embedding → Qdrant upsert → index trạng thái. Idempotency theo unit/context hash + extraction/embedding/taxonomy version. Parent thay đổi thì invalidate các unit con phụ thuộc. Phiên bản stale không ghi đè kết quả mới hơn. Có backfill dữ liệu Available chưa hết hạn, checkpoint và quota; không gửi tất cả corpus tới LLM mỗi truy vấn.

TTL hiện tại 24 giờ và purge có thể khiến dữ liệu biến mất khỏi search. Chọn chính sách retention theo nguồn trước khi xây research corpus dài hạn; “bài đăng 2025” vẫn có thể là snapshot mới crawl hôm nay. Không âm thầm giữ raw text vô hạn. Khi expiry/suppression/delete: vô hiệu hóa SQL trước, enqueue xóa points/analysis/quotes/cache và cập nhật cluster. Job index kiểm tra lại version/availability để tránh tái nhập sau xóa. Expires_at trong payload là filter, không tự coi Qdrant có cơ chế TTL xóa đầy đủ.

API đề xuất:

- POST /api/analysis/backfill: queue xử lý corpus trong scope và budget.
- GET /api/analysis/status: pending/processed/failed/version/cost.
- POST /api/discovery/search: query, scope và tùy chọn time interpretation; trả interpretedQuery, coverage và ProblemCards.
- GET /api/problems/{id}: pain, audience, evidence thuận/nghịch, solutions, provenance.
- GET /api/search giữ chế độ keyword cũ; thêm chế độ semantic/hybrid có nhãn rõ. Nếu vector/model unavailable, báo degraded và fallback, không nói là semantic đang hoạt động.

## Lộ trình MVP tiếp theo

1. Schema + context builder + trích xuất đa chiều + validation/evidence. Bộ test nhãn thủ công từ corpus được phép dùng; khoảng 200 units và 30–50 truy vấn ban đầu, bao gồm tình huống phủ định, câu ngắn, giải pháp đã giải quyết, năm chưa biết.
2. Qdrant adapter + embedding worker + outbox + backfill/delete/version contracts. Chỉ mục lexical và vector được hợp nhất, không thay SQL source of truth.
3. Query planner + rerank + problem clustering + UI cards, filter và dẫn chứng. Chế độ tìm cơ hội riêng với tìm comment.
4. Đánh giá so với keyword baseline: Precision@10/nDCG@10, grounded extraction, citation accuracy, duplicate rate, year-filter correctness, p95 latency và chi phí xử lý. Mục tiêu quan trọng: không có citation giả và không dùng nội dung đã purge. Chỉ công bố mức cải thiện sau khi đo.

## Nguồn kỹ thuật đã kiểm tra

- Qdrant hybrid/RRF: https://qdrant.tech/documentation/search/hybrid-queries/
- Qdrant filtering: https://qdrant.tech/documentation/search/filtering/
- SDK .NET chính thức: https://github.com/qdrant/qdrant-dotnet
- BGE-M3 model card: https://huggingface.co/BAAI/bge-m3
- Retrieve & rerank: https://sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html

Các số lượng candidate, budget và model nêu trên là thiết kế/ứng viên thử nghiệm, chưa phải benchmark hay cam kết chất lượng trên corpus BrandTracker.

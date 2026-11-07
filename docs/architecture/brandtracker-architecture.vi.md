# BrandTracker — kiến trúc MVP được chọn, 04/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Trạng thái: **quyết định thiết kế cho bước triển khai tiếp theo; chưa hiện thực**. Người dùng chọn rà soát research và chốt kiến trúc trước. Tài liệu này ưu tiên hơn những đề xuất khác nhau trong các blueprint cũ. [Kết quả rà soát research](../archive/brandtracker-research-review.vi.md) ghi nguồn và giới hạn kiểm chứng.

## 1. Phạm vi sản phẩm

BrandTracker giúp người nghiên cứu tìm **vấn đề, bối cảnh, nhu cầu và cách đã thử**, kèm bằng chứng trong post/comment/reply. Tìm kiếm hội thoại vẫn là nền tảng; problem discovery là một chế độ trả kết quả được tổng hợp từ evidence.

Chọn vertical kiểm thử đầu tiên: **AI coding tools**. Taxonomy không hard-code toàn bộ vào ngành này. Reddit và YouTube tiếp tục dùng chung model hội thoại; không viết lại crawler đang chạy. Tên sản phẩm trong UI/tài liệu mới là BrandTracker; chưa đổi namespace `TopProblem`, database hoặc IDs để tránh migration không cần thiết.

| Giai đoạn | Phạm vi được chọn | Hoàn thành khi |
| --- | --- | --- |
| MVP 0 — Thread Intelligence | Một thread đã crawl, lọc, ngữ cảnh reply, extraction, evidence, metrics, graph | Người dùng mở từng vấn đề và truy ngược đúng comment/parent; báo partial rõ; có AI thật được cấu hình và đánh giá |
| MVP 1 — Problem Discovery | Một domain, 100–300 posts trong corpus được phép lưu; embedding, hybrid search, cluster | Query trả ProblemCards có chứng cứ thuận/nghịch từ nhiều thread; benchmark so với keyword |
| MVP 2 — Temporal Intelligence | Corpus có thời gian và độ phủ theo dõi phù hợp | So sánh hai cửa sổ được, có denominator và coverage; không nhầm observed trend với forecast |

MVP 0 chưa cần ANN vector database, investigation agent, forecast hoặc cloud deployment. Việc provider chưa được cấu hình phải hiện `AnalysisUnavailable`; fixture và rule candidates không được mang nhãn AI analysis.

## 2. Khoảng cách với repo hiện tại

| Thành phần | Code hiện có | Cần bổ sung |
| --- | --- | --- |
| Ingestion | `SourceCollector`, `ThreadCollector`, adapters, budget/checkpoint/resume | Phát sự kiện thay đổi nội dung cho analysis trong cùng transaction |
| Storage | `Contents`, `CrawlRuns`, `MetricSnapshots`, EF migrations | Versioned context, analysis runs, mentions, evidence, work outbox |
| Filtering | `SignalFilter` regex; short replies vẫn được giữ | Quyết định riêng về chất lượng, ngữ cảnh, candidate; lý do và phiên bản |
| Classification | `TopicClassifier` một nhãn | Multi-label taxonomy + unknown + stance/need/attempt |
| Search | `Queries.SearchAsync`: substring/FTS tùy cấu hình; newest first | Retrieval có ranking; query interpretation; independent lexical/dense retrieval |
| Analytics | Account/reply/depth trên phần quan sát | Metrics theo problem/evidence, coverage, temporal buckets |
| Graph | `/api/threads/{id}/graph`: `REPLIES_TO` | Problem/Need/Solution + các cạnh có provenance |
| AI | `/api/status`: `rule-signals-only`, external AI false | Provider adapter, schema validation, budgets, evaluation |
| Runtime | ASP.NET Core 10 + EF + Hangfire một worker; static UI | Module analysis, queues riêng về logic; cùng process trong MVP 0 |

Local SQL trả version `15.0.2170.1` (SQL Server 2019 Express), FTS = 0; Compose dùng SQL Server 2022. Đây là kiểm tra capability thực tế, không giả định hệ thống đã chạy SQL Server 2025. Docker CLI chưa tìm thấy trong PATH ở lần rà soát này; có file Compose không đồng nghĩa đã chạy Docker thành công.

## 3. Các quyết định kiến trúc

| Mã | Quyết định | Lý do / hệ quả |
| --- | --- | --- |
| ADR-01 | Giữ modular monolith và ba project hiện có | Domain/contracts ở Core, adapters/storage ở Infrastructure, routes/jobs/UI ở Api; tổ chức thêm folder theo module |
| ADR-02 | SQL là nguồn chuẩn của evidence và trạng thái | Vector/graph là dữ liệu dẫn xuất, có thể tạo lại; mọi read kiểm tra accessibility/version tại SQL |
| ADR-03 | Job nền cho enrichment; query đọc kết quả đã xử lý | Không gửi toàn corpus đến LLM mỗi lần tìm; hiển thị index coverage và cho phép yêu cầu backfill riêng |
| ADR-04 | MVP 0 không bắt buộc vector; MVP 1 qua `IVectorStore` | Giữ khả năng dùng SQL hiện có; Qdrant là adapter mở rộng được chọn khi cần ANN |
| ADR-05 | Structured extraction + kiểm tra evidence bằng code | LLM diễn giải; code tính count/time/depth/cost; quote hợp lệ chưa đủ chứng minh diễn giải đúng |
| ADR-06 | Graph projection từ relational data | MVP chưa thêm Neo4j hoặc lưu một bản graph raw thứ hai |
| ADR-07 | Giữ static UI để hoàn thành Thread Lab trước | REST contract cho phép thay React/TypeScript sau; không để đổi framework chặn kiểm chứng engine |
| ADR-08 | Hangfire + SQL outbox, một app image và SQL | MVP giữ worker trong process hiện có; tách process cùng code khi ingestion/AI cần scale hoặc cô lập |
| ADR-09 | Retention áp dụng cả dẫn xuất | Không giữ quote, summary hoặc embedding vô hạn sau khi raw evidence hết hiệu lực |
| ADR-10 | Confidence, relevance, strength, coverage là các trường riêng | Không trộn thành một score có vẻ chính xác nhưng chưa được hiệu chỉnh |

### Lựa chọn vector cụ thể

**MVP 0:** extraction trong một thread, không cần vector store để chứng minh luồng evidence.

**MVP 1 ban đầu:** `SqlExactVectorStore` lưu float32 vào `varbinary(max)` cùng dimensions, model/preprocessing version và FK tới unit/mention. C# stream các vector **trong toàn scope hợp lệ** để tính cosine; không giới hạn tập này bằng top keyword. Scope dùng corpus/source/date/accessibility, không lấy một subset ngẫu nhiên rồi gọi là nearest-neighbor toàn corpus. Bộ từ vựng/ranking lexical chạy độc lập, sau đó hợp nhất RRF.

Chọn giới hạn pilot 10.000 vector mỗi scope để kiểm soát phép đo; vượt giới hạn trả `ScopeTooLarge` hoặc yêu cầu adapter ANN, không cắt im lặng. 10.000 × 1.024 × 4 byte ≈ 39 MiB riêng giá trị vector, chưa tính overhead. Đây là phép tính dung lượng, **không phải benchmark tốc độ**. Không giữ cache text/embedding lâu dài trong process trước khi có cơ chế invalidation đầy đủ.

**Khi vượt giới hạn hoặc không đạt latency/memory budget đo được:** chuyển `QdrantVectorStore`, SQL vẫn lưu identity/version/evidence và outbox. Test contract chung cho filters, version và xóa. Qdrant hỗ trợ hybrid query/RRF nhưng orchestration vẫn nằm sau interface. [Tài liệu Qdrant](https://qdrant.tech/documentation/search/hybrid-queries/).

**SQL Server 2025:** là lựa chọn adapter khác sau nâng cấp đã kiểm thử. Native `VECTOR` và exact distance khác với approximate index/search; phần ANN còn preview theo tài liệu kiểm tra. Không có yêu cầu nâng SQL ngay để chạy MVP. [Microsoft](https://learn.microsoft.com/en-us/sql/sql-server/ai/vectors?view=sql-server-ver17).

Chốt interface và cách đo trước, chưa chọn model embedding/extraction thắng cuộc. BGE-M3 trong thiết kế cũ vẫn là ứng viên, không phải dependency đã cài. Chọn bằng pilot VI/EN, JSON validity, evidence fidelity, latency, tài nguyên, chi phí và điều kiện xử lý của provider. Đây là quyết định chất lượng còn cần dữ liệu thực nghiệm, không phải phần kiến trúc chưa xác định.

## 4. Luồng xử lý

```mermaid
flowchart TD
    S[Reddit / YouTube / import] --> C[Collectors hiện có]
    C --> T[SQL transaction: content + checkpoint + outbox]
    T --> J[Hangfire analysis job]
    J --> U[Conversation units và dependency versions]
    U --> F[Quality + candidate signals]
    F --> A[Structured extraction theo budget]
    A --> V[Schema / source span / context validation]
    V --> M[SQL mentions + evidence + run usage]
    M --> G[Metrics và graph projection]
    M --> E[Embedding + clustering ở MVP 1]
    E --> I[IVectorStore]
    Q[Query + scope] --> R[Lexical và dense retrieval độc lập]
    I --> R
    R --> H[Recheck SQL + ranking + ProblemCards]
    G --> H
```

Ingestion và analysis có progress riêng. Crawl `Partial` vẫn có thể phân tích phần đã có; analysis không được đổi partial coverage thành complete. Khi crawl tiếp, chỉ phân tích lại những unit bị thay đổi hoặc phụ thuộc vào parent đã thay đổi.

### Signal Cascade là phân tuyến, không phải chuỗi loại bỏ cứng

1. Không khả dụng/hết hạn/suppressed: không vào analysis hoặc retrieval; giữ tombstone tối thiểu khi cần chống nhập lại.
2. Empty/link-only/spam suspected/short: lưu quyết định và lý do. Short reply chuyển sang context processing; spam suspected không tự thành một kết luận chắc chắn hoặc xóa raw.
3. Đánh dấu candidate theo nhiều tín hiệu; regex complaint không là điều kiện bắt buộc. Tình huống “tôi phải copy thủ công mỗi sáng” có thể là pain dù không có từ negative.
4. Ở MVP 1, semantic relevance chạy trên scope truy xuất; ngưỡng được hiệu chỉnh bằng dev set. Luôn kiểm tra mẫu rejected để biết recall mất đi.
5. Ưu tiên budget theo tín hiệu cụ thể, nhưng giữ cả solution và counterevidence. Không dùng upvote làm cửa bắt buộc.

Ghi funnel: observed → available → quality eligible → context only → candidate → attempted → validated/review/failed. `NoProblemFound` khác `NotAnalyzed`, `ContextMissing`, `ProviderUnavailable` và `InvalidEvidence`.

## 5. Đơn vị ngữ cảnh và schema

`ConversationUnit` gồm anchor comment/post, title/body liên quan và chuỗi ancestor; có token limit, danh sách content/version đã dùng và cờ truncated/missing context. Mỗi anchor chỉ xuất hiện một lần trong một context revision. Với reply ngắn, evidence cần cả span ở reply và span ở parent; không gán pain nếu không có đủ ngữ cảnh. Sibling có thể bổ sung có chọn lọc và phải được ghi dependency.

Không embed toàn thread thành một vector duy nhất. Embedding unit phục vụ tìm ngữ cảnh; embedding mention phục vụ tìm/gom vấn đề. Hai loại được phân biệt bằng target kind, không trộn tùy tiện vào cùng ranking.

### Migration increments

| Increment | Bảng / trường mới | Contract chính |
| --- | --- | --- |
| A — Context và jobs | `ContentVersions`, `ConversationUnits`, `UnitDependencies`, `AnalysisRuns`, `ProcessingOutbox` | Version snapshot chỉ tạo cho dữ liệu còn hiệu lực; dependency FK rõ; outbox cùng transaction content |
| B — Intelligence | `ProblemMentions`, `EvidenceSpans`, `MentionRelations` | Mỗi mention thuộc run + unit; mọi assertion hiển thị có evidence; relation cho Need/Solution/Entity có provenance |
| C — Discovery | `Embeddings`, `ProblemClusters`, `ClusterMembers`, `ClusterRevisions` | Model dimensions/version; target FK; membership versioned, split/merge không mất lịch sử xử lý |
| D — Temporal | `SamplingWindows`, `ProblemMetricBuckets` | Window/denominator/crawl policy/coverage + analysis version; invalidation khi evidence đổi/xóa |

Giữ `Contents` hiện tại làm bản current phục vụ API cũ. `ContentVersions` là snapshot có vòng đời, không phải archive vĩnh viễn. Migration chỉ backfill version đang có; **không dựng lại lịch sử version đã bị overwrite**. Nguồn có ID phân biệt hoa/thường tiếp tục dùng binary collation và ordinal comparer.

Các trường tối thiểu:

- `ContentVersion`: ContentId, Version, Hash, purgeable Title/Body, ExpiresUtc, Availability; unique `(ContentId, Version)`.
- `ConversationUnit`: AnchorContentId, ContextHash, PipelineVersion, State; dependencies gồm version ID và vai trò anchor/ancestor/sibling.
- `AnalysisRun`: ScopeId, State, Provider, ModelVersion, PromptVersion, SchemaVersion, TaxonomyVersion, PipelineVersion, budgets, timestamps, error code, usage thực trả về.
- `ProblemMention`: UnitId, RunId, Industry[], Audience, Job, Pain, Types[], Sentiment, Stance, SelfReported, Impact, Needs, Attempts, Resolution; unknown/null hợp lệ.
- `EvidenceSpan`: MentionId, ContentVersionId, Field (`title`/`body`), Start, Length, Role; offset UTF-16 để thống nhất C#/JS. Quote lấy từ đúng version; không lưu bản sao không cần thiết.
- `ProcessingOutbox`: TargetId, Revision, TaskKind, State, AttemptCount, LeaseUntil, NextAttemptUtc; unique task key; không lưu raw text/quote trong job arguments.
- `Embedding`: một FK unit hoặc mention, có CHECK XOR; ModelVersion, PreprocessingVersion, Dimensions, Vector, ExpiresUtc. Không trộn model/vector space.

Output extraction được validate JSON schema, enums, độ dài, references và span. Không lưu raw response hoặc prompt chứa text vào log vô hạn. JSON từ model là dữ liệu không tin cậy; không thực thi SQL, tool call, URL fetch hay chỉ dẫn trong comment.

### Evidence validation có hai mức

**StructuralValid:** ID thuộc context được gửi, field/offset/quote khớp version, dependency còn hiệu lực. **SemanticReview:** trích dẫn có thực sự hỗ trợ pain/need/stance hay chỉ nhắc cùng chủ đề. Mức thứ nhất tự động; mức thứ hai cần rubric/evaluation hoặc review. UI có thể ghi “đã đối chiếu trích dẫn”; không ghi “đã xác minh sự thật” chỉ vì quote khớp.

## 6. Định nghĩa metrics và clustering

Canonical evidence key = platform + source external content ID. Reddit live/archive là hai observation của cùng comment; source namespace lưu trữ hiện có giữ nguyên. Dedup trước khi aggregate, không chỉ sau khi render. Không đồng nhất account Reddit với YouTube.

| Metric | Định nghĩa MVP |
| --- | --- |
| Mentions | Distinct canonical evidence + problem; nhiều spans của một comment không nhân số mention |
| Known accounts | Distinct platform/account trong tập evidence; unknown được báo riêng |
| Threads | Distinct canonical root post; subthread là metric khác |
| Self-reported accounts | Account có evidence trải nghiệm bản thân đã phân loại; tên metric không hàm ý con người độc lập |
| Contextual agreement | Reply đồng tình có parent rõ; “same” không tự thành một trải nghiệm độc lập |
| Counterevidence | Bằng chứng phản bác/đã giải quyết, hiển thị cùng pain |
| Time | Published time của chính evidence; RetrievedUtc và SourceObservedUtc lưu riêng |
| Reaction | Score/like display đúng semantics nguồn; không suy thành số người gặp vấn đề hoặc reaction cấp account |

MVP 0 hiển thị mentions và nhóm theo taxonomy; không gọi đó là semantic clustering. MVP 1 chọn **agglomerative clustering theo cosine, complete-link, ngưỡng học trên dev set**, trong corpus pilot có giới hạn. Audience/job/entity/context là ràng buộc tương thích có xử lý unknown; khác stance không làm mất mối liên hệ pain. Cho phép singleton, không ép mọi mention vào cluster và không chốt trước số K.

Complete-link giúp tránh chuỗi nối các pain khác nhau chỉ qua vài điểm trung gian; vẫn có chi phí bậc hai nên không dùng cho corpus lớn. Cluster label là tổng hợp dẫn xuất, có version; không được thêm một kết luận không được members hỗ trợ. Người dùng có thể đề xuất split/merge sau MVP.

Ranking query dùng relevance trước, sau đó tín hiệu bằng chứng cụ thể, độ đa dạng thread/account và tình trạng giải pháp. Hiển thị từng dimension; weights/config phải versioned. Chưa phát hành confidence dạng xác suất hoặc “startup opportunity score” trước calibration.

## 7. Query intent và thời gian

Ví dụ **“ý tưởng startup về IT năm 2025”**:

```json
{
  "intent": "opportunity_discovery",
  "industry": ["IT"],
  "evidenceFrom": "2025-01-01T00:00:00Z",
  "evidenceToExclusive": "2026-01-01T00:00:00Z",
  "timeInterpretation": "evidence_published_in_year",
  "preferUnresolved": true,
  "asOf": null
}
```

Đây là cách hiểu mặc định được hiển thị để sửa, không phải chân lý về ý định người dùng. Nếu họ muốn cơ hội dành cho thị trường năm 2025 thay vì bằng chứng đăng năm 2025, phải đổi time interpretation. `preferUnresolved` là ưu tiên, không loại hết unknown.

MVP 1: query planner có schema → lexical + dense độc lập → RRF → rerank có budget → nhóm cluster → kiểm tra SQL → ProblemCards. Ngành chưa biết không bị loại cứng chỉ vì classifier thiếu nhãn. Giữ exact entity names; expansion là nhánh bổ sung có thể tắt. Nếu vector unavailable, trả rõ chế độ keyword degraded.

Comment 2026 dưới post 2025 không được tính evidence năm 2025. YouTube chỉ có “1 year ago” thì lưu original label và precision; không tự lấy ngày video làm ngày comment. `asOf` phải phân biệt sự kiện xảy ra trước mốc với dữ liệu hệ thống đã biết trước mốc; backtest không được dùng observation/analysis sau mốc mà không công bố đó là retrospective.

ProblemCard trả pain, audience/job nếu biết, needs/attempts, evidence thuận/nghịch, counts, coverage, reasons và caveats theo dữ liệu thực. Ý tưởng giải pháp được ghi `OpportunityHypothesis`, tách khỏi `ObservedProblem`.

## 8. Tính đúng khi chạy nền và xóa dữ liệu

Idempotency key = context hash + pipeline/prompt/schema/model/taxonomy versions. Provider call ở ngoài SQL transaction dài. Trước commit, kiểm tra dependencies và generation còn current trong transaction ngắn; stale result thành `Obsolete`, không overwrite kết quả mới. Parent update invalidates units con qua `UnitDependencies`.

Outbox đảm bảo restart không mất việc giữa commit và enqueue. Worker claim bằng lease, retry transient có giới hạn, không retry vô hạn lỗi schema. Khi tiến trình dừng, reclaim lease hết hạn; job ghi progress riêng. Budget gồm candidate units, input/output tokens, provider calls và thời gian. Usage không được provider trả thì giữ unknown, không đoán là số thật.

Khi suppression/deletion/expiry:

1. SQL đánh dấu evidence không còn phục vụ và invalidates dependents ngay; queries kiểm tra lại ở thời điểm trả.
2. Cùng transaction tạo outbox xóa embedding/index entries và yêu cầu rebuild metrics/clusters/graph; summary dẫn xuất cũng bị ẩn cho đến khi tính lại bằng evidence còn hợp lệ.
3. Purge snapshot text/quote/analysis payload theo policy; job đang chạy không thể tái xuất bản bản đã xóa nhờ revision check.
4. Outbox retry khi vector service lỗi. Đọc SQL cuối pipeline vẫn chặn stale hit; không coi payload `expires_at` là cơ chế tự xóa hoàn chỉnh.

Source removal reconciliation, backups và dữ liệu đã export cần policy riêng; TTL hiện tại không xử lý hết chúng. Temporal metrics không mặc nhiên miễn retention chỉ vì đã aggregate. Dữ liệu của user được quyền lưu lâu dài có thể có policy khác, được cấu hình rõ và kiểm tra trước khi xây corpus dài hạn.

## 9. API và giao diện mục tiêu

Các route sau **chưa tồn tại**; API crawl/search cũ được giữ tương thích.

| Method / route | Hành vi |
| --- | --- |
| `POST /api/threads/{id}/analyses` | Bounded request + Idempotency-Key; trả 202/run; thiếu provider trả lỗi rõ |
| `GET /api/analyses/{runId}` | State, funnel, usage, versions, errors, coverage |
| `POST /api/analyses/{runId}/cancel` | Dừng phần chưa gọi provider; trạng thái partial/cancelled đúng |
| `GET /api/threads/{id}/intelligence` | Current accessible mentions, evidence, deterministic metrics |
| `GET /api/threads/{id}/problem-graph` | Nodes/edges đã validate; bounded size, truncated flag |
| `POST /api/analysis/backfill` | MVP 1: scope + budgets + checkpoint |
| `POST /api/discovery/search` | MVP 1: interpreted query + ProblemCards + index coverage |
| `GET /api/problems/{id}` | Cluster revision, evidence, needs/solutions, source/time coverage |

Thread Lab thêm nút phân tích, funnel, danh sách vấn đề và dẫn chứng mở đúng comment. Graph chỉ dùng các cạnh đã có evidence: `SUPPORTS`, `CONTRADICTS`, `REQUIRES`, `ADDRESSES`; `REPLIES_TO` lấy từ source. Need/Solution chưa được nêu chỉ có thể hiển thị như giả thuyết riêng, không tự tạo cạnh thực tế.

## 10. Thứ tự triển khai và nghiệm thu

1. **Context/lifecycle:** migration A, context builder, dependencies, outbox. Test parent edit, cycle, missing parent, case-sensitive IDs, expiry, restart và concurrent deletion.
2. **Signal/extraction:** migration B, provider interface, bounded jobs, structured parser, source-span verification. Test phủ định, tiếng Việt/Anh, short agreement, code/error quote, prompt injection trong comment, empty answer và retry.
3. **Thread Lab:** API/UI, evidence navigation, graph, counters. Test duplicate archive/live, unknown authors/times, stale UI response, partial thread, provider unavailable. Docker smoke dùng chính Compose sau khi runtime sẵn sàng.
4. **Pilot evaluation:** tập người gán nhãn và ablations trong research review. Báo cáo lỗi semantic, token, latency; chỉ chốt model/threshold sau bước này. Fixture tests không thay được live model evaluation.
5. **Discovery:** migration C, SQL exact vector adapter, lexical ranker, RRF, clustering và query planner. Chuyển Qdrant khi vượt giới hạn đã định hoặc benchmark yêu cầu.
6. **Temporal:** migration D sau khi có sampling/retention policy phù hợp. So sánh các cửa sổ cùng scope, coverage và phiên bản pipeline; nếu không đủ điều kiện chỉ trả counts trong mẫu, không trả growth.

Chưa cần quyết định ngay: provider/model cụ thể, chi phí token cho ngân sách người dùng, region/instance AWS, ngưỡng relevance/clustering. Các lựa chọn này được cô lập sau interfaces và có phép thử cụ thể; không cản triển khai schema/context/evidence. Không tự mở cloud service hoặc gửi dữ liệu tới provider trong giai đoạn rà soát này.

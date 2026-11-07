# SQL Server logical schema — BrandTracker MVP

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

**Thứ tự migration cập nhật 04/10/2026:** xem [kiến trúc BrandTracker](brandtracker-architecture.vi.md), mục schema. Blueprint dưới đây giữ làm tham khảo; không tạo toàn bộ bảng trong một bước hoặc coi chúng là migration đã có.

Đây là schema mục tiêu, không phải migration đã chạy. Bản crawler/search hiện tại triển khai 3 bảng `Contents`, `CrawlRuns`, `MetricSnapshots` và schema Hangfire; source thực tế nằm ở `backend/src/TopProblem.Infrastructure/Migrations`. Chưa triển khai toàn bộ version/evidence/problem model dưới đây. Tham chiếu [kế hoạch 15 phần](../archive/research-and-mvp-plan.vi.md) và [phạm vi nâng cấp](../operations/reddit-crawler-upgrade.vi.md).

## Bảng ứng dụng hiện hành bổ sung

Blueprint bên dưới là lịch sử và không mô tả đầy đủ database hiện nay. CRM native có5 bảng [CrmBrands/Cases/Actions/Evidence/Activities](brandtracker-crm-api.v1.md). Migration `20261107080527_BrandIdentityProfiles` bổ sung `BrandIdentityProfiles` và `BrandIdentityVersions`: một profile theo owned BrandId, JSON definition/hash/revision và snapshot mỗi lần thay đổi. Composite FK giữ đúng owner giữa brand/profile/version; rollback migration identity chỉ bỏ hai bảng identity, giữ brand CRM. Xem [API identity](brandtracker-brand-identity-api.v1.md) và [QC SQL/migration](brandtracker-brand-identity-qc-2026-11-07.vi.md). Migration source là nguồn chính xác về bảng/index/constraint đã triển khai.

Migration `20261107090003_BrandCollectionSnapshots` bổ sung bảng snapshot theo RunId, composite owner/version FKs và trigger chặn UPDATE/DELETE. Chỉ thêm alternate keys trên live run và identity version; không đổi cột UserId nullable của run cũ. Xem [hợp đồng KW-06](brandtracker-brand-collection-api.v1.md).

## Quy ước

`NN` = NOT NULL, `N` = NULL. `PK`, `FK`, `UQ`, `IX`, `FT` lần lượt là primary key, foreign key, unique, index, full-text index. Mỗi bảng có surrogate key `Id bigint IDENTITY NN PK` trừ bảng nối nêu composite PK. UTC dùng `datetime2(3)`, số trạng thái `varchar` có CHECK/enums; text Unicode dùng `nvarchar`. Index liệt kê theo bảng, không tạo riêng cho mọi cột. Không lưu API secrets ở các bảng này.

Source IDs `varchar(128)` dùng collation binary/case-sensitive để không tự gộp IDs khác case; giữ fullname Reddit. Những field text có thể bị xóa luôn nullable. `rowversion` chỉ dùng optimistic concurrency, không phải timestamp. `SourceId` trên object giúp scope và unique, không thay access control.

MVP chọn relational tables, không dùng SQL Graph/Neo4j. Tách `Contents` (identity/status) và `ContentVersions` (mutable/purgeable source text) để mọi evidence có FK thật và không phải `PostId OR CommentId` tùy tiện.

## ERD logic

```mermaid
erDiagram
  Sources ||--o{ SourcePermissions : authorizes
  Sources ||--o{ Communities : contains
  Sources ||--o{ Authors : identifies
  Sources ||--o{ Contents : supplies
  Authors o|--o{ Contents : writes
  Communities ||--o{ Posts : contains
  Contents ||--o| Posts : subtype
  Contents ||--o| Comments : subtype
  Posts ||--o{ Comments : contains
  Comments o|--o{ Comments : parent
  Contents ||--o{ ContentVersions : versions
  ContentVersions ||--o| RawPayloads : raw
  Contents ||--o{ MetricSnapshots : measured
  ContentVersions ||--o{ AnalysisInputs : used
  AnalysisRuns ||--o{ AnalysisInputs : consumes
  AnalysisRuns ||--o{ AIAnalyses : produces
  AnalysisRuns ||--o{ FilterEvaluations : evaluates
  ContentVersions ||--o{ ProblemEvidence : supports
  Problems ||--o{ ProblemEvidence : backed_by
  Problems ||--o{ ProblemSignals : measured
  Contents ||--o{ ContentTopics : classified
  Topics ||--o{ ContentTopics : tags
  ContentVersions ||--o{ EntityMentions : mentions
  Entities ||--o{ EntityMentions : referenced
  SemanticRelations ||--o{ RelationEvidence : supported_by
  ProblemEvidence ||--o{ RelationEvidence : grounds
  Contents ||--o| SearchDocuments : indexes
  IngestionRuns ||--o{ IngestionPendingItems : resumes
```

## Source, identity và ingestion

### Sources

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id | smallint | NN | PK | Small stable source key |
| Code | varchar(32) | NN | UQ | `reddit`, `fixture`; không gộp hai nguồn |
| DisplayName | nvarchar(100) | NN | — | UI source label |
| CapabilitiesJson | nvarchar(max) | NN | ISJSON CHECK | Có aggregate score/reaction types, parent tree, edit/deletion support; versioned |
| CapabilityVersion | varchar(64) | NN | — | Tránh silent metric changes |

### SourcePermissions

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id | bigint | NN | PK | Permission record |
| SourceId | smallint | NN | FK, IX | Nguồn áp dụng |
| UseCaseRef | nvarchar(200) | NN | — | Mã hồ sơ/quyền, không chứa secret |
| Status | varchar(24) | NN | IX | Pending/Approved/Revoked/Expired |
| AllowedOperationsJson | nvarchar(max) | NN | ISJSON | Collect, store, display, inference, embedding, export theo quyền |
| ScopeJson | nvarchar(max) | NN | ISJSON | Community/content scope được phép |
| RetentionHours | int | N | CHECK >0 | Chính sách triển khai theo điều kiện quyền; null không có nghĩa vô hạn |
| ValidFrom / ExpiresAt | datetime2(3) | NN / N | IX expiry | Thời hạn hồ sơ |
| ReviewedAt | datetime2(3) | NN | — | Lần xác minh gần nhất |

### Communities — Reddit gọi là Subreddits

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id | bigint | NN | PK | Internal community |
| SourceId / ExternalId | smallint / varchar(128) | NN / NN | FK; UQ pair | Không dựa vào tên làm identity |
| Name / Title | nvarchar(128) / nvarchar(500) | NN / N | IX Name | Subreddit name/display title khi có quyền |
| Permalink | nvarchar(2048) | N | — | Source navigation |
| RetrievedAt / UpdatedAt | datetime2(3) | NN / NN | — | Observation và local update |
| Availability | varchar(24) | NN | — | Available/Private/Unavailable/Deleted |

`Subreddits` có thể là view `Communities JOIN Sources WHERE Code='reddit'`, tránh hai bảng trùng nhau.

### Authors

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id | bigint | NN | PK | Internal account, không claim real person |
| SourceId | smallint | NN | FK | Nguồn |
| ExternalId | varchar(128) | N | Filtered UQ(SourceId,ExternalId) | t2_* nếu có; null sau purge |
| Handle | nvarchar(128) | N | — | Optional, purgeable; không bắt buộc UI |
| RetrievedAt / DeletedAt | datetime2(3) | NN / N | — | Account lifecycle |
| Availability | varchar(24) | NN | IX | Unknown/Available/Deleted |

Không tạo Author chung mang tên `[deleted]`. Comment thiếu author có `AuthorId=null`; không đếm unknown thành một participant. Không lưu profile enrichment/avatar/flair nếu không cần. Account deletion xử lý unlink IDs và purge metadata theo quyền, cập nhật aggregates liên quan.

### IngestionRuns

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id | bigint | NN | PK | Collector run |
| SourceId / PermissionId | smallint / bigint | NN / NN | FKs | Scope authorization |
| RootExternalId | varchar(128) | N | IX | Thread; null khi discovery |
| RequestHash | binary(32) | NN | IX | Inputs/budget fingerprint |
| State | varchar(24) | NN | IX(State,UpdatedAt) | Queued/Running/Partial/Complete/Failed/Cancelled |
| Cursor / FrontierVersion | nvarchar(512) / int | N / NN | — | Opaque listing checkpoint/version |
| ReportedCommentCount | int | N | CHECK >=0 | Số source report, không bảo đảm fetchable |
| ObservedCount / UnresolvedCount | int | NN / NN | CHECK >=0 | Coverage thực đo |
| CoverageReason | varchar(64) | N | — | Budget/RateLimit/SourceUnavailable/... |
| BudgetJson | nvarchar(max) | NN | ISJSON | Requests/comments/deadline |
| StartedAt / CompletedAt | datetime2(3) | N / N | — | Run timing |
| CreatedAt / UpdatedAt | datetime2(3) | NN / NN | — | Local timing |
| ConcurrencyToken | rowversion | NN | — | Claim/checkpoint consistency |

### IngestionPendingItems

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| RunId / ExternalId | bigint / varchar(128) | NN / NN | Composite PK, FK | morechildren frontier, no duplicate IDs |
| ParentExternalId | varchar(128) | N | — | Recovery khi thiếu parent |
| State / Attempts | varchar(20) / int | NN / NN | IX(RunId,State) | Pending/Fetched/Unavailable + retry count |
| NextAttemptAt / LastErrorCode | datetime2(3) / varchar(64) | N / N | IX due | Backoff checkpoint, không raw response |

## Content và conversation structure

### Contents

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id | bigint | NN | PK | Common reference cho post/comment |
| SourceId / ExternalId | smallint / varchar(128) | NN / NN | FK; UQ pair | Idempotent identity |
| Kind | varchar(16) | NN | CHECK | Post/Comment |
| AuthorId | bigint | N | FK, IX | Nullable source account |
| Permalink | nvarchar(2048) | N | — | Purgeable source link |
| CreatedAt | datetime2(3) | N | IX(SourceId,CreatedAt,Id) | Source event time, null nếu không có |
| FirstRetrievedAt / LastRetrievedAt | datetime2(3) | NN / NN | IX last | Observation times |
| SourceEditedAt | datetime2(3) | N | — | Không dùng retrieved thay edited |
| Availability | varchar(24) | NN | IX | Available/Removed/Deleted/Inaccessible/Unknown |
| ProcessingStatus | varchar(24) | NN | IX | New/Normalized/Indexed/Analysed/Stale/Error |
| CurrentVersionId | bigint | N | FK | Current version pointer, set sau insert version |
| ExpiresAt / PurgedAt | datetime2(3) | N / N | IX expiry | Source lifecycle |
| ConcurrencyToken | rowversion | NN | — | Race edit/delete/analysis |

### Posts

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| ContentId | bigint | NN | PK, FK Contents | Shared identity, Kind must be Post |
| CommunityId | bigint | NN | FK, IX | Subreddit/community |
| CrosspostOfId | bigint | N | FK Posts | Đã biết canonical parent; không auto-copy evidence |
| CrosspostExternalId | varchar(128) | N | — | Khi nguồn cha chưa ingest |
| LatestIngestionRunId | bigint | N | FK | Coverage manifest |

Title/body nằm ContentVersions để xóa/version nhất quán. Community source phải khớp content source; validate transaction hoặc composite FK bổ sung trong migration.

### Comments

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| ContentId | bigint | NN | PK, FK Contents | Kind=Comment |
| PostId | bigint | NN | FK Posts; UQ(PostId,ContentId) | Thread membership |
| ParentCommentId | bigint | N | Composite FK(PostId,ParentCommentId) → Comments | Parent cùng thread |
| ParentExternalId | varchar(128) | N | IX(PostId,ParentExternalId) | Resolve later |
| ParentState | varchar(24) | NN | CHECK | RootPost/Resolved/Missing/Unavailable |
| Depth | int | N | CHECK >=1 | Known path only; post=0 |
| RootBranchCommentId | bigint | N | Composite FK cùng PostId | Sub-thread grouping |

IX(PostId,ParentCommentId,ContentId) hỗ trợ expansion. `ParentCommentId!=ContentId`; kiểm tra cycle/depth bằng code khi normalizing. Parent=null chỉ là top-level khi ParentState=RootPost. Không cascade delete cha xuống replies; xóa body cha không làm mất replies hợp lệ. Metadata tựa tree cũng chỉ giữ theo quyền được cấp.

### ContentVersions

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id / ContentId | bigint / bigint | NN / NN | PK; FK | Source version |
| VersionNumber | int | NN | UQ(ContentId,VersionNumber) | Monotonic local version |
| Title | nvarchar(1000) | N | — | Post title, null ở comments |
| Body / NormalizedText | nvarchar(max) / nvarchar(max) | N / N | — | Source text và searchable text; có quyền mới lưu |
| Language / LanguageConfidence | varchar(16) / decimal(5,4) | N / N | — | Unknown được giữ |
| ContentHash | binary(32) | N | IX | Dedup/cache invalidation; purge khi cần |
| NormalizationVersion | varchar(64) | NN | — | Offset/text interpretation |
| RetrievedAt / ExpiresAt / PurgedAt | datetime2(3) | NN / N / N | IX expiry | Lifecycle |

FK Contents.CurrentVersionId cần bảo đảm version thuộc chính ContentId bằng composite UQ(ContentId,Id)/FK; insert Contents(null pointer) → version → pointer trong transaction. Không giữ lịch sử text vô hạn; purge phiên bản cũ theo TTL/quyền. Evidence offset quy ước UTF-16 code units trên source Body/Title với `Field` rõ, cùng cách .NET string tính; normalization cần mapping hoặc chỉ dùng normalized field riêng.

### RawPayloads

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| ContentVersionId | bigint | NN | PK/FK | Raw riêng từng content object |
| PayloadJson | nvarchar(max) | N | ISJSON when non-null | Whitelisted fields; không lồng toàn replies |
| SchemaVersion | varchar(64) | NN | — | Adapter version |
| RetrievedAt / ExpiresAt / PurgedAt | datetime2(3) | NN / N / N | IX expiry | Bounded debug/replay |

Không lưu một JSON cả thread lâu dài: xóa một comment sẽ khó tìm mọi bản sao. Request metadata có thể lưu riêng nhưng không raw body trong logs/Hangfire history. Purge PayloadJson thật, không chỉ status.

### MetricSnapshots — PostMetrics / CommentMetrics là views

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id / ContentId | bigint / bigint | NN / NN | PK; FK | Metric measurement |
| ObservedAt | datetime2(3) | NN | UQ(ContentId,ObservedAt) | Snapshot time |
| SourceScore | bigint | N | — | Có thể âm; không gọi exact upvotes |
| ReportedCommentCount / ReplyCount | int / int | N / N | CHECK >=0 | Source metrics khi có |
| UpvoteRatio | decimal(5,4) | N | CHECK 0..1 | Chỉ nếu source có; không suy vote counts |
| ReactionsJson | nvarchar(max) | N | ISJSON | Typed aggregate counts ở connector tương lai |
| AvailabilityJson | nvarchar(max) | NN | ISJSON | Missing/unsupported/redacted reason từng metric |
| SourceCapabilityVersion | varchar(64) | NN | — | Không so số liệu khác semantics im lặng |

## Topics, runs và explainability

### Topics

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id / ParentTopicId | bigint / bigint | NN / N | PK; self FK | Hierarchical domain |
| Slug / Name | varchar(128) / nvarchar(250) | NN / NN | UQ Slug | Stable key, label |
| Description | nvarchar(2000) | N | — | Relevance definition |
| TaxonomyVersion | varchar(64) | NN | — | Version của tiêu chí |

### ContentTopics

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| ContentId / TopicId / AssignmentVersion | bigint / bigint / varchar(64) | NN | Composite PK; FKs | Multi-topic assignment |
| AssignedBy | varchar(16) | NN | — | Inherited/Rule/Model/Human |
| AnalysisId | bigint | N | FK AIAnalyses | Provenance nếu model |
| SourceVersionId | bigint | NN | FK ContentVersions | Stale khi edit |
| Confidence / IsCurrent | decimal(5,4) / bit | N / NN | IX(TopicId,IsCurrent,ContentId) | Không show như calibrated probability |

### AnalysisRuns

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id / RootPostId | bigint / bigint | NN / N | PK; FK | Thread hoặc dataset run |
| IdempotencyKey / RequestHash | varchar(128) / binary(32) | NN / NN | UQ key | Khóa request + conflict nếu body khác |
| PermissionId | bigint | NN | FK | Scope AI/source đã kiểm tra |
| DatasetRevision / PipelineVersion / FilterVersion | varchar(64) | NN | — | Reproducible selection |
| Model / PromptVersion / SchemaVersion | varchar(128) / varchar(64) / varchar(64) | NN | — | Default run metadata; mỗi stage lưu riêng |
| FilterJson / BudgetJson | nvarchar(max) | NN | ISJSON | Selection và limits |
| Status / Stage | varchar(24) / varchar(24) | NN | IX(Status,CreatedAt) | Queued/Running/Partial/Complete/Failed/Cancelled/Stale |
| SelectedCount / ClassifiedCount / UnknownCount | int | NN | CHECK >=0 | Code-computed counters |
| InputTokens / OutputTokens | bigint | NN | CHECK >=0 | Actual usage |
| CostAmount / CostCurrency | decimal(19,6) / char(3) | N / N | — | Giá thực dùng khi có; không default 0 unknown |
| CreatedAt / StartedAt / CompletedAt | datetime2(3) | NN / N / N | — | Timing |
| ErrorCode / ConcurrencyToken | varchar(64) / rowversion | N / NN | — | Recovery |

### AIAnalyses

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id / RunId | bigint / bigint | NN / NN | PK; FK, IX | Stage invocation/result |
| Stage / InputFingerprint | varchar(24) / binary(32) | NN / NN | UQ(RunId,Stage,InputFingerprint) | Dedupe repeat within run |
| Model / PromptVersion / SchemaVersion | varchar(128) / varchar(64) / varchar(64) | NN | — | Stage provenance |
| OutputJson | nvarchar(max) | N | ISJSON | Purgeable output, structured only |
| ValidationStatus | varchar(24) | NN | IX | Invalid/SchemaValid/EvidenceValidated/Reviewed/Stale |
| ModelConfidence | decimal(5,4) | N | CHECK 0..1 | Diagnostic, not calibrated |
| InputTokens / OutputTokens | int | NN | — | Per call usage |
| CreatedAt / InvalidatedAt | datetime2(3) | NN / N | — | Lifecycle |

### AnalysisInputs

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| RunId / ContentVersionId / Role | bigint / bigint / varchar(16) | NN | Composite PK; FKs | Role=Target/Ancestor/Sibling/PostContext |
| AnalysisId | bigint | N | FK | Optional stage-level mapping; nếu một input dùng nhiều stages thêm AnalysisInputStages table |

MVP invalidation theo toàn run khi một input sửa/xóa — đơn giản, bảo thủ. Không chỉ track evidence IDs: parent đã ảnh hưởng nghĩa của child dù không được trích dẫn.

### FilterEvaluations

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| RunId / ContentVersionId / FilterVersion | bigint / bigint / varchar(64) | NN | Composite PK; FKs | Deterministic audit |
| Decision | varchar(24) | NN | IX(RunId,Decision) | Keep/ContextOnly/SkipAnalysis/Purge |
| ReasonsJson / FeaturesJson | nvarchar(max) | NN | ISJSON | Codes + computed features, không copy body |
| EvaluatedAt | datetime2(3) | NN | — | Timestamp |

## Problems và graph

### Problems

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id / TopicId | bigint / bigint | NN / N | PK; FK, IX | Cluster identifier và topic |
| Label / Definition | nvarchar(500) / nvarchar(4000) | N / N | — | Purgeable synthesis, không raw copy |
| ClusterVersion / Status | varchar(64) / varchar(24) | NN / NN | IX | Draft/Validated/Stale/Withdrawn |
| CanonicalProblemId | bigint | N | self FK | Merge history, không xoá identity đột ngột |
| CreatedByRunId | bigint | NN | FK | Model/analysis provenance |
| CreatedAt / UpdatedAt | datetime2(3) | NN / NN | — | Lifecycle |

### ProblemEvidence

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id / ProblemId / ContentVersionId / AnalysisId | bigint | NN | PK, FKs | Claim grounded in source version |
| EvidenceType | varchar(32) | NN | IX(ProblemId,EvidenceType) | Report/Support/Contradict/Need/Attempt/Solution/Context |
| Field / SpanStart / SpanEnd | varchar(16) / int / int | NN | CHECK offsets | Title/Body/NormalizedText; end exclusive |
| SelfReported | bit | N | — | Unknown khác false |
| SeverityLevel | tinyint | N | CHECK 0..3 | Rubric, not general truth |
| ValidationStatus | varchar(24) | NN | IX | Validated/Reviewed/Stale |
| CreatedAt | datetime2(3) | NN | — | Evidence creation |

UQ(ProblemId,ContentVersionId,AnalysisId,EvidenceType,Field,SpanStart,SpanEnd). UI resolve excerpt từ version, không lưu thêm quote copy. Queries dedupe theo **ContentId**, không count nhiều spans/analyses như nhiều comments. Account và thread join từ Contents/Comments, model không tạo counts.

### ProblemSignals

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id / ProblemId / RunId | bigint | NN | PK, FKs | Snapshot scope |
| SignalCode | varchar(64) | NN | UQ(ProblemId,RunId,SignalCode) | Frequency/ConfirmationAccounts/... |
| Value / Numerator / Denominator | decimal(19,6) / bigint / bigint | N | — | Unknown hoặc rate/counter |
| Unit / MethodVersion | varchar(32) / varchar(64) | NN | — | Không trộn tiền/thời gian |
| WindowStart / WindowEnd | datetime2(3) | N | IX window | Time scope |
| ComputedAt / Status | datetime2(3) / varchar(24) | NN | — | Fresh/Stale/InsufficientData |

### Entities và EntityMentions

| Table.Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Entities.Id | bigint | NN | PK | Entity key |
| Entities.Kind | varchar(24) | NN | IX | Product/Company/Service/Location/Need/Solution |
| Entities.CanonicalName | nvarchar(500) | N | IX nonunique | Tên trùng không đủ để merge |
| Entities.NormalizedKey | varchar(200) | N | IX nonunique | Candidate resolution |
| Entities.CreatedByRunId | bigint | NN | FK | Provenance |
| EntityMentions.Id | bigint | NN | PK | Mention key |
| EntityMentions.EntityId / ContentVersionId / AnalysisId | bigint | NN | FKs, IX entity | Evidence for entity |
| EntityMentions.Field / SpanStart / SpanEnd | varchar(16) / int / int | NN | CHECK | Source span |
| EntityMentions.Status | varchar(24) | NN | — | Validated/Stale |

Need/Solution nodes có thể là paraphrase: dùng ProblemEvidence làm grounding cho relation; không bịa literal mention nếu không có span. Không tạo unique name làm một công ty duy nhất toàn thế giới.

### SemanticRelations / RelationEvidence

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| SemanticRelations.Id | bigint | NN | PK | Semantic edge |
| FromProblemId / FromEntityId | bigint | N / N | FKs; IX | Đúng một from endpoint, CHECK XOR |
| ToProblemId / ToEntityId | bigint | N / N | FKs; IX | Đúng một to endpoint, CHECK XOR |
| RelationType | varchar(32) | NN | — | Requires/Addresses/MentionsRelatedProduct |
| RunId / Status | bigint / varchar(24) | NN / NN | FK, IX | Analysis provenance và validation |
| RelationEvidence.RelationId / ProblemEvidenceId | bigint / bigint | NN | Composite PK, FKs | Mỗi semantic edge có evidence |

Kiểm tra domain của RelationType bằng service/constraint khi feasible. Structural edges Author→Content, Comment→Parent, Post→Community derive từ FK, không nhân bản ở đây. Comment→Supports/Contradicts→Problem derive từ ProblemEvidence. Mô hình này ít bảng hơn generic graph Nodes/Edges và giữ FK thật; thêm generic graph storage chỉ khi query patterns chứng minh cần.

## Search và lifecycle

### SearchDocuments

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| ContentId | bigint | NN | PK/FK; unique FT key | Một doc/post hoặc comment |
| ContentVersionId | bigint | NN | FK | Index đúng version |
| ThreadPostId | bigint | NN | FK Posts, IX | Group results |
| BodyText / TitleText | nvarchar(max) / nvarchar(1000) | N / N | FT | Comment body trực tiếp; title chỉ ở post document |
| Language | varchar(16) | N | — | Tokenization/search scope |
| SourceCreatedAt / IndexedAt | datetime2(3) | N / NN | IX time | Search date và freshness |
| IndexVersion | varchar(64) | NN | — | Rebuild tracking |

Không copy post title/body vào tất cả comment documents. Query post context riêng; result projection load title/ancestors. Corpus đầu tiên English chọn word breaker English và benchmark; Vietnamese query→English corpus cần translation/semantic path sau này, không hứa lexical FTS tự cross-lingual.

Deletion: transaction đổi Availability, xóa SearchDocuments text/row và đánh stale dependency. Do full-text population có độ trễ, search query **luôn join Contents.Availability=Available, current version và expiry** trước khi trả; tránh stale index phục vụ text cũ. Highlighter HTML-encode, không render raw Reddit HTML.

### DeletionLedger

| Column | Type | Null | Index | Purpose |
|---|---|---|---|---|
| Id / SourceId | bigint / smallint | NN / NN | PK; FK | Deletion action |
| TargetInternalId / TargetKind | bigint / varchar(24) | N / NN | IX | Minimal restore suppression pointer |
| Reason / State | varchar(64) / varchar(24) | NN / NN | IX(State,ObservedAt) | SourceDeleted/Expired/PermissionRevoked; Queued/Purged |
| ObservedAt / CompletedAt | datetime2(3) | NN / N | — | Timeliness audit |
| PolicyVersion | varchar(64) | NN | — | Which lifecycle rule |

Ledger không lưu lại text, username hay quote đã xóa. Hạn giữ minimal suppression metadata và backup procedure phải theo hợp đồng; nếu không được giữ external identity thì không giữ nó dưới dạng hash để lách yêu cầu. Sau restore, đối chiếu ledger nội bộ, expire nội dung và reconciliation trước khi mở traffic.

## Constraints và transaction boundaries cần triển khai

1. Unique source IDs bảo đảm ingestion idempotent; PostgreSQL-style `ON CONFLICT` không phải syntax SQL Server. Dùng transaction/update-then-insert có xử lý unique violation; không dựa vào check-then-insert ngoài transaction.
2. Subtype Contents.Kind/Post/Comment và cross-source FK phải được enforce bằng SQL constraints bổ sung hoặc guarded ingestion service + integration tests. Không cho arbitrary writes bỏ qua invariant.
3. Foreign keys NO ACTION tại cây comment/graph để tránh multiple cascade paths SQL Server và không xóa replies hợp lệ theo parent; DataLifecycle service chạy purge theo dependency order.
4. Analysis publish kiểm tra current versions, expiry, revoked permission lần cuối trong transaction; không publish một job bắt đầu trước deletion nhưng kết thúc sau nó.
5. Search index và analytics có thể eventually consistent nhưng visibility gate/deletion phải chặn ngay. Stale insight không xuất như fresh.
6. Gold/evaluation fixture đặt source riêng. Không đếm fixture cùng live Reddit corpus.
7. Optional Embeddings ở MVP 2: `ContentVersionId, ModelVersion, Dimensions, Vector varbinary(max), CreatedAt, ExpiresAt`, unique phiên bản/model; migrate native vector chỉ sau khi xác minh SQL feature. Same deletion dependency như search.

## Truy vấn chuẩn để tránh số liệu sai

* EvidenceCount = COUNT DISTINCT ContentId join validated evidence/current accessible versions.
* ConfirmationAccounts = COUNT DISTINCT AuthorId với SelfReported=true, AuthorId không null, đúng ProblemId và run scope; không dùng số rows evidence.
* ThreadCount = COUNT DISTINCT resolved PostId; thêm root Post evidence đúng thread; không cộng mỗi sub-thread thành thread độc lập.
* UnknownAuthorContents = COUNT DISTINCT ContentId có AuthorId null; không cộng nó vào known participants rồi gọi unique users.
* Graph depth chỉ từ resolved paths, trả known-path coverage; partial ingestion có `UnresolvedCount`, không che bằng depth=0.
* Frequency dùng denominator selected/classified đã công bố; `minSourceScore` filter làm thay đổi population nên analytics phải lưu filter revision.

Schema đủ cho MVP 0 nhưng có thể triển khai theo migration increments: identity/tree → search/metrics → filtering/runs/evidence → graph/lifecycle. Không cần build multi-tenant permissions hay mọi connector ngay trong ngày đầu.

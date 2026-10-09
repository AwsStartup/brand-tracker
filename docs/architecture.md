# Kiến trúc MVP và ranh giới mở rộng

Trạng thái: đã có contracts, hai adapter Reddit, metrics calculator, EF migrations/queue repository
và website Blazor SSR preview. Chưa có luồng ingestion → classifier → dashboard qua DB.

```mermaid
flowchart LR
  UI[Web / Dashboard] --> API[Application]
  API --> DB[(PostgreSQL)]
  DB --> W[Worker + durable jobs]
  W --> R[Reddit adapter từ repo mẫu]
  W --> I[Import / fixture adapter]
  R --> N[Normalized documents + provenance]
  I --> N
  N --> A[Target relevance + sentiment]
  A --> M[Deterministic metrics]
  M --> UI
  M --> E[Template report + evidence]
```

## Module

Domain: types và invariants thuần. Application: use cases/contracts. Infrastructure: persistence,
jobs, crawler adapters, classifier provider. Web: API/UI. Worker: background execution.
Domain không reference các layer ngoài; Application chỉ reference Domain.

Một PostgreSQL và hai process Web/Worker; job transaction không giữ mở khi gọi network.
Queue at-least-once, idempotent consumers, lease token + fencing và bounded retry.
Không chạy crawl trong HTTP request/Blazor circuit. Database implementation dùng EF Core/Npgsql
được xác minh ở task persistence; hiện chưa thêm packages không dùng.

## Extension contracts và implementation

`ISocialConnector`: capabilities/readiness, search và thread fetch, cursor và stop reason.
Public JSON và Arctic Shift implement contract; không có live verification.
`ISentimentClassifier`: target + text + context + version → labels + evidence + review reasons.
`MetricCalculator`: effective annotations + scope/cutoff → snapshot value; chưa persist immutable history.
`IReportSummarizer`: tùy chọn sau MVP; không được tự tính số liệu.

Không truyền HTML/Reddit-specific DTO vào Domain. Các connector sau tái sử dụng normalized contract,
nhưng giữ metric availability và semantics riêng; không ép Reddit score thành likes.

## Dữ liệu và bảo mật

Tenant/brand → query version → run/source → canonical document/revision → annotation version
→ metric snapshot → report/evidence. Mỗi liên kết scope tenant; unique source IDs chống trùng.
Ingestion và downstream enqueue trong cùng transaction. Source deletion invalidates evidence.
Raw/text/author fields tối thiểu; không xây hồ sơ cá nhân người bình luận.

UI đã là website Blazor static SSR, metrics từ fixture và form contract check. DB auth/real dashboard để member tiếp tục.
AWS hosting: ECS Fargate + ECR + RDS + ALB HTTPS; [deployment](aws-deployment.md).
ADR: [0001](decisions/0001-reddit-first.md), [0002](decisions/0002-delivery.md), [0003](decisions/0003-member-foundation-aws.md).

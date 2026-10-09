# Test strategy và Definition of Done

## Checks đã có trong foundation

Repository validation, locked restore, Release build, web smoke (Blazor HTML, live 200, ready 503),
Docker Compose, schema checks và CloudFormation lint. Test project BrandTracker.Tests có contract/metrics/adapter tests,
và Category=Postgres cho concurrency/idempotency/fencing/rollback/retry trên database thật.
Browser local kiểm tra desktop/mobile, CSS, form valid/invalid và không overflow.
Full nghiệp vụ auth/crawl→persist→classifier→dashboard chưa có E2E; quality AI chưa đo.

## Checks phải thêm cùng implementation

| Boundary | Test bắt buộc | Owner |
|---|---|---|
| Ingestion | duplicate batch, malformed envelope, null/zero, source ID, edit/delete | SE |
| Queue trên PostgreSQL thật | concurrent claim, expired lease fencing, crash before/after commit, bounded retry | Leader |
| Authorization | tenant A không đọc/sửa/run/export/report B; role Viewer read-only | SE + Leader |
| Reddit contract | pagination, more/replies, removed/deleted, 429/challenge, invalid parser | Leader |
| Classifier | target mismatch, mixed, negation, context, unknown, injection treated as data | AI |
| Metrics | denominator 0, dedup, unknown exclusions, snapshot cutoff | Leader + AI |
| UI/E2E | create target → import/crawl → worker → dashboard → evidence → review | SE |
| Recovery/deletion | retries không double count; deleted evidence invalidated | Leader |

Không dùng in-memory DB để kết luận locking PostgreSQL đúng. Contract fixtures không chứng minh live access.
Golden labels không lấy từ chính classifier đang test. Không viết test chỉ để chứng minh constant scaffold.

## MVP Done

- [ ] Fresh setup Web/Worker/PostgreSQL + migration một lần.
- [ ] Hai tenants và roles, isolation pass.
- [ ] Target Company/PublicFigure + aliases/query version.
- [ ] Leader tích hợp crawler mẫu; scope và live status trung thực.
- [ ] Ingestion + durable jobs, idempotency/recovery.
- [ ] Target sentiment, metrics chính xác, dashboard/evidence.
- [ ] Human review + audit/revision và template report.
- [ ] Tests, evaluation report, demo script và runbooks khớp implementation.
- [ ] Leader nghiệm thu limitations và pilot readiness.

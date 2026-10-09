# Implementation status

Cập nhật: 09/10/2026. Phạm vi: khởi tạo dự án Reddit MVP theo yêu cầu chủ dự án.

## Completed

- Scope Reddit-first, ownership nhóm 3 người, business/AI/crawl rules và kiến trúc có ADR.
- 30 GitHub issues, 5 milestones, labels, acceptance/dependencies; source JSON và sync script.
- .NET 10.0.401 solution gồm Domain/Application/Infrastructure/Web/Worker; chưa có business implementation.
- Host liveness và readiness trung thực; Docker Compose PostgreSQL/Web/Worker scaffold.
- Workflow CI, issue-status, manual container delivery; templates, CODEOWNERS, Dependabot.

## Validation

- Local restore và Release build pass với SDK 10.0.401 cô lập; 0 warnings/errors.
- Local repository checks, locked restore và web smoke pass (live 200, ready 503, foundation).
- Actionlint 1.7.12 pass cho cả 3 workflows; binary đối chiếu checksum từ release.
- GitHub CI pass: repository checks, build/host smoke và container smoke trên Ubuntu.
  [Run kiểm tra bootstrap](https://github.com/AwsStartup/brand-tracker/actions/runs/37882680851).
  Docker Compose đã build/start PostgreSQL, Web, Worker và kiểm tra trạng thái thành công.
- PR khởi tạo: [#31](https://github.com/AwsStartup/brand-tracker/pull/31).
- Manual GHCR delivery đã cấu hình; chưa chạy publish. Chưa có deployment target.
- Docker local: chưa chạy vì máy không có Docker.
- Unit/integration/E2E business tests: chưa có; không tuyên bố pass.
- Live Reddit crawl / sentiment accuracy / performance / production deploy: chưa kiểm tra hoặc chưa triển khai.

## Chưa triển khai

Persistence/migrations, tenancy/authentication, durable queue, target/query UI/API, import,
crawler adapter, classifier, metrics, dashboard, review, report và source deletion.
Các task tương ứng trong backlog, không đóng chỉ vì đã có scaffold.

## Blockers và quyết định chờ

- Leader sẽ cung cấp URL/commit repo crawler mẫu ở #5 rồi tự tích hợp ở #13.
- AI member chưa assignable trên GitHub; SE hiện read-only; leader xử lý ở #3.
- Branch protection repo private bị GitHub từ chối do gói hiện tại; chưa enforced.
- Deployment target, production identity/secrets, source rights và pilot chưa được chọn/xác minh.

## Tiếp theo

1. Leader: #2 business/ICP, #3 quyền nhóm, #4 contracts, #5 crawler audit.
2. SE: #6 database, #7 tenant và #8 target/query sau contracts.
3. AI: #9 annotation guide, #10 dataset; classifier/evaluation theo dependency.

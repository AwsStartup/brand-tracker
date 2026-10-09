# Implementation status

Cập nhật: 09/10/2026. Phạm vi: nền cho member + website ASP.NET Core/Blazor + AWS deployment artifacts.

## Completed

- Scope Reddit-first, ownership nhóm 3 người, business/AI/crawl rules và kiến trúc có ADR.
- 36 GitHub issues (30 task ban đầu + 6 task con của leader), 5 milestones, labels, acceptance/dependencies; source JSON và sync script.
- .NET 10.0.401 solution: Domain/Application/Infrastructure/Web/Worker/DeveloperCli và test project.
- C# contracts, ingestion JSON Schema/validator, synthetic fixtures; không nhận tenant từ payload.
- Reddit public JSON và Arctic Shift adapters, HTTP allowlist/timeout/retry, bounded collection; chưa live test.
- MetricCalculator theo target/tenant/version, denominator đúng và dedup; chưa persist snapshots.
- PostgreSQL queue repository + EF migrations: idempotency, concurrent claim, lease fencing, receipt transaction và bounded retry.
- Blazor SSR website: synthetic dashboard, evidence và contract form; shared data-protection key store khi cấu hình DB.
- AWS CloudFormation ECS/ECR/RDS/ALB/Secrets Manager, CA bundle, manual OIDC delivery; chưa provision/deploy.
- Hướng dẫn member-start/contracts và audit 14 repo; ba repo Reddit đã đọc sâu.

## Validation

- Local restore và Release build pass với SDK 10.0.401 cô lập; 0 warnings/errors.
- Local repository checks, locked restore, web smoke, JSON Schema và actionlint pass.
- 27 unit/contract/metrics/adapter tests và 7 PostgreSQL integration tests pass trên GitHub CI.
- Browser local pass: desktop/mobile, CSS, 7 evidence rows, valid/invalid form POST, không overflow hoặc page errors.
- CloudFormation templates pass cfn-lint 1.57.2; chưa kiểm tra deploy thực trên AWS.
- [PR #35](https://github.com/AwsStartup/brand-tracker/pull/35): [CI run 37890914640](https://github.com/AwsStartup/brand-tracker/actions/runs/37890914640) pass cả repository/build/PostgreSQL/container tại code commit c2f6cfc.
- Container smoke đã chạy migration image trên PostgreSQL thật, khởi động Web với DB key store, kiểm tra serving health, HTML và CSS. PR #35 được thay bằng #42 theo yêu cầu tách commit; #42 chờ review, chưa merge main.
- GHCR/AWS delivery đã cấu hình, chưa publish hoặc deploy.
- Docker local: chưa chạy vì máy không có Docker.
- Full domain E2E/auth/AI evaluation chưa có; không tuyên bố toàn MVP pass.
- Live Reddit crawl / sentiment accuracy / performance / production deploy: chưa kiểm tra hoặc chưa triển khai.

## Chưa triển khai

Domain persistence cho target/document/annotations, tenancy/authentication, queue dispatcher/handlers/fairness,
target/query UI/API, import staging, full pagination/checkpoint, classifier, persisted metric/report snapshots,
human review, source deletion và end-to-end pipeline trên website.
Các task tương ứng trong backlog, không đóng chỉ vì đã có scaffold.

## Blockers và quyết định chờ

- Repo URLs đã được cung cấp/audit. Commercial/storage/AI rights và live verification vẫn chưa xác minh (#5/#27).
- Cả SE/AI đã assignable và có issue đúng owner; quyền vẫn read-only, leader xử lý ở #3.
- Branch protection repo private bị GitHub từ chối do gói hiện tại; chưa enforced.
- AWS target đã chọn; account/region/domain/VPC/ACM, identity/secrets, source rights và pilot chưa được chọn/xác minh.

## Tiếp theo

1. SE: đọc member-start.md và contracts.md, mở rộng #6 domain DB rồi #7 tenant/#8 query.
2. AI: #9/#10 và ISentimentClassifier; baseline/evaluation độc lập, không dùng fixture labels như model output.
3. Leader: review foundation, #12 dispatcher, #14 checkpoint/limits, #18 AI gate, #26 AWS bootstrap khi có cấu hình và budget.
4. #4/#5/#12/#13/#19/#20/#26 chưa tự đóng: còn review, integration hoặc acceptance khác chưa hoàn tất.

## Tách task theo yêu cầu

Nhánh `feat/4-huyplay-task-commits` thay thế PR #35; giữ nhánh cũ để đối chiếu.
7 commit implementation theo #4/#5/#12/#19/#13/#36/#26 và commit bàn giao/backlog riêng.
Xem [commit map và thứ tự tiếp theo](planning/huyplay-next.md). Code không thay đổi so với e914d16; trạng thái nghiệp vụ vẫn như trên.

PR thay thế: [#42](https://github.com/AwsStartup/brand-tracker/pull/42). CI ở PR hiện tại là nguồn kiểm chứng commit mới nhất.

# CI/CD và GitHub automation

## CI hiện thực

`.github/workflows/ci.yml` chạy push main, PR vào main, manual và reusable call.
Nhánh công việc dùng PR trigger để tránh chạy trùng cả push và PR trên mỗi commit.
Không dùng paths filter để tránh required checks bị pending khi chỉ sửa docs.

| Job | Kiểm tra | Điều chưa chứng minh |
|---|---|---|
| Repository checks | File nền tảng, backlog DAG, project dependencies, SHA pins, JSON, whitespace | Chất lượng nghiệp vụ |
| Build and host smoke | SDK pin, locked restore, Release build, Blazor render, unit/contract/metrics/adapter tests | Classifier quality, tenant API |
| PostgreSQL queue integration | EF migrations, concurrent claims, fencing, retry, transaction rollback | Full worker dispatcher và domain ingestion |
| Container smoke | Docker build Web/Worker, PostgreSQL healthy, hosts khởi động | Migrations/integration logic chưa tồn tại |

Stable job names dùng cho branch protection khi gói GitHub hỗ trợ. Main hiện chưa protected:
GitHub API trả 403 yêu cầu nâng gói hoặc đổi visibility. Không tự đổi visibility/mua gói.
CodeQL/private code scanning chưa cấu hình vì chưa xác minh entitlement; không gọi đã scan security.
Dependabot mở PR GitHub Actions/NuGet/Docker hằng tuần; vẫn cần review và CI.

## Delivery hiện thực

Workflow `Deliver containers`, manual `workflow_dispatch`, chỉ main; không nhận shell command/tag từ user input.
`verify` gọi lại CI cùng revision. `publish` chạy sau verify và có `packages: write` tại riêng job.
Images: `ghcr.io/awsstartup/brand-tracker-web:<40-char-commit-sha>` và tương tự `-worker`.
OCI source/revision labels; runtime non-root; multistage build; `.dockerignore` hạn chế context.
Runtime image dùng .NET 10 servicing tag để nhận bản vá khi rebuild; chưa pin digest hoặc SBOM/signing.
Đây là continuous delivery nền tảng, **không phải đã deploy production**.

Chạy khi owner muốn publish:

```bash
gh workflow run delivery.yml --repo AwsStartup/brand-tracker --ref main
gh run list --repo AwsStartup/brand-tracker --workflow delivery.yml
```

GHCR dùng GITHUB_TOKEN; không thêm PAT nếu không cần. Tôn trọng visibility riêng tư của package;
nếu org chặn packages, ghi blocker, không công khai image để bypass.

## Staging/production — chưa triển khai

Task #26 đã chọn AWS ECS Fargate/RDS theo yêu cầu; CloudFormation và AWS delivery/OIDC đã có.
Xem docs/aws-deployment.md. Chưa chọn account/region/domain và chưa chạy provisioning/deployment.
Trước deploy cần environment separation, leader/reviewer gate phù hợp gói GitHub, backup,
migration runner một lần, readiness thật, smoke và rollback về image digest đã xác minh.
Schema rollback không được giả định an toàn: ưu tiên backward-compatible migrations và forward fix.
Không giữ deployment workflow giả với SSH secret/host chưa tồn tại.

## Issue automation

`Issue status`: opened/reopened → backlog nếu chưa có trạng thái; closed/completed → done;
closed/not-planned → bỏ trạng thái cũ, không gọi done. Manual dispatch reconcile toàn bộ issues.
Blocked/in-progress được nhóm quản lý trên issue, workflow không tự đổi issue đang mở.
Workflow chỉ dùng GitHub API, không checkout/thực thi issue body hoặc đăng comment.
Milestones/labels/backlog tạo qua `scripts/sync_backlog.py`; không có GitHub Project board.

## Security và chi phí

Least privilege, action SHA pin, checkout không lưu token, timeout và CI cancellation.
Không dùng pull_request_target, không đưa issue title/body vào shell code. Build PR không có publish token.
Không cung cấp live Reddit/LLM secrets cho PR. CI chỉ synthetic/infrastructure, không crawl Reddit.
Repo private dùng quota Actions của org; giới hạn jobs/timeouts, không tự mua thêm quota.

Nguồn đã kiểm tra ngày 09/10/2026:
[GitHub secure workflows](https://docs.github.com/en/actions/reference/security/secure-use),
[GHCR publishing](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images),
[branch protection](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).

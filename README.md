# Brand Tracker — Reddit MVP

[![CI](https://github.com/AwsStartup/brand-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/AwsStartup/brand-tracker/actions/workflows/ci.yml)

Theo dõi doanh nghiệp hoặc cá nhân công chúng trên Reddit; phân tích khen/chê đúng đối tượng,
hiển thị số liệu cùng dẫn chứng và giới hạn mẫu. Mạng xã hội khác và metrics nâng cao để sau MVP.

**Website C# ASP.NET Core 10 + Blazor**, deploy target **AWS ECS Fargate + RDS PostgreSQL**.
Đã có **nhập URL Reddit → queue/worker → lưu bài/comment/reply và checkpoint vào PostgreSQL**
trên `/reddit` có operator login. Trang `/` giữ dashboard synthetic, chưa nối classifier/analytics.
Xem [cấu hình và chạy URL collection](docs/reddit-url-collection.md).

Crawler dùng **Reddit public JSON không OAuth**, theo phương thức của
[easy-reddit-downloader](https://github.com/josephrcox/easy-reddit-downloader/tree/a4f452cde63a80e3be5f936b69a11abb9cde2f76),
triển khai bằng C#. Không cần Reddit client ID/secret/token/cookie; operator login chỉ bảo vệ website.

URL live người dùng cung cấp bị Reddit trả 403 trong môi trường hiện tại: website lưu blocked/AccessDenied,
không giả nhận đã thu thập được nội dung. Connector chưa Ready. [Audit nguồn](docs/references/audit.md).

## Bắt đầu theo vai trò

| Người | Công việc đầu tiên | Trách nhiệm xuyên suốt |
|---|---|---|
| @huyplay | #2 business, #3 quyền nhóm, #4 contracts, #5 audit crawler | Kiến trúc, crawl, AI quality, business model, security, release |
| @khanhvuong2005 | #6 persistence, #7 tenant, #8 target/query | Engineering API/UI/data và E2E |
| @hoangnhhse183877 | #9 annotation guide, #10 dataset | Target relevance, sentiment, evaluation dưới review của leader |

[38 issues và dependencies](docs/planning/backlog.md) · [Milestones](https://github.com/AwsStartup/brand-tracker/milestones)
· [Quy tắc nhóm](docs/team.md) · [Đóng góp](CONTRIBUTING.md)

## Chạy website local

Cần SDK đúng `global.json`: .NET **10.0.401**. SDK 10.0.301 cũ trên máy không được chọn vì đã pin version.

```powershell
dotnet restore BrandTracker.slnx --locked-mode
dotnet build BrandTracker.slnx -c Release --no-restore
dotnet test BrandTracker.slnx -c Release --no-build --filter 'Category!=Postgres'
python scripts/check_repository.py
python scripts/smoke_web.py
dotnet run --project src/BrandTracker.Web -c Release --no-build --no-launch-profile --urls http://127.0.0.1:5080
```

Mở `http://127.0.0.1:5080`: dashboard preview, evidence table và form validation chạy bằng Blazor SSR.
`/api/v1/status`: foundation status. `/health/live` trả 200; `/health/serving` dùng cho ALB;
`/health/ready` vẫn trả 503 vì nghiệp vụ chưa nối đầy đủ.
Worker chạy riêng bằng `dotnet run --project src/BrandTracker.Worker`; bật `Reddit__Enabled=true` và cấu hình DB để xử lý job URL.

Trên máy khởi tạo đã cài SDK cô lập vào `%LOCALAPPDATA%\BrandTracker\dotnet`, không đổi SDK hệ thống.
Trong PowerShell có thể chọn nó trước khi chạy các lệnh trên:

```powershell
$env:PATH = (Join-Path $env:LOCALAPPDATA 'BrandTracker/dotnet') + ';' + $env:PATH
```

## Docker Compose

```powershell
Copy-Item .env.example .env
# Sửa POSTGRES_PASSWORD trong .env chỉ dùng local.
docker compose up --build -d --wait
docker compose logs -f web worker
docker compose down
```

Web: `http://127.0.0.1:8080`. PostgreSQL bind loopback cổng 5432; có persistent volume.
Compose Web mặc định dùng fixture, chưa cấu hình DB. Đã có migration cho jobs/receipts/DataProtection keys;
chạy CLI `migrate` trước khi cấu hình Web key store/collection. Compose mặc định vẫn preview; xem docs/reddit-url-collection.md để bật operator và worker.
`docker compose down` giữ dữ liệu; không dùng `--volumes` nếu muốn giữ DB local.
Docker chưa có trên máy khởi tạo; container verification chạy bằng GitHub Actions.

## Kiểm tra và delivery

CI kiểm tra dependency graph của backlog, project boundaries, pin SHA workflows, JSON,
locked restore, Release build, web smoke, Docker Compose, contract/metrics/adapter tests và queue integration
trên PostgreSQL thật, JSON Schema và CloudFormation lint. Full nghiệp vụ E2E vẫn ở [BT-024](https://github.com/AwsStartup/brand-tracker/issues/24).

[Deliver containers](https://github.com/AwsStartup/brand-tracker/actions/workflows/delivery.yml)
là workflow thủ công, chỉ chạy main, chạy lại CI rồi publish Web/Worker lên GHCR theo commit SHA.
Workflow `AWS delivery` bổ sung ECR images/digests và rollout Web bằng OIDC vào ECS staging đã provision.
CloudFormation templates nằm trong infra/aws. Chưa provision hay deploy AWS; cần account/region/VPC/ACM và review chi phí.
Xem [AWS deployment](docs/aws-deployment.md), [CI/CD](docs/cicd.md) và [runbook](docs/runbook.md).

## Công cụ dành developer

```powershell
dotnet run --project src/BrandTracker.DeveloperCli -- demo
dotnet run --project src/BrandTracker.DeveloperCli -- validate fixtures/synthetic/valid-envelope.json
# Thu thập có chủ đích khi đã xác minh phạm vi nguồn; output local-data không commit:
# dotnet run --project src/BrandTracker.DeveloperCli -- collect public <subreddit> '<query>' local-data/new-run.json
# dotnet run --project src/BrandTracker.DeveloperCli -- collect archive <subreddit> '<query>' local-data/archive-run.json
```

CLI không thay website. Collection mặc định giới hạn 5 posts, 2 pages, 50 documents/thread, timeout 3 phút;
public source bị chặn sẽ dừng, không tự fallback/bypass. Tạo thư mục output trước; file mới không overwrite.

[Hướng dẫn bắt đầu cho member](docs/member-start.md) · [Contracts](docs/contracts.md)

## Tài liệu

- [Scope Reddit-first và nghiệm thu](docs/mvp-scope.md)
- [Kiến trúc](docs/architecture.md), [ADR](docs/decisions/0001-reddit-first.md)
- [Connector readiness](docs/connector-capabilities.md), [metrics](docs/metrics.md)
- [AI evaluation](docs/ai-evaluation.md), [testing](docs/testing.md), [business model](docs/business-model.md)
- [Trạng thái thực tế](docs/IMPLEMENTATION_STATUS.md), [security](SECURITY.md)
- [Đặc tả gốc của chủ dự án](BrandTracker-Codex-Senior-Implementation.md): giữ nguyên để tham chiếu;
  scope mới trong `docs/mvp-scope.md` có ưu tiên cho MVP hiện tại.

Không có giấy phép open-source do chủ dự án lựa chọn; không tự thêm license cho code hoặc dữ liệu nguồn.

[Task/commit của huyplay và thứ tự triển khai tiếp](docs/planning/huyplay-next.md).

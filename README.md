# Brand Tracker — Reddit MVP

[![CI](https://github.com/AwsStartup/brand-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/AwsStartup/brand-tracker/actions/workflows/ci.yml)

Theo dõi doanh nghiệp hoặc cá nhân công chúng trên Reddit; phân tích khen/chê đúng đối tượng,
hiển thị số liệu cùng dẫn chứng và giới hạn mẫu. Mạng xã hội khác và metrics nâng cao để sau MVP.

**Hiện tại: đã khởi tạo nền tảng, backlog và CI; chưa có crawler, sentiment engine hay dashboard.**
Leader `huyplay` sẽ tích hợp crawler từ repo mẫu không OAuth trong [#5](https://github.com/AwsStartup/brand-tracker/issues/5)
và [#13](https://github.com/AwsStartup/brand-tracker/issues/13). Chưa cung cấp URL repo mẫu; chưa test Reddit live.

## Bắt đầu theo vai trò

| Người | Công việc đầu tiên | Trách nhiệm xuyên suốt |
|---|---|---|
| @huyplay | #2 business, #3 quyền nhóm, #4 contracts, #5 audit crawler | Kiến trúc, crawl, AI quality, business model, security, release |
| @khanhvuong2005 | #6 persistence, #7 tenant, #8 target/query | Engineering API/UI/data và E2E |
| @hoangnhhse183877 | #9 annotation guide, #10 dataset | Target relevance, sentiment, evaluation dưới review của leader |

[30 issues và dependencies](docs/planning/backlog.md) · [Milestones](https://github.com/AwsStartup/brand-tracker/milestones)
· [Quy tắc nhóm](docs/team.md) · [Đóng góp](CONTRIBUTING.md)

## Chạy bộ khung local

Cần SDK đúng `global.json`: .NET **10.0.401**. SDK 10.0.301 cũ trên máy không được chọn vì đã pin version.

```powershell
dotnet restore BrandTracker.slnx --locked-mode
dotnet build BrandTracker.slnx -c Release --no-restore
python scripts/check_repository.py
python scripts/smoke_web.py
dotnet run --project src/BrandTracker.Web --no-launch-profile --urls http://127.0.0.1:5080
```

Mở `http://127.0.0.1:5080`: trạng thái foundation JSON, chưa phải UI sản phẩm.
`/health/live` trả 200; `/health/ready` cố ý trả 503 vì persistence/processing chưa triển khai.
Worker host chạy riêng bằng `dotnet run --project src/BrandTracker.Worker`; chưa xử lý job.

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
**Web/Worker hiện chưa dùng database**; Compose chỉ dựng hạ tầng. Chưa có migration/seed/domain data.
`docker compose down` giữ dữ liệu; không dùng `--volumes` nếu muốn giữ DB local.
Docker chưa có trên máy khởi tạo; container verification chạy bằng GitHub Actions.

## Kiểm tra và delivery

CI kiểm tra dependency graph của backlog, project boundaries, pin SHA workflows, JSON,
locked restore, Release build, web smoke, Docker Compose/PostgreSQL/worker smoke.
Chưa có business tests; [BT-024](https://github.com/AwsStartup/brand-tracker/issues/24) bổ sung sau implementation.
Không dùng một `dotnet test` không có test project để báo MVP pass.

[Deliver containers](https://github.com/AwsStartup/brand-tracker/actions/workflows/delivery.yml)
là workflow thủ công, chỉ chạy main, chạy lại CI rồi publish Web/Worker lên GHCR theo commit SHA.
Chưa cấu hình staging/production deployment; chưa có đích deploy hoặc production secrets.
Xem [CI/CD](docs/cicd.md) và [runbook](docs/runbook.md).

## Tài liệu

- [Scope Reddit-first và nghiệm thu](docs/mvp-scope.md)
- [Kiến trúc](docs/architecture.md), [ADR](docs/decisions/0001-reddit-first.md)
- [Connector readiness](docs/connector-capabilities.md), [metrics](docs/metrics.md)
- [AI evaluation](docs/ai-evaluation.md), [testing](docs/testing.md), [business model](docs/business-model.md)
- [Trạng thái thực tế](docs/IMPLEMENTATION_STATUS.md), [security](SECURITY.md)
- [Đặc tả gốc của chủ dự án](BrandTracker-Codex-Senior-Implementation.md): giữ nguyên để tham chiếu;
  scope mới trong `docs/mvp-scope.md` có ưu tiên cho MVP hiện tại.

Không có giấy phép open-source do chủ dự án lựa chọn; không tự thêm license cho code hoặc dữ liệu nguồn.

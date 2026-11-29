# BrandTracker

**Theo dõi vấn đề thương hiệu · Đối chiếu bằng chứng gốc · Đề xuất cải thiện kiểm chứng được · Quản trị CRM & Hạ tầng AWS Multi-AZ**

[![.NET 10](https://img.shields.io/badge/.NET-10.0-512BD4?logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Web%20%2B%20Admin-3178C6?logo=typescript&logoColor=white)](frontend/)
[![SQL Server](https://img.shields.io/badge/SQL%20Server-2019%2B%20%2F%20RDS%20Multi--AZ-CC2927?logo=microsoftsqlserver&logoColor=white)](infra/aws/cloudformation-commercial.yaml)
[![AWS ap-southeast-1](https://img.shields.io/badge/AWS-ap--southeast--1%20Multi--AZ-FF9900?logo=amazonaws&logoColor=white)](docs/operations/aws-deployment-guide.vi.md)
[![Admin Portal](https://img.shields.io/badge/Admin-Metronic%209.5%20Tailwind%20v4-0F172A)](frontend/admin/)
[![Web Product](https://img.shields.io/badge/Web-Metronic%208.2%20Bootstrap%205-2563EB)](frontend/web/)

> **BrandTracker** thu gom bài viết, bình luận và hội thoại công khai về **thương hiệu, doanh nghiệp và cá nhân có thương hiệu**; tách bạch quan sát thực tế, trích dẫn nguồn gốc, ý kiến phản biện và giải pháp đề xuất để đội vận hành theo dõi và xử lý khép kín trên **Native CRM**.  
> *(Khám phá ý tưởng startup và nghiên cứu thị trường tổng quát nằm ngoài phạm vi sản phẩm — xem [Phạm vi sản phẩm](docs/product/brandtracker-product-scope.vi.md)).*

---

## Mục lục

- [Kiến trúc Triển khai AWS (Multi-AZ `ap-southeast-1`)](#kiến-trúc-triển-khai-aws-multi-az-ap-southeast-1)
- [15 Dịch vụ AWS & Hệ thống Điều khiển Trực tiếp (`/admin/cloud`)](#15-dịch-vụ-aws--hệ-thống-điều-khiển-trực-tiếp-admincloud)
- [Kiến trúc Ứng dụng & Tính năng Cốt lõi](#kiến-trúc-ứng-dụng--tính-năng-cốt-lõi)
- [Cấu trúc Thư mục Dự án](#cấu-trúc-thư-mục-dự-án)
- [Chạy Local (Windows / macOS Docker)](#chạy-local-windows--macos-docker)
- [Triển khai Lên AWS Production](#triển-khai-lên-aws-production)
- [Kiểm thử & Kiểm định Chất lượng (SQL · Unit · Playwright · Astryx UI QC)](#kiểm-thử--kiểm-định-chất-lượng)
- [Tài liệu Kỹ thuật Liên quan](#tài-liệu-kỹ-thuật-liên-quan)

---

## Kiến trúc Triển khai AWS (`Multi-AZ ap-southeast-1`)

Hạ tầng thương mại định nghĩa tại [`infra/aws/cloudformation-commercial.yaml`](infra/aws/cloudformation-commercial.yaml) triển khai trên **2 Availability Zones** tại vùng **`ap-southeast-1` (Singapore)** với **74 tài nguyên AWS**, tách lớp mạng rõ ràng (`Public Subnets` → `Private App Subnets` → `Isolated Private DB Subnets`), tự động dự phòng `Crawl Primary / Backup`, chia sẻ khóa phiên `DataProtection` trên Amazon EFS mã hóa KMS và kiểm soát chi phí bằng AWS Budgets + cầu chì ngân sách AI thời gian thực.

![BrandTracker AWS Multi-AZ Architecture (ap-southeast-1)](docs/architecture/diagrams/brandtracker-aws-architecture.png)

> [Xem bản SVG vector sắc nét](docs/architecture/diagrams/brandtracker-aws-architecture.svg) · [Sơ đồ chi tiết 4 tầng (Network, Runtime, CI/CD)](docs/architecture/diagrams/overview-preview.png) · [Thuyết minh kiến trúc & quy ước SWD](docs/architecture/diagrams/README.md) · [**Hướng dẫn Deploy AWS từng bước**](docs/operations/aws-deployment-guide.vi.md)

### Luồng vận hành & vai trò từng thành phần AWS

| Tầng | Dịch vụ AWS | Vai trò trong hệ thống BrandTracker |
| :--- | :--- | :--- |
| **Biên & Bảo mật (Edge & Security)** | **Amazon CloudFront · AWS WAF · ALB · `X-Origin-Verify`** | Phân phối HTTPS HTTP/2+3, cache asset tĩnh `/assets/*` và `/admin-v95/*`, chặn tấn công lớp 7 và khóa ALB chỉ nhận lưu lượng mang header bí mật từ CloudFront. |
| **Mạng VPC 2-AZ (Network)** | **VPC · NAT Gateway (AZ A/B) · S3 Gateway VPC Endpoint · AWS Cloud Map** | Cô lập ECS App/Crawl trong Private App Subnets và RDS SQL Server trong Isolated Private DB Subnets; đẩy tệp S3 qua Gateway Endpoint miễn 100% phí NAT. |
| **Xử lý & Thu thập (Compute & Crawl)** | **ECS Fargate (`web`, `worker`, `sentiment`, `crawl-primary`, `crawl-backup`)** | API `.NET 10`, Hangfire Scheduler (5 cron jobs), sidecar **ONNX INT8 Sentiment (`:5192`)**, sidecar **E5 Semantic**, cùng 2 cụm thu thập Primary (AZ A) & Backup (AZ B) qua DNS nội bộ `brandtracker.internal`. |
| **Cơ sở dữ liệu & Kho tệp (Data & Storage)** | **Amazon RDS SQL Server (Multi-AZ) · Amazon EFS · Amazon S3 (SSE-KMS)** | RDS lưu dữ liệu nghiệp vụ, CRM, bằng chứng, Hangfire SQL storage; EFS mount ổ khóa `DataProtection` cho đăng nhập không gián đoạn giữa các replica; S3 lưu ảnh bài viết, export & snapshot kiến trúc mã hóa KMS. |
| **Trí tuệ Nhân tạo & Phễu 0-Token (AI/NLP)** | **Amazon Bedrock (`Claude` / `Nova` / `Titan Embed v2`) · `SharedQueryEmbeddingCache`** | Phễu 5 tầng lọc nhiễu cục bộ bằng ONNX INT8 & E5 miễn phí trước khi gọi Bedrock Converse API ký `AwsSigV4`, giúp giảm mạnh chi phí token AI. |
| **Giám sát, Ngân sách & Kiểm toán** | **Amazon CloudWatch · Amazon SNS · AWS Budgets · AWS KMS · Secrets Manager · CloudTrail** | Thu thập log/metrics (`PutMetricData`), cảnh báo SNS khi lỗi ALB 5xx hoặc vượt 80%/100% ngân sách tháng, lưu vết kiểm toán API qua CloudTrail và quản lý secret tập trung. |
| **Email & CI/CD** | **Amazon SES v2 HTTPS API · Amazon ECR · GitHub Actions OIDC** | Gửi email hóa đơn/xác thực trực tiếp qua HTTPS `:443` dùng IAM Task Role (không cần mở cổng SMTP); CI/CD build 4 container theo `@sha256` digest, tự chạy `--migrate` và rollback khi lỗi ([`ecs_rollout.py`](scripts/ecs_rollout.py)). |

---

## 15 Dịch vụ AWS & Hệ thống Điều khiển Trực tiếp (`/admin/cloud`)

Quản trị viên có thể bật/tắt **1 chạm không cần khởi động lại container**, cập nhật khóa bí mật mã hóa `DataProtection` (không bao giờ trả raw secret về client), đồng bộ cache giữa mọi ECS replica tối đa `5 giây`, lưu Snapshot kiến trúc vào S3 và chạy **Kiểm tra trực tiếp (`AwsSigV4` / HTTP Probe)** trên Admin Portal ([`AwsServiceHubPanel.tsx`](frontend/admin/src/configuration/AwsServiceHubPanel.tsx) · [`AwsServiceHubEndpoints.cs`](backend/src/TopProblem.Api/Admin/AwsServiceHubEndpoints.cs)):

1. **Edge & Bảo mật:** `CloudFront CDN & AWS WAF`, `AWS IAM / KMS / Secrets Manager / CloudTrail`, `OAuth 2.0 PKCE (Google & GitHub)`
2. **Compute & Thu thập:** `ECS Fargate API & Hangfire (5 Cron Jobs)`, `Cụm ECS Crawl Primary (AZ A) & Backup (AZ B)`, `7 Nguồn MXH Công khai (YouTube, Facebook, TikTok, Threads, Reddit, ArcticShift, HackerNews)`
3. **AI & Phễu 0-Token:** `Amazon Bedrock (Claude / Nova / Titan)`, `Phễu Local NLP (ONNX INT8 :5192 + E5 Semantic + Shared Vector Cache)`
4. **Dữ liệu & Lưu trữ:** `Amazon RDS SQL Server & Vòng đời Dữ liệu (Full-Text Search / Retention)`, `Amazon S3 Artifact, Media & Snapshot Store (Chuyển nóng Local ↔ S3 SSE-KMS)`
5. **Giám sát & Chi phí:** `Amazon CloudWatch Metrics/EMF`, `Amazon SNS & Ops Webhook`, `AWS Budgets & Cầu chì Ngắt AI Tự động (Hard-Stop VNĐ)`
6. **Email & Thương mại:** `Amazon SES v2 HTTPS / SMTP`, `Cổng Thanh toán Thương mại (VietQR SePay & VNPay)`

---

## Kiến trúc Ứng dụng & Tính năng Cốt lõi

BrandTracker tuân thủ nguyên tắc **Strict Dual-Template Separation** ([`AGENTS.md`](AGENTS.md)) với hai ứng dụng frontend hoàn toàn độc lập phục vụ cùng origin qua ASP.NET Core 10:

| Phân hệ | Đường dẫn & Entrypoint | Công nghệ & Năng lực chính |
| :--- | :--- | :--- |
| **Web Product UI** | `/`, `/brands`, `/crm`, `/collect`, `/conversations`, `/explore`, `/graph`, `/research`, `/pricing`, `/account` (`frontend/web/index.html`) | **Metronic v8.2.0 Bootstrap 5 Demo 10** + TypeScript Modular Build (`77` module). Hỗ trợ thu thập đa nguồn, đồ thị bằng chứng 2D/3D tương tác, phân tích khía cạnh vấn đề thương hiệu + lộ trình 3 mốc thời gian, **Native CRM** riêng theo tài khoản, bảng giá & thanh toán hợp nhất (`SePay VietQR` / `VNPay`) kèm hóa đơn (`Invoice`), và chuyển đổi **Chế độ Cơ bản / Chuyên gia**. |
| **Admin Portal** | `/admin`, `/admin/*`, `/admin/cloud` (`frontend/admin/index.html`) | **Metronic v9.5.0 Tailwind CSS v4 Demo 10** + React 19.3 (Sidebar Obsidian `#13141c` tách biệt hoàn toàn DOM/CSS khỏi Web Product). Quản trị 13 phân hệ: Tổng quan kinh doanh, Khách hàng, Gói dịch vụ & Cổng thanh toán, Đơn hàng, Đối soát chuyển khoản, Nhật ký quản trị, Mô phỏng giá, **AWS & System Service Hub**, Thu thập/Cookie Vault, Nhật ký AI, Đánh giá/Chi phí và Email. |
| **Backend Monolith** | `backend/src/TopProblem.{Core,Infrastructure,Api}` | **.NET 10 Minimal API + EF Core 10 (SQL Server) + Hangfire**. Tổ chức theo từng miền nghiệp vụ (`Auth/`, `Billing/`, `Admin/`, `Configuration/`, `Brands/`, `Crm/`, `Collection/`, `Conversations/`, `Evidence/`, `Intelligence/`, `Research/`, `Graph/`, `Notifications/`, `Jobs/`, `Persistence/`, `Bootstrap/`). |

---

## Cấu trúc Thư mục Dự án

```text
brand-tracker/
├── .github/workflows/          # CI/CD: quality-build.yml, sql-regression.yml, aws-deploy.yml
├── backend/
│   ├── src/TopProblem.Core/            # Domain models, contracts & policies (theo module)
│   ├── src/TopProblem.Infrastructure/  # EF Core SQL migrations, crawlers, AI SigV4, ONNX/E5, S3/Local
│   ├── src/TopProblem.Api/             # Minimal API endpoints, Hangfire jobs, SES/SMTP, AWS Service Hub
│   └── tests/TopProblem.Tests/         # Unit, API & SQL Server integration tests (xUnit)
├── frontend/
│   ├── web/                    # Web Product TypeScript source (Metronic v8.2 Demo 10) + build.mjs
│   ├── admin/                  # Admin Portal React + Tailwind v4 source (Metronic v9.5 Demo 10) + build.mjs
│   ├── public/                 # Static assets compiled phục vụ trực tiếp bởi ASP.NET Core (/ & /admin)
│   └── tests/                  # Node unit tests (*.test.cjs) & Playwright Chromium E2E suites
├── infra/
│   ├── aws/cloudformation-commercial.yaml   # IaC CloudFormation hoàn chỉnh (74 tài nguyên Multi-AZ)
│   └── docker/                 # Dockerfile.{web,worker,sentiment,crawl-gateway} & compose.local.yaml
├── scripts/                    # ecs_rollout.py (immutable @sha256 deploy + rollback), dev.sh
├── tools/
│   ├── qc/astryx-qc.cjs        # Công cụ kiểm định giao diện 8 cổng Playwright (Contrast, CSS, Autofill, Responsive)
│   ├── local-sentiment/        # Server phân loại cảm xúc ONNX INT8 (:5192)
│   ├── agent-reach/            # Bridge ECS Crawl Gateway (:8091)
│   ├── native-search/          # Trình duyệt thu thập Playwright & runtime test deps
│   └── research-evaluation/    # Công cụ chấm điểm chất lượng câu trả lời & paired review
├── docs/
│   ├── product/                # Đặc tả phạm vi BrandTracker
│   ├── architecture/           # Kiến trúc hệ thống, hợp đồng API, sơ đồ AWS (drawio/png/svg)
│   ├── design/                 # Design system doanh nghiệp & nghiên cứu CRM
│   └── operations/             # Hướng dẫn chạy Windows, macOS Docker & Deploy AWS
└── BrandTracker.slnx           # Solution .NET 10
```

---

## Chạy Local (Windows / macOS Docker)

### Yêu cầu tối thiểu
- **.NET SDK 10.0** ([`global.json`](global.json))
- **SQL Server 2019+** (SQL Server Express trên Windows hoặc SQL Server container qua Docker)
- **Node.js 22+ / 24+** (build Web/Admin TypeScript & chạy Playwright QC)
- *(Tùy chọn cho AWS Deploy)* **AWS CLI v2** & **Docker Desktop**

### 1. Chạy trên Windows với SQL Server Local

Xem chi tiết tại [`docs/operations/local-windows.vi.md`](docs/operations/local-windows.vi.md). Tóm tắt lệnh khởi chạy nhanh bằng PowerShell:

```powershell
# Build frontend Web (Metronic v8) & Admin Portal (Metronic v9.5)
npm --prefix frontend run build

# Khôi phục & build backend .NET 10
dotnet restore BrandTracker.slnx
$env:ConnectionStrings__BrandTracker = "Data Source=.\SQLEXPRESS01;Initial Catalog=BrandTrackerLocal;Integrated Security=True;Connect Timeout=15;Encrypt=True;TrustServerCertificate=True"
$env:Database__AutoMigrate = "true"

# (Chỉ chạy 1 lần khi DB trống) Tạo tài khoản Admin khởi đầu -> lưu tại artifacts/admin-bootstrap.txt
dotnet run --project backend/src/TopProblem.Api -- --bootstrap-admin

# Khởi động máy chủ API + Frontend trên http://127.0.0.1:5188
dotnet run --project backend/src/TopProblem.Api --launch-profile http
```

- Mở Web Product: **`http://127.0.0.1:5188`**
- Mở Admin Portal & AWS Hub: **`http://127.0.0.1:5188/admin/cloud`**

### 2. Chạy toàn bộ Stack bằng Docker trên macOS / Linux

```bash
./scripts/dev.sh up
./scripts/dev.sh status
# Dừng nhưng giữ nguyên SQL volume:
./scripts/dev.sh down
```

Xem chi tiết cấu hình `.env`, volume `DataProtection` và lệnh debug tại [`docs/operations/local-macos.vi.md`](docs/operations/local-macos.vi.md).

---

## Triển khai Lên AWS Production

Hướng dẫn đầy đủ 7 bước từ lúc cài `AWS CLI` → đẩy 4 ECR image → khởi tạo CloudFormation → `--migrate` → `--bootstrap-admin` → cấu hình `/admin/cloud` → kết nối **GitHub Actions OIDC** được trình bày chi tiết tại:

👉 **[Hướng dẫn Triển khai BrandTracker lên AWS (`docs/operations/aws-deployment-guide.vi.md`)](docs/operations/aws-deployment-guide.vi.md)**

---

## Kiểm thử & Kiểm định Chất lượng

```powershell
# 1. Build & Type-check Web + Admin TypeScript
npm --prefix frontend run build
npm --prefix frontend run check

# 2. Unit tests Frontend + Rollout script + Offline Research Evaluation
npm --prefix frontend test
python -m unittest discover -s scripts/tests -p test_ecs_rollout.py
python -m unittest discover -s tools/research-evaluation -v

# 3. Validate CloudFormation template (region ap-southeast-1)
cfn-lint -r ap-southeast-1 -t infra/aws/cloudformation-commercial.yaml

# 4. Astryx Browser UI QC (8 cổng: Tailwind reachability, WCAG AA, Dark scrollbars, Autofill, Responsive 390–1920px)
node tools/qc/astryx-qc.cjs --surface admin --out artifacts/ui-check/astryx-qc/latest
node frontend/tests/admin-aws-service-hub-ui.cjs
node frontend/tests/dual-spa-isolation-ui.cjs

# 5. .NET Unit & SQL Server Integration Tests (bỏ TOPPROBLEM_TEST_SQL nếu chỉ chạy offline unit tests)
$env:TOPPROBLEM_TEST_SQL = "Data Source=.\SQLEXPRESS01;Initial Catalog=master;Integrated Security=True;Connect Timeout=15;Encrypt=True;TrustServerCertificate=True"
dotnet test BrandTracker.slnx --nologo
```

---

## Tài liệu Kỹ thuật Liên quan

- [Mục lục toàn bộ tài liệu dự án (`docs/README.md`)](docs/README.md)
- [Phạm vi sản phẩm hiện hành (`brandtracker-product-scope.vi.md`)](docs/product/brandtracker-product-scope.vi.md)
- [Hướng dẫn Deploy AWS chi tiết (`aws-deployment-guide.vi.md`)](docs/operations/aws-deployment-guide.vi.md)
- [Hệ thống thiết kế doanh nghiệp (`brandtracker-enterprise-design-system.vi.md`)](docs/design/brandtracker-enterprise-design-system.vi.md)
- [Kiểm toán kiến trúc tổng thể (`brandtracker-project-audit-2026-11-07.vi.md`)](docs/architecture/brandtracker-project-audit-2026-11-07.vi.md)
- [Hợp đồng CRM API v1 (`brandtracker-crm-api.v1.md`)](docs/architecture/brandtracker-crm-api.v1.md)
- [Danh mục mã nguồn & giấy phép bên thứ ba (`THIRD_PARTY_NOTICES.md`)](THIRD_PARTY_NOTICES.md)

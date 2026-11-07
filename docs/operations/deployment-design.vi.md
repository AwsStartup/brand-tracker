# Docker và AWS — thiết kế triển khai

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

**Quyết định cập nhật 04/10/2026:** [kiến trúc BrandTracker](../architecture/brandtracker-architecture.vi.md) là hướng triển khai mới nhất: giữ static UI và Hangfire trong API cho MVP 0, chưa yêu cầu vector service hoặc tách worker process. Các mẫu rộng hơn bên dưới không phải cấu hình runtime đang dùng.

Trạng thái: **blueprint kiến trúc mục tiêu**. Hiện đã có ASP.NET application, EF migrations và cấu hình thực tế tại `Dockerfile`, `compose.yaml`, `.env.example` ở root; làm theo [README](../../README.md) để chạy bản hiện tại. Local API/SQL đã kiểm thử, Docker runtime và AWS chưa kiểm thử/triển khai. Các contract/mẫu bên dưới là thiết kế rộng hơn, gồm những thành phần chưa hiện thực như AI và Razor UI; bản hiện tại dùng static UI và substring SQL mặc định. Liên kết [MVP plan](../archive/research-and-mvp-plan.vi.md) và [schema](../architecture/sql-schema.vi.md).

## Runtime và hạ tầng tối thiểu

Chọn .NET 10 LTS; SQL Server 2022 hoặc 2025 theo feature test, giữ schema MVP tương thích relational + Full-Text. .NET 10 được Microsoft liệt kê hỗ trợ đến tháng 11/2028. [Microsoft support policy](https://learn.microsoft.com/en-us/dotnet/core/releases-and-support)

MVP chỉ có hai persistent services: API chứa Razor UI + Hangfire server, và SQL Server. Migration/bootstrap chạy một lần rồi thoát. Không Redis, vector server, Neo4j. SQL container cần x86-64/Linux container runtime phù hợp, volume riêng, SQL Full-Text Search thật sự hoạt động. [Microsoft container deployment](https://learn.microsoft.com/en-us/sql/linux/sql-server-linux-docker-container-deployment?view=sql-server-ver17)

Implementation cần tạo `Dockerfile`, `docker-compose.yml`, `.env.example`, `.dockerignore` tại root và image SQL có Full-Text nếu base image chọn chưa có component đó. Không chọn tag mới tùy tiện để rồi assume Full-Text hoặc sqlcmd path tồn tại. Trước release, pin image digest/package versions sau smoke test.

## Dockerfile contract

Mẫu dưới đây dành cho structure ba projects trong kế hoạch. `--migrate` và `--healthcheck` là command modes **cần implement**, không phải options sẵn của .NET. Healthcheck mode thực hiện HTTP tới localhost `/health/ready`, exit 0/1; migration mode chạy EF migrations/FT catalog, seed synthetic fixture nếu bật, rồi thoát. Không khởi động web server/Hangfire ở hai modes này.

```dockerfile
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY backend/src/TopProblem.Api/TopProblem.Api.csproj backend/src/TopProblem.Api/
COPY backend/src/TopProblem.Core/TopProblem.Core.csproj backend/src/TopProblem.Core/
COPY backend/src/TopProblem.Infrastructure/TopProblem.Infrastructure.csproj backend/src/TopProblem.Infrastructure/
RUN dotnet restore backend/src/TopProblem.Api/TopProblem.Api.csproj
COPY backend/src/ backend/src/
RUN dotnet publish backend/src/TopProblem.Api/TopProblem.Api.csproj \
    -c Release -o /out --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /out ./
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "TopProblem.Api.dll"]
```

Nếu dùng Directory.Build.props, Directory.Packages.props, NuGet.Config, packages.lock.json hoặc global.json, COPY chúng trước restore và dùng locked restore sau khi lockfile đã được tạo. Không COPY `.env`, credentials hay Reddit raw fixtures có thật vào image.

## docker-compose.yml contract

`SQL_FTS_IMAGE` là image SQL đã được developer build/xác minh có Full-Text và `/opt/mssql-tools18/bin/sqlcmd`. Không phải tên một image đã tồn tại trong repository này. App nhận DB fields riêng để dùng `SqlConnectionStringBuilder`, tránh password có `;` làm hỏng string interpolation.

```yaml
name: topproblem
services:
  sql:
    image: ${SQL_FTS_IMAGE:?Set a verified SQL image with Full-Text Search}
    environment:
      ACCEPT_EULA: "Y"
      MSSQL_PID: Developer
      MSSQL_SA_PASSWORD: ${SQL_ADMIN_PASSWORD:?Set local SQL admin password}
    volumes:
      - sql-data:/var/opt/mssql
    healthcheck:
      test:
        - CMD-SHELL
        - >-
          SQLCMDPASSWORD="$${MSSQL_SA_PASSWORD}"
          /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b
          -Q "SET NOCOUNT ON; IF FULLTEXTSERVICEPROPERTY('IsFullTextInstalled') <> 1 OR FULLTEXTSERVICEPROPERTY('IsFullTextInstalled') IS NULL THROW 51000, 'Full-Text unavailable', 1; SELECT 1;"
      interval: 10s
      timeout: 5s
      retries: 20
      start_period: 30s
    restart: unless-stopped

  migrate:
    build: .
    image: topproblem:local
    command: ["--migrate"]
    environment:
      Db__Host: sql
      Db__Database: TopProblem
      Db__Username: sa
      Db__Password: ${SQL_ADMIN_PASSWORD:?Set local SQL admin password}
      Db__TrustServerCertificate: "true"
      Bootstrap__AppUsername: topproblem_app
      Bootstrap__AppPassword: ${SQL_APP_PASSWORD:?Set local app password}
      Seed__SyntheticFixture: "true"
    depends_on:
      sql:
        condition: service_healthy
    restart: "no"

  api:
    build: .
    image: topproblem:local
    environment:
      ASPNETCORE_ENVIRONMENT: Development
      Db__Host: sql
      Db__Database: TopProblem
      Db__Username: topproblem_app
      Db__Password: ${SQL_APP_PASSWORD:?Set local app password}
      Db__TrustServerCertificate: "true"
      Reddit__Enabled: ${REDDIT_ENABLED:-false}
      Reddit__ClientId: ${REDDIT_CLIENT_ID:-}
      Reddit__ClientSecret: ${REDDIT_CLIENT_SECRET:-}
      Reddit__UserAgent: ${REDDIT_USER_AGENT:-}
      Ai__Enabled: ${AI_ENABLED:-false}
      Ai__Provider: ${AI_PROVIDER:-fixture}
      Ai__ApiKey: ${AI_API_KEY:-}
      Hangfire__WorkerCount: "1"
    ports:
      - "127.0.0.1:8080:8080"
    depends_on:
      migrate:
        condition: service_completed_successfully
    healthcheck:
      test: ["CMD", "dotnet", "TopProblem.Api.dll", "--healthcheck"]
      interval: 15s
      timeout: 5s
      retries: 5
    restart: unless-stopped

volumes:
  sql-data:
```

Environment flag chỉ bật khả năng tích hợp, không thay hồ sơ quyền SourcePermissions. Local Development chỉ bind localhost, không đưa mode này lên Internet. SQL không cần publish 1433; có thể thêm localhost mapping khi debug.

Migration bootstrap contract: admin kết nối master/create BrandTracker nếu thiếu, apply migrations theo lock, create restricted app login bằng cách quote identifiers/credentials an toàn (không log SQL có password), cấp quyền CRUD/các stored procedures cần thiết và Hangfire schema đã chuẩn bị, tạo FT index, seed fixture idempotent. App runtime không tự sửa schema. Production thay admin `sa` bằng migration principal có phạm vi quyền phù hợp.

## .env.example contract

```dotenv
# Blueprint: values must be supplied locally; no real secrets here.
SQL_FTS_IMAGE=
SQL_ADMIN_PASSWORD=
SQL_APP_PASSWORD=
REDDIT_ENABLED=false
REDDIT_CLIENT_ID=
REDDIT_CLIENT_SECRET=
REDDIT_USER_AGENT=
AI_ENABLED=false
AI_PROVIDER=fixture
AI_API_KEY=
```

Không điền password mẫu có thể dùng luôn. Cấu hình OAuth grant/refresh token nếu app được duyệt yêu cầu, giữ trong secret store. `.gitignore` cần `.env`, `.env.*` trừ `.env.example`, raw dumps và local volumes. `.dockerignore` cần `.git`, `**/bin`, `**/obj`, `.env*`, `tests`, source-data dumps; muốn giữ example trong image cũng không cần.

Sau implementation và cấu hình `.env`: `docker compose up -d` phải build image nếu thiếu, chờ SQL ready, migrate thành công rồi API ready. Khi source thay đổi dùng `docker compose up -d --build`. Đừng gọi một compose chỉ khởi động SQL là “MVP chạy được”.

## Local verification cần hoàn thành trong coding phase

1. `docker compose config --quiet` pass, không in rendered secrets.
2. Fresh volume: SQL health xác minh FTS, migration exit 0, runtime dùng app principal; health ready và search fixture trả expected result.
3. Restart process: Hangfire job tiếp tục, idempotency không tạo duplicate, dữ liệu tồn tại trong volume.
4. Kill/retry một collection/AI job: checkpoint đúng, chi phí/runs không lặp ngoài policy.
5. API/AI disabled: fixture pipeline chạy có nhãn synthetic rõ; live ingestion không âm thầm fallback sang scraping.
6. Delete fixture source content: search không còn hit/snippet, evidence/graph invalidated, queued stale job không publish lại.

Các checks này chưa chạy vì chưa có application. Không cần cài Docker/SDK hay provision AWS chỉ để viết research plan.

## AWS target

```mermaid
flowchart LR
  U[Browser] --> ALB[Public ALB HTTPS]
  ALB --> APP[ECS Fargate API + Hangfire]
  APP --> DB[(Private RDS SQL Server)]
  ECR[ECR immutable image] --> APP
  SEC[Secrets Manager] --> APP
  APP --> LOG[CloudWatch logs / metrics]
  APP --> OUT[Controlled outbound via NAT]
  OUT --> RED[Approved Reddit API]
  OUT --> AI[Approved inference provider]
```

ECR/Fargate/CloudWatch và secret injection dùng task execution role; quyền AWS của code ứng dụng dùng task role riêng. Giới hạn ARN và không đặt access keys trong image. [ECS execution role](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_execution_IAM_role.html)

ALB public ở hai AZ, app ở private subnets, RDS ở private DB subnet group, security groups chỉ ALB→app và app→DB. Fargate `awsvpc` cần cấu hình target group phù hợp; TLS ở ALB, SQL connection encryption + certificate verification ở production. [ECS load balancing](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-load-balancing.html)

Outbound Reddit/AI cần route hoạt động (ví dụ NAT); VPC endpoints cho ECR/Secrets/Logs giảm nhu cầu public routing đối với AWS services, không thay Internet route tới Reddit. Khả năng endpoint/chi phí phụ thuộc region nên kiểm tra khi dự toán.

Secret rotation injected qua env **không cập nhật container đang chạy**; rollout task mới hoặc app đọc secret runtime theo thiết kế. Không log environment. [Secrets Manager in ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/secrets-envvar-secrets-manager.html)

RDS SQL Server: xác nhận version/edition, FTS support, storage/backup và lịch maintenance theo region; không lấy `latest` local làm engine-version production. Supported-major không bảo đảm mọi preview feature hỗ trợ. [RDS SQL Server feature support](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.FeatureSupport.html)

Release sequence đề xuất: tests → build/scanning → push ECR immutable tag/digest → backup/migration ECS one-off task có lock → deploy service → health/smoke → rollback image nếu cần. Database migrations nên expand/contract; image rollback không tự rollback schema destructive. RDS backup/restore cần deletion-ledger reconciliation trước traffic.

### Alternatives và cost drivers

| Option | Lợi ích | Đổi lại | Khi chọn |
|---|---|---|---|
| Local Docker | Nhanh, ít chi phí cố định | Không là production | MVP 0 |
| ECS Fargate + RDS | Container runtime và DB managed, đường vận hành rõ | Chi phí RDS license, ALB, NAT, logs có phần cố định | Sau live MVP/pilot |
| EC2 app + RDS | Có thể hợp tải đều và tự quản host | Patch/scale/host ops | Khi benchmark/budget hợp lý |
| EC2 tự quản SQL | Toàn quyền OS/features | Backup, HA, patch và license tự quản nhiều hơn | Chỉ khi có nhu cầu vận hành cụ thể |

Chưa chọn region/instance class/edition/availability target nên không đưa giá tiền ước đoán như quote AWS. Dự toán cần Fargate vCPU/RAM-hours, RDS license+instance+storage+backup, ALB, NAT/data transfer, CloudWatch retention, Secrets, data license và AI. SQL Server và phí quyền nguồn có thể quan trọng hơn chi phí model.

Single replica API/Hangfire đủ cho pilot private; public production cần authentication, authorization, budget/rate limits, backup/restore và monitoring. Tách worker process chỉ khi đo thấy cạnh tranh tài nguyên/độ trễ hoặc cần scale; vẫn modular monolith.

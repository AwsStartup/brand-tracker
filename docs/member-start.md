# Bàn giao để member bắt đầu

Website chính: ASP.NET Core 10 + Blazor static SSR. PostgreSQL + EF Core; queue PostgreSQL.
AWS: ECS Fargate/ECR + RDS, không chuyển SQL Server/Hangfire.

## Cài và kiểm tra

PR nền #42 đã merge `main`. Tạo nhánh task mới từ origin/main trong working tree sạch:

```powershell
git fetch origin
git switch -c feat/6-persistence origin/main
```

AI dùng tên nhánh `docs/9-annotation-guide`. URL collection #44 hiện ở PR #45;
nếu task cần schema mới, đọc phần bàn giao phía dưới và rebase sau khi PR được review/merge.

```powershell
dotnet restore BrandTracker.slnx --locked-mode
dotnet build BrandTracker.slnx -c Release --no-restore
dotnet test BrandTracker.slnx -c Release --no-build --filter 'Category!=Postgres'
dotnet run --project src/BrandTracker.Web -c Release --no-build --no-launch-profile --urls http://127.0.0.1:5080
```

Website: http://127.0.0.1:5080. Trang hiện là preview synthetic với metrics C# và form kiểm tra contract.
CLI `demo`/`validate` dành dev/test, không thay website. Không cần key nguồn hoặc AI để làm việc.

## khanhvuong2005

Nhánh `feat/6-persistence`, rồi `feat/7-tenancy`, `feat/8-target-query` theo dependency.
Đọc docs/contracts.md. Mở rộng DbContext/migrations, không sửa fixtures thành DB giả.
Blazor SSR pages trong Web/Components/Pages; Application không phụ thuộc Razor hoặc Infrastructure.
Chưa được expose collect/import persistence API ra Internet trước authentication/authorization.
Làm integration tests PostgreSQL thật trong nhóm Category=Postgres; mỗi test có schema riêng.

## hoangnhhse183877

Nhánh `docs/9-annotation-guide` hoặc `feat/10-golden-data`. Bắt đầu từ ISentimentClassifier và fixture contract.
Đề xuất taxonomy và golden labels; giữ relevance/sentiment khác nhau, mixed/unknown rõ ràng.
Tạo classifier adapter riêng, unit tests edge cases; model card/license và benchmark độc lập.
Không đổi MetricCalculator denominator để làm đẹp metrics; đề xuất thay đổi contract qua leader.

## huyplay

Review contracts, audit sources, queue invariants và AWS templates. Cần hoàn thiện dispatcher/handler,
checkpoint/pagination, quyền nguồn/live checks, AI quality gate và production identity trước pilot.
PR foundation này không đóng toàn bộ #12/#13/#14/#19/#26 vì một số phần còn partial.

## PostgreSQL local

```powershell
Copy-Item .env.example .env
docker compose up postgres -d --wait
# Điền connection string từ .env, không commit password.
$env:BRANDTRACKER_DB = 'Host=localhost;Database=brandtracker;Username=brandtracker;Password=<local-password>'
dotnet run --project src/BrandTracker.DeveloperCli -- migrate
$env:BRANDTRACKER_TEST_DB = $env:BRANDTRACKER_DB
dotnet test tests/BrandTracker.Tests --filter 'Category=Postgres'
```

Tests chỉ tạo/xóa schema `bt_test_<GUID>` do fixture sở hữu; không chạy trên production.
Migration production chạy một task riêng, không chạy tự động ở Web/Worker startup.

Nếu đã làm trên nhánh cũ, giữ nhánh cá nhân và cherry-pick **chỉ commit của mình** lên nhánh mới; không merge lại toàn bộ lịch sử PR #35. Xem [task map](planning/huyplay-next.md).

PR nền hiện tại: [#42](https://github.com/AwsStartup/brand-tracker/pull/42), thay thế #35.

## Leader tiếp tục #44 — URL Reddit

Nhánh `feat/44-reddit-url-storage` nối thêm `reddit_runs`/`reddit_documents` và migration vào DbContext.
SE #6 giữ schema này khi thêm domain target/annotations; operator workspace hiện không thay membership/roles #7.
Worker thực hiện Reddit URL handler; #37 còn generic dispatcher/fairness, #38 còn search/archive checkpoint.
Đọc [reddit-url-collection.md](reddit-url-collection.md), không tạo migration trùng bảng collection.

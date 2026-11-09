# Chạy BrandTracker trên Mac Apple Silicon

Cập nhật 09/11/2026: Admin đã thay bằng Twenty UI, gồm 11 trang nghiệp vụ riêng; Minia và thư viện trang mẫu không còn được đóng gói. Xem [QC và hướng dẫn build](../architecture/brandtracker-twenty-admin-qc-2026-11-09.vi.md). Các ghi nhận 07/11 bên dưới là lịch sử khôi phục Docker.

Đã kiểm chứng trên máy này ngày 07/11/2026: Docker API/SQL healthy, migration thành công, 727 .NET tests đạt không skip, đăng nhập và tracker qua UI/API thật hoạt động. AI và crawler live chưa được nghiệm thu bằng key/session thật.

Đã khởi động lại SQL container và chạy lại smoke đăng nhập/đọc dữ liệu thành công, xác nhận volume giữ dữ liệu. NuGet audit sau cập nhật dependency không báo package có lỗ hổng trong các project hiện tại.

## Phục hồi Docker và nghiệm thu Minia ngày 07/11/2026

Sau khi giải phóng dung lượng, Docker vẫn dừng ở khởi tạo BuildKit do metadata lỗi. Đã lưu bản sao VM và daemon config tại `.secrets/docker-recovery-20261107-194843`, dùng data-root tạm để đổi tên cache BuildKit cũ rồi khôi phục cấu hình gốc. Engine, SQL và API đã chạy lại với các volume hiện có.

Bản admin Minia tại thời điểm 07/11 có 10 trang riêng, bắt đầu tại `/#admin`. Đợt đó chạy `./scripts/dev.sh test` đạt 727 .NET test với SQL thật và 0 skip, cùng 62 Python test và 19 JavaScript test. Đây là kết quả lịch sử trước khi thay Twenty UI, không mô tả giao diện đang dùng.

## Cách chạy đã cấu hình

Từ thư mục có `BrandTracker.slnx`:

```bash
./scripts/dev.sh up
./scripts/dev.sh status
```

Giao diện và API: **http://127.0.0.1:5188**. SQL: **127.0.0.1:14333**, database **BrandTracker**, user **sa** dùng cho phát triển local. Mật khẩu nằm trong `.env`; không ghi lại vào tài liệu, screenshot hoặc Git. Thông tin admin mới được lưu ở `.secrets/local-admin.txt`; dùng để đăng nhập và đổi mật khẩu trong Tài khoản.

Docker Desktop phải chạy trước. Script sinh `.env` với secret ngẫu nhiên nếu chưa có, dùng SQL Server **Developer** cho phát triển, chấp nhận điều khoản container qua `ACCEPT_SQL_EULA=Y`, build ứng dụng, chờ SQL healthy, chạy EF migrations rồi mở API. Script không ghi đè `.env` hoặc tài khoản admin đã có. Khi mang sang máy khác, xem lại [điều khoản SQL Server](https://www.microsoft.com/en-us/sql-server/sql-server-downloads) trước khi dùng Developer edition.

## Mac M1 và SQL x64

SQL chạy image chính thức `mcr.microsoft.com/mssql/server:2022-latest` với `platform: linux/amd64`; API .NET chạy ARM64. Docker Desktop có thể giả lập image Intel trên Apple Silicon. Microsoft chỉ hỗ trợ SQL container trên host Linux x86-64 và không bảo đảm môi trường Rosetta/QEMU; thiết lập này phục vụ phát triển local, không phải cấu hình production được chứng nhận. [Tài liệu Microsoft](https://learn.microsoft.com/en-us/sql/linux/sql-server-linux-docker-container-deployment?view=sql-server-ver16), [Docker cho Mac](https://docs.docker.com/desktop/setup/install/mac-install/).

Máy hiện tại đã chạy được SQL và truy vấn version. Docker được cấp khoảng 8 GB RAM; SQL giới hạn container 3 GB, bộ nhớ SQL 2 GB. Nếu container không khởi động trên máy khác, kiểm tra `./scripts/dev.sh logs`, RAM Docker và cơ chế giả lập AMD64. Không thay SQL Server bằng SQL Edge cũ để né kiểm tra tính tương thích.

## Dữ liệu và trạng thái

| Dữ liệu | Nơi lưu |
|---|---|
| SQL data/log | Docker volume `brandtracker_sql-data` |
| Data Protection và bootstrap trong container | Docker volume `brandtracker_app-state` |
| Password SQL/API key | `.env` (gitignored, mode 600) |
| Admin bootstrap copy | `.secrets/local-admin.txt` (gitignored, mode 600) |
| Kết quả kiểm tra | `artifacts/test-results` và `artifacts/ui-check` |

```bash
./scripts/dev.sh down          # dừng, giữ dữ liệu
./scripts/dev.sh up            # chạy lại và áp dụng migration mới
./scripts/dev.sh logs          # log API và SQL
./scripts/dev.sh sql-version   # kiểm tra kết nối thật
```

Không xóa Docker volume hoặc đổi mật khẩu trong `.env` mà không đổi mật khẩu SQL tương ứng. Biến `BRANDTRACKER_DATABASE` chọn DB; máy đang dùng DB cũ phải đặt đúng tên cũ để tránh khởi tạo DB khác. SQL/API chỉ bind `127.0.0.1`.

## Kiểm thử thật với SQL

```bash
./scripts/dev.sh test
```

Script đọc secret nội bộ, đặt connection test qua môi trường con rồi chạy .NET, JavaScript và công cụ đánh giá Python. Mỗi SQL test tạo/xóa database `TopProblemTest_<guid>` riêng; không chạy test trên database production. Giới hạn 2 lớp xUnit song song phù hợp SQL giả lập trên M1. File TRX nằm trong `artifacts/test-results`.

.NET SDK 10 đã được cài riêng cho user tại `~/.local/share/brandtracker/dotnet`, giữ SDK hệ thống hiện tại. Dùng `./scripts/dotnet.sh` để chọn SDK này. Khởi động Docker không cần SDK trên host.

## Debug backend trên host

```bash
./scripts/dev.sh host-config
docker compose -p brandtracker --env-file .env -f compose.yaml -f infra/docker/compose.local.yaml stop api
./scripts/dotnet.sh run --project backend/src/TopProblem.Api --launch-profile http
```

`host-config` tạo `backend/src/TopProblem.Api/appsettings.Local.json` bị gitignore. Nếu chạy test sau khi tạo file này, test factory vẫn phải dùng DB test riêng. Khi kết thúc debug host, dừng tiến trình dotnet rồi `./scripts/dev.sh up` để chạy Docker API trở lại.

## AI và nguồn mạng xã hội

Stack local mặc định tắt AI, checkout và live browser search. Đọc dữ liệu, đăng nhập, tracker và các luồng không AI vẫn chạy. Để tổng hợp thật, cấu hình provider/model/key trong `.env` rồi chạy lại `up`; để tìm trực tiếp cần Node/Playwright/session hoặc worker image riêng. Không có API key/session thì không thể nghiệm thu chất lượng AI hoặc cam kết lấy dữ liệu thật từ mọi nền tảng.

## CRM lưu thật

Mở `http://127.0.0.1:5188/#crm` sau khi đăng nhập. Luồng thương hiệu → vấn đề → hành động/bằng chứng → kết quả lưu SQL và lịch sử. AI/checkout không cần bật. Chỉ chuyển sang Đã giải quyết khi mọi hành động đã xong và có kết quả tối thiểu 10 ký tự.

Chạy `npm --prefix frontend run test:crm` khi SQL Docker đang healthy và Playwright đã cài ở `tools/native-search`. Harness dùng API test riêng tại cổng 5189 và database sinh ngẫu nhiên `BrandTrackerUiTest_<uuid>`, đóng API và xóa đúng database đó khi kết thúc; không ghi vào database sản phẩm. Kết quả, ảnh và log nằm trong `artifacts/ui-check/crm-workspace/`. [QC và giới hạn](../architecture/brandtracker-native-crm-qc-2026-11-07.vi.md).

# Chạy local Windows với SQL Server, không dùng Docker

Đã kiểm chứng ngày 17/11/2026 tại `D:\AWS\brand-tracker`: .NET 10, SQL Server 2019
instance `.\SQLEXPRESS01`, database **BrandTrackerLocal**, Windows Authentication.
Các database `BrandTracker` và `TopProblem` có sẵn được giữ nguyên.

## Lệnh chạy

Từ PowerShell:

```powershell
cd D:\AWS\brand-tracker
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/local.ps1 -Action setup
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/local.ps1 -Action start
```

Mở **http://127.0.0.1:5188**. API phục vụ cả frontend, không cần frontend server hoặc Docker.
`setup` chỉ cần cho lần đầu hoặc sau khi có migration mới. Nếu cấu hình đã tồn tại, script giữ nguyên.
`start` chạy nền với cửa sổ ẩn, build API trước khi chạy và chờ `/health/ready` trả 200.
Gọi `start` khi đang chạy sẽ trả địa chỉ hiện tại.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/local.ps1 -Action status
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/local.ps1 -Action stop
```

`stop` chỉ kết thúc cây tiến trình do script này tạo, kiểm tra PID/thời điểm khởi động;
không dừng SQL Server hoặc xóa database.

Để chạy ở terminal và xem log trực tiếp, dừng bản chạy nền trước rồi dùng:

```powershell
dotnet run --project backend/src/TopProblem.Api --launch-profile http
```

Nhấn Ctrl+C để dừng bản chạy trực tiếp. Bản chạy trực tiếp không thuộc PID do script quản lý.

## Cấu hình và tài khoản

- `backend/src/TopProblem.Api/appsettings.Local.json`: cấu hình môi trường local được ASP.NET tự đọc;
  đã gitignore. File `.env` của Docker không cần cho cách chạy này.
- Connection string dùng tài khoản Windows đang chạy API, không cần mật khẩu `sa`.
- `.secrets/local-admin.txt`: email và mật khẩu Admin sinh ngẫu nhiên. Mở file để đăng nhập,
  sau đó đổi mật khẩu trong Tài khoản. Không commit file này.
- `.secrets/data-protection/`: keyring đăng nhập/mã hóa được giữ qua restart.
- `.secrets/native-search/`: phiên social do người vận hành tạo; chưa có phiên không đồng nghĩa có quyền crawl nguồn.
- `.local/api.stdout.log`, `.local/api.stderr.log`: log ứng dụng chạy nền.
- `.local/local-api.json`: PID và thời điểm khởi động để start/stop an toàn.

Cấu hình hiện tại bật accounts, Hangfire, native search và gateway Agent Reach local;
AI, email, checkout và Full-Text Search đang tắt. Không cần AI key để đăng nhập, quản lý CRM hoặc thu thập không AI.
Agent Reach dùng virtualenv `.local/agent-reach/Scripts/python.exe`; không chạy một service Docker riêng.

Đổi SQL instance/database/port ở lần setup đầu bằng:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/local.ps1 -Action setup -SqlServer '.\SQLEXPRESS01' -Database BrandTrackerLocal -Port 5188
```

Nếu đã có `appsettings.Local.json`, chỉnh các giá trị trong file đó; các tham số setup không ghi đè nó.
SQL Server phải cho tài khoản Windows quyền tạo database ở lần setup đầu và quyền đọc/ghi database ứng dụng.
Chạy API bằng cùng tài khoản Windows đã được cấp quyền. Script tự dùng Windows PowerShell 5.1 cho SQL preflight,
kể cả khi được gọi từ PowerShell 7.

## Cài các runtime còn thiếu khi chuyển máy

Yêu cầu .NET SDK 10, SQL Server 2019+, Node.js và Python 3.10+ nếu dùng bridge.

```powershell
npm ci --prefix tools/native-search
node tools/native-search/node_modules/playwright/cli.js install chromium
python -m venv .local/agent-reach
.local/agent-reach/Scripts/python.exe -m pip install -r tools/agent-reach/requirements.txt
```

Cài virtualenv trước lần setup đầu để script tự thêm cấu hình gateway. Với file cấu hình đã có,
ghép nhóm trong [config mẫu Agent Reach](../../tools/agent-reach/config.example.json).
Browser search trên Windows dùng Edge theo cấu hình local, còn runtime probe kiểm tra Chromium của Playwright.

## Tương thích SQL Server 2019

Migration `WorkspaceContentAccess` đã được sửa kiểm tra JSON bằng `ISJSON(document)` và ký tự đầu
sau khoảng trắng JSON để giữ điều kiện array. Điều này tránh đối số `ARRAY` vốn được thêm từ SQL Server 2022.
Không đổi migration ID/schema hoặc backfill object/scalar thành quyền truy cập.
Database đã áp dụng migration này không chạy lại migration; database mới/chưa áp dụng dùng SQL tương thích.
[Tài liệu ISJSON của Microsoft](https://learn.microsoft.com/en-us/sql/t-sql/functions/isjson-transact-sql?view=sql-server-ver16).

Kiểm chứng: 3 test SQL cho migration/backfill/overflow đạt; bộ hồi quy SQL về gateway, quyền workspace,
URL, refresh và rollback đạt **76/76, không skip**. UI trả 200, health ready, đăng nhập Admin và capabilities
native browser/gateway được kiểm tra thực tế trên stack local.

## Nút tìm kiếm và hồ sơ chưa duyệt

Khi chọn hồ sơ đang nháp/chưa được duyệt, form hiển thị lý do ngay cạnh nút tìm và không gửi request
snapshot chưa hợp lệ. Chọn **Tìm bằng tên thương hiệu** để chuyển rõ sang nhập thủ công, giữ tên đã chọn,
rồi bấm **Tìm trực tiếp trên nền tảng**. Hoặc hoàn tất/duyệt nhận diện trong Thương hiệu và tải lại hồ sơ.
Không có thao tác tự duyệt hoặc sửa hồ sơ từ nút tìm kiếm.

Với hồ sơ đã duyệt, dùng **Bắt đầu tìm kiếm** ở thanh đầu form. Thanh này giữ trong tầm nhìn khi cuộn
trên desktop/mobile; nút cuối form dùng chung thao tác và trạng thái. Trong lúc kiểm tra nguồn, cả hai nút
hiển thị trạng thái chờ thay vì cho gửi một yêu cầu chưa sẵn sàng.

Bản sửa 17/11 đã kiểm tra loading/draft/approved, chuyển thủ công khi request hồ sơ còn đang tải,
retry/hủy/Enter và màn hình nhỏ. Một lượt local thật, AI tắt, tìm YouTube được 5 kết quả và thu 1 bài;
lượt giữ Partial khi đạt RequestBudget. Trạng thái đó khác với lỗi nút không gửi request.

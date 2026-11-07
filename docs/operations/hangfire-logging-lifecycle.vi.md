# AUD-01 — logger Hangfire theo vòng đời host

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 12/10/2026, từ [audit hệ thống](../archive/system-audit-and-product-plan-2026-10-12.vi.md). Bản sửa xử lý lỗi test host bị dừng bởi callback log ghi vào `EventLogInternal` đã disposed; không tắt EventLog hoặc đổi mức log toàn ứng dụng.

## Nguyên nhân và thay đổi

Hangfire có các logger được giữ trong static của tiến trình. Adapter ASP.NET mặc định lấy logger từ `ILoggerFactory` của host khởi tạo nó. Khi nhiều test host được tạo/hủy trong một tiến trình, logger giữ lại có thể dùng provider của host cũ. Timer cảnh báo tác vụ chậm có thể chạy sau thời điểm đó.

Đối chiếu mã nguồn upstream: [khởi tạo adapter](https://github.com/HangfireIO/Hangfire/blob/v1.8.25/backend/src/Hangfire.NetCore/HangfireServiceCollectionExtensions.cs), [AspNetCoreLogProvider](https://github.com/HangfireIO/Hangfire/blob/v1.8.25/backend/src/Hangfire.NetCore/AspNetCore/AspNetCoreLogProvider.cs), [SlowLogProfiler](https://github.com/HangfireIO/Hangfire/blob/v1.8.25/backend/src/Hangfire.Core/Profiling/SlowLogProfiler.cs). Đây là cơ chế phù hợp stack trace đã quan sát; không khẳng định mọi lỗi shutdown của Hangfire đều do cùng nguyên nhân.

[HangfireLogRouter](../../backend/src/TopProblem.Api/HangfireLogRouter.cs) giữ logger chuyển tiếp theo tên, không giữ logger đã bị hủy trong các tham chiếu static. Mỗi host đăng ký factory; host mới nhất còn hoạt động nhận log. Khi host dừng, kết nối được gỡ trước lúc provider bị dispose; DI cũng gỡ kết nối nếu host bị dispose trực tiếp. Logger đã tạo vẫn hoạt động khi host tiếp theo khởi động. Không còn host thì callback trả về mà không tính message.

Việc gỡ host chờ các lượt ghi đang chạy hoàn tất dưới cùng khóa. Log level, category và exception tiếp tục đi qua cấu hình ASP.NET hiện có. Không nuốt lỗi provider trong lúc host còn hoạt động. Trong trường hợp nhiều host cùng tiến trình, log Hangfire thuộc phạm vi tiến trình và được gửi tới host hoạt động gần nhất; cơ chế này không bổ sung nhãn tenant hoặc thay đổi quyền dữ liệu.

## Kiểm chứng và giới hạn

`HangfireLogRouterTests` kiểm tra logger cache qua nhiều host, chuyển về host còn sống, callback sau stop, dispose trực tiếp, lọc log level và giữ exception. Chạy regression bằng EventLog mặc định, không dùng biến môi trường tắt EventLog của lần audit.

Kết quả 12/10/2026: **604/604 test .NET/SQL/HTTP đạt, 0 skip**, gồm test logger và semantic health mới; không đặt `Logging__EventLog__LogLevel__Default=None`. Biên bản local: `artifacts/phase0/phase0.trx`. Đây là một lượt regression hoàn tất, không phải kết quả soak nhiều ngày.

Không thay job, quota, lịch, dữ liệu crawl hoặc phiên bản package Hangfire. Cơ chế này không sửa timer nội bộ upstream hoặc chứng minh toàn bộ vòng đời worker trên mọi môi trường. CI vẫn cần chạy thật và staging vẫn cần soak/restart/restore.

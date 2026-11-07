# CI: hợp đồng chất lượng và build Release

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Workflow `.github/workflows/quality-build.yml` chạy khi push `main`, mở/cập nhật pull request hoặc `workflow_dispatch`. Hai job độc lập:

1. Python 3.12: kiểm thử scorer truy hồi/answer, chạy sáu ca Việt synthetic và ghi rõ scope trong job summary. Không dùng model, SQL hoặc dữ liệu khách.
2. .NET 10: build toàn solution gồm test assemblies, publish API, kiểm tra asset studio/recovery/ECharts/LICENSE/NOTICE và loại `appsettings.Local.json` khỏi gói.

Runner Ubuntu 24.04, timeout 5/15 phút, quyền `contents: read`, checkout không giữ credential; lượt mới hủy lượt cũ cùng ref. Không deploy, chạy migration, gửi email, thanh toán, crawl hoặc gọi AI. Actions pin SHA của release đã đối chiếu upstream; không tự cập nhật SHA theo tag trôi. SDK/Python dùng dòng phiên bản ghi trong workflow và vẫn cần kiểm chứng khi runner/SDK được cập nhật.

Nguồn cấu hình: [actions/checkout](https://github.com/actions/checkout), [actions/setup-python](https://github.com/actions/setup-python), [actions/setup-dotnet](https://github.com/actions/setup-dotnet). SHA/tag được ghi ngay cạnh mỗi `uses`.

Build test assemblies **không phải chạy SQL tests**. CI này chưa có SQL instance, phiên mạng xã hội, Node/browser hoặc Python encoder runtime của ứng dụng. Không chạy `dotnet test` thiếu SQL rồi coi các test bị skip là đạt production. Bộ 543 .NET/SQL/HTTP đã đạt ở máy local được lưu biên bản riêng trong progress; gate staging vẫn cần chạy trong môi trường sạch.

Các bước tiếp theo: thêm job SQL integration có database riêng và xác nhận không skip; thêm browser smoke của studio; kiểm chứng image worker, persistent keys và restore. Branch protection/required checks chưa được cấu hình bởi workflow này. Khi repo bật Actions, theo dõi hai job tại tab Actions trước khi dùng chúng làm required checks.

## Kiểm chứng 11/10/2026

YAML parse và actionlint 1.7.12 đạt; Release solution build local 0 warning/error, 22 kiểm thử scorer đạt. Publish local và kiểm tra đủ 10 asset/DLL/notice, không đóng gói local settings, đều đạt. GitHub nhận workflow nhưng [lượt chạy 38112649401](https://github.com/huyplay/TopProblem/actions/runs/38112649401) bị **Startup failure trước khi chạy job**. Annotation trên GitHub xác nhận tài khoản có thanh toán thất bại hoặc cần tăng spending limit. Không có kết quả Ubuntu CI để báo pass. Chủ tài khoản cần xử lý Billing & plans, sau đó rerun/workflow_dispatch; không cần đổi workflow chỉ để né lỗi tài khoản. Không thay phương thức thanh toán hoặc giới hạn chi tiêu trong đợt triển khai này.

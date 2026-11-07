# QC tích hợp Minia vào BrandTracker

Ngày kiểm tra 07/11/2026.

## Phạm vi bàn giao

- Nhập đủ bộ giao diện từ `Minia_Template`, gồm 93 trang mẫu, bảy trang tài liệu và danh mục có tìm kiếm. Tổng cộng 101 trang HTML phục vụ qua cổng Admin.
- Giữ đủ 51 thư mục thư viện, các bộ icon, ảnh, font, CSS LTR/RTL, JavaScript và file khởi tạo widget của template.
- Áp dụng khung Minia cho `/#admin`, gồm sidebar, header, profile dropdown, settings, toast, 14 KPI và sáu biểu đồ cùng các màn hình quản trị hiện có.
- Chuyển PHP trình bày thành HTML tại bước nhập. Bản runtime sử dụng .NET và các API BrandTracker.
- Lưu inventory và SHA-256 của 1.662 tệp gốc. Bộ nguồn do người dùng cung cấp được giữ tại máy, bản giao diện đã chuyển đổi được đưa vào repo.

## Kết quả kiểm thử

| Bộ kiểm tra | Kết quả |
| --- | --- |
| `python3 -m unittest discover -s tools/templates -v` | 4/4 đạt |
| `npm --prefix frontend test` | 19/19 đạt |
| `npm --prefix frontend run test:minia` | Đạt dashboard, 10 bố cục sáng/tối, đủ 93 trang mẫu và các tương tác bên dưới |
| `npm --prefix frontend run test:surfaces` | 132 trường hợp đạt, gồm quản trị, khách và các route nghiệp vụ |
| `node frontend/tests/workspace-navigation-ui.cjs` | 42 trường hợp điều hướng và màn hình đạt |
| `npm --prefix frontend run test:monitor` | 62 trạng thái Theo dõi đạt |
| `npm --prefix frontend run test:motion` | Đạt loading, reduced motion, cleanup, request đến muộn và sáu bố cục |
| `./scripts/dev.sh test` toàn solution với SQL thật | 727 .NET đạt, 0 bỏ qua, 62 kiểm tra Python đạt |
| Kiểm tra endpoint bằng TestServer cô lập | Đạt từ chối người dùng thiếu quyền, phục vụ trang Admin hợp lệ và từ chối tên trang ngoài danh sách |
| Publish Release | Thành công |
| So khớp source và bản publish | 1.635 tài nguyên public và 101 trang private trùng nội dung, 0 sai lệch |
| Tài nguyên và JavaScript của 93 trang mẫu | 0 tài nguyên cục bộ bị thiếu, 0 lỗi JavaScript trong điều kiện kiểm tra |

## Các tương tác đã chạy

- Tìm trang trong catalog.
- Mở, đóng modal và offcanvas, bật toast, mở profile dropdown và đóng bằng Escape.
- Tìm trong DataTable, mở Flatpickr và kiểm tra Choices.
- Nhập văn bản trong CKEditor, chọn tệp và hiển thị upload preview tại trình duyệt.
- Kích hoạt Pristine validation, hiển thị ApexCharts và Chart.js.
- Kiểm tra Google Maps có thông báo cần API key riêng của dự án.
- Chuyển panel kinh doanh, sidebar mobile, chế độ thu gọn và theme.
- Rời Admin và quay lại, khôi phục CSS và body layout của workspace.
- Rời trang khi CSS Minia tải chậm, chờ tải xong rồi quay lại Admin. Kiểm tra khung và thư viện được khởi tạo một lần.

Các dữ liệu và ảnh trong kiểm thử trình duyệt là fixture mô phỏng, được phục vụ bằng HTTP server nội bộ dành riêng cho test. Các trang mẫu và test tương tác sử dụng tài nguyên tại máy. Dịch vụ bên ngoài bị chặn trong kiểm tra thư viện.

## Các lỗi đã xử lý sau bàn giao Gemini

1. Offcanvas tự mở do selector dựa trên thuộc tính hidden. Chuyển sang trạng thái Bootstrap show, showing và hiding.
2. Tiêu đề quản trị bị lặp, nhãn KPI bị cắt và sidebar căn giữa.
3. Search icon xuống dòng, nút header bị ảnh hưởng bởi style workspace trên mobile và dark mode.
4. Contrast của badge, chữ phụ, footer, breadcrumb và trạng thái trống.
5. Transition ghi đè reduced motion, tạo màu trung gian khi đổi theme nhanh.
6. Header template che nút đóng modal. Điều chỉnh thứ tự lớp trong kho mẫu và đo chiều cao thanh thông tin theo màn hình.
7. Google Maps mẫu dùng API key nhúng từ bộ gốc. Loại key khỏi bản phục vụ và giữ trạng thái chờ cấu hình rõ ràng.
8. Điều hướng khi khung Admin đang tải có thể truy cập node chưa có. Bổ sung kiểm tra node và test request tải chậm.
9. Retry sau lỗi tải thư viện có thể nạp trùng script đã tải xong. Bộ nạp dùng lại promise theo URL và cho phép tải lại phần thất bại.

## Phân tích tác động

GitNexus được làm mới với các mã nguồn tích hợp, bỏ qua tài nguyên vendor và HTML sinh tự động. Các thay đổi controller có mức rủi ro thấp, giới hạn ở khởi tạo, điều hướng và cleanup trong admin. `closeSidebar` có ba nơi gọi trực tiếp. Bộ chuyển đổi có điểm vào CLI riêng. Đăng ký endpoint được kiểm tra trực tiếp trong `Program.cs` và tái sử dụng cổng kiểm tra quyền hiện có.

Cổng thay đổi phần thư viện có mức rủi ro thấp. Cổng UI có mức trung bình và bốn luồng suy luận liên quan `enhance`. Kiểm tra context cho thấy graph nối `HTMLElement.matches` sang hàm `matches` của graph-lens, và `classList.add` sang hàm `add` của processing-studio. Đối chiếu nguồn xác nhận controller gọi API DOM của trình duyệt. Các bộ kiểm tra graph và motion tiếp tục đạt.

Các callback truyền qua `map` và các file mẫu loại khỏi index được đối chiếu trực tiếp trong mã nguồn. Chạy `detect_changes` trước từng commit để kiểm tra phạm vi được đưa vào lịch sử.

## Kiểm chứng các trang quản trị riêng

Có 10 đường dẫn quản trị. Kiểm thử trình duyệt xác nhận mỗi URL hiển thị đúng một vùng nội dung, tiêu đề và menu tương ứng. Bộ lọc khách hàng được giữ khi quay lại trang. Tải lại đường dẫn đơn hàng, back/forward, shortcut từ dashboard và cổng chặn tài khoản Member đều đạt. Các form, bộ lọc và handler cũ tiếp tục được sử dụng qua `adminPanel`.

Trên bản Docker đang chạy đã kiểm tra đăng nhập Admin bằng cookie thật, so khớp 101 trang HTML được phân quyền với mã nguồn, 14 KPI, sáu card biểu đồ và sáu bố cục sáng/tối. Từng trang trong 10 trang quản trị đã được mở trực tiếp và tải lại thành công. Thư viện catalog, toast và bảng tùy chỉnh hoạt động. Bộ kiểm tra analytics mở rộng đạt request race, cache, lifecycle, theme, reduced motion, thiếu dữ liệu và lỗi thư viện.

GitNexus báo CRITICAL cho bộ resolve dùng chung và điểm chuyển panel hiện có do phạm vi callers rộng. Thay đổi thêm whitelist URL quản trị và chuyển tab cũ sang điều hướng trang. Cổng detect_changes cuối cùng báo HIGH cho 10 file thay đổi do bộ điều hướng dùng chung. Kiểm thử toàn bộ 132 trạng thái bề mặt, 42 trạng thái điều hướng, luồng analytics và bộ motion đều đạt sau thay đổi. Bản Docker thật cũng qua 10 đường dẫn quản trị và tải lại từng trang.

## Trạng thái môi trường cục bộ

Docker Engine đã được khôi phục sau lỗi metadata BuildKit. Quá trình phục hồi lưu bản sao ổ VM bằng APFS clone và cấu hình daemon gốc trong thư mục `.secrets/docker-recovery-20261107-194843` bị gitignore. Engine được khởi động với data-root tạm để kiểm tra vùng dữ liệu gốc và đổi tên cache BuildKit lỗi thành `buildkit.corrupt-20261107`. Sau đó khôi phục chính xác cấu hình daemon gốc, dựng lại cache và image.

Engine hiện dùng lại `/var/lib/docker`. Các volume `brandtracker_sql-data` và `brandtracker_app-state` tồn tại, SQL Server và API đều healthy. Migration hoàn tất và bản Minia mới chạy tại `http://127.0.0.1:5188/#admin`. Thử nghiệm đăng nhập, dữ liệu quản trị và 101 trang template đã chạy trên SQL/API thật.

`AdminTemplateTests` đã chạy cùng toàn bộ suite có SQL, xác nhận quyền, security stamp và trường hợp tài khoản bị khóa. Toàn bộ 727 kiểm thử .NET đạt, không bỏ qua. Bản sao VM, cache lỗi và vùng recovery tạm được giữ để có thể đối chiếu hoặc khôi phục khi cần.

## Tệp bàn giao

- Phân tích chi tiết và danh mục đầy đủ tại `docs/design/brandtracker-minia-admin-integration-2026-11-07.vi.md`.
- Brief Gemini tại `docs/design/brandtracker-gemini-minia-batch-01.vi.md`.
- Ảnh desktop, mobile và dark mode nằm tại `artifacts/ui-check/minia` trên máy kiểm tra.
- Manifest nguồn tại `frontend/public/minia/manifest.json`.

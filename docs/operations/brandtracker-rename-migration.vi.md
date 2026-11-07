# BrandTracker — chuyển nhận diện và tương thích

## Nhận diện mới

Tên sản phẩm duy nhất: **BrandTracker**. Mô tả: **Theo dõi vấn đề. Cải thiện thương hiệu.** Logo giao diện là chữ B với điểm tín hiệu, tại `frontend/public/brandtracker.svg`. Email hiển thị, tiêu đề trang, nhãn tiến trình, file tải xuống, metadata build và ảnh Docker dùng tên mới.

Solution chính là `BrandTracker.slnx`. Project/namespace/assembly `TopProblem.*` giữ nguyên trong đợt này vì Hangfire lưu tên kiểu/assembly của job và EF có lịch sử migration. Tên sản phẩm không phụ thuộc tên assembly. Việc đổi toàn bộ namespace cần một migration kỹ thuật riêng có kiểm chứng job cũ và recovery.

## Cấu hình

| Mục | Giá trị ưu tiên mới | Tương thích |
|---|---|---|
| Connection string API và EF design-time | `ConnectionStrings__BrandTracker` | Vẫn đọc `ConnectionStrings__TopProblem` khi khóa mới không có |
| Database khi dùng `Db__*` | `BrandTracker` mặc định | Đặt `Db__Database` bằng tên database đang dùng |
| Compose | `BRANDTRACKER_API_KEY`, `BRANDTRACKER_DATABASE` | Copy giá trị key cũ sang biến mới; chỉ định tên DB cũ để dùng dữ liệu cũ |
| Docker image local | `brandtracker:local` | Không đổi tên volume `sql-data` |
| Tài khoản bootstrap mới | `admin@brandtracker.local` | Không đổi email tài khoản đã tồn tại |
| Danh tính assembly, migration, full-text catalog | Tên cũ được giữ | Không sửa bảng migration hoặc tạo database thay thế tự động |
| Cookie, Data Protection app/purpose, browser receipt keys | Tên nội bộ cũ được giữ | Tránh mất phiên, không giải mã được email và mất khóa chống chạy trả phí lặp |
| Biến test và recovery | `TOPPROBLEM_TEST_SQL`, `TopProblemRecoveryAudit_*` | Đây là hợp đồng kỹ thuật hiện có, không phải tên sản phẩm hiển thị |

Với deployment cũ: **sao lưu trước**, giữ nguyên connection string tới database hiện tại và `Business__DataProtectionPath`. Trong Compose đặt `BRANDTRACKER_DATABASE=TopProblem` nếu đó là tên DB hiện tại. Đừng để mặc định `BrandTracker` nếu muốn tiếp tục DB cũ. Không chạy bootstrap trên DB đã có admin.

## Dữ liệu nghiên cứu trước chuyển đổi

Lịch sử và chủ đề cũ tiếp tục đọc được. Không tự biến một chủ đề startup thành một thương hiệu giả. Để tiếp tục một tracker cũ, sửa mục tiêu thành `feedback` và điền đối tượng cụ thể, kiểm tra lại câu hỏi, bản nháp và ngân sách trước khi bật theo dõi. Kết quả AI cũ là lịch sử tại thời điểm chạy; lượt mới dùng phiên bản tổng hợp BrandTracker.

Lịch theo dõi chủ đề sai phạm vi dừng khi tick và không tạo chu kỳ mới. Live job cũ thiếu đối tượng bị hủy và hoàn lượt thu thập. Các schedule quản trị và job đã thực sự chạy cần được rà soát vận hành; không có thao tác xóa/cancel hàng loạt ngầm.

Các PNG trong `ui-new` và `ui-2`, dữ liệu evaluation và báo cáo nghiệm thu cũ là tư liệu lịch sử, không chứng nhận giao diện hoặc chất lượng BrandTracker hiện hành. HTML/tài liệu được đổi tên sản phẩm; ảnh raster lịch sử không được vẽ lại.

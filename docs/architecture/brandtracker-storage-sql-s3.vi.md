# Lưu trữ SQL Server và S3 — hiện trạng và hướng bổ sung

Cập nhật: **19/11/2026**. Đây là phân tích và đề xuất, chưa triển khai S3 hay tạo tài nguyên AWS.

## Hiện trạng đã kiểm tra

- `ContentStore` ghi bài/bình luận, phiên bản, raw metadata và metric vào SQL Server qua EF Core. Canonical content, lọc/purge và invalidation đang dùng cùng mô hình dữ liệu này.
- SQL còn giữ thương hiệu, quyền workspace, review, CRM, kết quả phân tích và Hangfire jobs. Các thay đổi trang crawl/checkpoint cần tính nhất quán giao dịch.
- Chưa có adapter `IAmazonS3`, gói `AWSSDK.S3`, cấu hình bucket hay bước upload object trong đường ghi dữ liệu.
- UI hiện được phục vụ từ `frontend/public` bởi ASP.NET. Báo cáo/export được tạo bởi API; chưa có kho export S3.
- Trước ngày 19/11, thiết kế AWS chủ yếu dự kiến S3 cho log/audit và lược khỏi sơ đồ giản lược. [Bản vẽ hai AZ ngày 19/11](diagrams/README.md) đã bổ sung S3 cho ảnh/file bài viết, báo cáo và audit; đây là kiến trúc mục tiêu, chưa bổ sung adapter hoặc bật lưu object trong ứng dụng.

## Vì sao chỉ SQL ở giai đoạn hiện tại

Baseline chạy local với SQL Server có sẵn, không phụ thuộc tài khoản AWS. SQL đáp ứng các quan hệ brand → review → case → action, quyền sở hữu, chống tạo trùng, revision và hàng đợi Hangfire. Vì vậy, chỉ dùng SQL chưa phải lỗi chức năng.

Tuy nhiên, hiện chưa có lớp object storage cho payload lớn hoặc file. Khi số lượt crawl tăng, lưu toàn bộ raw payload/file trong SQL có thể tăng kích thước DB, thời gian backup và chi phí lưu trữ DB. Cần đo dung lượng thực tế trước khi quyết định chuyển dữ liệu nào.

## Cách phân chia phù hợp cho project

| Dữ liệu | SQL Server | S3 đề xuất |
|---|---|---|
| Brand, tài khoản, quyền, review, case/action, job/checkpoint | Nguồn dữ liệu nghiệp vụ chính | Không thay các bảng này bằng object |
| Nội dung văn bản đã chuẩn hóa để tìm, duyệt và phân tích | Giữ nội dung đang có quyền sử dụng, phiên bản và retention | Chỉ thêm snapshot nếu có mục đích, quyền và hạn lưu rõ ràng |
| Payload crawl lớn | Giữ metadata/index, checksum, object key, trạng thái upload | JSON nén theo lượt/batch; không sao chép cookie, token hay header bí mật |
| Ảnh/chụp bằng chứng/tệp đính kèm được phép lưu | Owner/workspace, content reference, loại file, hạn lưu | Object private; kiểm tra dung lượng, MIME và nội dung tải lên |
| Báo cáo JSON/CSV/PDF | Trạng thái export, phạm vi và quyền tải | File export có thời hạn |
| Log và backup | Audit nghiệp vụ và trạng thái backup | Log AWS hoặc bản backup theo cơ chế riêng; không coi raw archive là backup DB |

Luồng đích: **Crawler → chuẩn hóa/kiểm tra → SQL**, đồng thời ghi artifact theo cơ chế upload có retry → **S3**. SQL giữ `objectKey`, checksum, owner/workspace, content/version, `expiresUtc` và trạng thái artifact. API kiểm tra quyền trước khi đọc hoặc cấp quyền tải object.

S3 không làm nền tảng xã hội bỏ yêu cầu đăng nhập hay giới hạn tốc độ. Kho artifact có thể hỗ trợ xử lý lại dữ liệu đã thu thập hợp lệ; chất lượng và khả dụng của lượt crawl mới vẫn do adapter, ngân sách, retry/checkpoint và nền tảng quyết định.

## Trình tự triển khai đề xuất

1. Đo kích thước `Contents`, `RawJson`, exports, tốc độ tăng và thời gian backup; định nghĩa thời hạn giữ từng nhóm artifact. Không bật lưu vô hạn.
2. Bổ sung hợp đồng artifact store, metadata SQL và cấu hình provider tắt mặc định; giữ chế độ local hoạt động khi chưa cấu hình AWS.
3. Thiết kế upload idempotent và outbox có giới hạn. Không gọi S3 trong khi giữ transaction crawl/SQL lâu; pending upload có retry/cooldown riêng. Nếu dùng SQL làm nơi tạm giữ payload, payload phải có giới hạn và được dọn sau upload; nếu dùng object-first, cần dọn object mồ côi và đối soát trước khi đánh dấu Ready.
4. Thêm adapter S3, kiểm tra checksum và quyền. Không lưu presigned URL lâu dài trong DB; lưu object key. Nội dung riêng tư cần thu hồi tức thì nên đọc qua API kiểm tra quyền, vì URL đã ký có thể còn dùng được tới khi hết hạn.
5. Đồng bộ xóa/suppression/expiry giữa SQL và artifact. Nếu bật Versioning, xử lý cả phiên bản cũ và delete marker; không để phiên bản cũ giữ lại văn bản đã bị yêu cầu xóa.
6. Kiểm thử S3 lỗi/mất kết nối, retry sau restart, duplicate upload, tenant isolation, hết hạn quyền, purge và restore. Canary nhỏ trước khi di chuyển dữ liệu cũ; không xóa bản cũ cho tới khi xác minh.

## Bảo mật và vận hành

Bucket private, bật [Block Public Access](https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html), IAM theo quyền tối thiểu và phạm vi prefix. Khi chạy AWS, dùng role của workload thay vì ghi access key vào source. Áp dụng mã hóa, TLS và policy phù hợp môi trường.

API kiểm tra owner/workspace và trạng thái nguồn trước mỗi lượt tải. [Presigned URL](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) chỉ là quyền tạm thời do IAM principal ký, không thay thế kiểm tra quyền người dùng trong ứng dụng.

[Lifecycle](https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-expire-general-considerations.html) cần quy tắc riêng cho current/noncurrent versions. Lifecycle không thay thế thao tác xóa chủ động khi nguồn bị suppression hoặc quyền thay đổi; đồng thời cần đối soát SQL/object để phát hiện sai lệch.

Chưa có benchmark dung lượng hay báo giá S3 riêng cho project. Không khẳng định thêm S3 tự động giảm tổng chi phí: cần tính cả request, version cũ, retrieval, data transfer và vận hành.

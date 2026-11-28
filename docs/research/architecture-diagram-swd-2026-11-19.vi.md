# Cơ sở trình bày sơ đồ SWD / System Design cho BrandTracker

Ngày 19/11/2026. Phạm vi: bản tổng quan deployment AWS theo ảnh người dùng; cập nhật tài liệu, không thay đổi runtime hoặc tài nguyên AWS.

## Nguồn tham khảo và cách áp dụng

- [C4 Deployment diagram](https://c4model.com/diagrams/deployment): thể hiện instance ứng dụng trên hạ tầng và cho phép lồng deployment nodes. Áp dụng AWS → Region → VPC → AZ → subnet, giữ hai AZ riêng, mỗi AZ có workload của nó.
- [C4 Notation](https://c4model.com/diagrams/notation): thống nhất ý nghĩa phần tử, hướng quan hệ và cách biểu diễn. Đây là bản áp dụng chọn lọc; yêu cầu của người dùng giữ canvas không có nhãn giải thích, nên ý nghĩa số được ghi ở tài liệu thay vì kéo thêm chữ vào hình. Không tuyên bố đây là một mẫu bắt buộc riêng của mọi môn SWD.
- [AWS networking diagram conventions](https://github.com/aws/aws-networking-best-practices/blob/main/content/community/conventions.md): icon đúng đối tượng, bản nguồn draw.io đi cùng PNG và các quy ước hình nhất quán. Giữ icon AWS pin sẵn; không đổi màu logo. Canvas trắng, nền xanh nhạt chỉ ở hai AZ.
- [Microsoft architecture diagram practices](https://learn.microsoft.com/en-us/azure/well-architected/architect-role/design-diagrams): chọn phạm vi, phân lớp thông tin, dùng line weight nhất quán và tránh nhồi mọi subsystem/runtime path vào một trang. Áp dụng tách các control Security/Monitoring khỏi đường payload chính, bỏ những đường policy không cần cho overview.

Các nguồn trên là hướng dẫn kiến trúc và deployment; ảnh đính kèm quyết định bố cục và cách dùng số. Một sequence diagram riêng mới mô tả được toàn bộ thứ tự gửi/nhận, retry và xử lý dữ liệu; hình này không đóng vai trò sequence diagram.

## Thay đổi cụ thể

- Từ 26 xuống **20 connector objects**, các đoạn chung tới một dịch vụ được dùng chung về mặt trình bày để giảm nét trùng. Không có router/microservice mới tại chỗ các đường gặp nhau.
- Mọi mũi tên màu đen, **stroke width 1.0**, đầu mũi tên nhỏ hơn. Đường đứt dùng cho deploy, telemetry và replication; đường liền dùng cho các quan hệ chính.
- Từ 26 số riêng xuống **8 số nhóm**, mỗi số xuất hiện ở hai nhánh tương đương. Chỉ các quan hệ lặp giữa hai AZ mang số. Bốn đường riêng lẻ User–CloudFront, CloudFront–ALB, GitHub Actions–ECR và SQL replication không cần đánh số.
- API–SQL, ALB–API và API–Crawler biểu diễn hướng từ caller đến dịch vụ được sử dụng, tránh thêm một đường phản hồi song song. Bedrock và S3 giữ hai đầu mũi tên để thể hiện gửi/nhận cần thấy trong yêu cầu trước.
- Bỏ icon Internet Gateway và hai đường nối NAT–IGW khỏi overview; hạ tầng egress đầy đủ vẫn phải có trong thiết kế network/IaC. NAT vẫn hiện riêng từng AZ.
- Đưa WAF vào vùng Security cùng IAM, Secrets Manager, KMS, CloudTrail. Các association/policy không kéo xuyên toàn bộ trang. SNS/Budgets giữ trong vùng Monitoring & Cost, lược đường alarm/subscription chi tiết.
- Giữ User, GitHub Actions, hai AZ xanh, SQL Primary/Standby, AI Processing/Bedrock và S3 ảnh/file. Không thêm lại login, SMTP hay search ngoài AWS.

## Số chỉ nhóm quan hệ, không chỉ thứ tự thời gian

| Số | Hai nhánh tương đương |
|---|---|
| 1 | ALB → API tại AZ A/B |
| 2 | API → Crawl tại AZ A/B |
| 3 | API tại AZ A/B → SQL writer/Primary |
| 4 | API tại AZ A/B ↔ Bedrock |
| 5 | API tại AZ A/B ↔ S3 |
| 6 | Crawl tại AZ A/B → NAT cùng AZ |
| 7 | API tại AZ A/B → CloudWatch |
| 8 | ECR → workload API tại AZ A/B |

SQL Standby chỉ nhận replication từ Primary. Không vẽ API đọc/ghi trực tiếp Standby hoặc Bedrock tự lưu kết quả SQL. Nhánh AI vẫn trả về ứng dụng; ứng dụng mới lưu kết quả.

## Kiểm chứng

Exporter kiểm tra XML, ảnh nhúng, parent/child, đầu/cuối connector, màu/độ dày, số nhóm đúng từng cặp và va chạm với icon/tên dịch vụ/tiêu đề vùng. Kiểm tra thêm PNG/SVG đồng nhất với XML, xem preview bằng mắt. Bản trước được giữ trong `brandtracker-aws-architecture-before-swd-2026-11-19.*` để đối chiếu.

Mở [draw.io hiện hành](../architecture/diagrams/brandtracker-aws-architecture.drawio) hoặc [PNG](../architecture/diagrams/brandtracker-aws-architecture.png). Nguồn xuất: `tools/architecture/export_aws_clean_drawio.py`.

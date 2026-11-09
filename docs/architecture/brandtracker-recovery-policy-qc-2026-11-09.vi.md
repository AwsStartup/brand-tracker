# Chính sách khôi phục và số liệu vận hành

Ngày 09/11/2026. Baseline `3821dfca765fd75d3bdbee913c87abe424f27c16`. Tiếp tục phần R2/R6 của roadmap social collection sau khi hoàn tất Admin Twenty. [Kế hoạch triển khai](../plans/2026-11-09-gitnexus-plan-recovery-policy-operations.md), digest `sha256:914d89173a6541bacb8248fef609d57d35a291fde5664fb9edabccd69cf953e9`; không sửa thân kế hoạch gốc.

## Sử dụng

Admin mở **`/#admin/system-config`**. Nhóm **Khôi phục thu thập** có ba trường và dùng cùng luồng bản nháp → kiểm tra → xuất bản / hoàn tác hiện hữu. Mỗi lần xuất bản có phiên bản, hash và audit; hai người ghi trên cùng phiên bản phải tải lại nếu cấu hình đã đổi. Không tạo route thứ12 hoặc một form chỉnh sửa thứ hai.

| Trường | Mặc định | Có thể chỉnh |
|---|---|---|
| Lần tự tiếp tục tối đa | 3 | 0–5 |
| Thời hạn khôi phục | 360 phút | 15–1440 phút |
| Phiên xét mỗi lượt bảo trì | 50 | 1–50 |

Chọn0 chỉ tắt tự tiếp tục cho chu kỳ mới, lượt xử lý đầu vẫn chạy. Chu kỳ đang xử lý hoặc hẹn lại giữ chính sách đã chốt. Tiếp tục thủ công sau kiểm tra ngân sách/trạng thái sẽ chốt chính sách mới; số lượt đã dùng, vị trí thu thập, nội dung và quyền workspace được giữ. Không tăng tốc độ nguồn hoặc tự tăng ngân sách. Lease90giây/heartbeat15giây không đưa vào form.

Panel **Tình trạng khôi phục thu thập** hiển thị sáu chỉ số chính, chính sách đang xuất bản, thời điểm đọc và bảng nguồn có đủ các nhóm trạng thái. Nút **Làm mới số liệu** đọc lại theo yêu cầu; không polling, countdown hoặc biểu đồ giả. Nút **Xem cấu hình khôi phục** đưa về tab cấu hình hiện có. Số0 khác dữ liệu thiếu; tên nguồn lạ được render bằng text. Khi lỗi giữ lần đọc thành công gần nhất và có Thử lại. Phản hồi của trang/tài khoản cũ không được cập nhật giao diện mới.

Đây là số phiên theo trạng thái đang lưu, không phải lưu lượng lịch sử, độ phủ mạng xã hội hoặc sức khỏe worker. Các phiên con của Tìm trực tiếp được loại khỏi tổng. Đến hạn/hết lease chỉ là diện được xét lại; quyền, ngân sách, yêu cầu dừng và khả năng truy cập nguồn vẫn áp dụng. Xem [hợp đồng API và quy tắc phân loại](brandtracker-recovery-policy-api.v1.md).

## Dữ liệu và tương thích

Migration `20261109104510_AddCrawlRecoveryPolicySnapshot` chỉ thêm ba cột nullable, không rewrite dữ liệu cũ hoặc đổi namespace/migration/protection key. Phiên legacy đã bắt đầu chốt mặc định3lần/360phút, giữ deadline cũ; phiên mới chốt Published policy dưới khóa thực thi. Kiểm tra cap/deadline áp dụng cả khi dừng host để tránh hẹn lại vượt giới hạn. Live child không tự resume độc lập. Fencing, source governor, transaction lưu trang và giới hạn ngân sách không thay hợp đồng.

Endpoint `GET /api/admin/collection/recovery` dùng Admin đang hoạt động, no-store, giờ SQL và GroupBy ở SQL. Không trả ID phiên, topic/query, URL, actor/customer, token hoặc cursor. Các nhóm loại trừ nhau và cộng bằng tổng. Read-only endpoint không tạo tác vụ hay gọi nguồn/AI. Admin không được thêm quyền sở hữu CRM.

## Gemini và QC thiết kế

UI R01–R06 thực sự do **Gemini4ArgonHigh (`gemini-4-argon-high`) chạy trực tiếp trong Antigravity** triển khai tại workspace cách ly. Codex kiểm soát backend/controller, nhập code, kiểm tra và tích hợp. [Brief](../design/2026-11-09-gemini-argon-recovery-operations-brief.vi.md) và [biên nhận cùng hash file gốc](../design/2026-11-09-gemini-argon-recovery-operations-receipt.vi.md).

Dùng package MIT TwentyUI2.56.0 đã khóa, ThemeProvider/Button/IconButton/Badge/Tooltip thật. Không cài dependency mới. Source, lock và bundle được đối chiếu bằng build manifest hiện có. CSS chỉ áp dụng panel; giữ giao diện trung tính, bảng cuộn trong vùng riêng, thông tin phụ thu gọn. Không đưa giải thích kỹ thuật dài vào luồng chính.

QC đã sửa lookup nguồn `__proto__`, kết luận trống khi tổng còn thiếu, nhãn phạm vi định kỳ sai và diễn giải thừa. Kiểm tra 390/768/1440, sáng/tối, focus bàn phím, nút mobile44px và giảm chuyển động. Đã xem ảnh render fixture và ảnh panel từ SQL thật. Tương phản token chữ chính/phụ với nền panel: sáng18.08/5.38; tối16.39/5.77. Badge cũng được kiểm tra tương phản trong cả hai theme. Đây là kiểm tra web về khả dụng, không phải chứng nhận tuân thủ nền tảng native.

## Kết quả kiểm thử

| Kiểm tra | Kết quả |
|---|---|
| Toàn repo `./scripts/dev.sh test` | 857 .NET/SQL,40 JavaScript,62 evaluation tests đạt; không skip |
| Chính sách mới | 9 test mới: bounds/types/canonical order; draft/publish/rollback; pin mới/legacy/đang chạy/deferred; cap0/cap/deadline/shutdown; batch; SQL aggregate read-only; quyền/CSRF; manual resume giữ ngân sách/cursor |
| Kiểm thử phân biệt lỗi | Tạm dùng lại cap cố định cũ làm case cap0 thất bại ở Assert.False; khôi phục pinning thì đạt |
| Browser panel | Giá trị thiếu/0/nguồn lạ/prototype; lỗi/thử lại; quay lại trang với phản hồi cũ; đổi actor; không cướp focus; handoff tab;6 tổ hợp kích thước/theme |
| Hồi quy Admin | 11 trang riêng; widget/chart/bảng/thao tác/form/revision; không hồi sinh Minia |
| Smoke SQL thật | 11 route,9 nhóm cấu hình; policy mặc định revision0; số liệu khớp SQL; explicit refresh/handoff; served assets khớp source; không JS error hoặc mutation nghiệp vụ |
| Docker | Build/publish thành công; migrator áp dụng3 cột mới; API ready |

Không gọi crawler hoặc AI để nghiệm thu; khả năng lấy dữ liệu và chất lượng phân loại thực tế không được suy ra từ các kiểm thử này.

## Sao lưu, deploy và bảo toàn kho dữ liệu

Đã tạo bản COPY_ONLY/CHECKSUM, chạy RESTORE VERIFYONLY và chép vào `.secrets/backups/brandtracker-before-recovery-policy-20261109-175458.bak` (23.195.648bytes, quyền600). Trước cập nhật không có phiên Queued/Running.

Local Docker tắt AutoMigrate và có service migrator riêng. Lần smoke đầu phát hiện bước này chưa được chạy khi API được khởi động; đã áp dụng migrator, xác minh migration cuối và chạy lại nghiệm thu thành công. Khi triển khai tiếp phải chạy migrator trước khi thay API; ready check riêng không chứng minh schema đã đúng phiên bản. Không xóa/recreate SQL volume.

Trước và sau migration/smoke đều: **937 Contents,13 CrawlRuns,8 WorkspaceContentGrants,0 AnalysisRuns,0 ProblemMentions**; trạng thái tổng Complete5/Failed5/Partial3. Panel thống kê **11 phiên không phải live**: Complete5/Failed5/Partial1; hai phiên con live bị loại đúng hợp đồng. Theo nguồn: Reddit5,RedditArchive4,YouTube2. Không xuất bản/thay giá/gọi AI/crawl khi smoke.

## Phạm vi và phần tiếp theo

Kiểm tra ảnh hưởng CrawlRun ghi nhận28 phụ thuộc trực tiếp/13 nhóm luồng; thay đổi additive được kiểm tra toàn bộ suite. Source vẫn là chuẩn khi graph không có cạnh. Một số đường paint/clear của graph UI bị liên kết theo tên chung; đã đối chiếu closure cục bộ, không có thay đổi renderer/AI/discovery tương ứng. Mỗi commit qua staged gate đầy đủ; index được dựng lại cưỡng bức với PDG để tránh lỗi incremental đã thấy trước đó.

Lô này hoàn tất chính sách khôi phục và snapshot vận hành. Multi-query discovery có bounds, benchmark AWS/FPTSoftware/FPTUniversity, đánh giá layer lọc trên nhãn tiếng Việt, tenant/SSO/billing thương mại và AWS staging vẫn thuộc các lô sau. Không cam kết thu gom toàn mạng xã hội hoặc tránh mọi checkpoint.

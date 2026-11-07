# Business operations và thông báo email

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 11/10/2026. Đây là phần triển khai tiếp của [mô hình kinh doanh](business-model-and-pricing.vi.md), sau lịch thu thập theo chủ đề và lịch sử/cache nghiên cứu. Bản này không tự bật checkout, xuất bản gói hoặc chiến dịch giảm giá.

## 1. Ba phase đã triển khai

| Phase | Kết quả trong sản phẩm | Phạm vi thực tế |
|---|---|---|
| BIZ-01: nhìn thấy hiệu quả kinh doanh | Quản trị → Hiệu quả kinh doanh & kế hoạch gói | Cửa sổ 30 ngày: tiền thu theo ngày thanh toán, discount, khách mới trả phí, kỳ nối tiếp đã gia hạn, lượt đã tính/hoàn và câu trả lời cache |
| BIZ-02: thiết kế giá có căn cứ | Công cụ mô phỏng biên đóng góp | Thử giá, quota, discount, tỷ lệ dùng, chi phí/lượt, phí thanh toán, hỗ trợ và biên mục tiêu; hiện rõ chi phí/lượt tối đa chấp nhận được |
| BIZ-03: thông báo có lựa chọn | Tài khoản → Thông báo email; Quản trị → Vận hành email | Xác minh địa chỉ, bật/tắt từng nhóm, outbox SQL mã hóa, gửi SMTP có lease/dedup/retry và lịch sử trạng thái |

Các số liệu kinh doanh được đọc từ đơn và lượt thực tế. Chi phí hiện vẫn thiếu telemetry browser, nguồn, embedding và hỗ trợ: API trả `measuredCostVnd: null`, không điền 0 hay giả định thành lợi nhuận thực. Tiền thu bao gồm đơn từng thanh toán rồi thu hồi quyền; chưa trừ hoàn tiền xử lý bên ngoài. Gia hạn đo kỳ Paid kế tiếp bắt đầu đúng lúc kỳ trước kết thúc; không đo tái kích hoạt sau một khoảng nghỉ.

## 2. Gói và ưu đãi dùng để thử thị trường

| Gói cá nhân | Giá thử nghiệm / 30 ngày | Lượt / kỳ | Công việc chính |
|---|---:|---:|---|
| Explorer | 149.000đ | 30 | Khám phá một lĩnh vực, chọn nỗi đau đáng kiểm chứng |
| Founder | 399.000đ | 100 | Kiểm tra nhiều giả thuyết sản phẩm và feedback |
| Research Pro | 999.000đ | 300 | Nghiên cứu thường xuyên cho một người dùng |

Free mặc định 5 lượt/tháng UTC. Giá trên là bộ mẫu, chưa phải giá đã được chứng minh bằng tỷ lệ mua. Cả ba gói giữ cùng tiêu chuẩn bằng chứng; không bán workspace riêng, nhiều ghế hay nguồn dữ liệu bảo đảm luôn hoạt động. Cache hợp lệ và đọc lịch sử không trừ thêm lượt. Tìm trực tiếp rồi tổng hợp AI có thể dùng hai lượt; mua kỳ tiếp theo nối thời gian, chưa phải top-up.

Ưu đãi nên bắt đầu bằng LAUNCH20 cho lần đầu, tối đa 100 đơn trong 30 ngày. Sinh viên: 30% chỉ Explorer và cấp mã sau kiểm tra thủ công; xác minh email hiện tại chỉ chứng minh quyền sở hữu hộp thư, không chứng minh tư cách sinh viên. Cộng đồng: 15% lần đầu, theo mã chiến dịch riêng. Không cộng dồn; không tự bật các mã này trong lần cập nhật.

Trước khi mở bán rộng, dùng công cụ mô phỏng với **100% quota được sử dụng**, cộng cả lượt lỗi mà khách được hoàn. Mục tiêu thử nghiệm: biên đóng góp ≥70%; đây là ngưỡng quản trị đề xuất, không phải cam kết lợi nhuận. Ví dụ Explorer giảm 20%, phí thu tiền 2%, hỗ trợ 10.000đ/kỳ: chi phí mỗi lượt phải ≤779,20đ để đạt 70%. Chi phí 500đ/lượt cho biên khoảng 77,03%. Chưa gồm thuế, CAC, lương và chi phí cố định.

Chạy pilot với 20–30 khách có câu hỏi cụ thể. Đo người dùng đánh dấu insight hữu ích, thời gian đến insight đầu tiên, quay lại đào sâu, chuyển trả phí và gia hạn; không tối ưu chỉ theo số comment hoặc số lần bấm search. Chưa có các chỉ số chất lượng/chi phí này trong dashboard, cần phase tiếp theo.

## 3. Những email hiện có

Tất cả nhóm mặc định tắt. Người dùng phải xác minh đúng email tài khoản rồi chọn nhóm muốn nhận. Không tự đăng ký nhận quảng cáo.

| Nhóm | Khi nào tạo email | Chống lặp |
|---|---|---|
| Xác minh | Người dùng yêu cầu gửi mã | Mã 6 số, hiệu lực 20 phút; cách nhau ≥2 phút, tối đa 5 yêu cầu/24 giờ, tối đa 5 lần thử/mã |
| Thanh toán | Đơn đã ghi nhận Paid | Một email/đơn; xác nhận thanh toán, không phải hóa đơn thuế |
| Hết gói | Gói đang hiệu lực còn ≤3 ngày, chưa có kỳ tiếp theo | Một email/kỳ |
| Hạn mức | Dùng ≥80% lượt trong kỳ | Một email/kỳ; không tự mua thêm hoặc trừ tiền |
| Nghiên cứu | Tổng hợp trong kho hoàn tất hoặc lượt tìm trực tiếp kết thúc | Một email/run; không gửi lại cho bản cache; chỉ đúng chủ sở hữu |
| Thu thập | Admin bật bản tin, từ 08:00 UTC+7 mỗi ngày | Một email cho ngày lịch trước đó: kiểm tra lịch, tác vụ xếp hàng, lượt lỗi/giới hạn |

Bản tin crawl **không đồng nhất tác vụ đã xếp hàng với bài đã tải thành công**. Email nghiên cứu chỉ có trạng thái và đường dẫn đến ứng dụng, không sao chép comment/kết luận có thể bị vô hiệu hóa sau đó. Cần đăng nhập để xem kết quả. Hiện liên kết nghiên cứu mở mục Khám phá/lịch sử, chưa mở trực tiếp từng run.

Worker quét mỗi phút khi server và Hangfire hoạt động; xử lý tối đa 50 tài khoản và 20 email/lượt. Tài khoản được luân phiên theo lần quét cuối; mỗi tài khoản lấy tối đa 30 kết quả nghiên cứu và 50 đơn chưa thông báo/lần. Đây không phải SLA gửi ngay. Kết quả/thanh toán được phát hiện trong cửa sổ tối đa 2 ngày và sau thời điểm bật nhóm; không gửi hàng loạt lịch sử cũ. Bật thêm nhóm đặt lại mốc bắt đầu chung cho các nhóm. Bản tin ngày cũ không được gửi bù toàn bộ sau thời gian server ngừng.

## 4. Cấu hình server

MailKit 4.18.1 được dùng làm SMTP client. Cấu hình qua biến môi trường hoặc secret store của máy chạy API; không commit mật khẩu vào appsettings:

```text
Email__Enabled=true
Email__Host=<SMTP host của nhà cung cấp>
Email__Port=587
Email__Security=StartTls
Email__Username=<SMTP username>
Email__Password=<SMTP app password hoặc SMTP credential>
Email__FromAddress=<địa chỉ gửi đã được xác minh>
Email__FromName=BrandTracker
Email__PublicBaseUrl=https://<tên miền ứng dụng>
Business__DataProtectionPath=<thư mục khóa bền vững của ứng dụng>
```

Port 465 dùng `SslOnConnect`. Không có chế độ SMTP plaintext, bỏ qua chứng chỉ hoặc TLS tự hạ xuống không mã hóa. `PublicBaseUrl` phải là HTTPS tuyệt đối, không chứa userinfo/query/fragment; đây là địa chỉ tin cậy cho liên kết email. Cấu hình cần cả username/password. `Jobs:Enabled=true` và API phải chạy liên tục; máy ngủ/tắt thì lịch không chạy. Khóa Data Protection phải được giữ qua deploy/restart, chỉ tài khoản dịch vụ được đọc; môi trường nhiều instance cần dùng chung kho khóa. Sao lưu khóa và database riêng theo chính sách vận hành.

Kiểm tra domain/sender và SPF/DKIM/DMARC theo nhà cung cấp email trước khi mở nhận thư cho khách. Trong local hiện chưa có SMTP hoặc tên miền công khai được cấu hình; chức năng báo **chưa sẵn sàng**, không giả lập đã gửi thành công. Sau khi cấu hình/restart: đăng nhập tài khoản của bạn → Thông báo email → gửi mã → kiểm tra hộp thư → nhập mã → chọn nhóm. Không cần đưa mật khẩu SMTP, cookie hay mã xác minh vào chat.

## 5. Độ tin cậy, dữ liệu và quyền riêng tư

- Outbox lưu ở SQL: khóa duy nhất `(UserId, EventKey)`; transaction có application lock khi lập kế hoạch. Gửi có lease 2 phút, một worker riêng queue `notifications`; không chặn queue crawl `default` hay `scheduler`.
- Địa chỉ/nội dung thư trong payload được Data Protection mã hóa. Mã xác minh lưu hash; mã trong payload cũng được mã hóa. Payload được xóa sau trạng thái cuối; metadata lịch sử vẫn giữ. Việc này **không xóa nội dung đã crawl**.
- Kiểm tra lại địa chỉ, verified, opt-in và tài khoản còn hoạt động ngay trước gửi; tắt nhóm khiến email chờ thuộc nhóm đó bị hủy khi được xử lý. Bản tin vẫn yêu cầu vai trò Admin.
- Lỗi trước gửi hoặc SMTP từ chối tạm thời được thử lại với thời gian chờ tăng dần, tối đa 5 lần và trong TTL. Lỗi xác thực/SMTP từ chối vĩnh viễn không thử lại tự động.
- Mất kết nối trong lúc gửi hoặc tiến trình chết sau khi claim: trạng thái `Unknown`, **không tự gửi lại** vì có thể SMTP đã nhận. Message-ID cố định hỗ trợ đối soát nhưng không bảo đảm exactly-once.
- `Sent` hiển thị **SMTP đã nhận**, không đồng nghĩa đến inbox. Chưa có webhook bounce/complaint, provider idempotency hay theo dõi mở email.
- Xác minh hết hạn sau 20 phút; thông báo thường sau 2 ngày. Hết hạn giữ metadata và bỏ payload. Khi dịch vụ email tắt, job không gửi hoặc dọn outbox; các mục cũ sẽ được xét hết hạn khi bật lại.
- API account chỉ đọc lịch sử của chính tài khoản; API vận hành chỉ Admin; các thao tác ghi dùng CSRF hiện có. Không trả payload, mã xác minh, SMTP credentials ra API lịch sử.

Tài liệu SMTP chính thức: [MailKit SMTP client](https://mimekit.net/docs/html/T_MailKit_Net_Smtp_SmtpClient.htm), [SendAsync](https://mimekit.net/docs/html/M_MailKit_Net_Smtp_SmtpClient_SendAsync_1.htm). Chưa có marketing campaign, quên mật khẩu tự phục vụ, báo cáo PDF hoặc email gửi dữ liệu khách hàng bí mật.

## 6. Các phase đề xuất tiếp theo

| Ưu tiên | Phase | Điều kiện hoàn thành |
|---|---|---|
| 1 | BIZ-04: cost ledger và chất lượng | Ghi chi phí AI/embedding/browser/source theo request, phiên bản bảng giá; liên kết cache/hoàn lượt; dashboard thiếu dữ liệu phải báo rõ; thêm đánh dấu insight hữu ích |
| 2 | BIZ-05: top-up và hạn mức thu thập | Ledger cấp/tiêu/hoàn bất biến, idempotency, mua thêm lượt trong kỳ, tính trước tổng lượt live + AI; giữ quyền đơn cũ; test cạnh tranh và đối soát |
| 3 | BIZ-06: email production | Xác minh gửi thật trên domain, giám sát queue age/bounce/complaint, kiểm thử restart/backup khóa, link trực tiếp run; cảnh báo vận hành có chống spam |
| 4 | BIZ-07: Team/Business | Tenant isolation cho mọi query/cache/source/report, ghế và quyền, quota nhóm, audit/export; kiểm thử chéo tenant trước xuất bản gói |
| 5 | BIZ-08: tăng trưởng có đo lường | Cohort activation/renewal, giới thiệu có ledger và đảo thưởng, ưu đãi theo hiệu quả thực; chỉ mở gói năm khi quota reset và đổi gói đã đúng |

BIZ-04 đã triển khai snapshot model/đơn giá cho lượt tổng hợp mới, ước tính từ usage receipt, dashboard thiếu thông tin và đánh giá hữu ích có chống đếm trùng cache. Xem [phạm vi và cấu hình](../archive/research-cost-and-quality.vi.md). Bước tiếp theo đã có [nhật ký từng call AI/embedding trong luồng tổng hợp](provider-call-journal.vi.md), token cache provider và sự kiện cache cục bộ; metadata giữ được trước validation và lỗi chưa biết chi phí được hiển thị rõ. Còn chi phí browser/nguồn, legacy/corpus và đối soát hóa đơn. Phần còn lại của BIZ-04 và các phase 5–8 vẫn là backlog, chưa được bán như quyền đã có. Ưu tiên đo giá thành và giá trị nghiên cứu trước mở rộng discount hoặc gói nhiều ghế.

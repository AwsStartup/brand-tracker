# Tài khoản, gói trả trước và quản trị kinh doanh

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

> Cập nhật thương mại 08/10/2026: xem [mô hình kinh doanh và bảng giá](business-model-and-pricing.vi.md). Hạn mức hiện dùng chung cho tìm vấn đề, câu trả lời tổng hợp và tìm trực tiếp; tìm trực tiếp kèm AI có thể dùng 2 lượt. Phần lịch sử triển khai bên dưới phản ánh từng mốc, không thay thế quy tắc mới này.

## Phạm vi đã triển khai

Website có ba màn hình mới: **Tài khoản**, **Gói dịch vụ**, **Quản trị**. Bản này bán quyền tìm kiếm trên thư viện hội thoại công khai do admin vận hành. Không có workspace dữ liệu riêng cho từng khách hàng.

| Người sử dụng | Chức năng |
|---|---|
| Chưa đăng nhập | Xem gói đang mở bán, đăng ký, đăng nhập, dùng mã khôi phục |
| Khách hàng | Tìm vấn đề trong hạn mức, xem phần trăm/bằng chứng, tìm từ khóa và xuất hội thoại công khai, mua gói, xem/hủy đơn chưa thanh toán, đổi mật khẩu |
| Admin | Toàn bộ chức năng nghiên cứu; quản lý crawl, cron, nhập dữ liệu, phân tích AI; quản lý khách hàng, quyền, khóa tài khoản, gói bán, đơn hàng, đối soát, nhật ký |

API kiểm tra quyền ở server. API key workspace cũ không cấp quyền admin khi `Business:Enabled=true`. Dữ liệu fixture và legacy import chỉ admin đọc được qua truy vấn nội dung; thư viện công khai dùng Reddit, Reddit archive, Hacker News, YouTube. Nhóm nghiên cứu hiện là cấu hình dùng chung do admin tạo.

## Đăng nhập admin local

Đã tạo `admin@brandtracker.local`. Mật khẩu ngẫu nhiên nằm trong `artifacts/admin-bootstrap.txt` trên máy của chủ dự án, không được đưa vào Git hoặc trả qua API. Mở `http://127.0.0.1:5188/#account`, đăng nhập và tự đổi mật khẩu trong mục Tài khoản. Sau khi đổi mật khẩu, thông tin ban đầu trong file không còn dùng được.

Trên database mới, chạy một lần:

```powershell
dotnet run --project backend/src/TopProblem.Api -- --bootstrap-admin
```

Lệnh tự migrate và chỉ tạo khi chưa có admin; không ghi đè admin có sẵn. File đầu ra dùng cho triển khai local, không phải cơ chế bootstrap container production. Không có mật khẩu cố định trong source.

Đăng ký mặc định mở; mật khẩu 12–128 ký tự được băm bằng ASP.NET Core PasswordHasher. Cookie HttpOnly/SameSite Strict, phiên tối đa 8 giờ, kiểm tra trạng thái tài khoản ở mỗi request. Đổi mật khẩu, khóa hoặc đổi vai trò vô hiệu hóa phiên cũ. Sai mật khẩu 5 lần khóa 15 phút; API tài khoản có giới hạn request theo IP. Request thay đổi dữ liệu dùng CSRF token. Khôi phục mật khẩu: admin xác minh chủ tài khoản rồi tạo mã một lần, hiệu lực 30 phút và chỉ lưu hash. Chưa gửi email tự động, chưa xác minh email, chưa có MFA. Khôi phục admin khi mất mật khẩu cần quy trình người vận hành server; API không cho tạo mã reset admin.

## Gói, đơn hàng và hạn mức

- Miễn phí: 5 lượt tìm vấn đề mỗi tháng UTC, cấu hình bằng `Business:FreeSearchLimit`.
- Gói Starter cũ vẫn là bản nháp, không bị ghi đè. Bộ mẫu mới: **Explorer 149.000đ / 30 lượt**, **Founder 399.000đ / 100 lượt**, **Research Pro 999.000đ / 300 lượt**, mỗi kỳ 30 ngày. Đây là giá thử nghiệm, chưa mở bán.
- Admin thêm/sửa gói ở Quản trị → Gói dịch vụ. Giá, thời hạn và hạn mức được chụp lại trong đơn; sửa gói không thay quyền của đơn đã tạo.
- Một tài khoản có tối đa một đơn đang chờ còn hạn. Tạo lại cùng gói trả về đơn đó; cần hủy để chọn gói khác.
- Đơn có hiệu lực thanh toán 30 phút. Hệ thống bảo trì lưu trạng thái Expired khi quá hạn.
- Mỗi request tìm ở **Vấn đề** dùng một lượt, kể cả không có kết quả; lỗi xử lý hoàn lại lượt. Các request song song được khóa theo tài khoản để không vượt hạn mức.
- Tìm từ khóa ở **Hội thoại** và đọc bằng chứng không trừ lượt này. Admin không bị trừ hạn mức khách hàng.
- Gói trả phí có hạn mức cho **toàn bộ kỳ**. Gói hết hạn quay về phần miễn phí còn lại trong tháng, không đặt lại số lượt miễn phí đã dùng.
- Mua lại cùng gói nối tiếp thời hạn; mua gói khác khi gói hiện tại hoặc kỳ đã mua trước hết hạn. Không có đổi gói giữa kỳ/proration.
- Cron/crawl/lọc quy tắc vẫn không gọi AI. Khách tìm kiếm có thể kích hoạt embedding câu hỏi; phân tích AI nội dung mới do admin chủ động yêu cầu.

### Khách tự theo dõi gói và thanh toán

Trang **Tài khoản → Gói & lượt sử dụng** hiển thị số lượt còn lại/đã dùng/tổng lượt, thanh tiến độ, ngày kết thúc và các kỳ đã mua trước. Khi còn tối đa 20% lượt hoặc gói còn dưới 3 ngày, trang hiển thị lời nhắc. Mỗi kỳ có hạn mức riêng; mua thêm kỳ không cộng lượt vào kỳ hiện tại và lượt dư không chuyển kỳ. Hiển thị tối đa 10 kỳ sắp tới, kèm tổng số kỳ; lịch sử đơn chứa thông tin từng đơn.

Đơn còn hạn được hiển thị với nút **Tiếp tục thanh toán**. Trang gói nói rõ thời điểm bắt đầu kỳ tiếp theo và vô hiệu hóa chọn gói khác khi khách còn kỳ đã mua. Server vẫn kiểm tra lại điều kiện lúc tạo đơn và nhận tiền. Mốc thời gian trên trang là theo múi giờ trình duyệt.

Màn hình chuyển khoản có nút sao chép tài khoản, số tiền và nội dung. Tự kiểm tra xác nhận mỗi 7 giây khi trang thanh toán đang mở và tab hiển thị; dừng khi rời trang/ẩn tab, tiếp tục khi quay lại. Lỗi kết nối được thử lại và không được coi là thanh toán thành công. Chỉ trạng thái Paid từ server mới cập nhật quyền; dữ liệu trả về chậm của đơn cũ không ghi đè đơn khách đang xem. Chưa có mã QR thanh toán.

`GET /api/billing/subscription` yêu cầu đăng nhập, luôn truy vấn theo tài khoản trong phiên, không nhận userId từ khách. Trả current, remaining, reservedPlanId, paidUntilUtc, upcomingCount, upcoming và pendingOrder. Thông tin này dùng dữ liệu SQL, không gọi AI và không trừ lượt.

## Cấu hình SePay

Đã tích hợp webhook SePay theo hình thức API Key. Chưa tích hợp payOS. Thanh toán là **trả trước qua chuyển khoản, tự kích hoạt sau xác nhận**; không phải tự trừ tiền định kỳ.

Trong `backend/src/TopProblem.Api/appsettings.Local.json`, thêm đối tượng `Business` vào cấu hình có sẵn, **không ghi đè các cấu hình SQL/AI**:

```json
"Business": {
  "Enabled": true,
  "RegistrationEnabled": true,
  "FreeSearchLimit": 5,
  "CheckoutEnabled": false,
  "BankName": "TEN_NGAN_HANG",
  "BankAccount": "SO_TAI_KHOAN_NHAN",
  "BankAccountName": "TEN_CHU_TAI_KHOAN",
  "SePayWebhookKey": "KHOA_NGAU_NHIEN_IT_NHAT_32_KY_TU"
}
```

Có thể dùng biến môi trường `Business__BankName`, `Business__BankAccount`, `Business__BankAccountName`, `Business__SePayWebhookKey`, `Business__CheckoutEnabled`. Không gửi khóa webhook vào chat, không đưa vào source hoặc HTML.

1. Triển khai API trên tên miền HTTPS. URL localhost hiện tại không nhận được webhook từ SePay.
2. Trong SePay, chọn đúng tài khoản ngân hàng nhận tiền, sự kiện **Có tiền vào**, URL `https://TEN-MIEN/api/billing/sepay/webhook`.
3. Chọn xác thực **API Key** với cùng khóa đã cấu hình. Header nhận là `Authorization: Apikey ...`.
4. Mã đơn là `PR` + 10 ký tự hex. Nếu bật bộ lọc mã thanh toán phía SePay, chọn tiền tố `PR`, hậu tố 10 ký tự chữ/số. Code vẫn đọc mã từ nội dung chuyển khoản khi trường `code` rỗng.
5. Kiểm tra cấu hình/test mode trên môi trường riêng trước; bật `CheckoutEnabled=true` và mở bán gói khi chủ dự án sẵn sàng nhận tiền. Khởi động lại API sau khi đổi cấu hình.

Luồng xử lý: xác thực khóa → kiểm tra tài khoản nhận và chiều tiền vào → tìm đúng một mã đơn → đối chiếu số tiền chính xác → kiểm tra đơn còn hạn và tài khoản hoạt động → lưu giao dịch và quyền sử dụng trong cùng giao dịch SQL. Trùng `id` SePay được trả thành công mà không cộng thêm quyền. Khi hoàn tất lưu, phản hồi `200 {"success":true}`. Lỗi database trả lỗi để nguồn gửi lại.

Sai tiền, sai tài khoản, đơn hủy/hết hạn, khách bị khóa hoặc mã không rõ sẽ lưu vào **Đối soát**; không tự cấp quyền. Admin có thể **khớp tiền và cấp quyền** sau khi xem trước và đối chiếu chủ đơn; hoặc **ghi nhận xử lý bên ngoài** mà không cấp quyền. Cả hai đều không chuyển tiền hay hoàn tiền qua ngân hàng. Thu hồi quyền cũng **không hoàn tiền qua ngân hàng**. Khoản hoàn tiền phải được xử lý bên ngoài và ghi chú.

Tài liệu nguồn: [Webhook SePay](https://docs.sepay.vn/tich-hop-webhooks.html), [bảo vệ CSRF của ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery?view=aspnetcore-10.0).

## Quản trị và dữ liệu

Dashboard hiển thị khách hàng (không tính admin), gói đang hiệu lực, tổng tiền các đơn đã thanh toán, thu trong tháng UTC, đơn chờ, giao dịch cần đối soát, lượt tìm và hàng đợi crawl. Số tiền là **gross theo đơn đã xác nhận**, không phải lợi nhuận, MRR hay số dư ngân hàng; chưa trừ hoàn tiền ngoài hệ thống.

Các bảng mới: `BusinessUsers`, `BusinessPlans`, `BusinessOrders`, `BusinessPayments`, `BusinessUsage`, `BusinessAudit`. Migration `20261004144932_BusinessAccounts` đã áp dụng local. Nhật ký ghi tạo tài khoản/đơn, đăng nhập, đổi quyền, khôi phục, thay đổi gói, thanh toán và thu hồi. Không lưu mật khẩu thô hay khóa SePay vào audit.

API chính:

| Nhóm | Đường dẫn |
|---|---|
| Tài khoản | `/api/account/me`, `/csrf`, `/register`, `/login`, `/logout`, `/password`, `/reset` |
| Gói / đơn của tôi | `/api/billing/plans`, `/api/billing/orders`, `/api/billing/orders/{id}`, `/{id}/cancel` |
| Webhook | `POST /api/billing/sepay/webhook` |
| Admin | `/api/admin/overview`, `/users`, `/plans`, `/orders`, `/payments`, `/audit` |

Danh sách khách/đơn/giao dịch/audit phân trang 50 dòng. Đơn hàng lọc theo mã đơn, tên/email khách, trạng thái và ngày tạo; giao dịch lọc theo mã SePay, mã tham chiếu, mã đơn, email, nội dung chuyển khoản, trạng thái và ngày nhận. Ngày lọc theo UTC, mốc cuối không bao gồm ngày đó. Tổng tiền của đơn đã xác nhận được tính trên toàn bộ kết quả lọc, chưa trừ hoàn tiền bên ngoài. Admin không được tự hạ quyền hoặc khóa tài khoản đang đăng nhập; phải giữ ít nhất một admin hoạt động.

### Xử lý giao dịch chưa khớp

1. Vào Quản trị → Đối soát → lọc **Cần đối soát**. Nội dung chuyển khoản, mã tham chiếu, đuôi tài khoản nhận và lý do được hiển thị để kiểm tra.
2. Đối chiếu người chuyển tiền với khách hàng và đơn. Nhập đúng mã đơn rồi bấm **Xem trước quyền sẽ cấp**. Việc xem trước chưa thay đổi đơn hay cấp quyền.
3. Kiểm tra tên/email khách, tên gói, tiền, lượt tìm và thời hạn dự kiến. Ghi rõ căn cứ xác minh từ 10–800 ký tự, rồi bấm **Xác nhận khớp tiền và cấp quyền**.
4. Server kiểm tra lại các điều kiện trong giao dịch SQL. Lịch sử lưu người xử lý, thời điểm, ghi chú; lý do chưa khớp ban đầu vẫn được giữ.

Chỉ áp dụng giao dịch **tiền vào đã xác minh đúng tài khoản nhận**, số tiền bằng chính xác giá đơn; đơn ở trạng thái Pending hoặc Expired, khách đang hoạt động và không có gói khác còn hiệu lực. Không chuyển giao dịch đã gắn đơn A sang đơn B. Giao dịch đã cấp quyền hoặc đóng xử lý không dùng lại được. Hai admin xử lý đồng thời chỉ có một thao tác thành công.

Giao dịch thiếu/thừa tiền, sai tài khoản, chuyển ra hoặc đơn bị hủy cần xử lý riêng với khách. Nút **Ghi nhận đã xử lý bên ngoài** lưu kết quả, không cấp quyền. Chưa hỗ trợ cộng nhiều khoản nhỏ cho một đơn hoặc chia khoản lớn cho nhiều đơn.

Migration `20261004153912_PaymentReconciliation` bổ sung thông tin nhận tiền và xử lý. Giao dịch cũ mặc định chưa xác minh tài khoản nhận; hệ thống không tự suy đoán từ nhãn cũ để cấp quyền. Mã tài khoản chỉ lưu bốn ký tự cuối cho đối soát; nội dung chuyển khoản chỉ admin đọc qua API đối soát.

API bổ sung: `GET /api/admin/payments/{id}/preview?orderCode=...`, `POST /api/admin/payments/{id}/apply` với `{ "orderCode": "PR...", "note": "Căn cứ xác minh..." }`. Endpoint `/review` vẫn dùng cho đóng xử lý bên ngoài. `/api/admin/payments` nay trả `{total,page,pageSize,items}` thay cho mảng cố định 100 dòng.

## Vận hành và giới hạn trước khi bán thật

- Chạy HTTPS cho production; cookie production chỉ gửi qua HTTPS. Reverse proxy cần giữ đúng Host và không công khai cổng SQL.
- Khóa Data Protection cần lưu bền vững ở thư mục riêng ngoài wwwroot, cấu hình `Business:DataProtectionPath`; cấp quyền đúng cho tài khoản chạy ứng dụng và sao lưu cùng database. Không chia sẻ thư mục này công khai.
- Compose hiện là cấu hình development local HTTP với API key; mặc định tắt Business trong Compose. Muốn triển khai tài khoản qua container cần cấu hình HTTPS, thư mục khóa bền vững và bootstrap admin riêng trước khi bật Business.
- Bật `Business:Enabled=false` khôi phục chế độ workspace/API key cũ. Không dùng chế độ này cho một website bán gói công khai.
- Chưa có MFA, xác minh email, gửi hóa đơn/email, mã giảm giá, tự trừ tiền định kỳ, tự hoàn tiền, tổ chức nhiều thành viên, dữ liệu riêng từng workspace hoặc kế toán thuế. Không xem bản này là hoàn tất toàn bộ vận hành SaaS.
- Chính sách bán hàng, hỗ trợ, riêng tư và nội dung giới thiệu cần chủ dự án chốt trước khi nhận tiền. Hiện không tự công bố điều khoản hay danh tính doanh nghiệp.

## Kiểm chứng

Kiểm tra bổ sung ngày 05/10/2026: 153 tests .NET và 5 tests JavaScript đạt (0 lỗi, 0 bỏ qua). SQL/HTTP xác minh cách ly tài khoản, lượt còn lại sau hoàn lượt, các kỳ nối tiếp và đơn hết hạn/thu hồi. JavaScript kiểm tra mất kết nối, không dựng lại form khi vẫn Pending, phản hồi cũ, dừng khi rời trang/ẩn tab và cập nhật sau Paid. Chạy frontend tests bằng `node --test frontend/tests/business-ui.test.cjs`.

Trên database mô phỏng riêng, giao diện đã hiển thị 12 lượt còn lại trong 100 lượt và một kỳ mua trước; nút Tiếp tục thanh toán mở đúng đơn. Webhook giả lập làm trang tự chuyển sang Đã thanh toán và cập nhật kỳ tiếp theo, giữ nguyên hạn mức kỳ hiện tại. Ảnh: `artifacts/ui-check/subscription-paid-simulation.png`. Đây không phải thanh toán ngân hàng thật. Tài nguyên giao diện được gắn phiên bản để tránh tải lẫn mã cũ trong bộ nhớ đệm.

153 tests .NET và 5 tests JavaScript đạt, 0 lỗi, 0 bỏ qua, gồm SQL integration và HTTP cookie/CSRF. Kiểm tra: API key không vượt qua đăng nhập, member không gọi được admin/crawl/đối soát, không đọc/hủy đơn người khác, khóa tài khoản vô hiệu hóa phiên, hạn mức đồng thời, hoàn lại lượt lỗi, giá chụp trong đơn, gia hạn nối kỳ, webhook giả mạo/sai tiền/sai tài khoản/trùng ID, đơn hết hạn, khôi phục một lần, không lộ nội dung legacy/fixture cho member. Đã kiểm thử luồng khách mua gói qua HTTP → webhook giả lập → quyền sử dụng; đối soát tiền chưa có mã đơn, cấp quyền một lần, tranh chấp giữa hai admin, cùng bộ lọc ngày/trạng thái/khách hàng.

Đã kiểm tra giao diện đăng nhập admin và tạo gói Starter nháp trên website local. Kiểm thử thanh toán dùng database thử nghiệm riêng và payload giả lập; **chưa nhận chuyển khoản thật hoặc webhook live từ SePay**. Không bật cổng thanh toán và không mở bán gói trong lần triển khai này.

Đã kiểm tra trang quản trị ở desktop và kích thước 390 × 844, không tràn ngang và không ghi nhận lỗi console trong phiên kiểm tra. Trang gói công khai không hiển thị gói nháp và báo chưa mở bán. Ảnh local: `artifacts/ui-check/business-admin-final.png`, `business-admin-mobile.png`, `business-account.png` (artifact kiểm tra, không commit).

Đối soát bổ sung đã kiểm tra trên database mô phỏng riêng: admin xem trước khách/gói/thời hạn, xác nhận cấp quyền, đơn chuyển sang Paid và giao dịch sang Applied, chỉ có một sự kiện PaymentReconciled. Bộ lọc Cần đối soát trên giao diện trả về 0 sau xử lý. Bộ lọc đơn theo email + trạng thái + ngày và giao dịch theo email + trạng thái đã kiểm chứng qua HTTP; phiên trình duyệt tiếp theo bị gián đoạn nên không coi các bộ lọc này là đã kiểm tra thêm qua UI. Lý do cần đối soát ban đầu được ghi nhãn riêng, tránh nhầm với trạng thái hiện tại. Ảnh xem trước: `artifacts/ui-check/billing-reconciliation-preview.png`; kết quả: `artifacts/ui-check/billing-reconciliation-result.json`. Số tiền trong các artifact này là dữ liệu mô phỏng, không phải doanh thu thật.


## Triển khai giá và ưu đãi ngày 08/10/2026

- Trang Gói dịch vụ giải thích hai nhu cầu startup/feedback, quyền lợi chung, cách tính lượt và giới hạn dữ liệu. Khi chưa có gói nào được mở bán, trang hiển thị ba **đề xuất giá** riêng, không cho mua gói nháp.
- Quản trị → Gói dịch vụ → **Thêm 3 gói đề xuất ở dạng nháp**: thao tác idempotent, không sửa gói/đơn cũ. Đã tạo Explorer, Founder và Research Pro trên localhost; Starter nháp cũ giữ nguyên.
- Phần **Ưu đãi có kiểm soát** tạo mã nháp, sau đó bật/tắt riêng. Mẫu LAUNCH20 giảm 20%, 100 lượt, 30 ngày, chỉ lần thanh toán đầu. Đã lưu LAUNCH20 dạng tắt trên localhost. Mã sinh viên cần chọn gói Explorer và tài khoản đã xác minh; không tự suy đoán đủ điều kiện từ đuôi email.
- Checkout có bước xem giá và nhập mã, hiển thị giá gốc/giảm/cần trả. Quote không giữ chỗ; tạo đơn kiểm tra lại trong transaction. Đơn lưu snapshot, webhook và đối soát dùng số tiền sau giảm. Thay mã khi có đơn Pending yêu cầu hủy hoặc tiếp tục đơn đó.
- Campaign có giới hạn toàn hệ thống, một lần/tài khoản và tùy chọn gói/tài khoản cụ thể; các đơn Pending còn hạn giữ chỗ. Hủy/hết hạn trả chỗ; đơn Paid hoặc đã thu hồi vẫn tính là đã dùng. Đối soát đơn hết hạn kiểm tra lại quota và mua đầu để tránh vượt giới hạn.
- Migration `20261008105131_CommercialDiscounts` thêm bảng `BusinessDiscount` và snapshot discount trên `BusinessOrders`; đơn cũ lấy giá niêm yết bằng `AmountVnd` khi chưa có trường mới.
- API: `POST /api/billing/quote`, `POST /api/admin/plan-templates`, `GET/POST /api/admin/discounts`, `POST /api/admin/discounts/{id}/state`. Mọi mutation dùng CSRF; API admin không mở cho member.

Kiểm chứng cuối: **339 kiểm thử .NET đạt, 0 bỏ qua**, 5 kiểm thử polling thanh toán và Playwright commercial đều đạt. SQL kiểm tra snapshot, số tiền webhook, mã hết lượt, đồng thời giành lượt cuối, hủy/hết hạn trả chỗ, điều kiện tài khoản/gói/mua đầu, idempotency bộ mẫu và đối soát trễ. Playwright dùng mock cho đơn thanh toán, xác minh mã sai, CSRF, phản hồi quote cũ, giá sau giảm và sáng/tối/mobile. Local thật đã kiểm tra tạo gói nháp và mã nháp, CSRF admin và chặn anonymous; không nhận thanh toán ngân hàng thật.

Báo cáo: `artifacts/commercial-verified-tests/`, `artifacts/commercial-local-result.json`, `artifacts/ui-check/commercial/`. Checkout vẫn tắt; không gói mới hoặc mã ưu đãi nào được tự bật bán.

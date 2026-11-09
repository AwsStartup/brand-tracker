# Khôi phục phiên thu thập và giao diện vận hành

Ngày 09/11/2026. Baseline `32eba91ddb01f2e00e9e08252d0d6f40d1df9a0e`. Tiếp tục R2 của [kế hoạch social collection](../plans/2026-11-08-gitnexus-plan-resilient-social-collection.md), digest `sha256:088519f62c20114cc94a1bfb12a8e5037dfcdf1a31074f7ca9529e652dd3bcb2`. Kế hoạch gốc giữ nguyên; các thay đổi đã giao ở lô source governor được đối chiếu lại trước khi triển khai.

Cập nhật tiếp theo cùng ngày: [chính sách khôi phục có phiên bản và số liệu vận hành](brandtracker-recovery-policy-qc-2026-11-09.vi.md) bổ sung form Admin cho giới hạn3lần/6giờ/50ứng viên. Các hằng số mô tả bên dưới là baseline của lô này, không phải trạng thái cấu hình mới nhất.

## Kết quả sử dụng

Admin mở **Theo dõi & thu thập → Nguồn & vận hành → Tiến độ thu thập**. Bảng lịch sử có nguồn, trạng thái, bình luận đã lưu, lượt tải đã dùng/tối đa, phần chờ, phần chưa giải quyết và thời điểm ghi nhận. Chọn một dòng để xem chi tiết, dừng hoặc tiếp tục khi đủ điều kiện. API lấy tối đa 100 phiên gần nhất; vùng lịch sử cuộn riêng để danh sách dài không đẩy phần chi tiết xuống quá xa.

| Tình huống | Hành vi |
|---|---|
| Nguồn đang bận, tạm nghỉ hoặc rate limit | Lưu lịch đủ điều kiện thử lại; giữ phần đã lưu, cursor và ngân sách. |
| Tiến trình chết hoặc mất quyền giữ phiên | Phiên có lease hết hạn được nhận lại, trong giới hạn số lần và thời hạn. Tiến trình cũ không được ghi đè trang mới. |
| Nguồn cần đăng nhập/xác minh hoặc từ chối truy cập | Dừng để người vận hành kiểm tra; không tự tiếp tục các trường hợp này. |
| Admin dừng phiên đang chạy | Hiện đã gửi yêu cầu dừng cho tới khi tiến trình xác nhận. Phiên đang chờ hoặc deferred có thể dừng ngay. |
| Admin tiếp tục phiên Partial/Failed/Cancelled | Nhập tổng ngân sách lớn hơn số đã dùng và giới hạn bình luận tối thiểu bằng số đã lưu. Không tự nâng ngân sách. |
| Phiên con thuộc tìm trực tiếp | Không tiếp tục độc lập ngoài biên nhận, hạn mức và thời hạn của lượt tìm cha. Tạo lượt tìm mới khi cần. |

`Complete` chỉ phản ánh kết quả của lượt thu thập trong giới hạn cấu hình. Số bình luận đã lưu không chứng nhận độ phủ toàn nền tảng. Thời điểm thử lại là mốc đủ điều kiện đưa vào hàng đợi; việc thực thi còn phụ thuộc nhịp maintenance mỗi phút, worker, quyền và khả năng truy cập nguồn.

## Cơ chế dữ liệu và xử lý

Migration `20261109082508_DurableCrawlRecovery` bổ sung sáu cột và một index vào `CrawlRuns`. Các trạng thái lưu SQL cũ được giữ. API chiếu `Queued` có `NextAttemptUtc` thành `Deferred`; không đổi định danh assembly hoặc migration cũ.

Mỗi phiên có execution token, lease 90 giây và heartbeat 15 giây, dùng đồng hồ SQL và application lock theo ID phiên. Lease của phiên độc lập với permit điều phối nguồn đã giao ở lô trước. Hai worker cùng nhận một phiên chỉ có một worker được lấy quyền xử lý. Mỗi lần gửi request dữ liệu qua SourceHttp/RedditClient phải đặt trước ngân sách bền trong SQL, kiểm tra lại quyền workspace, cancellation và quyền giữ phiên. Reddit OAuth kiểm tra quyền trước bước xin token; cách tính ngân sách request dữ liệu hiện có được giữ.

Ngân sách đặt trước được giữ kể cả khi mất phản hồi hoặc tiến trình chết sau khi đặt trước. Đây là cách tính bảo thủ, không phải số request mà nền tảng xác nhận đã nhận. Lượt chờ permit chưa gửi không tiêu ngân sách dữ liệu. Không cam kết mạng chỉ gửi đúng một lần: một trang có thể được tải lại sau gián đoạn, vẫn dùng ngân sách còn lại và được khử trùng theo ID.

Trước khi ghi trang, transaction hiện hữu giữ khóa phiên rồi kiểm tra token, lease, cancellation và quyền. Nội dung, cursor và admission theo workspace tiếp tục lưu cùng transaction. Hoàn tất phiên cũng phải khớp token và lease; completion cũ không được ghi đè kết quả mới. Cursor chỉ tiến sau trang đã commit. Dữ liệu của transaction bị rollback không được flush bởi bước kết thúc phiên.

Tự khôi phục tối đa **3 lần trong 6 giờ**. Các giới hạn này hiện là hằng số, chưa có form Admin điều chỉnh. Dừng host bình thường có thể hẹn lại sau tối thiểu 30 giây. Nguồn trả cooldown dùng mốc đã biết, với khoảng chờ tối thiểu 10 giây. Hết ngân sách, số lần hoặc thời hạn thì cần Admin kiểm tra và tiếp tục rõ ràng. Tiếp tục thủ công đặt lại số lần/thời hạn khôi phục, giữ số lượt đã dùng.

Maintenance xử lý tối đa 50 ứng viên mỗi lần. Phiên legacy Running không có execution token và không cập nhật quá 10 phút được đánh dấu gián đoạn, giữ phần đã lưu và chờ kiểm tra thủ công. Không tự replay worker cũ chưa có fencing. Các phiên `live:` bị loại khỏi hàng đợi khôi phục độc lập; trước request mới còn kiểm tra trạng thái và cancellation của lượt tìm cha.

## Quyền và hợp đồng API

`GET /api/runs`, chi tiết, cancel và resume tiếp tục yêu cầu Admin khi chế độ tài khoản bật. Đây là lịch sử vận hành toàn hệ thống, không phải lịch sử CRM cá nhân và không mở quyền đọc corpus. DTO không chứa execution token, idempotency key, request hash hoặc Topic/query riêng tư. Mở hội thoại vẫn đi qua kiểm tra grant hiện hữu.

Resume từ chối phiên live, phiên không ở trạng thái được tiếp tục, lease còn hiệu lực hoặc ngân sách không đủ. Cùng một phiên chỉ enqueue một lần cho các request resume liên tiếp. Cancellation không giả lập xác nhận từ tiến trình. Quyền Admin không bỏ qua quyền sở hữu CRM hay quyền thu thập được chốt theo workspace.

## Gemini 4 Argon và QC giao diện

Đã chọn đúng `gemini-4-argon-high`, effort high, qua Antigravity `agy`. [Brief R01–R08](../design/2026-11-09-gemini-argon-crawl-recovery-brief.md) và [biên nhận model/hash](../design/2026-11-09-gemini-argon-crawl-recovery-receipt.json). Gemini nhận hợp đồng UI và semantic tokens; không gửi secrets hoặc corpus khách hàng.

Cả lần sinh và lần tiếp tục kiểm tra đều trả envelope `ERROR` với lỗi stream bị gián đoạn. Structured output nhận được chứa đủ hai file và tám task; lần tiếp tục trả `complete: true`. Đây không phải xác nhận transport thành công. Codex kiểm tra độc lập cú pháp, an toàn DOM, tích hợp, ảnh và luồng browser trước khi sử dụng. Không thay bằng model khác.

Codex triển khai backend/controller và sửa phần QC: bộ đếm chỉ nhận số nguyên không âm; bố cục host/hidden được scope; lịch sử dài cuộn riêng; giữ vị trí bàn phím sau refresh mà không lấy lại focus nếu user đã chuyển sang chỗ khác. Khi chọn phiên mới, bỏ ngay thao tác của phiên cũ; phản hồi chi tiết đến muộn hoặc thuộc actor cũ không thay lựa chọn mới. Nhãn yêu cầu dừng không tự chuyển thành đã dừng. Inputs ngân sách giữ nguyên qua polling.

UI dùng DOM text an toàn, semantic tokens, mobile 390px, dark mode, nút tối thiểu 44px và reduced-motion. Loading chỉ theo yêu cầu đọc đang chạy; không có countdown hoặc phần trăm tiến độ suy đoán.

## Kiểm thử và triển khai

Full suite cuối đạt 848 .NET/SQL, 39 JavaScript và 62 evaluation tests, không skip. Ca API tích hợp mới kiểm chứng: guest/member bị chặn; Admin/CSRF đúng; DTO an toàn; dừng deferred và dừng pending khác nhau; resume giữ cursor/ngân sách; ngân sách không tăng bị từ chối; resume lặp chỉ enqueue một lần; phiên live không resume độc lập.

12 ca SQL mới kiểm tra duplicate worker, lease hết hạn, completion cũ, tiếp tục từ cursor đã commit, ngân sách còn lại, bốn lý do cần can thiệp của người vận hành, giới hạn số lần/thời hạn, thu hồi membership và cancellation trước request, hủy lượt tìm cha, ứng viên maintenance và worker legacy. 71 ca collector/governor/owned/live hiện hữu đã chạy riêng đạt trước full suite.

Browser fixture mới đạt: text dạng HTML không thực thi, thời gian thực từ metadata, ngân sách nhập rõ ràng, retry khi lỗi, keyed rows/focus, chuyển lựa chọn khi mạng chậm, phản hồi chồng nhau, pending cancellation, live exclusion và actor isolation. Ca mạng chậm thất bại khi phục vụ lại controller trước bản sửa, đạt với bản sửa. Ca mất focus cũng thất bại trước khi sửa. Hồi quy source health, collection workspace và 42 tổ hợp navigation đều đạt.

Một đợt browser hồi quy ban đầu chưa tải xong script từ preview; khởi động lại preview với log chuyển ra file rồi chạy lại cả hai fixture đạt. Một lần làm mới graph bị chậm và làm phình bộ chỉ mục; dừng tiến trình do phiên này tạo, xóa riêng index sinh tự động và rebuild đầy đủ bằng cùng CLI 1.6.12/schema 4. Chỉ dùng lại graph sau khi status/context xác nhận current, complete. Không dùng receipt `incremental-in-progress` làm gate.

Commit backend `9a3e6f0` qua staged gate với 79 symbol và 62 flow; commit UI `9824f98` với 86 symbol và 193 flow, không partial/truncated. Phạm vi rủi ro CRITICAL đã được đối chiếu: backend là ngân sách/request/collector và mô hình SQL dùng chung. Với UI, các tên `update`, `dispose`, `create` tạo thêm liên kết suy đoán sang view khác; source xác nhận view mới chỉ được mount trong controller, có hai cầu nối từ app. Các hồi quy navigation/collection/source health và smoke thật kiểm tra các cầu nối này. Không suy ra đường gọi thực chỉ từ tên chung trong đồ thị.

Trước migration: không có crawl Queued/Running, đã dừng API cũ và tạo SQL COPY_ONLY backup 22.147.072 byte, checksum và RESTORE VERIFYONLY đạt. Không reset volume. Đã build lại Docker, áp migration và xác nhận API ready. Smoke đọc SQL/API/UI thật đạt 13 dòng lịch sử, quyền Admin, DTO an toàn, asset phục vụ khớp byte, chọn chi tiết, dark/mobile không tràn ngang và không lỗi JavaScript. Không crawl bên ngoài hoặc gọi AI tính phí trong smoke.

Corpus trước/sau giữ **937 Contents, 13 CrawlRuns, 8 WorkspaceContentGrants, 0 AnalysisRuns, 0 ProblemMentions**. Các ca ghi dữ liệu dùng database test riêng và được dọn bởi fixture.

## Trạng thái kế hoạch và bước tiếp theo

Lô này giao phần thực thi bền của R2 và UI vận hành phiên, tiếp nối source governor. Chưa hoàn thành toàn bộ Definition of Done của kế hoạch social collection: còn adapter/coverage metrics, policy khôi phục có cấu hình và observability, profile nguồn theo workspace, nhiều query/dedupe, corpus gán nhãn AWS/FPT Software/FPT University và benchmark độ chính xác/khả năng thu thập. Không suy ra giảm checkpoint hay độ phủ từ fixture offline.

Khi rollout sang môi trường nhiều replica, drain worker cũ trước khi chạy phiên bản mới; không trộn worker chưa có fencing với worker có fencing trên cùng tập phiên. AWS staging và kiểm chứng nguồn thực theo hợp đồng truy cập là lô tiếp theo, chưa được nghiệm thu trong bản local này.

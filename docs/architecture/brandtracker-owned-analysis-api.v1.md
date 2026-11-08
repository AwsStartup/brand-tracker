# Phân tích gắn workspace — C02b

Ngày 08/11/2026. Tiếp nối [crawl gắn workspace](brandtracker-owned-crawl-api.v1.md). Lô này bảo vệ ThreadIntelligence/AnalysisJob; C02/G1 còn các đường TopicFollow, thông báo, artifact và staging.

## Gửi yêu cầu và quyền đọc

`POST /api/threads/{id}/analyses` giữ quyền Admin, CSRF và payload hiện hữu. Workspace/actor lấy từ middleware sau xác thực. Transaction gửi yêu cầu lưu `WorkspaceAnalysisScope` cùng run/units; scope gồm workspace, owner và hash của security stamp hiện hành, không lưu bản rõ stamp. Middleware giữ hash của stamp đã xác thực trong request; capture so với hash hiện hành để chặn credential rotation giữa authentication và submission. Composite FK buộc actor là owner workspace. Run được tạo qua API-key/local không bật Business giữ receipt cũ.

Key của yêu cầu đăng nhập được băm theo workspace/actor. Retry trong cùng phạm vi dùng một run; key khác nhưng cùng context/config/budget chỉ dedupe với active run cùng workspace và stamp. Không reuse active run cũ không có scope hoặc run của workspace khác. Nếu stamp đã đổi, cùng key cũ trả `AnalysisAccessRevoked`; phiên mới dùng key mới để tạo yêu cầu mới.

Run/units/mentions/vectors mới chỉ đọc được trong workspace đã gửi, ngay cả khi hai workspace cùng có grant đối với bài nguồn. Các API đọc run, units, thread intelligence, graph/vector và cancel kế thừa query filter. Kết quả legacy không có scope giữ hợp đồng đọc theo grant nguồn; cần tiếp tục review nguồn gốc trong C02. Không tự suy đoán owner/backfill scope cho chúng.

## Worker và các ranh giới thực thi

Giữ nguyên kiểu Hangfire `AnalysisJob` và chữ ký `RunAsync(Guid,CancellationToken)`. Worker đọc scope đã lưu, bind query context và luôn khôi phục context trước đó khi kết thúc, lỗi hoặc shutdown. Lời gọi đã có workspace khác bị từ chối trước khi đổi dữ liệu. Maintenance re-enqueue cùng run ID nên giữ nguyên scope.

Kiểm tra membership Active, account enabled, stamp và quyền root trước khi đọc context, mỗi unit, mỗi request extraction kể cả stage thứ hai, dùng cache, embedding và publish. Nội dung/derived reads dùng query filter; chỉ cập nhật trạng thái, lease và usage theo đúng run ID mới dùng truy vấn điều khiển bỏ filter để vẫn hủy được job sau thu hồi.

Thu hồi quyền đặt run `Cancelled`, `CancelRequested=true`, lỗi `AnalysisAccessRevoked`, giải phóng lease và hủy pending/processing units. Không ghi output, cache hoặc vector của unit vừa bị thu hồi. Giữ counters/token đã quan sát; `UsageIncomplete` bảo thủ khi dừng ở unit đang gọi provider. C03 vẫn cần ledger/cost journal để tách known/unknown cost chính xác.

Publish nằm trong serializable transaction và dùng khóa `workspace-content:<id>` chung với thu hồi grant. Membership/account/grant được kiểm tra lại trước khi ghi; stamp và grant giữ khóa đọc tới commit. Request HTTP đã gửi có thể hoàn tất; kiểm tra chặn bước provider/publish tiếp theo, không hứa dừng tức thời request đang bay. Không hoàn tác kết quả đã commit hợp lệ trước thu hồi.

Job legacy không có scope trong Business mode dừng với `AnalysisScopeMissing` trước provider call; giữ kết quả đã hoàn tất. Chế độ local/API-key tắt Business vẫn cho phép job hệ thống có chủ đích. Đây là khác biệt có chủ ý để không chạy AI từ authority chưa xác định.

Shutdown giữ lease hết hạn để maintenance phục hồi; unit Processing chuyển `AiCallInterrupted`, không tự lặp call có thể đã bị tính phí. Đường lỗi này cũng khôi phục scope và bảo toàn counters.

## Migration và rollback

`20261108032404_OwnedAnalysisWorkspaceScopes` thêm bảng scope; không backfill owner, không sửa source data, crawl history hoặc kết quả legacy. Trước rollout phải backup/VERIFYONLY.

Down không được chỉ bỏ scope vì sẽ biến kết quả riêng thành legacy đọc chung. Down xóa các run có scope mới cùng units/mentions/vectors phụ thuộc và cache của các bài liên quan, rồi bỏ bảng scope. Canonical content, grant/crawl và run legacy được giữ. Cache cùng bài có thể được tạo lại. Backup cần thiết để phục hồi kết quả phân tích riêng sau downgrade; ưu tiên roll forward khi có dữ liệu mới.

## Còn lại

Pin stamp cho crawl đã có workspace scope; scope cho NDJSON import/lịch quản trị; TopicFollow settle/synthesis, notification planner/outbox/email và artifact; concurrency/retention/provider/export staging. Chưa chứng nhận cách ly toàn hệ thống hoặc mở cộng tác CRM, paid pilot/AWS.

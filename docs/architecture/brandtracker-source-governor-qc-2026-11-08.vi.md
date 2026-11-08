# Điều phối nguồn thu thập và trạng thái vận hành

Ngày 08/11/2026. Baseline `259ba2e232bc8a525bd137833caa6cca8788b961`. Tiếp nối lô giao diện thu thập theo hồ sơ brand và kế hoạch social collection miễn phí.

## Chức năng đã triển khai

Các bộ tải HTTP của Facebook, Threads, TikTok, YouTube, Hacker News và Reddit Archive dùng chung bộ điều phối lưu SQL. Tìm kiếm trình duyệt của Facebook/Threads/TikTok/YouTube dùng cùng khóa nguồn với bộ tải bài. API Reddit tiếp tục dùng bộ giới hạn riêng. Phạm vi khóa là nguồn trên cùng database, phù hợp egress và phiên server đang dùng chung. Chưa có phân vùng proxy, danh tính truy cập hoặc workspace cho khóa này.

Bảng `SourceGateStates` giữ trạng thái vận hành theo nguồn và không chứa truy vấn, URL, cookie, API key hoặc nội dung khách hàng. Mỗi lần xin lượt dùng transaction và SQL application lock. Đồng hồ SQL xác định thời điểm giữ lượt và tạm nghỉ. Token giữ lượt có hiệu lực 90 giây, dài hơn deadline HTTP 30 giây và tìm kiếm trình duyệt 50 giây. Token ngăn tác vụ cũ ghi đè trạng thái của tác vụ mới sau khi hết hạn. Đây là fencing của bộ điều phối nguồn, chưa phải fencing cho toàn bộ worker/cursor.

Nhịp truy cập ngắn có thể chờ tối đa 30 giây và tôn trọng cancellation token. Nguồn đang có tác vụ hoặc thời gian tạm nghỉ vượt khoảng chờ trả mã `SourceBusy` / `SourceCoolingDown` và thời điểm đã biết. Bước xin lượt nằm trước khi trừ request budget và gửi request. Các giới hạn, cursor, quy tắc admission và transaction lưu nội dung hiện có tiếp tục được giữ. Cấu hình nhịp riêng của adapter vẫn có thể thấp hơn trần phối hợp chung.

Khi nhận 429, bộ điều phối giữ thời gian dài hơn giữa mức tạm nghỉ cấu hình và Retry-After. HTTP-date và delta seconds được hỗ trợ. Phản hồi tạm thời như 503 có Retry-After cũng được giữ chung, kể cả khi tiến trình khác tiếp tục công việc. HTTP 401/403 và kết quả trình duyệt cần đăng nhập hoặc xác minh có thời gian tạm nghỉ riêng. Chỉ nhận các outcome nằm trong allowlist. Phản hồi HTTP thành công ghi nhận transport thành công, không xác nhận parser đã lấy đủ dữ liệu.

## Luồng giao diện

| Nơi sử dụng | Hành vi |
|---|---|
| Thu thập mới | Hiện trạng thái tạm nghỉ/có tác vụ từng nguồn khi kiểm tra capabilities. Có nút cập nhật trạng thái. Các lựa chọn nguồn của user được giữ khi cập nhật. |
| Kết quả thu thập | Lý do dừng có mô tả và thời điểm thử lại khi metadata của search cung cấp. Lịch sử cũ thiếu metadata tiếp tục đọc được. |
| Nguồn & vận hành | Admin xem thời gian kiểm tra, trạng thái 6 nguồn, outcome gần nhất và các bộ đếm thực tế. Có làm mới, loading, lỗi, trạng thái chưa ghi nhận. |
| Cấu hình dữ liệu & AI | Thêm nhóm Điều phối thu thập vào cơ chế draft/validate/publish/rollback hiện có, có revision và audit. |

Một tìm kiếm trình duyệt tính một lượt qua bộ điều phối, một lần tải HTTP tính một lượt. Các bộ đếm bắt đầu từ tác vụ qua bộ điều phối này và không backfill lịch sử crawl. Dữ liệu thu thập trước đây vẫn ở Phản hồi. Trạng thái Ready chỉ cho biết cổng nội bộ đã sẵn sàng cho lần thử tiếp theo. Trạng thái truy cập nền tảng được quan sát riêng khi thu thập.

UI mới dùng Twenty-style utility layout và semantic tokens hiện có. Bảng chuyển thành card trên mobile, nút chạm tối thiểu 44px, có dark mode và reduced-motion. Thanh loading dùng transform khi đang tải. Không có countdown giả hoặc animation biểu thị nguồn đã cập nhật khi chưa đọc server.

## API và cấu hình

`GET /api/research/live/capabilities` bổ sung Gate với state/notBeforeUtc/reason. Không đưa bộ đếm hoặc lịch sử vận hành vào response cho thành viên. `GET /api/admin/collection/health` yêu cầu Admin đang hoạt động và trả snapshot vận hành không kèm dữ liệu khách hàng.

Nhóm cấu hình `collection` dùng bảng revision/pointer có sẵn. Bản nháp chưa áp dụng. Publish kiểm tra revision và tạo audit, rollback thêm revision mới. Chính sách được chụp khi xin lượt, tác vụ đang giữ lượt dùng chính sách đã chụp. Thay đổi áp dụng cho lượt tiếp theo và không rút ngắn pause đã ghi. PolicyRevision ở bảng vận hành là chính sách hiện hành khi đọc, bộ đếm có thể bao gồm nhiều phiên bản chính sách.

| Trường | Mặc định | Khoảng hợp lệ |
|---|---|---|
| requestsPerMinute | 20 | 1–30 |
| rateLimitCooldownSeconds | 60 | 30–86400 |
| accessDeniedCooldownSeconds | 300 | 30–86400 |
| challengeCooldownSeconds | 900 | 60–86400 |

Nguồn bật/tắt và phiên đăng nhập vẫn theo cấu hình khởi động hiện có. Các trường bí mật không được đưa vào form này.

## Phân công và QC

Gemini 3.8 Flash High triển khai S01–S08 cho SourceHealthView, SourceGateHint và CSS. Brief chỉ gồm hợp đồng giao diện cùng tokens, không gửi corpus hoặc secrets. Codex triển khai dữ liệu, SQL, policy, controller, tích hợp và kiểm thử. [Biên nhận model và hash](../design/2026-11-08-gemini-source-health-receipt.json).

QC sửa escaped newline trong đầu ra code generation, tổng hợp thiếu trường thành unknown, nhãn thời điểm thử lại, animation gây cập nhật layout, hidden state và bố cục mobile. Một lần chạy browser fixture gặp race khi gán actor trước khi bootstrap tài khoản giả lập hoàn tất. Fixture đã đợi bootstrap và thêm độ trễ phản hồi để kiểm chứng. Các assertion chức năng được giữ nguyên.

Phân tích ảnh hưởng nhận diện SourceHttp.SendAsync là CRITICAL với 8 nơi gọi trực tiếp và 10 luồng. Trường bổ sung trên SourceException có 45 phụ thuộc trực tiếp và 22 luồng. Các constructor/record tương thích được giữ. Factory UI tên create có liên kết đồ thị rộng do trùng tên; đã đối chiếu caller thực tế cùng các luồng Graph, Reader và Admin. Các commit được kiểm tra detect_changes không partial/truncated.

## Kiểm thử và triển khai

Full suite đạt 835 .NET/SQL, 39 JavaScript và 62 evaluation tests, không skip. Các ca mới kiểm tra hai replica chỉ có một lease hợp lệ, khởi động lại giữ pause, completion cũ không ghi đè lease mới, cancellation trong lúc giữ nhịp, HTTP-date/delta Retry-After, 403 không retry, budget không bị trừ khi chưa được gửi, policy snapshot/draft/publish/rollback, giới hạn API và quyền Admin.

Ca hồi quy cho 503 Retry-After đã thất bại trước khi sửa và đạt sau khi sửa. Hai fixture native providers đạt cùng kiểm tra query, card organic, canonical dedupe, session expiry và partial results. Browser workflow mới và workflow thu thập hiện hữu đều đạt. Hồi quy navigation đạt 42 tổ hợp responsive/theme.

Đã tạo SQL COPY_ONLY backup có checksum và RESTORE VERIFYONLY trước migration, bản lưu local 3,514,368 byte. Migration chỉ tạo bảng SourceGateStates. Docker image đã build lại, migration chạy thành công và health/ready trả 200. Các asset được phục vụ khớp byte với bản đã QC.

Smoke đọc dữ liệu thật đạt bảng điều phối 6 nguồn, 8 nhóm cấu hình Admin, 3 nhóm chỉnh trực tiếp và 4 capability hints cho browser sources. Hồi quy hội thoại/Lab đạt 8 hội thoại, 4 tab Reader, lớp nhãn đã lưu, tìm điểm/ghim phản hồi và đồ thị 3D. Không có lỗi JavaScript. Không chạy crawl bên ngoài hoặc AI tính phí trong smoke. Corpus trước/sau giữ 937 Contents, 13 CrawlRuns, 8 WorkspaceContentGrants, 0 AnalysisRuns và 0 ProblemMentions.

## Trạng thái kế hoạch còn lại

Lô này hoàn thành phần trạng thái nguồn, cooldown bền và fencing của source permit trong R1/R2. R1 còn cần thống kê parser/coverage và phân loại đầy đủ outcome từng adapter. R2 còn cần điều phối/resume job bền, lease/budget/fencing toàn worker và kiểm tra lại quyền/hủy ngay trước từng request vật lý của mọi đường crawl quản trị. Quyền/admission và cơ chế hủy hiện có vẫn được kiểm tra ở các ranh giới hiện hữu.

Chưa tăng tải nguồn hoặc benchmark checkpoint. Chưa triển khai proxy profile, Public/AuthorizedAccount binding theo workspace, nhiều query mỗi nguồn hoặc corpus gán nhãn AWS/FPT Software/FPT University. Đây là các lô tiếp theo của kế hoạch, chưa được nghiệm thu bởi các test của lô này.

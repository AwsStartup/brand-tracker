# Khôi phục dữ liệu lịch sử

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 11/10/2026. Đây là phần dữ liệu của [lộ trình production](../archive/production-roadmap.vi.md). Không tự xóa dữ liệu crawl mới; dữ liệu đã mất body từ chính sách TTL cũ cần bản sao hoặc thu thập lại, không thể dựng lại bằng metadata.

## Cách dùng trong studio

Đăng nhập Admin → **Nguồn dữ liệu → Khôi phục dữ liệu lịch sử**. Mở bảng để xem số nội dung Expired thiếu body theo nguồn, các snapshot chỉ đọc, 50 nhóm bài có nhiều nội dung thiếu nhất và 20 đợt khôi phục gần nhất. Bộ này không chạy AI/embedding hoặc trừ quota nghiên cứu.

**Từ bản sao:** snapshot cần được restore và kiểm tra ở database riêng bằng công cụ bên dưới. Bảng chỉ hiện số khớp đủ điều kiện, không tải comment/body vào trình duyệt. Bấm **Khôi phục tối đa 100 nội dung**; mỗi đợt có transaction và receipt. Khi đứt kết nối, thử lại cùng thao tác trong tab giữ request key, không tạo đợt mới. Khi đã nhận kết quả, lần bấm tiếp theo là một đợt mới. Receipt ghi số phục hồi/bỏ qua/còn lại tại thời điểm đó; bấm Kiểm tra dữ liệu để xem số hiện tại.

**Từ nguồn:** chọn **Crawl lại bài**. Sử dụng pipeline refresh hiện có, tối đa 10 request và 50 comment mới; các comment cũ được cập nhật trong ngân sách. Bấm Xem trạng thái; nếu Partial/Failed/Cancelled, có thể **Tiếp tục · thêm 10 request** trên cùng cursor, tới trần 100 request trong giao diện recovery. Khóa server và giới hạn tổng comment của pipeline vẫn áp dụng. Complete xác nhận cursor nguồn đã kết thúc, không chứng minh mọi comment lịch sử đã tìm lại được. Đối chiếu số Expired còn thiếu.

Nguồn chưa bật, bài gốc không tồn tại, bài đã xóa/gỡ/ẩn, định danh chưa hỗ trợ hoặc đã có 5.000 comment không có nút crawl khả dụng. Facebook/Threads/TikTok vẫn phụ thuộc phiên/quyền nguồn; không tự đăng nhập hoặc vượt challenge. Sau reload, run vẫn lưu trong SQL; xem Lượt chạy trong Nguồn dữ liệu để mở lại hoặc tiếp tục. Các nút trạng thái của bảng recovery giữ run ID trong tab, chưa có history riêng cho recovery-crawl.

## Kiểm tra backup

Chạy từ root repo trên máy có SQL Server và quyền restore database:

```powershell
./tools/data-recovery/inspect-backup.ps1 -BackupPath 'D:\path\your-backup.bak'
```

Mặc định đọc connection string từ `backend/src/TopProblem.Api/appsettings.Local.json`; file này không commit hoặc đóng gói publish. Có thể chỉ định `-SettingsPath` và `-ReportPath`. Không truyền mật khẩu/connection string vào command line hoặc chat. Tạo thư mục artifacts trước khi chạy nếu checkout mới chưa có thư mục đó.

Công cụ VERIFYONLY/CHECKSUM, đọc file list rồi restore **database mới** có tên `TopProblemRecoveryAudit_<32 ký tự hex>`, MOVE sang các file có tên riêng trong thư mục dữ liệu mặc định SQL đã kiểm tra absolute path. Không dùng REPLACE, không restore đè database chính. Database audit chuyển READ_ONLY; không khởi động app/job trên nó. Bản sao không có dòng khớp cơ bản được dọn khỏi database tạm; chỉ drop tên sandbox vừa tạo và đã kiểm tra. Snapshot có dòng khớp được giữ để preview/apply; bước đếm cơ bản trong CLI có thể lớn hơn số đủ điều kiện trong API do API kiểm tra thêm parent/tombstone/giới hạn text.

Lấy backup từ nơi người vận hành đã xác minh; restore backup là thao tác quản trị SQL, không phải chức năng upload khách hàng. HTTP không nhận đường dẫn backup, SQL connection string hoặc SQL tùy ý. Công cụ chỉ xuất tên snapshot và thống kê, không export body hay tài khoản trong backup. Snapshot chứa toàn bộ bản sao cũ nên phải bảo vệ quyền truy cập SQL và backup như dữ liệu gốc. [Tài liệu RESTORE chính thức](https://learn.microsoft.com/en-us/sql/t-sql/statements/restore-statements-transact-sql?view=sql-server-ver17).

## Điều kiện phục hồi từ snapshot

- API chỉ đọc database ONLINE/READ_ONLY khớp prefix và GUID, khác database hiện tại; giới hạn danh sách 20 snapshot. Schema phải có các trường định danh, quan hệ, nội dung, trạng thái, RetrievedUtc và FilterDecision.
- Chỉ khôi phục dòng hiện tại **Expired và Body null**; không ghi đè Available, Deleted, Removed hoặc Suppressed. Chỉ các source công khai mà project hỗ trợ; loại fixture/legacy.
- Id, Source, ExternalId, Kind, PostId và ParentId phải khớp chính xác. Comment phải có bài gốc đang trong kho và không bị xóa/gỡ/ẩn; không gắn orphan vào bài khác.
- Snapshot phải Available, FilterDecision khác Purge và có text thích hợp: comment cần Body; bài cần Title hoặc Body. `[deleted]`/`[removed]` không phục hồi. Body và RawJson nếu có không vượt 200.000 byte/trường; không tự cắt text để biến thành bằng chứng đầy đủ.
- Tombstone Deleted/Removed/Suppressed của cùng external ID ở bản live hoặc archive Reddit ngăn khôi phục từ archive. Quan hệ parent đã thay đổi cũng bị loại.
- Optional metadata trong schema cũ thiếu thì giữ null, không suy thành 0. Giữ ngày đăng, ngày thu thập và SourceObservedUtc trong snapshot; không đổi ngày quan sát thành ngày phục hồi. Score/react từ backup là quan sát cũ, chưa xác minh tại nguồn hôm nay.
- Gọi SignalFilter hiện tại và ContentStore.UpsertAsync; tăng version khi payload đổi, cập nhật hash, giữ chính sách không expire hiện tại, lưu metric observation cũ. Cache/extraction/analysis/câu trả lời liên quan bị invalidation như khi nội dung nguồn thay đổi. Cần phân tích lại nếu muốn kết luận mới.

Khôi phục body từ backup chỉ chứng minh **bản sao từng chứa dữ liệu**, không chứng minh bài vẫn còn public hoặc phản ánh hiện tại. Không tự bật lại tombstone đã biết; không dùng timestamp phục hồi để tăng độ mới cho kết quả tìm kiếm.

## Transaction, audit và quyền

POST apply hỗ trợ 1–200 nội dung/đợt, UI dùng 100; ưu tiên bài trước comment. Toàn bộ đợt dùng transaction Serializable và application lock, revalidate từng dòng trước upsert. Lỗi hoặc hủy trước commit rollback text, metrics và audit. Mỗi actor/request key có receipt qua BusinessAudit; gửi trùng không khôi phục thêm; dùng cùng key với snapshot/limit khác trả conflict. Request key giữ trong tab; nếu mất response rồi reload cần kiểm tra audit/preview trước chọn đợt mới.

Audit chứa actor, mã request được hash, tên snapshot và số đếm; không chứa body, prompt, token provider hoặc mật khẩu. Còn lại trong receipt là số đủ điều kiện từ snapshot, không phải toàn bộ nội dung còn mất. Các query không phải bảng thống kê nguyên tử toàn hệ thống; crawl chạy song song có thể làm số thay đổi.

| API | Quyền / tác dụng |
|---|---|
| `GET /api/admin/data-recovery` | Admin/no-store; missing theo source, roots/snapshot/history metadata |
| `GET /api/admin/data-recovery/preview?snapshot=<tên>` | Admin/no-store; kiểm tra điều kiện và số khớp, không trả text |
| `POST /api/admin/data-recovery/apply` | Admin + CSRF; `{snapshot,requestKey,limit}`; transaction và idempotency |
| `POST /api/threads/{id}/refresh` | Admin + CSRF; pipeline crawl mới có budget và receipt hiện có |
| `GET /api/runs/{id}` / `POST /api/runs/{id}/resume` | Theo dõi/tiếp tục run; resume dùng ngân sách tổng mới, giữ cursor |

Chưa có UI upload/restore file, import hàng nghìn body không giới hạn, tự thử lại nguồn bị chặn, hoặc tự crawl toàn bộ nhóm chỉ vì mở bảng. Không cần migration mới.

## Kiểm chứng

Backup ngày 04/10/2026 còn 332 dòng khớp; backup ngày 08/10 không có dòng bổ sung khớp. Đã phục hồi **332 dòng** theo bốn receipt 53–56, 0 bỏ qua, không tăng tổng 3.507 dòng. Đã thử một bài Hacker News và quan sát dừng đúng budget; kết quả cuối và phần còn thiếu cập nhật tại [báo cáo tiến độ](../research/optimization-implementation-progress.vi.md).

Kiểm thử SQL/HTTP dùng database riêng: identity/parent/version/date/score 0, optional schema thiếu, dữ liệu mới/tombstone/cross-source/orphan/text quá lớn, rollback/replay/concurrency, prefix/read-only, Admin/CSRF và không trả body. Playwright dùng fixture, gồm retry key, replay, bounded crawl/resume, dark/mobile và escape; ảnh live chỉ để kiểm tra dữ liệu thật. Các artifact báo cáo không chứa body hoặc credentials.

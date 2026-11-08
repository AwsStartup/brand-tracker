# Crawl gắn workspace — C02b, lô đầu tiên

Ngày 08/11/2026. Tiếp nối [C02a](brandtracker-content-access-api.v1.md) và [khôi phục Hội thoại/tìm kiếm](conversations-native-search-recovery-qc-2026-11-07.vi.md). Đây là một phần C02; chưa hoàn thành gate G1.

## Hành vi

Lượt crawl tạo qua tài khoản đăng nhập lưu `WorkspaceCrawlScope` cùng transaction tạo `CrawlRun`. Workspace/actor lấy từ middleware sau xác thực; client không gửi quyền hoặc workspace tùy ý. Các đường được hỗ trợ:

- `POST /api/crawl-import/submit`: URL nhiều nguồn, gồm file URL đã preview.
- `POST /api/sources/{source}/threads/batch` và `/api/reddit/threads/batch`.
- `POST /api/reddit/threads/crawl`.
- `POST /api/threads/{id}/refresh`: chỉ nhận bài đang có quyền; scope lưu thêm `RequiredContentId`.

Quyền gọi các endpoint vẫn theo policy Admin hiện hữu; lô này chưa mở công cụ quản trị cho Member. Idempotency key của lượt đăng nhập được băm cùng workspace/actor trước khi tra receipt. Cùng key ở hai workspace tạo hai lượt độc lập; retry trong một workspace dùng lại lượt cũ. Key của job system/API-key không đăng nhập giữ nguyên. Các receipt cũ không có owner tiếp tục là dữ liệu chờ review.

## Thu thập, quyền và lỗi

Hai collector kiểm tra membership/account và grant hiện hành trước mỗi request nguồn. Không dùng entity grant đang được tracking để quyết định quyền. Lượt có membership suspended/revoked, account disabled hoặc grant đã Revoked dừng với `State=Cancelled`, `ErrorCode=WorkspaceUnavailable`. Refresh yêu cầu grant Active của đúng root đã pin.

Mỗi trang thành công lưu canonical content, checkpoint, `WorkspaceCollectionItem` và grant trong cùng SQL transaction. Admission lấy khóa `workspace-content:<id>` chung với thao tác thu hồi; kiểm tra lại quyền trước commit. Nếu quyền bị thu hồi trong lúc request HTTP đang chạy, trang vừa tải bị rollback và không được cấp quyền. Request đang bay có thể hoàn tất; collector không khởi chạy trang tiếp theo khi quyền đã mất. Không hứa hủy ngay một HTTP request đã gửi.

Admission có origin thứ ba `OwnedCrawlId`: bằng `RunId` và `CrawlRunId`, composite FK trỏ tới scope cùng workspace/owner. Hai origin LiveRun và LegacyReview vẫn giữ nguyên. Mỗi run/root chỉ có một item; một workspace/root chỉ có một grant. Refresh giữ admission ban đầu của grant, thêm item cho lượt quan sát mới và không tự mở Revoked. Dữ liệu cập nhật hiện trong tìm kiếm, thread, bình luận, thống kê và export thông qua query filter C02a.

Có thể thu thập độc lập cùng bài công khai vào nhiều workspace khi từng workspace thật sự gửi lượt crawl hợp lệ. Việc này không suy ra quyền sử dụng thương mại của nguồn. Job system hoặc lịch quản trị cũ không có scope tiếp tục lưu canonical data để review; không tự suy đoán owner.

## Migration và vận hành

`20261108030454_OwnedCrawlWorkspaceScopes` thêm bảng scope và cột nullable origin. Không backfill quyền cho job cũ; không đổi nội dung, CrawlRun hay LiveResearchRun hiện hữu. Down chỉ xóa metadata grant/item của origin OwnedCrawl và bảng scope trước khi khôi phục constraint cũ. Nội dung và lịch sử crawl được giữ; quyền mới cần phục hồi từ backup nếu rollback. Backup/verify trước rollout.

## Phần tiếp theo

- Gắn scope có hợp đồng quyền cho NDJSON legacy import và lịch thu thập quản trị; không tự gán corpus hệ thống cho operator.
- Phần analysis/AnalysisJob và maintenance re-enqueue phân tích đã triển khai trong [hợp đồng phân tích theo workspace](brandtracker-owned-analysis-api.v1.md). Còn pin stamp cho crawl, các tác vụ maintenance khác, TopicFollow settle, planner/outbox/email và artifact.
- Staging concurrency/revocation/export/provider và source-rights/config/retention gates trước pilot nhiều khách hàng.
- Ledger, config version và keyword snapshot v2 tiếp tục theo dependency C03/C04/C07 của roadmap.

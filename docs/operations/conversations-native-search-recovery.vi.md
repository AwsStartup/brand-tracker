# Hội thoại và tìm trực tiếp trên Docker Mac M1

## Luồng người dùng

`/#conversations` tìm trong bài/comment đã thu thập và có quyền trong workspace. Nút **Tìm bài mới trên mạng xã hội** mở `/#collect` với bộ tìm trực tiếp. Câu hỏi, thương hiệu và bộ lọc được gửi vào job; trình duyệt nền trong Docker truy cập URL search native của từng nền tảng, lấy các kết quả hiển thị rồi tải bài/bình luận theo ngân sách.

Trình duyệt này chạy headless trong container, nên không có cửa sổ Chrome tự bật trên màn hình Mac. SearchUrl, thứ hạng, trạng thái nguồn và số bài tải được có trong kết quả để đối chiếu. Các giới hạn đăng nhập/xác minh/rate limit không bị chuyển thành thông báo “đã lấy đủ”.

## Khôi phục kho crawl cũ

Admin mở Phản hồi. Nếu còn nội dung chưa từng gắn workspace, panel **Dữ liệu crawl cũ chưa gắn không gian** hiển thị số bài theo nguồn. Nhập lý do, xác nhận quyền xử lý và chọn tiếp nhận. Hệ thống chỉ gán nội dung chưa thuộc workspace nào vào workspace do admin đó sở hữu; không lấy dữ liệu đã gắn cho khách hàng khác hoặc mở lại grant Revoked.

Review có operation ID idempotent, CSRF, audit, owner/workspace FK và biên nhận riêng. Không tạo LiveResearchRun/CrawlRun giả. Admission của live run giữ LiveRunId; admission được review giữ LegacyReviewId; mã kỹ thuật RunId của bảng admission được giữ để tương thích.

API: GET `/api/admin/content-access/legacy-preview?workspaceId=...`; POST `/api/admin/content-access/legacy-import` với `{workspaceId,operationId,expectedRoots,reason,rightsConfirmed}`. Chỉ Admin + Owner của chính workspace; số bài thay đổi so với preview trả 409. Giới hạn 500 root/lần. Retry cùng operation ID giữ kết quả và không lặp audit. Corpus đã có grant/admission bị loại khỏi review, kể cả grant Revoked.

Migration `20261107155059_ReviewedLegacyContent` backfill LiveRunId cho admission hiện hữu. Rollback bỏ metadata quyền của review legacy để khôi phục FK live-only, giữ nội dung và lịch sử crawl; backup cần thiết để khôi phục metadata quyền. Không rollback khi app mới còn phục vụ request.

## Runtime Docker

`./scripts/dev.sh up` đóng gói Node 24, Playwright theo package-lock 1.63.0, Chromium headless và thư viện hệ thống. Local compose bật LiveResearch, đặt script tại `/app/tools/native-search/search.cjs`, session tại `/app/state/native-search`, có init và shared memory cho browser. App tiếp tục chạy non-root. Không copy session, `.env` hoặc bootstrap credentials vào image.

Capabilities kiểm tra browser có khởi chạy được thật qua `runtime.cjs`, không chỉ kiểm tra file script. Node/script/browser thiếu hoặc launch lỗi được trả bằng trạng thái riêng. Có browser không có nghĩa là nền tảng cho phép truy cập; session hiện hữu cũng chỉ là PresentUnverified cho đến khi probe thấy kết quả.

## Phiên truy cập do người vận hành tạo

Trên Mac, từ repo:

```bash
node tools/native-search/session.cjs facebook
```

Đăng nhập trực tiếp trong cửa sổ nền tảng, rồi nhấn Enter trong terminal để lưu phiên. Có thể thay facebook bằng threads/tiktok/youtube/reddit. Không gửi mật khẩu hoặc cookie vào chat. File lưu trong `.secrets/native-search/`, đã gitignore.

Đưa phiên vào volume riêng của API:

```bash
./scripts/dev.sh sync-sessions
```

Lệnh kiểm tra cấu trúc và kích thước file, chỉ nhận tên nền tảng cố định, chép vào app-state, đặt owner của app và quyền 600 rồi đổi tên atomically. Không cần rebuild hoặc đổi keyring; lần tìm tiếp theo đọc lại file. Không tự đăng nhập, xuất giá trị cookie hoặc vượt yêu cầu xác minh. Phiên có thể hết hạn và cần tạo lại.

## Kết quả kiểm chứng ngày 07/11/2026

- Host và container đều khởi chạy browser thật; YouTube/FPT Software trả 3 kết quả native.
- Review local tiếp nhận 6 root cũ; giữ 935 content rows và 11 CrawlRun gốc. Không thêm live run cho thao tác review. Dữ liệu mô phỏng không được tự tiếp nhận.
- Một lượt live YouTube qua API sau sửa tìm được 3 kết quả, thu thập 1 bài và tạo grant cho workspace. Source báo YouTubeEmptyPage ở phần comment nên run giữ Partial; không khẳng định tải đầy đủ bình luận.
- Probe không có session: Facebook NativeSearchPageUnavailable; TikTok NativeSearchChallenge; Threads NativeSearchLoginRequired. Chưa nghiệm thu search/comment hoàn chỉnh trên ba nguồn này.

Nguồn tham khảo runtime: [Playwright Docker](https://playwright.dev/docs/docker), [browser binaries và system dependencies](https://playwright.dev/docs/browsers). [Kế hoạch sửa](../plans/2026-11-07-conversations-native-search-recovery.vi.md). Sau lô này tiếp tục C02b về context của system jobs, settle, email/outbox, artifact và kiểm chứng staging.

# Sửa Hội thoại và tìm kiếm trực tiếp sau C02a

Ngày 2026-11-07; baseline `3cdef40`. Ưu tiên lỗi người dùng trước C02b. Dùng GitNexus debugging để lần call path, source/runtime là bằng chứng quyết định. Đây là kế hoạch sửa sự cố trong roadmap hiện có.

## Nguyên nhân đã kiểm chứng

1. Query filter C02a yêu cầu grant theo workspace. Kho legacy không có owner/live run không được backfill; thiếu quy trình review/import nên `/api/search` trả rỗng dù nội dung và CrawlRun còn trong SQL. Mục tiêu cách ly đúng nhưng đường chuyển dữ liệu và trải nghiệm chưa hoàn chỉnh.
2. `infra/docker/compose.local.yaml` đặt LiveResearch__Enabled=false. Runtime Docker chỉ có ASP.NET, không có Node, native-search scripts hoặc Chromium. Bật flag riêng không đủ sửa.
3. Bộ native search có sẵn và mở URL tìm kiếm từng nền tảng bằng Playwright. Doctor trên host với YouTube/FPT Software trả 3 kết quả thực. Host hiện chưa có session Facebook/TikTok/Threads; các nguồn có thể yêu cầu đăng nhập/xác minh.
4. Dữ liệu legacy tiếp tục có thể tăng qua crawler hệ thống; không hardcode số row hoặc ghi đè backup của người dùng. Chụp baseline/backup ngay trước migration và chỉ thêm metadata quyền.

## Trình tự triển khai

### F01 — Nhập lại dữ liệu legacy có kiểm soát

- Tách liên kết LiveRun nullable khỏi mã operation/admission hiện có, giữ composite owner/workspace và admission/grant FK. Không tạo lịch sử crawl giả để thỏa FK.
- Thêm receipt review legacy theo workspace/actor, ID thao tác, lý do và số root được tiếp nhận. Chỉ Admin + Owner của chính workspace được nhập corpus chưa có bất kỳ grant nào; không lấy nội dung đã thuộc workspace khác và không mở lại quyền Revoked.
- Endpoint có CSRF, revision/idempotency, transaction/application lock và audit không chứa văn bản nguồn. Giữ nguyên canonical content, CrawlRun, timestamp và receipt cũ.
- Trang Hội thoại giải thích dữ liệu chưa được gắn workspace và có thao tác review/import cho Admin. Sau import tải lại danh sách và đọc thread/statistics/engagement/export bằng quyền chuẩn.
- Theo yêu cầu khôi phục hiện tại, thực hiện import kho legacy của project local vào workspace của admin đang vận hành sau backup; ghi lý do và receipt thật. Không áp dụng mặc định cho các môi trường khác.

### F02 — Runtime tìm kiếm trong Docker

- Đóng gói Node 24, package-lock Playwright 1.63.0, Chromium headless và system dependencies vào runtime non-root; giữ version browser khớp package. Copy scripts/providers/session-state vào đường dẫn tuyệt đối.
- Local compose bật tìm kiếm trực tiếp, cấu hình BrowserScript/SessionDirectory đúng và tài nguyên Chromium. Session lưu riêng trong app-state; không copy secrets vào image/Git. Không tự đăng nhập tài khoản xã hội.
- Thêm runtime probe thực sự khởi chạy browser. Capabilities chỉ báo sẵn sàng khi runtime chạy được, nêu rõ nguồn tắt, session thiếu hay access bị từ chối. Giữ timeout, bounded collection, cancel và quota.

### F03 — Hồi quy và bàn giao

- SQL: import atomic/idempotent/concurrent; Admin không có ownership bypass; không grant corpus đã gán; không mở Revoked; bảo toàn dữ liệu/CrawlRun; migration rollback/reapply; scope vẫn chặn account khác.
- Browser: dữ liệu cũ xuất hiện lại ở #conversations, sort/search/paging/detail/export/history; trạng thái rỗng phân biệt chưa crawl và chưa có quyền; không mất draft khi điều hướng.
- Native search: kiểm tra trực tiếp từ container bằng YouTube với query brand, có SearchUrl/hits/rank và một lượt live collection qua API/UI; Facebook/TikTok/Threads báo limitation thật nếu thiếu phiên/challenge. Không dùng kết quả giả hay search engine thay cho native search.
- Chạy full SQL/JS/Python và UI phù hợp; backup/đối soát; commit theo lô và push main; Docker healthy.

## Tiếp tục roadmap

Sau F01–F03 tiếp tục C02b: pin context cho system/analysis/maintenance, settle, planner/outbox/email và artifact; staging revocation/race. Chưa mở cộng tác CRM hoặc khẳng định quyền nguồn thương mại.

Nguồn runtime: [Playwright Docker](https://playwright.dev/docs/docker), [cài browser và dependencies đúng version](https://playwright.dev/docs/browsers). Cần Node, browser binary và system dependencies, không chỉ package JavaScript.

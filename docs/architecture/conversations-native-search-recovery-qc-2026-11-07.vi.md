# Nghiệm thu sửa Hội thoại và native search

Ngày 2026-11-07. Baseline `3cdef40`; source commits `e6a4e0f` (review/khôi phục kho cũ) và `063efd6` (runtime native search Docker). [Kế hoạch sửa](../plans/2026-11-07-conversations-native-search-recovery.vi.md), [hướng dẫn vận hành](../operations/conversations-native-search-recovery.vi.md).

## Nguyên nhân và bản sửa

| Lỗi | Bằng chứng | Thay đổi |
|---|---|---|
| Hội thoại trống sau C02a | SQL còn nội dung và CrawlRun; account chưa có grant cho kho cũ | Admin review corpus chưa từng gắn workspace vào workspace do mình sở hữu, có xác nhận/reason/audit/receipt và retry idempotent |
| Native search không chạy trên bản Docker | Local compose tắt LiveResearch; image thiếu Node/script/browser | Cài Node 24, Playwright 1.63.0, Chromium/system dependencies; đường dẫn tuyệt đối, app non-root và init/shared memory |
| Capabilities chưa kiểm chứng runtime | Trước sửa chỉ kiểm tra file script | Probe khởi chạy Chromium và mở trang nội bộ; thông báo riêng khi disabled/missing/launch failure |
| Người dùng dễ nhầm search thư viện và search online | Search #conversations đọc kho SQL | Hướng dẫn ngắn và nút mở luồng tìm bài mới trên mạng xã hội |

Review không tạo lịch sử crawl/live giả. Admission hiện hữu được gắn LiveRunId; review legacy được gắn LegacyReviewId với composite owner/workspace FK và check constraint chọn đúng một origin. Dữ liệu đã thuộc workspace khác hoặc grant Revoked không được claim lại. Nguồn mô phỏng không được nhập tự động.

## Kiểm chứng dữ liệu thật

Trước migration đã backup SQL COPY_ONLY/COMPRESSION/CHECKSUM và RESTORE VERIFYONLY thành công; backup giữ trong `.secrets/sql-backups/`, không commit. Baseline gần nhất: 935 content rows, 7 root, 11 CrawlRun, 0 LiveResearchRun.

Thực hiện quy trình review qua chính UI của account Admin hiện hữu theo yêu cầu khôi phục. Kết quả: 1 review, 6 root cũ được cấp quyền, vẫn giữ 935 content rows và 11 CrawlRun gốc. Root mô phỏng không được cấp. Sau review, search/group threads và thread/comments/statistics/export/graph đều đọc được bằng grant chuẩn.

Tiếp theo chạy một live run YouTube thật qua API với brand FPT Software, SearchLimit=3, PostsPerPlatform=1 và Synthesize=false. Worker mở native search, tìm 3 URL, tải 1 bài và tạo grant. Hệ thống hiện có 936 content rows, 8 root, 1 LiveResearchRun và 7 grants; thư viện thấy 7 root có quyền. Nguồn báo YouTubeEmptyPage ở comment nên trạng thái cuối giữ Partial; không coi đây là nghiệm thu comment đầy đủ. Không gọi AI trả phí trong lượt kiểm chứng.

Reload #conversations giữ kết quả: 7 cards, scrollX=0, không overflow ngang, content bắt đầu sau sidebar và không có lỗi JavaScript. UI review sau thành công có nhãn hoàn tất; tải lại không yêu cầu review trùng.

## Kết quả nguồn native trực tiếp từ container

| Nguồn | Kết quả probe không session |
|---|---|
| Chromium runtime | BrowserReady; khởi chạy thật bằng app user |
| YouTube | 3 kết quả FPT Software; native URL có /results?search_query=... |
| Facebook | 0 kết quả, NativeSearchPageUnavailable |
| TikTok | 0 kết quả, NativeSearchChallenge |
| Threads | 0 kết quả, NativeSearchLoginRequired |

Các lỗi ba nguồn cuối là phản hồi khi truy cập nền tảng, không phải worker bỏ qua điều hướng. Phiên trên Mac chưa được tạo; chưa xác minh search/comment hoàn chỉnh cho chúng. Session wizard mở trang thật để người vận hành đăng nhập; `./scripts/dev.sh sync-sessions` chép session vào app-state với quyền 600, không in cookie/mật khẩu. Test sync dùng dữ liệu tổng hợp và mock Docker, không tạo session đăng nhập giả cho ứng dụng.

## Kiểm thử hồi quy

| Bộ | Kết quả |
|---|---|
| `./scripts/dev.sh test` | 760 .NET/SQL pass, 0 skip; 19 JavaScript pass; 62 Python nghiên cứu pass |
| LegacyContentReviewTests + NativeBrowserRuntimeTests + WorkspaceContentTests + LiveResearchTests | 35 ca liên quan pass |
| `npm --prefix frontend run test:legacy-review` | Quyền xác nhận, giữ draft khi điều hướng, lost ACK giữ operation ID, tải danh sách, CTA native, sidebar không đè nội dung, actor cleanup qua |
| Enterprise surfaces | 132 route/theme/viewport/admin/guest states qua |
| Motion | Loading, reduced motion, race/disposal/cleanup qua |
| Minia | 10 trang admin, 93 trang mẫu, widget/role/layout qua |
| CRM SQL/browser | Luồng hoàn chỉnh, retry, draft, timeline, responsive/theme/board qua |
| Template tooling | 4 Python tests pass |
| Session sync | 4 Python tests pass: schema/names/symlink, private publish order, cleanup tạm khi lỗi; không token trong argument |
| Release publish + EF model | Publish thành công; không pending model changes |
| Docker | API/SQL healthy; live/ready 200 |

5 ca review SQL mới kiểm tra khôi phục không tạo crawl/live run, idempotency/conflict, Admin phải sở hữu workspace, foreign/Revoked không bị claim, concurrent review chỉ một bên thành công, CSRF/rights confirmation, account khác không đọc được và migration rollback/reapply giữ live admission cùng source data. 2 ca runtime kiểm tra disabled/script/probe/node thiếu không báo Ready.

Artifact local: `artifacts/test-results/legacy-native-recovery.trx`, `artifacts/test-results/brandtracker-sql.trx`, `artifacts/search-recovery-before.json`, `artifacts/search-recovery-after.json`, `artifacts/search-recovery-live/verification.json` và ảnh before/after/reload. Chúng chứa dữ liệu local nên bị gitignore và không push.

## Kiểm soát thay đổi và tiếp tục roadmap

GitNexus index/runner schema 4 đã được đối chiếu CLI/MCP. Impact được chạy trước symbol edits. Gate khôi phục: 19 file, 97 symbols, 8 process, risk HIGH; gate runtime: 9 file, 36 symbols, 2 process, risk MEDIUM. Cả hai gate đầy đủ, không partial/truncated. Mức cao ở lô khôi phục liên quan schema/quyền dùng chung, đã kiểm tra bằng SQL thật, cross-account và migration hai chiều.

F01–F03 của kế hoạch sửa đã hoàn tất trong phạm vi kiểm chứng trên. Các giới hạn nguồn ở bảng probe vẫn còn và được giữ đúng trong UI. Tiếp tục C02b theo thứ tự:

1. Gắn context/owner cho các collector/import/refresh và job system mới để dữ liệu mới có admission đúng ngay từ đầu, giảm nhu cầu review thủ công.
2. Pin/revalidate scope trong analysis/maintenance, settle, planner/outbox/email và artifact; kiểm thử revoked membership/grant trước đọc/gửi.
3. Kiểm chứng concurrent revoke/export/provider trên staging; hoàn tất source-rights/config/retention gates trước pilot thương mại.

Chưa tuyên bố C02/G1 hoặc sản phẩm thương mại hoàn tất. Giữ các quyền CRM theo owner; chưa mở cộng tác nhiều thành viên hoặc cấp quyền toàn kho mặc định.

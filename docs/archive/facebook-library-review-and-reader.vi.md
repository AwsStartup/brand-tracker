# Facebook crawler và trình đọc hội thoại

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 08/10/2026. Khảo sát GitHub qua tìm kiếm repository và đọc README/mã nguồn; không coi mô tả của tác giả là bằng chứng scraper chạy được trên mọi bài Facebook.

## Các repo đã đối chiếu

| Repository | Cơ chế / điểm hữu ích | Quyết định cho BrandTracker |
|---|---|---|
| [mohdtalal3/facebook_post_comment_scraper](https://github.com/mohdtalal3/facebook_post_comment_scraper) | MIT; GraphQL comment, expansion token cho reply, đọc `parent_post_story`; commit đang đối chiếu `0c33360a15c1df52712b8abeaa13d38e79cc7ba5`. | Tiếp tục dùng adapter C# có request budget, checkpoint và kiểm tra ID. Tích hợp thêm nội dung bài gốc trả kèm comment. Mã upstream `fetch_replies` chỉ gửi một request, chưa giải quyết hết trang reply. |
| [kevinzg/facebook-scraper](https://github.com/kevinzg/facebook-scraper) | MIT; Python, hỗ trợ URL bài, comments/replies, cookies, số lượng giới hạn. | Tham khảo cấu trúc dữ liệu. Chưa thay adapter: chưa có kiểm chứng chạy thật trong môi trường hiện tại để chứng minh tăng độ phủ; kéo theo Python và cơ chế truy cập khác. Không kết luận repo không hoạt động. |
| [opplieam/FacebookCrawler](https://github.com/opplieam/FacebookCrawler) | Scrapy + Playwright server, đăng nhập thủ công và lưu phiên. Clone đọc tại commit `9df402d3ee3c27233a49d40ec71c6257044749c1`. | Chưa tích hợp. Phần comment đang đọc DOM, không thể hiện phân trang reply đầy đủ; bộ đếm thiếu trả 0 và fallback chọn bài không phù hợp với yêu cầu phân biệt “không biết” và đúng nguồn của BrandTracker. Không tìm thấy LICENSE trong checkout đã đọc. |
| [jwmoss/forage](https://github.com/jwmoss/forage) | MPL-2.0, Playwright có phiên đăng nhập. Clone đọc tại commit `ffcc80ca7168ef00d366a0cb513db22e8da54b06`. | Tham khảo cách công khai mức thiếu dữ liệu; không sao chép mã. `docs/capabilities.md` ghi rõ chưa xác minh thu hết bình luận, thời gian comment chưa biết, số reaction thiếu còn mặc định 0. Không đưa vào làm fallback tự động vì chưa có lợi ích độ chính xác được kiểm chứng. |
| [brutalsavage/facebook-post-scraper](https://github.com/brutalsavage/facebook-post-scraper) | GPL-3.0, Selenium/ChromeDriver, đọc post và comment; README mô tả top 3 reaction của bài, phản ứng comment còn trong danh sách cần bổ sung. | Chưa chọn: không đáp ứng ngay yêu cầu metadata từng bình luận/reply; thêm runtime trình duyệt và cơ chế đăng nhập riêng. |

Các checkout chỉ dùng để đọc ở `.upstream/`, không được đóng gói vào ứng dụng. Attribution MIT hiện có được giữ trong `THIRD_PARTY_NOTICES.md` và `third-party/facebook_post_comment_scraper/LICENSE`.

## Đã triển khai

- **Nguồn dữ liệu:** thêm lựa chọn **Facebook · Bài viết, bình luận và reply** vào form thu thập. Form đơn và hàng loạt sử dụng cùng nguồn đã chọn; nút tuân theo trạng thái bật/tắt từ server. Trước đây backend có adapter nhưng dropdown thiếu Facebook.
- **Facebook:** đọc bài gốc trong `parent_post_story` trực tiếp hoặc lồng dưới renderer tác giả của comment. Chỉ nhận Story khớp ID và feedback thuộc bài đó. Sửa parser Relay Story `S:_actor:post:post` từ kiểm tra sai 3 thành đúng 4 thành phần. Giữ nội dung nguyên văn, tác giả, ngày, reaction/share khi nguồn trả; không dùng comment thay cho bài gốc. Không gửi thêm request metadata nếu đã có nội dung gốc.
- **Xếp hạng comment Facebook:** dùng số reaction chính xác nếu có, ngay cả khi nhãn hiển thị là “1.2K”; không tự quy đổi nhãn rút gọn thành số chính xác. Số reply cũng được gán khi có số nguồn.
- **Danh sách hội thoại:** mặc định mới → cũ theo `CreatedUtc ?? RetrievedUtc`; có lựa chọn **Vừa thu thập** theo `RetrievedUtc`. Sắp xếp ở SQL trước phân trang và có ID làm thứ tự phụ ổn định. Nếu thiếu ngày đăng, giao diện ghi rõ **Thu thập**, không giả làm ngày đăng. Kết quả khớp trong comment vẫn xếp theo bài cha.
- **Chi tiết hội thoại:** tác giả, nguồn, cộng đồng, chủ đề, ngày đăng/thu thập, link bài gốc, toàn văn có thu gọn, chỉ số và reaction, số đã tải so với nguồn báo. Thông số thu thập có thể mở thêm, tải khi cần, retry nếu lỗi.
- **Bình luận:** bố cục gọn hơn, giữ cây reply và 50 bình luận/lần; bình luận dài có **Đọc đầy đủ / Thu gọn**. Nguồn gốc nằm trên dòng tác giả. Ô tìm highlight cụm từ trong các bình luận **đã tải**, có chuyển kết quả trước/sau, bàn phím Enter/Shift+Enter/Escape, cập nhật khi xem thêm. Giữ văn bản dưới dạng text node để tránh thực thi HTML từ nguồn. Có trạng thái focus rõ khi mở từ dẫn chứng hoặc nhảy tới cha.

## Giới hạn

Facebook nhận URL bài công khai có ID số, gồm bài trong group dạng `/groups/{group}/posts/{post}` và `/groups/{group}/permalink/{post}`. Link `pfbid` và `/share/p/` được phân giải trong job khi Facebook trả metadata hoặc chuyển hướng xác nhận ID; không bảo đảm phân giải được mọi link. Nguồn có thể lọc comment và chưa có giao thức reply continuation được xác minh, vì vậy `Partial` và cảnh báo độ phủ được giữ. Nội dung bài gốc chỉ được bổ sung khi phản hồi thật có trường đó; kiểm thử mô phỏng parser không đồng nghĩa đã lấy được mọi bài thật. Không thay đổi thiết lập phiên, tự đăng nhập, quota hoặc thời hạn lưu dữ liệu.

Highlight là công cụ đọc phần đã tải, không phải tìm kiếm toàn bộ kho hay phân tích AI. Đánh giá vấn đề có bằng chứng vẫn ở phần **Phân tích & đồ thị**.

## Kiểm chứng

- 300 kiểm thử backend qua, không bỏ qua. Báo cáo: `artifacts/conversation-upgrade-final-tests/`.
- Bổ sung kiểm thử SQL cho thứ tự trước phân trang, ngày trống, tie, thứ tự theo bài cha và sort không hợp lệ; kiểm thử Facebook cho Story khớp/sai ID, feedback khác bài, reaction chính xác và tiết kiệm request metadata.
- Playwright: `tests/thread-detail-ui.cjs`, `tests/conversations-ui.cjs`, `tests/engagement-ui.cjs`, `tests/engagement-history-ui.cjs`, `tests/research-answer-ui.cjs`, `tests/live-research-ui.cjs`.
- Ảnh giao diện sáng/tối/mobile: `artifacts/ui-check/thread-detail/`.
- Chạy thật qua API đang phục vụ localhost: bài Facebook `474452582312241`, 3 request, 11 comment/reply đều có metadata tương tác; trạng thái `Partial / FacebookRepliesUnverified`. Chưa lấy được nội dung bài gốc của bài mẫu này. Sau thu thập, bài đứng đầu API danh sách khi chọn `sort=collected`. Báo cáo: `artifacts/facebook-reader-live-smoke.json`.

## Sửa gửi crawl đơn và hàng loạt

Form gửi nhiều URL trước đây gọi `fetch` riêng mà không kèm CSRF, nên bị từ chối khi chế độ đăng nhập bật. Hai form hiện dùng chung `source-collection.js`, gửi mã xác nhận phiên và khóa idempotency. Khi mất phản hồi hoặc nhận phản hồi không đọc được, thử lại với cùng nội dung trên form trong tab hiện tại giữ khóa cũ để server trả lại job đã nhận. Sau xác nhận thành công, lần bấm chủ động tiếp theo tạo lượt thu thập mới để cập nhật dữ liệu.

Nguồn, URL và giới hạn được chụp trước khi gửi; khóa các trường liên quan và cả hai nút trong lúc xử lý. Kiểm tra giới hạn nguyên 1–5.000 bình luận, 1–500 request cho cả form hàng loạt. Nguồn tắt không được tự bật lại sau lỗi. Nếu server đã nhận POST nhưng tải hàng đợi lỗi, giao diện vẫn báo đã vào hàng đợi và hướng dẫn cập nhật tiến độ.

Kiểm chứng bổ sung:

- `tests/source-collection-ui.cjs`: CSRF hai form, mất phản hồi rồi replay, chống gửi đồng thời, thu thập lại có chủ đích, budget sai, lỗi HTML 502, hàng đợi lỗi sau POST và nguồn bị tắt.
- Chạy lại `tests/thread-detail-ui.cjs` và `tests/conversations-ui.cjs` đều qua.
- Playwright đăng nhập thật rồi gửi hai URL của cùng bài Facebook qua form hàng loạt: server trả 202, tạo 1 job, bỏ 1 URL trùng; gửi lại cùng khóa trả đúng job cũ. Job dùng 3 request, 11 comment/reply, vẫn `Partial / FacebookRepliesUnverified`. Báo cáo không chứa cookie/mật khẩu: `artifacts/facebook-bulk-auth-smoke.json`.
- Lần sửa này chỉ thay giao diện gửi yêu cầu, không thay backend hoặc schema; không chạy lại toàn bộ 300 kiểm thử backend đã qua ở bản trên.

## Bổ sung bài trong group công khai — 08/10/2026

Link người dùng cung cấp: `https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/`.

- Chuẩn hóa link `/posts/` và `/permalink/` về cùng ID, bỏ `rdid`/fragment, ưu tiên giữ link group khi batch có nhiều dạng URL của cùng bài. Chưa thu thập toàn bộ feed của group từ URL trang group.
- Lưu `CrawlRuns.SourceUrl` bằng migration `20261008101932_FacebookCrawlSourceUrl`; giữ URL và ID group cho bài, comment và reply qua các trang và lần resume.
- `pfbid`/share được xếp hàng bằng mã tham chiếu tối đa 32 ký tự, phân giải trong ngân sách request, tối đa 4 lần chuyển hướng. Chỉ nhận HTTPS trên host Facebook cho phép; dừng khi gặp yêu cầu đăng nhập, chuyển hướng ngoài host, vòng lặp hoặc ID mâu thuẫn. ID nội dung lưu trong kho luôn là ID số đã xác nhận. Sau phân giải, checkpoint ngăn gọi lại bước này khi resume; retry idempotency vẫn trả job cũ. Hai link chưa phân giải khác nhau có thể tạo hai job; khi cùng trả một ID, nội dung được upsert theo ID chung.
- Kiểm tra thực tế phát hiện Facebook trả comment hợp lệ kèm `field_exception` tại `feedback.associated_group.feature_intervention`. Chỉ cho phép lỗi trường phụ này với đường dẫn chính xác, giữ kiểm tra ID bài, ID feedback và parent. Các lỗi khác vẫn dừng job. Không đổi trạng thái thành Complete chỉ vì đã bỏ qua lỗi trường phụ.
- Nếu trang chỉ trả metadata xem trước, lấy `og:title` sau khi `og:url` khớp ID bài. Không dùng `og:description` bị cắt làm toàn văn. `Body`, thời gian, tác giả và chỉ số bài vẫn để trống nếu chưa có bằng chứng từ nguồn; giao diện báo thiếu nội dung gốc.

Kiểm chứng thực tế sau sửa lỗi GraphQL: thu được **24 comment/reply, trong đó 10 reply**, 0 parent chưa giải quyết, 24/24 có metadata tương tác và link về đúng bài trong group. Dùng 11 request; trạng thái **Partial / FacebookPublicCoverageLimited**, không khẳng định lấy đủ mọi comment. Trang công khai cung cấp tiêu đề về tìm việc DevOps Fresher, nhưng chưa cung cấp toàn văn qua cấu trúc nguồn đang đọc.

Bản cuối: **330 kiểm thử backend đạt, không bỏ qua**, build không có warning/error. Kiểm thử giao diện nguồn và đọc hội thoại đều đạt; Playwright đăng nhập thật xác nhận tiêu đề đã hiển thị và chụp `artifacts/facebook-group-reader.png`.

Báo cáo chạy thật: `artifacts/facebook-group-live-result.json`; chẩn đoán lỗi trường phụ: `artifacts/facebook-group-probe-result.json`. Kiểm thử gồm URL nhóm, loại trùng, URL không an toàn, redirect, ngân sách, checkpoint/resume trong SQL, lỗi trường phụ và lỗi bắt buộc, parent của reply, metadata khớp/sai bài. Xem `backend/tests/TopProblem.Tests/FacebookUrlTests.cs`, `FacebookGroupTests.cs`, `FacebookPageMetadataTests.cs` và kết quả tại `artifacts/facebook-group-title-tests/`.

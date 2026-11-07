# Facebook và tìm kiếm trực tiếp trên nền tảng

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

## Mục tiêu và cách dùng

Trang Khám phá giữ tìm trong kho cho câu trả lời nhanh. Mở **Nâng cao · Tìm trực tiếp trên mạng xã hội**, nhập câu hỏi, chọn Facebook / Threads / TikTok / YouTube / Reddit, rồi bấm **Tìm trực tiếp trên nền tảng**. Bộ tìm mở chính giao diện tìm kiếm của nền tảng; Reddit dùng API `/search` nếu nguồn Reddit đã cấu hình. Không sử dụng Brave, Google, Bing, Algolia hoặc công cụ tìm kiếm web trung gian.

Luồng: câu hỏi và đối tượng → tìm bài trên nền tảng → kiểm tra URL → thu thập bằng các adapter hiện có → trả bài viết và tối đa 3 bình luận tiêu biểu mỗi bài → tùy chọn AI tổng hợp. Nút xem ngữ cảnh mở trình đọc phân trang 50 bình luận. Bằng chứng thô hiển thị theo tương tác, không được tuyên bố đã xác nhận phù hợp theo nghĩa; khi bật AI, pipeline chọn theo nghĩa, tổng hợp và kiểm tra trích dẫn hiện có được sử dụng.

Một lượt tối đa 5 nền tảng, 1–2 bài mỗi nguồn, 50 bình luận và 6 request thu thập mỗi bài; toàn tác vụ tối đa 6 phút. Trình duyệt mỗi lần tìm tối đa 4 lần đọc/cuộn, mỗi tiến trình tối đa 50 giây. Đây là mẫu có giới hạn từ kết quả nền tảng, không phải quét toàn bộ nội dung mạng xã hội. Tìm kiếm có thể chịu cá nhân hóa, xếp hạng, giới hạn đăng nhập và thay đổi giao diện.

## Hàng đợi, quyền và hạn mức

- `POST /api/research/live`: tạo tác vụ, cần CSRF và phiên đăng nhập khi bật Business.
- `GET /api/research/live/{id}`: tiến độ, bằng chứng đang còn hiệu lực và bản tổng hợp; chỉ chủ yêu cầu được đọc.
- `POST /api/research/live/{id}/cancel`: dừng cả tìm kiếm, thu thập và tổng hợp đang chạy. Không thể thu hồi một request đã gửi ra nền tảng/AI.
- `GET /api/research/live/capabilities`: nguồn đang bật và phương thức tìm kiếm; không lộ cookie hay bí mật.
- Cùng owner + requestKey chỉ tạo một tác vụ. Một tác vụ đang chạy mỗi tài khoản; tối đa 3 tác vụ mới/10 phút. Có nút xem lại lượt gần nhất trong tab.
- Thu thập trực tiếp dùng 1 lượt subscription; không lấy được bài khả dụng thì hoàn lượt. Checkbox AI tắt mặc định; bật dùng thêm tối đa 1 lượt theo cơ chế idempotency và quota nghiên cứu có sẵn. Không đủ lượt AI vẫn giữ bằng chứng thô.
- AI chỉ được truy xuất các `PostIds` trong tác vụ, không tự trộn toàn kho. Dữ liệu AI hết hạn/đã sửa bị kiểm tra lại trước khi trả.
- Tác vụ và tiến độ lưu SQL; queued được maintenance đưa lại vào hàng đợi. Tác vụ đang chạy bị gián đoạn quá 10 phút chuyển lỗi và hoàn lượt, không tự chạy lại tác vụ có chi phí không chắc chắn. Payload yêu cầu và danh sách liên quan được xóa sau thời hạn 1 giờ bởi maintenance. Nội dung gốc tuân theo thời hạn lưu dữ liệu hiện có (mặc định 24 giờ).

## Cài bộ tìm kiếm trên server

Yêu cầu Node.js và trình duyệt Playwright. Tại thư mục repo:

```powershell
npm ci --prefix tools/native-search
```

Windows mặc định dùng Microsoft Edge cài sẵn. Linux dùng Chromium của Playwright:

```sh
cd tools/native-search
npx playwright install --with-deps chromium
```

Cấu hình trong `appsettings.Local.json` hoặc biến môi trường:

```json
{
  "LiveResearch": {
    "Enabled": true,
    "NodeExecutable": "node",
    "BrowserScript": "../../tools/native-search/search.cjs",
    "BrowserChannel": "msedge",
    "SessionDirectory": "../../.secrets/native-search"
  },
  "Sources": { "FacebookEnabled": true }
}
```

Linux bỏ `BrowserChannel` hoặc đặt null. Đường dẫn tính từ content root API; bản publish cần chỉ rõ đường dẫn tuyệt đối đến thư mục `tools/native-search` đã cài dependencies. Không bật proxy rotation, stealth, hay tự giải CAPTCHA. Khi bị chặn/xác minh thì dừng và trả trạng thái nguồn.

Nếu cần phiên đăng nhập, quản trị viên chạy trực tiếp:

```powershell
node tools/native-search/session.cjs threads
# hoặc facebook / tiktok / youtube / reddit
```

Cửa sổ chỉ mở khi chạy lệnh trên. Đăng nhập trên trang nền tảng, sau đó nhấn Enter ở terminal để lưu phiên. File `.secrets/native-search/<source>.json` chứa phiên nhạy cảm: đã gitignore, đặt ngoài wwwroot, chỉ tài khoản chạy server được đọc. Không đưa vào chat, artifact công khai hay image Docker. Phiên này chỉ dùng để đọc kết quả tìm kiếm; các adapter thu thập công khai không nhận cookie tài khoản. Không cam kết đọc nội dung riêng tư hoặc vượt giới hạn truy cập.

## Facebook: phần tái sử dụng có chọn lọc

Repo tham khảo: https://github.com/mohdtalal3/facebook_post_comment_scraper

Bản clone: `.upstream/facebook_post_comment_scraper`, commit `0c33360a15c1df52712b8abeaa13d38e79cc7ba5`, MIT © 2026 Muhammad Talal. Giữ nguyên license ở `third-party/facebook_post_comment_scraper/LICENSE`.

Tận dụng document ID GraphQL, biến truy vấn comments/replies và trường ánh xạ `legacy_fbid`, `body.text`, `comment_direct_parent`, feedback và reaction. Port sang C# `IConversationSource` để dùng lại rate limit, request budget, SQL checkpoint, dừng/tiếp tục, lifecycle, hội thoại, nghiên cứu và đồ thị.

Không nhúng Flask GUI, global cookie configuration, proxy rotation, tải ảnh hay xuất thư mục của repo. Những phần này không cần cho luồng BrandTracker.

Khác biệt quan trọng so với upstream:

1. Upstream vòng comment dựa vào end_cursor; adapter kiểm tra `has_next_page`. Trang cuối có thể vẫn có cursor.
2. Kiểm tra ID feedback thuộc đúng bài, ID cha đúng bài, và cursor lặp; không nhập lẫn hội thoại.
3. Giới hạn page size, lượt request và số comment, giữ nguyên trang chưa lưu hết để tiếp tục không bỏ mất comment.
4. Reaction `1.2K` không bị gán sai thành 0 hoặc số nguyên chắc chắn; giữ bản hiển thị trong metadata, score số chỉ khi chính xác.
5. Giữ lời gốc và quan hệ trả lời; không xóa emoji, hashtag, URL hoặc sửa nghĩa comment.
6. Reply đầu lấy được nhưng phân trang tiếp chưa xác minh ổn định: `FacebookRepliesUnverified`. Facebook có thể lọc kết quả công khai: `FacebookPublicCoverageLimited`; không gọi đây là toàn bộ thảo luận.
7. Truy vấn comment chưa lấy được nội dung bài gốc. Post placeholder ghi rõ thiếu nội dung; không dùng comment đầu làm nội dung bài. Đây là hạn chế quan trọng khi suy luận và là việc cần bổ sung tiếp.
8. Hiện hỗ trợ URL có ID số (`/posts/<id>`, `/groups/.../posts/<id>`, `/story.php?story_fbid=...`, `/<id>`). Chưa hỗ trợ URL pfbid/share; kết quả native search thuộc dạng đó báo `NoSupportedPostUrls` thay vì crawl sai.

## Kết quả kiểm tra trực tiếp và giới hạn

Ngày 07/10/2026, từ máy local, tìm `FPT Internet`:

- YouTube đã chạy end-to-end qua API → Hangfire → tìm kiếm trên YouTube → thu thập → SQL → trả bằng chứng: `Complete`, 1 video mới (`F-uSF2Z-IAo`) và 1 bình luận ở lần thử. Đây là mẫu nhỏ, chưa đủ để kết luận về FPT. Không gọi AI trong lần thử thật này.
- Threads phiên chưa đăng nhập trả “không có kết quả” kèm lời mời đăng nhập → `NativeSearchLoginRequired`.
- TikTok phiên chưa đăng nhập trả lỗi máy chủ → `NativeSearchPlatformError`.
- Facebook native post search phiên chưa đăng nhập trả HTTP 404 → `NativeSearchPageUnavailable`.

Các trạng thái trên phản ánh lần chạy này, không kết luận nguồn không có bài liên quan. Cần phiên hợp lệ và kiểm chứng lại từng nguồn để mở rộng độ phủ. Chưa kiểm chứng native search sau đăng nhập; công cụ lưu phiên đã có sẵn cho quản trị viên.

Facebook comment query công khai đã trả dữ liệu mẫu ở bài ID `474452582312241`; truy vấn reply trả 10 mục và has_next_page=true, nên adapter phải báo chưa đủ. Phân trang reply bằng end_cursor thử trực tiếp bị nguồn báo lỗi; không đưa cơ chế chưa đúng này vào vòng thu thập.

Adapter C# đã chạy thật qua `/api/sources/facebook/threads/batch`: 11 bình luận (1 comment gốc, 10 reply), 2 request, trạng thái `Partial / FacebookRepliesUnverified`. Tóm tắt lần chạy lưu trong `artifacts/native-facebook-live-smoke.json` (artifact local, không commit).

Build thành công, không warning/error. 272 kiểm thử backend chạy thành công, không bỏ qua, bao gồm SQL, phân quyền API, CSRF, hạn mức, replay, hủy và tổng hợp AI mô phỏng. Kiểm thử Playwright kiểm tra chọn nguồn, retry giữ cùng request key, tiến độ, escape nội dung, resume, hủy, dark mode và mobile. AI với dịch vụ thật chưa được chạy trong smoke này.

Chạy lại smoke native bằng `scripts/smoke-native-search.ps1`. Cấp thông tin đăng nhập qua biến môi trường `TOPPROBLEM_SMOKE_EMAIL` / `TOPPROBLEM_SMOKE_PASSWORD` hoặc `TOPPROBLEM_SMOKE_API_KEY`; không ghi bí mật vào script. Mặc định tìm YouTube, đối tượng FPT Internet, không gọi AI. `-Brand` đặt thương hiệu/doanh nghiệp/tên định danh cá nhân và `-Query` đặt câu hỏi; `-Platforms youtube,threads` chọn nguồn. `-Synthesize` bật AI và có thể tiêu thụ hạn mức/chi phí của tài khoản. Không có bài khả dụng sẽ kết thúc với lỗi kèm trạng thái từng nền tảng.

## Việc tiếp theo để nâng chất lượng

- Xác minh search Threads/TikTok/Facebook với phiên đăng nhập phù hợp; cập nhật selector khi nền tảng đổi giao diện.
- Hỗ trợ resolve Facebook pfbid có xác thực đúng bài, bổ sung nội dung bài gốc và phân trang reply.
- Chia câu hỏi rộng thành một số truy vấn ngắn có chủ đích theo ngân sách; hiện gửi câu hỏi/đối tượng người dùng nhập trực tiếp cho công cụ tìm của nền tảng.
- Kiểm chứng ngữ nghĩa trước crawl để tránh chi phí cho bài không liên quan; hiện kiểm chứng ngữ nghĩa nằm trong tùy chọn tổng hợp AI sau thu thập.
- Cấu hình phạm vi ngày và thứ tự trên từng nền tảng; bộ lọc ngày của tìm trong kho không tự áp dụng cho tác vụ native search.
- Không suy từ vài bài/cụm comment thành mức phổ biến toàn xã hội hoặc thống kê khách hàng đại diện.

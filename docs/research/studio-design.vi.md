# BrandTracker · Intelligence Studio

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Nâng cấp trực tiếp giao diện ngày 07/10/2026 theo `docs/archive/designs/ui-2/calm_intelligence_studio/DESIGN.md` và năm màn hình tham chiếu. Không yêu cầu build frontend mới; ASP.NET tiếp tục phục vụ HTML/CSS/JavaScript hiện có.

## Hệ thống thiết kế

| Thành phần | Quy ước |
|---|---|
| Canvas / surface | `#F5F5F7` / `#FFFFFF` |
| Text / secondary | `#1D1D1F` / `#64646B` |
| Primary / divider | `#0066CC` / `#E5E5EA` |
| Typography | Inter local, 14–16px nội dung; 12–13px phụ; 23–28px tiêu đề |
| Surface radius | 12px; nút và input 8px; metadata 4–5px |
| Sidebar / toolbar | 224px (200px ở màn hình vừa), thu gọn 72px / 60px |
| Responsive | Sidebar dạng drawer dưới 761px; inspector dạng dialog dưới 961px |

`studio.css` là lớp thiết kế chung tải sau stylesheet hiện có. `studio.js` quản lý sidebar, icon SVG, filter chips, inspector, focus và cách mở bộ lọc đồ thị. Các thao tác dữ liệu vẫn dùng handler và API cũ.

Component dùng chung: sidebar link, toolbar, search form, primary/secondary/icon button, select, active-filter chip, panel, result row, evidence inspector, source quote, dialog, empty/error/loading và graph filter disclosure. Kế thừa trạng thái disabled/loading từ handler; bổ sung focus ring, hover, selected, aria-expanded, Escape, Tab và reduced-motion.

## Thay đổi kiến trúc thông tin

- Giữ sáu khu vực nghiệp vụ, tài khoản, gói và quản trị theo quyền hiện có.
- Chuyển điều hướng sang sidebar, tìm nhanh và ngữ cảnh sang toolbar.
- Bỏ hero dài, pipeline giới thiệu, khối marketing, CTA lặp và footer khỏi workspace.
- Khám phá hiển thị tìm kiếm, vài truy vấn mẫu và hội thoại thực tế trong thư viện.
- Vấn đề hiển thị danh sách gọn; chọn “Xem bằng chứng” mở inspector. Trích dẫn, claims, ngữ cảnh và handler mở hội thoại được giữ nguyên.
- Tổng hợp và phân loại nằm trong disclosure để kết quả không bị đẩy quá xa xuống dưới.
- Bộ lọc nâng cao đã chọn vẫn hiển thị thành chip khi đóng panel; có thể bỏ từng chip.
- Đồ thị giữ mọi lớp lọc và công cụ; thu gọn bộ lọc trên màn hình nhỏ và giới hạn chiều cao panel trên desktop.
- Thông tin tài khoản dùng cùng typography, spacing và surface với phần nghiên cứu.

## Dữ liệu và giới hạn

Không thêm nguồn, thuật toán AI, realtime, confidence hoặc điểm cơ hội mới. Tìm kiếm, phân quyền, thanh toán và cấu hình AI giữ hợp đồng API hiện tại. Lựa chọn sidebar được lưu cục bộ; truy vấn và kết quả giữ trong tab khi đổi trang như trước, không cam kết khôi phục sau reload.

Ảnh kiểm thử trong `artifacts/ui-check/studio/` sử dụng nội dung tổng hợp gắn nhãn mô phỏng; không được đưa vào dữ liệu sản phẩm. Trang tài khoản được kiểm tra thêm trên server thật ở trạng thái chưa đăng nhập. Chưa nghiệm thu tìm kiếm AI trả phí hoặc thanh toán thật trong lần nâng cấp giao diện này.

## Kiểm tra

```powershell
node tests/studio-ui.cjs
node --test frontend/tests/business-ui.test.cjs tests/graph-lens.test.cjs
```

Browser regression dùng Playwright sẵn có tại `artifacts/ui-check/node_modules/playwright`, Microsoft Edge và server local cổng 5188. Mock API chỉ tồn tại trong browser test. Kiểm tra 6 route ở desktop/tablet/mobile, không tràn ngang, DOM ID duy nhất, filter payload, mở/đóng inspector, focus, quay lại truy vấn, hội thoại, đồ thị, trạng thái không kết quả/lỗi/đang tải và cổng đăng nhập thật.

Bàn giao là mã nguồn website hoạt động và ảnh kiểm chứng; không phải file Figma. Không có tính năng sản phẩm mới được giả định từ số liệu minh họa của `ui-2`.

## Graph workspace theo ảnh GitNexus

`graph-workspace.css` tạo workspace tối liền mạch trên route graph, bảng lọc bên trái, inspector bằng chứng nổi bên phải và cụm điều khiển luôn có thể bấm. Inspector không làm graph co lại khi mở. Có bố cục mạng lực/vòng tròn, kéo nút, pan/zoom, vừa khung, đến nút đang chọn, mở rộng và tạm dừng/tiếp tục. Chọn nút làm nổi bật liên kết trực tiếp; nhãn giữ kích thước theo màn hình và tránh chồng nhau. Nhãn đang chọn có nền tối, viền cùng màu nút. Bộ lọc chuyển thành panel nổi trên màn hình hẹp.

`graph-motion.js` dùng D3 cho mô phỏng và camera. Canvas vẽ các liên kết theo nhóm; SVG giữ các nút tương tác bằng chuột và bàn phím. Giữ node DOM và tọa độ khi lọc; chỉ warm-up 12 tick khi mở lần đầu, sau đó mô phỏng trực tiếp với tốc độ giảm lực chậm hơn để bố cục ổn định dần. Camera theo biên graph bằng chuyển động 600 ms cho đến khi người dùng tự pan/zoom. Dừng khi trang bị ẩn/rời route, hủy simulation/observer/listener khi graph bị thay thế.

Theo yêu cầu bật animation đầy đủ, mặc định là **Animation: Đầy đủ**, ưu tiên hơn tùy chọn hệ điều hành. Người dùng có thể chọn **Theo hệ thống** hoặc **Giảm chuyển động**; lựa chọn lưu bằng `brandtracker.graph.motion` trong localStorage. Khi giảm chuyển động vẫn có nút **Bật animation**, không khóa nút chạy như bản đầu. Reduced-motion tính bố cục theo các batch có thể hủy, không hiển thị chuyển động trung gian; CSS cũng theo lựa chọn thực tế này.

Kiểm tra bằng `node tests/graph-motion-ui.cjs` trên Edge headless, server local cổng 5188. Mẫu tổng hợp hiện 231 nút / 494 liên kết: lần kiểm tra sau sửa chế độ chuyển động đạt 56 khung hình trong khoảng 900 ms, p95 khoảng 16,9 ms, khung chậm nhất khoảng 17,5–19,3 ms. Đây là phép đo local, không phải cam kết 60 FPS trên mọi thiết bị hoặc đồ thị hàng nghìn nút. Kết quả mỗi lần chạy lưu tại `artifacts/ui-check/graph-motion/performance.json`.

Browser test kiểm tra animation thực, pause/resume, kéo nút, chọn bằng bàn phím, highlight, nhãn không chồng, giữ DOM khi lọc, hai bố cục, zoom, dừng khi rời route, reduced-motion, mobile, mở rộng/Escape và cleanup. Ảnh nằm trong `artifacts/ui-check/graph-motion/`; dữ liệu tổng hợp chỉ tồn tại trong test.

## Thư viện theo bài viết và theme toàn cục

Trang Hội thoại gọi `/api/search?groupThreads=true`: tìm trong bài/bình luận nhưng gom kết quả thành bài viết trước khi phân trang, không gom riêng 20 kết quả ở phía trình duyệt. Mỗi bài là một disclosure; chỉ mở một bài tại một thời điểm. Chưa mở bài thì chưa gọi API bình luận.

`GET /api/threads/{id}/comments?offset=0&pageSize=50` trả tối đa 50 nội dung bình luận mỗi lần. `ConversationReader` đọc metadata cấu trúc và điểm số (tối đa 5.000 bình luận), xếp điểm có số trước điểm chưa biết, giảm dần giữa các bình luận cùng cha, rồi duyệt từng nhánh cha trước con. Chỉ lấy body của trang được yêu cầu; khi bấm xem thêm, nối thêm 50 vào trang. Có chỉ báo nếu vượt phạm vi 5.000. Điểm không có từ nguồn được giữ là chưa biết, không giả định bằng 0. Phân trang offset có thể thay đổi vị trí khi dữ liệu nguồn được cập nhật giữa hai yêu cầu; trình đọc loại ID trùng.

Nhánh thụt lề theo độ sâu, giới hạn độ thụt để nội dung còn đọc được trên mobile, kèm nút về bình luận cha. Liên kết từ bằng chứng dùng `focus` để tải đúng trang chứa bình luận thay vì tải các trang trước đó. Mở bài thông thường luôn ở đầu bài; phân tích AI nằm trong disclosure bên dưới bình luận.

Nút mặt trời/mặt trăng trên toolbar đổi toàn website, gồm graph, giữa sáng/tối. `theme.js` áp dụng trước stylesheet để tránh nháy theme; ưu tiên `brandtracker.theme` trong localStorage, nếu chưa chọn thì theo hệ điều hành. `themes.css` dùng cùng lựa chọn cho sidebar, form, nội dung và graph; đổi theme không thay lựa chọn animation.

Kiểm chứng: build .NET không cảnh báo/lỗi; 20 test ConversationReader/Conversation (gồm SQL trên database kiểm thử riêng), 12 test JS hồi quy, browser suite studio và graph. `node tests/conversations-ui.cjs` kiểm tra tải 50/50/23, retry, phản hồi cũ khi đổi bài, thụt lề, vị trí cuộn, deep link, lưu theme, graph sáng và mobile. Ảnh kiểm chứng dùng dữ liệu tổng hợp tại `artifacts/ui-check/conversations/`.

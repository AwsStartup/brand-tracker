# BrandTracker · Metronic Demo 10

Bản này ghi lại khảo sát Demo 10 HTML/Bootstrap 8.2.0. Giao diện web hiện dùng quy chuẩn Metronic Tailwind React 9.5.0. [Quy chuẩn hiện hành](brandtracker-metronic-react95.vi.md)

Quy chuẩn triển khai v1, ngày 27/11/2026. Đích thiết kế là một project mới với một file Design riêng. Màn hình và dữ liệu minh họa mang tên BrandTracker. Chủ sở hữu hồ sơ CRM là BusinessUser đang đăng nhập.

## Quyết định thiết kế

| Thành phần | Quy tắc cho web và Figma |
|---|---|
| Khung trang | Dùng dashboard làm shell cho công việc, launcher cho lần bắt đầu. Header tím đậm #130061, điều hướng nền #F5F6FA, canvas trắng, thẻ có viền nhẹ. Demo tại 1440 px có header 75 px, aside 300 px, card bo 11,7 px. Với web hiện hữu giữ kích thước điều hướng theo breakpoint để bảo toàn diện tích bảng. |
| Chữ và nhịp | Inter. Tiêu đề màn 28–32 px, tiêu đề thẻ 16–20, nội dung 14, phụ đề 12–13. Khoảng cách theo 4/8/12/16/24/32 px. Một tiêu đề, một thao tác chính cho mỗi công việc. |
| Màu | Palette nguồn primary #009EF7, success #50CD89, info #7239EA, warning #FFC700, danger #F1416C. Dùng màu sáng cho biểu đồ và dấu trạng thái; dùng #005C91 cho chữ/nút xanh trên nền sáng, #071437 cho chữ chính. Kèm nhãn hoặc ký hiệu. Dark dùng nền #151521, panel #1E1E2D, chữ #F5F5FA. |
| Grid | Desktop 12 cột: KPI 3–4 cột, biểu đồ chính 8, bảng/chi tiết 12 hoặc 8+4. Tablet 2 cột, mobile một cột; drawer thay aside. Bảng rộng cuộn bên trong, dòng tiêu đề và tiêu điểm vẫn thấy được. Nút mobile ít nhất 44×44 px. |
| Mode | Cơ bản mở thẳng danh sách việc và hạn gần. Nâng cao thêm kỳ, nguồn, số lưu, lọc và phân tích. Chuyển mode giữ brand, case, quyền, bản nháp và bộ lọc tương thích. Quyền Admin độc lập với mode. |
| Dữ liệu | Mỗi widget chỉ trả lời một câu hỏi. Nêu đơn vị, kỳ và mẫu số; tách 0, chưa có dữ liệu, tải lỗi và partial. Khi hiển thị AI, tách trích dẫn nguồn khỏi suy luận; có đường quay lại hội thoại. |
| Phản hồi | Thành công sau khi API xác nhận → toast 5 giây, đóng được, dừng khi hover/focus. Lỗi field đặt cạnh field; lỗi retry giữ bản nháp. Partial nêu số đã lưu và hành động khôi phục. Drawer lịch sử có thời điểm, đối tượng, đường dẫn và trạng thái đọc nếu API cung cấp. |
| Motion | Hover/press 120 ms, chuyển tab 160 ms, drawer 200 ms. Reduced motion bỏ dịch chuyển, dùng skeleton tĩnh; hoàn tất lưu chỉ báo một lần. Escape đóng dialog và trả focus. |
| Thư viện | Gắn mã M001…M175 và đường dẫn nguồn. Cơ bản chỉ hiển thị widget phù hợp với việc hiện tại. Map/player/video cần dữ liệu địa điểm hoặc media có quyền truy cập. Demo tài chính, mạng xã hội, học tập được tái dùng dưới dạng trình bày; nhãn, sự kiện và số liệu phải thuộc BrandTracker. |

## Kiểm kê và ánh xạ

Đếm trên toàn bộ 193 HTML của bản 8.2.0. Nhận diện comment bắt đầu widget đánh số, lấy phần tử ngay sau nó và đối chiếu ID nội bộ. Tách các ví dụ trùng tên theo họ, số, anchor đầu và tiêu đề. Ví dụ trang Charts ghi hai lần “Charts Widget 5” nhưng chứa hai biểu đồ khác nhau. Có 284 lần xuất hiện, 175 biến thể theo khóa này. Từng dòng có số dòng HTML, danh sách các lần dùng, tên gốc và khu vực đề xuất. Các widget chỉ nằm trong mã nguồn JS, modal, menu và khối HTML không đánh số nằm ngoài mẫu số này. [Danh mục đầy đủ](../../tools/design/metronic/widgets.json)

| Khu vực | Các họ widget | Công việc trong sản phẩm |
|---|---|---|
| Thương hiệu, bắt đầu | Card 21, Engage 8, Slider 3 | Chọn thương hiệu, xác định nguồn đầu tiên, quay về hồ sơ đang theo dõi. |
| Tổng quan, phân tích | Chart 43, Statistics 5, Mixed 14 | Xu hướng theo ngày; lượng theo nguồn; tồn đọng theo trạng thái. Bấm số để mở danh sách cùng điều kiện. |
| Lượt thu thập, tài khoản, quản trị | Table 29, Form 2 | Xem lượt chạy và mức bao phủ, nhập URL, đọc hạn mức hoặc sự kiện. Dùng ID ổn định và quyền từ máy chủ. |
| Hồ sơ, công việc | List 33, Timeline 5, Calendar 1 | Vấn đề → hành động → căn cứ → kết quả; lịch theo hạn, timeline theo thời điểm sự kiện. |
| Phản hồi | Feed 5, Social 2, Player 1, Video 1 | Đọc nguyên văn; xem/nghe ngữ cảnh nếu nguồn cho phép. |
| Địa bàn | Map 2 | So sánh phân bố theo địa bàn có nguồn và số mẫu. Trạng thái rỗng nếu thiếu dữ liệu định vị. |

Nguồn kiểm chứng là [dashboard](../../template-dashboard/demo10/dist/dashboard.html), [launcher](../../template-dashboard/demo10/dist/index.html), [trang widget](../../template-dashboard/demo10/dist/widgets) và [layout SCSS](../../template-dashboard/demo10/src/sass/layout). Template ghi yêu cầu license cho mỗi lần sử dụng trong phần đầu HTML. Giữ thư viện từ template trong project được cấp quyền.

## Các lô triển khai website

| Ưu tiên | Chủ trì, phụ thuộc | Phạm vi | Tiêu chí nghiệm thu |
|---|---|---|---|
| P0 · Nền | Design/QA → Gemini | Chốt token, shell, sidebar/drawer, toolbar, focus, dark, thẻ và thư viện. | Có mẫu ở 1440/390 px, dark/light; route, nút đổi theme, bàn phím hoạt động; kiểm đủ 175 mẫu. |
| P0 · Luồng chính | Gemini, sau Nền | Thương hiệu → nguồn → phản hồi → case → hành động → resolution. Áp dụng bảng, danh sách, timeline, KPI thật vào route hiện hữu. | Giữ chủ sở hữu, ID và nguồn; lỗi/empty/saving/partial kiểm bằng fixture; E2E lưu rồi mở lại. |
| P1 · Nâng cao | Gemini, sau luồng chính | Lượt crawl và recovery, phản hồi theo nguồn, biểu đồ, graph/AI, bộ lọc. | Đối chiếu tổng với fixture, mở nguyên văn từ biểu đồ; nêu rõ dữ liệu partial. |
| P1 · Tài khoản và quản trị | Gemini, sau Nền | Cài đặt, gói, tùy chọn thông báo, Admin và bảng vận hành theo quyền. | Admin và người dùng thường có test riêng. Đếm chưa đọc và hộp thông báo liên hồ sơ cần hợp đồng backend riêng. |
| P2 · Media và địa bàn | Product + Gemini, sau hợp đồng dữ liệu | Bật widget player, video, map cho nguồn đủ metadata/quyền. | Có fixture dương và âm, transcript/nhãn thay thế, trạng thái lỗi; kiểm bàn phím và reduced motion. |
| QC · phát hành | Tech Lead, sau từng lô | Review diff, chạy lại browser/unit/E2E, kiểm 390/768/1440 px, focus, contrast. | Receipt ghi rõ dữ liệu kiểm thử, số test, ảnh trước/sau và phần bị chặn. Rollback theo diff giao diện đã duyệt, độc lập migration. |

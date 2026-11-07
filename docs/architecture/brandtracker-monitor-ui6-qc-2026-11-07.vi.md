# UI06 nâng cấp Theo dõi thương hiệu

Ngày 07/11/2026, baseline `149c6d8`. Trang mục tiêu `/#research`. Gemini 3.8 Flash High phụ trách stylesheet theo lô 12 task. Codex phụ trách tương tác, vòng đời dữ liệu, tích hợp và QC. Phạm vi giao việc nằm trong [brief UI06](../design/brandtracker-gemini-ui-batch-06.vi.md).

## Thiết kế

Trang giúp người quản lý giữ câu hỏi về thương hiệu, chọn kết quả đã lưu và đối chiếu bằng chứng trước khi chuẩn bị bước tiếp theo. Bố cục gồm header, danh sách chủ đề có tìm kiếm, thông tin đối tượng và câu hỏi, bộ chọn kết quả, sáu tab nội dung. Khung rộng dùng cột danh sách và vùng chi tiết. Khung nhỏ xếp theo một cột.

Màu, chữ và khoảng cách sử dụng hệ semantic `--bt-*` hiện hành. Các module theo dõi, so sánh, biểu đồ và hộp thoại dùng cùng ngôn ngữ trình bày. Chọn lọc cách bố trí CRM và scoped theme của Twenty. Reference từ tag `twenty/v2.56.1`, commit `60b63bd116c1441ab77d1b14c4f81e8dfe75fe47`. [Twenty theming](https://docs.twenty.com/ui/theming)

Apple Design được áp dụng cho web qua các nguyên tắc về hierarchy, readability, progressive disclosure và feedback. Đã đọc accessibility, layout, typography, color, designing-for-macos, cross-platform, lists-and-tables, split-views, motion, loading và text-fields. `loading.md › Best practices` hướng dẫn “Show something as soon as possible”. `motion.md › Providing feedback` hướng dẫn “Let people cancel motion”. Loading dùng BrandTrackerMotion và trạng thái request đang chạy.

## Tương tác

Tìm chủ đề lọc tên, đối tượng thương hiệu và câu hỏi trong danh sách đã tải. Tìm kiếm hỗ trợ tiếng Việt có dấu hoặc không dấu. Bộ chọn kết quả dùng các entry có thể mở và hiển thị mốc lưu cùng câu hỏi. Trạng thái dữ liệu giới hạn được đặt cạnh kết quả đang xem.

Lượt đọc chủ đề và kết quả kiểm tra phiên tải, tài khoản và trang trước khi cập nhật. Thao tác chuyển đi rồi quay lại nhanh được xử lý qua sự kiện route. Hộp thoại lịch sử và lưu chủ đề kiểm tra phiên hiển thị để phản hồi đến muộn cập nhật đúng nơi. Người dùng có thể thử tải lại sau lỗi.

Các phép đọc và lọc được kiểm tra bằng fixture. Thao tác lưu chủ đề, thêm kết quả, xem dự toán, bật theo dõi và tổng hợp vẫn đi qua luồng tương ứng của ứng dụng.

## Nghiệm thu

| Hạng mục | Kết quả |
|---|---|
| Trang Theo dõi | 62 trạng thái đạt, gồm sáu tab có dữ liệu, so sánh đã chạy, ba hộp thoại, chủ đề chưa có kết quả và khung 320–1920px |
| Accessibility | Các mẫu chữ đạt ngưỡng tương phản, metadata từ 11px, controls điện thoại cao ít nhất 44px, focus và thao tác tab bằng bàn phím đạt |
| Vòng đời | Tìm tiếng Việt, bộ chọn kết quả, phản hồi cũ đến muộn, thử lại, route/actor/logout và hộp thoại được kiểm tra bằng fixture |
| Chuyển động | Loading theo request, reduced motion tắt transition ở component, animation được dọn khi rời trang |
| Hồi quy | 10 bộ đạt, gồm topic studio/comparison/watch/follow/pagination/follow-AI/synthesis/export, research answer và thread synthesis |
| Các trang chung | 132 trạng thái UI, 42 tổ hợp điều hướng và bộ workspace motion đạt |
| Unit và build | 18 JavaScript tests đạt, Release publish thành công |
| Đóng gói | 91 assets khớp source/publish/HTTP, đủ assemblies/notices, cấu hình local được loại khỏi package. Stylesheet mới được yêu cầu trong CI và test monitor được thêm vào job browser-ui |
| Local runtime | Docker API và SQL healthy, health live/ready đều200. Index phục vụ URL tài nguyên UI06r1 |

Ảnh người dùng gửi cho thấy bản cũ còn được phục vụ trong Docker. Kiểm tra HTTP lúc đó xác nhận stylesheet monitor trả 404 và index đang dùng script cũ. Đã rebuild Docker với tài nguyên UI06 và cập nhật phiên bản trên URL stylesheet/script.

QC tìm và sửa các lỗi về specificity của reduced-motion, kích thước nút hộp thoại, focus sau khi đóng dialog, callback lịch sử đến muộn và khoảng trống do flex-basis khi toolbar chuyển sang chiều dọc. Stylesheet do Gemini triển khai được Codex tiếp nhận và sửa các điểm QC. Các scope của dialog được giới hạn theo monitor hoặc route research.

Các browser test sử dụng fixture mô phỏng và production renderers. Những thao tác đọc, tìm và xem dashboard trong test monitor ghi nhận 0 write request. Các bộ hồi quy kiểm tra riêng thao tác lưu, dự toán và xác nhận theo dõi bằng endpoint mô phỏng. Kết quả này xác nhận hợp đồng UI và vòng đời tương tác.

Phiên điều khiển tab Chrome hiện tại bị tắt trong Work settings ở lượt kiểm tra cuối. Bằng chứng hình ảnh sau sửa được tạo từ Chromium của bộ kiểm tra. Ảnh desktop và mobile cho trạng thái rỗng nằm ở `artifacts/ui-check/monitor-workspace/empty-1440-light.png` và `empty-390-dark.png`. Báo cáo số đo nằm tại `verdict.json`, các bộ hồi quy tại `regressions.json` trong cùng thư mục. Artifacts có thể tái tạo qua `npm --prefix frontend run test:monitor`.

Kết quả CI từ xa được xác minh theo run của commit push khi có quyền đọc GitHub Actions.

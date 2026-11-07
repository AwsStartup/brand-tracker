# UI06 nâng cấp trang Theo dõi thương hiệu

Baseline `149c6d8`, ngày 07/11/2026. Người dùng yêu cầu tiếp tục nâng cấp `http://localhost:5188/#research`. Gemini 3.8 Flash High triển khai theo lô 12 task, Codex tích hợp và QC.

## Phân công

Gemini tạo `frontend/public/monitor-workspace.css`. Codex phụ trách DOM, tương tác và vòng đời trong `topic-studio.js`, đăng ký assets và kiểm thử. Source trên đĩa là bản chuẩn. Các buffer cũ của IDE cần được giữ riêng khi nhận thay đổi từ agent.

Đầu vào cho Gemini gồm các file topic studio/watch/follow/comparison/synthesis, enterprise tokens và enterprise pages. Giới hạn dữ liệu của brief gồm source và fixture mô phỏng. Credential, cấu hình riêng và dữ liệu người dùng thuộc phạm vi vận hành của Codex.

## Hướng thiết kế

Trang phục vụ việc giữ câu hỏi thương hiệu, chọn kết quả đã lưu và đối chiếu bằng chứng trước bước theo dõi tiếp theo. Desktop dùng cột danh sách chủ đề 260–280px cạnh vùng chi tiết. Khung nhỏ xếp thành một cột. Các hành động gắn với chủ đề và kết quả đang xem.

Tham khảo compact CRM, semantic tokens và scoped theme từ Twenty, tag `twenty/v2.56.1`, commit `60b63bd116c1441ab77d1b14c4f81e8dfe75fe47`. Design reference nằm tại `packages/twenty-agent-skills/references/design/front-component-ui.md` của checkout tham khảo. Apple Design cung cấp nguyên tắc cho hierarchy, accessibility, layout và feedback trên web.

Màu lấy từ `--bt-*`. Cỡ chữ mục tiêu gồm body14px, control13–14px, metadata12px với ngưỡng11px, h120–24px và h218–20px. Radius6–8px, chữ thường đạt tương phản4.5, controls điện thoại có vùng bấm44px và focus rõ.

## Hợp đồng DOM

| Thành phần | Cấu trúc |
|---|---|
| Trang | `.page-view[data-page=research].monitor-workspace`, data-state và aria-busy |
| Header | `.topic-page-head`, title block và `.topic-page-actions` |
| Danh sách | `.topic-rail-head`, `.topic-search`, `.topic-list-count`, `.topic-list`, `.topic-choice[aria-pressed]` |
| Chủ đề | `.topic-toolbar`, `.topic-title`, `.topic-actions`, `.topic-context` chứa đối tượng và câu hỏi |
| Kết quả | `.topic-result-bar`, select entry có thể mở, `.topic-result-state` |
| Phản hồi | `.topic-status[data-tone]`, `.topic-retry`, `.topic-loading` dùng BrandTrackerMotion |
| Nội dung | Sáu topic tabs và panel, giữ ID hiện hành |
| Hộp thoại | `.topic-dialog.monitor-dialog` và topic dialogs trong route research |

Trạng thái hidden, lựa chọn tab, dữ liệu entry và quyền thao tác do module hiện hữu quyết định. Loading được nối với request đọc dữ liệu.

## Lô 12 task

1. Mở rộng page và shell theo vùng nội dung. Căn header với context nav, bỏ giới hạn và margin giữa của template cũ.
2. Đồng bộ rail, nút tạo, trường tìm có nhãn, số lượng và danh sách. Tên dài tự xuống dòng, lựa chọn hiện tại có nền và trạng thái rõ.
3. Làm rõ tên chủ đề, đối tượng, câu hỏi và các hành động Sửa, Thêm kết quả, Nghiên cứu tiếp.
4. Thiết kế bộ chọn kết quả, badge trạng thái, loading và thử lại. Thông tin tiến độ dựa trên request đang chạy.
5. Đồng bộ sáu tab, underline, focus và cách sử dụng ở khung nhỏ. Bàn phím dùng roving tab hiện hữu.
6. Thu gọn thống kê của kết quả đang xem. Tổ chức overview, nguồn dẫn chứng, độ phủ và phần cần đào sâu.
7. Làm rõ quan sát, suy luận, giải pháp đề xuất và bước kiểm chứng. Bằng chứng và phản chứng có nhãn riêng, trích dẫn dài đọc được.
8. Đồng bộ lịch sử và hộp chọn kết quả. Hiển thị câu hỏi, ngày, trạng thái và thao tác cạnh bản ghi.
9. Đồng bộ So sánh, nhãn checkbox, ghi chú phạm vi, bảng và bằng chứng. Bảng rộng cuộn trong vùng riêng.
10. Đồng bộ bản nháp theo dõi, nền tảng, dự toán, xác nhận kích hoạt, trạng thái lịch và thông báo. Ngân sách và hành động AI giữ theo hợp đồng hiện hữu.
11. Đồng bộ các hộp thoại sửa, chọn kết quả, đối chiếu bằng chứng, theo dõi và tổng hợp. Hộp thoại có giới hạn viewport, nút đóng dễ tiếp cận và focus ổn định.
12. Kiểm tra light/dark, khung320–1920px, metadata, controls44px, hidden và reduced motion. Scope CSS theo trang hoặc dialog đã chỉ định.

## Các điểm QC cần kiểm tra

Baseline trước stylesheet cho thấy badge “Chưa theo dõi” có tương phản2.85 trên light, metadata lựa chọn so sánh có tương phản4.29 và một số metadata bảng còn10px. Khung topic shell còn giới hạn1040px.

Codex tiếp nhận stylesheet, rà soát scope của dialogs, specificity của reduced-motion và kích thước nút trên mobile. Kiểm tra thêm khoảng trống do flex-basis khi toolbar đổi hướng. Bộ kiểm thử bao gồm tìm tiếng Việt, chọn kết quả, dữ liệu đến muộn, thử lại, route/actor, hộp thoại và trạng thái chủ đề rỗng trong ảnh người dùng gửi.

Kết quả cuối được ghi tại [QC UI06](../architecture/brandtracker-monitor-ui6-qc-2026-11-07.vi.md).

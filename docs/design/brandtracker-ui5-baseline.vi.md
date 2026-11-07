# UI05 — baseline đo trên bản trước nâng cấp

114 trạng thái route/admin/guest × viewport/theme; không runtime error, không page overflow. **197 mẫu chữ thấp hơn ngưỡng tương phản** trong các trạng thái đã đo. Fixture hoàn toàn mô phỏng, không SQL/AI/nguồn ngoài. Đây là baseline trước4 file UI mới, không là QC kết quả Gemini.

| Route | Theme | Số lỗi | Mẫu thấp nhất | Ratio |
|---|---|---:|---|---:|
| account | light | 5 | business-lead · Quản lý thông tin đăng nhập, gói dịch vụ và hạn mức sử dụng. | 4.44 |
| pricing | light | 9 | P · Thử một câu hỏi cụ thể và kiểm tra bằng chứng trước khi chọn gói. | 4.43 |
| admin | light | 18 | SMALL · Quản trị viên · Đang hoạt động · 11111111-1111-1111-1111-11111111 | 4.21 |
| research | dark | 6 | #topic-tab-overview · Tổng quan | 3.76 |
| collect | dark | 3 | eyebrow · THU THẬP PHẢN HỒI | 4.02 |
| explore | dark | 3 | eyebrow · PHÂN TÍCH PHẢN HỒI | 4.02 |
| sources | dark | 6 | SUMMARY · ＋ Tạo / chỉnh lịch thu thập | 2.74 |
| audiences | dark | 9 | community-plus · + | 1.05 |
| thread | dark | 12 | SPAN · YOUTUBE | 3.23 |
| account | dark | 8 | eyebrow · QUẢN TRỊ VIÊN | 3.4 |
| pricing | dark | 9 | eyebrow · NGHIÊN CỨU CÓ BẰNG CHỨNG | 3.68 |
| admin | dark | 109 | SPAN · Crawl đang chạy / chờ | 2.6 |

Cần kiểm tra đúng nền inherited trên button/summary/plan/tag, không chỉ đổi chữ muted. Đặc biệt community-choice hint/+ đang kế thừa blue button background; dark research tabs/eyebrow và utilities plan/lead/metadata còn token cũ. Selector scopes/DOM/role giữ nguyên. Ngưỡng normal text4.5:1, large3:1; disabled buttons/decorative SVG được loại khỏi phép đo.

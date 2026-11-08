# BrandTracker — phạm vi sản phẩm

Ngày quyết định: **07/11/2026**. Tài liệu này ưu tiên hơn các PRD, blueprint, roadmap và báo cáo nghiệm thu trước đó.

## Mục tiêu duy nhất

**BrandTracker thu gom những vấn đề được phản ánh về một thương hiệu, doanh nghiệp hoặc cá nhân có thương hiệu, giữ bằng chứng và đề xuất giải pháp có thể kiểm chứng.** Người dùng cần biết đối tượng đang gặp vấn đề gì, người nói dựa trên trải nghiệm nào, có ý kiến trái chiều nào và nên thử cải thiện điều gì tiếp theo.

Đối tượng theo dõi có thể là thương hiệu/sản phẩm/dịch vụ, một doanh nghiệp cụ thể hoặc cá nhân có tên định danh công khai, hoạt động nghề nghiệp, nội dung hay dịch vụ tạo nên thương hiệu cá nhân. Với cá nhân, tập trung vào phản hồi công khai về hoạt động đó; không suy đoán đời tư hay kết luận cáo buộc là sự thật.

## Luồng chính

Định hướng enterprise được xác nhận thêm trong ngày: pilot doanh nghiệp B2C Việt Nam (bán lẻ, F&B, dịch vụ), ưu tiên Facebook/TikTok/YouTube, chỉ dữ liệu công khai và chưa kết nối tài khoản doanh nghiệp. Luồng đích mở rộng từ thu thập sang phân tích khen/chê theo khía cạnh, insight/tín hiệu sớm, đề xuất có người duyệt, hành động và đo kết quả. [Bản đồ chức năng và 13 flow](brandtracker-enterprise-functional-blueprint.vi.md) phân biệt phần hiện có/chưa có; [roadmap](../plans/2026-11-07-enterprise-public-feedback-roadmap.vi.md) ưu tiên xác minh data access/coverage trước cảnh báo tự động. Đây là kế hoạch phát triển, không thay đổi ngầm khả năng của code hiện tại.

1. Nhập tên đối tượng và câu hỏi về vấn đề cần theo dõi. Nếu trùng tên, bổ sung sản phẩm, công ty con, lĩnh vực hoặc tên định danh để phân biệt.
2. Chọn nguồn, thời gian và ngân sách. Thu thập bài/bình luận/reply qua adapter hiện có, URL người vận hành chọn hoặc tìm kiếm trực tiếp.
3. Đọc ngữ cảnh, liên kết vấn đề với trích dẫn gốc, giữ ý kiến phản biện và giải pháp người dùng đã thử.
4. Tổng hợp **vấn đề → bằng chứng → diễn giải có giới hạn → giải pháp đề xuất → bước kiểm chứng**.
5. Lưu vào tracker; theo dõi các bài mới hoặc thay đổi bằng chu kỳ và hạn mức hiện có. Người phụ trách của thương hiệu đánh giá và thực hiện giải pháp.

Ví dụ: tên `FPT Internet`, câu hỏi “Khách hàng phản ánh vấn đề gì về kết nối và nên cải thiện thế nào?”. Với thương hiệu cá nhân, phải thay ví dụ bằng tên công khai cụ thể trước khi gửi.

## Hướng mở rộng CRM theo yêu cầu mới

Theo lựa chọn mới ngày 07/11/2026, tiếp tục phát triển BrandTracker native và áp dụng chọn lọc Twenty/Apple. Luồng CRM đầu tiên gồm hồ sơ thương hiệu, vấn đề, hành động, nguồn do người dùng cung cấp, kết quả xử lý và lịch sử; lưu SQL riêng theo tài khoản. Xem [nghiên cứu và quyết định thiết kế hiện hành](../design/brandtracker-crm-design-research-2026-11-07.vi.md) và [API CRM v1](../architecture/brandtracker-crm-api.v1.md).

Kế hoạch [Twenty/AWS trước đó](../plans/2026-11-07-gitnexus-plan-twenty-crm-aws-integration.md) giữ giá trị tham khảo về tích hợp, license, workspace và vận hành; baseline dùng Twenty làm shell chính được thay bằng quyết định native ở trên. Workspace cộng tác, connector Twenty, SSO và AWS vẫn chưa triển khai; phải qua gate cách ly quyền, phiên bản và đồng bộ.

## Trong và ngoài phạm vi hiện đang chạy

| Trong phạm vi | Ngoài phạm vi hiện tại |
|---|---|
| Thu gom phản hồi liên quan tới đối tượng đã chọn | Tìm ý tưởng startup và chấm điểm cơ hội kinh doanh |
| Vấn đề sản phẩm, dịch vụ, vận hành, truyền thông, danh tiếng nghề nghiệp công khai | Nghiên cứu thị trường/ngành tổng quát và dự báo quy mô thị trường |
| Nhu cầu, giải pháp đã thử, lời khen và phản chứng để đọc đúng vấn đề | Social publishing và tự động trả lời vẫn ngoài phạm vi |
| CRM riêng theo tài khoản: brand, vấn đề, hành động, nguồn, kết quả và lịch sử | CRM bán hàng đầy đủ, workspace cộng tác và tự gán lead/contact từ bình luận |
| Đề xuất cải thiện và hành động thử nghiệm dựa trên vấn đề có bằng chứng | Tự động xử lý khủng hoảng, cam kết doanh thu hoặc xác nhận cáo buộc |
| Lịch theo dõi có giới hạn, lịch sử và xuất báo cáo | Cam kết quét toàn mạng xã hội hoặc dữ liệu thời gian thực đầy đủ |
| Tài khoản và hạn mức hiện hữu để vận hành pilot | Mở bán hoặc billing mới; tenant enterprise và AWS phải qua các gate trong kế hoạch |

## Hợp đồng đầu vào và đầu ra

- API nghiên cứu chỉ nhận `mode: "feedback"`. Giá trị này giữ hợp đồng JSON đã có; tên hiển thị là theo dõi thương hiệu. `startup` và `general` bị từ chối với yêu cầu mới.
- `focus` chứa tên đối tượng, 1–120 ký tự sau khi trim; câu hỏi tối đa 500 ký tự. Thiếu `focus` ở bước plan trả `needs_scope`, chưa gọi AI hoặc trừ lượt. Tìm trực tiếp và lưu tracker yêu cầu `focus` hợp lệ ngay từ đầu.
- Từ khóa tìm trực tiếp được bổ sung tên đối tượng nếu chưa có, giới hạn tổng 650 ký tự. Đây là thu hẹp truy vấn; kết quả nguồn vẫn có thể nhầm đối tượng. SQL đã có hồ sơ identity/alias riêng theo brand/owner. API live và form Thu thập mới có chế độ opt-in `identity` dùng snapshot revision/query đã duyệt; nhập thủ công và lịch TopicFollow tiếp tục dùng Focus/query cũ. [Hợp đồng snapshot](../architecture/brandtracker-brand-collection-api.v1.md) mô tả giới hạn một query/nguồn và ownership.
- Mỗi phát hiện giữ `observation`, `evidence`, `counterEvidence`, `inference`, `hypothesis`, `validationStep`. `hypothesis` là **giải pháp đề xuất**, không phải lời nguồn xác nhận; `validationStep` nêu hành động, vai trò đề xuất và cách quan sát hiệu quả khi có cơ sở.
- Không tạo phát hiện khi không có bằng chứng phù hợp; không ép ra giải pháp nếu không đủ cơ sở. Giữ trạng thái thiếu dữ liệu và phạm vi mẫu.
- Tương tác không đại diện tỷ lệ khách hàng gặp vấn đề. Không biến sentiment hoặc một bình luận thành kết luận về toàn bộ thương hiệu.

## Những gì đã thay đổi trong code

Form chính và form tổng hợp một bài đều bắt buộc đối tượng thương hiệu; bỏ lựa chọn startup. Form tracker chỉ tạo `feedback`; dữ liệu cũ được gắn nhãn lịch sử khi mở. Backend kiểm tra phạm vi trước khi tạo nghiên cứu, live collection và tracker. Prompt chỉ phân tích đối tượng đã chọn và đề xuất cải thiện. Phiên bản câu trả lời đổi để cache cũ không dùng cho lượt mới. Chủ đề startup cũ không thể bật theo dõi; lịch theo dõi chủ đề không hợp lệ sẽ dừng ở lần tick kế tiếp. Live job đã xếp hàng nhưng thiếu đối tượng được hủy và hoàn lượt thu thập.

Các API tìm kiếm, nhập URL, crawler, phân loại từng bài và lịch thu thập quản trị vẫn là công cụ hạ tầng. Chúng không phải bộ xác minh pháp nhân hay bộ lọc thương hiệu tuyệt đối. Lịch thu thập quản trị cũ cần được người vận hành rà soát; hệ thống không tự xóa dữ liệu hoặc tự gán lại thương hiệu. AI mặc định tắt, checkout tiếp tục đóng.

## Tiêu chí nghiệm thu

1. Nhận diện và mô tả sản phẩm mới đều dùng BrandTracker; tên kỹ thuật tương thích được ghi rõ trong hướng dẫn chuyển đổi.
2. Không thể tạo nghiên cứu mới với `startup`/`general`; không chạy live collection hoặc lưu tracker thiếu tên đối tượng.
3. Có thể theo dõi doanh nghiệp, sản phẩm và thương hiệu cá nhân qua cùng một hợp đồng, không cần suy luận danh tính người bình luận.
4. Báo cáo giữ dẫn chứng gốc, phản chứng, giới hạn và tách giải pháp đề xuất khỏi điều quan sát được.
5. Không phá dữ liệu, lịch sử, mật khẩu, payload email mã hóa hoặc kiểu job đã lưu.
6. Build, test offline và kiểm tra UI đạt; SQL, nguồn live và chất lượng AI thực tế phải được nghiệm thu riêng với dữ liệu có quyền sử dụng.

## Ưu tiên tiếp theo, chưa triển khai

Ưu tiên đầu tiên là đánh giá độ đúng đối tượng và giải pháp trên bộ mẫu thương hiệu tiếng Việt, bao gồm tên trùng và thương hiệu cá nhân. Brand/case/action và trạng thái giải quyết đã có trong CRM native. Hồ sơ identity/alias, lịch sử revision, matcher giải thích và query preview đã có trong [lô KW-PROFILE](../architecture/brandtracker-brand-identity-qc-2026-11-07.vi.md). KW-06 đã nối snapshot hồ sơ/query vào API live và worker trong [hợp đồng collection](../architecture/brandtracker-brand-collection-api.v1.md). UI chọn hồ sơ đã duyệt, provenance vị trí quan sát và review nhãn thực đã được nối vào các luồng hiện có. Điều phối nguồn/cooldown SQL cùng cấu hình Admin đã có trong [lô source governor](../architecture/brandtracker-source-governor-qc-2026-11-08.vi.md). Phần tiếp theo gồm discovery đa query có bounds, điều phối job bền, benchmark matcher và nhận diện cùng issue qua nhiều lần tổng hợp; các phần này chưa hoàn tất.

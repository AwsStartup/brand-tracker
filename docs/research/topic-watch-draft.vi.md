# Kế hoạch theo dõi riêng cho chủ đề — bản nháp

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày 11/10/2026. Mở **Nghiên cứu → chọn chủ đề → Theo dõi**. Chức năng nháp lưu phạm vi và dự toán; **lưu nháp không tự kích hoạt hoặc sửa lịch**. Đã bổ sung [bật theo dõi riêng và thông báo](topic-follow.vi.md) bằng hành động xác nhận riêng. Lịch quản trị tại Nguồn dữ liệu vẫn là luồng riêng.

## Thao tác và giới hạn

1. Nhập từ khóa cụ thể dài 2–250 ký tự. Mặc định lấy lĩnh vực/doanh nghiệp của chủ đề; không tự gửi toàn bộ câu hỏi rộng vào tìm kiếm nền tảng.
2. Chọn 1–5 nguồn: Facebook, Threads, TikTok, YouTube, Reddit. Trạng thái bên cạnh chỉ phản ánh cấu hình và sự tồn tại của công cụ/phiên, **không chứng minh phiên còn hợp lệ hoặc nguồn truy cập được**. Có thể lưu nguồn chưa cấu hình để hoàn thiện sau.
3. Chọn chu kỳ 1/6/24 giờ, tối đa 1–2 bài mỗi nguồn mỗi chu kỳ, trần 1–3.000 lượt trong 30 ngày; nếu dự trù AI thì tối thiểu 2 lượt.
4. **Xem dự toán** tính phạm vi miễn lượt, không lưu hoặc đặt giữ ngân sách. **Lưu bản nháp** chỉ ghi cấu hình riêng theo tài khoản. **Tải lại bản nháp** bỏ các chỉnh sửa chưa lưu và đọc lại bản server.

Đổi tab trong cùng chủ đề giữ nội dung đang sửa. Chọn/mở lại chủ đề sẽ tải lại; phản hồi đến muộn của chủ đề trước không thay form mới. Khi có xung đột lưu, giữ nội dung người dùng đang sửa và yêu cầu tải lại. Chủ đề đổi revision sẽ báo cần xem lại phạm vi trước khi lưu tiếp.

## Cách tính

| Đại lượng | Công thức / ý nghĩa |
|---|---|
| Chu kỳ dự kiến | `720 / IntervalHours`, tương ứng 30 ngày liên tục; chưa chọn giờ bắt đầu |
| Lượt mỗi chu kỳ | 1 cho thu thập, cộng 1 nếu dự trù tổng hợp AI |
| Chu kỳ trong ngân sách | `min(chu kỳ dự kiến, floor(trần lượt / lượt mỗi chu kỳ))` |
| Trần lượt dự toán | Chu kỳ trong ngân sách × lượt mỗi chu kỳ |
| Giới hạn bài có thể tải | Chu kỳ trong ngân sách × số nguồn × bài mỗi nguồn |
| Giới hạn nội dung | Dự trù tối đa 50 bình luận và 6 lượt tải cho mỗi bài, theo live pipeline hiện hữu |

Ví dụ mỗi giờ, 2 nguồn, 2 bài/nguồn, trần 31 lượt và có AI: 720 chu kỳ dự kiến, chỉ 15 chu kỳ nằm trong ngân sách, trần sử dụng 30 lượt, tối đa 60 lần tải bài. Đây không phải 60 bài mới duy nhất hoặc cam kết thu đủ comment. Tìm kiếm dự kiến dùng thứ tự liên quan và mọi thời gian; có thể gặp lại bài cũ.

Hạn mức còn lại là snapshot kỳ đăng ký hiện tại, dùng chung với nghiên cứu thủ công và chưa được giữ cho lịch. Dự toán 30 ngày có thể vượt sang kỳ khác. Chưa quy đổi sang tiền/token, chưa chứng minh đơn giá lợi nhuận hay bảo đảm ngân sách tương lai.

## API và dữ liệu

- `GET /api/account/research-topics/{id}/watch-draft`: bản nháp và cấu hình nguồn, `State=DraftOnly`.
- `PUT .../watch-draft`: `{plan, topicRevision, revision}`; revision 0 khi chưa có nháp. Chuẩn hóa khoảng trắng đầu/cuối và thứ tự nguồn; lưu lại dữ liệu giống hệt với revision hiện tại không tăng revision.
- `POST .../watch-draft/preview`: tính dự toán từ form; không cần lưu nháp trước.

Mọi route dùng phiên tài khoản, owner check và `Cache-Control: no-store`; PUT/POST yêu cầu CSRF. Revision cũ trả 409, chủ đề của người khác trả 404. PUT dùng transaction Serializable và cùng application lock `research-topics:{user}` với sửa chủ đề, tránh ghi chồng giữa hai phiên hoặc lưu kế hoạch trên phạm vi cũ.

Bảng `TopicWatchDraft` có một dòng/chủ đề, JSON tối đa 4.000 ký tự, topic revision, draft revision và thời điểm cập nhật. Không có trường Enabled/NextRun/lease và không được worker lịch đọc. Migration `20261011121518_TopicWatchDrafts` chỉ thêm bảng/khóa ngoại, không sửa Contents. Đã COPY_ONLY/CHECKSUM backup và VERIFYONLY trước áp dụng local; 3.516 Contents trước/sau, chưa tạo bản nháp giả vào kho thật.

## Kiểm chứng và việc tiếp theo

20 kiểm thử backend liên quan đã qua, không skip: bộ mới kiểm tra validation, owner, HTTP/CSRF/no-store, canonical save, hai DbContext sửa đồng thời, thay revision chủ đề, phép tính theo giờ/ngày và không tạo usage/crawl/live/AI/schedule/provider call. Các kiểm thử chủ đề/tổng hợp hiện hữu được chạy hồi quy. Playwright kiểm tra lazy load, bàn phím, giữ sửa khi đổi tab, dự toán/lưu chủ động, lỗi 409, scope warning, phản hồi cũ, dark/mobile; ảnh populated dùng fixture.

Các phase được đề ra ở đợt bản nháp (cập nhật triển khai tại [theo dõi chủ đề](topic-follow.vi.md)):

1. **WATCH-02 — giữ ngân sách và kích hoạt:** lịch có owner riêng, đồng ý kích hoạt rõ ràng, quota dùng chung theo kỳ, reservation/refund idempotent và trần nguồn/browser. Không nối trực tiếp nháp vào lịch quản trị toàn cục.
2. **WATCH-03 — thực thi và kết quả:** lease/dedup chu kỳ, cập nhật comment bài đã có, theo dõi coverage và lỗi nguồn, AI chỉ khi có dữ liệu thay đổi và còn budget, lưu kết quả vào đúng chủ đề. Kiểm thử restart/cancel/quota exhaustion và soak test nguồn thật.
3. **WATCH-04 — thông báo:** dùng xác minh email/opt-in/outbox hiện hữu, tần suất digest, gửi khi có kết quả hữu ích; người dùng có thể dừng lịch và tắt thông báo riêng. Kiểm chứng SMTP trên staging trước mở pilot.

Luồng bật/tạm dừng, trần 30 ngày, native collection và email digest đã được bổ sung sau đợt nháp. Chưa hoàn tất soak test nguồn/SMTP thật hoặc reservation trước cho lượt AI; chưa nên coi là chứng minh sẵn sàng mở bán rộng.

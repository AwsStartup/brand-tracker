# Hiệu ứng tìm kiếm và phân tích

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Triển khai 10/10/2026 trên website hiện tại. Có hiệu ứng ở Khám phá, tổng hợp một bài, trích xuất comment và tìm kiếm trực tiếp đa nền tảng.

## Trải nghiệm

- Quỹ đạo chuyển động, nhịp sáng và vệt quét; nguồn mới xuất hiện bằng chuyển động ngắn và chữ hiện dần.
- Dòng chữ lấy từ tên bài/comment hoặc kết quả native search thực tế đã trả về. Giữ nguyên tiếng Việt và emoji; không tạo chữ ngẫu nhiên, suy nghĩ giả hoặc phần trăm tiến độ tự tăng.
- Chỉ thêm nguồn mới vào vùng đọc, không gõ lại cùng một đoạn mỗi lần poll. Vùng đọc giới hạn chiều cao và tối đa sáu dòng nội dung; có thể thu gọn. Khi người dùng cuộn lên để đọc, không ép cuộn xuống.
- Bộ tìm kiếm thu gọn trong lúc chờ để tiến độ nằm trong vùng nhìn. Khi có kết quả, khôi phục bộ tìm kiếm và cho kết quả xuất hiện nhẹ nhàng.
- Hai theme dùng cùng thành phần; mobile giữ độ rộng theo viewport. Tôn trọng `prefers-reduced-motion`, giữ đầy đủ chữ và thông tin khi tắt chuyển động.

## Tiến độ thật

`GET /api/research/progress?requestKey=...` chỉ đọc receipt của người dùng hiện tại. Trạng thái lấy từ `ResearchAnswerRuns` và số lần gọi provider đã được worker ghi nhận:

| Số lần gọi đã bắt đầu | Bước hiển thị khi receipt còn Running |
| --- | --- |
| 0 | Truy hồi hội thoại phù hợp |
| 1 | Chọn bài & sàng lọc comment |
| 2 | Tổng hợp từ bằng chứng |
| 3 | Kiểm chứng kết luận và trích dẫn |

Các bước này phản ánh workflow hiện có, không phải tiến độ bên trong model. Một lượt có thể kết thúc sớm khi không có bài hoặc bằng chứng phù hợp. Kết quả cache có trạng thái riêng và trả ngay; không chờ hiệu ứng chạy đủ các bước.

Nguồn hiển thị lấy từ dependencies đã được workflow ghi lại, tối đa ba bài và chín comment. API kiểm tra lại scope, quan hệ source/post, khả dụng và hash quan sát trước khi trả trích đoạn. Đây là một phần ngữ cảnh của lượt xử lý, không khẳng định model đang đọc chính xác từng ký tự xuất hiện trên màn hình. Không stream token output hoặc chain-of-thought của model.

`GET /api/analyses/{id}/progress` dành cho admin. Trả số đơn vị processed/selected/reused, số lần gọi AI/embedding và một số đơn vị có trạng thái Processing/Complete/Pending thật. Comment đang Processing được ghi rõ **Đang phân tích**. Sau khi bấm hủy, vẫn hiển thị đang dừng đến khi worker xác nhận trạng thái cuối.

Tìm trực tiếp dùng progress, rank/title/snippet và bằng chứng từ API native hiện có; hiển thị số kết quả và bài đã tải thật. Giai đoạn `AiSynthesisRunning` dùng tín hiệu của live job. Chưa hiển thị từng token AI đang sinh.

## Chi phí, riêng tư và hiệu năng

Hai API mới chỉ đọc SQL, không gọi model, không tạo job, không trừ quota và không thay cơ chế cache. Response đặt `Cache-Control: no-store`; client cũng không cache request tiến độ. Lịch sử/cache kết quả AI vẫn hoạt động như trước.

Trích đoạn được escape bằng text node. Nguồn đã suppress/đổi/hết hiệu lực không được trả lại; khi nhận trạng thái Stale/Obsolete/Expired, widget xóa trích đoạn đang hiển thị. Không thêm bản sao trích đoạn vào database hoặc tạo migration mới.

Client đọc tiến độ câu trả lời mỗi khoảng 1,2 giây, từng request nối tiếp, timeout 6 giây. Khi vùng xử lý nằm ngoài màn hình hoặc tab bị ẩn, tạm dừng motion và polling riêng của widget. Không đổi polling/cancel/queue của worker trích xuất hiện có; widget theo dõi các cập nhật đó. Lỗi kênh tiến độ chỉ hiện thông báo chờ, không gửi lại yêu cầu AI chính.

GSAP core 3.15.0 được lưu trong `wwwroot/vendor`; giữ copyright/license header và notice, không phụ thuộc CDN lúc chạy. Chuyển động chủ yếu dùng transform/opacity; chữ chỉ gõ một lần khi nhận nội dung mới, tối đa 240 ký tự/đoạn. Các tween, timer, observer và request theo dõi được dọn khi phần hiển thị bị bỏ hoặc công việc kết thúc. Tham khảo [GSAP matchMedia và cleanup](https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/), [giấy phép GSAP](https://gsap.com/standard-license/).

## Kiểm chứng

Build 0 warning/error. Toàn bộ **490/490 kiểm thử .NET/SQL/HTTP đạt**; sau bổ sung `no-store`, sáu kiểm thử progress/quyền đọc HTTP liên quan được chạy lại và đạt. Có kiểm tra owner isolation, tài khoản thường không đọc progress trích xuất admin, trạng thái theo số lần gọi thật, nội dung đã đổi/suppress, cache/lỗi/expiry không trả nguồn cũ, thời gian UTC và không tạo usage mới.

Playwright đạt cho hai bộ mới `processing-studio-ui.cjs`, `processing-analysis-ui.cjs`, và các bộ Khám phá, tổng hợp bài, tìm trực tiếp, lịch sử, cache trích xuất. Kiểm tra source thật trên fixture, Unicode/HTML, số lượt submit, pause/resume, reduced motion, cleanup, hủy, hai theme và không tràn ngang mobile. Không gọi AI trả phí trong kiểm thử. Ảnh kiểm chứng ở `artifacts/processing-studio-ui/`.

API local đã build/chạy lại; `/health/ready` trả `200 ready`. Dữ liệu và chính sách không tự xóa nội dung crawl giữ nguyên.

# Lịch sử nghiên cứu và cache AI

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 10/10/2026. Đã triển khai trên API và giao diện hiện tại.

## Cách dùng

Ở **Khám phá**, mở **Lịch sử tìm kiếm & phân tích** phía trên ô nhập câu hỏi. Lịch sử lưu trong SQL Server, còn sau khi đóng tab hoặc khởi động lại ứng dụng. Có bộ lọc Tổng hợp AI / Tìm trực tiếp / Phân tích hội thoại và nút xem thêm, mỗi trang 20 lượt. Phân tích hội thoại là tác vụ quản trị nên chỉ admin thấy loại lịch sử này.

Mỗi lượt hiển thị câu hỏi hoặc tên bài, thời điểm, trạng thái, token và số lần gọi AI/embedding. Lượt dùng cache mang nhãn Cache và usage mới bằng 0. Nếu nhà cung cấp không trả đủ usage hoặc lượt chạy bị gián đoạn, hiển thị “chưa đầy đủ”; không coi số token đã ghi nhận là toàn bộ chi phí. Token embedding không cộng vào input/output token của mô hình tổng hợp; số request embedding được ghi riêng.

**Xem lại** kết quả AI chỉ dùng GET, không gọi model, không trừ quota. Kết quả lịch sử ghi rõ thời điểm tổng hợp và không được coi là kết luận mới. Nút **Mở hội thoại** của lịch sử trích xuất đưa về bài và phân tích hiện hành, không khẳng định đó là bản chụp đầy đủ của từng run cũ.

## Cache hoạt động thế nào

1. Kiểm tra câu hỏi và phạm vi trước. Câu hỏi quá rộng nhận gợi ý, không gọi AI.
2. Tạo khóa từ câu hỏi, mục tiêu, lĩnh vực/doanh nghiệp, nguồn, cộng đồng, thời gian, danh sách bài và cấu hình xử lý. Chuẩn hóa Unicode NFC, khoảng trắng và hoa/thường của câu hỏi/lĩnh vực; sắp xếp và loại trùng ID bài. **Giữ dấu tiếng Việt** để tránh nhập nhằng nghĩa. Mã yêu cầu không nằm trong khóa cache.
3. Tìm kết quả hoàn tất của **đúng người dùng**. Model/provider/revision, phiên bản prompt/tổng hợp, bộ đánh giá comment, cấu hình embedding và chế độ ngữ nghĩa cục bộ đều tham gia khóa. Không lưu API key vào khóa hay câu hỏi.
4. Kiểm tra dấu vân tay toàn bộ bài/comment còn hiệu lực trong phạm vi, cả các comment không nằm trong mẫu AI. Thêm/xóa comment, sửa text, quan hệ reply hoặc quan sát react/score làm cache không còn khớp. Kiểm tra thêm các bằng chứng đã dùng trước khi trả kết quả.
5. Cache hợp lệ dùng tối đa **24 giờ**, hoặc ngắn hơn nếu nguồn hết hiệu lực sớm hơn. Trả kết quả với `usage` mới bằng 0 và lưu `cache.originalUsage` để đối chiếu lượt gốc. Không gọi lại embedding truy vấn; không giữ chỗ/trừ quota, kể cả tài khoản đã hết quota.
6. Mã yêu cầu mới nhưng câu hỏi trùng được lưu thành receipt cache riêng, liên kết `CachedFromId` đến lượt gốc. Gửi lại cùng mã giữ cùng receipt. Cache không hợp lệ và yêu cầu mới sẽ tạo lượt tổng hợp mới theo quota; cùng mã đã cũ trả 409 để người dùng chủ động chọn **Tạo lượt mới**.

Các yêu cầu đồng thời được khóa ở SQL Server theo người dùng. Trong lúc một lượt tổng hợp đang chạy, lượt khác không khởi động thêm AI; API báo đang xử lý. Một lỗi provider không tự động được thử lại vì lượt gọi lỗi có thể đã bị tính phí.

Cache này áp dụng cho **Khám phá**, **Tổng hợp bài này** và **bước AI tổng hợp của tìm trực tiếp đa nền tảng**. Tạo lượt tìm trực tiếp mới vẫn là tác vụ search/crawl mới theo quota; không tuyên bố cache kết quả tìm kiếm native. Xem lại một lượt native còn hiệu lực chỉ đọc tiến độ/kết quả đã lưu. Sau thời hạn receipt native hiện hành (1 giờ), câu hỏi và thông tin lượt vẫn giữ trong lịch sử, nhưng progress/bản kết quả native tạm thời được dọn. Câu trả lời AI liên quan có lịch sử riêng.

## Cache trích xuất comment

Các run trích xuất lưu usage và trạng thái trong `AnalysisRuns`. Submit trùng bài, context, cấu hình và budget khi đang Queued/Running dùng lại run đang chạy. Run hoàn tất mới vẫn đi qua cache từng unit `ExtractionCache`, tái sử dụng kết quả trích xuất và vector đã kiểm chứng, với số unit tái sử dụng thể hiện trong giao diện hiện hành. Text/context/model đổi thì xử lý lại phần cần thiết. Output lỗi, bằng chứng không hợp lệ hoặc ngữ cảnh thiếu không được coi là cache tốt. Xem [cache trích xuất tăng dần](incremental-extraction-reuse.vi.md).

## Lịch sử khác với thời hạn cache

Hết TTL cache **không xóa** receipt hay câu trả lời hoàn tất. Maintenance chỉ dọn kết quả của worker đang Running bị hết hạn và hoàn quota theo cơ chế hiện hành. Các bài/comment crawl không bị xóa bởi thay đổi này.

Khi nguồn bị gỡ, bị suppress, hết hiệu lực hoặc bằng chứng đã sửa, nội dung kết luận cũ không được hiển thị. Cơ chế invalidation xóa quote/kết quả sao chép cần thiết nhưng vẫn giữ thông tin lượt, câu hỏi và usage. API đọc lịch sử kiểm tra bằng chứng lại trước khi trả, không chỉ tin nhãn Complete. Tài khoản không thể đọc receipt của tài khoản khác, kể cả khi biết ID.

## API và dữ liệu

- `GET /api/research/history?kind=all&offset=0`: phân trang; `kind`: all/answers/live/analyses. Offset hiện giới hạn 0–5000 để giới hạn việc đọc/ghép lịch sử.
- `GET /api/research/answers/{id}`: đọc câu trả lời lịch sử của người dùng hiện tại; 404 nếu khác chủ sở hữu, 409 nếu bằng chứng không còn hợp lệ.
- `POST /api/research/answers`: tự kiểm tra cache trước khi trừ quota/gọi AI. Quyền session/CSRF giữ theo hệ thống hiện hành.
- `ResearchAnswerRuns`: thêm `QuestionJson`, `CorpusHash`, `CachedFromId` và index `(OwnerKey,RequestHash,CreatedUtc)`.
- Migration `20261010151316_ResearchHistoryReuse` phục hồi nhãn câu hỏi từ `AnswerJson.plan.scope` của các receipt cũ còn kết quả. Không thể phục hồi câu hỏi/kết luận đã bị xóa ở các phiên bản trước.

## Giới hạn hiện tại

- Đây là cache khớp câu hỏi/phạm vi sau chuẩn hóa, **chưa tái sử dụng các câu diễn đạt khác nghĩa gần nhau**. Chấp nhận false miss để tránh trả nhầm bằng chứng.
- Fingerprint corpus được đọc streaming với bộ nhớ ổn định, không dùng AI. Vẫn có chi phí I/O/CPU SQL theo kích thước phạm vi. Khi kho tăng lớn nên chuyển sang revision theo phạm vi + invalidation có index; không dùng một TTL mù để bỏ qua comment mới.
- Thay đổi index/vector truy hồi mà không đổi nội dung không làm mới câu trả lời đã cache trong TTL. Khi đổi thuật toán/model cục bộ phải đổi phiên bản cache/tổng hợp hoặc cấu hình liên quan; chưa có cache theo semantic-index generation.
- Mỗi mã yêu cầu mới dùng cache tạo receipt riêng; cần theo dõi tăng trưởng history và bổ sung phân trang keyset/rate limit cache hit khi có tải thực tế lớn. Không tự xóa lịch sử hoặc dữ liệu crawl.

## Kiểm chứng

Build không warning/error. **485/485 kiểm thử .NET/SQL/HTTP đạt**, gồm đổi request key/khởi động lại vẫn cache, quota cạn vẫn đọc được cache, chuẩn hóa tiếng Việt và scope/model khác nhau, dữ liệu/react thay đổi, expiry giữ history, owner isolation, source suppression, request đang chạy, usage chưa đầy đủ của lượt lỗi và tái sử dụng trích xuất. Provider được mô phỏng, không gọi AI trả phí trong kiểm thử.

Playwright đạt cho lịch sử mới, tổng hợp Khám phá, tổng hợp từng bài, tìm trực tiếp và UI cache trích xuất. Kiểm tra history gồm phân trang, bộ lọc, text không thực thi HTML, chỉ GET khi xem lại, usage mới 0, desktop/mobile và hai theme. Ảnh kiểm chứng: `artifacts/research-history-ui/`.

Đã backup `COPY_ONLY WITH CHECKSUM`, `RESTORE VERIFYONLY` thành công trước migration; biên bản `artifacts/research-history-backup.json`. Sau migration 3.197 hàng Contents vẫn giữ nguyên; API khởi động lại và `/health/ready` trả 200.

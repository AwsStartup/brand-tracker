# Tổng hợp bằng chứng theo nhánh — OPT-06, bước 1

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày triển khai: 09/10/2026. Áp dụng cho **Tổng hợp bài này** và câu trả lời tại **Khám phá/Vấn đề**. Đây là cải thiện lấy mẫu và truy nguyên kết luận; chưa phải hoàn tất hệ thống ThreadFinding incremental.

## Vấn đề trước đây

Prompt đã yêu cầu đọc quan hệ cha–con, nhưng 24 comment mỗi bài vẫn được chọn chủ yếu theo điểm của từng comment. Một reply ngắn sửa sai hoặc xác nhận giải pháp có thể bị bỏ qua khi cạnh tranh với nhiều comment dài. Cờ `ContextComplete` của lớp quy tắc được tính trên phần sàng lọc, không chứng minh toàn bộ lời cha thực sự đã nằm trong prompt sau giới hạn ký tự.

## Cách vận hành mới

1. Truy hồi và chọn tối đa 4 bài bằng luồng hiện có. Mỗi bài sàng lọc tối đa 2.000 comment cùng các seed truy hồi còn hợp lệ. Đây vẫn là lấy mẫu có giới hạn, không phải đọc hết kho.
2. Trong 24 vị trí mỗi bài, chọn tối đa 16 anchor bằng tín hiệu giá trị, seed, đa dạng nhánh/tài khoản và lời trùng. Dành tối đa 8 vị trí cho reply trực tiếp tới anchor, ưu tiên gợi ý phản biện/giải pháp; chia lượt giữa các anchor. Nếu không có đủ reply, lấp chỗ bằng ứng viên còn lại. Reply đã chọn làm anchor không bị đếm/lấy lại lần hai.
3. Sắp anchor và reply bổ sung gần nhau khi đóng gói. Lấy thêm ngữ cảnh cha như trước; tối đa 12 bước truy vết và đưa tối đa 3 tổ tiên gần nhất cho mỗi anchor vào prompt. Chia lượt giữa các bài, trần tổng **26.000 ký tự nội dung gốc**, bài 900 ký tự/trường, anchor 650, tổ tiên 350. Ancestor cũng là anchor được giữ mức 650.
4. Tính lại tình trạng nhánh từ **nội dung thực sự được đóng gói**, tách khỏi nhãn chất lượng: `complete`, `outside-sample`, `partial-text`, `missing-parent`, `cycle`, `depth-limit`. Quan hệ sang bài khác hoặc nền tảng khác không được dùng làm parent hợp lệ. Gốc không xác định giữ null.
5. AI tổng hợp theo diễn tiến vấn đề → phản hồi/giải pháp → sửa sai hoặc phản chứng → nhu cầu còn lại, rồi mới đối chiếu các bài. Cả lượt tổng hợp và lượt kiểm chứng nhận tình trạng ngữ cảnh. Đường tổ tiên đầy đủ không lặp trong prompt để giảm metadata; chỉ chuyển gốc, trạng thái, parentIncluded và lý do chọn.
6. Trích dẫn vẫn phải là lời nguyên bản, kiểm tra tồn tại trong nguồn và qua lượt model kiểm chứng. Không phát sinh lượt AI mới: tối đa **3 lượt** gồm chọn bài, tổng hợp, kiểm chứng, cùng hạn mức embedding truy vấn hiện có. Mở chi tiết nhánh không gọi AI.

## Thông tin trên giao diện

- **Ngữ cảnh theo nhánh:** số nhánh được đọc trong số nhánh nối được từ phần sàng lọc; số comment sàng lọc, reply bổ sung, comment thiếu ngữ cảnh và chưa tìm được gốc. Mở từng nhánh quay về đúng comment gốc.
- Mỗi kết luận có **Cơ sở kết luận:** comment bằng chứng/phản chứng, tổng comment không trùng ID, bài viết được trích, số nhánh, tài khoản có định danh, comment không rõ tài khoản, lời lặp sau chuẩn hóa và ngữ cảnh chưa đầy đủ.
- Nhiều trích dẫn hoặc nhiều trường của cùng comment chỉ tính một comment. Cùng comment có thể xuất hiện ở hai vai trò; tổng vẫn chỉ đếm một lần. Một tài khoản viết nhiều comment chỉ được đếm một tài khoản. Định danh rỗng, `[deleted]`, `[removed]`, `unknown` không trở thành người dùng đã biết.
- Số nhánh là cấu trúc reply, **không phải cụm chủ đề hay số nguồn độc lập**. Tài khoản không đồng nghĩa người thật; lời lặp không khẳng định bot. Không quy đổi like/react hay các số đếm này thành độ tin cậy, tỷ lệ đồng thuận hoặc thị phần.
- Phần chi tiết mặc định thu gọn, dùng chung cho tổng hợp một bài và nhiều bài. Response cũ không có thông tin nhánh vẫn hiển thị được.

## Lưu và tái sử dụng

Thông tin nhánh và cơ sở kết luận lưu cùng `ResearchAnswerRun.AnswerJson`, trong giao dịch công bố kết quả hiện có; không cần migration mới. Xem lại cùng receipt còn hiệu lực không gọi AI/trừ lượt. Fingerprint phiên bản câu trả lời đổi thành `research-answer-v8-branch-evidence`; receipt phiên bản cũ yêu cầu người dùng chọn **Tạo lượt mới**, không tự tính phí lại.

Đổi text/reply hoặc suppression vẫn vô hiệu hóa câu trả lời theo lifecycle hiện có. Không thay đổi chính sách **không tự xóa nội dung và lịch sử tương tác**.

## Kiểm chứng và giới hạn

- Đã chạy **421/421 test .NET/SQL**, không skip (`artifacts/branch-evidence-final`). Sau chỉnh giảm metadata prompt, chạy lại **11/11 test branch/provider** (`artifacts/branch-evidence-provider-final`). Build cuối không warning/error. API local đã chạy lại, `/health/ready` trả 200; không có migration mới.
- GitNexus: `ExecuteAsync` LOW, 2 caller trực tiếp/1 luồng; `ResearchSources` HIGH, 2 caller/3 luồng, đã cảnh báo trước sửa và kiểm tra cả tổng hợp/kiểm chứng. Helper/UI mới chưa được index nên đối chiếu thủ công và test. `detect_changes(compare, main)` báo 103 symbol/50 affected/36 file và mức CRITICAL cho toàn worktree gồm các đợt trước; không phải blast radius riêng đợt này. Không commit hoặc stage lại thay đổi sẵn có.
- Test .NET/SQL: lựa chọn reply ngắn bị cách cũ bỏ qua; parent thiếu trong prompt dù assessment báo đủ; ancestor bị cắt; parent sai bài; vòng reply; giới hạn độ sâu; dedupe comment/tài khoản; lời trùng; lưu/replay/invalidation; đóng gói 4 bài trong ngân sách; hợp đồng OpenAI/Gemini nhận cùng trạng thái nhánh.
- Playwright: hai nơi hiển thị, mở gốc nhánh, thông tin nguồn, light/dark/mobile, response cũ; dùng fixture, không gọi AI trả phí.
- Chưa có nhãn người đánh giá để chứng minh mức tăng độ chính xác. Rule phản biện/giải pháp chỉ là ưu tiên chọn; model vẫn có thể hiểu sai mỉa mai/teencode. Kiểm chứng model không thay thế kiểm chứng người.
- Chưa có `MicroClaim`/`ThreadFinding` bền vững tái dùng từng nhánh sau khi bài có reply mới. Luồng trích xuất legacy chưa được đổi thành cache incremental; không giả nhận các mô tả cũ là sự thật đã kiểm chứng.
- Chưa đọc toàn bộ bài hơn 2.000 comment, chưa bổ sung mọi nhánh bị loại bởi ngân sách, chưa dùng thước đo relevance đã hiệu chỉnh hoặc triển khai gom chủ đề liên bài. Nhánh dài quá 12 tổ tiên được công khai là chưa xác định đầy đủ.

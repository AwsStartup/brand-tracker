# Nhãn người duyệt theo thương hiệu trong phòng lab

Ngày nghiệm thu 08/11/2026. Baseline `30b3fdec4eefade08cfa339034efb220de0532dd`. Đợt này nối phần nhãn đã lưu vào đồ thị trực tiếp và đồ thị nhiều bài. Kế hoạch và hợp đồng chuyển phản hồi sang AI được lưu riêng. [Kế hoạch triển khai](../plans/2026-11-08-graph-brand-review-labels.vi.md). [Luồng chọn bằng chứng](brandtracker-evidence-selection-qc-2026-11-08.vi.md).

## Hành vi đã triển khai

Trước đây đồ thị lấy nhãn từ các hàng vừa tải tại tab Sàng lọc. Khi mở đồ thị trực tiếp hoặc xem các phản hồi ở trang khác, phần nhãn thiếu phụ thuộc vào lịch sử mở màn hình.

Giờ người dùng chọn thương hiệu trong **Nhãn người duyệt** để tải metadata đã lưu cho các bình luận gốc thuộc tập đồ thị. Màn hình có thể khôi phục thương hiệu đang chọn tại trang sàng lọc khi tài khoản vẫn sở hữu thương hiệu đó. Khi mở độc lập, danh sách có lựa chọn trống để người dùng xác định đối tượng.

- Bộ đếm thể hiện số bình luận trong projection, số có nhãn, nhãn còn hiệu lực, nguồn đã đổi và chưa có nhãn.
- Bộ lọc gồm trạng thái duyệt, quyết định, mức liên quan, cảm xúc, ý định và thẻ. Nhãn `Unknown` đã lưu, bình luận chưa có nhãn và nhãn cũ là ba trạng thái riêng. Thẻ và cảm xúc đã cũ được đưa ra khỏi bộ lọc nhãn còn hiệu lực.
- Lớp màu **Cảm xúc · người duyệt** có chú giải xuất xứ. Lớp quy tắc và AI giữ tên riêng. Nhãn người duyệt gắn với comment gốc và thương hiệu đã chọn.
- Ghim bình luận hoặc vấn đề có dẫn chứng rồi mở sàng lọc giữ cả tập comment và thương hiệu. Nút mở sàng lọc từ bảng AI và phần phân tích của Lab cũng giữ thương hiệu.
- Bảng AI yêu cầu bản chốt cùng thương hiệu đã chọn trên đồ thị. Preview, quyền, nguồn hiện hành và hạn mức tiếp tục được server kiểm tra trong luồng phân tích.
- Đổi thương hiệu hoặc tải lại sẽ bỏ overlay cũ và khóa bộ lọc trong lúc tải. Lỗi một bài làm cả đợt tải thất bại, có nút thử lại. Kết quả tải của tài khoản hoặc phiên chọn cũ bị bỏ qua. Đổi tài khoản khi request hoàn thành hoặc khi tương tác panel sẽ xóa overlay và vô hiệu hóa panel cũ.

## Cách sử dụng

1. Mở bài trong Phản hồi rồi mở đồ thị, hoặc chọn nhiều bài để xem đồ thị chung.
2. Trong Bộ lọc, tìm **Nhãn người duyệt** và chọn thương hiệu.
3. Chờ trạng thái sẵn sàng rồi lọc trạng thái, quyết định, mức liên quan, cảm xúc, ý định hoặc thẻ.
4. Chọn **Màu điểm theo → Cảm xúc · người duyệt** để xem lớp nhãn đã lưu. Đọc chú giải và trạng thái nguồn đã đổi trước khi sử dụng nhãn.
5. Mở Phòng lab, ghim phản hồi cần đối chiếu rồi chọn sàng lọc nhóm bài tương ứng. Duyệt, xác nhận ngữ cảnh và chốt bằng chứng như luồng hiện hành.
6. Dùng **Tải lại nhãn đã lưu** sau khi cập nhật đánh giá. **Bỏ lọc nhãn** giữ thương hiệu và đưa bộ lọc nhãn về toàn bộ trạng thái.

## API đọc metadata

`POST /api/threads/{id}/review/labels` nhận `{brandId,contentIds}`. Request dùng CSRF và session tài khoản hiện hành. Route Member chỉ cho phép đúng phương thức POST ở đường dẫn này.

`contentIds` cần từ 1 đến 160 ID khác nhau, mỗi ID tối đa180 ký tự. Service dùng `FeedbackSelection.Normalize`, `Scope`, `Post`, `Comments` và `Annotations`. Nó kiểm tra workspace, stamp, chủ sở hữu thương hiệu, grant bài gốc, nguồn, trạng thái, thời hạn và dữ liệu cần purge. Tập chứa ID lỗi bị từ chối toàn bộ bằng400/404. Quyền sở hữu thương hiệu được kiểm tra với cả tài khoản Admin.

Response có `brandId`, `brandName`, `postId`, `counts` và `rows`. Mỗi row có `id`, `postId`, `review` bằng null hoặc metadata đã lưu gồm quyết định, liên quan, cảm xúc, ý định, khía cạnh, thẻ, revision, sourceRevision, stale và updatedUtc. Body nguồn, tác giả và ghi chú kiểm duyệt nằm ngoài response metadata này. `stale` được tính từ observation nguồn hiện tại.

Controller nhóm các comment gốc theo bài, chia chunk160 và chạy tối đa bốn request đồng thời. Nó kiểm tra thương hiệu, bài, tập ID và định dạng từng row trước khi áp dụng nguyên lô. Overlay, thẻ và bộ đếm được xây từ các response đã kiểm tra. Lựa chọn và dữ liệu nhãn nằm trong bộ nhớ của graph đang mở. Schema SQL, bản chốt đã lưu và các khóa tương thích dùng hợp đồng hiện hành.

## Phân công và kiểm thử

Gemini **3.8 Flash High**, effort high, hoàn thành **12 đầu việc R01–R12** cho panel DOM/CSS. Brief chứa đặc tả UI. Codex triển khai API, model/controller, lớp màu/bộ lọc, handoff thương hiệu và kiểm thử. Sau QC, CSS dùng semantic tokens của project, focus được khôi phục bằng tra cứu ID trong panel và lỗi tải danh sách thương hiệu có đường thử lại. Biên nhận lưu hash mã sinh và mã đã nghiệm thu. [Biên nhận Gemini](../design/2026-11-08-gemini-graph-review-receipt.json).

`./scripts/dev.sh test` đạt **815 .NET/SQL, 34 JavaScript và 62 evaluation-tool tests**, không skip. Release publish thành công. Năm ca .NET mới kiểm tra Member đọc61 hàng, metadata riêng tư, Unknown/null, source change, tách thương hiệu, anonymous/CSRF/method allowlist, input không hợp lệ, root/missing/expired/revoked và Admin khác chủ sở hữu. Đọc nhãn giữ số annotation, receipt, snapshot và usage của fixture theo kỳ vọng.

Kiểm thử browser mới đi qua đồ thị hai bài với63 comment, bao gồm phản hồi sau hàng50. Các ca kiểm tra màu và lọc Unknown/stale/unreviewed, thẻ cũ, response sai scope, một nhóm lỗi, thử lại danh sách thương hiệu, A→B tải chậm, thay tài khoản, dispose, handoff đúng brand, khóa snapshot khác brand, request AI cùng brand, text có ký tự HTML, bàn phím, theme và màn hình390px đều đạt.

Có hai đối chứng trước sửa. Request metadata của Member nhận403 khi endpoint còn thiếu. Nút sàng lọc trong bảng AI chọn brand đầu tiên thay vì brand đang xem, được tái hiện bằng so sánh hai ID thương hiệu khác nhau. Sau sửa, cả hai ca đạt. Bộ lọc human Unknown trước sửa lấy cả nhãn stale và comment chưa có đánh giá, ca JS hiện yêu cầu đúng nhãn Unknown còn hiệu lực.

Hồi quy browser đạt cho pin → selected review → snapshot → AI, sàng lọc toàn bài, reader/highlight/phân trang/nguồn/lazy statistics, Lab Explorer/path/filter/session views, WebGL3D/pause/reduced motion/disposal/2D fallback, generated views và93 trang Minia. Chữ chú thích panel đo từ computed styles đạt **5,38:1 light và5,77:1 dark**. Panel có238px bề rộng nội dung ở viewport390px và không tràn trang. Các ca AI dùng provider mô phỏng trong kiểm thử.

## Vận hành và phạm vi nghiệm thu

Đã build và cập nhật Docker API tại `http://localhost:5188`. SQL có backup COPY_ONLY, COMPRESSION, CHECKSUM và RESTORE VERIFYONLY trước cập nhật. Backup nằm trong `.secrets/sql-backups/` và bị gitignore.

Kiểm tra đọc trực tiếp đạt cho panel metadata từ SQL, bộ lọc và lớp màu human, ghim một phản hồi rồi mở đúng một hàng sàng lọc của thương hiệu đang chọn. Kiểm tra cùng đợt có8 bài,4 tab hội thoại, WebGL3D,7 nhóm Admin và không có lỗi JavaScript. Đối chiếu trước/sau có **937 contents,13 crawl runs,8 grants,0 analysis runs,0 mentions**. Ảnh và receipt local nằm trong `artifacts/ui-check/graph-reviews/` và `artifacts/ui-check/evidence-live/`.

Phân tích tác động và gate trước commit được chạy trên index PDG có runner identity schema4 hiện hành, đối chiếu HEAD và dữ liệu làm việc. Các symbol dùng chung như renderer, filters và controller có mức CRITICAL đã được rà qua điểm gọi trực tiếp và hồi quy browser. Gate UI bao phủ173 symbol trong15 file, không có cờ partial/truncated. Control-flow có guard cho batch thiếu ID và requestVersion/account. Taint query trả không có finding ở API/controller trong phạm vi analyzer hỗ trợ. Các callback/window/DI và giới hạn tổng flow được đối chiếu thêm bằng source và tests.

Nhãn và số đếm chỉ bao phủ tập comment được tải trong đồ thị. Một bản chốt AI hiện gắn một bài. Lưu pin lâu dài, bản chốt nhiều bài, hiệu chuẩn sentiment tiếng Việt và cấu hình classifier tiếp tục nằm trong roadmap riêng.

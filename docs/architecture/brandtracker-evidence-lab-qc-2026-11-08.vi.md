# BrandTracker — hội thoại và phòng lab dữ liệu: triển khai, QC

Ngày nghiệm thu: 2026-11-08. Kế hoạch gốc: [conversation evidence control](../plans/2026-11-08-gitnexus-plan-conversation-evidence-control.md). Mở rộng theo ảnh/video người dùng: [Data Lab và ánh xạ GitNexus](../design/2026-11-08-data-lab-gitnexus-mapping.vi.md). Baseline trước đợt này: `98674bb00a1d7317a33e27568cd20c120e2dff12`.

## Chức năng đã triển khai

- Hội thoại có bốn tab: Hội thoại, Sàng lọc, Phân tích, Thông tin. Giữ nguồn gốc, đọc đầy đủ, highlight an toàn, phân trang và mở đúng bình luận; bố cục desktop hai cột, điện thoại một cột.
- Sàng lọc lưu SQL theo workspace + thương hiệu + nội dung: đưa vào/loại/cần duyệt, liên quan, cảm xúc, ý định, khía cạnh, nhãn và ghi chú. Original text không đổi. Ghi revision và observation hash; chống lưu đè bằng compare-and-swap, biên nhận cho bulk tối đa 50.
- Preview trước AI trình bày nguyên văn bài gốc và các câu cha; người dùng xác nhận từng phần ngữ cảnh. Chuỗi thiếu cha, vòng lặp, cha đã bị loại, quá sâu hoặc quá giới hạn bị chặn.
- Bản chốt lưu ID, phiên bản và quyền, không sao chép corpus text vào bảng snapshot. Đổi dữ liệu, nhãn, brand revision, stamp, quyền hoặc hết thời gian làm bản chốt cũ không còn dùng được.
- Nhánh AI đã duyệt chạy trước retrieval/catalog; không thêm bình luận phổ biến, embedding hoặc gọi model chọn bài. Chỉ gửi anchors + context đã xác nhận; kiểm tra lại trước mỗi lần gọi và trước xuất bản. Phát hiện bắt buộc trích dẫn ít nhất một anchor. Kiểm chứng trích dẫn nguyên văn, tối đa hai lần gọi model, giữ biên nhận/hạn mức/cache và hoàn lượt khi thất bại.
- Đồ thị WebGL3D thực dùng `3d-force-graph@1.80.2` MIT tự lưu trữ, pin integrity/hash/notices. Có 2D dự phòng, orbit/zoom/fit/focus, vòng đánh dấu điểm, bố cục mạng lực/vòng tròn, particle có tùy chọn, full screen, pause, giảm chuyển động, tắt khi rời trang và giải phóng tài nguyên.
- Phòng lab: Explorer nguồn → bài → phản hồi/reply, đọc nguyên văn bằng API có quyền, tìm kiếm, ghim đối chiếu tối đa 8 mục; lọc loại điểm/liên kết/tác giả/ngày đăng, cảm xúc theo nguồn nhãn riêng (quy tắc/người duyệt/AI), lượt xem/thích/react/chia sẻ/reply. Missing khác 0.
- Lab hỗ trợ vùng lân cận 1/2/3/5 bước và hướng liên kết, đường đi ngắn nhất giữa hai điểm, chế độ chỉ xem đường liên kết, ghi nhớ tối đa 5 cách xem trong phiên, độ rộng bảng công cụ. Các thuật toán chỉ chạy trên tập đã tải; đường liên kết không được mô tả là lan truyền hay nhân quả.
- Tab Phân tích trong Lab có số liệu mô tả, biến động counter khi API có ít nhất hai lần quan sát, câu hỏi AI dùng bản chốt đã duyệt và mở dẫn chứng về hội thoại. Không tự crawl hoặc gọi AI khi chọn điểm/lọc.
- Admin `/#admin/system-config` là trang Minia riêng. Hai nhóm graph/review chỉnh được, strict allowlist/validation, lưu nháp, xuất bản, rollback tạo revision mới và audit. Catalog bảy nhóm phân biệt NextOperation / Restart / Planned; không giả vờ mọi cấu hình có thể đổi nóng.

## Phân công và nguồn tham khảo

Gemini 3.8 Flash High nhận bốn lô UI 43 đầu việc và một lô Lab 12 đầu việc trong thư mục tạm chứa public frontend reference hoặc feature brief. Không gửi secrets, cookies hoặc corpus. Codex xây data/API/quyền/renderer/thuật toán, sửa lỗi cú pháp và tích hợp, kiểm thử. Biên nhận: [UI](../design/2026-11-08-gemini-ui-receipt.json), [Lab](../design/2026-11-08-gemini-data-lab-receipt.json).

GitNexus upstream pin `5b968a098c84b4b3d5e67e5c17fe26397216813c` chỉ dùng nghiên cứu tương tác; mã upstream PolyForm Noncommercial không được đưa vào runtime BrandTracker. Kiến trúc reader tham khảo [Twenty UI guidance](https://github.com/twentyhq/twenty/blob/main/packages/twenty-agent-skills/references/design/front-component-ui.md). Phân tách aspect/sentiment và người duyệt tham khảo [AnnoABSA LREC 2026](https://aclanthology.org/2026.lrec-1.634/) và [OASIS EMNLP 2026](https://aclanthology.org/2026.findings-emnlp.769/). Không dùng kết quả nghiên cứu để khẳng định độ chính xác tiếng Việt của sản phẩm.

## Kiểm thử và vận hành

`./scripts/dev.sh test`: **806 .NET/SQL, 25 JavaScript, 62 evaluation-tool tests đạt, không skip**. Release publish thành công. SQL có 14 ca mới: config4, review5, reviewed-AI5, bao gồm concurrent publish, stale context, rollback, private brand/snapshot, parent exclusion, cycle, source change, no excluded-text leakage, revoke giữa hai lần gọi, cache replay và context-only citation bị từ chối. Các lần gọi AI trong kiểm thử dùng fake provider.

Playwright đạt: reader search/highlight/paging/source/lazy statistics; generated views; workflow duyệt → preview → xác nhận → snapshot → exact AI request; WebGL depth/pause/reduced-motion/hidden/disposal/fallback; lab explorer/pins/path/filter/session view/AI routing; theme/mobile; Minia 93 trang và hồi quy bố cục. Lab có kiểm tra điểm chạm trên mobile không bị sidebar che. Thư viện Lab tùy chọn tải lỗi không làm hỏng đồ thị nguồn. Bộ kiểm thử 2D với 231 nút đo p95 khoảng 16,7ms trên môi trường QC; đây không phải cam kết hiệu năng 3D trên mọi thiết bị.

Đã build và cập nhật Docker local tại `http://localhost:5188`. Hai migration: `20261108042811_EvidencePolicyRevisions`, `20261108043344_FeedbackReviewSnapshots`. Trước cập nhật có backup SQL COPY_ONLY + COMPRESSION + CHECKSUM, RESTORE VERIFYONLY; bản sao giữ trong `.secrets/sql-backups/` không đưa lên Git. Đối chiếu trước/sau: **937 contents, 13 crawl runs, 8 grants, 0 analysis runs, 0 mentions**, giữ nguyên. Kiểm tra đọc trực tiếp: 8 bài, 4 tab reader, yêu cầu snapshot, WebGL3D, Admin 7 nhóm/2 nhóm editable, không lỗi JavaScript. Không reset volume, seed demo hoặc chạy provider/crawl trả phí để nghiệm thu.

Ảnh/receipt máy local nằm trong `artifacts/ui-check/{thread-detail,evidence-workspace,graph-3d,data-lab,evidence-live}` và không đưa vào Git.

## Giới hạn còn được giữ rõ ràng

Đồ thị là projection có giới hạn, không phải toàn bộ dữ liệu mọi mạng xã hội. Bộ lọc/trace chỉ biết tập đã tải; nhãn người duyệt trong graph hiện đến từ trang review đã tải, không giả là đã đánh giá toàn corpus. Ghim/cách xem chỉ tồn tại trong phiên và bị xóa khi dataset đổi. Trong AI, mỗi snapshot hiện chốt một bài; nghiên cứu nhiều bài theo luồng cũ vẫn giữ cơ chế riêng, chưa gắn nhãn “đã duyệt” cho toàn bộ hệ thống.

Đổi trọng số phân loại tự động, hiệu chuẩn tiếng Việt, source/provider hot reload, bảo mật session/secret, xuất bản qua AWS và các gate thương mại C02/C03/C05/C14 còn theo roadmap riêng. Không quảng cáo bot detection, sentiment confidence đã hiệu chuẩn, toàn quyền config nóng hoặc độ phủ mạng xã hội tuyệt đối. Admin không có quyền vượt quyền sở hữu nội dung riêng.

## Cách sử dụng

1. Phản hồi → mở một bài → Đồ thị bằng chứng → Phòng lab.
2. Explorer chọn điểm, xem lời gốc, ghim đối chiếu; trong Bộ lọc chọn loại dữ liệu, cảm xúc, số liệu và vùng lân cận.
3. Đặt điểm đầu/cuối để xem Chuỗi liên kết. Luôn đọc loại quan hệ và phạm vi dữ liệu.
4. Mở sàng lọc bài chứa bằng chứng → chọn thương hiệu → lưu đánh giá → chốt và xác nhận ngữ cảnh.
5. Dùng tab Phân tích ở hội thoại hoặc phòng lab để đặt câu hỏi trên bản chốt. Kết quả có dẫn chứng, phản chứng, đề xuất và giới hạn.
6. Admin mở Cấu hình dữ liệu & AI, lưu nháp/kiểm tra/xuất bản. Cấu hình áp dụng ở lần mở đồ thị hoặc tạo preview mới; bản chốt cũ giữ policy hash ban đầu.

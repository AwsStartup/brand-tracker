# Nhãn người duyệt đã lưu trên đồ thị theo thương hiệu

Baseline `30b3fdec4eefade08cfa339034efb220de0532dd`. Người dùng yêu cầu tiếp tục phòng lab. Lô này xử lý giới hạn đã nêu trong báo cáo trước: đồ thị chỉ có annotation từ các hàng vừa tải ở trang Sàng lọc. Đây là phần tiếp nối, không sửa kế hoạch gốc đã sinh.

## Kết quả

Mở đồ thị trực tiếp hoặc nhiều bài → chọn thương hiệu đang sở hữu → tải metadata nhãn đã lưu của đúng các comment trong đồ thị → tô màu/lọc trạng thái duyệt, quyết định, liên quan, cảm xúc, ý định và thẻ → ghim rồi mở sàng lọc giữ đúng thương hiệu. Nguồn đã đổi phải hiện nhãn cũ, không tính là đánh giá còn hiệu lực. Không đưa annotation của thương hiệu khác hoặc phần chưa có quyền vào kết quả.

## Contract và kiến trúc

- `POST /api/threads/{id}/review/labels`: `{brandId,contentIds}` với 1–160 ID khác nhau theo `FeedbackSelection.Normalize`; đọc metadata, không ghi/AI/quota. Thiếu/rỗng/trùng/sai kiểu/ID hết hạn/foreign/root →400 hoặc404; atomically reject toàn tập. Yêu cầu tài khoản, CSRF, workspace/brand owner, grant và stamp như review hiện tại; thêm đúng một allowlist route cho Member.
- Service dùng `Scope`, `Post`, `Comments`, `Annotations` hiện có. Trả từng ID/postId và `review: null` hoặc decision/relevance/sentiment/intent/aspect/tags/revision/stale/updatedUtc; không body/author/note. Tính stale từ observation hiện tại. Không migration hay đổi hợp đồng snapshot.
- Frontend chỉ tải comment nguyên gốc, chia nhóm bài/chunk160, tối đa4 request đồng thời; response phải echo brand và khớp ID/post trước khi áp dụng nguyên lô. Không dùng source text hoặc localStorage làm cache nhãn. Khi đổi brand/tải lại/lỗi, bỏ nhãn cũ trước, khóa bộ lọc cho tới khi thành công; response cũ và phiên actor cũ không được áp dụng.
- Picker có lựa chọn chưa chọn, không tự coi brand đầu tiên là chủ thể bài. Có thể khôi phục brand đã chọn ở trang review nếu vẫn sở hữu. Trạng thái loading/error/retry/no-brand rõ, counts chỉ trong tập comment đã tải.
- Nhãn người duyệt chỉ gắn Comment; Problem vẫn là diễn giải AI. Fresh Unknown, chưa duyệt và stale là ba trạng thái khác nhau. Filter thẻ không dùng annotation stale. Các bộ lọc người duyệt không coi nút AI là phản hồi được duyệt. Giữ câu cha/ngữ cảnh theo hợp đồng graph hiện hữu.
- Thêm lớp màu cảm xúc người duyệt tách riêng quy tắc/AI. Handoff pin gửi brandId tùy chọn, review không âm thầm fallback brand khác nếu brand được yêu cầu không còn sở hữu. AI trong Lab chỉ nhận snapshot cùng brand khi đang chọn brand trên graph.
- Gemini làm pure DOM view/CSS theo lô; Codex làm API, controller, dữ liệu, lifecycle, kiểm thử và tích hợp. Chỉ public UI references và brief, không gửi corpus/secrets.

## Lô triển khai và nghiệm thu

1. Commit kế hoạch. Test HTTP đỏ trên baseline vì endpoint chưa có. API/allowlist/service mới và SQL tests: exact rows, không trả text/note, stale sau source change, private brand và Admin không bypass, revoked/expired/foreign IDs, CSRF/anonymous/Member/method, không writes/quota.
2. Gemini12 task UI; controller tải nhãn từ SQL; graph filter/color/stale metadata; pin và snapshot giữ brand; JS tests cho trạng thái/ID mapping/fresh-stale/Unknown/hypothesis. Browser fixture có hơn50 annotation, multi-post, A→B request trễ, lỗi/retry/response scope sai, đổi actor/dispose, XSS, keyboard, dark/mobile, no accidental annotation/AI writes.
3. Full .NET/SQL + JS + evaluation; browser regression reader/review/pins/WebGL/Admin. Release publish; backup SQL; Docker API update; đọc smoke và so corpus trước/sau. Commit từng lô, kiểm tra graph/diff đầy đủ rồi push main.

## Giới hạn

Không ghi annotation trực tiếp từ graph, không tạo snapshot nhiều bài, không lưu pin lâu dài/cộng tác, không classifier/provider/crawler mới. Layer và counts chỉ phản ánh tập graph đã tải. Chính sách Admin hiện có giữ nguyên, không quảng cáo hot-config toàn hệ thống hoặc sentiment đã được hiệu chuẩn.

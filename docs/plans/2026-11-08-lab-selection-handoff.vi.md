# Phòng lab → tập phản hồi đã chọn → bản chốt AI

Baseline: `65f76b40dd3a3dcecfb108bce2bbd09e47274e0b`. Người dùng yêu cầu tiếp tục nâng cấp phòng lab. Đây là lô nối luồng còn thiếu sau đợt Data Lab; không thay đổi tài liệu kế hoạch đã sinh trước đó.

## Vấn đề và kết quả cần đạt

Ghim hiện chỉ để đối chiếu; nút mở sàng lọc quay về toàn bài. Preview hiện lấy mọi annotation Include/Relevant trong bài. Người dùng chưa có cách chốt đúng các phản hồi họ vừa chọn trên đồ thị; annotation cũ ngoài tập chọn có thể được thêm vào bản chốt toàn bài theo hành vi hiện tại.

Lô này thêm phạm vi chọn rõ ràng: ghim comment/anchor vấn đề → nhóm theo bài → mở đúng các phản hồi để đánh giá → xác nhận ngữ cảnh → chốt đúng những phản hồi được duyệt trong tập chọn. Không tự gán liên quan hoặc đưa vào chỉ vì ghim; không tự thêm các bình luận khác đã duyệt từ trước. Giữ luồng toàn bài khi người dùng chủ động chọn nó.

## Contract

- GET review/preview nhận query `contentId` lặp lại. Vắng query giữ hành vi cũ. Có query: 1–160 ID khác nhau, mỗi ID≤180; chỉ comment còn hiệu lực thuộc đúng bài/nguồn, đúng quyền workspace/brand. Rỗng, trùng hoặc vượt giới hạn bị từ chối; thiếu/foreign bị từ chối toàn tập, không bỏ qua rồi mở rộng.
- Read lọc và phân trang trong tập chọn, count cũng theo cùng scope; trả thêm tổng comment trong bài và ID scope. Nguồn gốc không bị sửa.
- Preview explicit chỉ nhận các anchors đã Include/Relevant và còn khớp revision; các phần khác chỉ giữ làm context khi được xác nhận. POST snapshot gửi `anchorIds` tùy chọn; server tính lại preview/hash với đúng scope. Không migration SQL hoặc đổi assembly/receipt keys.
- Frontend chuyển ID trong bộ nhớ, không đưa text/ID khách hàng vào localStorage, URL share hoặc Gemini. Tách nhóm bài, dedupe các Problem dùng cùng anchor. Root post/nhãn không trở thành comment anchor.
- Review banner thể hiện số đã chọn/đã tải/được đưa vào/còn chờ. Exclude được giữ ngoài anchors; NeedsReview chặn chốt tập chọn. “Mở toàn bộ bài” là thao tác tường minh và làm mất hiệu lực bản chốt cũ.
- Mỗi lần đổi scope/brand tăng version, chặn response cũ khôi phục scope cũ. Chốt/AI tiếp tục kiểm tra quyền/revision/expiry hiện hành. Không bypass quota/provider guard.

## Triển khai

1. Test HTTP chứng minh lỗi scope bị bỏ qua trên baseline; thêm API/validation/preview và SQL tests cho snapshot exact subset, invalid IDs, foreign/expired/revoked, context closure, legacy mode.
2. Gemini 3.8 Flash High làm banner scope (8 đầu việc, pure DOM); Codex xây chuyển selection, nối controller, guard bất đồng bộ và QC. Nút ghim không sửa annotation.
3. Kiểm thử browser pin → selected read → review → explicit preview/snapshot → AI; multi-post grouping, dedupe, reset, stale response, XSS, theme/mobile. Full SQL/JS/evaluation suite, Docker local, đọc kiểm tra kho crawl không đổi; commit từng lô và push main.

## Chưa mở rộng trong lô này

Lưu workspace view/pin lâu dài, tổng hợp snapshot nhiều bài và rollout AWS nằm ở roadmap riêng. Một bản chốt vẫn gắn một bài; phòng lab nhiều bài chia rõ từng nhóm. Không thêm crawler/provider mới hoặc khẳng định độ chính xác nhãn tự động.

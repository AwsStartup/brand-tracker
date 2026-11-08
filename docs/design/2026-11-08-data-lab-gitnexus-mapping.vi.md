# BrandTracker Data Lab — mở rộng kế hoạch hội thoại

Ngày: 2026-11-08. Kế thừa `2026-11-08-gitnexus-plan-conversation-evidence-control.md`; tài liệu kế hoạch gốc giữ nguyên. Người dùng bổ sung mục tiêu phòng lab qua ảnh và video 81,8 giây. Đây là các tương tác dữ liệu trong BrandTracker, không nhúng ứng dụng phân tích code.

## Khảo sát đã kiểm chứng

GitNexus upstream pin `5b968a098c84b4b3d5e67e5c17fe26397216813c` (2026-11-08). Đọc README, LICENSE, FileTreePanel, GraphCanvas, CodeReferencesPanel, RightPanel, ProcessesPanel và state graph. Video đối chiếu ở giây 12/40/70; ảnh bổ sung cho thấy Explorer/Filters, inspector nhiều tài liệu, đồ thị giữa và Nexus AI bên phải. GitNexus web dùng Sigma/Graphology, không phải engine 3D sẵn có. Giấy phép PolyForm Noncommercial; chỉ tham khảo tương tác, không đưa mã upstream vào sản phẩm thương mại. Bộ vẽ 3D BrandTracker dùng 3d-force-graph MIT tự lưu trữ.

Nguồn: [GitNexus](https://github.com/abhigyanpatwari/GitNexus), [FileTreePanel](https://github.com/abhigyanpatwari/GitNexus/blob/5b968a098c84b4b3d5e67e5c17fe26397216813c/gitnexus-web/src/components/FileTreePanel.tsx), [CodeReferencesPanel](https://github.com/abhigyanpatwari/GitNexus/blob/5b968a098c84b4b3d5e67e5c17fe26397216813c/gitnexus-web/src/components/CodeReferencesPanel.tsx), [ProcessesPanel](https://github.com/abhigyanpatwari/GitNexus/blob/5b968a098c84b4b3d5e67e5c17fe26397216813c/gitnexus-web/src/components/ProcessesPanel.tsx), [license](https://github.com/abhigyanpatwari/GitNexus/blob/5b968a098c84b4b3d5e67e5c17fe26397216813c/LICENSE).

## Ánh xạ chức năng và thứ tự triển khai

| GitNexus | BrandTracker | Giao nhận |
|---|---|---|
| Repo / folder / file explorer | Nguồn → bài viết → bình luận → reply, cây nguồn có nhánh thiếu cha | Lab-01 |
| Symbol inspector / references | Lời gốc, nguồn, cảm xúc theo từng xuất xứ, tương tác, ngữ cảnh, bảng ghim tối đa 8 nội dung | Lab-01 |
| Node/edge filters | Loại dữ liệu, loại quan hệ, khoảng ngày đăng, số liệu nguồn được chọn, nhãn người duyệt tách quy tắc/AI | Lab-01 |
| Focus depth All/1/2/3/5 | Vùng liên kết có hướng vào/ra/cả hai; chỉ tập đã tải | Lab-01 |
| Process explorer / flow | Đường liên kết ngắn nhất giữa hai điểm, cây reply và liên kết bằng chứng; không gọi đó là lan truyền hoặc nhân quả | Lab-01 |
| AI panel with citations | Đặt câu hỏi từ bản chốt bằng chứng đã duyệt; mở trích dẫn về hội thoại | P05 + Lab-02 |
| Multiple references | Ghim/so sánh nguyên văn, metadata và số liệu thiếu hiển thị “chưa có” | Lab-01 |
| Layout / animation / camera | 2D/3D, mạng lực/vòng tròn, pause, reduced motion, orbit, fit, focus, full screen | P04 hoàn tất; Lab-01 mở rộng |
| Query / search | Tìm theo nội dung, loại, nguồn và facet; truy vết đồ thị, không mở SQL/Cypher tùy ý cho khách hàng | Lab-01 |
| Status / readiness | Đã tải/khớp/ngữ cảnh/giới hạn/nguồn nhãn; AI chưa cấu hình thể hiện trung thực | Lab-01/02 |
| Settings | Admin phiên bản chính sách; lựa chọn cá nhân trong phiên hiện tại, không ghi corpus vào localStorage | P01 + Lab-01 |
| Semantic clusters / impact | Nhóm nhãn và vùng liên quan có giải thích; số nối không phải người đồng ý hay độ chính xác | Lab-01 |
| Reindex / multi-repo | Tải lại projection đã cấp quyền / chọn nhiều bài hiện có; không tự crawl hàng loạt từ nút camera | Lab-01 |

## Luồng người dùng

Mở bài hoặc chọn nhiều bài → mở Lab → Explorer chọn bình luận → xem nguồn và cây reply → ghim đối chiếu → lọc quan hệ/cảm xúc/thời gian/tương tác → chọn điểm đầu/cuối để truy vết → chọn bằng chứng → sang Sàng lọc đúng thương hiệu → xác nhận phần ngữ cảnh → chốt → AI tổng hợp và kiểm chứng → mở trích dẫn về nguồn. Chọn điểm hoặc chạy thuật toán đồ thị không tiêu lượt AI. Các kết luận của AI giữ trạng thái cần kiểm chứng.

## Ranh giới dữ liệu

Chỉ projection API đã kiểm tra quyền workspace hiện tại. Không suy số view từ like; missing là unknown, không zero. Thời gian là ngày đăng thực; “chưa có ngày” được lọc riêng. Path không tìm thấy chỉ nói trong tập đã tải. Không tạo tác giả giả, causal links, bot labels hoặc xác suất tin cậy. Ghim trong bộ nhớ, xóa khi dataset đổi; metadata và số liệu nguồn khác nhau giữ tên trường. Nhãn nguồn/quy tắc/người duyệt/AI không trộn. Ngữ cảnh giữ lại được đếm riêng, không bypass lọc chính. Giao diện AI chỉ sử dụng bản chốt server đã kiểm chứng trước retrieval/catalog/quota. Admin không vượt quyền dữ liệu riêng của người dùng.

## QC và triển khai

Gemini nhận thêm lô 12 đầu việc cho vỏ Lab; Codex xây thuật toán, controller và QC. Tests: BFS có chu kỳ/hướng/thiếu điểm, giới hạn hop; số liệu 0/unknown và loại metric; filter ngày; tree missing/cycle; pinned maximum8; safe text/XSS; keyboard; mobile/dark; WebGL/2D fallback; exact source-only provider spy; stale snapshot/quota; SQL full0skip. Triển khai bản local sau backup COPY_ONLY và xác nhận corpus trước/sau không thay đổi. Commit theo lô và push sau kiểm thử.

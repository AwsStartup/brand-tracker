# Phòng lab đồ thị nâng cao — bản đầu

Ngày nghiệm thu 08/11/2026, baseline `3841b0978ab2ce8627acc0846e3fe8b225b7cbaa`. Kế hoạch xác định bản đầu và roadmap docking/timeline riêng. [Kế hoạch đầy đủ](../plans/2026-11-08-gitnexus-plan-premium-graph-lab.md).

## Khảo sát và quyết định

GitNexus tại pin `a3eb34b27c99fa21a3448691e0d93eb3d4325852` cung cấp tương tác focus nút, chọn điểm đồng bộ inspector, vùng highlight, nhiều bố cục và pause. Panel tham chiếu hỗ trợ đối chiếu nhiều mục. BrandTracker áp dụng các nguyên tắc điều hướng này vào bài viết, comment/reply và dẫn chứng theo thương hiệu. Renderer sử dụng thư viện MIT tự lưu trữ của project, mã workbench và adapter do dự án triển khai. [GraphCanvas](https://github.com/abhigyanpatwari/GitNexus/blob/a3eb34b27c99fa21a3448691e0d93eb3d4325852/gitnexus-web/src/components/GraphCanvas.tsx). [References panel](https://github.com/abhigyanpatwari/GitNexus/blob/main/gitnexus-web/src/components/CodeReferencesPanel.tsx). [Upstream license](https://github.com/abhigyanpatwari/GitNexus/blob/a3eb34b27c99fa21a3448691e0d93eb3d4325852/LICENSE).

Bản đầu tập trung vào tìm điểm và chuyển động. Điểm khó trong code cũ là thao tác đổi màu cũng nạp lại `graphData`, tạo object nút mới và warmup lại mô phỏng. Kiểm thử WebGL đối chứng thất bại tại yêu cầu giữ identity của nút trước khi sửa.

## Chức năng đã triển khai

- Thanh điều tra có tìm điểm theo lời trích, tác giả hoặc loại nút. Kết quả giới hạn tám dòng và ghi số kết quả trong tập đang hiển thị. Phím `/` đưa focus vào tìm kiếm, phím lên/xuống và Enter chọn điểm. Escape đóng danh sách và đưa focus về ô tìm.
- Chọn kết quả đồng bộ inspector và camera. Danh sách đóng sau khi chọn. Lịch sử trước/sau giữ tối đa40 ID trong phiên, kiểm tra ID còn hiển thị và thay nhánh phía trước khi người dùng chọn điểm mới.
- Các lệnh định vị điểm đang chọn và vừa khung nằm cạnh thông tin điểm hiện hành. Trạng thái chuyển động và chế độ2D/3D được cập nhật từ renderer.
- Trong3D, điểm chọn và lân cận trực tiếp giữ màu nhận diện, đường liên quan được nhấn mạnh. Nhãn projection DOM tối đa8, ưu tiên điểm chọn, lân cận và các điểm quan trọng. Nhãn dùng textContent, được tránh chồng và ẩn khi ngoài vùng nhìn.
- Đổi presentation cùng topology giữ object, tọa độ và velocity. Khi lọc thay topology, các nút còn lại dùng cache vị trí của graph đang mở. Bản tạm dừng giữ trạng thái pause qua các thay đổi này.
- Camera chuyển trong360ms khi bật chuyển động. Chế độ giảm chuyển động dùng định vị tức thời và hủy camera tween đang chạy. Định vị điểm giữ bố cục tại thời điểm chọn để camera có mục tiêu ổn định. Nút sắp xếp lại chạy tiếp mô phỏng. Pointer tương tác hủy đường camera cũ. Route/tab ẩn dừng scene, dispose dọn cache, observer, listener và tài nguyên WebGL.
- Giao diện dùng semantic tokens, native focus và điểm chạm44px trên thiết bị coarse pointer. Bố cục điện thoại đặt inspector dưới toolbar bằng chiều cao đo thực, xử lý quy tắc cũ neo panel ở đáy.

## Cách sử dụng

1. Mở đồ thị từ Phản hồi hoặc tập nhiều bài.
2. Gõ `/`, nhập tên tác giả, từ trong phản hồi hoặc loại điểm. Chọn một kết quả bằng chuột hoặc bàn phím.
3. Dùng **Điểm trước**, **Điểm sau**, **Định vị điểm đang chọn** và **Vừa khung đồ thị** để đọc chuỗi bằng chứng.
4. Chọn3D trong Không gian đồ thị để xem nhãn và lân cận. Dùng Tạm dừng, Giảm chuyển động hoặc Theo hệ thống theo nhu cầu.
5. Tiếp tục dùng bộ lọc thương hiệu, ghim, sàng lọc và bản chốt AI qua luồng đã nghiệm thu trước đó.

## Phân công và kiểm thử

Gemini **3.8 Flash High**, effort high, hoàn thành **W01–W12** cho view và CSS của workbench. Codex triển khai controller, renderer, tích hợp và QC. Các sửa sau QC gồm scope CSS, ánh xạ token light/dark, đóng kết quả bằng delegated click/Escape, vị trí panel mobile và giới hạn cập nhật DOM khi trạng thái renderer giữ nguyên. Brief gửi Gemini chỉ có đặc tả giao diện. [Biên nhận mã sinh và hash nghiệm thu](../design/2026-11-08-gemini-premium-lab-receipt.json).

`./scripts/dev.sh test` đạt **815 .NET/SQL,34 JavaScript,62 evaluation-tool tests**, không skip. Release publish đạt. Hai browser suites mới kiểm tra entrypoint workbench và WebGL thực. Probe camera lúc force còn chạy ghi nhận điểm lệch242px theo trục dọc trên canvas700px trước sửa. Ca kiểm thử mới yêu cầu điểm về tâm trong8px và nút sắp xếp lại khởi động mô phỏng. Có các ca giữ scene khi presentation-only update, pause qua thay topology, nhãn an toàn/giới hạn, ba nút trong vùng chọn trực tiếp, reduced camera, hidden route và dispose.

QC phát hiện offset tương đối làm canvas vượt đáy main220px trên viewport1600px. Workbench và toolbar được đưa vào flex flow, canvas nhận chiều cao còn lại. Kiểm thử đối chứng thất bại trước sửa, sau sửa yêu cầu canvas nằm dưới toolbar và trong main ở1600/1280/390px.

Browser kiểm tra tìm kiếm, phím tắt khi đang nhập, lịch sử trước/sau, bộ lọc thay tập hiển thị, safe text, bounds toolbar/inspector, theme và viewport390/1600px. Hồi quy đạt cho3D cũ và fallback2D, Lab, nhãn theo thương hiệu, exact selected review/snapshot/AI, sàng lọc toàn bài, reader/highlight/paging/source và93 trang Minia. Provider trong fixture là mô phỏng.

Hồi quy mở rộng phát hiện lỗi cũ khi dọn nhãn ở node thiếu mã bài cha. Guard xác nhận có row trước khi đọc review, có ca đối chứng tái hiện lỗi và test chuyển/thay đồ thị. Chip bộ lọc đọc cả native label để hiển thị tên thương hiệu. Ca viewport cũ dùng ngưỡng chiều cao cố định được đổi sang đo phần diện tích còn lại dưới thanh điều tra và yêu cầu vùng vẽ chiếm ít nhất40% chiều cao main. Panel chi tiết trên mobile chiếm60% phần chiều cao còn lại sau thanh điều tra và toolbar, dành chỗ cho đồ thị và các nút camera. Đây là phần sửa tương thích phát sinh trong QC.

Probe mobile touch đo nút/input nhỏ nhất44px, không tràn component. Chữ trạng thái trên panel có tương phản **5,38:1 light /5,77:1 dark** từ computed styles. Ảnh local ở `artifacts/ui-check/premium-lab/` và `artifacts/ui-check/evidence-live/`.

## Vận hành

Đã build và cập nhật Docker API tại `http://localhost:5188`. Trước cập nhật có SQL backup COPY_ONLY + COMPRESSION + CHECKSUM và RESTORE VERIFYONLY. Các assets đang phục vụ khớp hash source.

Smoke đọc trực tiếp kiểm tra tìm điểm, lựa chọn và định vị camera, nhãn3D, metadata brand từ SQL, ghim một comment rồi mở đúng hàng sàng lọc. Lần kiểm tra có5 kết quả tìm kiếm,7 nhãn projection,8 bài,4 tab hội thoại và7 nhóm Admin. Trang chạy không phát sinh lỗi JavaScript.

Đối chiếu corpus trước/sau có **937 contents,13 crawl runs,8 grants,0 analysis runs,0 mentions**. Mọi thao tác điều hướng chạy trên projection đã được cấp quyền. Kiểm thử ghi nghiệp vụ dùng database test riêng và fixture.

Impact/gate dùng index hiện hành và runner identity schema4. Renderer có mức CRITICAL,3 caller trực tiếp và10 luồng. Kết quả phân giải `create` còn các cạnh cùng tên trong nhiều module, được đối chiếu với adapter và browser tests. Code được commit theo kế hoạch, renderer, workbench và kiểm thử/QC. Gate chỉ chấp nhận kết quả đầy đủ, không partial/truncated.

## Roadmap tiếp theo

Docking Explorer–inspector–AI có kéo giãn, đối chiếu nhiều thẻ nguồn, lịch sử điều tra lưu server và timeline theo snapshot quan sát là các lô tiếp theo trong kế hoạch. Một bản chốt AI hiện gắn một bài. Search, vùng liên kết và thống kê của bản đầu bao phủ dữ liệu đang hiển thị.

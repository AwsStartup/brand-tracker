# Thu thập theo hồ sơ brand và giao diện điều tra kết quả

Ngày 08/11/2026. Baseline `1203bc8bdd3396be5b870033789c937c2572c84f`. Đây là lô triển khai luồng Thu thập mới và Kết quả thu thập theo kế hoạch social collection, sử dụng các endpoint snapshot nhận diện hiện có.

## Chức năng

Người dùng đăng nhập chọn brand thuộc tài khoản, tải hồ sơ đã lưu và duyệt, rồi chọn một truy vấn từ bản xem trước của server. Client gửi brandId/profileRevision/queryIndex. Backend chụp snapshot theo hợp đồng đã có. Truy vấn cùng chỉ số được dùng cho các nguồn đã chọn. Hồ sơ Draft hoặc thiếu ngữ cảnh chặn submit và có hướng dẫn sửa. Khi nhập tên thủ công, form dùng scope Focus hiện hữu.

Selector có generation và actor guards. Đổi brand khi request đang tải sẽ giữ lựa chọn mới. Đổi tài khoản dọn lựa chọn và kết quả đang mở. Poll kiểm tra actor và view generation trước khi đưa dữ liệu lên giao diện. Khi server từ chối do revision thay đổi, user tải lại hồ sơ để chọn phiên bản mới.

Kết quả có số nguồn/kết quả/bài đã tải/bài bằng chứng, trạng thái từng nguồn, tìm trong dữ liệu đã tải và lọc nền tảng. Chữ nguồn dùng textContent. Link ra ngoài có kiểm tra HTTPS, social hostname, userinfo và port. Người dùng mở bài và ngữ cảnh comment qua entrypoint hội thoại hiện có. Tìm kiếm trong kết quả chạy trên projection đã tải.

Native search giữ Rank là thứ tự trong tập được backend chấp nhận. NativePosition, ObservationBatch, PositionScope và ObservationMethod ghi vị trí trong lô quan sát. Có scope visible-organic-links và native-response-items. DOM snapshot và native response là hai cách quan sát riêng. Với TikTok có response hợp lệ, thứ tự từ response được dùng làm stream chính, sort theo batch quan sát trước khi chống trùng. Lịch sử cũ thiếu metadata được ghi chưa rõ.

ContextMode mô tả context ẩn danh hoặc có storage state đã lưu. Locale chỉ nhận vi-VN trong adapter hiện hành. Những trường này mô tả ngữ cảnh quan sát, không xác minh quyền public của từng bài. Luồng ràng buộc phiên theo owner/workspace thuộc lô tiếp theo trong báo cáo native search.

## Thiết kế và phân công

Giao diện dùng bố cục tiện ích theo Twenty, thanh cấu hình theo nhóm, trạng thái dạng chữ và badge, bảng nguồn và panel phạm vi. Màu dùng enterprise semantic tokens sáng/tối. Mobile sắp thành một cột và dùng vùng chạm 44px. Khung legacy được làm phẳng riêng ở route collect. Phần Phân tích tiếp tục dùng form chung với vị trí và hợp đồng cũ. Tổng quan tính trạng thái từ hồ sơ đang tải/bị chặn, tên brand, câu hỏi và nguồn được chọn. Hồ sơ Draft không hiện Sẵn sàng. Kết quả giữ bộ lọc và ô tìm kiếm khi polling. Nội dung cùng revision không bị dựng lại. Animation tiến độ có reduced-motion và chỉ hiện khi run đang chờ/chạy.

Gemini3.8FlashHigh effort high triển khai C01–C10 cho view và CSS. Codex triển khai controller, server/browser metadata, tích hợp và QC. Brief gửi Gemini gồm đặc tả UI và tokens. [Biên nhận và hash](../design/2026-11-08-gemini-collection-workspace-receipt.json).

QC sửa cancel thiếu run ID, state casing khiến animation không khớp, nhãn hạng dễ gây hiểu sai, nguồn rỗng dùng trạng thái riêng, nền footer bị ảnh hưởng style toàn cục, kích thước mobile và lifecycle polling. Code nguồn upstream Twenty được dùng làm tham khảo hướng thiết kế. Component được viết riêng cho BrandTracker. [Twenty](https://github.com/twentyhq/twenty).

## Kiểm thử

Full suite đạt 819 .NET/SQL, 37 JavaScript và 62 evaluation tests, không skip. Bộ mới có3 JavaScript provenance cases, 4 .NET cases và browser workflow cho hồ sơ Approved/Draft, đổi brand, đổi actor, snapshot payload, manual scope, retry request key, cancel, filter/search, vị trí quan sát, HTML-shaped source text và viewport390px.

Hai fixture native search kiểm tra canonical URL, card organic, source metadata, session expiry và partial results. Browser hồi quy đạt native-three UI, live research, cùng navigation42 tổ hợp responsive/theme. Các browser fixtures dùng Chromium đã cài. Provider/CAPTCHA/AI trong các ca này là mô phỏng.

Các lô tiếp theo gồm governor/cooldown lưu bền, proxy profile được cấp quyền, chế độ Public/AuthorizedAccount có binding theo workspace và benchmark live Facebook/TikTok/YouTube. Việc chốt chất lượng matcher cần corpus AWS/FPT Software/FPT University đã gán nhãn.

## Kiểm tra bản Docker và bảo toàn dữ liệu

Đã build lại image API, chạy migration service và xác nhận `/health/ready` trả 200. Trước khi cập nhật đã tạo SQL COPY_ONLY backup có checksum và xác minh khả năng đọc lại. Không đổi schema SQL trong lô này.

Smoke trực tiếp trên ứng dụng xác nhận tải được một brand thuộc tài khoản và giải thích đúng hồ sơ Draft. Chưa có hồ sơ Approved trong dữ liệu hiện tại, nên nhánh Approved được kiểm chứng bằng browser fixture và bộ kiểm thử backend. Không chạy tìm kiếm live hoặc gọi AI tính phí trong smoke.

Kiểm tra mobile thật ban đầu phát hiện hai select hồ sơ chỉ cao 34px. Đã sửa thành ít nhất 44px và bổ sung assertion hồi quy. Một kiểm thử khác chứng minh lỗi tổng quan báo Sẵn sàng trước khi nhập tên brand, sau đó đạt khi thêm trạng thái thiết lập. Desktop và mobile 390px không tràn ngang, dark mode và reduced-motion được kiểm tra lại.

Hồi quy đọc corpus thật đạt 8 hội thoại, 4 tab chi tiết hội thoại, lớp nhãn đã lưu, tìm điểm và ghim phản hồi trong Lab 3D, cùng 7 nhóm cấu hình Admin. Không có lỗi JavaScript ở hai smoke trực tiếp. Số bản ghi trước/sau giữ nguyên 937 Contents, 13 CrawlRuns, 8 WorkspaceContentGrants, 0 AnalysisRuns và 0 ProblemMentions.

GitNexus đánh dấu rủi ro cao/rất cao cho tên `mount`, `choose`, `refresh` và `update` dùng ở nhiều module. Đã kiểm tra toàn bộ nơi gọi trực tiếp được báo và đối chiếu đối tượng thực tế. `CollectionIdentity.mount` chỉ được gọi từ live-research, `composer.update` cập nhật view mới. Các mount/update của Graph, Reader, Review và Admin thuộc đối tượng khác. Bộ hồi quy điều hướng, hội thoại, graph và Admin được chạy để kiểm tra giao điểm thực tế. Các gate commit không có partial/truncated.

## Phần kế hoạch đã triển khai

Lô này thực hiện một phần R1 về khả năng quan sát native search, kết nối UI với preview/snapshot nhận diện đang có và giữ tương thích lịch sử. R4 mới có lựa chọn một query đã duyệt theo index dùng chung cho từng nguồn. Chưa mở rộng nhiều query mỗi nguồn hoặc tự động duyệt matcher. R2–R6 cùng các phần R1/R4 còn lại tiếp tục là công việc chưa hoàn tất.

Bước tiếp theo theo thứ tự là governor/cooldown dùng chung và lưu bền, ràng buộc chế độ truy cập và phiên theo workspace, mở rộng query có giới hạn, rồi benchmark corpus có nhãn cho AWS, FPT Software và FPT University trước khi tăng tải nguồn.

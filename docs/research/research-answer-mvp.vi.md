# Luồng tổng hợp nghiên cứu — truy xuất kết hợp và tổng hợp có dẫn chứng

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày: 07/10/2026. Đây là một lát cắt chạy xuyên suốt giao diện → API → SQL → AI; chưa hoàn tất toàn bộ [đặc tả sản phẩm](../product/brandtracker-research-product-spec.vi.md).

## Người dùng sử dụng như thế nào

1. Vào **Khám phá**, chọn **Ý tưởng startup** hoặc **Phản hồi doanh nghiệp**.
2. Nhập câu hỏi và lĩnh vực / nhóm người dùng / doanh nghiệp cụ thể. Có câu hỏi mẫu; các câu quá rộng đã nhận diện được sẽ được yêu cầu chọn hướng trước khi gọi AI. Với FPT, cần chỉ rõ dịch vụ để không trộn các đơn vị.
3. Chọn nguồn hoặc thời gian nếu cần. Khoảng thời gian lọc **ngày đăng bài gốc**, không phải ngày thu thập hay ngày từng bình luận. Năm xuất hiện trong câu hỏi không tự trở thành bộ lọc ngày.
4. Xem tổng quan và các phát hiện: **bằng chứng**, **suy luận**, **cần kiểm chứng**, **bước tiếp theo**. Mở trích dẫn hoặc ý kiến trái chiều để đọc đúng hội thoại gốc.
5. Nếu thiếu dữ liệu, thu hẹp câu hỏi; quản trị viên có thể đi tới Nguồn dữ liệu để bổ sung bài viết. Màn hình này chưa tự tạo lịch thu thập hay job nghiên cứu sâu.

Kho demo/fixture và legacy không tham gia kết quả nghiên cứu mới. Cần có hội thoại thật từ Reddit, Reddit archive, Hacker News hoặc YouTube còn hiệu lực. Cấu hình AI dùng lại `Intelligence:Extraction` hiện có. Không cần chạy phân tích bình luận cũ trước.

## Luồng đang chạy

| Bước | Hành vi thực tế |
|---|---|
| Kiểm tra phạm vi | `POST /api/research/plan`, xử lý cục bộ, không gọi AI, không trừ lượt. Nhận diện câu rộng hiện dùng quy tắc, chưa là bộ lập kế hoạch ngữ nghĩa. |
| Tạo danh sách ứng viên | Tìm trong title/body của bài và bình luận còn hiệu lực trên toàn phạm vi. Xếp tối đa 120 bài theo số từ hữu ích khớp; kết hợp vector của mention đã phân tích cùng không gian model. Gộp hạng ở cấp bài bằng RRF, lấy tối đa 20 bài và bổ sung bài mới đến 24 bài ứng viên. |
| Chọn theo nghĩa | AI đọc danh sách ứng viên và chọn tối đa 4 bài liên quan. Mỗi ứng viên có tiêu đề, đoạn nội dung và tối đa 4 bình luận xem trước, ưu tiên bình luận giúp truy xuất bài. Không có bài phù hợp thì dừng, không ép ra ý tưởng. |
| Lấy mẫu có ngữ cảnh | Mỗi bài: ưu tiên tối đa 6 bình luận truy xuất được (vector/nội dung), rồi 8 bình luận điểm cao + 6 mới + 6 cũ; loại trùng, giới hạn 24 bình luận chính và lấy thêm cha trực tiếp. Luân phiên giữa các bài để chia ngân sách nội dung. |
| Tổng hợp | AI kết nối các quan sát nhỏ thành tối đa 4 phát hiện; phân biệt phát biểu của tác giả, suy luận, giả thuyết và ý kiến trái chiều. |
| Kiểm tra | Server kiểm trích dẫn là chuỗi nguyên văn trong nguồn; một lượt AI khác đối chiếu phát hiện với câu hỏi và nguồn gốc, loại kết luận không đạt. Đây không phải xác nhận của người đánh giá. |
| Công bố | Trả tổng quan, dẫn chứng, phạm vi đã đọc, phần thiếu dữ liệu và usage. Không dùng phần trăm tương tác làm tỷ lệ thị trường hay điểm chắc chắn. |

Giới hạn đầu vào phần tổng hợp: tổng cộng 26.000 ký tự đoạn trích, mỗi trường của bài tối đa 900 ký tự, bình luận tối đa 650, cha bổ sung tối đa 350; dữ liệu JSON gửi model có chặn 110.000 ký tự. Nhiều bài/bình luận dài sẽ bị cắt. Giao diện báo số bài được khảo sát/chọn, số bình luận đã đọc và phần bao phủ còn thiếu; không gọi đây là phân tích toàn bộ dữ liệu.

Đoạn trích được lấy quanh từ liên quan khi có thể, giữ nguyên chuỗi gốc để kiểm tra quote; không luôn cắt ở đầu bình luận. Bình luận ít tương tác ở giữa một bài cũ có thể được tìm và đưa thẳng vào mẫu tổng hợp.

Tìm vector chỉ dùng mention thuộc lần phân tích mới nhất, nguồn còn hiệu lực, cùng không gian embedding; kiểm lại hash toàn hội thoại trước khi sử dụng. Lượt nhanh hỗ trợ tối đa 10.000 vector đủ điều kiện, lấy 200 kết quả và xét tối đa 48 bài để kiểm độ mới; bỏ qua hội thoại vượt 5.001 nội dung trong bước vector. Nếu thiếu vector, quá giới hạn hoặc embedding lỗi, tiếp tục từ nội dung gốc và báo lý do. Không tự gọi AI nhúng toàn bộ bình luận. SQL tìm từ hiện dùng mẫu LIKE tham số hóa, bỏ từ chức năng phổ biến, so khớp không phân biệt hoa/dấu và tránh khớp `it` bên trong `bit`/`wait`; cần đo hiệu năng và cân nhắc full-text khi kho lớn. Model vẫn chịu trách nhiệm chọn liên quan về nghĩa và kiểm tra kết luận.

## Hạn mức, lỗi và hiệu lực bằng chứng

- Mỗi lượt mới giữ chỗ **1 lượt tìm kiếm** theo gói hiện có. Quản trị viên được miễn hạn mức gói; mỗi lượt vẫn bị chặn tối đa **3 lần gọi tổng hợp/kiểm tra** và **1 yêu cầu embedding truy vấn** nếu có vector để tìm. Embedding có thể lấy từ cache 10 phút; counter ghi số yêu cầu, không khẳng định số lần provider thực sự tính tiền. Token embedding chưa nằm trong usage tổng hợp. Chưa có ví token hoặc giới hạn tiền AI theo tháng riêng.
- Nếu kho trống hoặc chỉ cần làm rõ phạm vi: không gọi AI, không trừ lượt. Nếu đã gọi AI để khảo sát nhưng không thấy bài liên quan: có sử dụng lượt. Lượt bị lỗi được hoàn hạn mức người dùng, dù provider có thể đã phát sinh chi phí.
- Cùng `requestKey` và cùng người dùng/phạm vi chỉ chạy một lần. Nhấn lại hoặc tải lại trang dùng receipt đã lưu; sessionStorage giữ mã yêu cầu. Lượt mới phải dùng mã mới. Không chia sẻ receipt giữa người dùng.
- Chặn một lượt đang chạy trên mỗi chủ sở hữu và tối đa 10 lượt mới trong 10 phút. Hạn mức dùng chung khóa SQL với tìm kiếm cũ để tránh vượt quota khi chạy đồng thời.
- Lưu kết quả tối đa 10 phút và không quá hạn của bất kỳ nguồn phụ thuộc nào. Khi nguồn thay đổi, bị ẩn hoặc hết hạn, kết quả mất hiệu lực; không phát lại dẫn chứng cũ. Lượt đang chạy bị hủy sẽ hoàn phần giữ chỗ. Job bảo trì dọn kết quả hết hạn và hoàn lượt treo. Khi người dùng gửi lại yêu cầu, server cũng tự thu hồi lượt treo đã hết hạn trước khi kiểm hạn mức, kể cả khi job bảo trì tắt. Phát hành kết quả không gọi AI và hoàn lượt được lưu cùng giao dịch; trạng thái lỗi và hoàn lượt cũng được lưu cùng giao dịch.
- Đăng nhập, quyền thành viên/quản trị và CSRF áp dụng cho API mới. Việc chọn nguồn vẫn dùng kho công khai chung; chưa có tenant dữ liệu riêng.

Migration: `20261007113704_ResearchAnswers` thêm bảng receipt `ResearchAnswerRuns`, chỉ mục riêng người dùng/mã yêu cầu và chỉ mục hết hạn; `20261007122014_ResearchRetrievalBudget` thêm counter `EmbeddingRequests`. Áp dụng theo cơ chế migration của ứng dụng hiện tại. Pipeline/hash đã đổi phiên bản để không phát lại câu trả lời của luồng truy xuất cũ dưới cấu hình mới.

Bản local đã áp dụng migration mới và khởi động lại trên cổng 5188; readiness trả 200, API nghiên cứu trả 401 khi chưa đăng nhập.

## Kiểm chứng

- Build .NET thành công, không có warning. Sau đợt sửa lỗi, **201 tests .NET/SQL đạt, 0 bỏ qua** trong lần chạy toàn bộ; một kiểm thử bổ sung về hoàn lượt nguyên tử được chạy riêng sau đó. Bộ Playwright nghiên cứu đã chạy lại và đạt, gồm tình huống trình duyệt chặn lưu trữ phiên. **12 tests JavaScript** và các bộ Playwright hội thoại, chuyển động đồ thị, studio đã đạt trong lần triển khai trước; đợt này không sửa các luồng đó.
- Bảy kiểm thử hồi quy mới đều thất bại trước khi sửa và đạt sau sửa: query không dấu, Unicode dấu tổ hợp, gửi lại lượt treo, tạo lượt mới khi quota bị lượt treo giữ chỗ, bình luận sai nguồn, liên kết cha khác bài, và bình luận chính bị cắt theo budget ngữ cảnh cha.
- Kiểm thử truy xuất: tìm bài cũ ngoài 24 bài gần nhất qua bình luận ít điểm; vector đưa bài không chứa từ khóa vào ứng viên; nguồn/ngày/cộng đồng; hash nguồn bị sửa; embedding lỗi; phát lại không gọi embedding lần hai; bình luận tìm được thực sự đi tới synthesis và citation lưu trong receipt.
- Kiểm thử SQL: tổng hợp nhiều bài, ý kiến trái chiều, đối chiếu quote, bác kết luận sai, hết hạn/xóa/sửa bằng chứng, hoàn lượt khi lỗi/tiến trình bị ngắt, hạn mức, cô lập chủ sở hữu, yêu cầu trùng đang chạy.
- Kiểm thử HTTP: phiên đăng nhập, CSRF, quyền thành viên, hướng dẫn phạm vi miễn phí, kho trống không gọi AI.
- Kiểm thử hợp đồng provider OpenAI/Gemini bằng HTTP giả lập; **chưa đánh giá chất lượng câu trả lời trên model trả phí và corpus thật trong đợt triển khai này**.
- Playwright: hai mục tiêu, gợi ý phạm vi, mở dẫn chứng gốc, chống chèn HTML trong đầu ra model, phát lại sau refresh, lỗi/kho trống, khóa bộ lọc trong lúc chạy, sáng/tối và kích thước 390/768/1440.
- Kiểm thử hồi quy hội thoại: nhóm theo bài, tải 50 bình luận, phân nhánh, mở đầu trang, theme chung; kiểm thử đồ thị: chuyển động, pause/resume, chọn node, đổi layout và di động.

Các file kiểm thử mới: `ResearchAnswerTests.cs`, `ResearchAnswerApiTests.cs`, `ResearchProviderTests.cs`, `ResearchRetrievalTests.cs`, `ResearchRegressionTests.cs`, `tests/research-answer-ui.cjs`. Kết quả SQL test ghi tại `artifacts/research-tests`; ảnh giao diện mô phỏng tại `artifacts/ui-check/research`.

## Sửa lỗi bổ sung ngày 07/10/2026

- **Lượt hết hạn vẫn báo đang chạy / hết quota:** thu hồi và hoàn lượt dưới cùng khóa hạn mức; commit việc phục hồi trước khi trả 409 cho request cũ. Không chạy AI lại tự động; người dùng chủ động tạo lượt mới.
- **Tìm không dấu nhưng trích dẫn lấy đầu bình luận:** khớp qua bản chuẩn hóa dấu, ánh xạ vị trí về chuỗi gốc để bảo toàn nguyên văn, kể cả Unicode dấu tổ hợp.
- **Bước lấy mẫu đưa lại bình luận sai nguồn:** kiểm tra source ở cả danh sách xem trước, bình luận chính và nguồn ngữ cảnh.
- **Reply nối sang bài khác:** loại liên kết cha không cùng bài/nguồn, kể cả khi bài kia cũng có trong mẫu; báo thiếu ngữ cảnh thay vì trình bày như một nhánh hợp lệ.
- **Bình luận chính đã xuất hiện làm cha bị cắt quá ngắn:** giữ mức 650 ký tự dành cho bình luận chính thay vì 350 của ngữ cảnh phụ.
- **Khoảng trống giữa lưu trạng thái và hoàn lượt:** hai thay đổi ghi trong cùng giao dịch SQL, tránh receipt hoàn tất nhưng hạn mức chưa hoàn khi tiến trình dừng.
- **Nút Tạo lượt mới lỗi khi sessionStorage bị chặn:** tạo mã mới trong bộ nhớ và xử lý lỗi lưu trữ; không phụ thuộc thao tác xóa sessionStorage thành công.

Phiên bản kết quả đổi thành `research-answer-v3-context`; kết quả tạo bằng pipeline cũ không được phát lại dưới phiên bản mới. Không cần thêm migration cho đợt sửa lỗi này.

## Giới hạn cần giải quyết tiếp

1. **Độ bao phủ truy xuất:** đã kết hợp nội dung toàn phạm vi và vector có sẵn, nhưng vector chỉ bao phủ mention đã phân tích. Bài chưa nhúng và không trùng từ có thể bị bỏ sót. Cần observation có ngữ cảnh được lập chỉ mục, đánh giá xếp hạng, tối ưu tìm toàn văn và chọn đa dạng nguồn. Danh sách 24 ứng viên/4 bài và đoạn xem trước ngắn vẫn là giới hạn lượt nhanh.
2. **Tổng hợp nhiều tầng:** hiện kết nối quan sát trong mỗi lượt hỏi; chưa lưu từng observation rồi gom cụm xuyên bài, tránh đếm trùng nguồn, hoặc tái sử dụng phân tích đã tiền xử lý.
3. **Đánh giá chất lượng:** cần corpus gán nhãn tiếng Việt cho mỉa mai, phủ định, sai thực thể, bức xúc và giải pháp có hiệu quả; đo chất lượng retrieval, độ đúng trích dẫn và độ hữu ích của kết luận. Tách lượt kiểm tra model giúp lọc lỗi nhưng không bảo đảm đúng tuyệt đối.
4. **Phạm vi câu hỏi:** quy tắc nhận diện câu quá rộng mới bao phủ một số mẫu. Cần planner hỏi làm rõ theo ý nghĩa, ngành, đối tượng và mục tiêu.
5. **Nghiên cứu sâu:** chưa có job riêng, tiến độ, hủy/chạy tiếp, dự toán chi phí hoặc drill-down theo cụm phát hiện.
6. **Bổ sung dữ liệu:** chưa tự biến data gap thành đề xuất cron có thể duyệt. Lịch thu thập hiện có vẫn hoạt động độc lập.
7. **Kinh tế sử dụng:** cần tách hạn mức tổng hợp/nghiên cứu sâu, theo dõi token và giá provider, dự toán và ngân sách subscription theo tháng.

Thứ tự ưu tiên tiếp theo: đánh giá trên corpus thật → lập chỉ mục observation có ngữ cảnh → gom cụm/tổng hợp nhiều tầng → nghiên cứu sâu và đề xuất thu thập có ngân sách.

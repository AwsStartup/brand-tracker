Hiện tại, project đã chạy được một vòng hoàn chỉnh: lấy hội thoại từ Reddit/YouTube → lưu dữ liệu → dùng AI phân loại → tìm các đoạn liên quan → mở lại lời gốc để kiểm tra.

> **Tài liệu lịch sử.** Phạm vi hiện hành là [BrandTracker — tracker vấn đề thương hiệu và giải pháp](../product/brandtracker-product-scope.vi.md); các hướng startup/nghiên cứu tổng quát trong báo cáo không còn thuộc phạm vi sản phẩm.
Tôi vừa kiểm tra ứng dụng: http://127.0.0.1:5188 đang hoạt động, kết nối SQL tốt, tìm kiếm toàn văn và AI đều đã bật.
Điểm quan trọng nhất: thu thập dữ liệu và phân tích AI đang là hai bước riêng. Bạn lấy được 500 bình luận không có nghĩa cả 500 bình luận đã được AI phân tích.
Luồng tổng thể của project hiện tại có thể hình dung như sau:
```mermaid
flowchart TD
    A[Dán link Reddit hoặc YouTube] --> B[Đưa vào hàng đợi]
    B --> C[Lấy bài viết, bình luận và trả lời]
    C --> D[Lưu vào SQL Server]
    D --> E[Tìm từ khóa và xem hội thoại]
    D --> F[Bấm Phân tích thread]
    F --> G[AI đọc nội dung cùng ngữ cảnh]
    G --> H[Phân loại và lưu bằng chứng]
    H --> I[Tạo dữ liệu để tìm theo ý nghĩa]
    I --> J[Tìm vấn đề]
    J --> K[Mở lời gốc để kiểm tra]
```
Khi bạn thu thập một bài viết, hệ thống làm lần lượt những việc sau:
1. Nhận đường dẫn và giới hạn bạn đặt. Ví dụ: lấy tối đa 100 bình luận, được phép gửi tối đa 20 lần yêu cầu đến nguồn.
2. Đưa công việc vào hàng đợi. Hiện các công việc nền được xử lý lần lượt, nên bài phía sau có thể phải chờ.
3. Lấy thông tin bài gốc. Với Reddit là tiêu đề, nội dung và thông tin bài; với YouTube là thông tin video, tiêu đề và mô tả.
4. Lấy bình luận và câu trả lời. Hệ thống lưu cả quan hệ “câu này đang trả lời câu nào”.
5. Lưu tiến độ sau từng phần. Khi phải dừng vì đạt giới hạn, hệ thống giữ dữ liệu đã lấy và vị trí đang xử lý.
6. Gán chủ đề sơ bộ. Nếu bạn nhập chủ đề thì dùng chủ đề đó. Nếu để trống, hệ thống dựa vào từ trong tiêu đề và nội dung để gợi ý, chẳng hạn Công nghệ, Kinh doanh hoặc Giáo dục.
Bước gợi ý chủ đề này đang dùng quy tắc đơn giản, chưa phải AI hiểu sâu toàn bộ ngành nghề. Các nhãn ban đầu như câu hỏi, thời gian, tiền bạc cũng chỉ là dấu hiệu hỗ trợ.
Những nguồn hiện có:
Nguồn	Lấy được gì?	Điều cần biết
Reddit archive	Bài viết, bình luận, câu trả lời, điểm tương tác	Lấy từ kho lưu Arctic Shift; có thể thiếu bài hoặc bình luận
YouTube	Thông tin video, bình luận, câu trả lời, lượt thích và tim của tác giả khi nguồn có trả về	Chỉ lấy bình luận công khai; chưa lấy trò chuyện trực tiếp trong livestream
Reddit live	Dữ liệu trực tiếp qua chế độ truy cập đã cấu hình	Đã có mã xử lý, nhưng từng bị Reddit từ chối truy cập
File crawler cũ	Nhập dữ liệu từ file, mỗi dòng là một bản ghi JSON	Có bước kiểm tra trước khi nhập


Có thể gửi tối đa 50 đường dẫn cùng nguồn trong một lần. Giới hạn bình luận và số yêu cầu áp dụng cho từng bài, không phải cho cả danh sách.
Hệ thống có giảm tốc độ, thử lại có giới hạn và lưu tiến độ. Đây không phải cơ chế bảo đảm không bị chặn.
Khi bạn bấm “Phân tích thread”, hệ thống mới bắt đầu gọi AI. “Thread” ở đây là một bài gốc cùng các bình luận và câu trả lời của nó.
Ví dụ có đoạn hội thoại:
A: Mỗi ngày tôi mất hai giờ tổng hợp log để gửi báo cáo.
B: Bên tôi cũng vậy.
C: Tôi đã viết script tự động, giờ chỉ mất vài phút.
D: Bên tôi không gặp vấn đề này.

AI cần phân biệt:
Nội dung	Cách hiểu mong muốn
A	Đang báo một khó khăn; có tác động về thời gian
B	Đồng tình với khó khăn mà A nói
C	Đã dùng một cách khắc phục
D	Đưa ra trải nghiệm trái ngược


Để hiểu câu “Bên tôi cũng vậy”, hệ thống đưa cả câu đang xét, câu được trả lời và bài gốc vào phần đọc của AI. Nếu thiếu ngữ cảnh cần thiết, kết quả có thể được đánh dấu cần xem lại.
Luồng AI hiện có hai lượt:
1. Xác định người viết đang làm gì: báo khó khăn, nêu nhu cầu, đồng tình, phản bác, đưa giải pháp, hỏi thêm, thảo luận chung hoặc đưa chỉ dẫn thao túng kết quả.
2. Gán thông tin cho đoạn nguồn: loại vấn đề, cảm xúc, trải nghiệm của người viết và các chi tiết như nhu cầu, giải pháp, thời gian hoặc chi phí.
Kết quả hiện giữ nguyên văn lời gốc, thay vì để AI tự viết thành một ý tưởng kinh doanh. Nội dung tiếng Anh vì thế có thể vẫn xuất hiện bằng tiếng Anh.
Với bài dài, hệ thống chọn một đoạn ngắn để hiển thị trên thẻ và giữ nội dung đầy đủ trong phần bằng chứng, trong giới hạn xử lý cho phép. Hiện vẫn chỉ xét một hành vi/vấn đề chính cho mỗi nội dung, chưa bảo đảm tìm hết mọi vấn đề trong một bài nhiều ý.
Phần triển khai nằm trong [EvidenceFirstExtraction.cs](../../backend/src/TopProblem.Infrastructure/EvidenceFirstExtraction.cs).
Có hai ô tìm kiếm với hai mục đích khác nhau. Đây là phần dễ dùng nhầm nhất:
	“Tìm kiếm” ở đầu trang	“Tìm vấn đề”
Tìm trong đâu?	Bài viết và bình luận đã thu thập	Những nội dung đã được AI phân tích và lưu kết quả
Có cần chạy AI trước?	Không	Có
Cách tìm	Theo từ xuất hiện trong nội dung	Kết hợp từ khóa và độ gần về ý nghĩa
Kết quả	Bài viết/bình luận gốc	Thẻ vấn đề hoặc phản hồi, kèm bằng chứng
Ví dụ phù hợp	deployment, queue, paid	“khó khăn khi triển khai phần mềm”


Ví dụ bạn tìm:
Ý tưởng startup về IT năm 2025

Hệ thống hiện sẽ:
- Hiểu năm 2025 là năm đăng của bằng chứng, không phải năm thu thập.
- Tìm trong những nội dung đã phân tích, còn được giữ và có thời gian phù hợp.
- Kết hợp kết quả khớp từ với kết quả gần về ý nghĩa.
- Trả về các đoạn hội thoại liên quan để bạn xem bằng chứng.
Nó chưa tự viết một bản đề xuất startup hoàn chỉnh, chưa tự kết luận quy mô thị trường và chưa gom nhiều hội thoại thành một cơ hội kinh doanh đã xác thực.
Bạn cũng cần phân biệt hai phần lưu trữ:
- Full-Text: giúp tìm các từ trong nội dung.
- Vector: có thể hiểu là biểu diễn ý nghĩa của nội dung bằng các con số để so sánh độ gần nhau.
Cả hai hiện dùng SQL Server đang có. Full-Text không phải vector database và không phải điều kiện bắt buộc để tìm theo vector. Phần tìm theo ý nghĩa hiện được giới hạn ở phạm vi tối đa 10.000 kết quả phân tích để so sánh. Chi tiết nằm trong [ProblemDiscovery.cs](../../backend/src/TopProblem.Infrastructure/ProblemDiscovery.cs).
Để chạy project trên máy hiện tại, bạn có thể mở ngay địa chỉ đang hoạt động:
http://127.0.0.1:5188
Khi đã tắt ứng dụng và muốn mở lại, mở PowerShell rồi chạy:
Set-Location D:\APP\laragon\www\problem
dotnet run --project backend/src/TopProblem.Api --launch-profile http
Giữ cửa sổ PowerShell đó mở trong lúc sử dụng. Muốn dừng, nhấn Ctrl+C.
Nếu chạy trên bản sao project mới và chưa tải các thư viện cần thiết, chạy thêm trước đó:
dotnet restore
Máy cần .NET SDK 10 và SQL Server đang chạy. Trên máy hiện tại, SQL, Full-Text và AI đã được cấu hình; bạn không cần cài lại để thử luồng này.
Cấu hình riêng nằm tại:
backend/src/TopProblem.Api/appsettings.Local.json
Trong đó có kết nối dữ liệu và cấu hình AI. Sau khi thay đổi cấu hình AI, cần khởi động lại ứng dụng. Ô “Kết nối API” trên giao diện là khóa truy cập ứng dụng, không phải nơi nhập khóa OpenAI/Gemini; cấu hình local hiện không yêu cầu khóa truy cập ứng dụng.
Cách thử dễ nhất là đi từ dữ liệu mô phỏng đã có.
1. Chọn nguồn tìm kiếm Dữ liệu mô phỏng.
2. Tìm từ queue.
3. Bấm Xem hội thoại.
4. Đọc bài gốc và các bình luận bên dưới.
5. Xem phần Vấn đề và bằng chứng. Demo hiện đã có kết quả phân tích.
6. Thử ô Tìm vấn đề với câu “chờ đợi tại trạm sạc”, để trống ngày.
Nếu chưa có demo, bấm Tạo dữ liệu mô phỏng. Nút này tạo lại dữ liệu demo; kết quả phân tích cũ có thể cần chạy lại.
Nếu muốn tự thử phân tích từ đầu, đặt Số nội dung tối đa = 7, rồi bấm Phân tích thread. Demo có một bài và sáu bình luận.
Không nên dùng câu tìm kiếm có năm 2025 để kiểm tra demo vừa tạo: thời gian demo được tạo theo thời điểm hiện tại nên có thể bị loại bởi bộ lọc năm.
Để thử dữ liệu thật, làm theo thứ tự này:
1. Trong Thu thập hội thoại, chọn Reddit archive hoặc YouTube.
2. Dán một đường dẫn bài Reddit hoặc video YouTube công khai.
3. Nhập chủ đề nghiên cứu nếu muốn, ví dụ “Công cụ lập trình”.
4. Lần đầu có thể đặt 25 bình luận, 8 yêu cầu để kiểm tra kết nối.
5. Bấm Thu thập thread và theo dõi trạng thái.
6. Khi đã có dữ liệu, bấm Mở thread để kiểm tra lời gốc.
7. Đặt số nội dung phân tích nhỏ, chẳng hạn 10, rồi bấm Phân tích thread.
8. Sau khi có kết quả, chuyển sang Tìm vấn đề và nhập câu hỏi gần với nội dung đã thu thập.
Một nội dung được phân tích có thể phát sinh tối đa hai lượt gọi AI phân loại và một lượt tạo dữ liệu tìm theo ý nghĩa. Bấm phân tích lại tạo một lượt phân tích mới, có thể phát sinh chi phí tiếp.
Khi thử với nhiều bài, nhập mỗi đường dẫn trên một dòng trong Thu thập nhiều thread. Riêng Reddit có chức năng lấy danh sách bài theo subreddit; thao tác này chỉ điền danh sách đường dẫn, bạn vẫn cần bấm đưa danh sách vào hàng đợi để lấy bình luận.
Các trạng thái cần hiểu khi sử dụng:
Trạng thái	Ý nghĩa thực tế
Queued	Đang chờ đến lượt
Running	Đang xử lý
Complete	Đã xử lý xong phần nằm trong phạm vi lượt chạy; không chứng minh đã lấy mọi bình luận hoặc AI hiểu đúng hết
Partial	Đã có một phần kết quả nhưng còn phần chưa xử lý hoặc có lỗi
CommentBudget	Đã đạt giới hạn số bình luận
RequestBudget	Đã đạt giới hạn số lần gọi nguồn
ReviewRequired	Một nội dung cần xem lại, chưa đủ điều kiện chấp nhận tự động
Obsolete	Nội dung nguồn đã thay đổi hoặc hết hạn; phân tích cũ không còn được dùng
Failed	Lượt chạy gặp lỗi
Cancelled	Đã dừng theo yêu cầu


Nếu thu thập dừng ở CommentBudget, tăng giới hạn trên form rồi bấm Tiếp tục với budget hiện tại trên form. Ví dụ đã lấy 25 và muốn tổng cộng 100, nhập 100, không nhập 75.
Dữ liệu hiện chưa được giữ lâu dài. Cấu hình thu thập thực đang giữ nội dung mặc định 24 giờ kể từ khi lấy. Khi hết hạn, nội dung không còn xuất hiện trong tìm kiếm; công việc dọn dẹp sẽ xóa phần nội dung và loại kết quả phân tích liên quan. Vì vậy, dữ liệu đã thấy hôm trước có thể không còn trong lần tìm sau. Demo có thời hạn riêng dài hơn.
Nếu tìm không ra kết quả, kiểm tra lần lượt:
- Đã thu thập được nội dung chưa?
- Đang chọn đúng nguồn tìm kiếm chưa?
- Nếu dùng “Tìm vấn đề”, đã bấm phân tích hội thoại chưa?
- Giới hạn phân tích có quá nhỏ không? Lấy 500 bình luận nhưng chỉ phân tích 10 thì phần còn lại chưa tham gia tìm vấn đề.
- Có bộ lọc năm/ngày đang loại dữ liệu không? Bình luận YouTube không rõ ngày chính xác có thể bị loại khi lọc năm.
- Dữ liệu đã hết hạn chưa?
Các chức năng đã có và phần còn thiếu hiện được phân chia như sau:
Đã có	Chưa hoàn thiện hoặc chưa có
Thu thập Reddit archive và YouTube	Thu thập đầy đủ mọi mạng xã hội
Thu thập nhiều đường dẫn, dừng và tiếp tục	Bảo đảm lấy đủ mọi bình luận
Xem bài, bình luận và quan hệ trả lời	Phân tích mọi ý trong bài nhiều vấn đề
Tìm từ khóa và tìm gần về ý nghĩa	Gom nhiều hội thoại thành nhóm vấn đề hoàn chỉnh
Thẻ vấn đề kèm lời gốc	Tự viết đề xuất startup được kiểm chứng
Nhập file cũ và tải hội thoại ra JSON	Phân tích xu hướng qua nhiều giai đoạn
Lưu điểm/lượt thích khi nguồn cung cấp	Danh sách đầy đủ những người đã thả reaction
Phân loại sơ bộ chủ đề và hành vi hội thoại	Phân loại sâu ngành, nhóm khách hàng và công việc họ cần làm


Chất lượng hiện tại: 92 kiểm thử kỹ thuật đạt, demo đạt 7/7 kiểm tra nhãn, bộ mẫu mới đạt 7/8 tiêu chí đánh giá. Tuy nhiên vẫn có lỗi thiếu thông tin chi phí và xác định sai trải nghiệm của chính người viết. Vì vậy, thẻ AI hiện nên được dùng để tìm và đọc bằng chứng nhanh hơn, rồi kiểm tra lời gốc trước khi đưa ra kết luận nghiên cứ
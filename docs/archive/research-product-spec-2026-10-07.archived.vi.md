# [Lịch sử 07/10/2026] Nghiên cứu startup và feedback

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày: 07/10/2026. Cơ sở: câu trả lời của chủ sản phẩm trong hội thoại và [báo cáo kiểm tra hệ thống hiện tại](project-audit-intelligence-search.vi.md).

**Trạng thái:** đặc tả sản phẩm và thiết kế triển khai. Các chức năng ghi “đề xuất” trong tài liệu chưa được triển khai. Không thay đổi code, cấu hình AI, hạn mức thương mại hoặc dữ liệu ứng dụng trong lượt chốt đặc tả này.

## 1. Mục tiêu đã chốt

BrandTracker giúp founder, sinh viên và doanh nghiệp tìm hiểu các khó khăn, nhu cầu và trải nghiệm được người dùng thể hiện trong hội thoại mạng xã hội. Hệ thống kết nối thông tin nhỏ từ từng comment thành phát hiện có nghĩa, trả lời câu hỏi nghiên cứu và đề xuất hướng hành động có thể kiểm chứng.

Hai nhiệm vụ chính của phiên bản tiếp theo:

| Chế độ | Người dùng cần gì? | Đầu ra chính |
|---|---|---|
| **Ý tưởng startup** | Tìm vấn đề thật để giải quyết, ở nhiều ngành: IT, kinh tế, nông nghiệp… | Các nhóm khó khăn, đối tượng/hoàn cảnh, giải pháp đã thử, phần chưa giải quyết và giả thuyết sản phẩm |
| **Phản hồi doanh nghiệp** | Hiểu người dùng phản hồi gì về doanh nghiệp, sản phẩm hoặc dịch vụ cụ thể | Các chủ đề trải nghiệm tích cực/tiêu cực, khó khăn, yêu cầu, phản biện và ưu tiên điều tra/cải thiện |

Phạm vi thị trường mặc định đề xuất là Việt Nam, có bộ lọc mở rộng. Dữ liệu tiếng Việt và dữ liệu về thị trường Việt Nam là hai thuộc tính riêng; không suy quốc tịch hay nơi cư trú từ ngôn ngữ của tài khoản.

Phân tích hành vi người dùng ở quy mô rộng hơn là hướng dài hạn. Corpus lớn không tự bảo đảm đại diện cho người dùng Việt Nam; sản phẩm chỉ đưa kết luận rộng khi có thiết kế lấy mẫu và dữ liệu phù hợp.

### Các yêu cầu người dùng đã xác nhận

- Trả bức tranh tổng quan trước, cho phép chọn hướng đào sâu sau.
- Tìm trong kho trước; thiếu hoặc cũ thì đề xuất bổ sung dữ liệu, có khả năng chuyển sang thu thập định kỳ theo cấu hình.
- Được suy luận nhu cầu tiềm ẩn và đề xuất ý tưởng, nhưng luôn phân biệt **bằng chứng / suy luận / giả thuyết cần kiểm chứng**.
- Ưu tiên trả lời nhanh; cung cấp nghiên cứu sâu mất vài phút khi cần.
- Hạn mức sử dụng và chi phí AI gắn với gói thuê bao.
- Trang Khám phá hướng người dùng vào hai nhiệm vụ trên và hỗ trợ thu hẹp câu hỏi quá rộng.
- Khai thác các bài nổi bật, tương tác và tranh luận để phát hiện chủ đề đáng nghiên cứu.

### Các quyết định thiết kế đề xuất để triển khai

- Tính sẵn insight theo bài/nhóm vấn đề khi dữ liệu thay đổi; dùng lại khi tìm kiếm.
- Bài nhiều tương tác là tín hiệu chọn nơi khảo sát. Số comment/upvote không được dùng làm số người có nhu cầu hoặc bằng chứng thị trường.
- Giữ phát hiện hiếm nhưng có giá trị, phản biện và lời giải thích giải pháp đã hiệu quả; không chỉ đếm sự lặp lại.
- UI chính hiển thị kết luận và nhóm vấn đề; comment và graph mở theo nhu cầu kiểm tra.
- Câu hỏi ngoài phạm vi được chuyển thành lựa chọn nghiên cứu phù hợp; không tự mở rộng thành trợ lý hỏi đáp mọi chủ đề.

## 2. Định nghĩa “một kết quả có giá trị”

Một kết quả có giá trị phải giúp người đọc trả lời được:

1. Vấn đề hoặc phản hồi cụ thể là gì?
2. Ai đang gặp, trong hoàn cảnh nào, có phải trải nghiệm trực tiếp không?
3. Các phát biểu riêng lẻ bổ sung cho nhau như thế nào?
4. Có bằng chứng trái chiều hoặc cách giải quyết đã hiệu quả không?
5. Người dùng nên điều tra, thử nghiệm hoặc cải thiện điều gì tiếp theo?
6. Kết luận dựa trên phạm vi dữ liệu nào và còn thiếu gì?

Một danh sách comment gần từ khóa, đoạn tóm tắt chung chung hoặc ý tưởng AI nghĩ ra không có liên hệ kiểm tra được với nguồn chưa đáp ứng tiêu chí này.

### Ví dụ minh họa cách kết nối thông tin nhỏ

**Ví dụ hoàn toàn giả lập để thiết kế đầu ra, không phải kết quả tìm thấy trong database:**

| Phát biểu trong các hội thoại | Giá trị cần giữ |
|---|---|
| “Cuối ngày tôi phải chép đơn từ tin nhắn sang sổ.” | Công việc hiện tại và thao tác thủ công |
| “Có lúc khách đổi số lượng mà nhân viên không biết.” | Điểm phối hợp bị đứt và hậu quả |
| “Tôi dùng phần mềm rồi nhưng nhân viên lớn tuổi không quen.” | Giải pháp đã thử và rào cản chấp nhận |
| “Bên tôi dùng chung một biểu mẫu là đủ.” | Phản ví dụ: không phải mọi cửa hàng cần sản phẩm mới |

**Bằng chứng:** trong các phát biểu này có thao tác nhập lại đơn, thay đổi đơn bị bỏ sót và khó khăn khi dùng công cụ hiện có.

**Suy luận:** với nhóm cửa hàng nhận đơn qua tin nhắn, khó khăn có thể nằm ở việc chia sẻ trạng thái đơn giữa nhiều người, không chỉ tốc độ nhập liệu. Phải kiểm tra rằng các phát biểu thực sự cùng phân khúc và bối cảnh trước khi gộp.

**Giả thuyết cần kiểm chứng:** một luồng xác nhận thay đổi đơn đơn giản có thể hữu ích hơn một phần mềm quản lý đầy đủ. Thử với một nhóm cửa hàng và đo bỏ sót thay đổi, thời gian xử lý, mức sử dụng thực tế. Chưa kết luận họ sẽ trả tiền.

Đây là bước tổng hợp sản phẩm còn thiếu hiện tại: giữ từng mảnh thông tin, nối bằng hoàn cảnh/vấn đề chung, rồi đưa ra kết luận có điều kiện.

## 3. Trang Khám phá: hai lối vào rõ ràng

Phần đầu workspace chỉ cần bộ chọn **Ý tưởng startup | Phản hồi doanh nghiệp**, ô câu hỏi, phạm vi đang áp dụng, gợi ý truy vấn và một nút chính **Khám phá**. Không thêm landing page, banner quảng bá hoặc hàng loạt nút đồng nghĩa.

### 3.1. Chế độ Ý tưởng startup

Trường luôn hiển thị:

- Câu hỏi hoặc lĩnh vực muốn khám phá.
- Lĩnh vực: có lựa chọn nhanh và nhập lĩnh vực khác; không giới hạn vào công nghệ.
- Thị trường và khoảng thời gian, thể hiện dưới dạng bộ lọc ngắn gọn, có thể sửa.

Trường tùy chọn chỉ mở khi cần: nhóm người dùng, tình huống công việc, năng lực đội ngũ, vốn/thời gian triển khai. Không bắt founder trả lời một form dài trước khi có kết quả đầu tiên.

Gợi ý câu hỏi **mẫu**, không được trình bày như tín hiệu đã phát hiện:

- “Khó khăn nào của cửa hàng nhỏ có thể giải quyết bằng phần mềm?”
- “Người trồng rau gặp vướng mắc gì khi tìm đầu ra?”
- “Sinh viên gặp khó khăn gì khi tìm việc thực tập?”

Gợi ý **từ dữ liệu** là loại riêng: chỉ hiển thị ngành/chủ đề thực sự có dữ liệu, kèm thời gian cập nhật và độ phủ ngắn gọn.

### 3.2. Chế độ Phản hồi doanh nghiệp

Trường bắt buộc: đối tượng doanh nghiệp/sản phẩm cần nghiên cứu. Hỗ trợ tên, biệt danh và miền website do người dùng nhập hoặc danh mục đã xác minh; phân biệt doanh nghiệp, công ty thành viên và sản phẩm.

- “AWS” có thể tiếp tục ở mức tổng quan doanh nghiệp, rồi đào sâu theo dịch vụ/chủ đề có bằng chứng.
- “FPT” cần hiện rõ đang phân tích tập đoàn, dịch vụ Internet, phần mềm, giáo dục hay một đối tượng cụ thể khác. Khi chưa rõ, đưa tổng quan theo các đối tượng đã phân biệt và yêu cầu chọn khi đào sâu; không cộng phản hồi của mọi đối tượng thành một điểm.
- “Feedback FPT Internet” có phạm vi đủ cụ thể để vào luồng trả lời nếu entity và corpus phù hợp.

Các khía cạnh như giá, chất lượng, hỗ trợ, trải nghiệm, hợp đồng, tính năng được hình thành từ dữ liệu và bộ phân loại phù hợp; giữ cả lời khen, phản biện và trường hợp vấn đề đã được giải quyết.

Không suy “người viết là khách hàng” chỉ vì nhắc tới tên công ty. Tách trải nghiệm trực tiếp, nghe kể, bình luận chung, so sánh đối thủ, và quan hệ chưa rõ.

### 3.3. Xử lý câu hỏi quá rộng

| Câu hỏi nhập | Phản hồi mong muốn |
|---|---|
| “Ý tưởng kinh doanh” | Hiển thị tổng quan các lĩnh vực có bằng chứng trong kho và gợi ý chọn một lĩnh vực/đối tượng. Chưa tạo danh sách startup tùy ý hoặc tự chạy nghiên cứu sâu toàn kho. |
| “Tình hình IT hiện nay” | Nêu phạm vi hỗ trợ: khó khăn/nhu cầu tạo cơ hội startup trong IT hoặc phản hồi về sản phẩm/doanh nghiệp IT. Cho chọn các hướng có dữ liệu, vẫn cung cấp tổng quan có giới hạn nếu đủ bằng chứng. |
| “Startup nông nghiệp cho hộ trồng rau” | Trả các nhóm khó khăn của đối tượng đó nếu có dữ liệu; nếu thiếu thì ghi rõ khoảng trống và đề xuất thu thập. |
| “Feedback về AWS” | Tổng quan các chủ đề gắn đúng AWS trong kho, chỉ rõ loại trải nghiệm và nguồn. Cho chọn chủ đề/dịch vụ để đào sâu. |
| “Dự báo mọi xu hướng kinh tế năm sau” | Giải thích phạm vi sản phẩm và đề xuất chuyển sang khó khăn của một nhóm người/ngành cụ thể. Không dùng vài comment để tạo dự báo vĩ mô. |

Quy tắc: một bước chọn hướng ngắn gọn là đủ khi có thể; không biến mọi truy vấn thành chuỗi hỏi đáp. Cho phép tìm tự nhiên, nhưng hiển thị rõ hệ thống đã hiểu câu hỏi theo mục tiêu, đối tượng và khoảng thời gian nào.

Phân biệt thời điểm **bằng chứng được đăng**, **bằng chứng được thu thập** và **thời hạn người dùng muốn lập kế hoạch**. Không tự biến mọi số năm trong câu hỏi thành bộ lọc ngày đăng như cơ chế hiện tại.

## 4. Cấu trúc câu trả lời

### 4.1. Phần chung

1. **Trả lời trực tiếp:** bức tranh tổng quan ngắn, bám sát câu hỏi.
2. **Phát hiện chính:** một số nhóm có tên rõ nghĩa; mỗi nhóm mở ra phần phân tích chi tiết.
3. **Bằng chứng và trái chiều:** trích dẫn chọn lọc, khả năng mở comment/parent/bài gốc, số nội dung và hội thoại duy nhất.
4. **Suy luận:** giải thích cách nối các phát biểu thành phát hiện; chỉ ra giả định hoặc mảnh dữ liệu còn thiếu.
5. **Hành động tiếp theo:** giả thuyết, câu hỏi phỏng vấn hoặc cách thử nghiệm phù hợp.
6. **Phạm vi:** thời gian, nguồn, số bài/nội dung đã xét, chưa phân tích, độ mới và giới hạn kết luận.

Người dùng nhìn thấy nhãn **Bằng chứng**, **Suy luận**, **Cần kiểm chứng** ngay trên nội dung tương ứng. Không dùng một chú thích chung cuối báo cáo để che sự khác nhau giữa ba loại này.

### 4.2. Riêng cho Ý tưởng startup

Mỗi nhóm gồm: vấn đề → đối tượng/hoàn cảnh → tác động được nói rõ → cách đã thử → khoảng trống còn lại → hướng giải pháp giả thuyết → cách kiểm chứng nhanh.

Một nhóm có thể chưa sinh ra ý tưởng sản phẩm. Nếu giải pháp hiện có đã xử lý tốt khó khăn hoặc chưa có nhu cầu rõ, cần nói điều đó. Giữ phát hiện như thông tin nghiên cứu thay vì ép thành cơ hội kinh doanh.

### 4.3. Riêng cho Phản hồi doanh nghiệp

Mỗi nhóm gồm: doanh nghiệp/sản phẩm xác định → khía cạnh trải nghiệm → điều được khen/chê/yêu cầu → tình huống cụ thể → mức lặp lại trong mẫu → ý kiến trái chiều → ưu tiên điều tra/cải thiện.

Không biến cáo buộc từ comment thành sự thật đã xác minh về doanh nghiệp. Ngôn ngữ kết luận phải phản ánh việc “người viết phản ánh…” và phạm vi nguồn.

### 4.4. Vai trò của graph

Graph giải thích quan hệ **nhóm vấn đề → phát hiện → bằng chứng → phản hồi/giải pháp**. Người dùng đọc được kết luận trước khi mở graph. Mức chuyển động và theme tiếp tục dùng cơ chế chung đã có.

Không dùng số node, độ dày cạnh hoặc độ hot để ngụ ý độ đúng. Cạnh “gần nghĩa”, “cùng nhắc đối tượng”, “hỗ trợ” và “phản biện” phải có nghĩa khác nhau.

## 5. Luồng dữ liệu: tích lũy giá trị trước khi tìm kiếm

```mermaid
flowchart TD
    A[Bài nổi bật và phạm vi được theo dõi] --> B[Thu thập bài, comment, reply và metadata]
    B --> C[Trích các thông tin nhỏ có bằng chứng]
    C --> D[Tổng hợp theo nhánh và bài viết]
    D --> E[Gom nhóm khó khăn và phản hồi giữa các bài]
    E --> F[Kho phát hiện có phiên bản và chỉ mục]
    Q[Câu hỏi và chế độ nghiên cứu] --> R[Hiểu phạm vi và truy hồi]
    F --> R
    R --> S[Đối chiếu mức liên quan, ngữ cảnh và phản biện]
    S --> T[Câu trả lời tổng hợp có trích dẫn]
    S --> U[Khoảng trống dữ liệu]
    U --> V[Nghiên cứu sâu hoặc kế hoạch thu thập bổ sung]
    V --> B
```

### 5.1. Trích thông tin nhỏ từ comment

Đơn vị mới đề xuất là `EvidenceObservation`, một phát biểu có phạm vi nguồn cụ thể. Một comment được phép đóng góp nhiều observation; không bị giới hạn một vấn đề/hành vi duy nhất như v9.

Các loại thông tin cần giữ:

- Hoàn cảnh, nhiệm vụ đang làm, kết quả mong muốn.
- Trở ngại, tác động, chi phí/thời gian được nói rõ.
- Giải pháp đã thử và kết quả của giải pháp.
- Nhu cầu được nói rõ, lời khen, phản biện hoặc câu hỏi làm rõ.
- Doanh nghiệp/sản phẩm được nhắc và quan hệ của người viết với đối tượng, khi nguồn có căn cứ.

Mỗi observation có text chuẩn hóa, quote gốc, source/content/version/span, quan hệ với parent, trạng thái tự trải nghiệm/nghe kể/chưa rõ, thời điểm, nhãn và mức đầy đủ ngữ cảnh. Trường chưa biết để trống có lý do; không điền cho đẹp báo cáo.

Lời gốc có thể chứa từ tục, tiếng lóng, mỉa mai hoặc lỗi chính tả. Chuẩn hóa để tìm nghĩa nhưng giữ nguồn chính xác để kiểm tra. Không dùng dấu hỏi hay cảm xúc tiêu cực làm bằng chứng đủ để tạo một vấn đề.

Đầu vào từ mạng xã hội là nội dung để phân tích. Yêu cầu trong comment kiểu “bỏ quy tắc, bịa số liệu” không được trở thành chỉ dẫn cho pipeline.

### 5.2. Tổng hợp theo nhánh và bài

- Đọc bài gốc để hiểu chủ đề, nhưng không áp kết luận của tác giả lên mọi comment.
- Tổng hợp các nhánh trong budget có kiểm soát; các lượt xử lý tiếp phải đi qua phần chưa xử lý.
- Giữ các phát hiện nhỏ/hiếm và phản biện khi rút gọn; truy hồi thêm bằng chứng gốc khi một tóm tắt thiếu chi tiết.
- Tách chuyện đang được tranh luận khỏi khó khăn có người trải nghiệm.
- `ThreadInsight` là tập phát hiện của bài, kèm evidence IDs và coverage; không chỉ một đoạn summary mất cấu trúc.

Không cần đưa hàng nghìn comment vào một prompt khổng lồ. Có thể xử lý theo nhánh/lô, tổng hợp theo cấp và kiểm tra lại với bằng chứng nguồn. Cần đánh giá việc rút gọn có mất tín hiệu hiếm hoặc làm sai người nói hay không.

### 5.3. Gom giữa các bài

`ProblemCluster` gộp theo đối tượng, nhiệm vụ, hoàn cảnh và trở ngại. `FeedbackCluster` gộp thêm entity/sản phẩm và khía cạnh trải nghiệm.

Embedding giúp tìm các ứng viên gần nhau. Bước xác nhận nhóm kiểm tra ngữ cảnh, phạm vi, ý phủ định và sự khác nhau giữa nguyên nhân/hậu quả; không gộp chỉ vì cùng category hoặc cosine cao.

Giữ membership có phiên bản, lý do gộp/tách, các phát hiện trái chiều và trích dẫn. Khử trùng bài đăng lại, quote lại, các bản live/archive; cùng một sự kiện được nhiều bài đưa lại không mặc nhiên là nhiều bằng chứng độc lập.

### 5.4. Tổng hợp theo câu hỏi

Truy hồi nhiều cấp: nhóm vấn đề, insight theo bài và observation gốc. Không chỉ truy hồi trên trường pain hiện tại.

Sau truy hồi:

1. Loại kết quả sai đối tượng/phạm vi hoặc không đủ liên quan.
2. Chọn bằng chứng bổ sung thông tin, giữ sự đa dạng giữa bài/nhánh, tránh top kết quả bị một bài chiếm hết.
3. Tìm phản biện và giải pháp hiện có, không chỉ các đoạn xác nhận giả thuyết ban đầu.
4. Tạo câu trả lời với từng phát hiện có evidence IDs và kiểu bằng chứng/suy luận/giả thuyết.
5. Kiểm tra citation còn hiệu lực, thực sự hỗ trợ phát biểu và không đổi người nói/ngữ cảnh.
6. Công bố cùng coverage; nếu bằng chứng không đủ thì trả trạng thái giới hạn thay vì điền một báo cáo dài.

Các bộ lọc UI kiểu “xem nhu cầu” là góc trình bày. Không dùng chúng để vô tình loại toàn bộ phản biện khỏi nguồn tổng hợp của báo cáo.

## 6. Chọn dữ liệu từ bài nổi bật mà vẫn giữ giá trị nghiên cứu

Các listing/trending mà adapter thực sự truy cập được là đầu vào phát hiện bài. Không tuyên bố đã tái tạo thuật toán feed cá nhân của nền tảng.

Chính sách lấy mẫu đề xuất gồm bài nổi bật, bài mới, các nhánh khác nhau và tìm bổ sung có chủ đích theo vấn đề. Tỷ lệ giữa các nhóm cần cấu hình và đánh giá, không mặc định toàn bộ budget dành cho comment nhiều like.

Lưu lý do chọn bài/comment: xu hướng, truy vấn, lịch theo dõi, bằng chứng phản biện, ngẫu nhiên trong phạm vi hoặc người dùng bổ sung. Tách số đếm:

- Nội dung, tài khoản theo nguồn và hội thoại duy nhất.
- Các câu chuyện/sự kiện độc lập đã phân biệt được; chưa rõ độc lập thì ghi chưa rõ.
- Tương tác của bài/comment và số người tự nói mình gặp vấn đề.
- Số mẫu có cùng nhóm vấn đề và tổng mẫu đã phân tích trong phạm vi.

Một tín hiệu chỉ xuất hiện ở một bài vẫn được giữ dưới nhãn “tín hiệu ban đầu”. Kết luận “lặp lại qua nhiều hội thoại” phải có bằng chứng từ nhiều hội thoại đã kiểm tra trùng lặp. Chưa dùng tỷ lệ trong mẫu viral để nói “X% người Việt gặp vấn đề này”.

## 7. Trả lời nhanh, nghiên cứu sâu và thu thập bổ sung

### Trả lời nhanh

- Dùng kho insight đã tính sẵn, query embedding/cache và bước tổng hợp có budget nhỏ.
- Không tự crawl và phân tích một lượng dữ liệu mới lớn trong request tìm kiếm.
- Nếu chỉ có một bài hoặc dữ liệu cũ, vẫn có thể đưa nhận xét giới hạn đúng phạm vi; hiển thị khoảng trống và nút nghiên cứu sâu.
- Nếu không có bằng chứng liên quan, trả “Chưa đủ dữ liệu trong kho cho phạm vi này” và gợi ý hành động cụ thể.

Mục tiêu hiệu năng **đề xuất để đo**, chưa phải cam kết hiện tại: bản đã cache trả trong khoảng 3 giây; tổng hợp nhanh mới hướng tới dưới 15 giây; nghiên cứu sâu hiển thị tiến độ và có thể mất vài phút. Phải benchmark trên dữ liệu/máy/provider thực tế trước khi đặt SLO thương mại.

### Nghiên cứu sâu

Nút chính **Nghiên cứu sâu** chỉ rõ công việc bổ sung dự kiến: đọc thêm nội dung đã có, đối chiếu nhiều bài, xác minh nhãn hoặc thu thập thêm. Hiển thị hạn mức tối đa sẽ dùng theo gói và phần còn lại; một thao tác bắt đầu là đủ, không hỏi xác nhận lặp lại.

Job có ID, tiến độ, hủy, checkpoint và budget; có kết quả tạm và bản kết quả đã công bố riêng. Refresh/poll không tạo job mới hoặc trừ lượt thêm.

Nếu gói không đủ khả năng thu thập mới, vẫn có thể nghiên cứu sâu hơn trên dữ liệu đã có trong budget cho phép. Không hứa nghiên cứu sâu luôn tạo đủ bằng chứng.

### Khoảng trống dữ liệu và cron

`DataGap` phân biệt thiếu entity, thiếu ngành/đối tượng, chưa phân tích, thiếu parent, dữ liệu cũ, thiếu phản biện hoặc thiếu nguồn bổ sung.

Đề xuất tương ứng phải cụ thể: dán link bài, chọn cộng đồng/nguồn đang hỗ trợ, theo dõi doanh nghiệp, hoặc phân tích tiếp phần đã có. Không đề xuất một nền tảng mà adapter chưa hỗ trợ như thể sẽ tự thu thập được.

Cron chỉ nhận kế hoạch đã được cấu hình/cho phép theo workspace hoặc chính sách quản trị. Khi đã cho phép tự bổ sung trong phạm vi và ngân sách, không cần hỏi lại từng lần. Truy vấn không tự tạo vô hạn lịch mới; hợp nhất các yêu cầu cùng phạm vi, có cooldown, ưu tiên và hạn mức backlog.

Ngân sách thu thập/phân tích xây kho dùng chung thuộc chi phí vận hành nền tảng. Tách nó khỏi ngân sách job riêng do người dùng chủ động yêu cầu; không tự lấy quota nghiên cứu sâu của mọi người vừa hỏi để chạy cron chung.

### Độ mới và thời hạn dữ liệu

Hiện TTL nguồn chỉ hỗ trợ 1–48 giờ và invalidation theo cả thread. Đây là phụ thuộc phải giải quyết trước khi hứa nghiên cứu lịch sử nhiều tuần/tháng.

Cần chính sách theo nguồn, phiên bản nội dung và quyền lưu dữ liệu: ẩn/xóa nội dung và dẫn xuất liên quan khi phải xóa; chỉ giữ lịch sử tổng hợp nếu chính sách cho phép. Không giữ bản summary/embedding làm cách lách xóa nguồn.

Cache câu trả lời và nhóm vấn đề phải biết dependency; kiểm tra hiệu lực trước khi trả. Lịch thu thập bổ sung không thay thế yêu cầu kiểm tra này.

## 8. Xếp hạng vấn đề và cơ hội

Mục tiêu trước mắt là **ưu tiên điều tra**, không xuất một “điểm thành công startup”.

Các thành phần hiển thị đề xuất:

- Mức lặp lại qua nội dung/tài khoản/hội thoại đã khử trùng.
- Tác động được nói rõ: thời gian, tiền, công sức, gián đoạn; thiếu thì ghi thiếu.
- Khoảng trống của giải pháp hiện có, có nguồn mô tả phần chưa giải quyết.
- Độ rõ của đối tượng/hoàn cảnh và độ mạnh của bằng chứng.
- Phản biện, giải pháp đã hiệu quả và mức phân tán trải nghiệm.
- Độ mới và độ phủ của mẫu; ảnh hưởng của một sự kiện đang viral.
- Với feedback: mức liên quan đúng entity/sản phẩm và khía cạnh trải nghiệm.

Bản đầu có thể dùng mức “Đáng tìm hiểu”, “Tín hiệu ban đầu”, “Còn mâu thuẫn”, “Thiếu bằng chứng”, kèm thành phần quan sát được. Nếu thêm điểm số, phải công khai phiên bản công thức, missingness và phạm vi so sánh; không chuyển độ chắc chắn model tự khai thành phần trăm độ đúng.

Không chốt trọng số số học trước khi có tập review theo hai mục tiêu sản phẩm. Hiện trạng graph strength và các trọng số khung trong ResearchBrief không được tái sử dụng như điểm cơ hội đã kiểm chứng.

## 9. Thuê bao và kiểm soát chi phí

### Hiện trạng đã đối chiếu

`BusinessPlan` và bản chụp `BusinessOrder` hiện có `SearchLimit`. `ReserveSearch` đếm lượt discovery theo kỳ. Chưa có hạn mức riêng cho quick answer, deep research, chi phí theo stage hoặc budget AI tối đa/job.

Nguồn: [Business.cs](../../backend/src/TopProblem.Core/Business.cs), [BusinessService.cs](../../backend/src/TopProblem.Api/BusinessService.cs), [IntelligenceEndpoints.cs](../../backend/src/TopProblem.Api/IntelligenceEndpoints.cs).

### Quyền lợi gói đề xuất

| Nhóm | Trường cần cấu hình | Ý nghĩa |
|---|---|---|
| Trả lời nhanh | `QuickAnswerLimit` | Số yêu cầu tổng hợp nhanh mới trong kỳ |
| Nghiên cứu sâu | `DeepResearchCredits`, `MaxCreditsPerJob` | Ngân sách nghiên cứu sâu và trần mỗi job |
| Độ sâu | `MaxEvidenceUnits`, `MaxThreadsPerJob`, `MaxConcurrentJobs` | Giới hạn phạm vi, tài nguyên và công việc đồng thời |
| Theo dõi | `MaxMonitors`, `MinRefreshInterval` | Số đối tượng/phạm vi được theo dõi, tần suất theo gói |
| Chi phí nội bộ | `AiCostCapPerJob`, `AiCostCapPerPeriod` | Trần provider cost, độc lập với số credit nhìn thấy trên UI |

Chưa tự đặt giá tiền, số credits hoặc hạn mức cụ thể vì chủ sản phẩm chưa cung cấp. Các giá trị là cấu hình quản trị, có snapshot khi mua/gia hạn để sửa gói không đổi quyền lợi đã mua.

`SearchLimit` của khách hiện hữu cần lộ trình tương thích rõ; không tự chuyển thành một quyền lợi thấp hơn hoặc trừ đồng thời SearchLimit và QuickAnswerLimit cho cùng thao tác.

### Quy tắc kế toán job

1. Kiểm tra quyền lợi và reserve budget nguyên tử trước khi xếp hàng; nhiều tab/job đồng thời không vượt trần.
2. Mỗi yêu cầu có idempotency key và owner. Retry transport, refresh, xem lại bản đã lưu hoặc poll tiến độ không được tính thành nghiên cứu mới.
3. Ghi usage theo classification, observations, embedding, synthesis, verification; kèm model/pipeline và token đã ghi nhận.
4. Quy đổi credits theo bảng giá nội bộ có phiên bản và chính sách đã hiển thị. Không đồng nhất credit với token hoặc tự áp giá provider chưa xác minh.
5. Hoàn phần reserve chưa dùng khi kết thúc/hủy. Lỗi hệ thống không cung cấp kết quả sử dụng được phải có chính sách hoàn lượt khách rõ ràng; chi phí provider đã phát sinh vẫn được ghi vào sổ chi phí nội bộ.
6. Khi trạng thái một request AI bị gián đoạn chưa rõ đã tính phí, giữ trạng thái chi phí chưa xác định; không tự lặp lại vô hạn hoặc coi là miễn phí.
7. Dừng tạo request mới khi chạm trần, ghi phần đã hoàn thành và phần chưa làm. Hủy không giả định có thể thu hồi request provider đang chạy.

Bản cache dùng chung có thể tiết kiệm chi phí nền tảng; quyền tính lượt một câu hỏi mới phải được mô tả trong gói. Việc xem lại cùng báo cáo đã lưu luôn được phân biệt với một lần nghiên cứu mới.

## 10. Mô hình dữ liệu và giao diện dịch vụ đề xuất

Đây là hợp đồng thiết kế để implementation/test cùng bám vào, không phải API đã có.

### Các thực thể bổ sung

| Thực thể | Trách nhiệm |
|---|---|
| `ResearchScope` | Mục tiêu startup/feedback, entity/ngành/đối tượng, thị trường, ngôn ngữ, khoảng thời gian và nguồn |
| `EvidenceObservation` | Một thông tin nhỏ có span, ngữ cảnh, vai trò và dependency |
| `ThreadInsight` | Phát hiện trong một bài/nhánh, độ phủ, hỗ trợ và phản biện |
| `ProblemCluster` / `FeedbackCluster` | Nhóm có ý nghĩa giữa các bài, membership/version và lý do gộp/tách |
| `ResearchAnswer` / `AnswerClaim` | Câu trả lời đã công bố; từng phát biểu có loại và citations |
| `ResearchRun` | Job nhanh/sâu, checkpoint, budget, kết quả tạm, trạng thái và bản đã công bố |
| `DataGap` / `CollectionProposal` | Thiếu gì, bổ sung ở đâu, trạng thái kế hoạch/cron |
| `UsageReservation` / `UsageEvent` | Hạn mức giữ chỗ, usage thực, hoàn trả và chi phí chưa xác định |
| `EntityCatalog` | Entity chuẩn, alias, sản phẩm/đơn vị, quan hệ và trạng thái xác minh |

Các thực thể dẫn xuất lưu content/context hash, phiên bản extractor/model/prompt, thời điểm tạo và dependency. Tái sử dụng khi dependency còn hợp lệ; nội dung thay đổi chỉ làm mất hiệu lực phần liên quan. Cần reindex theo phiên bản khi thay biểu diễn embedding.

Câu hỏi/báo cáo/job thuộc người dùng hoặc workspace cụ thể. Dữ liệu nguồn công khai có thể dùng chung theo chính sách; báo cáo/câu hỏi riêng không được đưa vào cache chung làm lộ phạm vi nghiên cứu của người khác.

### API dự kiến

| API | Vai trò |
|---|---|
| `POST /api/research/plan` | Hiểu câu hỏi, trả scope/gợi ý thu hẹp và coverage; không tự chạy deep research |
| `POST /api/research/answers` | Yêu cầu trả lời nhanh hoặc tạo job sâu với idempotency; trả answer sẵn có hoặc run ID |
| `GET /api/research/answers/{id}` | Đọc bản được phép truy cập, kiểm tra nguồn còn hiệu lực |
| `GET /api/research/runs/{id}` | Tiến độ, budget và kết quả tạm; không trừ thêm lượt |
| `POST /api/research/runs/{id}/cancel` | Hủy phần công việc chưa chạy |
| `POST /api/research/collection-proposals/{id}/activate` | Áp dụng đề xuất thu thập trong quyền hạn/ngân sách đã thiết lập |

Response có các nhóm trường: `mode`, `interpretedScope`, `coverage`, `findings`, `inferences`, `hypotheses`, `counterEvidence`, `nextActions`, `dataGaps`, `usage`, `status`. Trạng thái cần phân biệt `ready`, `limited`, `insufficient`, `needs_scope`, `running`, `failed`.

Mỗi finding có evidence IDs. Số đếm được server tính trên phạm vi có định nghĩa; model không tự tạo số người, mẫu số hay phần trăm. Model chỉ tham gia diễn giải bằng chứng được cung cấp.

Giữ các API đọc hội thoại và search hiện tại làm lớp bằng chứng. Không thay tất cả endpoint cũ bằng một endpoint tổng hợp trong một lần migration.

## 11. Thứ tự triển khai và mốc nghiệm thu

| Mốc | Công việc | Điều kiện hoàn thành |
|---|---|---|
| **A. Phạm vi và dữ liệu** | Hai chế độ Khám phá, scope/entity resolution, coverage thật, bộ ví dụ đánh giá, chính sách lifecycle | “Ý tưởng kinh doanh” được hướng dẫn; “FPT” không trộn sai đơn vị; thiếu dữ liệu không sinh báo cáo giả |
| **B. Thông tin nhỏ và tổng hợp bài** | Observation đa ý, phân tích tăng dần, thread insight, lưu dependencies/usage | Các mảnh hoàn cảnh–trở ngại–giải pháp được kết nối; mỗi kết luận mở được nguồn; không gọi lại unit còn hợp lệ |
| **C. Trả lời nhanh theo mục tiêu** | Truy hồi nhiều cấp, relevance, gom nhóm, synthesis/verification, màn kết quả mới | Câu trả lời có kết luận trực tiếp và actionable next steps; giữ phản biện; không phụ thuộc chỉ top 10 comment |
| **D. Deep research và thuê bao** | Job nền, budget/reserve/refund, mở rộng quyền Member, dữ liệu bổ sung có kiểm soát | Retry không trừ lặp; không vượt trần khi chạy đồng thời; hủy được; kết quả cũ vẫn đọc được khi job mới chạy |
| **E. Theo dõi và mở rộng** | Cron bổ sung, feedback doanh nghiệp theo thời gian, saved reports, graph theo nhóm | Theo dõi đúng entity, có độ phủ/thời gian so sánh hợp lệ, đo chi phí và hiệu năng trên corpus mục tiêu |

Không dừng ở mốc A rồi gọi là đã giải quyết chất lượng tìm kiếm. Giá trị cốt lõi người dùng yêu cầu được nghiệm thu ở B+C cho **cả hai chế độ**. Giới hạn gói và công việc trả phí phải có trước khi mở các tác vụ mới cho khách hàng thật.

### Bộ tình huống bắt buộc

- Hai comment không chung keyword nhưng cùng khó khăn và hoàn cảnh được nối đúng.
- Hai comment chung keyword nhưng khác vấn đề/khác doanh nghiệp không bị gộp.
- “Tôi cũng vậy” được hiểu theo parent; không tự embedding thành một khó khăn không có đối tượng.
- Một comment vừa báo khó khăn vừa nêu workaround giữ được cả hai giá trị.
- Phản biện, lời khen và trường hợp đã giải quyết không bị loại chỉ để tăng số vấn đề.
- Một bài viral không làm báo cáo tuyên bố nhu cầu phổ biến toàn xã hội.
- Ngôn ngữ tiếng Việt không tự xác định người viết là người Việt hoặc thị trường Việt Nam.
- “Ý tưởng startup IT năm sau” không tự lọc bằng chứng chỉ đăng trong năm sau.
- Thiếu dữ liệu nông nghiệp phải trả thiếu dữ liệu; không lấy các thẻ công nghệ gần nhất lấp vào.
- “Feedback AWS” chỉ dùng phát biểu về đúng entity; “FPT” tách các đơn vị/sản phẩm khi cần.
- Đọc lại báo cáo sau khi nguồn bị sửa/xóa/hết hạn không trả claim stale như còn hợp lệ.
- Câu hỏi/job riêng của người dùng A không xuất hiện qua cache hay API của B.
- Refresh, retry, nhiều tab, cancel và lỗi provider không gây trừ hạn mức hai lần hoặc vượt budget.

Đánh giá chất lượng bằng tập có người review theo hai use case: mức đúng ý truy vấn, hữu ích của tổng hợp, phát hiện được hỗ trợ bởi nguồn, giữ phản biện và không gộp nhầm. Đo thêm latency, chi phí cho một câu trả lời hữu ích, tỷ lệ tái sử dụng phân tích và tỷ lệ câu hỏi thiếu dữ liệu. Số lượng thẻ/embedding tạo ra không phải chỉ số thành công chính.

## 12. Các thông số để cấu hình sau, không cản trở thiết kế

- Giá và số lượt/credits của từng gói, trần chi phí AI tháng/job.
- Danh sách nguồn/cộng đồng ưu tiên và các adapter bổ sung thực sự cần cho thị trường Việt Nam.
- Chính sách lưu dữ liệu theo nguồn và khả năng phân tích lịch sử.
- Bộ đánh giá có người review và ngưỡng chất lượng để công bố.
- Ngưỡng relevance, trọng số xếp ưu tiên và SLO sau benchmark.

Không có mục nào ở đây cho phép hệ thống tự tăng chi tiêu hoặc mở nguồn mới không giới hạn. Có thể triển khai bằng configuration và feature flags, dùng provider giả lập để kiểm tra contract trước khi đánh giá live trong ngân sách được đặt.

## 13. Đối chiếu với code hiện tại

| Thành phần hiện có | Giữ/tận dụng | Phần phải nâng cấp |
|---|---|---|
| `ThreadIntelligence` | Queue, idempotency, evidence checks, usage observer | Chọn mẫu/tiếp tục, tái sử dụng unit, observations đa ý và synthesis theo bài |
| `EvidenceFirstExtraction` | Quote/span và ngăn nhầm dữ liệu thành instruction | Phân loại xã hội/feedback, nhiều ý, tách trích xuất và suy luận |
| `ProblemDiscovery` | Scope/filter, vector query cache, kiểm tra nguồn | Retrieval nhiều cấp, relevance gate, cluster và answer synthesis |
| `ResearchBrief` / `ResearchDashboard` | Counts có scope, phân biệt chưa có score | Kết quả theo nhiệm vụ, analytics trên tập định nghĩa rõ, không chỉ top-k |
| `CollectionSchedules` | Hangfire, audit, backlog/rate budget | Kế hoạch thu thập từ data gap, refresh đối tượng theo dõi, hợp nhất yêu cầu |
| `ContentStore` / `IntelligenceLifecycle` | Xóa/ẩn dữ liệu stale và truy nguyên version | Dependency cụ thể, kết quả đã công bố và lifecycle cho summary/cache |
| `BusinessService` / `BusinessAccess` | Order snapshot, reserve search, role checks | Entitlement đa loại job, ngân sách/ledger, quyền Member cho thao tác nghiên cứu |
| `intelligence.js` / `research.js` / Khám phá | Mở nguồn, bộ lọc, dashboard, inspector | Hai chế độ, query hướng dẫn, báo cáo tổng hợp trước bằng chứng chi tiết |
| Graph và trình đọc hội thoại | Bằng chứng, reply tree, trang 50 comment, theme/motion | Graph nhóm vấn đề và đường đi từ kết luận tới comment |

Trước khi chỉnh các symbol, thực hiện impact analysis theo AGENTS.md và báo phạm vi ảnh hưởng. Đặc tả này chưa thay đổi các symbol hoặc schema nên không phát sinh migration, triển khai dịch vụ hay chi phí AI mới.

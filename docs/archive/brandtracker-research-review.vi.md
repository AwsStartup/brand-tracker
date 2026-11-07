# BrandTracker — rà soát research, 04/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Phạm vi theo yêu cầu: kiểm tra bản “Research-Backed Product & MVP Plan 2026” và chốt thiết kế trước khi triển khai. Đây là rà soát tài liệu và code, chưa phải benchmark mô hình hay nghiên cứu thị trường thực nghiệm. Quyết định triển khai nằm trong [kiến trúc MVP](../architecture/brandtracker-architecture.vi.md).

## Kết luận

Hướng khai thác vấn đề từ hội thoại có cơ sở nghiên cứu. Các paper được nhận diện bên dưới hỗ trợ những thành phần riêng: lọc dữ liệu, kết hợp taxonomy với clustering, phân tích trải nghiệm và đánh giá relevance. Chúng chưa chứng minh toàn bộ Signal Cascade của BrandTracker sẽ cải thiện chất lượng hoặc giảm chi phí trên corpus của project.

Chọn **Thread Intelligence → Problem Discovery → Temporal Intelligence**. Điểm cần kiểm chứng của sản phẩm là: bảo toàn ngữ cảnh reply có giúp tìm đúng vấn đề và bằng chứng hơn so với phân tích comment độc lập hay không; bộ lọc có giảm chi phí mà giữ recall hay không; người nghiên cứu có ra quyết định nhanh hơn hay không.

## 1. Kiểm tra các nghiên cứu trong tài liệu

### R1. CHI 2026 — xác nhận

**Characterizing User-Reported Risks across LLM Chatbots**, Lingyao Li và cộng sự, DOI `10.1145/3772318.3791505`. [ACM](https://doi.org/10.1145/3772318.3791505); [bản tác giả trên arXiv, v1 năm 2025](https://arxiv.org/html/2509.08912v1).

Các số **28.058 posts / 348.231 comments → 4.438 posts / 48.797 comments** khớp phần data preparation. Phương pháp kết hợp khung NIST với topic modeling và knowledge graph cũng được mô tả. Bản preprint và bản CHI có tên khác nhau; khi trích dẫn kết quả nên ghi rõ phiên bản.

**Giới hạn áp dụng:** nghiên cứu giữ comment trên 10 từ và lọc theo chatbot được nhắc đến. Với BrandTracker, áp dụng nguyên xi sẽ mất các reply xác nhận/phản bác ngắn. Quyết định của project: giữ dữ liệu và quan hệ cha, chỉ thay đổi cách phân bổ lượt phân tích. Tỷ lệ dữ liệu bị lọc của paper không phải mức tiết kiệm token đã đo cho project.

### R2. ACL Findings 2026 — xác nhận

**Like a Therapist, But Not: Reddit Narratives of AI in Mental Health Contexts**, Elham Aghakhani và Rezvaneh Rezapour, DOI `10.18653/v1/2026.findings-acl.569`. [ACL Anthology](https://aclanthology.org/2026.findings-acl.569/).

**5.126 posts, 47 cộng đồng** và phương pháp kết hợp LLM với con người khớp công bố. Có thể học cách xây rubric theo lý thuyết và kiểm tra nhãn bằng người. Tuy nhiên, nghiên cứu về trải nghiệm hỗ trợ tinh thần không trực tiếp xác nhận bộ lọc, taxonomy hay ranking cho AI coding tools. Không suy từ paper rằng pipeline keyword → embedding → LLM của project đã được kiểm chứng.

### R3. Urban traffic 2026 — đã nhận diện, xác minh một phần

**Urban traffic evaluation with social media data: A consensus-based LLM negotiation paradigm**, Minxing Li và cộng sự, Transportation Research Part A, DOI `10.1016/j.tra.2026.104980`. [Trang nhà xuất bản](https://www.sciencedirect.com/science/article/pii/S0965856426001217); [thông báo và mô tả nghiên cứu từ Tongji University](https://tjjt.tongji.edu.cn/info/1101/11898.htm).

Nguồn tác giả xác nhận hướng dùng social media, truy xuất bằng từ khóa và cơ chế nhiều LLM thảo luận để thống nhất đánh giá. Trang toàn văn nhà xuất bản không mở ổn định trong lần kiểm tra này; chưa kiểm tra độc lập toàn bộ kết quả và chi phí. Vì vậy không dùng các con số hiệu quả của nghiên cứu làm căn cứ cam kết sản phẩm. Hai model đồng thuận cũng chưa thay được nhãn chuẩn do người đánh giá.

### R4. Web-agent filtering 2026 — xác nhận preprint, bằng chứng gián tiếp

**Improving LLM-based Autonomous Web Agents with Filtering**, Zhitong Guo và cộng sự. [arXiv:2609.27770](https://arxiv.org/abs/2609.27770).

Mô tả DeBERTa, T5, ColBERT để lọc phần tử HTML khớp tài liệu. Đây là tác vụ chọn phần tử cho web agent, khác với xác định vấn đề trong hội thoại. Có thể viện dẫn như động lực cho việc chọn ngữ cảnh trước khi suy luận; không xem đây là bằng chứng trực tiếp rằng Signal Cascade có hiệu quả trên Reddit/YouTube. Trạng thái đã xác minh ở đây là preprint, chưa xác nhận một venue phản biện.

### R5. ACM TOIS 2026 — xác nhận và bổ sung tên paper

**On the Use of LLMs for Relevance Labelling**, Marwah Alaofi, Paul Thomas, Falk Scholer và Mark Sanderson, TOIS 44(4), DOI `10.1145/3788872`. [Trang nhóm tác giả Microsoft Research](https://www.microsoft.com/en-us/research/publication/on-the-use-of-llms-for-relevance-labelling/).

Nghiên cứu ghi nhận ảnh hưởng của query terms, khả năng phân biệt và bias giữa hệ thống. Đồng thời, tác giả cũng báo cáo mức tương quan cao với đánh giá của người trong xếp hạng hệ thống. Kết luận cân bằng: LLM judge hữu ích cho hỗ trợ kiểm tra, nhưng không làm nhãn chuẩn duy nhất. Paper không chứng minh rằng mọi LLM đều không thể đánh giá relevance.

### R6. SIGIR 2026 — xác nhận

**When LLM Judges Inflate Scores: Exploring Overrating in Relevance Assessment**. [Bản tác giả](https://hangli.me/files/sigir2026-judge.pdf); [arXiv:2602.17170](https://arxiv.org/abs/2602.17170).

Phù hợp với cảnh báo về chấm relevance quá cao, confidence và tín hiệu bề mặt. Quyết định cho project: không biến confidence do LLM tự trả thành xác suất đúng; không dùng cùng một model vừa tạo kết quả vừa làm trọng tài duy nhất. Cần tập kiểm tra người gán nhãn, ví dụ phủ định và passage có từ khóa nhưng không đáp ứng câu hỏi.

### R7. PLOS One 2026 — xác nhận, cần thu hẹp suy luận

**What gets Redditors talking? Predicting discussion initiation and size on Reddit**, Cara Lynch và Giacomo Livan, DOI `10.1371/journal.pone.0344782`, công bố 14/05/2026. [Toàn văn PLOS](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0344782).

Nghiên cứu dùng đặc trưng văn bản, thời gian, domain, author và SHAP trên ba cộng đồng. Đối tượng dự đoán là việc phát sinh thảo luận và kích thước thread. Đây không phải mô hình dự đoán nhu cầu trả tiền, độ nghiêm trọng của pain hay tăng trưởng thị trường. Project có thể sử dụng conversation metrics như đặc trưng quan sát, nhưng phải đánh giá lại ý nghĩa của chúng cho problem discovery.

### R8. LLM-assisted pseudo-relevance feedback — xác nhận mô tả

**LLM-Assisted Pseudo-Relevance Feedback**. [arXiv:2601.11238](https://arxiv.org/abs/2601.11238); [bản tác giả ECIR 2026](https://www.dc.fi.udc.es/~david/publications/ecir2026-otero-et-al.pdf).

Paper lọc tập top-k trước khi ước lượng RM3, nhằm hạn chế topic drift. Cơ chế này là ứng viên thử nghiệm cho query expansion, không phải lý do buộc mọi kết quả semantic phải qua bộ lọc keyword. Giữ query gốc trong retrieval và đo riêng tác động của expansion.

## 2. Các claim cần diễn đạt lại

| Claim trong kế hoạch | Cách dùng trong BrandTracker |
| --- | --- |
| Signal Cascade có research support | Có các thành phần được nghiên cứu; hiệu quả của tổ hợp là giả thuyết cần thực nghiệm |
| Tích hợp này chưa thấy nơi khác | Chưa đủ để khẳng định novelty; lần rà soát này không phải systematic literature review hoặc khảo sát đối thủ đầy đủ |
| Nhiều người xác nhận độc lập | Chỉ biết account/thread khác nhau; sự độc lập thống kê hoặc con người duy nhất chưa được xác minh |
| Verify everything | Kiểm tra được schema, quote, version, quyền truy cập; không tự động bảo đảm diễn giải semantic đúng |
| Negative sentiment → pain | Cần phân biệt trải nghiệm, trích dẫn, châm biếm, phỏng đoán, lỗi đã khắc phục và nhu cầu chưa đáp ứng |
| Growth → emerging problem | Cần cửa sổ và độ phủ có thể so sánh; thay đổi budget/cách lấy mẫu có thể làm volume tăng |
| Có nhiều complaint → ý tưởng startup tốt | Chỉ tạo giả thuyết cơ hội; chưa xác nhận nhu cầu trả tiền hoặc khả năng thương mại |

Các score 0.88, tăng trưởng 47% và funnel 1.000 → 85 trong bản kế hoạch là minh họa, không đưa vào dashboard như kết quả đo.

## 3. Kiểm tra công nghệ và dữ liệu nguồn

**SQL Server:** tài liệu Microsoft phân biệt `VECTOR`/vector functions đã GA với approximate vector indexes/search còn preview trên SQL Server 2025. Không nên gọi toàn bộ vector support là preview. [Microsoft vector overview](https://learn.microsoft.com/en-us/sql/sql-server/ai/vectors?view=sql-server-ver17), [FAQ](https://learn.microsoft.com/en-us/sql/sql-server/ai/vectors-frequently-asked-questions?view=sql-server-ver17).

**Môi trường project:** truy vấn read-only ngày 04/10/2026 trả `ProductVersion=15.0.2170.1`, `Express Edition (64-bit)`, Full-Text installed = 0. Đây là SQL Server 2019; `compose.yaml` lại khai báo SQL Server 2022. Vì vậy thiết kế tiếp theo phải chạy được trên baseline relational hiện có, không gọi hàm vector native ngay.

**AWS RDS:** trang version policy chính thức có SQL Server 2025 trong danh sách hỗ trợ. Điều này xác nhận hướng triển khai, chưa chứng minh mọi extension/tính năng vector, edition hoặc region của cấu hình dự kiến đều dùng được. Chốt cloud deployment sau feature test trên engine cụ thể. [AWS version policy](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.VersionPolicy.html).

**Reddit:** ngày sửa đổi trong tài liệu khớp trang chính thức: Data API Terms 20/07/2026; Developer Terms 24/03/2026. Điều khoản yêu cầu cách truy cập được phép và không mặc nhiên cấp quyền huấn luyện AI trên User Content. Khả năng tải qua public endpoint/archive không tự xác nhận quyền sử dụng cho mọi mục đích. Phân tích inference cũng cần đối chiếu use case và điều khoản áp dụng; không suy rằng “không training” đồng nghĩa mọi xử lý đều được phép. [Data API Terms](https://redditinc.com/policies/data-api-terms), [Developer Terms](https://redditinc.com/policies/developer-terms).

Quyết định thiết kế: giữ provenance, quyền xử lý theo nguồn, expiry và đường xóa dữ liệu phụ thuộc. TTL 24 giờ hiện có là cấu hình prototype, không phải chứng nhận tuân thủ đầy đủ và cũng không đủ cho nghiên cứu 30–90 ngày nếu không có chính sách corpus phù hợp.

## 4. Thiết kế đánh giá trước khi tuyên bố cải thiện

Đề xuất một pilot 300 conversation units, lấy theo thread, có cả nội dung ngoài chủ đề và trường hợp không có vấn đề. Đây là kích thước khởi đầu để phát hiện lỗi, không phải bảo đảm độ tin cậy thống kê. Tách train/dev/test theo thread; gom bản live/archive, crosspost và near-duplicate vào cùng split để tránh leakage. Thêm tập VI-query → EN-evidence và nguồn YouTube thiếu timestamp.

Rubric gồm relevance, problem present, loại vấn đề, audience/job, stance, self-report, evidence span, solution/outcome và unknown. Hai người gán nhãn độc lập ít nhất một phần tập dữ liệu, xử lý bất đồng; báo cáo agreement. Lấy mẫu cả phần bị loại để đo false negative, không chỉ kiểm tra những gì model đã giữ.

| Thử nghiệm | Giữ cố định | Đo |
| --- | --- | --- |
| LLM-only và quality/candidate filtering | Model, prompt, corpus, budget | Recall vấn đề, precision, token, latency, lỗi schema |
| Comment độc lập và có ancestor context | Cùng anchor comments | Hiểu đúng reply ngắn, phủ định, gán evidence sai |
| Keyword và hybrid | Cùng tập query có qrels người đánh giá | Recall@k, nDCG@10, Precision@10, latency |
| Taxonomy và taxonomy + clustering | Cùng mentions đã kiểm tra | Ghép sai pain, tách sai cluster, singleton, ổn định khi rerun |
| Bỏ/giữ conversation signals | Cùng retrieved candidates | Thay đổi ranking và hữu ích với người nghiên cứu |

Không ép mọi thử nghiệm thành một chuỗi: semantic relevance và conversation context là hai biến riêng cần kiểm tra. Chọn ngưỡng trên dev, khóa trước test; báo cáo uncertainty theo thread và kết quả theo từng ngôn ngữ/nguồn. Cost dùng usage thực của provider và giá phiên bản đã ghi nhận; tách latency index và query.

**Điều kiện kỹ thuật bắt buộc:** không xuất quote sai ID/version/offset; không trả nội dung đã hết hạn hoặc bị suppress; không đếm lại cùng một evidence; không gán năm giả. Đây là acceptance checks, không phải tuyên bố “AI chính xác 100%”. Mục tiêu chất lượng semantic chỉ chốt sau pilot; hiện chưa có kết quả đủ để chọn model thắng cuộc.

# Đánh giá chất lượng nghiên cứu tiếng Việt

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Triển khai 11/10/2026. `tools/research-evaluation/quality.py` chạy offline trên kết quả đã ghi và nhãn đánh giá; không gọi AI, không crawl, không đọc SQL hoặc credentials. Mục đích là đo riêng **tìm bằng chứng**, **kết luận được hỗ trợ**, **độ phủ câu hỏi**, **biết từ chối khi thiếu dữ liệu** và **lỗi thực thi**. Không thay một bộ đo bằng số lượt like hoặc tỷ lệ khách bấm Hữu ích.

## Chạy ngay

```powershell
python -m unittest discover -s tools/research-evaluation -v
python tools/research-evaluation/quality.py --cases evaluation/research-quality/vi-synthetic-cases.json --runs evaluation/research-quality/vi-synthetic-runs.json --output artifacts/research-quality/synthetic-report.json --k 3
```

Sáu ca tiếng Việt **tự tạo** gồm startup/teencode, reply phủ định phải đọc parent, phản chứng ít like, nhầm thương hiệu, câu hỏi thị trường không có đủ dữ liệu, suy luận nhu cầu và giả thuyết sản phẩm. File runs cũng **tự tạo**, cố ý có câu sai để kiểm tra công cụ phát hiện lỗi. Đây không phải output của model đang chạy, dữ liệu khách thật, kết quả benchmark production hoặc nhãn do người độc lập xác nhận. Mọi báo cáo giữ nguồn nhãn; không đổi `synthetic` thành `human-adjudicated` khi chưa có quy trình đánh giá thật.

## Hợp đồng dữ liệu

`cases` là danh sách gồm `id`, `question`, `slice`, `label_source`, `split` (`development` hoặc `test`), `group_ids`, `answerable`, `required_aspects`, `judgments`. Xem hai file mẫu để bắt đầu. `context` trong fixture giúp người đọc kiểm tra bài/parent nhưng không được scorer tự suy thành nhãn đúng.

- `group_ids`: ID ổn định của hội thoại **và cụm sao chép** liên quan. Cùng một group hoặc evidence ID không được xuất hiện ở hai split. Kiểm tra toàn bộ cases trước khi lọc `--split test`; không bỏ qua phần development khi tìm rò rỉ. Công cụ không tự phát hiện các bản copy chưa được gán cùng group, chia thời gian sai hoặc việc người phát triển đã xem tập test.
- `judgments`: content ID → mức 0–3, kế thừa thang truy hồi hiện có: không liên quan / một phần / đúng vấn đề / bằng chứng trực tiếp cụ thể. Trả về chưa gán nhãn được tính gain 0 và báo số lượng riêng. Một ca không đủ trả lời vẫn có thể có comment liên quan: câu hỏi **tỷ lệ toàn quốc** không được trả lời bằng vài người muốn mua sản phẩm.
- `required_aspects`: những ý bắt buộc cho câu trả lời. Ca `answerable=true` phải có ít nhất một ý và bằng chứng dương; ca không đủ trả lời để danh sách ý trống. Gán `answerable` theo phạm vi câu hỏi và dữ liệu, không theo việc AI có viết được đoạn văn.
- Mỗi run ứng với đúng một case ở split được chọn. `ranked_ids` là thứ tự truy hồi **thật trước tổng hợp**, không suy từ thứ tự trích dẫn trong câu trả lời. ID phải khớp namespace/source trong cases, không ghép nhầm comment cùng số ID ở hai nền tảng. `latency_ms` có thể null; không chấp nhận NaN, infinity, số âm hoặc boolean.
- `answer.abstained` là boolean; nếu từ chối thì `claims=[]`. Nếu trả lời, tách kết luận thành các claim với ID duy nhất, `kind=evidence/inference/hypothesis`, `citation_ids`. Nên giữ thêm `text` để người đánh giá đọc; report không sao chép text hoặc câu hỏi.
- `review.source` nêu cách gán nhãn. `review.claims` chứa `id` và `supported=true/false/null` của claim evidence/inference. Bỏ review hoặc null nghĩa là **chưa biết**, không tự được điểm đúng. `covered_aspects` là các ID ý mà reviewer xác nhận đã được giải đáp; bỏ trường này nghĩa là chưa đánh giá độ phủ, `[]` nghĩa là đã đánh giá nhưng chưa bao phủ ý nào.
- Run timeout/lỗi phải giữ trong mẫu: `execution_status="failed"`, `answer=null`, `review=null`, `ranked_ids` giữ phần truy hồi đã ghi hoặc `[]`. Lỗi không được ngụy trang thành từ chối đúng. Run bình thường có thể ghi `execution_status="complete"` (mặc định để tương thích mẫu).

Nếu dùng câu trả lời BrandTracker, người chuẩn bị dữ liệu tách `findings[].observation`, `inference`, `hypothesis` và cả `overview` có khẳng định thành claim; liên kết `evidence` và `counterEvidence` về ID nội dung, giữ quote/context cho reviewer. **API hiện chưa xuất trace đầy đủ thứ tự mọi candidate truy hồi**, nên không lấy các citation đã chọn làm toàn bộ ranked list để báo recall production. Thu trace đúng hoặc chỉ đánh giá câu trả lời với giới hạn được ghi rõ trước khi so sánh retrieval.

## Cách đọc báo cáo

| Chỉ số | Mẫu số / cách tính | Giới hạn |
|---|---|---|
| Recall@k, nDCG@k | Kế thừa scorer truy hồi trên judgments của từng câu | Không đo đáp án cuối; recall null nếu không có evidence dương |
| Claim support rate | Số claim được xác nhận hỗ trợ / số claim đã được đánh giá true hoặc false | Bắt buộc đọc cùng review coverage; thiếu review không được mặc định đúng |
| Claim review coverage | Số claim đã đánh giá / tổng claim evidence + inference | Hypothesis báo riêng, không tính là sự thật đã xác minh |
| Citation coverage | Claim evidence + inference có citation / tổng các claim đó | Có citation không chứng minh kết luận đúng; report báo ID ngoài truy hồi/chưa gán nhãn |
| Mean aspect coverage | Trung bình số ý đã bao phủ / số ý yêu cầu, trên các ca có review độ phủ | Report ghi số ca đã review; không gộp unknown thành 0 hoặc 1 |
| False abstention rate | Từ chối / ca có thể trả lời đã chạy xong | Không gồm execution failed; phải đọc completion rate |
| Unsafe answer rate | Trả lời / ca không đủ dữ liệu đã chạy xong | Không đánh đồng có comment liên quan với đủ căn cứ trả lời |
| Completion rate | Ca chạy xong / toàn bộ ca, kể cả lỗi | Không bỏ câu timeout hoặc lỗi khỏi mẫu |

`supported=true` phải có citation đã truy hồi và được gán relevance dương. Đây là kiểm tra nhất quán tối thiểu, **không phải kiểm chứng ngữ nghĩa tự động**. Reviewer cần đọc quote, parent, phủ định, thời gian, thương hiệu, phản chứng; phải kiểm tra độ mạnh của suy luận. Không cho gán supported cho hypothesis như một sự thật đã chứng minh.

Có kết quả riêng cho từng slice và từng case. File báo cáo chứa SHA-256 của hai file đầu vào để đối chiếu lần đo, không chép raw text, mật khẩu hay cookie. SHA không chứng minh nhãn đúng hoặc nguồn dữ liệu hợp lệ. Dữ liệu thật và raw output giữ dưới `artifacts/` hoặc kho nội bộ, không commit vào fixture công khai. Không có ngưỡng tự động tuyên bố production pass từ sáu ca tự tạo.

## Kế hoạch thực hiện tiếp

Đã triển khai công cụ [đối chiếu tổng hợp A/B](paired-synthesis-evaluation.vi.md): chuẩn bị hai phương án, phiếu HTML offline, nhãn hai reviewer và báo cáo giữ missing/disagreement là unknown. Đây là công cụ phục vụ QUALITY-03; chưa hoàn thành đánh giá pilot hoặc thu trace production.

1. **QUALITY-02 — trace có thể tái lập:** đã có [trace truy hồi và lấy mẫu](research-retrieval-trace.vi.md) và [snapshot nguồn/adapter chấm retrieval](../operations/retrieval-source-evaluation.vi.md), quyền owner, checkpoint, rank, nguồn đúng phiên bản, cache trỏ bản gốc. Tải file không phát sinh call/quota. Scorer tách đơn vị bài/comment và pool đã quan sát; cần nhãn review thật để tính điểm. Chưa tái lập toàn bộ prompt hoặc đo retrieval toàn corpus từ dữ liệu này.
2. **QUALITY-03 — đánh giá pilot:** bắt đầu một mẫu vừa đủ để hai người đọc độc lập, phủ cả Startup/Feedback và các lỗi ở fixture; thống nhất relevance, answerable và aspects trước khi đọc output hệ thống. Chia theo bài/copy/thời gian; giữ test riêng; chưa ấn định con số accuracy mục tiêu trước baseline. Báo bất đồng, phạm vi nguồn và số ca đã gán nhãn.
3. **COST-02 — budget thực thi:** đo browser seconds/request theo nguồn, liên kết live→crawl→AI, dự toán và reserve đủ quyền trước chạy; kiểm tra retry/cache không tính hai lần, không giả chi phí thiếu thành 0.
4. **RELEASE-02 — staging:** CI SQL và browser trên môi trường sạch, worker capability, lưu khóa, restore, lịch chạy dài ngày; sau đó mới thử SMTP/payment thật và chốt phạm vi gói bán.

QUALITY-01 của đợt này là **công cụ chấm và kiểm tra hợp đồng dữ liệu**, đã triển khai; chưa hoàn thành nhãn pilot hoặc trace production. Mỗi hạng mục tiếp theo phải có commit riêng, kiểm thử và biên bản kết quả/giới hạn.

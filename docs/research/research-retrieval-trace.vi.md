# QUA-01 — dấu vết truy hồi và lựa chọn bằng chứng

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Triển khai 12/10/2026 theo [audit và kế hoạch sản phẩm](../archive/system-audit-and-product-plan-2026-10-12.vi.md). Trace giúp giải thích các điểm mất thông tin trước câu trả lời: bài không vào cửa sổ ứng viên, bài không được model chọn, comment không được sampler chọn, hoặc comment được chọn nhưng không còn chỗ trong ngân sách văn bản.

## Cách sử dụng

Đăng nhập → Khám phá → Lịch sử tìm kiếm & phân tích → **Tải trace** ở lượt Tổng hợp AI. Tải file JSON là thao tác đọc dữ liệu đã lưu; không chạy lại truy hồi, gọi AI/embedding, crawl hoặc sử dụng quota. Có thể tải trace của lượt lỗi nếu đã ghi được một giai đoạn và nguồn còn hợp lệ.

API: `GET /api/account/research-traces/{id}`. Cần session và đúng owner; Admin cũng không được dùng ID của tài khoản khác. Phản hồi có `Cache-Control: no-store`. Route này thuộc chế độ tài khoản/business; không mở export chung cho workspace local không đăng nhập.

Lượt dùng cache trỏ đến trace của lượt gốc. File có `receiptId`, `originalRunId`, `cached` và `executionState`; không tính cache thành lần truy hồi độc lập. Lượt cũ trước migration, tổng hợp từ các kết quả đã lưu, hoặc tác vụ dừng trước khi truy hồi xong có thể chưa có trace. Không dựng lại thứ hạng từ citation hoặc dữ liệu hiện tại.

## Nội dung ghi nhận

| Phần | Trường và cách hiểu |
|---|---|
| `retrieval` | Mode thực thi, số lexical posts/vector mentions/local documents, phần chưa lập chỉ mục và nguyên nhân suy giảm |
| `posts` | ID/version/hash, rank theo lexical/mention/local, tổng RRF, rank fusion và rank trong catalog; quyết định theo từng giai đoạn |
| `seeds` | Comment seed thực tế, rank trong seed list của từng bài, các đường đã trả về nó |
| `catalogExamples` | Các comment mẫu dùng trong catalog chọn bài, gồm cả mẫu phổ biến; thứ tự trong từng bài |
| `comments` | Mẫu CPU đã xét, điểm ưu tiên/role theo rule, specificity/experience/reasoning/actionability, nhánh/reply/trùng và tín hiệu tương tác, context completeness lúc chọn, rank được chọn và trạng thái đóng gói |
| `packed` | ID/version/hash, field title/body, độ dài đoạn, dấu hiệu bị cắt, vai trò bài/comment/cha trong mẫu cuối |
| Metadata | Phiên bản schema/trace/answer/comment method, thời điểm bắt đầu trace và cập nhật checkpoint |

Rank là thứ tự một đường truy hồi/selection; không phải xác suất đúng, nhãn relevance hay độ tin cậy. Rank lexical/mention/local ở đây là **rank bài sau khi gom nhóm**, không phải cosine của từng vector. Không có score cosine gốc, logit model hoặc toàn bộ câu lệnh model trong file này. RRF giữ công thức hiện có của pipeline; không thay thuật toán hoặc tăng cửa sổ vì thêm trace.

Các checkpoint được ghi vào SQL trước bước AI tiếp theo:

1. `Retrieved`: đã truy hồi được ứng viên; kể cả corpus rỗng.
2. `CatalogPrepared`: đã chuẩn bị catalog và các ví dụ cho bước chọn bài.
3. `CatalogSelected`: model đã trả lựa chọn bài hợp lệ; lựa chọn rỗng cũng được lưu.
4. `SamplePacked`: đã chọn/đóng gói comment và cha trước tổng hợp.

Checkpoint cuối không chứng minh tác vụ hoàn tất. Ví dụ `SamplePacked` + `Failed` nghĩa đã chuẩn bị input nhưng một bước AI/validation sau đó lỗi. Nếu retrieval chưa hoàn tất, chưa có checkpoint để xuất. Kết quả verifier/final citations nằm trong câu trả lời đã lưu, không suy ra từ `packed`.

### Quyết định lựa chọn

| Decision | Ý nghĩa |
|---|---|
| `CatalogCandidate` | Bài đã vào catalog, chưa có lựa chọn model |
| `OutsideCandidateWindow` | Có rank trong một đường truy hồi nhưng không vào cửa sổ catalog |
| `SelectedByModel` / `NotSelectedByModel` | Quyết định của bước chọn bài, không phải nhãn của người đánh giá |
| `NotSelectedBySampler` | Comment đã được xét nhưng không được chọn làm anchor/reply trong budget |
| `Packed:anchor`, `Packed:connected-reply`… | Đã chọn và có đoạn trong input tổng hợp |
| `Packed:AncestorContext` | Không được chọn làm anchor nhưng được đưa vào để hiểu comment con |
| `SelectedButNotPacked` | Đã chọn nhưng không có field văn bản được đưa vào input, ví dụ hết ngân sách |

`contextComplete` trong comment là kết quả lúc sampler xét pool; `packed` thể hiện field cuối đã đưa vào. Hai phần có thể khác nhau khi cha được tải thêm sau bước chọn. Không lấy nhãn context ban đầu thay cho kiểm tra nội dung cha trong mẫu cuối.

## Phạm vi, an toàn và lưu trữ

- Bảng riêng `ResearchTraceRow`, khóa `RunId`, FK restrict tới receipt. Migration chỉ thêm bảng, không đổi/xóa dữ liệu crawl. Không sửa cấu trúc `ResearchAnswerRun` hoặc cache cũ để gắn trace.
- Tối đa 240 bài có rank/candidate, 144 seed, 96 catalog example, 9.000 comment mẫu và 1.000 field packed; payload tối đa 8 MB. Thực tế sampler hiện quét 2.000 comment/bài cộng seed trên tối đa 4 bài. Trace công bố `poolLimited` và số comment Available để không coi mẫu là toàn bài.
- Chỉ lưu metadata/ID/hash, không lưu raw comment, prompt, vector, email tác giả, cookie hoặc khóa API. Export có câu hỏi của chủ lượt nghiên cứu; cần xem lại trước khi chia sẻ file ra ngoài.
- Không ghi một record cho mọi nội dung ngoài cửa sổ; không giả nhãn bị loại cho phần chưa được đọc. `recheckedExcludedPosts` cho biết số ID ở cửa sổ rank đã không còn đủ điều kiện khi kiểm tra lại; không xuất ID của nội dung đã không khả dụng.
- Hash dùng phiên bản observation gồm văn bản/ngữ cảnh, score/metrics và raw payload. Khi xuất, kiểm tra **mọi** ID trong trace, cả comment không được chọn và ví dụ catalog, bằng transaction RepeatableRead và truy vấn theo nhóm 256.
- Nội dung gỡ/expired/suppressed, sửa văn bản/ngữ cảnh hoặc thay tương tác sẽ làm export trả 409. Không dùng phiên bản hiện tại thay cho trace cũ. Trace vẫn được giữ nội bộ như metadata; không mở lại qua API khi không còn hợp lệ.
- Cache chỉ có receipt liên kết tới bản gốc, không nhân bản trace hoặc chạy lại AI khi tải. Trace không được cache công khai giữa các owner.

Việc đọc/gán nhãn tác vụ tương tác cần snapshot đúng thời điểm. Từ chối trace sau thay đổi là lựa chọn thận trọng cho đợt này; chưa có lưu đầy đủ các phiên bản văn bản cũ để tiếp tục đánh giá một bản đã thay đổi. Việc không tự xóa dữ liệu crawl mới vẫn được giữ.

## Dùng để chẩn đoán và đánh giá

1. Cùng câu hỏi, xem mode/fallback, available và candidate limit trước khi kết luận “semantic không tìm đúng”.
2. Kiểm tra bài đúng nằm ở đâu: ngoài cửa sổ, không được model chọn hay chưa được truy hồi.
3. Trong bài đã chọn, tìm comment giá trị trong pool; phân biệt sampler không chọn với ngân sách không đóng gói.
4. Nếu nguồn đã ở packed mà kết luận vẫn sai, kiểm tra synthesis/verifier và citation thay vì điều chỉnh retrieval.
5. Cho reviewer gán relevance/answerability/aspect trên snapshot nguồn. Không dùng `SelectedByModel`, `Priority` hoặc final citation làm gold labels.

Đợt trace đầu cung cấp dữ liệu kiểm tra **cửa sổ truy hồi và lấy mẫu hiện tại**. Cập nhật tiếp 12/10/2026: đã có [snapshot nguồn và adapter chấm retrieval](../operations/retrieval-source-evaluation.vi.md), vẫn cần hai người review, phân xử và tập pilot thật. Chưa ghi score từng chunk/vector hoặc chấm claim support từ trace. Kế thừa công cụ [gán nhãn](../operations/source-annotation.vi.md), [agreement](../operations/source-agreement.vi.md) và [quality scorer](research-quality-evaluation.vi.md); tách metric bài/seed/sampler/claim support, không gom thành một điểm accuracy.

## Kiểm chứng

`ResearchTraceTests` kiểm tra thứ hạng/RRF và bài ngoài cửa sổ, origin local semantic, sampler/packing/text budget, fail trước chọn bài và sau packing, cache không tạo trace mới, owner/no-store/quota, dữ liệu thay đổi ngoài mẫu đã chọn, nội dung suppressed và hơn 2.100 ID được kiểm tra theo trang.

`research-trace-ui.cjs` kiểm tra tải JSON chỉ dùng GET, lượt Failed, báo lỗi stale/missing, escape câu hỏi và mobile. `research-history-ui.cjs` kiểm tra hồi quy lịch sử/cache/pagination. Các model trong test là mock; không dùng kết quả test này làm benchmark chất lượng model thật.

Kết quả 12/10/2026: **611/611 test .NET/SQL/HTTP đạt** ở lượt hồi quy toàn bộ đầu tiên. Sau bổ sung catalog checkpoint/thành phần điểm và các ca semantic thuần, text budget, lỗi chọn bài, nhóm liên quan trên bản cuối **53/53 đạt, 0 skip**, gồm 10 test trace. Hai bộ Playwright trên đều đạt trên bản cuối. Biên bản: `artifacts/retrieval-trace/retrieval-trace.trx` và `retrieval-trace-final.trx`.

Migration `20261012032233_ResearchRetrievalTrace` đã áp dụng ở SQL local; trước khi có tác vụ nghiên cứu mới, bảng trace có 0 dòng. API Release được chạy lại và readiness trả 200. Không gọi model thật hoặc chạy nghiên cứu tính phí chỉ để tạo trace mẫu trong kho người dùng. GitNexus detect_changes báo HIGH cho 11 luồng; đã rà diff và chạy hồi quy truy hồi/tổng hợp/quyền/cache. Các symbol mới chưa có trong index nên còn cần đọc mã trực tiếp khi đánh giá ảnh hưởng.

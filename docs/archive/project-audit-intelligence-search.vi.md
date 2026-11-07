# Kiểm tra BrandTracker: chức năng hiện có, chất lượng phân tích và tìm kiếm

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày kiểm tra: **07/10/2026**, khoảng 16:50–16:56, UTC+7. Phạm vi: mã nguồn hiện tại tại `D:\APP\laragon\www\problem`, cấu hình local đã lọc thông tin nhạy cảm, dữ liệu SQL đọc trực tiếp và các kiểm thử liên quan.

Định hướng nâng cấp sau khi chủ sản phẩm trả lời các câu hỏi: [đặc tả hai luồng Ý tưởng startup và Phản hồi doanh nghiệp](../product/brandtracker-research-product-spec.vi.md). Tài liệu đó mô tả thiết kế tiếp theo, không thay đổi các kết luận về hiện trạng trong báo cáo này.

## 1. Kết luận chính

**Cảm giác “phân tích không đưa ra được vấn đề chung” có cơ sở trong thiết kế và dữ liệu hiện tại.** Hệ thống đã có phần thu thập, phân loại từng nội dung, lưu bằng chứng và tìm kiếm vector. Nhưng chưa có một quy trình hoàn chỉnh biến các comment thành các nhóm vấn đề có tên rõ ràng, kết luận cấp bài viết và thứ tự ưu tiên đáng tin cậy.

Các phát hiện quan trọng:

1. Lượt bạn hỏi được tìm thấy chính xác trong SQL: **20/95 nội dung đủ điều kiện đã xử lý, tương đương 21,1%**. Có 75 nội dung đủ điều kiện chưa được xử lý trong lượt này.
2. **19 thẻ không phải 19 vấn đề độc lập.** Chúng gồm 9 thẻ mang nhãn `ReportsProblem`, 8 câu hỏi và 2 phản biện. Những nhãn này cũng chưa được người đánh giá xác nhận.
3. Pipeline đang chạy là **v9 extractive**: lấy lời gốc làm nội dung thẻ và gắn nhãn. Nó không viết bản tổng hợp vấn đề của cả bài. Từ “diễn giải vấn đề” trên giao diện chưa phản ánh đúng cách làm này.
4. Có analytics đếm nhãn ở màn tìm vấn đề, nhưng chỉ trên **các kết quả được trả về**, mặc định tối đa 10. Chưa có analytics tổng hợp đầy đủ cho toàn bài hoặc toàn kho.
5. `OpportunityScore`, `GrowthPercent`, `Confidence` trong bản tổng hợp vẫn để `null`. Các trọng số đang hiển thị là khung đề xuất, chưa phải mô hình chấm điểm đã vận hành.
6. **Kho SQL tại thời điểm kiểm tra chỉ có 19 mentions và 19 embeddings, đều từ một bài.** Có 9 lượt cũ đã `Obsolete`. Kho ngữ nghĩa nhỏ hơn rất nhiều so với kho hội thoại.
7. Tìm kiếm hybrid là thật, nhưng không có ngưỡng loại kết quả quá yếu và chưa có bước kiểm tra mức liên quan sau truy hồi. Với kho rất nhỏ, một câu hỏi không liên quan vẫn có thể nhận các kết quả “gần nhất trong kho”.
8. Có dấu hiệu gắn nhãn sai trên chính dữ liệu này. Kiểm tra trích dẫn khớp nguồn không bảo đảm diễn giải hay nhãn đúng về nghĩa.

**Hướng nâng cấp phù hợp:** cải thiện nhãn và độ phủ → tổng hợp vấn đề cấp bài → gom nhóm bằng chứng → tìm kiếm có kiểm soát độ liên quan → chấm ưu tiên với công thức và bằng chứng rõ ràng. Chỉ đổi model hoặc làm graph đẹp hơn chưa giải quyết được các thiếu hụt này.

## 2. Phương pháp kiểm tra và giới hạn

- Dùng GitNexus `query` và `context` để lần theo luồng; đối chiếu trực tiếp với mã nguồn đang có, kể cả các thay đổi chưa commit.
- Đọc SQL bằng các câu `SELECT`: lượt phân tích, trạng thái unit, nhãn, số lượng vector, trạng thái nội dung. Không sửa dữ liệu ứng dụng.
- Đọc chọn lọc cấu hình: provider, model, budget, chế độ search. Không đưa API key, mật khẩu hoặc chuỗi kết nối vào báo cáo.
- Build bản kiểm thử riêng: **0 lỗi, 0 cảnh báo**.
- Chạy **49 tests, đạt 49, bỏ qua 0** thuộc `IntelligenceTests`, `EvidenceFirstTests`, `DiscoveryLayerTests`, `ResearchTests`, `ResearchDashboardTests`. SQL tests dùng database test riêng; provider trong tests là giả lập.
- Kết quả máy: intelligence-audit.trx (`../artifacts/audit-tests/intelligence-audit.trx`, artifact lịch sử không được lưu trong Git).
- Không gọi AI trả phí mới, không chạy crawl mới, không đo benchmark truy vấn thật end-to-end trong lượt kiểm tra này. Vì chưa có câu truy vấn cụ thể bạn từng thấy sai, báo cáo không kết luận chính xác chế độ tìm kiếm của lượt đó.
- Các nhận xét về nhãn bên dưới là rà soát định tính một số ví dụ thật, **không phải tỷ lệ chính xác trên toàn bộ corpus**.
- Chức năng tài khoản/thanh toán/thu thập được kiểm kê theo route và mã xử lý; không coi đó là nghiệm thu thanh toán hay mọi nguồn mạng xã hội đang chạy live.

## 3. “Vấn đề và bằng chứng” hiện dùng để làm gì?

Chức năng này tạo một lớp dữ liệu có cấu trúc trên nội dung hội thoại để:

- Giữ các phát biểu có thể liên quan tới khó khăn, nhu cầu, câu hỏi, giải pháp, đồng tình hoặc phản biện.
- Gắn loại vấn đề (`Cost`, `Performance`, `UX`…), thái độ hội thoại và cảm xúc.
- Trích các phát biểu rõ ràng về nhu cầu, giải pháp, tác động, sản phẩm/tổ chức.
- Lưu bằng chứng có ID nội dung, phiên bản, vị trí trong văn bản và liên kết nguồn.
- Tạo embedding cho từng thẻ để tìm gần nghĩa và liên kết các bằng chứng trên graph.

Ví dụ: “Tôi mất một giờ mỗi ngày nhập lại hóa đơn” có thể được lưu thành một thẻ nêu khó khăn, kèm nhãn quy trình và bằng chứng về thời gian. “Tôi dùng script để xử lý” có thể là giải pháp; “Bên tôi không gặp” là phản biện. Ba phát biểu có thể liên quan cùng một vấn đề, nhưng hệ thống hiện chưa tự tạo một hồ sơ vấn đề chung chứa cả ba vai trò đó.

Giá trị đã có là **truy nguyên kết quả về lời gốc**. Giá trị còn thiếu là **giúp người dùng rút ra kết luận**: vấn đề cốt lõi là gì, ai gặp, trong hoàn cảnh nào, mức độ lặp lại ra sao, đã thử cách gì và còn vướng gì.

## 4. Giải thích chính xác lượt phân tích bạn thấy

Định danh đã đối chiếu trong SQL:

- Run: `30bc1aca-4f06-4b61-ace2-58beccf43978`.
- Post: `reddit-archive:t3_1wy7k1v`.
- Tiêu đề lưu trong nguồn: “Nhóm con ghét bố mẹ 🙂 gần 400k thành viên chặn hiển thị tại Việt Nam”. Đây là tiêu đề nguồn, không phải kết luận xác minh sự kiện của báo cáo.
- Tạo lúc `2026-10-07 09:08:24 UTC`, tức khoảng **16:08:24 UTC+7**.
- Pipeline: `thread-intelligence-v1/problem-extraction-v9-extractive/1/12000/3000`.

| Hiển thị | Nghĩa thực tế trong mã và dữ liệu |
|---|---|
| Trích xuất: OpenAI / gpt-4o-mini | Model dùng để phân loại và gắn nhãn bằng chứng. Không có bước riêng tổng hợp toàn bài trong pipeline này. |
| Phân loại: OpenAI / gpt-4o-mini | Bước đầu xác định hành vi của comment; Jev không bật trong cấu hình đọc được và pipeline của run. Hai dòng cùng model không có nghĩa hệ thống dùng hai model khác nhau. |
| Tìm theo ngữ nghĩa đã cấu hình | Cấu hình có đủ điều kiện bật embedding. Không phải phép đo chất lượng tìm kiếm, độ phủ dữ liệu hay kiểm tra sức khỏe provider. Model embedding local là `text-embedding-3-small`. |
| Số nội dung tối đa = 20 | Giới hạn số anchor phân tích; anchor có thể là bài viết hoặc comment. Không phải số vấn đề cần tìm, số comment tải trên UI hay tổng token. |
| Partial / UnitBudget | Đã xử lý hết phần được chọn, nhưng chưa hết nội dung đủ điều kiện. Trường hợp này không phải lỗi OpenAI. |
| 97 Đã quan sát | 1 bài viết + 96 comment trong snapshot. Có cả nội dung không thể đưa vào phân tích. |
| 95 Đủ điều kiện | 1 bài viết + 94 comment. Một comment `Removed` bị loại; một comment `ContextOnly` chỉ dùng làm ngữ cảnh. |
| 20 Trong budget | Lấy 20 nội dung đứng đầu theo số tín hiệu quy tắc, sau đó theo ID. Cả 20 của run này đều là comment. |
| 20 Đã xử lý | 20 unit hoàn tất; không có nghĩa 20 kết luận đúng hoặc 20 vấn đề độc lập. |
| 19 diễn giải vấn đề | 19 thẻ được giữ lại. Trong v9 đây là trích đoạn gốc + nhãn, không phải 19 bản tổng hợp. |
| 0 Cần xem lại | Không gặp điều kiện reject/review mà code nhận diện trong run. **Không có nghĩa 0 nhãn sai hoặc đã được kiểm duyệt.** |
| 39 Lượt gọi AI | Phù hợp với 20 lần phân loại bước đầu + 19 lần gắn nhãn bằng chứng. Số đếm được tăng trước request; riêng run này tất cả unit hoàn tất không lỗi. |
| 19 Lượt embedding | Tạo vector cho 19 thẻ. SQL xác nhận có đủ 19 vector, không chỉ có số request đã thử gọi. |
| 55.904 input / 659 output tokens | Tổng token của các request phân loại và grounding được observer ghi nhận; **không gồm embedding**. Nhãn “Usage trích xuất” đang gom cả hai bước này. |

Tổng của lượt này là **58 request tới AI/embedding** theo các bộ đếm. Không quy đổi ra tiền trong báo cáo vì chưa đối chiếu hóa đơn, giá áp dụng và chi tiết cached input của provider.

### Tại sao input nhiều, output ít?

Mỗi comment được gửi riêng với prompt phân loại và ngữ cảnh. Với 19 comment được giữ lại, có thêm một request dùng prompt/schema gắn nhãn đoạn nguồn. Ngữ cảnh cha/bài gốc có thể lặp lại giữa nhiều request.

Output của model chủ yếu là JSON nhãn và ID đoạn. Văn bản dài trên thẻ được server lấy lại từ nguồn, chứ model không phải viết ra toàn bộ. Vì thế 659 output tokens không chứng minh AI “không làm gì”; nó phản ánh cách pipeline tiết kiệm phần sinh văn bản. Tuy nhiên, người dùng đang trả chi phí phân loại mà chưa nhận được bước tổng hợp cuối cùng.

### Những gì 19 thẻ thực sự chứa

| Loại | Số thẻ |
|---|---:|
| Nêu vấn đề / nhu cầu (`ReportsProblem`) | 9 |
| Đặt câu hỏi (`Asks`) | 8 |
| Phản biện (`Contradicts`) | 2 |
| Đồng tình / đề xuất giải pháp | 0 |

Theo category: **13 Other, 3 UX, 1 Availability, 1 Privacy, 1 Performance**. Có **2 Need, 2 Impact, 11 Entity, 0 Solution**; số claim là số phát biểu được gắn nhãn, không phải số vấn đề. Cả 19 thẻ có `industry`, `audience`, `job` bằng `null`, đúng với cách code v9 đang chủ động tạo chúng.

## 5. Pipeline vận hành như thế nào?

```mermaid
flowchart TD
    A[Bài viết và comment đã thu thập] --> B[Loại nội dung hết hạn hoặc không đủ điều kiện]
    B --> C[Xếp theo tín hiệu quy tắc, lấy tối đa MaxUnits]
    C --> D[Đọc anchor, chuỗi cha và bài gốc trong budget]
    D --> E[AI phân loại hành vi]
    E -->|Không phù hợp hoặc thiếu ngữ cảnh| F[Không tạo thẻ hoặc yêu cầu xem lại]
    E -->|Giữ lại| G[AI gắn category, sentiment và claim vào đoạn nguồn]
    G --> H[Server kiểm tra trích dẫn và lưu mention]
    H --> I[Embedding từng mention]
    I --> J[Hiển thị thẻ, tìm kiếm hybrid và graph]
```

1. **Gửi yêu cầu:** UI POST `/api/threads/{id}/analyses`; `MaxUnits` mặc định 20, hợp lệ từ 1 đến 100. Có idempotency key chống lặp lại cùng một yêu cầu; Hangfire chạy job nền.
2. **Chọn mẫu:** lọc nội dung còn dùng được, rồi ưu tiên số tín hiệu của `SignalFilter`. Không chọn theo độ đại diện các nhánh, không lấy mặc định comment có score cao nhất và không bảo đảm bài gốc nằm trong danh sách anchor.
3. **Tạo ngữ cảnh:** anchor trước, đi lên tối đa 6 cấp cha, thêm bài gốc. Local đang giới hạn 12.000 ký tự. Anchor bị cắt thì đưa vào review, không giả vờ đã phân tích hết.
4. **Phân loại hành vi:** chọn một loại chính như Report, Request, Agreement, Denial, Workaround, Question. Other, GeneralDiscussion, MetaInstruction không tạo thẻ; Unclear có thể yêu cầu xem lại.
5. **Grounding:** model chọn nhãn và ID đoạn có sẵn. Mỗi anchor tối đa một mention chính. Bài dài chọn một đoạn làm tiêu đề thẻ; không tổng hợp mọi ý của bài.
6. **Giới hạn claim:** Request cho Need/Impact/Entity; Workaround cho Solution/Impact/Entity; Report cho Impact/Entity; Question/Agreement/Denial không có claim trong thiết kế này. Câu nhiều hành vi có thể mất ý phụ.
7. **Kiểm chứng cấu trúc:** đối chiếu quote nguyên văn, content ID, phiên bản, vị trí; yêu cầu bằng chứng anchor và ngữ cảnh cha khi cần. Không có bộ kiểm chứng ngữ nghĩa độc lập bảo đảm category/stance đúng.
8. **Lưu vector:** embedding text gồm industry, audience, job, pain, category. Với v9, ba trường đầu luôn null, nên nội dung vector thực tế chủ yếu là **trích đoạn + category**. Không đưa trực tiếp tiêu đề bài, toàn bộ parent context hay claim vào biểu diễn này.
9. **Kết thúc:** nếu chọn ít hơn số đủ điều kiện thì `Partial / UnitBudget`; UI hiển thị danh sách thẻ và graph bằng chứng. Không có bước “đọc toàn bộ kết quả → tìm vấn đề chung → viết kết luận”.

Nguồn: [ThreadIntelligence.cs](../../backend/src/TopProblem.Infrastructure/ThreadIntelligence.cs), [EvidenceFirstExtraction.cs](../../backend/src/TopProblem.Infrastructure/EvidenceFirstExtraction.cs), [Intelligence.cs](../../backend/src/TopProblem.Core/Intelligence.cs), [intelligence.js](../../frontend/public/intelligence.js).

### Giới hạn quan trọng: phân tích lại chưa phải tiếp tục

`SubmitAsync` tạo run mới, lấy lại top nội dung đủ điều kiện. Không thấy cơ chế chọn “75 nội dung chưa được xử lý” dựa trên run trước; UI cũng chưa có endpoint resume analysis như resume crawl.

Vì vậy, bấm lại với budget 20 trên nội dung không đổi có thể phân tích lại cùng 20 anchor và phát sinh chi phí. Tăng lên 95 cũng có thể phân tích lại cả 20 cũ. Ngoài ra, đọc kết quả và discovery chỉ dùng **run mới nhất**: run mới đang chạy hoặc chạy với budget nhỏ hơn có thể tạm thời làm kết quả cũ biến mất khỏi kết quả đọc/tìm kiếm. Cần có cơ chế kết quả đã công bố và tái sử dụng unit theo phiên bản nội dung.

## 6. Vì sao chưa tạo được “một vấn đề chung”?

### 6.1. Thiếu lớp tổng hợp cấp bài và gom nhóm theo nghĩa

Model lưu trữ chính là `ProblemMention`, gắn với một anchor. API tự mô tả `Grouping = taxonomy-not-semantic-clusters`. Gộp cùng category `Other` hoặc `UX` không xác nhận các comment đang nói cùng một vấn đề.

Chưa có thực thể tương đương `ThreadSummary` hoặc hồ sơ nhóm vấn đề đã được pipeline tạo và kiểm chứng, với:

- Tên vấn đề chuẩn hóa, mô tả hoàn cảnh và đối tượng bị ảnh hưởng.
- Danh sách comment thực sự hỗ trợ cùng một khó khăn.
- Câu hỏi, phản biện và giải pháp được giữ riêng theo vai trò.
- Số nội dung/tài khoản/bài viết duy nhất; độ phủ mẫu và điểm ưu tiên có lý do.

### 6.2. Bộ chọn mẫu thiên về quy tắc tiếng Anh

`Signals.cs` nhận các từ như `problem`, `cannot`, `tried`, `paid`, `hours`; dấu `?` cũng là tín hiệu. Phần lớn quy tắc không có tương đương tiếng Việt.

Do `SubmitAsync` chọn theo **số tín hiệu**, dữ liệu tiếng Việt có thể bị thiên về câu có dấu hỏi hoặc trộn từ tiếng Anh. Đây là cơ chế có thể gây lệch mẫu, không phải kết luận rằng mọi câu hỏi trong run đều bị chọn sai.

Yêu cầu UI ưu tiên comment top theo score đã được triển khai ở trình đọc hội thoại; **thứ tự đọc này chưa được dùng làm chính sách chọn mẫu phân tích AI**.

### 6.3. Taxonomy và trích xuất một ý chưa phù hợp mọi loại thảo luận

Danh mục cố định gồm Cost, Performance, Reliability, Availability, Privacy, UX, Safety, Workflow, Other. Bộ này dùng được cho nhiều khó khăn sản phẩm/công việc, nhưng bài đang kiểm tra chứa tranh luận xã hội và việc tiếp cận nền tảng. 13/19 thẻ rơi vào Other nên khó tạo cấu trúc hữu ích.

Một comment có thể vừa phủ nhận thông tin, vừa nêu một khó khăn khác. Chọn duy nhất một hành vi làm mất sắc thái; gắn cùng nhãn “vấn đề” cho toàn bộ thẻ làm người đọc hiểu quá mức.

### 6.4. Ví dụ nhãn cần xem lại trong dữ liệu thật

| Comment | Nhãn đang lưu | Nhận xét sau khi đọc nội dung và parent |
|---|---|---|
| `pe069a9`: “Nhóm này nhóm khác, có 61k thành viên, nhóm cũ gần 400k.” | ReportsProblem / Other | Nội dung chủ yếu đính chính hai nhóm khác nhau. Chưa thể hiện rõ khó khăn hay nhu cầu của người viết. Cần xem lại việc tạo problem mention. |
| `pe0gyn0`: câu hỏi nhận ra người từng cùng phe trong một cuộc trao đổi trước | Asks / Other | Là câu hỏi xã giao, có dấu hiệu nên thuộc Other/GeneralDiscussion thay vì thẻ bằng chứng về khó khăn. |
| `pe06l2w`: mở đầu “Vào bình thường”, sau đó bác bỏ nội dung bài | ReportsProblem / Privacy | Có dấu hiệu phản biện khả năng truy cập và thông tin bài gốc. Nhãn Privacy không có căn cứ rõ trong lời này; cần xác định vấn đề mục tiêu trước khi gán stance. |

Đây là nhận xét về **chất lượng gán nhãn**, không xác minh đúng/sai của các phát biểu về sự kiện xã hội trong nguồn.

### 6.5. Analytics và điểm số có tồn tại nhưng ở phạm vi khác kỳ vọng

`ResearchDashboardBuilder` đếm tỷ lệ cảm xúc, nhu cầu, giải pháp, phản biện; có khử trùng theo nội dung gốc và tài khoản theo nguồn. Đây là analytics mô tả có ích, nhưng đầu vào là kết quả tìm kiếm đã bị giới hạn, không phải toàn bộ 95 nội dung đủ điều kiện.

`ResearchBriefBuilder` có các chiều frequency, growth, engagement, painIntensity, purchaseIntent, crossSource, solutionGap. **Các trọng số 20/20/15/15/15/10/5 chưa được áp dụng để trả một OpportunityScore.** Điểm đang null là hành vi code chủ động để tránh bịa điểm khi thiếu dữ liệu.

Điểm `Strength` trên graph lại là thước đo ưu tiên đọc dựa trên tương tác/ngữ cảnh:

- Comment: tối đa 60 điểm tương tác, 25 điểm reply, 15 điểm tín hiệu quy tắc.
- Thẻ: tối đa 40 điểm tương tác bằng chứng, 25 điểm số comment bằng chứng, 20 điểm tài khoản và 15 điểm đủ ngữ cảnh.

Nó không phải xác suất nhãn đúng, độ nghiêm trọng đã kiểm chứng hay cơ hội kinh doanh. Score mạng xã hội cũng không bằng số người gặp cùng vấn đề.

Nguồn: [ResearchBrief.cs](../../backend/src/TopProblem.Infrastructure/ResearchBrief.cs), [ResearchDashboard.cs](../../backend/src/TopProblem.Infrastructure/ResearchDashboard.cs), [ConversationGraph.cs](../../backend/src/TopProblem.Infrastructure/ConversationGraph.cs).

## 7. Vì sao tìm kiếm có cảm giác như keyword hoặc trả sai nghĩa?

### 7.1. Có hai luồng tìm kiếm khác nhau

| Nơi tìm | Endpoint | Cách hoạt động |
|---|---|---|
| Hội thoại / thư viện bài | GET `/api/search` | SQL substring hoặc Full-Text, điều kiện AND tối đa 8 từ, sắp theo thời gian. **Không dùng embedding.** Local đã bật Full-Text trong file cấu hình. |
| Tìm vấn đề / bằng chứng | POST `/api/discovery/search` | Tìm trên mentions đã phân tích; ghép lexical ranking và cosine vector bằng RRF khi có embedding phù hợp. |

Vì vậy, nếu dùng ô tìm ở Hội thoại, cảm giác tìm theo từ khóa là đúng với hiện trạng. Full-Text Search không biến ô này thành tìm kiếm ngữ nghĩa.

### 7.2. Discovery tìm theo nghĩa thật nhưng đầu vào và xếp hạng còn hạn chế

Luồng hiện tại:

1. Lọc mentions theo run mới nhất, thời hạn, nguồn, nhóm nghiên cứu và các nhãn/bộ lọc.
2. Đọc lại bằng chứng để loại nội dung thay đổi hoặc hết hạn.
3. Nhánh lexical đếm số từ có xuất hiện trong text; không phải BM25. Có một ít stopword và mở rộng cứng cho từ `it`.
4. Nhánh semantic tạo vector câu hỏi, quét cosine trên vector mention lưu trong SQL. Có giới hạn tối đa 10.000 candidates/scope.
5. Hai nhánh mỗi nhánh lấy tối đa 200 kết quả và cộng điểm `1 / (60 + thứ_hạng)`.
6. Khử trùng bằng anchor + pain, lấy số kết quả yêu cầu. UI đang cố định `limit: 10`.
7. Tạo overview/dashboard từ chính các kết quả vừa lấy.

Các nguyên nhân chất lượng thấp được xác nhận trong code:

- **Không có ngưỡng cosine hoặc bộ kiểm tra relevance cuối cùng.** Một vector dù tương đồng thấp vẫn có thứ hạng và được cộng điểm RRF. Nếu semantic chạy thành công trên kho 19 thẻ và không có bộ lọc loại bớt, cả 19 có thể vào tập xếp hạng; UI lấy 10 đầu dù câu hỏi không đúng chủ đề.
- **RRF dùng thứ hạng, không kiểm tra độ mạnh tuyệt đối của sự liên quan.** Nó giúp trộn hai danh sách, không bảo đảm mỗi kết quả hữu ích.
- **Embedding của reply thiếu vấn đề tham chiếu.** Một câu ngắn như “Tôi cũng vậy” hoặc một trích đoạn nhiều đại từ không đủ nghĩa khi vector chỉ chứa pain + category, dù giai đoạn phân loại trước đó đã nhìn thấy parent.
- **Corpus chỉ gồm nội dung đã phân tích.** Hơn một nghìn comment đã crawl không tự biến thành hơn một nghìn tài liệu semantic.
- **Không có reranker hoặc truy hồi ở cấp vấn đề chuẩn hóa.** Chưa có bước phân biệt “cùng chủ đề” với “cùng khó khăn trong cùng hoàn cảnh”.
- **Khử trùng chưa phải gom cụm.** Hai comment khác nhau nói cùng vấn đề vẫn thành các thẻ riêng.
- **Năm trong câu hỏi bị hiểu thành bộ lọc thời gian đăng.** Nếu câu chứa `20xx` và không đặt from/to, code tự giới hạn năm đó. “Ý tưởng cho năm 2027” có thể bị hiểu thành chỉ lấy bằng chứng đăng năm 2027, dù người dùng không có ý này.
- **Có fallback keyword:** khi thiếu embeddings trong scope, cấu hình chưa sẵn sàng hoặc provider gặp lỗi thuộc loại được xử lý, kết quả chuyển về lexical. API có `mode` và `degradedReason`; UI đã có thông báo nhưng người dùng có thể bỏ sót.
- **Chưa có phân trang discovery trên UI.** Giới hạn 10 vừa giới hạn đọc bằng chứng vừa làm dashboard thay đổi theo top kết quả.

Ngưỡng `0.85` trong `DiscoveryNetwork` dùng để nối graph giữa các bài, **không phải ngưỡng relevance của tìm kiếm**. Không nên lấy trực tiếp ngưỡng graph này áp cho search mà chưa đánh giá.

Nguồn: [Queries.cs](../../backend/src/TopProblem.Infrastructure/Queries.cs), [ProblemDiscovery.cs](../../backend/src/TopProblem.Infrastructure/ProblemDiscovery.cs), [CachedQueryEmbeddingProvider.cs](../../backend/src/TopProblem.Infrastructure/CachedQueryEmbeddingProvider.cs), [DiscoveryNetwork.cs](../../backend/src/TopProblem.Infrastructure/DiscoveryNetwork.cs).

### 7.3. Ảnh chụp trạng thái corpus ngày kiểm tra

| Chỉ số trong SQL | Giá trị |
|---|---:|
| Bài thật còn Available và chưa hết hạn | 4: Reddit archive 2, Hacker News 2 |
| Comment thật còn Available và chưa hết hạn | 1.052: Reddit archive 1.012, Hacker News 40 |
| Nội dung fixture còn hiệu lực | 1 bài + 6 comment |
| Tổng AnalysisRuns | 10 |
| Runs Obsolete | 9 |
| Run còn Partial | 1 |
| ProblemMentions còn lưu | 19 |
| MentionEmbeddings còn lưu | 19, cùng space `OpenAI/text-embedding-3-small/1/problem-v1` |
| Bài đóng góp các mentions/vector còn lưu | 1 |

Đây là snapshot database, không phải thống kê mọi nội dung trên mạng xã hội. Quyền truy cập, bộ lọc và kiểm tra hash của API còn có thể thu hẹp hơn nữa.

### 7.4. Vì sao đã phân tích trước đây mà kho còn ít?

`IntelligenceLifecycle.InvalidateAsync` đánh dấu run của cả thread là Obsolete và xóa các unit dẫn xuất khi nội dung thay đổi, bị suppression hoặc hết hạn. Khóa ngoại xóa tiếp mentions/vector. `ContentStore` có thể kích hoạt khi thêm nội dung mới hoặc thay đổi revision; maintenance xử lý TTL.

Cấu hình nguồn đọc được có TTL mặc định 24 giờ, code local giới hạn cấu hình 1–48 giờ. SQL đã có nhiều nội dung `Expired`; 9 run cũ ghi `ContentChanged`. **Không đủ nhật ký chi tiết để quy mỗi run cũ cho đúng một nguyên nhân**, vì expiry và thay đổi nội dung dùng chung cơ chế/mã trạng thái.

Cách này giữ an toàn tính mới của bằng chứng nhưng làm kho nghiên cứu khó tích lũy và có thể phải trả tiền phân tích lại. Lịch thu thập cũng chủ yếu bỏ qua post đã thấy; không phải cơ chế duy trì độ phủ phân tích mới liên tục.

Cần thiết kế lại TTL/revalidation theo nhu cầu sản phẩm và quyền sử dụng từng nguồn; không đơn giản tắt xóa hoặc giữ bằng chứng đã bị nguồn xóa. Nên vô hiệu hóa theo dependency của unit và tái sử dụng phần còn hợp lệ, thay vì bỏ toàn bộ thread khi thay đổi nhỏ.

## 8. Kiểm kê các chức năng hiện có

“Có” bên dưới nghĩa là có implementation trong mã nguồn; cột giới hạn chỉ rõ phần chưa đạt hoặc chưa kiểm chứng trong đợt này.

| Nhóm chức năng | Hiện có | Giới hạn / việc cần cải thiện |
|---|---|---|
| Thu thập đa nguồn | Adapter Reddit live/Public JSON/OAuth, Arctic Shift archive, YouTube, Hacker News | Khả dụng live phụ thuộc nguồn/cấu hình; không bảo đảm lấy đủ mọi comment. |
| Thu thập hàng loạt | Danh sách URL, budget comment/request, queue, checkpoint, hủy/resume, dedup | Budget crawl khác budget AI; cần giải thích rõ độ phủ hai tầng. |
| Lịch thu thập | HN top/best/new và Reddit hot/top/new, bật/tắt, audit check, giới hạn backlog | Không tự phân tích AI, chưa tự tạo báo cáo insight; chỉ thêm dữ liệu không làm semantic corpus lớn lên. |
| Lưu dữ liệu nguồn | Post/comment/parent, score, timestamp, permalink, metric snapshot | Dữ liệu còn thiếu parent/thời gian phải giữ trạng thái unknown; TTL ngắn hạn chế nghiên cứu dài hạn. |
| Import và demo | Preview/import NDJSON, dữ liệu fixture, export hội thoại JSON | Dữ liệu demo không nên đóng góp kết luận thị trường; provenance import còn hạn chế. |
| Tìm hội thoại | Keyword/Full-Text, lọc nguồn/community/topic/ngày, phân trang, gộp kết quả theo bài | Chưa semantic, chưa xếp hạng theo relevance. |
| Đọc hội thoại | Mở bài mới tải comment, cây reply thụt cấp, score trong từng nhóm anh em, tối đa 50 body/trang, xem thêm, focus bằng chứng | Metadata topology vẫn đọc tối đa 5.000 comment; phân trang cây có thể tách parent sang trang trước. |
| Rule signals và topic | Nhận câu hỏi/khó khăn/cách đã thử/tiền/thời gian; topic theo quy tắc hoặc nhập tay | Quy tắc thiên tiếng Anh; không phải AI understanding hoặc vấn đề đã xác thực. |
| Phân tích AI | Hai bước classification + grounding, OpenAI/Gemini, budget, tiến độ, cancel, xử lý lỗi, lease/recovery | Một ý chính/anchor; chưa synthesis cấp bài; chưa resume phần thiếu hoặc cache kết quả unit đã đúng phiên bản. |
| Jev tùy chọn | Thay classification bước đầu bằng TypeSafe, confidence threshold | Không bật trong run kiểm tra; không thay bước bằng chứng và không tự tạo summary. |
| Bằng chứng | Quote nguyên văn, ID/version/offset, mở ngữ cảnh, loại stale evidence | Chỉ bảo đảm cấu trúc/nguồn; thiếu quy trình review/sửa nhãn và kiểm chứng semantics. |
| Tìm vấn đề | Lexical + embedding cosine + RRF, filter nhiều chiều, cache query vector 10 phút | Corpus nhỏ, không relevance gate/reranker, limit UI 10, không semantic clustering. |
| Nhóm nghiên cứu | Lưu phạm vi source + community, lọc discovery, sáu mục đích nghiên cứu | Là tập nguồn để lọc, không phải nhóm người dùng/demographic do AI suy ra; catalog nghiên cứu đang dùng chung. |
| Analytics mô tả | Tỷ lệ sentiment/need/solution/counterexample, account counts, category, thời điểm đăng | Chỉ trên returned results; chưa analytics toàn bài/toàn corpus hay chuỗi thời gian với coverage tương đương. |
| Chấm cơ hội | Có schema chiều đánh giá và trọng số đề xuất | Chưa có điểm cơ hội/growth/confidence thực; không nên trình bày như tính năng hoàn tất. |
| Graph một bài | Comment/reply/problem/claim/topic, bằng chứng, lọc, gợi ý node đáng đọc, điểm strength | Strength là heuristic ưu tiên đọc; node “Problem” phần lớn là mention, chưa là vấn đề đã gom nhóm. |
| Graph nhiều bài | Ghép các bài trong tập kết quả chọn, nhãn chung, similarity vector lưu sẵn | Tối đa 12 bài, giới hạn 600 node; similarity link không xác nhận cùng vấn đề, chưa graph semantic toàn kho. |
| Giao diện studio | Workspace, inspector, theme dùng chung, điều khiển graph và mức chuyển động | Chất lượng trình bày không bù được dữ liệu phân tích thiếu; cần kết luận rõ trước khi yêu cầu người dùng đọc graph. |
| Tài khoản và quyền | Đăng ký/đăng nhập, cookie/CSRF, đổi/reset mật khẩu, Admin/Member, giới hạn route | Member chủ yếu đọc/tìm; phân tích, thu thập và quản trị bị giới hạn. Chưa có workspace nghiên cứu riêng từng khách hàng. |
| Gói và thanh toán | Plan, order, search quota, SePay webhook, đối soát, quản trị/audit | Có code nhưng đợt này không nghiệm thu tiền thật/checkout. Không suy từ tests AI rằng thương mại đã sẵn sàng. |
| Vận hành | SQL/EF migrations, Hangfire, health endpoints, TTL purge, suppression, chống lặp request | Thiếu dashboard chất lượng corpus, phân tích nguyên nhân Obsolete, chi phí từng bước và SLO tìm kiếm. |

Các điểm vào để kiểm tra: [Endpoints.cs](../../backend/src/TopProblem.Api/Endpoints.cs), [IntelligenceEndpoints.cs](../../backend/src/TopProblem.Api/IntelligenceEndpoints.cs), [ResearchEndpoints.cs](../../backend/src/TopProblem.Api/ResearchEndpoints.cs), [CollectionSchedules.cs](../../backend/src/TopProblem.Infrastructure/CollectionSchedules.cs), [BusinessEndpoints.cs](../../backend/src/TopProblem.Api/BusinessEndpoints.cs), [BusinessAccess.cs](../../backend/src/TopProblem.Api/BusinessAccess.cs), [ConversationReader.cs](../../backend/src/TopProblem.Infrastructure/ConversationReader.cs).

## 9. Danh sách cải thiện theo ưu tiên

P0 = ảnh hưởng trực tiếp đến việc hiểu/kết luận sai hoặc lãng phí lần phân tích; P1 = hoàn thiện năng lực phân tích cốt lõi; P2 = mở rộng sau khi chất lượng đã được đo.

| Mức | Việc cần làm | Kết quả người dùng nhận được | Tiêu chí nghiệm thu |
|---|---|---|---|
| P0 | Đổi nhãn UI và giải thích budget/coverage | “19 phát biểu có nhãn · 9 nêu khó khăn/nhu cầu · đã xử lý 20/95” | Không gọi câu hỏi/phản biện là vấn đề độc lập; ghi rõ còn 75 nội dung chưa xử lý. |
| P0 | Hiển thị semantic corpus health | Thấy bao nhiêu bài/đoạn có vector, còn hạn, thiếu phân tích, obsolete | Phân biệt “đã cấu hình” với “có dữ liệu để tìm”; thông báo corpus một bài như snapshot hiện tại. |
| P0 | Cho phép trả không có kết quả phù hợp | Giảm cảm giác search cố nhét kết quả sai chủ đề | Có tập truy vấn không liên quan; relevance gate/reranker được hiệu chỉnh trên dữ liệu gán nhãn, không lấy một ngưỡng tùy tiện. |
| P0 | Review nhãn VI/EN, xã giao, phủ định, mỉa mai, nhiều ý | Loại thẻ nhiễu trước khi tổng hợp | Đánh giá độc lập stance/category/claim/selfReported; có tập riêng cho tiếng Việt và loại bài đang thu thập. |
| P0 | Tiếp tục phân tích và tái sử dụng unit | Phân tích 75 nội dung còn thiếu thay vì gọi lại 20 cũ | Cùng content/context/model/pipeline hợp lệ không gọi trả phí lại; run mới không làm mất bản kết quả đã công bố. |
| P1 | Summary và nhóm vấn đề cấp bài | Mở bài thấy ngay đang bàn điều gì và các khó khăn chính | Summary/nhóm đều trỏ tới bằng chứng; tách chủ đề thảo luận khỏi vấn đề thật; cho phép chưa đủ bằng chứng. |
| P1 | Chọn mẫu có độ đại diện | Bao phủ bài gốc, nhiều nhánh, độ tương tác, câu phản biện và phần chưa xử lý | Bài gốc có bước phân tích riêng; đo coverage theo nhánh/anchor; score không là tiêu chí duy nhất. |
| P1 | Embedding có ngữ cảnh và vấn đề chuẩn hóa | Reply ngắn vẫn tìm được theo nghĩa | So sánh với baseline trên truy vấn paraphrase, VI↔EN, đại từ/reply ngắn; giữ nguyên quote tách khỏi diễn giải. |
| P1 | Multi-issue/multi-act có kiểm chứng | Comment nhiều ý không bị ép vào một nhãn | Nhiều mention có span riêng; không mượn ý cha làm trải nghiệm của người trả lời; kiểm tra claim theo từng ý. |
| P1 | Tách phạm vi analytics khỏi top-k search | Tỷ lệ phản ánh tập đang nghiên cứu, không chỉ 10 thẻ | Mỗi chỉ số có numerator/denominator, scope, thời gian, coverage; dashboard thread không cần đi qua một query search. |
| P1 | Điểm ưu tiên vấn đề có giải thích | Biết nên đọc/điều tra vấn đề nào trước | Công thức công khai, hiện thành phần thiếu, khử trùng account/thread; giữ riêng relevance, evidence quality và opportunity. |
| P1 | Invalidation theo dependency và audit lý do | Kho nghiên cứu tích lũy được mà không dùng bằng chứng stale | Thêm một comment không buộc phân tích lại các unit không bị ảnh hưởng; xóa nguồn vẫn xóa/ẩn dữ liệu dẫn xuất liên quan. |
| P1 | Theo dõi token/cost/latency theo stage | Biết chi phí tạo ra bao nhiêu bằng chứng hữu ích | Tách triage/grounding/embedding/query/synthesis; lưu no-mention reason và cache hit; không chỉ một tổng input/output. |
| P2 | Retrieval mở rộng, phân trang và index phù hợp quy mô | Tìm nhanh khi kho lớn, đọc được ngoài 10 kết quả | Đo p95 trên corpus mục tiêu; giảm đọc lặp từng thread và quét toàn bộ vector; chỉ chuyển ANN khi số đo chứng minh cần. |
| P2 | Workspace riêng, lưu nghiên cứu và báo cáo xuất | Dùng studio cho quy trình nghiên cứu dài hạn | Quyền theo workspace; lưu câu hỏi/phạm vi/phiên bản kết quả; export có nguồn, coverage và ngày phân tích. |
| P2 | Graph theo nhóm vấn đề | Graph hỗ trợ hiểu cấu trúc thay vì chỉ tạo nhiều node | Mỗi nhóm có ý nghĩa, mở được evidence và phản biện; không dùng cạnh similarity như kết luận cùng vấn đề. |

Không nên giải quyết bằng cách mặc định tăng budget lên 100 cho mọi bài. Làm vậy có thể tăng chi phí mà vẫn giữ lỗi nhãn, thiếu tổng hợp và tìm kiếm không có ngưỡng phù hợp.

## 10. Thiết kế đầu ra nên hướng tới

Đây là **đề xuất chưa được triển khai**, không phải kết quả AI hiện tại của bài đã kiểm tra.

Khi mở một bài, phần phân tích nên có thứ tự:

1. **Chủ đề và kết luận ngắn:** bài đang bàn điều gì; phần nào có bằng chứng, phần nào còn tranh luận.
2. **Độ phủ:** số nội dung đã thu thập / đủ điều kiện / đã phân tích; ngày chạy; nhánh hoặc nội dung chưa xử lý.
3. **Các vấn đề chính:** tên chuẩn hóa, ai bị ảnh hưởng, hoàn cảnh, số nội dung/tài khoản hỗ trợ, phản biện và giải pháp liên quan.
4. **Ưu tiên điều tra:** thành phần điểm và lý do; nếu chưa đủ dữ liệu thì hiển thị thiếu gì.
5. **Bằng chứng:** quote, người nói theo nguồn, parent, permalink, ngày đăng; nút mở đúng comment.
6. **Chi tiết kỹ thuật thu gọn:** model, token, request, lỗi và phiên bản pipeline.

Với bài kiểm tra này, có thể đặt **giả thuyết để rà soát** về khó khăn truy cập/tìm một nhóm và tranh luận về tính chính xác của thông tin hạn chế truy cập. Không được tự coi toàn bộ 19 thẻ là bằng chứng cho một nhu cầu thị trường; trước hết phải đọc phần chưa phân tích và loại các phát biểu không liên quan. Báo cáo không tự tạo điểm hoặc kết luận chung cho bài từ mẫu 20 comment này.

### Phân biệt các loại điểm

| Loại điểm | Câu hỏi nó trả lời | Không được diễn giải thành |
|---|---|---|
| Search relevance | Kết quả có trả lời đúng ý truy vấn không? | Mức độ nghiêm trọng của vấn đề |
| Evidence quality | Bằng chứng rõ, đúng nguồn, đủ ngữ cảnh và nhãn đáng tin đến đâu? | Quy mô thị trường |
| Reading priority / graph strength | Nên đọc nội dung nào trước trong phạm vi đang xem? | Số người đồng ý hoặc gặp vấn đề |
| Problem priority | Vấn đề nào cần tìm hiểu/giải quyết trước với dữ liệu hiện có? | Xác suất thành công kinh doanh |
| Opportunity assessment | Có cơ sở nào về nhu cầu, thiệt hại, giải pháp hiện tại và ý định trả tiền? | Một con số đáng tin chỉ vì AI đã sinh ra |

## 11. Kiểm thử cần bổ sung trước khi gọi là Problem Intelligence Studio hoàn chỉnh

- **Chất lượng nhãn:** tập dữ liệu VI/EN có người review; chấm riêng khó khăn thật, câu hỏi xã giao, phản bác, mỉa mai, nhu cầu, workaround, selfReported, claim có/không được nguồn hỗ trợ.
- **Tổng hợp:** mỗi kết luận có bằng chứng đúng vai trò; không lấy phủ định làm ủng hộ; không bỏ qua nhánh phản biện; không ép mọi comment vào một vấn đề.
- **Tìm kiếm:** truy vấn đồng nghĩa không chung keyword, truy vấn khác ngôn ngữ, query không liên quan, reply “tôi cũng vậy”, số năm không phải date filter, và dữ liệu chưa có embedding.
- **Đo retrieval:** dùng judgments để đo Precision@10/nDCG@10 và tỷ lệ trả kết quả sai khi query không có đáp án. Hiệu chỉnh ngưỡng bằng tập development, kiểm tra trên tập chưa dùng để sửa.
- **Sampling:** so sánh sample 20 với tập đã review đầy đủ; đo mất nhánh/mất vấn đề, không chỉ số thẻ AI tạo được.
- **Chi phí:** cùng request/phiên bản không tính tiền lặp; tiếp tục run chỉ xử lý phần thiếu; ghi riêng các stage và lỗi usage không đầy đủ.
- **Lifecycle:** thêm comment, sửa parent, xóa nguồn, hết TTL, đổi model; dữ liệu còn hợp lệ được tái sử dụng, dữ liệu stale không xuất hiện trong search/summary/graph.
- **Hiệu năng:** đo thời gian từ thao tác tới kết quả, SQL reads, vector scan và frame time graph trên quy mô thật. Không lấy animation mượt làm tiêu chí chất lượng phân tích.

49 tests đã đạt trong đợt này xác nhận nhiều contract kỹ thuật, không thay thế các bài đánh giá chất lượng ngữ nghĩa trên dữ liệu thật ở trên. [Báo cáo v9 trước đó](mvp0-v9-evaluation.vi.md) cũng đã ghi rõ còn lỗi nhãn/claim/selfReported; các tỷ lệ trên mẫu nhỏ cũ không phải độ chính xác sản phẩm hiện tại.

## 12. Các vị trí mã nguồn quan trọng để triển khai tiếp

Số dòng tính theo bản mã tại ngày kiểm tra; có thể dịch chuyển sau khi sửa.

| File / vị trí | Nội dung cần xem |
|---|---|
| `backend/src/TopProblem.Infrastructure/ThreadIntelligence.cs:20` | Tạo run, eligible, chọn mẫu và budget |
| `backend/src/TopProblem.Infrastructure/ThreadIntelligence.cs:49` | Chạy unit, ghi usage, validate, embeddings, Partial |
| `backend/src/TopProblem.Infrastructure/ThreadIntelligence.cs:163` | Nội dung dùng để embedding |
| `backend/src/TopProblem.Infrastructure/ThreadIntelligence.cs:179` | Chỉ đọc run mới nhất, kiểm tra stale |
| `backend/src/TopProblem.Infrastructure/EvidenceFirstExtraction.cs:10` | Prompt phân loại hành vi |
| `backend/src/TopProblem.Infrastructure/EvidenceFirstExtraction.cs:47` | Prompt gắn nhãn trên đoạn nguồn |
| `backend/src/TopProblem.Infrastructure/EvidenceFirstExtraction.cs:102` | Giới hạn claim theo một hành vi chính |
| `backend/src/TopProblem.Infrastructure/EvidenceFirstExtraction.cs:147` | Pipeline v9 đang chạy |
| `backend/src/TopProblem.Core/Signals.cs:7` | Quy tắc ứng viên, thiên tiếng Anh |
| `backend/src/TopProblem.Core/Intelligence.cs:123` | Ngữ cảnh, depth và cắt theo budget |
| `backend/src/TopProblem.Infrastructure/ProblemDiscovery.cs:41` | Filter, date inference, lexical + semantic + RRF |
| `backend/src/TopProblem.Infrastructure/ProblemDiscovery.cs:132` | Dashboard/brief chỉ từ returned items |
| `backend/src/TopProblem.Infrastructure/ResearchBrief.cs:9` | Các điểm cơ hội/growth/confidence đang null |
| `backend/src/TopProblem.Infrastructure/ResearchDashboard.cs:14` | Tỷ lệ theo nội dung/account đã khử trùng |
| `backend/src/TopProblem.Infrastructure/ContentStore.cs:24` | Kích hoạt invalidation khi upsert |
| `backend/src/TopProblem.Infrastructure/IntelligenceLifecycle.cs:10` | Vô hiệu hóa cả thread và xóa unit dẫn xuất |
| `backend/src/TopProblem.Infrastructure/Queries.cs:20` | Search hội thoại theo keyword/Full-Text |
| `frontend/public/intelligence.js:68` | Các nhãn trạng thái/metrics người dùng đang thấy |
| `frontend/public/intelligence.js:120` | Discovery form, limit 10 và thông báo mode |

Bản kiểm tra này chỉ bổ sung tài liệu. Chưa thay đổi pipeline, prompt, model, cấu hình budget hoặc cơ chế lưu dữ liệu ứng dụng.

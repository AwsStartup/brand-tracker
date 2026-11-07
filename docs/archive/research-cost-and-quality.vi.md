# Đo chi phí tổng hợp và mức hữu ích

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 11/10/2026. BIZ-04 trong [lộ trình business](../operations/business-operations-and-email.vi.md): biết usage nào đã ghi, giữ đơn giá đúng thời điểm và thu phản hồi chất lượng từ khách. Đã bổ sung [nhật ký từng call AI/embedding](../operations/provider-call-journal.vi.md) cho luồng tổng hợp; chưa bao phủ mọi pipeline hoặc tự chấm độ chính xác.

## Trong giao diện

**Dưới câu trả lời tổng hợp:** mở “Kết quả này có giúp ích cho bạn?”, chọn Hữu ích / Một phần / Chưa hữu ích và lý do tùy chọn. Có thể sửa hoặc gỡ đánh giá. Yêu cầu tài khoản đăng nhập; chế độ local không có tài khoản không tạo phiếu. Áp dụng cả câu trả lời mới, câu trả lời từ lịch sử và phần AI tổng hợp của tìm trực tiếp khi cùng đi qua renderer câu trả lời.

**Quản trị → Chi phí nghiên cứu & mức hữu ích:** xem phần chi phí AI ước tính đã biết, số lượt còn thiếu thông tin, token đã ghi, cache, lượt hoàn và tỷ lệ đánh giá. Phần thu gọn cho đối chiếu 30 lượt mới nhất có model, phiên bản giá, trạng thái usage và mã lượt. Không đưa câu hỏi, comment, email hoặc API key vào API dashboard này.

## Đơn giá tại thời điểm chạy

- Mỗi `ResearchAnswerRun` mới tạo `ResearchCostSnapshot` trong cùng transaction với receipt/quota. Ghi provider, model cấu hình, model revision, phiên bản giá, thời điểm giá có hiệu lực và đơn giá input/output theo **VND / 1 triệu token**.
- Chọn bản giá mới nhất có hiệu lực không muộn hơn `CreatedUtc`, khớp chính xác provider/model. Bảng giá tương lai không áp cho lượt hiện tại. Không sửa snapshot khi đổi cấu hình giá.
- Mặc định `ResearchCosts:Rates=[]`. Không suy giá từ tên model, không tự gọi API để tìm giá. Lượt cũ thiếu snapshot vẫn thiếu; lượt mới chưa có giá vẫn lưu model và báo chưa có đơn giá.
- Công thức: `(input tokens × input rate + output tokens × output rate) / 1.000.000`, làm tròn bốn chữ số thập phân VND. Đây là **ước tính theo đơn giá cấu hình**, không phải hóa đơn provider hoặc chi phí đo trực tiếp.
- Snapshot giá được giữ; lượng token của dashboard theo lượt đọc từ receipt usage đã tồn tại. Nhật ký call/provider request ID nằm ở bảng riêng; chưa đối soát hóa đơn. Không cộng tổng hai bảng để tránh đếm trùng.

Ví dụ cấu hình **chỉ dùng làm fixture**, các số dưới không phải giá của một model thương mại:

```json
{
  "ResearchCosts": {
    "Rates": [{
      "Provider": "OpenAI",
      "Model": "example-model-id",
      "Version": "internal-rate-2026-10-11-v1",
      "EffectiveUtc": "2026-10-11T00:00:00Z",
      "InputVndPerMillion": 1000000,
      "OutputVndPerMillion": 2000000
    }]
  }
}
```

Người vận hành phải nhập giá đã đối chiếu với hợp đồng/provider và tỷ giá của mình, dùng version mới khi thay đổi. Ghi tỷ giá/nguồn giá trong hồ sơ vận hành; bản này chưa có trường riêng cho tỷ giá hoặc URL giá. Không cần nhập API key vào cấu hình ResearchCosts. Restart API để đọc cấu hình mới. Ngày hiệu lực phải có `Z` (UTC); không cho trùng model/ngày hiệu lực hoặc model/version. Đơn giá nằm trong 0–1 tỷ VND/triệu token.

## Không biến dữ liệu thiếu thành số 0

| Trường hợp | Hiển thị |
|---|---|
| Lượt đang chạy | Chưa xác định, chờ hoàn tất |
| Usage không đầy đủ, lỗi hoặc stale | Chưa xác định; token đã ghi vẫn hiển thị |
| Có gọi AI, đủ usage nhưng thiếu đơn giá lúc chạy | Chưa có đơn giá, không gán giá hiện tại |
| Cache hợp lệ, không gọi model và không có token mới | 0 chi phí **tạo nội dung AI mới**, không có nghĩa vận hành miễn phí |
| Không gọi model, không có token tạo nội dung | 0 cho phần tạo nội dung; embedding vẫn có thể phát sinh |
| Có usage và đơn giá hợp lệ | Ước tính theo snapshot |

Tổng tiền trên dashboard theo lượt chỉ cộng phần xác định được, đi kèm số lượt chưa biết. Nếu không có lượt nào xác định được thì tổng là `null`, không phải 0. Hoàn quota cho khách không xóa usage hoặc chi phí doanh nghiệp. Tổng này chưa gồm embedding; embedding phát sinh trong luồng tổng hợp được ghi riêng ở nhật ký call. Chưa bao gồm token cache giảm giá ở provider, browser, nguồn, retry chưa ghi đủ usage, lưu trữ, hỗ trợ và thuế. Không suy tổng lợi nhuận từ số này.

Phạm vi hiện tại là **câu trả lời tổng hợp** (`ResearchAnswerRun`), gồm chọn bài, tổng hợp và kiểm tra của cùng model Extraction; không bao gồm đầy đủ `AnalysisRun`, embedding corpus hoặc native search không có tổng hợp. Dashboard đọc tối đa 10.000 lượt mới nhất trong 30 ngày; nếu vượt sẽ hiện cảnh báo bị giới hạn, các tỷ lệ và tổng tiền khi đó cũng chỉ thuộc mẫu này. Danh sách chi tiết hiện 30 lượt, chưa có xuất ledger/phân trang.

## Cách tính phản hồi

- Một phiếu cho một kết quả gốc và chủ sở hữu của nó. `CachedFromId` được giải về lượt gốc, kiểm tra cùng owner; không tạo thêm phiếu khi đổi request key hoặc đọc cache. Sửa cùng giá trị không đổi thời điểm phản hồi.
- GET/PUT/DELETE nằm dưới `/api/account/research-feedback/{id}`; middleware hiện có kiểm tra session và CSRF. Khách không thể đọc/sửa phiếu người khác. Admin vẫn chỉ đánh giá kết quả của mình.
- PUT dùng kiểm tra freshness giống khi mở lịch sử, không gọi AI/embedding. Bằng chứng đổi/gỡ thì từ chối phiếu mới. DELETE vẫn cho gỡ phiếu cũ của chủ sở hữu.
- Transaction và khóa ứng dụng theo lượt gốc chống hai request tạo trùng. Khóa chính ở `RunId` là lớp bảo vệ cuối. Không nhận text tự do; chỉ rating và nhóm lý do định sẵn.
- Mẫu chất lượng: lượt gốc đang ở trạng thái Complete của tài khoản Member trong cửa sổ dashboard. Không tính phiếu Admin, cache như kết quả độc lập hoặc lượt đã chuyển stale. Trạng thái là dữ liệu receipt hiện có; dashboard không tái kiểm tra toàn bộ bằng chứng hoặc chạy AI.
- **Tỷ lệ phản hồi = số kết quả có phiếu / số kết quả đủ điều kiện.** **Tỷ lệ hữu ích = số phiếu Useful / số kết quả có phiếu.** Partial hiển thị riêng, không âm thầm gộp thành hữu ích. Mẫu rỗng trả `null`.
- Một tài khoản có thể đánh giá nhiều kết quả gốc: đơn vị là kết quả, không phải khách duy nhất. Chưa có chống nhiều tài khoản, hiệu chỉnh thiên lệch phản hồi hoặc đo chuyển đổi bằng thí nghiệm.

Đây là phản hồi tự chọn về mức hữu ích, **không phải accuracy, xác nhận sự thật hoặc đại diện thị trường**. Không dùng phiếu tự động để huấn luyện/xếp hạng hoặc thay đổi câu trả lời; cần gán nhãn chuyên gia, tách bộ kiểm thử và rà soát lý do trước.

## API

| API | Quyền / tác dụng |
|---|---|
| `GET /api/account/research-feedback/{id}` | Chủ sở hữu; đọc đánh giá đang lưu |
| `PUT /api/account/research-feedback/{id}` | Chủ sở hữu + CSRF; `{rating: Useful\|Partial\|NotUseful, reason: null\|Relevant\|Actionable\|OffTopic\|Shallow\|WeakEvidence\|MissingContext}` |
| `DELETE /api/account/research-feedback/{id}` | Chủ sở hữu + CSRF; gỡ phiếu, không gỡ kết quả |
| `GET /api/admin/business/research-metrics` | Admin; chỉ usage, chi phí ước tính và phản hồi tổng hợp |

Không có endpoint công khai sửa giá hoặc snapshot. Không làm thay đổi cách reserve/refund quota, cache key hoặc quyền đơn đã mua.

## Bước tiếp theo của BIZ-04

1. Đã ghi từng call AI/embedding trong luồng tổng hợp, cùng model trả về, request ID, cached tokens, latency và trạng thái chưa xác định. [Phạm vi và cách dùng](../operations/provider-call-journal.vi.md). Còn mở rộng legacy/corpus và đối soát provider/hóa đơn.
2. Đo browser seconds/request nguồn cho native search và crawl, liên kết lượt tìm trực tiếp với lượt tổng hợp/hoàn quota; giá nguồn có phiên bản.
3. Theo dõi độ trễ đến insight đầu tiên, số người quay lại đào sâu và cohort gia hạn; phân biệt người dùng mới/cũ và mẫu nhỏ.
4. Sau khi có telemetry đủ: thiết kế quota thu thập riêng và top-up, rồi mới sử dụng chi phí thực để quyết định discount/giá bán.

Email của phase trước vẫn cần SMTP hợp lệ; không phát sinh email hay lượt AI mới chỉ để đo dashboard hoặc lưu đánh giá.

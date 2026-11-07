# Nhật ký từng lần gọi AI và embedding

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 11/10/2026, bước tiếp theo của BIZ-04. Nhật ký giúp đối chiếu usage theo từng request và nhận biết chi phí còn thiếu, trước khi quyết định giá gói hoặc discount. Liên quan: [chi phí theo lượt và đánh giá hữu ích](../archive/research-cost-and-quality.vi.md), [business và email](business-operations-and-email.vi.md).

## Cách sử dụng

Quản trị → **Nhật ký gọi AI & embedding**. Mở bảng để tải metadata; chọn Tạo nội dung, Embedding hoặc Cache embedding, nhập mã lượt nghiên cứu tùy chọn và bấm Lọc nhật ký. Mỗi trang tối đa 25 dòng; bấm dòng để xem token, model trả về, mã request/response, thời gian, phiên bản giá và trạng thái provider. “Xem cùng lượt” lọc theo lượt gốc.

API `GET /api/admin/business/provider-calls?kind=all&offset=0&runId=<GUID>` chỉ cho Admin, trả `Cache-Control: no-store`. Bộ lọc loại: `all`, `Generation`, `Embedding`, `EmbeddingCache`. Cửa sổ 30 ngày, offset 0–5.000; tối đa 5.025 bản ghi có thể xem, thông báo khi bị giới hạn. Đây là giới hạn truy vấn, không phải thời hạn xóa dữ liệu. Mở bảng hoặc thay bộ lọc không gọi model, embedding, thu thập nguồn hay dùng quota.

## Phạm vi ghi nhận

- Các lần HTTP AI trong phần thực thi `ResearchAnswerService`: chọn bài, tổng hợp, kiểm chứng và embedding phát sinh trong cùng ngữ cảnh. Mỗi dòng liên kết `ResearchAnswerRun` gốc bằng `RunId`.
- Cache embedding truy vấn trong RAM tạo sự kiện `EmbeddingCache`, 0 token mới, không có HTTP request. Hai lượt đồng thời dùng cùng vector vẫn được ghi đúng chủ sở hữu lượt; một lượt gọi HTTP, lượt còn lại dùng cache.
- Câu trả lời được replay từ cache/lịch sử trả trước bước thực thi nên không tạo thêm dòng gọi AI.
- Chưa bao phủ toàn bộ trích xuất legacy `AnalysisRun`, embedding corpus chạy riêng hoặc browser/native search không tổng hợp. Không dựng lại nhật ký của các lượt trước migration.

Chỉ lưu metadata: provider, model cấu hình/model trả về, loại thao tác, thời điểm, thời gian phản hồi, HTTP status, mã request/response hợp lệ, token và mã lỗi nội bộ. Không lưu prompt, câu hỏi, comment, nội dung trả lời, API key, header xác thực hoặc body lỗi của provider vào bảng này. Mã định danh được kiểm tra ký tự và chiều dài trước khi lưu. Nội dung nghiên cứu/lịch sử hiện có vẫn tuân theo quyền truy cập của riêng chúng.

## Trạng thái và độ tin cậy

| Trạng thái | Ý nghĩa |
|---|---|
| `Started` | Đã lưu ý định gọi, chưa lưu được kết quả. Có thể tiến trình dừng trước/sau HTTP hoặc lỗi ghi kết quả; không suy là miễn phí hay chưa gọi |
| `ResponseReceived` | Đã nhận và parse JSON HTTP thành công; chưa xác nhận nội dung đáp ứng schema hoặc câu trả lời hoàn tất |
| `HttpRejected` | Provider trả HTTP không thành công; chưa có usage thì chi phí chưa xác định |
| `TransportUnknown` | Timeout, hủy hoặc lỗi kết nối; provider có thể đã xử lý, không suy 0 token |
| `InvalidResponse` | Không parse được JSON; metadata HTTP vẫn giữ, usage chưa xác định |
| `CacheHit` | Dùng vector cache cục bộ; 0 token/request mới |

Ghi `Started` vào SQL trước khi gửi HTTP. Nếu bước này thất bại, trả `UsageJournalUnavailable` và không gửi request. Timeout provider bắt đầu sau khi lưu journal. Khi đã gửi, ghi kết quả dùng scope SQL riêng và thời hạn 5 giây, kể cả request người dùng bị hủy. Nếu ghi kết quả thất bại, giữ `Started`, log loại lỗi; không thay kết quả provider hoặc tự gọi lại AI. Lần hoàn tất đầu tiên được giữ. Không bảo đảm usage không bao giờ mất khi SQL/tiến trình hỏng; trạng thái chưa xác định phản ánh giới hạn đó.

Usage được đọc ngay sau JSON, trước khi kiểm tra nội dung. Vì vậy response bị `incomplete`, từ chối hoặc sai schema vẫn có thể có token trong journal dù receipt cũ chưa ghi đủ. `ResponseReceived` không đồng nghĩa nghiên cứu thành công. Độ trễ đo HTTP và đọc/parse response, chưa gồm thời gian xếp hàng hoặc lưu nhật ký.

## Giá và cách tính

Dùng chung `ResearchCosts:Rates` trong [hướng dẫn cấu hình](../archive/research-cost-and-quality.vi.md). Cần thêm bản giá khớp chính xác model embedding nếu muốn ước tính embedding. Chọn giá có hiệu lực mới nhất tại **thời điểm bắt đầu từng call**, lưu bản sao đơn giá và version cùng dòng. Thay cấu hình sau này không đổi số đã lưu. Snapshot theo lượt trước đây dùng thời điểm tạo lượt nên có thể khác nếu giá đổi giữa chừng.

Mặc định bảng giá rỗng: vẫn ghi usage nhưng báo chi phí chưa xác định. Không tự lấy giá, đổi tiền hay gọi AI để tính giá. Công thức VND: `(input × input rate + output tính phí × output rate) / 1.000.000`, làm tròn 4 chữ số thập phân.

- OpenAI generation dùng `input_tokens`/`output_tokens`; reasoning nằm trong output nên không cộng thêm. `cached_tokens` giữ riêng, hiện toàn bộ input vẫn tính theo giá thường. [Tài liệu reasoning của OpenAI](https://developers.openai.com/api/docs/guides/reasoning).
- OpenAI embedding đọc `prompt_tokens`/`total_tokens`, output 0. Thiếu usage thì giữ `null`. [API Embeddings chính thức](https://developers.openai.com/api/reference/resources/embeddings/methods/create).
- Gemini lưu prompt, candidates, thoughts và tổng riêng. Với generation chỉ ước tính khi tổng khớp prompt + candidates + thoughts, cộng thoughts vào output đúng một lần; thiếu hoặc không khớp báo chưa xác định. [Gemini UsageMetadata](https://ai.google.dev/api/generate-content#UsageMetadata).
- Cache cục bộ có chi phí token mới bằng 0; cache phía provider là trường khác và có thể vẫn tính phí. Chưa áp giá cached input giảm, công cụ trả phí, batch, thuế hoặc đối soát hóa đơn.

Đây là **ước tính theo đơn giá cấu hình**, không phải hóa đơn thực tế. Không cộng tổng journal thêm vào tổng receipt để tránh đếm cùng call hai lần. Receipt cũ và journal có thể lệch khi receipt chỉ ghi usage sau validation; cần đối chiếu từng request trước khi đưa vào báo cáo kế toán. Không suy lợi nhuận từ các dòng đã biết khi còn dòng chưa xác định.

## Phần cần triển khai tiếp

1. Đo browser seconds/request nguồn, gắn với native search/crawl và phiên bản giá nguồn.
2. Tổng hợp một nguồn số liệu chi phí thống nhất theo request, có tỷ lệ coverage và đối soát hóa đơn/provider cache discounts.
3. Đo thời gian đến insight đầu tiên và phản hồi hữu ích theo cohort; dùng dữ liệu đủ mới thiết kế top-up và hạn mức thu thập.

Kiểm thử dùng HTTP/model giả và SQL riêng, không tạo lượt AI trả phí trong kho thật. Kết quả kiểm thử, migration và kiểm tra dữ liệu nằm trong [báo cáo tiến độ](../research/optimization-implementation-progress.vi.md).

# BrandTracker: lộ trình bản production

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

> Điểm kiểm kê mới ngày 12/10/2026: [Audit toàn hệ thống, đối chiếu 8 nền tảng và backlog triển khai](system-audit-and-product-plan-2026-10-12.vi.md). Báo cáo phân biệt chức năng đã có, bằng chứng kiểm thử và các gate chưa đạt; những số liệu bên dưới là snapshot lịch sử theo ngày ghi nhận.

**Phase 0 — 12/10/2026:** đã sửa [vòng đời logger Hangfire](../operations/hangfire-logging-lifecycle.vi.md) và thêm [health semantic có xác thực, cache và trạng thái UI](../operations/semantic-health.vi.md). 604/604 test .NET/SQL/HTTP đạt với EventLog mặc định; 2 bộ Playwright liên quan đạt. Đã khởi động lại worker semantic local và kiểm chứng ready. AUD-01 còn CI startup failure; SRC-01 còn capability nguồn/browser/AI/scheduler và freshness index. Tiếp theo: QUA-01 trace retrieval, QUA-02 baseline dữ liệu Việt thật, COST-01 reservation live+AI.

Cập nhật 11/10/2026. Mục tiêu thương mại: một studio biến hội thoại thành vấn đề có bằng chứng cho **ý tưởng startup** và **feedback doanh nghiệp**. Chất lượng phân tích, chi phí phục vụ và vận hành nguồn phải được đo trước khi mở bán rộng. Các tiêu chí dưới là mục tiêu release đề xuất, không phải chứng nhận hoặc kết quả đã đạt.

**QUA-01 — 12/10/2026:** đã bổ sung [trace truy hồi và lấy mẫu](../research/research-retrieval-trace.vi.md), lưu checkpoint vào bảng riêng và tải từ lịch sử theo quyền owner. Trace có rank từng đường, mẫu chọn bài, thành phần điểm comment và phần thực sự đóng gói; cache dùng trace gốc. Dữ liệu đã thay đổi/gỡ không được xuất trace cũ. Đây là nền đo cửa sổ truy hồi hiện tại; QUA-02 còn snapshot nguồn, nhãn người review và adapter vào scorer.

## Trạng thái hiện tại và khoảng cách tới release

**QUA-02 — bước công cụ, 12/10/2026:** đã nối [snapshot nguồn đúng phiên bản → phiếu review độc lập → chấm truy hồi theo đơn vị](../operations/retrieval-source-evaluation.vi.md). Snapshot kiểm tra owner/freshness và từ chối xuất một phần; phiếu ẩn tương tác/rank/rule. Scorer giữ stage chưa chạy là unknown, tách mẫu số bài/comment và chống leakage. Còn chọn pilot thật, hai reviewer, phân xử và đo baseline; chưa có gold accuracy.

| Hạng mục | Đã có | Còn cần chứng minh |
|---|---|---|
| Studio | Hội thoại theo bài/nhánh, comment paging, graph D3, tổng hợp có bằng chứng, lịch sử/cache; dashboard ECharts hệ thống | Dashboard nghiên cứu của khách theo phạm vi; kiểm tra usability với người mới, font/nhãn/nút xuyên suốt |
| Ngữ nghĩa/tiếng Việt | Chuẩn hóa teencode, filter/selection có ngữ cảnh, semantic index, budget, tách bằng chứng/suy luận/giả thuyết | Tập Việt Nam được người gán nhãn độc lập; precision/coverage theo câu hỏi; không đồng nhất heuristic với nhãn chuẩn |
| Thu thập | Native search nhiều nền tảng, cập nhật bài/comment, lịch theo chủ đề, worker/job state | Phiên hợp lệ Facebook/Threads/TikTok và đủ reply; soak test lịch dài ngày; xử lý hạn chế nguồn trong môi trường deploy |
| Dữ liệu | SQL, metadata liên kết/react khi nguồn trả, chính sách giữ nội dung, backup đã verify local | Restore vào máy sạch, đối chiếu phiên bản/quan hệ và đủ khóa; capacity/index/restore time dưới tải thật |
| Business | Gói trả trước, snapshot quyền, mã giảm giá, quota/refund, payment review, mô phỏng biên | Thanh toán thật/đối soát hoàn tiền, renewal cohort, trần chi phí server theo gói, quota thu thập riêng |
| Chi phí | Snapshot giá, journal AI/embedding trong tổng hợp, unknown/coverage, feedback khách | Browser/source/corpus/legacy, cached token pricing, đối soát hóa đơn; chưa có lợi nhuận thực |
| Email | Xác minh/opt-in, outbox mã hóa, dedup/lease/retry, lịch sử và worker riêng | SMTP/domain/inbox thật, bounce/complaint, khôi phục khóa và cảnh báo queue age |
| Hạ tầng | Docker .NET, local compose, health ready, jobs tách queue | Image worker Node/Playwright/Python, HTTPS, persistent keys, CI/staging/load/rollback; Docker production chưa kiểm chứng |

`compose.yaml` hiện ghi rõ local development, dùng SQL Developer, tài khoản sa và trust server certificate; không lấy nguyên cấu hình này làm production. SQL Developer được cấp phép cho development/test, không phải server production. [Microsoft SQL editions](https://learn.microsoft.com/en-us/sql/sql-server/editions-and-components-of-sql-server-2022?view=sql-server-ver17).

`Dockerfile` runtime chỉ có .NET, không copy `tools/` hoặc cài môi trường browser/Python. API-only container chưa chứng minh chạy native search và encoder/filter ngoài tiến trình. Nên tách worker image được pin version/model digest, health capability và ngân sách tài nguyên; API giữ workflow/receipt. Node/Python phải được smoke test trong đúng image phát hành, không dùng kết quả Windows local thay cho bằng chứng Linux deploy.

Kiểm tra kho thật ngày 11/10: giữ **3.507 dòng**, nhưng chỉ **1.198** dòng Available đang dùng được. Có **2.289** dòng Expired lịch sử đều không còn Body, cùng 20 dòng Deleted/Removed/Suppressed. Chính sách hiện tại `AutoExpireContent=false`; đợt dashboard không thay nội dung hoặc trạng thái. Cần tìm backup trước lúc mất body hoặc crawl lại từ nguồn khả dụng và upsert có kiểm tra phiên bản; không đổi Expired thành Available khi chưa có nội dung. Admin inventory cũng có 7 dòng source `fixture`; cần phân biệt dữ liệu mô phỏng khi đánh giá thị trường/pilot. Biên bản: `artifacts/studio-analytics-storage-check.json`.

**Đợt phục hồi tiếp theo ngày 11/10:** đã thêm [workspace recovery](../operations/data-recovery.vi.md), kiểm tra backup ở database tạm chỉ đọc, preview/apply có transaction/idempotency/audit và crawl/resume có budget. Backup ngày 04/10 phục hồi 332 dòng; thử nguồn Hacker News phục hồi thêm 21 dòng cũ và thu 9 comment mới. Kho có 3.516 dòng, 1.560 dùng được; còn 1.936 Expired thiếu body. Native pilot vẫn Partial tại 30 request vì còn cursor, dù 21 dòng mất của bài đã phục hồi. Không đổi Deleted/Removed/Suppressed. Đây là cải thiện dữ liệu có kiểm chứng, chưa phải khôi phục toàn bộ kho hoặc đánh giá chất lượng insight.

## Các phase và điều kiện hoàn thành

**QUALITY-01 đã triển khai:** [công cụ đánh giá retrieval + answer tiếng Việt](../research/research-quality-evaluation.vi.md) chạy offline, có provenance, review coverage, báo lỗi và kiểm tra group/evidence không lọt giữa hai split. Sáu ca tự tạo chỉ kiểm tra scorer. Thứ tự kế tiếp: QUALITY-02 trace truy hồi có quyền owner → QUALITY-03 baseline hai người gán nhãn → COST-02 budget live/AI → RELEASE-02 staging và pilot email/payment. Không xem điểm fixture là hoàn tất PROD-03.

**CI-01 đã cấu hình:** [GitHub Actions kiểm tra scorer và build/publish Release](../operations/ci-quality-build.vi.md), pin SHA actions, quyền chỉ đọc, kiểm tra asset và không đóng gói local settings. Đây là bước đầu của PROD-04; chưa bao gồm SQL integration, browser/worker runtime hoặc deploy. Kết quả mỗi SHA được ghi ở tab Actions của repo.

| Phase | Công việc cụ thể | Điều kiện để chuyển phase |
|---|---|---|
| PROD-01: quan sát hệ thống | Dashboard 7/30/90 ngày, source/run/customer feedback, chi phí có coverage, bảng chi tiết và theme | **Đã triển khai đợt này.** SQL/HTTP/UI đạt; KPI có định nghĩa, null/empty đúng. [Hướng dẫn](../research/studio-analytics.vi.md) |
| PROD-02: giá thành và hạn mức | Ghi browser seconds/request theo nguồn; liên kết live→crawl→AI; dự toán trước chạy, reserve đủ quyền cho live+AI; trần tiền/thời gian server và chi phí vẫn giữ khi hoàn quota | Replay/cạnh tranh không thu hai lần; không vượt budget; chi phí thiếu được báo; các đơn cũ giữ quyền snapshot. Ưu tiên tiếp theo |
| PROD-03: chất lượng insight | Khôi phục/crawl lại body lịch sử theo nguồn khả dụng; tách fixture; bộ đánh giá Việt/teencode, nhãn pain/experience/counterpoint/context, tập test theo bài/thời gian; đo retrieval và grounded answer riêng | Có tập khách thật được gán nhãn, phản chứng và câu không có lời đáp; nguồn trích dẫn mở đúng; lỗi ngoài phạm vi biết abstain. Regression test không thay cho accuracy |
| PROD-04: vận hành release | CI + SQL integration, images/API-worker, capability checks, HTTPS/keys, secrets, backup/restore, tracing/correlation, queue age/alerts, load và rollback | Chạy trên staging từ môi trường sạch; restore có số đếm/checksum/quan hệ; restart không mất session/outbox/history; chạy lịch ít nhất 72 giờ có biên bản. Thời gian này là gate đề xuất |
| PROD-05: pilot trả tiền | Payment/SMTP thật, quy trình review/refund, tự phục vụ khôi phục account, support và incident runbook; thử bán các gói cá nhân hiện có | Có đối soát giao dịch đúng/sai/trùng/hết hạn và hoàn tiền; email gửi/opt-out/bounce; khách nhận giá trị có nguồn, chi phí và hỗ trợ được ghi |
| PROD-06: mở rộng | Top-up ledger, hạn mức live riêng, báo cáo định kỳ; sau đó workspace/ghế/tenant isolation rồi cohort/discount tăng trưởng | Test chéo tenant trên query/cache/export/source/report; gói có quyền thực thi; không mở Team trước khi dữ liệu cách ly |

Không đợi mọi nền tảng truy cập được mới tạo giá trị: pilot chỉ mở những nguồn đã chứng minh và nói rõ phần thiếu. Tác vụ source bị login/challenge phải trả trạng thái nguyên nhân, không giả số comment hoặc âm thầm dùng web search thay native. Không thu thập nội dung bí mật vào catalog chung.

## Business model thực thi được

Giữ **Free → Explorer → Founder → Research Pro**, cùng chất lượng bằng chứng; khác hạn mức phục vụ. Dùng giá thử nghiệm hiện có 149.000/399.000/999.000 VND cho 30 ngày và 30/100/300 lượt. Giá chưa được chứng minh có lợi nhuận. Quyền đơn đã mua không đổi khi cấu hình gói thay đổi. [Bảng giá, quota và discount hiện có](../operations/business-model-and-pricing.vi.md).

Hai đường sử dụng: (1) tìm trong kho → tổng quan → chọn hướng → đọc bằng chứng; (2) thiếu dữ liệu → chọn nguồn/keyword/budget → thu thập bổ sung → AI tổng hợp tùy chọn. Màn hình trước chạy phải chỉ rõ phần dùng lượt và nguồn chưa xác minh. Đọc lịch sử/cache còn hiệu lực và mở bằng chứng không tiêu thêm lượt nghiên cứu. Với live+AI hiện có thể là hai lượt; PROD-02 cần kiểm tra/reserve đủ trước khi bắt đầu live.

Tách quota **nghiên cứu** và **thu thập bổ sung** cho các gói mới sau khi có ledger và dữ liệu giá thành. Tránh bán “unlimited crawl”, lifetime hoặc SLA mọi nền tảng khi chi phí/nguồn không kiểm soát được. Research Pro hiện là một người dùng; Team chưa có ghế/workspace và không mở bán bằng cách đổi tên gói.

Discount ra mắt đề xuất: dùng cơ chế hiện có, 20% lần mua đầu, giới hạn tài khoản/tổng lượt và ngày kết thúc; nhập dạng nháp, chỉ bật sau kiểm tra biên đóng góp trong kịch bản dùng hết quota. Không tự tạo/bật mã từ lộ trình này. Ưu đãi sinh viên dùng danh sách xác minh riêng; hoàn tiền cần đảo quyền/thưởng theo ledger khi cơ chế thưởng được triển khai. Không ghi “bán chạy nhất” hoặc giảm giá so với giá chưa từng bán.

Đo ba kết quả để quyết định nâng/giảm giá: **giá thành theo loại tác vụ**, **insight được khách đánh giá hữu ích**, **khách quay lại/gia hạn**. Luôn đi kèm mẫu, coverage, hoàn lượt và hỗ trợ. Tiền gói đã xác nhận chưa phải MRR/lợi nhuận. Biên đóng góp tính cả nguồn/browser/support; tổng token đơn lẻ không đủ quyết định discount. [Mô phỏng kinh tế và email](../operations/business-operations-and-email.vi.md).

Kênh doanh nghiệp trước Team: nghiên cứu có người phụ trách và báo giá theo phạm vi, xác minh dữ liệu khả dụng trước cam kết. Báo cáo giao bằng chứng/giới hạn/câu hỏi kiểm chứng, không hứa doanh thu startup hoặc kết luận đại diện toàn xã hội từ mẫu drama.

## Studio cho khách: phase UI kế tiếp

**Đã triển khai workspace chủ đề** tại `/#research`: lưu riêng theo tài khoản, chọn kết quả lịch sử, dashboard ECharts và năm tab Tổng quan/Phát hiện/Bằng chứng/Lịch sử/So sánh; popup tạo/sửa/đối chiếu. [Hành vi và giới hạn](../research/research-topics.vi.md). Tab So sánh chọn 2–5 kết quả, khử trùng bằng chứng, cảnh báo phạm vi khác nhau và giữ kiểm tra hiệu lực từng lượt; so sánh không gọi AI. Đã thêm [tổng hợp AI chủ đề](../research/topic-synthesis.vi.md): preview trước chạy, tối đa hai call, quota/receipt/cache, kiểm chứng citation và truy vết kết quả nguồn. Các chênh lệch mô tả tập trích dẫn, chưa phải xu hướng xã hội. Ưu tiên kế tiếp: đánh giá chất lượng trên ca tiếng Việt có người review; theo dõi có opt-in, ngân sách kỳ và thông báo. Chưa tự crawl/AI theo lịch chủ đề.

1. Trang bắt đầu chỉ có hai mục tiêu Startup/Feedback; chọn lĩnh vực/thương hiệu, nhóm người và khoảng thời gian. Gợi ý thu hẹp câu quá rộng trước bước tính phí.
2. Research dashboard theo phạm vi đã chọn: nguồn/thời điểm, bài độc lập, comment đọc được, nhánh thiếu, phương pháp phân loại và coverage. Màu nhận diện pain/experience/solution/counterpoint phải giữ cùng nghĩa từ chart tới graph.
3. Biểu đồ chọn nhánh/cụm và mở inspector bằng chứng tại chỗ; không kéo người dùng xuống toàn bộ comment. Heatmap/treemap chỉ thêm khi có metadata đủ, không dựng tỷ lệ cảm xúc/bot từ nhãn Unknown.
4. Chế độ cơ bản mặc định, nâng cao thu gọn: budget, threshold, lớp lọc, model và source state. Nút hành động chỉ xuất hiện khi có tác dụng; trạng thái giữ/thu hồi kết quả giải thích bằng dữ liệu thật.
5. ECharts cho time series/distribution, D3 cho network; không đưa Chart.js/Plotly cùng nhiệm vụ chỉ để tăng số thư viện. Thư viện thêm phải có nhu cầu, bundle budget, version pin, license, accessibility và lifecycle test.

## Theo dõi chủ đề theo tài khoản

**WATCH-01–04 đã có luồng triển khai:** [bản nháp/dự toán](../research/topic-watch-draft.vi.md) và [bật theo dõi keyword, thông báo, email opt-in](../research/topic-follow.vi.md). Lịch có owner, snapshot cấu hình, trần 30 ngày, atomic cycle/live/usage, pause/refund, phục hồi enqueue, fingerprint bài/comment/react và digest ngày. Không tự bật khi tạo chủ đề hoặc lưu nháp. Lượt AI chưa được giữ trước: quota được kiểm tra lại khi gọi AI; đã có kiểm tra toàn corpus để dùng lại kết quả AI gốc sau TTL cho lịch theo dõi. Cache hit có receipt 0 AI/embedding, giữ AsOfUtc, không nhân bản kết quả trong chủ đề. Cần bổ sung reservation AI và soak test nguồn/SMTP trước mở bán rộng. Lịch thông báo đã có phân trang 20 lượt, lọc thay đổi/chưa đọc và bảo vệ phản hồi khi đổi chủ đề. Lịch quản trị toàn cục vẫn độc lập.

## Gate phát hành chính thức

Đã chuẩn bị [phiếu A/B và scorer tổng hợp tiếng Việt](../research/paired-synthesis-evaluation.vi.md), gồm 8 ca synthetic và output cố ý có lỗi; có [xuất snapshot theo owner từ dashboard và import offline](../research/topic-evaluation-export.vi.md), [giao diện gán nhãn nguồn và kiểm tra trước A/B](../operations/source-annotation.vi.md), [đối chiếu hai phiếu nhãn nguồn](../operations/source-agreement.vi.md). Đây là công cụ phục vụ review độc lập; chưa hoàn thành gate chất lượng. Tiếp tục gán nhãn ca thực tế, hai reviewer, phân tích lỗi theo slice. Hạng mục kỹ thuật tiếp theo cho chủ đề: preview/cấu hình lịch opt-in và reservation ngân sách, chưa tự bật cron/email từ chủ đề mới.

- CI build Release và kiểm thử SQL không skip; browser mobile/light/dark/keyboard, owner isolation, CSRF, cache không thu hai lần, source cancellation và receipt recovery.
- Image worker capability phải ready trên staging; cấu hình AI/SMTP/payment không được dùng như bằng chứng provider hoạt động.
- Backup DB + khóa Data Protection và restore độc lập thành công. Container cần khóa bền vững qua restart/redeploy. [Microsoft Data Protection](https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/configuration/default-settings).
- Chạy tác vụ nghiên cứu và thu thập thật có trần; quan sát retry, lỗi, queue age, SQL cost và RAM/CPU; đề ra SLO dựa trên kết quả đo, không tự tuyên bố 99,9%.
- Thanh toán/hoàn tiền/email và quy trình hỗ trợ có biên bản; phạm vi gói/quyền truy cập/retention được mô tả khớp code. Nội dung crawl không tự xóa theo yêu cầu đã chốt.
- Chất lượng insight được người đánh giá ngoài nhóm phát triển; đo theo từng mục tiêu và nguồn. Không gọi heuristic comment, bot Unknown hoặc feedback tự chọn là thang chuẩn đã được xác thực.

Sau PROD-01, tiếp tục phục hồi 1.936 dòng lịch sử còn thiếu từ nguồn khả dụng trong PROD-03; không tự lặp nguồn bị chặn. Chuẩn bị tập đánh giá tiếng Việt để đo lợi ích của dữ liệu phục hồi đối với kết luận. PROD-02 tiếp tục đo chi phí nguồn/browser và chặn vượt budget trước mở bán rộng. Chỉ mở pilot sau khi các gate dữ liệu/chất lượng/vận hành/thanh toán phù hợp phạm vi nguồn đã đạt. Kết quả kiểm thử đợt này và các giới hạn ở [báo cáo triển khai](../research/optimization-implementation-progress.vi.md).

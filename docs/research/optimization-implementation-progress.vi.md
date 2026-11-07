# Tiến độ triển khai sau đối chiếu vnSocial — 08/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Đợt đầu triển khai các nền tảng của OPT-01/02/03/04 trong [backlog](vnsocial-benchmark-and-optimization.vi.md). API local đã được build và chạy lại với migration mới. Đây chưa phải hoàn tất cả 12 hạng mục.

## Đã hoạt động

### OPT-02: phân biệt nội dung, ngữ cảnh và tương tác

- `ContentRevisions` tạo fingerprint text, context, evidence và observation riêng. Điểm like/react hoặc raw metadata đổi không làm mất `AnalysisUnits`, `ProblemMentions` và vector trích xuất text.
- `Version` dựa trên payload thực tế thay vì chỉ tin `ContentHash` của adapter. Adapter quên cập nhật hash vẫn không làm quote cũ tiếp tục hợp lệ khi body đổi.
- Dấu thời gian UTC từ crawler và `datetime2` khi đọc từ SQL được chuẩn hóa trong fingerprint, tránh nhận nhầm một lần cập nhật like thành thay đổi nội dung do khác `DateTime.Kind`.
- Di chuyển comment giữa bài vô hiệu hóa cả bài cũ và mới. Thêm reply, đổi text/ngữ cảnh, hết hạn hoặc xóa chủ động vẫn qua cơ chế bảo vệ bằng chứng.
- Câu trả lời nghiên cứu hiện có assessment/tương tác trong prompt, nên vẫn được đánh dấu stale khi observation đổi. Chưa giữ được từng claim văn bản riêng trong một câu trả lời hỗn hợp số liệu/text; cần bước claim-dependency sau này.
- Startup nâng các receipt legacy chỉ khi thread hash và từng context hash cũ khớp nguyên trạng. Không gọi AI, không khôi phục run obsolete, không công nhận bằng chứng đã đổi.

Phần chưa có: phiên bản nội dung lịch sử bất biến, invalidation tới từng claim thay vì toàn bài khi text/reply đổi. Các fingerprint hiện là tính toán trong mã, không phải bảng lịch sử `ContentRevision` hoàn chỉnh.

### OPT-03: chỉ mục ngữ nghĩa bền vững

- Bảng `CorpusEmbedding` lưu vector theo ContentId, model/chunker version và dependency hash.
- Job nền quét theo ID, tạo vector cho phần chưa có hoặc đã sửa; không còn giới hạn việc lập chỉ mục ở 256 nội dung mới nhất.
- Nội dung dài được chia chunk chồng lấp; có ngữ cảnh bài/parent. Query mã hóa một câu hỏi, đọc tất cả vector hợp lệ trong phạm vi theo trang SQL, giữ tối đa 120 ứng viên.
- Kiểm tra lại nguồn, phạm vi và context sau tìm kiếm; vector stale không được dùng trước khi background sửa xong.
- RRF kết hợp local index, lexical và vector trích xuất đã có. Local seed không còn chặn nhánh vector trích xuất; nhánh này vẫn dùng quota embedding hiện có nếu được cấu hình và có dữ liệu hợp lệ.
- UI phân biệt tìm trên chỉ mục, chế độ cửa sổ cũ và `CorpusIndexPending`. Chính sách lưu nguồn không thời hạn giữ nguyên.

Giới hạn: exact scan tăng chi phí theo kích thước kho; chưa có ANN/cross-encoder hay ngưỡng relevance được hiệu chỉnh. Cosine > 0 chỉ tạo ứng viên, không xác nhận đúng nghĩa. Giới hạn model 256 token vẫn có thể cắt một phần chunk/context. Chưa triển khai claim theo nhánh hoặc tổng hợp nhiều bài thành cụm vấn đề mới.

### OPT-01: bộ đo ban đầu

`tools/research-evaluation` nhận judgments và ranked IDs, tính Recall@k/nDCG@k, báo hit chưa gán nhãn, bắt lỗi bỏ câu hỏi và trùng kết quả. Có hướng dẫn gán nhãn và phân chia theo hội thoại/thời gian. Coverage thực tế nằm trong `LocalDocuments`, `LocalAvailable`, `LocalError` của câu trả lời và số liệu job nền.

Chưa có tập 1.000 comment được người đánh giá, chưa hiệu chỉnh classifier, chưa có cost ledger đầy đủ hoặc telemetry percentile dài hạn. Test encoder giả chỉ kiểm tra cơ chế lưu/truy hồi, không phải độ chính xác model.

### OPT-04: backup và thử khôi phục

Đã tạo full backup `COPY_ONLY WITH CHECKSUM` trước migration và chạy `RESTORE VERIFYONLY WITH CHECKSUM`. Sau đó khôi phục vào database tách biệt `TopProblemRestoreTest_<guid>`, đọc được **2.611 dòng Contents**, rồi dọn database thử. Database đang chạy không bị ghi đè. Biên bản và vị trí backup ở `artifacts/optimization-backup.json`, `artifacts/optimization-restore-result.json`.

Bản backup này chứa trạng thái hiện tại, bao gồm các dòng đã mất text từ TTL trước đây; không phục hồi được nội dung đã purge trước lúc sao lưu. Chưa có lịch backup tự động, giám sát dung lượng hoặc xử lý tái crawl các dòng cũ; OPT-04 chưa hoàn tất toàn bộ.

## Kiểm chứng

- Build .NET thành công, không warning/error.
- Vòng cuối: **404/404 test .NET/SQL**, không skip, `artifacts/optimization-final-results`. Gồm hồi quy Content-Length, dấu thời gian sau SQL round-trip, hợp nhất hai nhánh vector, phạm vi index và lifecycle.
- Worker Python: **6/6 test**; scorer: **3/3 test**. Không gọi model bên ngoài trong các test này.
- API `/health/ready` trả 200. Browser kiểm tra chính sách không tự hết hạn vẫn hiển thị đúng; kiểm tra render coverage chỉ mục bằng fixture không có lỗi JavaScript hoặc gọi AI. SQL xác nhận 314 nội dung Available, 0 dòng Available còn hạn lưu hữu hạn, 307 vector nguồn công khai.
- Kho live có **307/307 nội dung công khai hợp lệ** được lập chỉ mục; 7 fixture nằm ngoài scope công khai. Bốn lượt thử truy hồi local: **2.026 ms** lần đầu trong process đo, rồi **223/261/239 ms**. Đây chỉ là thời gian truy hồi sau khi index đã tạo, không phải thời gian AI viết câu trả lời, p95 hoặc SLA.
- Các lượt đo không có nhãn relevance nên không suy ra accuracy; cùng câu hỏi thiếu bằng chứng vẫn có thể sinh ứng viên cosine dương và phải qua bước chọn/kiểm tra sau đó. Báo cáo thô: `artifacts/corpus-live-result.json`.
- GitNexus impact đã chạy trước chỉnh sửa; `ContentStore.UpsertAsync` HIGH, `IntelligenceLifecycle.InvalidateAsync` CRITICAL, `ResearchAnswers.FreshAsync` HIGH. Đã kiểm tra hồi quy crawl, suppression, context, freshness và legacy upgrade. `Program` và symbol mới chưa có trong index, được kiểm tra thủ công. `detect_changes(compare, main)` còn gồm nhiều thay đổi từ lượt trước; không tự commit/stage lại workspace.

## Vận hành và bước kế tiếp

- Worker local: `tools/local-semantic/start.ps1`; API cần `LocalSemantic.Enabled=true`, token loopback hợp lệ. `PersistentIndex` mặc định true. Worker chưa tự khởi động cùng Windows.
- Tạm quay về đường cũ bằng `LocalSemantic.PersistentIndex=false`; không drop bảng hoặc xóa nguồn. Nếu worker ngừng, ứng dụng báo degraded và dùng đường truy hồi còn hoạt động.
- Ưu tiên tiếp theo: bộ nhãn người đánh giá cho OPT-01; lịch discover/refresh/continue của OPT-05; claim theo nhánh và ThreadFinding incremental của OPT-06. OPT-07–12 chưa triển khai trong đợt này.

## Cập nhật 09/10/2026 — OPT-05

Đã triển khai và áp dụng lịch discover/refresh/continue/retry cho HN/Reddit với checkpoint bền vững, giới hạn ngân sách, retry/backoff và danh sách bài theo dõi trên giao diện. **413/413 test .NET/SQL đạt**. Xem [hành vi, kiểm chứng và phạm vi chưa triển khai](../operations/scheduled-observations.vi.md). OPT-06 và scheduler tìm native đa nền tảng theo câu hỏi vẫn chưa hoàn tất.

## Cập nhật 09/10/2026 — OPT-06, bước 1

Đã thêm lấy mẫu anchor + reply liên quan, kiểm tra ngữ cảnh thực sự nằm trong prompt và cơ sở kết luận theo comment/nhánh/tài khoản. Giao diện một bài và nhiều bài có chi tiết thu gọn, mở gốc nhánh và cảnh báo lời trùng/thiếu ngữ cảnh. Giữ trần 3 lượt AI; không đổi retention. **421/421 test .NET/SQL đạt** ở vòng kiểm thử toàn bộ; Playwright đạt cho cả hai nơi hiển thị. Xem [luồng, giới hạn và phần incremental chưa triển khai](branch-evidence-synthesis.vi.md).

## Cập nhật 09/10/2026 — OPT-06, bước 2

Đã thêm cache trích xuất text và vector theo anchor/chuỗi cha, xác thực lại nguồn trước dùng lại, loại cache theo phụ thuộc khi sửa/xóa, và chỉ số `Reused` trên giao diện phân tích hội thoại. Migration áp dụng sau backup; **429/429 test .NET/SQL đạt**. Chưa cache kết luận tổng hợp toàn bài hoặc tự backfill kết quả legacy. Xem [hành vi, chi phí và giới hạn](incremental-extraction-reuse.vi.md).

## Cập nhật 09/10/2026 — Refresh bài đã crawl

Đã thêm **Cập nhật bình luận** ở danh sách hội thoại và trang bài: quét mới từ đầu nguồn, ngân sách comment mới, upsert giữ nội dung cũ, theo dõi tiến độ và tải lại trình đọc theo thao tác người dùng. Có chống gửi trùng, kiểm tra quyền/CSRF và phối hợp hàng đợi scheduler. **433/433 test toàn bộ**, cùng **5/5 test refresh** sau bổ sung HTTP đạt; ba bộ Playwright đạt. Xem [hành vi và giới hạn](../operations/thread-refresh.vi.md).

## Cập nhật 09/10/2026 — Không gian đồ thị

Vùng vẽ theo màn hình, bảng thống kê/chọn bài không đẩy canvas xuống, bộ lọc nâng cao thu gọn, chi tiết node dock bên phải trên desktop và mở ở phần dưới trên mobile. Có quay lại toàn mạng và công cụ đầy đủ khi phóng lớn. Ba bộ Playwright đồ thị và kiểm thử GraphLens/GraphAnalytics đạt. Xem [thao tác và kiểm chứng](graph-workspace-usability.vi.md).

## Cập nhật 10/10/2026 — Tìm node và thẻ bộ lọc

Thêm danh sách kết quả ngay dưới ô tìm node; chọn kết quả để xem chi tiết và đưa camera đến node. Các điều kiện lọc và lớp bị ẩn có thẻ bỏ riêng, dùng được khi bảng lọc đã đóng; giữ focus bàn phím và hàng thẻ cuộn ngang trên mobile. Ba bộ Playwright đồ thị cùng GraphLens/GraphAnalytics đạt. Chi tiết trong [tài liệu đồ thị](graph-workspace-usability.vi.md).

## Cập nhật 10/10/2026 — Native search nhiều nền tảng

Tách keyword tìm trực tiếp khỏi câu hỏi AI; tìm tối đa 20 kết quả mỗi nguồn, giữ rank/URL/title/snippet theo nền tảng và hiển thị riêng với ngân sách tải bình luận 1–2 bài. Bổ sung video filter YouTube, Threads top, Facebook group permalink và quan sát response search TikTok đúng keyword. Kiểm tra live ẩn danh: YouTube trả 5 video; các nguồn còn lại báo giới hạn truy cập/xác minh, chưa tuyên bố đã tìm được bài. **436/436 kiểm thử toàn bộ đạt**, cùng hai bộ kiểm thử Node/Playwright cho provider và giao diện. API khởi động lại, health ready 200. Xem [nghiên cứu GitHub, cách dùng và phần còn lại](../operations/native-multiplatform-search.vi.md).

## Cập nhật 10/10/2026 — Native search, bước 2

Thêm sort riêng theo nền tảng (Reddit liên quan/mới nhất/top, Threads top/mới nhất, YouTube liên quan/phổ biến), server từ chối sort không hỗ trợ, truyền qua job/browser và chuẩn hóa hash. Metadata Reddit có title/selftext/community/score/comment count/ngày đăng; giữ số 0, điểm âm và trường thiếu. Giao diện báo trạng thái cấu hình phiên ở mức chưa xác minh, có link mở search gốc. Native YouTube popular kiểm tra live trả 3 video; **449/449 kiểm thử toàn bộ**, cùng hai bộ Node/Playwright đạt. Xem [thông số, bằng chứng và giới hạn live](../operations/native-multiplatform-search.vi.md).

## Cập nhật 10/10/2026 — Native search, bước 3

Thêm thời gian riêng cho Reddit/YouTube, kết hợp với thứ tự native; nguồn chưa xác minh không hiện bộ chọn thời gian. Giữ hash cũ khi không thêm filter; kết quả ghi khoảng thời gian và thời điểm tìm. Progress ghi URL đã thu thập để sửa đánh dấu sai khi permalink được chuẩn hóa. YouTube “FPT” + Popularity + This week kiểm tra live trả 3 video; **463/463 kiểm thử toàn bộ** và hai bộ Node/Playwright đạt. Không đổi retention hoặc tự gọi AI. Chi tiết trong [tài liệu native search](../operations/native-multiplatform-search.vi.md).

## Cập nhật 10/10/2026 — Facebook / Threads / TikTok, bước 4

Dùng chung phiên riêng cho search và tải bài/comment/reply, tự đọc lại khi đổi/xóa file, giới hạn cookie theo nguồn và báo phiên hỏng/hết hạn. Facebook bootstrap form theo tài khoản; Threads cập nhật LSD/header khi đổi phiên; TikTok dùng cùng cookie và User-Agent. Sửa Facebook bỏ nhầm nội dung thường là quảng cáo, gộp permalink Threads theo shortcode, giữ metadata TikTok và kết quả search một phần. Kiểm thử xuyên tiến trình phát hiện và đã sửa lỗi bảng mã làm hỏng tiếng Việt trên Windows bằng UTF-8 tường minh.

**474/474 kiểm thử .NET/SQL/HTTP đạt**, build 0 warning/error; có kiểm thử Node/Playwright theo nguồn, session và giao diện. Live chưa đăng nhập vẫn bị giới hạn: Facebook page unavailable, Threads login required, TikTok challenge. Người dùng chọn tiếp tục kiểm thử độc lập trước; chưa xác nhận truy cập có đăng nhập hoặc đủ mọi reply. CLI session/doctor, hướng dẫn và các giới hạn còn lại trong [tài liệu vận hành ba nguồn](../operations/facebook-threads-tiktok-operations.vi.md).

## Cập nhật 10/10/2026 — Lịch sử và cache câu trả lời AI

Thêm lịch sử SQL theo người dùng, mở lại qua GET không gọi AI; bộ lọc/phân trang trong Khám phá, usage và nhãn cache/usage chưa đầy đủ. Câu hỏi trùng với request key mới tự dùng kết quả còn hiệu lực, không trừ quota và không gọi embedding/model; cache tối đa 24 giờ, kiểm tra snapshot toàn phạm vi và bằng chứng. Hết TTL vẫn giữ lịch sử, nguồn bị gỡ/đổi không hiển thị kết luận cũ. Submit trích xuất trùng khi đang chạy dùng lại run, các lượt hoàn tất tiếp tục dùng cache unit/vector hiện có.

**485/485 kiểm thử .NET/SQL/HTTP đạt**, build 0 warning/error; năm bộ Playwright liên quan đạt. Backup COPY_ONLY/CHECKSUM đã verify, migration áp dụng, 3.197 nội dung crawl giữ nguyên, API health ready 200. Tìm trực tiếp mới vẫn search/crawl mới; cache bước này áp dụng cho AI tổng hợp, không khẳng định cache native search. Xem [cách dùng, cơ chế, giới hạn và kiểm chứng](research-history-cache.vi.md).

## Cập nhật 10/10/2026 — Hiệu ứng xử lý và tiến độ thật

Thêm Processing Studio cho Khám phá, tổng hợp bài, trích xuất comment và native search: quỹ đạo/vệt quét, chữ nguồn hiện dần, bước xử lý, elapsed time và số liệu thực tế. Bộ tìm kiếm thu gọn khi chờ; kết quả hiện nhẹ nhàng. Hai API tiến độ chỉ đọc receipt/worker SQL, phân quyền theo người dùng/admin, không thêm AI/quota hoặc migration. Cache trả ngay, không đợi animation.

**490/490 kiểm thử .NET/SQL/HTTP đạt**, sáu kiểm thử liên quan đạt lại sau bổ sung no-store; hai bộ Playwright mới và năm bộ liên quan đạt. Đã kiểm tra reduced motion, pause ngoài màn hình, cleanup, cancel, owner isolation, nguồn bị đổi/gỡ, dark/light và mobile. API build/chạy lại, health ready 200. [Chi tiết hành vi và giới hạn](processing-studio-motion.vi.md).

## Cập nhật 10/10/2026 — Lịch thu thập theo chủ đề

Xác định các lịch Reddit cũ vẫn được kiểm tra nhưng nguồn trả PublicJsonAccessDenied/lỗi mạng; tách worker scheduler khỏi crawl, thêm tình trạng worker và lỗi nguồn rõ ràng. Topic mode dùng native search của YouTube/Reddit/Facebook/Threads/TikTok, giữ thứ hạng, URL group, chủ đề và reuse pipeline cập nhật comment. Thêm chỉnh chu kỳ/budget, chạy ngay/cooldown, cách ly scope từng lịch; không tự gọi AI.

**501/501 bộ đầy đủ đạt**, sau thay đổi thứ hạng **27/27 kiểm thử lịch đạt**, 12/12 topic đạt lại; Playwright lịch và lịch sử đạt. Đã verify backup, áp dụng migration, giữ nguyên 3.507 nội dung và ba lịch cũ. Hai worker online; job thật chạy queue scheduler/Succeeded. Discovery YouTube thật có kết quả; chưa kiểm chứng toàn luồng topic nhiều ngày hoặc phiên đăng nhập Facebook/Threads/TikTok. [Cách dùng, API và giới hạn vận hành](../operations/automated-topic-collection.vi.md).

## Cập nhật 11/10/2026 — Business operations và email

Triển khai ba phase: dashboard hiệu quả 30 ngày, mô phỏng giá/quota/discount/biên đóng góp, và email có xác minh/opt-in. Email gồm thanh toán, sắp hết gói/hạn mức, kết quả nghiên cứu và bản tin crawl hằng ngày cho admin từ 08:00 UTC+7. Outbox SQL mã hóa, dedup theo sự kiện/tài khoản, lease khi gửi, retry có giới hạn; lỗi không xác định SMTP đã nhận hay chưa không tự gửi lại. Worker `notifications` riêng. Không đổi quyền đơn hiện có hoặc tự xuất bản gói/discount; chi phí thực chưa đủ telemetry, không báo thành lợi nhuận.

**510/510 kiểm thử toàn bộ đạt**, sau thêm kiểm soát đồng hồ **9/9 kiểm thử email/kinh tế đạt** (bao gồm kiểm tra mới về ngày lịch Việt Nam và mốc 08:00). Hai bộ Playwright business/checkout đạt; 5/5 kiểm thử polling thanh toán đạt. Kiểm tra giao diện sáng/tối/mobile, CSRF, phân quyền, lịch sử riêng, mã hóa, opt-out, cạnh tranh gửi, batch không bị kẹt ở trang đầu, retry an toàn và escape nội dung. Build 0 warning/error. Chỉ dùng transport giả trong kiểm thử email, chưa xác nhận SMTP hoặc inbox thật.

Backup `COPY_ONLY/CHECKSUM` đã `VERIFYONLY`, migration `BusinessEmailNotifications` đã áp dụng, số Contents trước/sau đều **3.507**; API ready 200, ba queue `default`/`scheduler`/`notifications` online. Email chưa cấu hình, outbox thật 0 thư. Biên bản: `artifacts/business-email-backup.json`, `artifacts/business-email-live-check.json`; kết quả kiểm thử ở `artifacts/business-email-full-tests`, `artifacts/business-email-final-tests`, ảnh UI ở `artifacts/ui-check/business-email`.

GitNexus báo LOW cho phần sửa đã được index; symbol mới chưa có trong index được rà thủ công và kiểm thử tích hợp. [Hướng dẫn SMTP, business model và phase tiếp theo](../operations/business-operations-and-email.vi.md): cost ledger/đo insight hữu ích → top-up/hạn mức thu thập → vận hành email thật → workspace/ghế doanh nghiệp → tăng trưởng có đo lường. Chưa có top-up, tenant isolation hoặc bounce webhook.

## Cập nhật 11/10/2026 — BIZ-04 bước đầu: chi phí và phản hồi hữu ích

Thêm `ResearchCostSnapshot` trong transaction tạo receipt mới/cache: model cấu hình, revision, phiên bản và đơn giá VND/triệu token tại thời điểm tạo. Replay không tạo thêm snapshot hoặc dùng quota. Dashboard admin đọc token/hoàn lượt/cache, tính phần AI tạo nội dung đã biết và báo rõ phần thiếu giá/usage; mặc định bảng giá rỗng, không suy ngược giá cũ. Chưa gồm embedding, browser/nguồn, discount token cache provider hoặc hóa đơn thực tế.

Thêm đánh giá Hữu ích/Một phần/Chưa hữu ích và lý do lựa chọn, có sửa/gỡ. Cache giải về kết quả gốc cùng owner, một phiếu/kết quả; lưu không gọi AI hoặc trừ quota. Kiểm tra freshness như khi mở lịch sử; dashboard loại admin, cache độc lập và lượt đã stale khỏi mẫu khách hàng. Báo tỷ lệ phản hồi cùng tỷ lệ hữu ích trong số đã phản hồi, không gọi là accuracy.

**517/517 kiểm thử .NET/SQL/HTTP đạt**, không skip; build 0 warning/error. Kiểm thử gồm đơn giá không đổi theo config mới, giá chưa hiệu lực/thiếu usage, cache không thu thêm, lỗi có hoàn quota, quyền owner/CSRF/admin, phiếu cache không trùng, bằng chứng đổi, loại phiếu admin/stale và legacy thiếu giá. Ba bộ Playwright measurement, email/business và lịch sử đều đạt; đã xem ảnh light/dark/mobile và kiểm tra escape HTML, lỗi 409, sửa/gỡ phiếu không gửi request AI.

Backup COPY_ONLY/CHECKSUM đã VERIFYONLY; migration `20261011020642_ResearchMeasurement` đã áp dụng. Trước/sau đều **3.507 Contents**, API ready 200. Không gọi model thật hoặc tạo phiếu thử trong kho thật. Biên bản `artifacts/research-measurement-backup.json`, `artifacts/research-measurement-live-check.json`; kết quả `artifacts/research-measurement-full-tests`; ảnh `artifacts/ui-check/research-measurement`.

GitNexus `Answer` HIGH (19 caller, chủ yếu test) đã được cảnh báo trước sửa và chạy hồi quy; `detect_changes(all)` MEDIUM, hai luồng ResearchAnswerEndpoints dự kiến bị ảnh hưởng. Symbol mới chưa nằm trong index được rà thủ công. [Cấu hình, công thức, giới hạn và phần còn lại của BIZ-04](../archive/research-cost-and-quality.vi.md).

## Cập nhật 11/10/2026 — BIZ-04: nhật ký AI và embedding

Thêm `ProviderCall` cho từng HTTP AI trong luồng tổng hợp, gắn lượt gốc, metadata request/response/model, latency và usage trước validation. Embedding cache cục bộ ghi sự kiện riêng 0 token mới; replay câu trả lời không tạo call. Ghi Started trước gửi; lỗi ghi sau gửi giữ bản ghi chưa xác định và không tự gọi lại. Snapshot giá riêng tại thời điểm bắt đầu call; OpenAI không cộng reasoning lần hai, Gemini đối chiếu tổng trước ước tính. Chưa có giá mặc định, chưa giảm giá cached input hoặc đối soát hóa đơn; không cộng trùng với dashboard receipt.

Quản trị có bảng thu gọn, lọc loại/mã lượt, tối đa 25 dòng/trang trong cửa sổ 30 ngày và xem tối đa 5.025 dòng. API Admin/no-store; không trả prompt, comment, câu hỏi, key hoặc body lỗi. Bảng chỉ tải khi mở và không gọi AI.

**528/528 kiểm thử .NET/SQL/HTTP đạt**, không skip; build 0 warning/error. Bao gồm response incomplete giữ usage, timeout/HTTP/transport/JSON không suy thành 0, journal lỗi trước gửi không gọi provider, lỗi ghi sau gửi giữ Started, giá không đổi, cache hai lượt đồng thời đúng owner, replay không thêm call, quyền Admin và phân trang. Bốn bộ Playwright nhật ký, measurement, email/business và lịch sử đạt; ảnh light/dark/mobile đã xem, không tràn ngang và metadata được escape.

Backup COPY_ONLY/CHECKSUM đã VERIFYONLY; migration `20261011024650_ProviderCallJournal` đã áp dụng; **3.507 Contents** giữ nguyên, ProviderCall thật 0 vì không tạo lượt AI trả phí để thử, API health ready 200. Biên bản `artifacts/provider-journal-backup.json`, `artifacts/provider-journal-live-check.json`; kết quả `artifacts/provider-journal-full-tests`; ảnh `artifacts/ui-check/provider-calls`.

GitNexus impact `SendAsync` CRITICAL (2 caller trực tiếp, 6 nhóm luồng), cache `EmbedAsync` CRITICAL (6 caller trực tiếp, 5 nhóm), `Answer` HIGH đã cảnh báo trước sửa; `detect_changes(all)` HIGH, 7 luồng được chỉ ra. Luồng gọi AI/embedding dùng chung đã được hồi quy toàn bộ; `VectorMath.Normalize` được công cụ đánh dấu theo hunk nhưng không có thay đổi thân hàm. Symbol mới chưa có trong index được rà thủ công/SQL/HTTP. [Hành vi, nguồn tài liệu chính thức, cấu hình và giới hạn](../operations/provider-call-journal.vi.md). Tiếp theo ưu tiên đo browser/nguồn và hợp nhất chi phí theo request trước top-up.

## Cập nhật 11/10/2026 — Analytics Studio và gate production

Triển khai dashboard Admin với 7/30/90 ngày lịch Việt Nam, sáu KPI và sáu biểu đồ ECharts 6.1.0: dữ liệu cập nhật gần nhất, nghiên cứu/cache/lỗi, tiền gói đã xác nhận, nguồn toàn kho, trạng thái receipt và phản hồi hữu ích. D3 tiếp tục phục vụ mạng quan hệ. Thư viện pin/local/lazy load, LICENSE/NOTICE/SHA-256 giữ trong repo; màu trạng thái, theme, reduced motion và resize/dispose đồng bộ. Có bảng số liệu, timeline zoom, trạng thái rỗng gọn, cache tab 30 giây và chống response cũ ghi đè. Lỗi thư viện vẫn đọc bảng; lỗi API không dựng KPI 0.

API Admin/no-store tổng hợp tại SQL, không đọc body/raw JSON/câu hỏi/email/payload trả lời, không gọi AI/crawl/quota và không cần migration. Có coverage sample tối đa 10.000 call, unknown costs, p50/p95 HTTP trong mẫu, loại call/crawl/filter và phân bố trạng thái nội dung không dùng được. Các KPI không được mô tả như accuracy/MRR/lợi nhuận/SLO hoặc tính đại diện xã hội.

**534/534 kiểm thử .NET/SQL/HTTP đạt ở bộ cuối**, không skip; build 0 warning/error. Sáu kiểm thử mới gồm lịch UTC+7, inventory và score 0, phản hồi Member/admin/cache, tiền đơn revoked, tài khoản có gói distinct, future/null/empty, sample cap 10.000, quyền/no-store và không ghi quota. Năm bộ Playwright dashboard/journal/measurement/email/history đạt; dashboard còn kiểm tra race, dispose/reentry cache, zoom, library fallback, sáng/tối/reduced motion/mobile, escape metadata và không gửi request AI/payment. Ảnh UI fixture/live đã xem.

API build/chạy lại, live Admin endpoint 200/no-store, 30 ngày; lần đo minh họa 236 ms trong local không phải SLO. Health ready 200. Không tạo lượt AI trả phí hoặc giao dịch thử; SMTP và checkout chưa bật. Biên bản `artifacts/studio-analytics-live-check.json`, `artifacts/studio-analytics-storage-check.json`; kiểm thử `artifacts/studio-analytics-final-tests`; ảnh `artifacts/ui-check/studio-analytics`.

Kiểm kê giữ nguyên **3.507 Contents**: **1.198 Available** dùng được, **2.289 Expired lịch sử đều mất Body**, 20 Deleted/Removed/Suppressed. Không phải dữ liệu bị xóa bởi dashboard; đã báo người dùng. Chính sách giữ dữ liệu mới vẫn tắt auto-expire. Khôi phục backup trước mất dữ liệu hoặc crawl lại là hạng mục riêng, không tự đổi trạng thái khi chưa có body. Inventory Admin có 7 dòng fixture nên không dùng tổng kho làm mẫu thị trường đã xác thực.

GitNexus impact route registration/new module UNKNOWN vì symbol mới chưa có trong index; rà thủ công và integration tests. `detect_changes(all)` vẫn HIGH trên cả phần thay đổi AI/embedding từ các đợt trước, bảy luồng đã hồi quy toàn bộ. Đợt dashboard không sửa thân hàm AI/quota/payment. [Định nghĩa số liệu/cách dùng](studio-analytics.vi.md) và [lộ trình production/business/gate](../archive/production-roadmap.vi.md): ưu tiên dữ liệu lịch sử và bộ đánh giá Việt Nam, telemetry browser/source và budget, sau đó images worker/HTTPS/restore, pilot payment/email, top-up/Team có cách ly dữ liệu. Chưa tuyên bố release production chính thức.

Publish **Release** thành công vào `artifacts/studio-analytics-release`; đã kiểm tra dashboard JS, distribution ECharts, LICENSE và NOTICE có trong output, `appsettings.Local.json` không được đóng gói. Biên bản `artifacts/studio-analytics-release-check.json`. Đây là kiểm tra gói .NET/static assets, chưa chứng minh worker image, Docker runtime, staging hoặc domain production.

## Cập nhật 11/10/2026 — Phục hồi bằng chứng lịch sử

Đã kiểm kê backup: bản 04/10 còn 332 dòng khớp, bản 08/10 không bổ sung được dòng mất. Restore vào database audit mới/read-only, dùng tên và file riêng đã kiểm tra, không restore đè kho. Thêm công cụ `tools/data-recovery/inspect-backup.ps1`, API Admin/no-store preview/inventory và apply CSRF 1–200 dòng/transaction. Giao diện Nguồn dữ liệu có panel recovery, nguồn/nhóm còn thiếu, snapshot metadata, 20 receipt, retry giữ key, crawl/resume/status có budget; dashboard có đường dẫn đến recovery.

Điều kiện snapshot kiểm tra identity/parent/source/public kind, có text, không Purge, không quá giới hạn byte, có bài gốc và không tombstone ở live/archive. Không ghi đè nội dung mới hoặc Deleted/Removed/Suppressed; optional schema thiếu giữ null. Khôi phục qua ContentStore hiện hữu nên hash/version, filter, metrics và invalidation cache/analysis/answer được áp dụng; giữ thời điểm quan sát cũ. Audit không lưu body/credentials; không gọi AI trong workflow này. Application lock và transaction chống cạnh tranh/partial commit, receipt actor/request key chống lặp.

**543/543 kiểm thử toàn bộ .NET/SQL/HTTP đạt**, không skip, build 0 warning/error. Chín test mới gồm snapshot read-only/optional schema, date/score 0/version/metrics/answer invalidation, dữ liệu mới/tombstone/cross-source/parent/orphan/text lớn, rollback, hai apply đồng thời, idempotency conflict, prefix/name SQL injection, Admin/CSRF và không trả body. Tool backup smoke restore/read/drop copy không có candidate đạt. Playwright recovery đạt gồm lazy read, key giữ khi lỗi, replay, guarded root, bounded refresh/resume, status/history, escaped metadata, sáng/tối/mobile; dashboard và lịch sử đạt lại sau tích hợp. Đã xem ảnh fixture/live.

Backup kho trước apply COPY_ONLY/CHECKSUM đã VERIFYONLY. Live API đã chạy; phục hồi **332 dòng** qua receipt **53–56**, không bỏ qua, snapshot còn 0 candidate; số dòng vẫn 3.507 sau backup restore. Hacker News pilot bài `hackernews:t3_49937276`: từ 21 dòng cũ thiếu body về **0**, thu thêm **9** comment mới. Run giữ **Partial / RequestBudget**, **30/30 request**, cursor còn để tiếp tục; không gọi là thu đủ mọi comment nguồn. Tổng cuối **3.516 Contents**, **1.560 Available dùng được**, **1.936 Expired thiếu body**; Deleted 5/Removed 7/Suppressed 8 giữ nguyên. ProviderCall 0 và health ready 200.

Biên bản `artifacts/recovery-backup-audit.json`, `artifacts/recovery-tool-smoke.json`, `artifacts/data-recovery-backup.json`, `artifacts/data-recovery-live-apply.json`, `artifacts/data-recovery-final-check.json`; kiểm thử `artifacts/data-recovery-full-tests`; ảnh `artifacts/ui-check/data-recovery`. Không cần migration. Database snapshot audit có dữ liệu được giữ read-only để kiểm tra; quyền SQL cần được bảo vệ, HTTP không nhận file/connection string.

GitNexus impact UpsertAsync HIGH (10 caller trực tiếp, 4 nhóm luồng) đã cảnh báo; không sửa thân hàm này, tái sử dụng trong workflow mới và hồi quy toàn bộ. Symbol mới/registration UNKNOWN do index cũ, rà thủ công/integration; detect_changes(all) vẫn HIGH trên các thay đổi AI/embedding từ đợt trước. [Hướng dẫn và giới hạn](../operations/data-recovery.vi.md). Tiếp theo: phục hồi nguồn còn khả dụng theo batch có budget, đối chiếu chất lượng Việt/teencode và câu trả lời trước/sau phục hồi; các gate thanh toán/worker production vẫn chưa hoàn tất.

Publish Release phần recovery thành công vào artifacts/data-recovery-release. Đã kiểm tra API/Infrastructure DLL và các asset recovery/dashboard có trong output; appsettings.Local.json không được đóng gói. Biên bản artifacts/data-recovery-release-check.json. Chưa thay thế kiểm chứng staging, worker image hoặc cấu hình production bên ngoài.

## Cập nhật 11/10/2026 — QUALITY-01 và chia commit production

Đã chia năm task email/kinh tế, cost/feedback, provider journal, dashboard và recovery thành commit riêng; từng snapshot trung gian build độc lập đạt, task recovery dùng bản Release và 543 kiểm thử đã đạt trước đó. Dashboard/recovery UI chạy lại đạt. GitNexus staged: LOW cho business/dashboard/recovery, MEDIUM cho measurement (hai luồng), HIGH cho journal (bảy luồng đã hồi quy). Đã push lần lượt lên origin/main, không đưa artifacts, credentials hoặc nội dung backup vào Git.

Thêm tools/research-evaluation/quality.py: chấm retrieval và reviewed answer độc lập, support/review/citation coverage, aspect coverage, abstention, failure/completion và slice; kiểm tra split theo conversation/copy group và evidence ID; giữ unknown thay vì tự tính đúng. Báo cáo SHA-256 đầu vào, không chứa câu hỏi/raw text. Sáu ca Việt/teencode/parent/phản chứng/nhầm brand/thiếu evidence là synthetic, runs cố ý có lỗi và không phải output production. 22/22 kiểm thử Python đạt, CLI smoke đạt. Symbol mới GitNexus UNKNOWN, kiểm tra bằng contract/unit/CLI; không sửa luồng runtime hay gọi AI.

Kế hoạch kế tiếp: trace truy hồi theo quyền owner và revision → pilot hai người gán nhãn → budget nguồn/live+AI → staging/email/payment thật. Hợp đồng và giới hạn: [research-quality-evaluation.vi.md](research-quality-evaluation.vi.md).

## Cập nhật 11/10/2026 — CI-01: kiểm tra tự động trên GitHub

Thêm hai job GitHub Actions: scorer Python/fixture synthetic và build/publish Release trên Ubuntu 24.04. Actions pin SHA/tag đã kiểm tra upstream; quyền contents read, không giữ checkout credentials, timeout và hủy lượt cũ cùng ref. Kiểm tra JS/CSS/DLL/LICENSE/NOTICE trong output và loại appsettings.Local.json. Không deploy hoặc gọi AI/SQL/SMTP/payment/crawler. YAML parse đạt; toàn solution Release local build 0 warning/error. GitHub đã bật Actions; kết quả chạy theo SHA theo dõi ở tab Actions. Chưa coi build test assemblies là SQL tests, chưa cấu hình branch protection. [Scope và phần cần bổ sung](../operations/ci-quality-build.vi.md).

Kiểm tra thực tế: actionlint 1.7.12 đạt, nhưng GitHub run 38112649401 bị Startup failure trước khi cấp runner. Annotation trong giao diện xác nhận lỗi thanh toán/spending limit của tài khoản, không có job nào chạy; không báo CI xanh. Cần chủ tài khoản xử lý Billing rồi rerun. Không thay cấu hình tài chính hoặc bật runner có quyền truy cập máy local để tránh giới hạn này.

## Cập nhật 11/10/2026 — Workspace nghiên cứu theo chủ đề

Thêm tab Nghiên cứu cho Member/Admin: chủ đề SQL theo owner, tên/câu hỏi/mục tiêu/phạm vi, revision và PUT retry; 30 chủ đề/tài khoản, 50 kết quả/chủ đề. Liên kết kết quả canonical theo owner, đọc qua freshness gate hiện hữu; không gọi AI, không thu quota khi tạo/sửa/gắn/xem. API account no-store/CSRF; foreign IDs trả 404. Migration ResearchTopics chỉ thêm hai bảng/index, backup COPY_ONLY/CHECKSUM VERIFYONLY trước áp dụng, kho giữ 3.516 Contents. Live Admin smoke 200/no-store, workspace trống đúng vì chưa có chủ đề thật; không tạo dữ liệu demo trong kho.

Giao diện gồm rail chủ đề, bốn tab Tổng quan/Phát hiện/Bằng chứng/Lịch sử, KPI, ECharts nguồn citation, thanh coverage, nhãn màu evidence/inference/hypothesis/validation. Popup tạo/sửa/chọn lịch sử/đối chiếu; phím tab arrows/Home/End/Escape và trả focus, dark/mobile/reduced motion. Khám phá có nút lưu kết quả vào chủ đề và nút mở popup dẫn chứng. Nghiên cứu tiếp chỉ chuẩn bị câu hỏi, không tự submit AI. Dashboard ghi rõ số liệu của kết quả đang chọn; không cộng nhiều snapshot thành trend.

548/548 kiểm thử .NET/SQL/HTTP toàn bộ đạt, không skip. Sau đồng bộ giới hạn focus 120 ký tự với ResearchPlanning, chạy lại nhóm topic; build lần đầu bị API giữ DLL đã được giải quyết bằng dừng đúng process local trước build. UI topic/history/measurement/admin dashboard đạt; topic test thêm nút save từ Khám phá và popup trích dẫn. Ảnh light/dark/mobile fixture và live empty đã xem. Publish Release kiểm tra topic JS/CSS và API DLL có trong gói, local settings bị loại; actionlint đạt. Biên bản artifacts/research-topics-backup.json, research-topics-live-check.json, research-topics-storage-check.json; tests research-topics-full-tests và research-topics-final-tests, ảnh ui-check/topic-studio.

GitNexus showPage CRITICAL (23 direct caller, 13 nhóm affected process) đã cảnh báo trước sửa; chỉ thêm tên/route, giữ kiểm tra đăng nhập/quyền hiện hữu. render answer LOW; model config LOW; symbol mới UNKNOWN, rà qua SQL/HTTP/UI. Backend commit e01697d đã push riêng; UI và tài liệu bàn giao ở task kế tiếp. [Hành vi/giới hạn](research-topics.vi.md). Chưa có auto-monitor/AI theo lịch riêng hoặc tổng hợp đa phiên bản; bước sau cần khử trùng và budget, không coi dữ liệu nguồn chung là tenant riêng.

## Cập nhật 11/10/2026 — So sánh bằng chứng trong chủ đề

Thêm tab So sánh: chọn 2–5 kết quả, đọc lại bằng endpoint history có owner/freshness, khử trùng `(source, contentId)` và `(source, postId)`, giữ cả evidence/counterpoint và các đoạn trích. Bảng thời điểm/phạm vi, KPI, nguồn và chênh lệch tập trích dẫn giữa lượt sớm nhất/mới nhất; cảnh báo scope khác hoặc cùng thời điểm. Không suy ra xu hướng xã hội, không tự tổng hợp AI, không ghi quota/DB. Từ chối toàn bộ bảng khi một kết quả không còn hiệu lực; đổi lựa chọn/đổi chủ đề/rời trang loại phản hồi cũ. Lọc citation, 25 nội dung mỗi đợt và popup đối chiếu. Mobile hiển thị đủ năm tab bằng xuống dòng.

6/6 kiểm thử Node dữ liệu đạt; Playwright comparison và hồi quy topic workspace đạt. Bao phủ trùng quote/role/run, ID khác nền tảng, cache canonical trùng, dữ liệu thiếu, scope, giới hạn 5, phân trang, stale, selection/navigation race, bàn phím, dark/mobile và không có request ghi. Đã xem ảnh light/dark-mobile fixture tại artifacts/ui-check/topic-comparison; không tạo dữ liệu demo trên kho thật. Publish Release thành công, assets đủ và loại appsettings.Local.json; actionlint và JS syntax đạt. Không sửa backend/migration trong task này, không chạy lại toàn bộ SQL suite đã đạt ở task trước. GitNexus impact module mới UNKNOWN; kết luận phạm vi dựa thêm vào đọc code và kiểm thử. GitHub Actions vẫn có blocker billing của tài khoản đã ghi ở CI-01; local checks không thay cho CI chạy thật.

Phase tiếp theo: tổng hợp đa kết quả cần evidence revision/cache key ổn định, trần chi phí, chống request trùng, phân biệt bằng chứng/suy luận/giả thuyết và trả kết quả thiếu dữ liệu khi cần. Sau đó mới triển khai theo dõi chủ đề và thông báo opt-in theo quyền/gói; không tự bật tác vụ định kỳ từ thao tác tạo chủ đề.

## Cập nhật 11/10/2026 — Tổng hợp AI từ các kết quả đã lưu

Backend a94bfac đã push: preview/run trên chủ đề owner, 2–5 kết quả đã gắn, revision/fingerprint, đối chiếu trích dẫn gốc, khử trùng và ngữ cảnh bài/ba tầng parent. Giới hạn 26.000 ký tự nguồn/180 đoạn, tối đa hai call synthesize/verify và output cap cấu hình, không select/embedding lại. Dùng chung receipt/quota/cost journal, cache có namespace riêng, failed refund, in-flight guard và freshness trước công bố. Kết quả có nguồn AnswerIds/fingerprint; chưa có ngân sách tiền theo tháng riêng hoặc đánh giá độc lập của con người. Không thêm migration, không xóa dữ liệu.

UI So sánh có Chuẩn bị tổng hợp AI → popup phạm vi/ngân sách → submit rõ tối đa một lượt → kết quả có quan sát/suy luận/giả thuyết/kiểm chứng. Retry giữ request key; tạo mã mới không tự submit. ProcessingStudio đọc tiến độ thật; phân biệt tổng hợp/kiểm chứng cho receipt topic. Lưu vào Lịch sử trước, nút gắn vào chủ đề riêng; dashboard mở được từng kết quả nguồn. Đóng popup chỉ ẩn tiến độ; không giả rằng đã hủy tác vụ.

Full suite tại snapshot ban đầu của task: 554/554 .NET/SQL/HTTP đạt, không skip. Sau bổ sung case và chỉnh metadata context, nhóm tổng hợp mới 10/10 đạt, gồm HTTP session/CSRF/no-store, forged/empty/oversized citations, cache/quota/failure/concurrency/evidence mutation. Không chạy model thật. Playwright topic/comparison/synthesis đều đạt, ảnh preview light/mobile dark và result fixture đã xem. Build Debug/Release không warning/error; publish có JS mới, loại local settings; actionlint đạt. Đã khởi động lại đúng executable local với backend mới, ready 200 và unauth preview 401. GitHub Actions billing blocker vẫn chưa được xử lý; không báo CI xanh.

GitNexus impact Answer HIGH (19 caller trực tiếp, 18 là test, một nhóm API) đã cảnh báo trước sửa. Detect staged backend MEDIUM, hai flow API → normalization; chỉ mục cũ gán một số dòng vào symbol lân cận nên đã đối chiếu diff thực tế: Program chỉ thêm DI, interface provider không đổi, ValidateDraft không sửa. Module mới/UI UNKNOWN, xác minh bằng SQL/HTTP/browser. [Chi tiết chức năng và giới hạn](topic-synthesis.vi.md).

Phase tiếp: bộ ca tiếng Việt có người review để đánh giá tổng hợp nhiều kết quả so với đọc từng lượt, bao gồm phản chứng/teencode/ngữ cảnh thiếu. Sau đó theo dõi chủ đề có opt-in, lịch, reservation ngân sách và notification; không tự bật cron hoặc gửi email trong đợt này.

## Cập nhật 11/10/2026 — Công cụ đánh giá A/B cho tổng hợp tiếng Việt

Thêm paired.py: chuẩn bị packet từ 2–5 source ResearchAnswer và synthesis có provenance khớp; kiểm tra split/group/evidence/context, canonical cache, case lỗi không bị loại. Tráo A/B theo salt/case, giữ key riêng; reviewer chấm title/overview/observation/inference, abstention explanation, độ phủ, phản chứng/đồng thuận giả/giới hạn và preference. Hypothesis không được tính như factual support. Hai reviewer ID khác nhau; missing/disagreement giữ unknown. Report có hash, từng case/slice, support/review coverage, completion/abstention và paired aspect delta/preference, không chứa raw text và không giả citation ranking thành retrieval recall. Không tự cho pass production.

Phiếu HTML self-contained có ngữ cảnh gốc, hai tab ARIA/keyboard, download/import JSON, dark/light/mobile, text-safe và không network. Các file nhãn tạo mới đều null, không autosave hoặc overwrite review cũ. 8 ca/outputs synthetic gồm teencode, reply phủ định, phản chứng ít like, sai brand, thiếu dữ liệu thị trường, giả thuyết, mỉa mai và copy; output có lỗi cố ý. Chưa phải kết quả model hoặc nhãn độc lập. Smoke artifacts/paired-review-final có 8 ca, 0 cặp chấm đủ, delta null; không coi đây là accuracy hay kết luận thắng/thua.

35/35 kiểm thử Python đạt (13 mới); CLI prepare/score và chống overwrite đạt. Playwright paired-review-ui đạt export/import/mismatch/XSS/keyboard/case switch/mobile/light/dark/no-network; ảnh artifacts/ui-check/paired-review đã xem. actionlint và diff check đạt. CI offline thêm smoke packet/pending-report; blocker GitHub billing còn nguyên. Không sửa runtime API/SQL/model và không gọi AI, nên không chạy lại full .NET suite. GitNexus module mới UNKNOWN, kiểm chứng bằng hợp đồng/unit/CLI/browser. [Cách chấm, định dạng và giới hạn](paired-synthesis-evaluation.vi.md).

Tiếp theo: export owner-scoped snapshots/context để giảm công chuẩn bị review thật; cần hai người độc lập chấm và phân xử có biên bản. Có thể phát triển cấu hình theo dõi chủ đề opt-in trong khi chuẩn bị pilot, nhưng chưa tự gửi email hoặc chạy lịch/AI khi chưa có budget reservation.

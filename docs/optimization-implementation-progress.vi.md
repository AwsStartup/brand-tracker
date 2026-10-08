# Tiến độ triển khai sau đối chiếu vnSocial — 08/10/2026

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

Đã triển khai và áp dụng lịch discover/refresh/continue/retry cho HN/Reddit với checkpoint bền vững, giới hạn ngân sách, retry/backoff và danh sách bài theo dõi trên giao diện. **413/413 test .NET/SQL đạt**. Xem [hành vi, kiểm chứng và phạm vi chưa triển khai](scheduled-observations.vi.md). OPT-06 và scheduler tìm native đa nền tảng theo câu hỏi vẫn chưa hoàn tất.

## Cập nhật 09/10/2026 — OPT-06, bước 1

Đã thêm lấy mẫu anchor + reply liên quan, kiểm tra ngữ cảnh thực sự nằm trong prompt và cơ sở kết luận theo comment/nhánh/tài khoản. Giao diện một bài và nhiều bài có chi tiết thu gọn, mở gốc nhánh và cảnh báo lời trùng/thiếu ngữ cảnh. Giữ trần 3 lượt AI; không đổi retention. **421/421 test .NET/SQL đạt** ở vòng kiểm thử toàn bộ; Playwright đạt cho cả hai nơi hiển thị. Xem [luồng, giới hạn và phần incremental chưa triển khai](branch-evidence-synthesis.vi.md).

# MVP 0 — kết quả kiểm tra ngày 04/10/2026

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

**Cập nhật mới nhất:** [pipeline v9](mvp0-v9-evaluation.vi.md), 92 tests đạt; demo 7/7 nhãn/count, bộ development 21/23, mẫu mới 7/8. Còn sai claim/selfReported; chưa nghiệm thu toàn bộ chất lượng. Các số 76 tests/v3 phía dưới là mốc kiểm thử trước nâng cấp.

**Kết luận: kỹ thuật đạt kiểm thử hiện có; chưa nghiệm thu chất lượng AI.** Theo thứ tự người dùng yêu cầu, chưa bổ sung MVP 1 và chưa bật MVP 2 cho đến khi chốt MVP 0. Hybrid discovery sơ bộ đã có từ trước, chưa đồng nghĩa MVP 1 hoàn thành.

**Cập nhật đã cấu hình và chạy OpenAI thật:** xem [báo cáo live](mvp0-live-evaluation.vi.md). API hoạt động, nhưng quality gate vẫn chưa đạt do nhầm câu hỏi/phản bác và tạo pain từ nội dung kiểm thử.

| Hạng mục | Bằng chứng | Trạng thái |
| --- | --- | --- |
| SQL và migration | Database BrandTracker truy cập được; migration ThreadIntelligence đã áp dụng | Đạt |
| Full-Text | IsFullTextInstalled=1; catalog/index Title/Body đã tạo; 362 items ở lần kiểm tra; search queue có kết quả | Đạt |
| Cấu hình ứng dụng | Search.FullTextEnabled=true trong file local; `/api/status` trả sql-full-text | Đạt |
| Backend | 76/76 tests, không skip, gồm SQL integration và HTTP provider contracts | Đạt kiểm thử |
| Evidence/lifecycle | Test quote sai, reply ngắn cần đúng parent, parent edit, suppression trong khi AI chạy, expiry và purge vector | Đạt kiểm thử |
| Job/budget | Test idempotency, lỗi embedding dừng budget, phục hồi không gọi lại request bị ngắt, cancellation | Đạt kiểm thử |
| API | smoke-api và smoke-intelligence pass với FullText=1 | Đạt |
| UI | Playwright/Edge: desktop và mobile, demo thread, trạng thái chưa cấu hình AI, tìm kiếm theo năm; không lỗi JavaScript hoặc tràn ngang | Đạt kiểm thử |
| AI thực tế | OpenAI extraction và embedding đã gọi thành công; run/mention/vector đã lưu SQL | Đạt kết nối và xử lý |
| Chất lượng ngữ nghĩa | Prompt v3: 3/7 ca demo đạt kiểm tra nhãn/count, 1 unit cần review; chưa có benchmark VI/EN độc lập | Chưa đạt |

Chưa thể xác nhận rằng model thực tế diễn giải đúng pain/stance/need/solution chỉ từ contract tests. Trích dẫn khớp chuỗi không tự chứng minh ý nghĩa được diễn giải đúng. AI không cấu hình phải báo unavailable; không tạo insight giả để vượt kiểm tra.

## Bước hoàn tất MVP 0

1. Cải thiện extraction từ lỗi trong báo cáo live. Cấu hình AI hiện đã có trong `backend/src/TopProblem.Api/appsettings.Local.json`; không cần nhập lại key. Nếu thay cấu hình, khởi động lại API vì provider được bind lúc startup.
2. Chạy kiểm tra đọc: `./scripts/verify-mvp0.ps1`.
3. Sau thay đổi có ý nghĩa, chạy kiểm chứng AI trên toàn bộ demo: `./scripts/verify-mvp0.ps1 -RunAi -MaxUnits 7`. Script không crawl mạng xã hội; request có idempotency key, chờ job trong timeout, yêu cầu cancel khi hết thời gian. Prompt v7 giới hạn tối đa 14 extraction requests và 7 embedding requests cho 7 units; request đang chạy có thể đã tính phí dù cancel.
4. Chạy `./scripts/review-demo-analysis.ps1` để kiểm tra nhãn/count và trạng thái unit; script chỉ đọc, không gọi AI. Đạt kiểm tra này vẫn cần review chất lượng pain/claim/evidence.
5. Mở demo thread để review diễn giải, trích dẫn, parent context, phản đối và cách đã thử. Sau đó kiểm tra thêm mẫu độc lập liên quan domain đã chọn, gồm VI/EN, reply ngắn và câu phủ định. Không lấy số lượng card lớn làm tiêu chí thành công; empty output cần review xem bỏ sót hay đúng là không có pain.

Script không tự gán kết quả “MVP 0 passed”: chạy thật thành công chuyển sang `PendingHumanSemanticReview`. Nó chỉ xác nhận đường đi runtime; chất lượng extraction phải được review riêng.

## Giai đoạn tiếp theo

**MVP 1 — Problem Discovery:** chuẩn bị corpus pilot 100–300 posts/domain theo retention được phép; backfill có tổng budget/progress/cancel; clustering đa thread có evidence thuận/nghịch; benchmark hybrid với keyword; kiểm chứng model/threshold bằng dữ liệu gán nhãn. Vector interface và hybrid sơ bộ đang có là nền tảng cho bước này.

**MVP 2 — Temporal Intelligence:** chỉ làm sau MVP 1 và khi sampling/retention/coverage đủ cho so sánh cửa sổ. Bản nháp TemporalIntelligence đã chuyển vào `artifacts/deferred-mvp2/`, không build, không đăng ký DI hoặc route. `/api/temporal/compare` trả 404.

# Tài liệu BrandTracker

Đọc theo thứ tự:

- [Chạy ngay trên Mac M1 với Docker và SQL Server](operations/local-macos.vi.md).
- [Cấu trúc repo và lệnh phát triển](../README.md).

1. [Phạm vi sản phẩm hiện hành](product/brandtracker-product-scope.vi.md): đối tượng, luồng chính, hợp đồng API, điều nằm ngoài phạm vi và nghiệm thu.
2. [Phân tích toàn project ngày 07/11/2026](architecture/brandtracker-project-audit-2026-11-07.vi.md): kiến trúc, mức hoàn thiện, rủi ro và ưu tiên.
3. [Chuyển nhận diện và tương thích](operations/brandtracker-rename-migration.vi.md): cấu hình mới, dữ liệu/job cũ và hướng dẫn nâng cấp.

## Hướng dẫn kỹ thuật giữ lại

| Nhu cầu | Tài liệu |
|---|---|
| Thu thập nguồn và nhập URL | [Đa nguồn](operations/multisource-mvp.vi.md), [nhập file URL](operations/manual-crawl-import.vi.md), [Facebook/Threads/TikTok](operations/facebook-threads-tiktok-operations.vi.md) |
| Bằng chứng và chất lượng bình luận | [Thread intelligence](research/thread-intelligence-mvp.vi.md), [chuẩn comment](architecture/comment-intelligence-standard.vi.md), [ngữ cảnh nhánh](research/branch-evidence-synthesis.vi.md) |
| Tìm kiếm và tổng hợp | [Research answer](research/research-answer-mvp.vi.md), [retrieval trace](research/research-retrieval-trace.vi.md), [cache](research/research-history-cache.vi.md) |
| Theo dõi thương hiệu | [Chủ đề](research/research-topics.vi.md), [bản nháp](research/topic-watch-draft.vi.md), [theo dõi](research/topic-follow.vi.md) |
| Vận hành | [SQL](architecture/sql-schema.vi.md), [recovery](operations/data-recovery.vi.md), [jobs](operations/hangfire-logging-lifecycle.vi.md), [build](operations/ci-quality-build.vi.md) |
| Kiểm chứng | [Quality evaluation](research/research-quality-evaluation.vi.md), [paired review](research/paired-synthesis-evaluation.vi.md), [xuất bộ đánh giá](research/topic-evaluation-export.vi.md) |

Những tài liệu cũ có nhắc startup, opportunity scoring, tổng nghiên cứu thị trường, AWS hoặc thương mại hóa chỉ lưu ngữ cảnh kỹ thuật/lịch sử. Khi mâu thuẫn, phạm vi BrandTracker hiện hành được ưu tiên. Số test và kết quả live trong báo cáo cũ chỉ đúng ở thời điểm ghi; kết quả kiểm tra đợt này nằm trong báo cáo audit mới.

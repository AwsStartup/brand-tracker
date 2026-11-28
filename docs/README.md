# Tài liệu BrandTracker

Đọc theo thứ tự:

- [Vì sao hiện lưu SQL và cách bổ sung S3](architecture/brandtracker-storage-sql-s3.vi.md): hiện trạng code, phân chia dữ liệu, quyền, retention và kế hoạch object storage; S3 chưa triển khai.
- [Phản hồi đã duyệt → CRM ngày 19/11/2026](architecture/brandtracker-reviewed-crm-qc-2026-11-19.vi.md): 961 .NET/SQL tests, source lineage và retry; [runbook](operations/reviewed-feedback-crm.vi.md), còn chờ backup/migration local.

- [Crawler public đã triển khai ngày 18/11/2026](research/public-crawl-integration-2026-11-18.vi.md): ba repo đã clone/pin, URL-only/public-web, discovery song song và fallback có budget; [runbook chạy không cookie/key và Docker local](operations/public-crawl.vi.md).

- [QC toàn project ngày 18/11/2026](architecture/brandtracker-project-qc-2026-11-18.vi.md): 934 .NET/SQL tests, browser CRM thật, crawl AWS ẩn danh, lỗi đã tái hiện và giới hạn nguồn; [kế hoạch hoàn thiện](plans/2026-11-18-brandtracker-completion-plan.vi.md) và [backlog](plans/2026-11-18-brandtracker-qc-backlog.json), ưu tiên không cookie/API key.

- [Audit tool trong research crawler](architecture/crawl-research-integration-2026-11-17.vi.md) và [runbook cài/nhập cookie/bật provider không Docker](operations/crawl-tools.vi.md): Facebook GraphQL, TikTok-Api, AsyncPRAW, Evil0ctal v5; giới hạn coverage và trạng thái kiểm thử.

- [Sơ đồ kiến trúc triển khai AWS — file draw.io 4 trang](architecture/diagrams/README.md): tổng thể 2 AZ, network/security, crawl/AI/dữ liệu, CI/CD–monitoring–backup; thiết kế đề xuất theo code hiện có.

- [Chạy Windows với SQL Server local, không Docker](operations/local-windows.vi.md): cấu hình riêng, setup/start/stop, tài khoản Admin và SQL 2019.

- [Audit project và tích hợp Agent Reach ngày 17/11/2026](architecture/brandtracker-agent-reach-audit-2026-11-17.vi.md): kiến trúc hiện tại, ma trận nguồn, gateway dự phòng, kết quả kiểm thử và giới hạn.
- [Vận hành cổng crawl dự phòng](operations/crawl-gateways.vi.md): cài đặt, Docker hai cổng, hợp đồng JSON, health, checkpoint và rollback.

- [Chạy ngay trên Mac M1 với Docker và SQL Server](operations/local-macos.vi.md).
- [Cấu trúc repo và lệnh phát triển](../README.md).
- [Workspace mặc định — C01](architecture/brandtracker-workspace-api.v1.md): migration owner legacy, API, quyền và ranh giới trước C02.
- [Nghiệm thu thương mại C01](architecture/brandtracker-commercial-c01-qc-2026-11-07.vi.md): chức năng đã triển khai, kiểm thử, đối soát Docker/SQL và bước C02 tiếp theo.
- [Quyền hội thoại — C02a](architecture/brandtracker-content-access-api.v1.md): grant, admission, thu hồi, dữ liệu legacy và các job cần làm tiếp.
- [Nghiệm thu C02b crawl](architecture/brandtracker-commercial-c02b-crawl-qc-2026-11-08.vi.md): 772 SQL/.NET, hồi quy trước/sau, Docker và dữ liệu giữ nguyên.
- [Nghiệm thu C02b phân tích](architecture/brandtracker-commercial-c02b-analysis-qc-2026-11-08.vi.md): 792 .NET/SQL, 20 ca mới, kiểm chứng privacy/credential race và Docker.
- [Phân tích gắn workspace — C02b](architecture/brandtracker-owned-analysis-api.v1.md): scope/stamp, quyền kết quả, worker/maintenance, cache và rollback.
- [Crawl gắn workspace — C02b lô đầu](architecture/brandtracker-owned-crawl-api.v1.md): scope khi gửi job, cấp quyền cùng transaction dữ liệu và chặn quyền thu hồi.
- [Nghiệm thu C02a](architecture/brandtracker-commercial-c02a-qc-2026-11-07.vi.md): SQL/browser, đối soát dữ liệu và giới hạn trước C02b.
- [Sửa Hội thoại và tìm trực tiếp](plans/2026-11-07-conversations-native-search-recovery.vi.md): nguyên nhân đã xác nhận, trình tự khôi phục và runtime Docker.
- [Vận hành khôi phục/native search](operations/conversations-native-search-recovery.vi.md): nhập kho cũ, tìm trên từng nền tảng và đồng bộ phiên từ Mac vào Docker.
- [Nghiệm thu sửa Hội thoại/native search](architecture/conversations-native-search-recovery-qc-2026-11-07.vi.md): dữ liệu đã khôi phục, kết quả native từ container và thứ tự tiếp tục C02b.

1. [Phạm vi sản phẩm hiện hành](product/brandtracker-product-scope.vi.md): đối tượng, luồng chính, hợp đồng API, điều nằm ngoài phạm vi và nghiệm thu.
2. [Bản đồ chức năng enterprise và 13 flow](product/brandtracker-enterprise-functional-blueprint.vi.md): public feedback cho B2C Việt Nam, khả năng hiện có/khoảng trống, analytics, tín hiệu và giải pháp.
3. [Kế hoạch triển khai public feedback](plans/2026-11-07-enterprise-public-feedback-roadmap.vi.md): data-access gates, backlog, phụ thuộc, nghiệm thu và phân công Gemini/Codex.
4. [Phân tích toàn project ngày 07/11/2026](architecture/brandtracker-project-audit-2026-11-07.vi.md): kiến trúc, mức hoàn thiện, rủi ro và ưu tiên.
5. [Chuyển nhận diện và tương thích](operations/brandtracker-rename-migration.vi.md): cấu hình mới, dữ liệu/job cũ và hướng dẫn nâng cấp.
6. [Kế hoạch Twenty CRM và AWS](plans/2026-11-07-gitnexus-plan-twenty-crm-aws-integration.md): phiên bản pin, license, workspace, connector và các gate triển khai.
7. [Thiết kế CRM hiện hành](design/brandtracker-crm-design-research-2026-11-07.vi.md): quyết định giữ BrandTracker native, chọn lọc Twenty/Apple và roadmap theo lô.
8. [API CRM](architecture/brandtracker-crm-api.v1.md): schema, ownership, revision, retry và quy tắc giải quyết.
9. [QC CRM lưu thật](architecture/brandtracker-native-crm-qc-2026-11-07.vi.md): SQL và trình duyệt.
10. [QC UI Gemini](architecture/brandtracker-gemini-ui-qc-2026-11-07.vi.md): phần giao diện đã tích hợp, kiểm thử và giới hạn.

11. [UI và keyword](plans/2026-11-07-ui-consolidation-brand-keywords.vi.md): ma trận màn hình, 5 phân hệ, flow và các lô keyword.
12. [Bộ kiểm chứng AWS/FPT Software/FPT University](design/brand-keywords-aws-fpt.vi.md): identity, query và challenge cases.

13. [QC hệ thống UI](architecture/brandtracker-ui-consolidation-qc-2026-11-07.vi.md): điều hướng, shared form, quyền và browser/SQL regression.

14. [API hồ sơ nhận diện](architecture/brandtracker-brand-identity-api.v1.md): SQL ownership/revision, matcher và query preview.
15. [QC hồ sơ nhận diện](architecture/brandtracker-brand-identity-qc-2026-11-07.vi.md): kiểm chứng backend, UI và migration; form UI và đa query còn ở lô sau.

16. [API collection snapshot](architecture/brandtracker-brand-collection-api.v1.md): KW-06, revision/query bất biến, ownership/retry và tương thích job cũ.
17. [QC collection snapshot](architecture/brandtracker-brand-collection-qc-2026-11-07.vi.md): SQL, worker và migration.

18. [UI05 toàn bộ màn hình và motion](plans/2026-11-07-enterprise-ui-motion.vi.md): đồng bộ legacy/utility/processing theo Twenty, animation theo request và [QC](architecture/brandtracker-enterprise-ui5-qc-2026-11-07.vi.md).

## Hướng dẫn kỹ thuật giữ lại

| Nhu cầu | Tài liệu |
|---|---|
| Thu thập nguồn và nhập URL | [Đa nguồn](operations/multisource-mvp.vi.md), [nhập file URL](operations/manual-crawl-import.vi.md), [Facebook/Threads/TikTok](operations/facebook-threads-tiktok-operations.vi.md) |
| Bằng chứng và chất lượng bình luận | [Thread intelligence](research/thread-intelligence-mvp.vi.md), [chuẩn comment](architecture/comment-intelligence-standard.vi.md), [ngữ cảnh nhánh](research/branch-evidence-synthesis.vi.md) |
| Tìm kiếm và tổng hợp | [Research answer](research/research-answer-mvp.vi.md), [retrieval trace](research/research-retrieval-trace.vi.md), [cache](research/research-history-cache.vi.md) |
| Theo dõi thương hiệu | [Chủ đề](research/research-topics.vi.md), [bản nháp](research/topic-watch-draft.vi.md), [theo dõi](research/topic-follow.vi.md) |
| Vận hành | [SQL](architecture/sql-schema.vi.md), [recovery](operations/data-recovery.vi.md), [jobs](operations/hangfire-logging-lifecycle.vi.md), [build](operations/ci-quality-build.vi.md) |
| Kiểm chứng | [Quality evaluation](research/research-quality-evaluation.vi.md), [paired review](research/paired-synthesis-evaluation.vi.md), [xuất bộ đánh giá](research/topic-evaluation-export.vi.md) |

Những tài liệu cũ có nhắc startup, opportunity scoring, tổng nghiên cứu thị trường hoặc thương mại hóa chỉ lưu ngữ cảnh kỹ thuật/lịch sử. Quyết định native CRM và roadmap UI mới ưu tiên hơn baseline tích hợp Twenty trước; AWS chưa được triển khai vào tài khoản cloud; các thiết kế AWS cũ không tự trở thành quyết định triển khai. Khi mâu thuẫn, phạm vi BrandTracker hiện hành được ưu tiên. Số test và kết quả live chỉ đúng ở thời điểm từng báo cáo; kết quả UI mới nhất nằm trong báo cáo QC.

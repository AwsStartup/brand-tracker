# C02b — nghiệm thu crawl gắn workspace, lô đầu

Ngày 08/11/2026. Baseline `188860f`; implementation `6d22e65`. [Hợp đồng](brandtracker-owned-crawl-api.v1.md). Tiếp tục ưu tiên owner context của collector/import URL/refresh sau đợt sửa Hội thoại; C02/G1 vẫn chưa hoàn tất.

## Kết quả

URL import, batch theo nguồn, crawl Reddit đơn và refresh được gửi bởi tài khoản đăng nhập lưu scope workspace/actor cùng CrawlRun. Worker kiểm tra quyền trước request nguồn và trước commit. Mỗi trang dữ liệu cùng admission/grant/checkpoint được commit hoặc rollback cùng nhau; không còn cửa sổ crash làm lưu bài thành công nhưng Hội thoại trống. Retry và key giữa hai workspace độc lập; grant Revoked không tự mở lại. Refresh cần quyền bài gốc.

Migration `20261108030454_OwnedCrawlWorkspaceScopes` chỉ thêm metadata. Composite owner FK và check constraint bảo vệ ba origin LiveRun/LegacyReview/OwnedCrawl. Giữ nguyên tên job/assembly/receipt hệ thống và nội dung legacy; không tạo LiveResearchRun giả. Các lịch hệ thống chưa có owner và NDJSON legacy import vẫn cần bước thiết kế tiếp theo.

## Bằng chứng kiểm thử

- `./scripts/dev.sh test`: **772 .NET/SQL đạt, 0 bỏ qua**, 19 JavaScript và 62 Python evaluation-tool đạt.
- **12 SQL tests mới**: tự hiện nội dung sau crawl, owner isolation, same-key concurrency/retry/conflict, stale submit, account disabled, membership suspended/revoked, revocation trong HTTP và giữa hai trang, không tự mở Revoked, refresh đúng owner/grant, system compatibility, composite FK và rollback/reapply migration. Fault injection ở lệnh ghi grant kiểm chứng rollback canonical content/checkpoint trên Reddit; nhánh collector Reddit thành công/resume cũng được kiểm tra.
- Kiểm chứng phân biệt trước/sau: cùng `OwnedCrawlAdmissionRegressionTests` chạy tại baseline `188860f` thất bại với expected 1/actual 0; bản sửa đạt. Bản chạy đầu dùng đường `/tmp` lẫn `/private/tmp` gặp lỗi resolve dependency; chạy lại từ đường canonical đã build thành công và tái hiện đúng assertion lỗi. Worktree kiểm chứng đã dọn; không sửa baseline.
- Browser: legacy-review flow đạt; **132 states** surfaces; motion, **62 states** monitor; navigation **42 responsive/theme combinations** đạt. Minia: 10 trang admin độc lập, 93 trang mẫu và widget đạt. Bốn template-tool và bốn session-sync tests đạt.
- Release publish thành công, không chứa `.env`, `.secrets` hoặc `appsettings.Local.json`; EF không có model changes thiếu migration. Docker build/run và migration thành công.

## Đối soát local đang dùng

Docker/SQL đã được mở lại. Backup COPY_ONLY, compression/checksum và RESTORE VERIFYONLY thành công trước migration; bản riêng lưu tại `.secrets/sql-backups/BrandTracker-before-owned-crawls-20261108.bak` (không commit).

| Dữ liệu | Trước | Sau |
| --- | ---: | ---: |
| Content | 936 | 936 |
| CrawlRun | 12 | 12 |
| ContentGrant | 7 | 7 |
| LiveResearchRun | 1 | 1 |
| LegacyReview | 1 | 1 |

Không chạy thêm crawl thật trong lô này. Test tạo dữ liệu dùng SQL database riêng và xóa sau khi chạy. Kiểm tra trình duyệt trên app thật sau rollout: 7 cards/7 tổng; thread, comments, statistics, engagement, export và graph đều 200; không runtime error; lề nội dung 256 px, sidebar 224 px, không cuộn ngang. CTA tìm bài mới mở đúng trang thu thập. Probe Docker xác nhận browserReady/enabled true; `/health/live` và `/health/ready` 200. Artifact local ở `artifacts/c02b-owned-crawl/` (gitignored).

Kết quả tìm native và giới hạn Facebook/TikTok/Threads của [đợt trước](conversations-native-search-recovery-qc-2026-11-07.vi.md) tiếp tục có hiệu lực. Browser sẵn sàng không chứng nhận session truy cập còn hiệu lực hoặc nguồn sẽ cung cấp đủ bình luận.

## Re-anchor và kiểm soát thay đổi

Kế hoạch gốc giữ nguyên tại `docs/plans/2026-11-07-gitnexus-plan-commercial-product-competitive-roadmap.md`, digest `sha256:3f7bc041951211b1339b476b7e759fe8923f7debbdee20e42f26c128e3549f4e`. Đọc qua receipt, recompute provenance schema 2 và đối chiếu 26 cited paths: 8 path thay đổi từ pin `361c2e0`, đều do C01/C02a/recovery đã hoàn tất. Đã đọc lại diff BusinessAccess, CrmService, Program, TopicFollowService, ProblemDbContext, frontend package/live-research và Dockerfile; scope/KTD giữ nguyên. Tree trước làm việc sạch, không có uncited user edits. C01 và C02a/recovery được bỏ qua vì đã hoàn tất; C02b là bước tiếp theo. Các câu hỏi pilot/source rights/cost/staging chưa chốt không bị coi là đã nghiệm thu.

GitNexus CLI/MCP **1.6.12**, runner receipt schema 4, dependency-runtime-v4, index tại đúng HEAD và incomplete reasons rỗng trước các impact. Impact từng submit/collector/model LOW; endpoint registration và migration snapshot không resolve caller nên đã kiểm tra nguồn/EF/worker trực tiếp. Graph không bao phủ hết DI và Hangfire. Gate staged implementation gồm 19 files, 85 symbols, 35 affected flows, risk CRITICAL; không partial/truncated. Các flow nằm trong submit/refresh/source parsing, collector và admission đã kiểm tra. Mức tổng thể cao do đổi schema và collector chung; không suy ra an toàn chỉ từ impact LOW từng hàm.

## Bước tiếp theo và giới hạn

1. Scope có receipt/quyền xác định cho NDJSON import và lịch quản trị; không tự gán job/corpus cũ cho operator.
2. Pin/revalidate context cho analysis, maintenance, TopicFollow settle, planner/outbox/email và artifact, gồm các tình huống thay đổi stamp/quyền trong lúc chạy.
3. Kiểm tra concurrency/revocation/retention/export/provider trên staging; hoàn thành phần còn lại C02 trước mở pilot nhiều khách hàng.
4. Tiếp tục ledger C03, config C04, capability/source C05–C06, keyword snapshot v2 C07 và UI monitor C08 theo dependency.

Chưa mở cộng tác CRM, nguồn thương mại, giá/gói mới hoặc AWS. Một request nguồn đã gửi có thể hoàn tất sau thu hồi; dữ liệu trang đó không được commit và không chạy request trang kế tiếp. Không hứa hủy tức thời HTTP đang bay hoặc thu gom đầy đủ toàn mạng xã hội.

# C02b — nghiệm thu phân tích chạy nền theo workspace

Ngày 08/11/2026. Baseline `bbe1c57`; implementation `3f795ea`. [Hợp đồng API/worker](brandtracker-owned-analysis-api.v1.md). Đây là lô tiếp theo sau crawl theo workspace; chưa hoàn tất C02/G1.

## Chức năng đã triển khai

- Submission lưu workspace, owner và hash security stamp cùng analysis run/units; key và active-run dedupe có phạm vi riêng. Middleware giữ snapshot stamp đã xác thực để chặn rotation giữa authentication và submission.
- Worker bind scope đã pin, kiểm tra quyền trước/sau context read, cache, mỗi provider stage, embedding, publish và invalidation; luôn khôi phục context trước đó. Control updates theo đúng run ID giữ được cancellation/usage khi query filter đã ẩn dữ liệu.
- Run/units/mentions/vectors mới riêng theo workspace dù hai workspace cùng có grant của bài nguồn. Cache extraction dùng phạm vi workspace hiện có khi worker được bind đúng.
- Thu hồi membership/grant, khóa account hoặc đổi stamp chặn provider tiếp theo và output chưa commit. Job chưa có scope trong Business mode dừng trước provider; maintenance enqueue lại giữ nguyên run ID/scope. Shutdown không tự gọi lại một request có thể đã bị tính phí.

## Bằng chứng

`./scripts/dev.sh test` đạt **792 .NET/SQL, 0 skip**, tăng **20 SQL tests** so với baseline 772; 19 JavaScript và 62 Python evaluation-tool đạt. Bộ kiểm tra chọn lọc 80 ca liên quan đã đạt trước lượt full; ca vector bổ sung được kiểm tra trong lượt full.

Các ca mới bao gồm scope/stamp/FK, retry/concurrent same-key/dedupe, shared-source isolation qua API và vector search, cache riêng, stale cookie trong submission, account disabled, membership suspended/revoked, grant/stamp đổi khi queued/running, hai provider stages, embedding, không obsolete workspace khác, concurrent cancellation, shutdown/recovery và migration rollback/reapply.

Ba kiểm thử phân biệt đã được quan sát thất bại trước sửa và đạt sau sửa:

1. Tại baseline `bbe1c57`, hai tài khoản Admin cùng được cấp bài nguồn vẫn đọc được analysis của nhau. `OwnedAnalysisRegressionTests` thất bại đúng assertion privacy; bản sửa đạt.
2. Thu hồi giữa authorization và RowsAsync khiến kết quả đọc rỗng, job còn Running. Ca đọc có interceptor tái hiện trước guard bổ sung; sau sửa job Cancelled và lease được giải phóng.
3. Đổi stamp sau authentication nhưng trước capture từng trả Accepted. Ca HTTP chèn rotation trước transaction đọc quyền tái hiện lỗi; sau snapshot guard trả Conflict, không enqueue hoặc tạo run. Hook thử nghiệm đặt ở sau khóa đọc ban đầu từng gây SQL timeout; hook đã được đặt đúng cửa sổ cần kiểm chứng, không bỏ assertion hoặc tăng timeout.

Browser: legacy-review, **132 trạng thái** surfaces, motion, monitor **62 trạng thái**, navigation **42 tổ hợp** responsive/theme đạt. Minia: 10 trang admin, 93 mẫu và widget đạt. Bốn template-tool và bốn session-sync tests đạt. Release publish thành công, không có local secrets; EF xác nhận không còn model change thiếu migration. Không gọi AI trả phí hoặc gửi email thật.

## Docker, dữ liệu và rollback

Image mới build và migration `20261108032404_OwnedAnalysisWorkspaceScopes` chạy thành công. Backup COPY_ONLY/checksum và RESTORE VERIFYONLY đạt trước rollout; bản riêng `.secrets/sql-backups/BrandTracker-before-owned-analysis-20261108.bak` không commit.

| Bảng/dữ liệu | Trước | Sau |
| --- | ---: | ---: |
| Content | 936 | 936 |
| CrawlRun | 12 | 12 |
| ContentGrant | 7 | 7 |
| AnalysisRun | 0 | 0 |
| ProblemMention | 0 | 0 |
| LiveResearchRun | 1 | 1 |

Kiểm thử ghi dữ liệu dùng database tách biệt, có cleanup. Không tạo thêm crawl/analysis thật trên kho đang dùng. Sau rollout, API/SQL healthy, live/ready 200. Browser app thật: 7 cards; thread/comments/statistics/engagement/export/graph đều 200; CTA mở đúng trang thu thập; browserReady/native-search enabled; không runtime error hoặc cuộn ngang. Artifact ở `artifacts/c02b-owned-analysis/` (gitignored).

Down chỉ được nghiệm thu trên SQL test database. Down xóa run có scope mới và kết quả phụ thuộc/cache liên quan để không biến kết quả riêng thành dữ liệu legacy đọc chung; giữ canonical source, grants/crawl và run legacy. Cần backup nếu phải phục hồi private analyses sau downgrade; không hạ phiên bản trên DB đang dùng trong lô này.

## Scope review và phần còn lại

Kế hoạch thương mại gốc giữ nguyên, digest `sha256:3f7bc041951211b1339b476b7e759fe8923f7debbdee20e42f26c128e3549f4e`. Recompute provenance schema 2 của 26 cited paths tại baseline: tree sạch; cited digests không đổi từ lần re-anchor C02b crawl. Những thay đổi đã commit ngoài cited set thuộc crawl scope đã nghiệm thu. C01/C02a/crawl được bỏ qua vì đã làm xong; tiếp tục phần analysis của C02. Source rights/pilot/cost/AWS còn mở, không bị coi là đã chốt.

GitNexus **1.6.12**, CLI/MCP runner receipt schema 4 và dependency-runtime-v4 khớp, index đúng HEAD, incomplete reasons rỗng trước các impact. Từng submit/run/finish/obsolete/capture/cancel/middleware có risk LOW; EF/job entry không resolve đầy đủ nên kiểm tra thêm source/DI và SQL. Gate compare main và staged cùng phạm vi **20 files, 113 symbols, 16 affected flows, CRITICAL**, không partial/truncated; thay đổi nằm trong access/model, extraction/cache/embedding và worker đã kiểm tra.

Còn lại: pin stamp cho crawl đã có workspace; scope cho NDJSON import/lịch quản trị; các tác vụ maintenance khác, TopicFollow settle/synthesis, planner/outbox/email, artifact; staging race/retention/provider/export. Legacy analyses chưa có scope còn giữ hợp đồng đọc theo grant nguồn; chưa tuyên bố cách ly toàn hệ thống. C03 ledger vẫn cần tách chi phí known/unknown chính xác; UsageIncomplete hiện bảo thủ. Request provider đã gửi có thể hoàn tất sau thu hồi nhưng output chưa commit bị chặn. Chưa mở cộng tác CRM, paid pilot, cấu hình thương mại mới hoặc AWS.

# Nghiệm thu C02a — quyền truy cập hội thoại

Ngày 2026-11-07. Baseline C01: `d889722`. Source commit: `af36ff9` — `feat(content-access): enforce workspace grants for conversations`. Lô này hoàn chỉnh admission/grant, request scope và live collection; chưa nghiệm thu toàn bộ C02 hoặc gate thương mại G1. [Hợp đồng API, migration và giới hạn](brandtracker-content-access-api.v1.md).

## Kết quả

| Phần | Đã triển khai |
|---|---|
| Nguồn gốc dữ liệu | WorkspaceCollectionItem gắn owner/workspace/live run/crawl/root và hash quan sát; composite FK chặn scope lạ |
| Quyền hội thoại | Grant độc lập theo workspace/root/source, Active/Revoked, revision và lý do thu hồi |
| Request | Bộ lọc SQL kiểm tra grant + membership + account; Admin không vượt grant nguồn |
| Dữ liệu dẫn xuất | Analysis run/unit/mention, vector embedding, corpus embedding và metric snapshot kế thừa scope |
| Kết quả đã lưu | Dependency/freshness chặn nguồn mất quyền; export cần cả owner receipt lẫn quyền nội dung |
| Live worker | Kiểm tra quyền trước khi chạy/giữa bước, monitor hủy, admission sau crawl, scope trước AI, refund theo kết quả |
| Lịch theo dõi | Tick bị chặn trước khi đặt usage khi membership bị thu hồi; collector dùng admission chung |
| Quản trị | API đếm nguồn/bài chưa có quyền; không trả văn bản hay tự cấp grant |
| Tương thích | Giữ JSON/receipt/job/migration cũ, ID phân biệt hoa/thường và ID legacy không mang tiền tố nguồn |

Các API mới: GET workspace content-grants, POST revoke và GET admin content-access. Chưa thêm trang/UI cấp quyền hoặc cộng tác. Mục tiêu lô này là bảo đảm dữ liệu được thu thập có scope thực trước khi mở thêm giao diện.

## Kiểm thử

| Bộ nghiệm thu | Kết quả |
|---|---|
| WorkspaceContentTests | 14 SQL tests pass, 0 skip |
| `./scripts/dev.sh test` sau sửa cuối | 753 .NET/SQL pass, 0 skip; 19 JavaScript pass; 62 Python pass |
| Minia / enterprise surfaces | 10 trang admin, 93 trang mẫu và 132 trạng thái route/theme/viewport/admin/guest qua |
| Motion / monitor / navigation | Loading/reduced motion/race cleanup qua; monitor 62 trạng thái, navigation 42 tổ hợp responsive/theme qua |
| Công cụ template | 4 Python tests pass |
| Publish Release | Thành công; artifact không có .env, local settings hoặc bootstrap credentials |
| EF model/migration consistency | Không có model changes chưa được migration |
| CRM browser/SQL | Qua: workflow lưu thật, retry, draft recovery, timeline, responsive/theme và board; database tạm dọn sau test |
| Identity browser/SQL | Qua: ba mẫu nhận diện, review/preview/query, 409, lost ACK, giới hạn/race và 24 tổ hợp kích thước/theme/tab |
| Smoke Docker thật | Qua: anonymous 401, no-store, Admin không mở được 3 root chưa có quyền, search không trả chúng, API grants/aggregate hoạt động, CRM còn nguyên; 7 trang và 0 lỗi JavaScript |

Các ca SQL mới kiểm chứng:

1. Admission lặp giữ một item/grant/audit; canonical và derived reads theo scope của context.
2. Thu hồi membership có hiệu lực với context đã tồn tại; kết quả dependency rỗng cũng không còn fresh.
3. Concurrent admission giữ một kết quả; FK chặn foreign owner/run và grant thiếu admission.
4. Ghi canonical phục hồi scope khi thành công hoặc bị hủy; không cấp quyền đọc cho caller.
5. Admin khác workspace không lấy được text qua các reader; mutation cần CSRF; revoke không xóa canonical data, không lặp audit/lộ lý do vào global audit.
6. Thu thập lại không tự mở grant Revoked; membership Suspended không admit.
7. Migration chỉ backfill root có live run đúng owner; bỏ JSON sai, giữ nguồn system/unassigned; rollback/reapply và idempotent script hai lần.
8. Workspace bị thu hồi chặn search/CRM/history, account vẫn hoạt động.
9. Grant không mở nguồn khác hoặc ID có case khác.
10. Job đã queue nhưng mất membership không gọi nguồn và refund một lần.
11. Thu hồi membership khi search đang chạy dừng trước crawl/admission và phục hồi context scope.
12. Raw SQL đọc bản sao lưu vẫn kiểm tra grant và không trả text cho admin workspace khác.
13. Scheduler thiếu membership dừng trước usage/job và ghi WorkspaceUnavailable.
14. Hai workspace cùng root có quyền độc lập; revoke A không ảnh hưởng B; sai revision trả 409; admin B không revoke A.

Test vector gọi SqlExactVectorStore bằng ID mention không có quyền và xác nhận không có kết quả; cùng ID với workspace có quyền vẫn lấy được vector. Test nguồn SQL/EF, FromSql và backup đọc dữ liệu thật, không mock quyền truy cập.

Lỗi tracking đã được tái hiện trước sửa: ca 14 thất bại với `Assert.False(): Expected False, Actual True` vì admission dùng grant Active cũ trong ChangeTracker sau revoke qua HTTP. Đổi đọc trạng thái grant sang AsNoTracking, giữ assertion từ chối admission; cả 14 ca sau sửa đều qua. Không sửa assertion thành chấp nhận trạng thái cũ.

Các bộ HTTP history/trace/evaluation cũ được bổ sung fixture admission có chủ đích. Chỉ đổi OwnerKey của receipt chưa đủ quyền nguồn: thêm assertion 409 trước grant, giữ các assertion owner isolation, quota, cache và export cũ. History của fixture có thêm một live run được ghi rõ; vẫn kiểm tra số answer chính xác. Các fixture follow tạo default workspace theo C01; không sửa collector để tự khôi phục membership Revoked.

## Đối soát local và phục hồi

Trước áp dụng migration đã tạo SQL backup COPY_ONLY/COMPRESSION/CHECKSUM trong `.secrets/sql-backups/` và chạy RESTORE VERIFYONLY WITH CHECKSUM thành công. Đây là xác nhận backup hợp lệ, chưa phải diễn tập phục hồi toàn hệ thống C27.

Sau deploy: số account, brand, case, content, live run, answer, collection snapshot và order khớp trước deploy. Local giữ 514 content rows và 3 root; không có live run xác định owner, nên 0 admission/grant được tạo cho khách hàng. Ba root vẫn trong SQL và được báo đếm tại API admin, không xuất hiện trong search/thread/export của account. Các FK mới đều enabled/trusted. Không reset volume, seed demo hoặc xóa source text để vượt test.

Evidence local: `artifacts/test-results/content-access.trx`, `artifacts/test-results/brandtracker-sql.trx`, `artifacts/content-access-before.json`, `artifacts/content-access-after.json`, `artifacts/ui-check/crm-workspace/`, `artifacts/ui-check/brand-identity/` và `artifacts/content-access-release/`. Backup và evidence có dữ liệu local bị gitignore; không được push.

## Kiểm soát phạm vi

Plan gốc giữ nguyên, digest `sha256:3f7bc041951211b1339b476b7e759fe8923f7debbdee20e42f26c128e3549f4e`. Re-anchor từ plan pin `361c2e0` đến C01 `d889722`: ba cited paths đổi là CrmService, Program và ProblemDbContext; đã đọc/diff lại. Dirty digest sạch, các cited paths còn lại không đổi.

Impact trước sửa: ContentStore.UpsertAsync CRITICAL (endpoint import, recovery, SourceCollector và ThreadCollector); ResearchAnswers.FreshAsync HIGH (saved answer, history, live, follow reuse, finish); RecoverySnapshotReader.ReadAsync HIGH (inventory, endpoints, recovery apply). Các reader/collector/recovery/cache/AI/follow đều chạy trong bộ hồi quy. EF/Hangfire có cạnh động không được graph resolve đầy đủ; source và test được dùng để xác nhận call path.

GitNexus runner 1.6.12/schema 4, receipt khớp CLI/MCP, không incomplete reasons. Gate source đầy đủ: 30 file, 128 symbols, 40 process, risk CRITICAL, không partial/truncated. Rủi ro đến từ cổng ghi canonical, freshness, khôi phục và bộ lọc dùng chung; đã kiểm tra lại source cùng các bộ hồi quy liên quan. Gate trước từng commit kiểm tra staged scope. Không coi graph ít caller là bằng chứng ít tác động.

## C02b cần triển khai tiếp

- Pin và kiểm tra lại quyền cho job system/analysis/maintenance, settle, notification planner/outbox/email, các đường telemetry và artifact.
- Kiểm chứng thu hồi khi provider/collector đang trả dữ liệu, race export và policy visibility/cache/config revision trên staging.
- Chính sách cấp lại/duyệt legacy, expiry/support grant, nguồn dữ liệu được duyệt, retention và quyền AI/export theo hợp đồng.
- Sau gate G1 mới mở cộng tác nhiều thành viên và UI quyền dữ liệu. C03 ledger/C04 effective config theo phụ thuộc trong roadmap.

Toàn bộ DoD phát hành thương mại trong plan vẫn chưa hoàn tất: chưa nghiệm thu staging AWS, pilot trả phí, quyền nguồn, labeling benchmark, billing workspace hoặc diễn tập khôi phục toàn hệ thống.

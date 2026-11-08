# Quyền hội thoại theo workspace — C02a

Ngày 2026-11-07. Lô C02a bổ sung quyền truy cập cho luồng thu thập trực tiếp và các API đọc hội thoại. Đây là một phần của C02 trong [kế hoạch thương mại](../plans/2026-11-07-gitnexus-plan-commercial-product-competitive-roadmap.md); gate cách ly toàn hệ thống G1 chưa hoàn tất.

## Mô hình và luồng quyền

`WorkspaceCollectionItems` ghi workspace, live run, account, OwnerKey, bài gốc, crawl run, thời điểm tiếp nhận và hash quan sát. Composite FK xác nhận workspace thuộc account và run có OwnerKey khớp account. ContentId dùng collation nhị phân hiện có để giữ đúng ID phân biệt hoa/thường.

`WorkspaceContentGrants` có khóa WorkspaceId + ContentId, tham chiếu admission trong cùng workspace/run/bài gốc; lưu Source, Status, Revision, CreatedUtc, RevokedUtc và lý do thu hồi. Grant Active cho bài gốc cho phép đọc các comment cùng PostId và Source. Đây là quyền theo hội thoại, không phải snapshot đóng băng từng comment: các comment mới của cùng hội thoại được thấy khi grant còn Active. Thời hạn khả dụng của nội dung vẫn được kiểm tra ở các reader hiện có.

Luồng thu thập: account hợp lệ → workspace mặc định với membership Active → tạo run/usage theo transaction hiện có → kiểm tra membership trước và trong job → collector ghi canonical content → xác minh crawl InitialFetched và khóa idempotency đúng live run/source/post → ghi admission/grant → trả bằng chứng. Không có API cho client gửi một ID lưu sẵn để tự cấp quyền. Lượt thu thập lại không tự mở grant đã Revoked.

Source lưu trên grant được lấy từ bài gốc đã kiểm tra. ID legacy không có tiền tố nguồn vẫn được hỗ trợ; Source phải khớp. Hai workspace có thể có quyền độc lập trên cùng canonical thread; thu hồi ở workspace A giữ nguyên quyền của B. Bài/comment vẫn chỉ lưu một lần trong kho canonical.

Các role schema của C01 chưa trở thành khả năng cộng tác CRM. Request hiện dùng workspace mặc định của chính account; chưa có bộ chọn workspace hoặc mời thành viên. Admin toàn hệ thống cũng cần grant khi đọc văn bản nguồn qua các API đã nối.

## Điểm thực thi

- `BusinessAccess` xác thực cookie/stamp/account, áp dụng CSRF như trước rồi gắn actor/workspace vào DbContext. Không còn membership Active: search, thread, CRM, research và account research-topic/trace bị chặn 403; account/billing vẫn có đường truy cập phù hợp.
- Query filter `Content` yêu cầu grant Active đúng root/source, membership Active và account còn hoạt động. Điều kiện quyền được đọc từ SQL trong từng query, nên context đã tạo trước lúc thu hồi cũng nhận thay đổi.
- AnalysisRun → AnalysisUnit → ProblemMention → MentionEmbedding, CorpusEmbedding và MetricSnapshot kế thừa quyền từ nội dung. Search lexical, thread/comment/statistics, graph, export, discovery và truy hồi AI dùng bộ lọc này. `FromSql` trên DbSet cũng giữ query filter.
- Saved-answer freshness kiểm tra quyền membership, kể cả kết quả có dependency rỗng. Các dependency bị mất quyền không thể dùng để trả lại kết luận cũ hoặc xuất trace/evaluation. Query corpus/dependency hiện có quyết định freshness sau thay đổi grant.
- Cache trích xuất có namespace workspace khi chạy trong scope này. Reader cache đọc lại dependency qua bộ lọc; cache canonical của system/legacy giữ key cũ.
- `RecoverySnapshotReader` dùng SQL trực tiếp nên có thêm predicate grant/membership/account và tham số actor/workspace. Nó không dựa riêng vào query filter EF.
- `ContentStore.UpsertAsync` là cổng ghi canonical tin cậy: tạm tắt scope trong phần ghi/invalidating nguồn rồi phục hồi flag khi thành công hoặc lỗi. Không trả văn bản của account khác cho caller.
- Live worker kiểm tra quyền lúc bắt đầu, giữa các bước và qua monitor hủy tác vụ. Thu hồi trước crawl không gọi nguồn; thu hồi sau crawl không tạo grant mới. Usage hoàn lại theo quy tắc hiện có khi chưa có bài được tiếp nhận. Trước AI, worker gắn scope của account và phục hồi context sau chạy.
- `TopicFollowService.Tick` dừng lịch với `WorkspaceUnavailable`, tắt follow/email và không đặt usage khi membership không còn Active. Live run của lịch đi qua cùng collector/admission mới.

## API

Tất cả response tài khoản cần đăng nhập và có `Cache-Control: no-store`. Account bị Disabled hoặc stamp cũ tiếp tục bị chặn. Mutation cần `X-CSRF-Token`.

| Method / URL | Hành vi |
|---|---|
| GET `/api/account/workspaces/{id}/content-grants?offset=0` | Membership Active; `{total,offset,limit:100,items}`. Offset 0–5000; mỗi item có contentId/status/revision/createdUtc/revokedUtc/revocationReason |
| POST `/api/account/workspaces/{id}/content-grants/revoke` | Owner; payload `{contentId,revision,reason}`. Lý do 10–500 ký tự, không có control characters |
| GET `/api/admin/content-access` | Admin; số bài theo Source, số chưa gắn quyền và số không còn Active grant. Không trả văn bản, ID bài hoặc account |

Đổi trạng thái Active → Revoked cần revision hiện tại; sai revision trả 409. ID workspace/grant không được phép trả 404, membership có role khác Owner mutation trả 403. Retry grant đã Revoked giữ revision và không lặp audit. Không có endpoint khôi phục grant trong lô này. Thu hồi quyền không xóa canonical content.

Audit `WorkspaceContentAdmitted`/`WorkspaceContentRevoked` lưu workspace, hash ID và revision; lý do thu hồi được giữ trong grant theo scope, không đưa vào global audit. Cổng tổng hợp admin đọc metadata để hỗ trợ phân loại, không tự cấp grant.

## Migration dữ liệu cũ

Hai migration cộng thêm: `20261107144617_WorkspaceContentAccess` và `20261107150335_WorkspaceGrantSources`.

Chỉ bài gốc được ghi trong `LiveResearchRun.PostIdsJson` của account có `UserId` và `OwnerKey` khớp mới được backfill vào workspace của account đó; `Basis=LegacyOwnedRun`. JSON sai được bỏ qua an toàn. Bài thuộc system/local run hoặc không có run xác định chủ sở hữu được giữ nguyên, chưa cấp quyền cho account. Source của grant được backfill từ canonical root, hỗ trợ ID legacy. Không suy luận quyền từ việc một account là Admin hoặc tên keyword giống brand.

Migration đã được kiểm thử rollback đến C01, reapply và script idempotent chạy hai lần trên SQL Server. Rollback chỉ bỏ metadata quyền/admission, giữ account, CRM, canonical content và live receipt. Rollback về code cũ sẽ phục hồi hành vi kho chung của code cũ; cần dừng API và khôi phục backup quyền nếu cần, không coi rollback schema là thao tác thu hồi quyền an toàn.

Trên database local khi triển khai: 514 content rows, 3 bài gốc, 0 live run xác định owner. Cả 514 rows giữ nguyên; 3 bài chưa gán quyền không xuất hiện trong search/thread/export của tài khoản, kể cả Admin. API tổng hợp admin vẫn hiển thị số lượng để phân loại sau.

## Phần C02 còn lại

C02b cần hoàn thiện context được pin/revalidate cho các job system/maintenance/analysis độc lập, settle, planner/outbox/email và các đường telemetry/artifact; diễn tập race với nguồn/provider đang chạy và kiểm tra trên staging. Lô này kiểm chứng LiveResearchJob và guard tạo lịch, chưa nghiệm thu mọi background job. DbContext không bị gắn scope là context tin cậy cho vận hành, không phải một tenant context đã kiểm chứng.

Chưa có hết hạn grant độc lập theo hợp đồng nguồn, giao diện duyệt/cấp lại dữ liệu legacy, support grant có thời hạn, membership management, retention/export policy theo gói hoặc quyền dùng nguồn thương mại. Grant trong C02a là cơ chế cách ly kỹ thuật, không chứng minh quyền thu thập/AI/export theo điều khoản nền tảng. C00/C05 và gate quyền nguồn vẫn cần hoàn tất trước pilot thương mại.

Tham chiếu: [C01](brandtracker-workspace-api.v1.md), [QC C02a](brandtracker-commercial-c02a-qc-2026-11-07.vi.md).

Cập nhật sau C02a: [review kho legacy và native search](../operations/conversations-native-search-recovery.vi.md) thêm biên nhận review tách khỏi live run, UI tiếp nhận có chủ đích và runtime trình duyệt Docker. Nội dung chưa có owner vẫn không tự cấp cho account; thao tác review chỉ nhận phần chưa từng có grant/admission vào workspace do chính Admin đó sở hữu.

## Crawl qua tài khoản đăng nhập

C02b lô đầu bổ sung origin OwnedCrawl và scope bất biến cho URL import, batch, crawl Reddit và refresh. Xem [hợp đồng và các phần còn lại](brandtracker-owned-crawl-api.v1.md). Job hệ thống không có owner tiếp tục chờ review; lô này chưa hoàn thành cách ly toàn bộ background pipeline.

Cập nhật C02b phân tích: [scope cho AnalysisJob, quyền kết quả và thu hồi](brandtracker-owned-analysis-api.v1.md) áp dụng cho lượt phân tích mới. Legacy analysis chưa có scope giữ quyền đọc theo nguồn, nhưng job queued không có scope bị dừng trong Business mode. C02 còn các đường background/notification/artifact và staging nêu trong hợp đồng mới.

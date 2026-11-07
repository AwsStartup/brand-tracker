# Kế hoạch triển khai BrandTracker — public feedback cho B2C Việt Nam

Ngày 07/11/2026. Baseline `3cdc347381548f184c9b3e2ce00282d4bab6bb29`. Kế hoạch chức năng dựa trên [blueprint và13 flow](../product/brandtracker-enterprise-functional-blueprint.vi.md). Đây là backlog/thiết kế; chưa triển khai code hoặc gọi crawler/AI trả phí trong đợt lập kế hoạch.

## 1. Quyết định và phạm vi delivery

- Pilot: bán lẻ, F&B, dịch vụ tại Việt Nam; Facebook, TikTok, YouTube; dữ liệu public; chưa OAuth tài khoản doanh nghiệp, DM/nhóm kín/comment ẩn.
- Giữ BrandTracker .NET/SQL/native CRM hiện tại, semantic UI tokens và hệ thống kiểm thử. Giữ các assembly, migration ID, protection purpose và job payload tương thích.
- Ưu tiên theo phụ thuộc: **xác minh nguồn → scope/coverage → feedback analytics → signal có review → hành động/outcome → enterprise/AWS**. CRM thủ công đã có, không xây lại từ đầu.
- “Đã đạt YouTube” không được ghi thành “đã đạt3 nguồn”; mock/fixtures không thay nghiệm thu nguồn live. Facebook/TikTok phải có đường truy cập public phù hợp scope đã xác nhận.
- Ước lượng8–12 tuần làm việc cho đội có2 engineer, frontend/Gemini và QA/product tham gia; cần xác nhận capacity. Đây là khoảng để lập ngân sách, không phải ngày cam kết. Thời gian phê duyệt/quyền truy cập nguồn bên ngoài có thể làm thay đổi lịch.

## 2. Milestone, phụ thuộc và gate

| Mốc | Thời lượng dự kiến | Giá trị được giao | Gate trước đi tiếp |
|---|---|---|---|
| P0 — Data access và scope | 3–5 ngày kỹ thuật, approval có thể lâu hơn | Ma trận capability/cost, dữ liệu mẫu,3 brand pilot đề xuất | Mỗi nguồn có kết luận khả thi/giới hạn/blocker; quyết định chấp nhận coverage/chi phí |
| P1 — Monitor đến dữ liệu tin cậy | 1–2 tuần sau P0 từng nguồn | Brand scope/alias, discovery, collection, coverage và inbox đọc nguồn | Restart/resume không mất/trùng IDs; scope đúng; không báo0 khi nguồn lỗi |
| P2 — Hiểu feedback | Khoảng2 tuần | Nhãn brand/aspect/khen chê, review queue, analytics và clusters | Dataset đánh giá có quyền dùng; chất lượng đạt ngưỡng đã thống nhất |
| P3 — Tín hiệu có giải thích | 1–2 tuần kỹ thuật + tích lũy lịch sử | Baseline, rule, signal episode, alert review | Shadow/backtest đạt; data gap không tạo xu hướng giả; người nhận/false-alert budget đã chốt |
| P4 — Giải pháp đến kết quả | 1–2 tuần, tận dụng CRM baseline | Proposal review, insight-to-case, evidence links, outcomes, bản tin | Một case đi từ nguồn tới kết quả và đo lại; retry không tạo trùng |
| P5 — Enterprise và AWS staging | 1–2 tuần tùy phạm vi | Tenant/roles khi cần, vận hành staging, backup/restore/rollback | Cách ly toàn pipeline trước nhiều khách; staging đủ gate trước production |

P0 Facebook/TikTok và reference YouTube chạy cùng đợt; không chờ YouTube hoàn thiện mới phát hiện nguồn chính không đủ quyền. P2 có thể phát triển trên corpus public/import đủ quyền trong lúc hoàn tất source gate, nhưng không tuyên bố đã có monitoring live3 nền tảng. P3 có thể thu lịch sử từ P1, không đợi đến khi xây signal engine mới bắt đầu lưu observation.

## 3. Backlog P0 — kiểm chứng nguồn và quyết định pilot

| ID | Công việc/đầu ra cụ thể | Vai trò chính | Nghiệm thu |
|---|---|---|---|
| DATA-01 | Chốt3 brand thử nghiệm, danh sách sản phẩm/điểm bán/alias/tên dễ nhầm và mục tiêu của từng brand | Product + analyst | Scope được chủ pilot xác nhận; không dùng thương hiệu mô phỏng làm bằng chứng thị trường |
| DATA-02 | Thử discovery/read/comments/replies cho Facebook/TikTok/YouTube; ghi route/access mode, điều kiện, cap, lỗi và chi phí | Backend/data | Mỗi source có hồ sơ capability và danh sách blocked/unknown; không lẫn public với owned-account |
| DATA-03 | Tạo manifest URL/IDs tham chiếu đủ quyền:0 comment, nhiều trang, reply, timestamp thiếu, nguồn gỡ, bị chặn | Data QA | Có reference IDs và thời điểm; biết phần nào không quan sát được, không đặt denominator giả |
| DATA-04 | Đánh giá YouTube Data API và đường public Facebook/TikTok được phép; tách adapter hiện hữu khỏi connector production | Backend | Chọn/loại từng đường bằng bằng chứng; không tự mua vendor/API hoặc bật session enterprise |
| DATA-05 | Chốt volume/ngày, chi phí tối đa, retention, cadence và người trực alert | Product + operator | Decision record; nếu chưa có ngân sách nguồn thì giữ blocker, chỉ cho preview nguồn đủ điều kiện |

## 4. Backlog P1 — nền thu thập đúng scope

| ID | Công việc/đầu ra cụ thể | Phụ thuộc | Nghiệm thu |
|---|---|---|---|
| COL-01 | BrandAlias/product/location và MonitorVersion gắn CrmBrand; preview brand-match/query | DATA-01 | Sửa scope có revision; bài nhầm brand được loại/đưa review, không sửa ngầm kết quả cũ |
| COL-02 | SourceCapability, access mode và schema CollectionCoverage chuẩn | DATA-02 | UI phân biệt Unsupported/Restricted/Experimental/Ready và unknown counts |
| COL-03 | Discovery queue riêng, query version, canonical URL/ID, discovery observations | COL-01/02 | Một bài qua nhiều query không sinh nhiều crawl; giữ lý do tìm thấy và giới hạn search |
| COL-04 | Collector root/reply frontier, checkpoint atomic, budget/cancel/retry và backfill fairness | DATA-03/04 | Khôi phục sau kill giữa trang không mất ID; cursor lặp không treo hoặc báo Complete |
| COL-05 | Refresh/watermark/overlap, reconciliation comment sửa/gỡ và metrics kèm observed time | COL-04 | Nhận reply đến muộn; không cộng lại comment đã có; không suy0 từ unavailable |
| COL-06 | Gắn provenance, quyền pilot/brand, content version và retention dependency invalidation | COL-01/04 | Query/crawl/import không rò cấu hình/assessment của actor khác; dữ liệu gỡ không còn xuất hiện sai quyền |
| COL-07 | Monitor/source/collection UI và feedback reader có parent/context/coverage | COL-01..06 | Một người bật monitor, đọc nguồn, thấy pending/lỗi và retry được; mobile/light/dark đạt |

Chạm các vùng **hiện có**: Core `Crm.cs`, `Models.cs`, `CollectionSchedule.cs`, `NativeSearchSpec.cs`; Infrastructure `SourceCollector.cs`, `ThreadCollector.cs`, `CollectionSchedules.cs`, `ThreadRefresh.cs`, `ContentStore.cs`, các client và `PostDetailsSource.cs`; API collection/live/topic-follow; frontend source/CRM/reader. Các entity coverage/monitor mới ở trên là đề xuất, chưa tồn tại sẵn.

## 5. Backlog P2 — feedback analytics tiếng Việt

| ID | Công việc/đầu ra cụ thể | Phụ thuộc | Nghiệm thu |
|---|---|---|---|
| ANA-01 | Taxonomy ngành: aspect/intent/sentiment/severity; nhãn ambiguous/unknown và guideline review | DATA-01 | Ví dụ khen/chê/mixed theo aspect; phân biệt lời nguồn với sự thật được xác minh |
| ANA-02 | Bộ khoảng1.000 feedback đủ quyền; review độc lập, adjudication và split theo thời gian/brand/source | DATA-03, ANA-01 | Có challenge cases tên trùng, sarcasm, negation, quoted reply; không chỉ synthetic |
| ANA-03 | Brand/entity matching có evidence/reason; assessment theo content/model/taxonomy version | COL-06, ANA-01 | Mục tiêu precision brand-match≥95% với mẫu/CI công khai; lỗi nặng có review route |
| ANA-04 | Aspect sentiment/intent/severity pipeline; heuristic/model/LLM escalation theo confidence và cost | ANA-02/03 | Mục tiêu sentiment macro-F1≥0,80; intent/aspect/severity báo riêng; Unknown được giữ |
| ANA-05 | Review queue, corrections và reprocessing version; reviewer thay nhãn có audit | ANA-03/04 | Nhãn sửa có hiệu lực lên aggregate; rebuild không trộn kết quả hai taxonomy phiên bản |
| ANA-06 | Aggregate toàn bộ tập đã phân loại đủ điều kiện, coverage/backlog và drill-down | ANA-04/05 | Dashboard khớp truy vấn SQL; sample của ResearchAnswers không được dùng làm tổng corpus |
| ANA-07 | Cluster cùng vấn đề/điểm khen, dedupe groups, merge/split có lịch sử | ANA-06 | Insight chỉ ra unique posts/known authors và phần lặp; cluster ID ổn định qua refresh |

Chạm vùng hiện có: `CommentQuality.cs`, Vietnamese language resources, `ResearchAnswers.cs`, `ResearchBranches.cs`, `ResearchRetrieval.cs`, metrics/engagement và evaluation tools. Giữ cơ chế quote/counter-evidence, thêm pipeline assessment/aggregate chuyên biệt; không mở giới hạn sample của research để giả tạo hệ thống analytics toàn lượng.

## 6. Backlog P3 — early signals

| ID | Công việc/đầu ra cụ thể | Phụ thuộc | Nghiệm thu |
|---|---|---|---|
| SIG-01 | Metric buckets theo event time/brand/aspect/source/query version; baseline cùng cửa sổ | COL-05, ANA-06 | Late arrival/reprocessing được reconcile; query/cadence thay đổi được đánh dấu |
| SIG-02 | Rule catalog: negative spike, new issue, severe review, positive opportunity, recurrence, data gap | SIG-01 | Rule có version/config/minimum evidence; severity cao có review kể cả low volume |
| SIG-03 | Data-health gate, baseline readiness và calibrated thresholds theo brand | SIG-02 | Mất nguồn/thiếu14 ngày lịch sử không sinh cảnh báo “khách hàng đã hài lòng hơn” |
| SIG-04 | SignalEpisode và AlertDelivery: dedupe, update, cooldown, ack/snooze/escalation | SIG-03 | Replay/job retry không tạo nhiều episode/email; không bỏ cảnh báo nghiêm trọng vì snooze rule sai |
| SIG-05 | Shadow mode/temporal backtest, human labels và false-alert budget | SIG-04 | Mục tiêu precision≥80% trên đủ episode reviewed; không đủ dữ liệu thì ở review-only |
| SIG-06 | Alert inbox, bằng chứng/baseline/coverage và next step; digest opt-in | SIG-04/05 | Người nhận ack được; notification có deep link đúng quyền, UTC/local date rõ |

Tận dụng `TopicFollowService.cs`, `TopicFollowJob.cs`, `NotificationService.cs`, notification planner/dispatcher. Chu kỳ follow hiện có vẫn phục vụ discovery/research; business signal là module có trạng thái và kiểm thử riêng. Forecast xác suất khủng hoảng/churn chưa thuộc P3.

## 7. Backlog P4 — action loop và báo cáo

| ID | Công việc/đầu ra cụ thể | Phụ thuộc | Nghiệm thu |
|---|---|---|---|
| ACT-01 | Proposal có evidence, giả thuyết, options, effort/impact dự kiến, validation và target metric | ANA-07; SIG nếu từ alert | Evidence span tồn tại; thiếu dữ liệu trả đề nghị xác minh, không bịa ROI |
| ACT-02 | Decision review approve/edit/reject; insight/signal→case với idempotency | ACT-01 | Hai lần duyệt/retry chỉ tạo một case/link; quyền được kiểm tra server-side |
| ACT-03 | Typed EvidenceLink đến content/version/scope, bổ sung URL/note hiện có | COL-06, ACT-02 | Nội dung nguồn đổi/gỡ hiển thị đúng trạng thái và lịch sử trong phạm vi được phép |
| ACT-04 | OutcomeReview trước/sau, mục tiêu, confounders và recurrence review | ACT-02/03 | Đóng action không tự thành “đã cải thiện”; thiếu comparable window→InsufficientData |
| ACT-05 | Dashboard/bản tin ngày/tuần, strengths/risks/actions, drill-down và export | ANA-06, SIG-06, ACT-04 | Mọi con số có denominator/time/scope, dữ liệu thiếu không biến thành0 |

Tận dụng Core `Crm.cs`, API `CrmService.cs`/`CrmEndpoints.cs`, `frontend/public/crm-workspace.js/css`. Giữ revisions và điều kiện giải quyết hiện tại; migration additive, không làm mất case/evidence/activity đã lưu. Research Q&A tiếp tục hoạt động với scope/coverage riêng.

## 8. Backlog P5 — enterprise rollout và AWS

| ID | Công việc/đầu ra cụ thể | Gate |
|---|---|---|
| ENT-01 | Workspace/membership/role nghiệp vụ, assignment và admin/operator boundary | Trước khi nhiều doanh nghiệp dùng chung deployment |
| ENT-02 | Audit cách ly SQL/FK, jobs, source references, cache/reuse, retrieval/vector, export và alerts | Tests thu hồi quyền, cross-workspace và background jobs đều đạt; public raw không là bypass |
| OPS-01 | Thống kê source freshness/backlog/throughput, quota và chi phí/1.000 nội dung | Budget có hard cap; diagnostics không lộ token/cookie/PII không cần thiết |
| OPS-02 | AWS IaC staging: API/worker, SQL phù hợp, secrets/logs/object store khi cần | Review version/region/license/cost hiện hành trước tạo hạ tầng; chưa deploy vào tài khoản cloud trong plan |
| OPS-03 | Migration/backup/restore/rebuild/rollback và smoke e2e staging | Restore drill và rollback thực hiện trên môi trường tách biệt, không chỉ có tài liệu |
| OPS-04 | Load/soak theo tải pilot; cách ly rate limit và lỗi từng connector | Một nguồn lỗi không chặn nguồn còn lại hoặc làm backlog vô hạn |

Có thể đưa một deployment riêng cho pilot lên staging trước ENT-01/02; phải ghi rõ single-organization. Không phát hành SaaS nhiều khách hàng trước khi hoàn tất các gate cách ly. Quyết định chuyển sang worker queue/SQS/OpenSearch chỉ theo tải/operability đo được, không áp mặc định mọi dịch vụ AWS.

## 9. Hợp đồng dữ liệu/API cần chốt trước mỗi lô UI

Các tên route dưới đây là **đề xuất**, chưa tồn tại và chưa được coi là API v1 đang chạy:

| Khối | Hợp đồng cần có |
|---|---|
| Monitor | `/api/brand-monitors`: scope/version, query preview, cadence, status và capability của từng nguồn |
| Collection | `/api/collection/coverage`: observed time, roots/replies/pending, stop reason, denominator quality, freshness |
| Feedback | `/api/feedback`: BrandId, aspect/intent/sentiment/severity, evidence/context, analysis version và trạng thái review |
| Insight | `/api/insights`: cluster members, counts/denominators, contradictory evidence, version, merge/split |
| Signal | `/api/signals`: episode/rule/baseline, current metrics, data health, ack/snooze/triage và delivery state |
| Decision/outcome | `/api/proposals`, outcome dưới case: options, approval revision, evidence links, idempotency, target/observed metrics |

Mỗi contract phải mô tả cookie/CSRF, owner/workspace scope, paging/filter/sort, timestamp, enums, validation,409/retry, pending/empty/error và payload mẫu ghi rõ mô phỏng. Không để frontend tự tính KPI từ một trang dữ liệu hoặc tự tạo giả membership/notifications đã gửi.

## 10. Tổ chức giao Gemini và QC Codex

Codex chốt domain/schema/API, migration/quyền, ảnh hưởng dependency và kiểm thử tích hợp trước; Gemini triển khai UI theo brief và file ownership. Tiếp tục cơ chế **giao trọn lô6–8 task rồi QC cả lô**, không đánh giá chỉ bằng screenshot hoặc báo cáo model.

| Lô UI dự kiến | Các task giao cùng lô |
|---|---|
| UI-03 — monitor/collection | Brand scope/alias form; query preview; source capabilities; cadence/budget; run history; coverage/pending/retry; source-error states; responsive/keyboard |
| UI-04 — feedback/insight | Feedback table; filters/paging; parent/context inspector; aspect labels; human review; cluster merge/split; insight strengths/issues; analysis coverage |
| UI-05 — signal | Inbox; evidence/baseline detail; data-health state; ack/triage; snooze/cooldown; notification preferences/delivery; rule form theo quyền; mobile/dark |
| UI-06 — action/outcome/report | Proposal options; approve/reject; insight-to-case; evidence links; action/result review; before/after chart; management digest; empty/error/conflict |

Mỗi lô dùng semantic tokens hiện có, semantic HTML, focus/keyboard, light/dark,390/768/1440. Cần UI contract đã chốt và backend thật cho gate cuối. Fixture hỗ trợ triển khai nhưng phải có nhãn mô phỏng. Không sửa API/router/file của lô khác, không đọc `.env`, `.secrets` hoặc session nguồn; không commit thay Codex.

QC Codex: review diff và impact trước sửa symbol → unit/SQL/API liên quan → browser ghi/đọc database test tách biệt → fault/retry/late response/account-scope checks → ảnh/contrast/overflow/keyboard → đối chiếu SQL/log/cost → sửa cả lô → kiểm tra lại phần bị ảnh hưởng → cập nhật docs/QC → commit theo tính năng và push. Gửi thông báo ra ngoài và thao tác trả lời trên mạng xã hội chỉ nằm trong quyền đã được người dùng cấp cho từng tính năng; pilot chỉ đề xuất hành động.

## 11. Acceptance scenarios bắt buộc

1. Cùng tên hai brand: bài sai brand không làm tăng negative của brand đang theo dõi.
2. Một câu khen sản phẩm/chê nhân viên: hai aspect khác polarity; tổng không ép về một nhãn đơn.
3. Nhiều trang root/reply: dừng giữa trang, resume, cursor lặp và retry không mất/trùng bản ghi.
4. Post không comment vs comments disabled vs login wall: ba trạng thái khác nhau; chỉ trường hợp xác nhận rỗng mới báo0.
5. Nhiều query tìm cùng bài, cùng nội dung được sao chép nhiều nơi: một canonical record nhưng giữ observations và duplicate groups; không cộng thành nhiều khách hàng độc lập.
6. Xóa/sửa content hoặc đổi quyền: assessment, evidence view, vector/cache/report liên quan không tiếp tục dùng phiên bản sai quyền.
7. Nguồn mất một ngày, scope/cadence đổi, backfill đến muộn: không tạo xu hướng giả hoặc báo kinh doanh đã tốt lên.
8. Chưa đủ baseline và một phản ánh nghiêm trọng đơn lẻ: InsufficientBaseline cho trend; vẫn có task xác minh khẩn theo rule.
9. Model trả quote không tồn tại/nguồn yêu cầu model làm lệch nhiệm vụ: validator từ chối, nội dung nguồn không trở thành chỉ thị hệ thống.
10. Duplicate alert/retry delivery, proposal approve409 và case creation mất ACK: không tạo nhiều episode/email/case.
11. Người dùng đổi account hoặc membership bị thu hồi khi job chạy: không lộ dữ liệu/nội dung alert của scope cũ.
12. Hoàn thành action nhưng nguồn sau đó bị mất: outcome là chưa đủ dữ liệu, không tự tuyên bố giải pháp hiệu quả.
13. Dashboard tổng, trang chi tiết và export: cùng filter/version/as-of trả số nhất quán và drill-down được.
14. Backlog tăng hoặc hết budget model: thể hiện số chưa phân tích; không loại âm thầm khỏi denominator.

Những scenario mới chỉ được ghi pass sau khi đã thực thi. Bộ641 .NET baseline tiếp tục là regression gate; không xem số test lớn là chất lượng sentiment/forecast đã được chứng minh.

## 12. Decision log trước khi bắt đầu code

| Quyết định | Trạng thái | Người cần chốt |
|---|---|---|
| B2C Việt Nam; Facebook/TikTok/YouTube; public-only | Đã xác nhận | Người dùng |
| BrandTracker native + Gemini UI/Codex QC, commit/push theo lô | Đã xác nhận trong phiên | Người dùng |
|3 brand và bộ URL đủ quyền để POC | Đề xuất, chưa chọn brand thật | Product/người dùng |
| Public data access khả thi của Facebook/TikTok | Chưa xác minh đủ | Backend/data/operator |
| Ngân sách API/vendor, volume/ngày và retention | Chưa xác định | Người dùng/product |
| Cadence/latency, severity và người trực nhận cảnh báo | Đề xuất, cần hiệu chỉnh pilot | Brand manager/analyst |
| Capacity và lịch8–12 tuần | Ước lượng có điều kiện | Chủ dự án |
| Nhiều khách trên cùng deployment hoặc single-org | Khuyến nghị single-org trước tenant gate | Chủ dự án |
| Quyền/tài khoản/region AWS và production rollout | Chưa cấp/chưa triển khai | Chủ dự án/operator |

Đầu việc triển khai tiếp theo là DATA-01..05; đầu ra review được là scope pilot, ma trận truy cập và manifest kiểm thử. Công việc xây dựng độc lập tiếp sau là COL-01/02 cùng reference connector YouTube sau khi đường truy cập được xác nhận. Không nhảy sang cảnh báo tự động hoặc vẽ dashboard số liệu trước các gate dữ liệu.

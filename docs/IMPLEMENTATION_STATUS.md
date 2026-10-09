# Implementation status

Cập nhật 09/10/2026. Website ASP.NET Core 10 + Blazor; PostgreSQL + EF Core/queue; AWS ECS/ECR/RDS.

## Đã triển khai

- Nền PR #42 đã merge main. Backlog 38 issues có ownership/dependencies; leader giữ business/crawl/AI quality/release.
- Contracts/schema/fixtures, Reddit public JSON + Arctic Shift adapters, deterministic metric calculator.
- #46: phương thức public `.json` theo easy-reddit-downloader được ghi rõ trên website/docs; HTTP client tắt cookies/default credentials,
  từ chối auth headers cấu hình nhầm. Không cần Reddit OAuth; operator key chỉ bảo vệ website.
- PostgreSQL queue/migrations với idempotency, SKIP LOCKED, lease fencing và receipt transaction.
- Issue #44 / [PR #45](https://github.com/AwsStartup/brand-tracker/pull/45): nhập permalink Reddit qua operator website,
  enqueue atomic, lấy post/comment/reply + morechildren, persist tenant/brand/run documents và checkpoint.
- Worker URL handler có heartbeat, retry giới hạn/RetryAfter, source lock giữa replica, cancellation/restart recovery.
- Operator cookie/CSRF/rate limiting, workspace scope tại server, trang lịch sử/dữ liệu và JSON read API.
  Đây là operator workspace cấu hình server, chưa phải user membership/roles sản phẩm.
- AWS templates/container/OIDC delivery và shared DataProtection; trusted-proxy network cho HTTPS qua ALB.
  Chưa provision/deploy AWS; collection AWS tắt mặc định đến khi có operator config/secret.

## Validation

- Local SDK 10.0.401, #46: locked restore, Release build 0 warnings/errors, **63 tests pass** (48 unit + 15 PostgreSQL), không skip.
  Thêm kiểm tra auth headers bị chặn trước network và 401/403 không retry/fallback; thread/morechildren gửi GET public JSON không auth.
- PostgreSQL 17.11 cài cô lập trong .tools, bind 127.0.0.1:55432. Credentials/data ignored, không sửa DB hệ thống.
- Repository/schema/actionlint/cfn-lint và web smoke pass; [CI #45 tại code 544f163](https://github.com/AwsStartup/brand-tracker/actions/runs/37896727248) pass 4/4 jobs, gồm container migration và operator HTTP smoke.
- Operator HTTP smoke: login/cookie, CSRF, URL allowlist, reject client tenant, submit/replay/read/logout pass.
- Browser desktop/mobile: nhập URL thật, job xử lý và hiển thị lỗi nguồn, không overflow.
- URL người dùng gửi, post `1wzv6fv`: Reddit trả **HTTP 403**, run lưu **blocked / AccessDenied**, **0 documents / NoData**.
  Kiểm chứng luồng lỗi live, chưa chứng minh crawl live thành công; connector chưa Ready.
- PostgreSQL tests dùng synthetic responses với origin Synthetic: post/comment/reply lưu đủ, checkpoint/replay/rollback/fencing,
  retry delay, cancellation và recovery pass. Không dùng synthetic để tuyên bố coverage/accuracy sản phẩm.

## Còn thiếu

Target/annotation persistence đầy đủ (#6), membership/roles (#7), classifier/AI evaluation (#17/#23/#41),
persisted metrics (#39), analytics/review/report end-to-end. Generic dispatcher/fairness (#37),
search/archive checkpoint (#38), deletion propagation/security (#25), live source success/access verification (#5/#27).
Root dashboard còn synthetic; /health/ready vẫn 503. Không tự đóng parent chỉ vì có handler URL.

## Bàn giao

- [Chạy URL collection](reddit-url-collection.md): local config, operator key, DB/worker, source errors và AWS requirements.
- SE giữ #6/#7/#8/#20; mở rộng migration mới, không tạo trùng reddit_runs/reddit_documents.
- AI giữ labels/model/evaluation; leader tích hợp #41 sau đủ contracts.
- Cả SE/AI assignable nhưng quyền read-only; #3 cần leader cấp quyền làm việc.
- AWS account/region/network/domain/budget và operator secret chưa có; #40 blocked, chưa deploy.
- [Commit/task map nền](planning/huyplay-next.md); PR #45 chờ review; #46 dùng nhánh feat/46-reddit-no-oauth dựa trên PR #45.

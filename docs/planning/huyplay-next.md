# Task và commit của huyplay

Nhánh `feat/4-huyplay-task-commits` thay thế PR #35 bằng lịch sử theo từng issue.
Nhánh cũ `feat/4-reddit-contracts-adapters` giữ nguyên; không force push hoặc đổi main.
Code ứng dụng, dependencies, fixtures và AWS artifacts giữ nguyên so với e914d16.
Các commit dưới đây là phần nền đã triển khai; issue chỉ đóng sau khi đủ acceptance và review.

## Commit review

| Issue | Commit | Phạm vi |
|---|---|---|
| [#4](https://github.com/AwsStartup/brand-tracker/issues/4) | [e4c4983](https://github.com/AwsStartup/brand-tracker/commit/e4c49838f9e9e1751ebfea340c724902e6553ee9) | define ingestion and classifier boundaries (#4) |
| [#5](https://github.com/AwsStartup/brand-tracker/issues/5) | [6fb8570](https://github.com/AwsStartup/brand-tracker/commit/6fb8570ab2192d595331a838ae5b91838c847055) | audit reference repositories and Reddit access (#5) |
| [#12](https://github.com/AwsStartup/brand-tracker/issues/12) | [6303632](https://github.com/AwsStartup/brand-tracker/commit/63036328ca81612c0ffad9be5ad32a7c2fc44894) | implement PostgreSQL leases and EF migrations (#12) |
| [#19](https://github.com/AwsStartup/brand-tracker/issues/19) | [ff5d6dd](https://github.com/AwsStartup/brand-tracker/commit/ff5d6dde46c607820ed38ab94723187703f17a97) | calculate target sentiment with explicit denominators (#19) |
| [#13](https://github.com/AwsStartup/brand-tracker/issues/13) | [523803a](https://github.com/AwsStartup/brand-tracker/commit/523803ab70dfbeaf70e291e8d426f65b327b0de4) | add bounded public JSON and archive adapters (#13) |
| [#36](https://github.com/AwsStartup/brand-tracker/issues/36) | [251b20d](https://github.com/AwsStartup/brand-tracker/commit/251b20d863acc70db69ad1460204b88cd0525d67) | deliver ASP.NET Blazor foundation for SE handoff (#36) |
| [#26](https://github.com/AwsStartup/brand-tracker/issues/26) | [38fb2f2](https://github.com/AwsStartup/brand-tracker/commit/38fb2f27f7ac65c714cede953b6285a52d7ee509) | prepare ECS RDS deployment and container migration CI (#26) |

## Thứ tự triển khai tiếp

1. Review nền #4/#5/#12/#13/#19/#26 và #36; leader giải quyết quyền write ở #3. SE và AI hiện assignable nhưng đều read-only.
2. SE bắt đầu #6 persistence → #7 tenant/auth → #8 target/query; AI bắt đầu #9 annotation guide + #10 golden data, rồi #16/#17. Có thể phát triển theo contracts/fixture trong khi leader hoàn thiện nguồn.
3. Leader thiết kế #37 dispatcher/heartbeat đồng thời review #6; commit business writes cần schema thật. Bổ sung #38 checkpoint sau #13/#6, không tuyên bố Ready trước #27.
4. Leader tích hợp #41 classifier pipeline sau #37/#15/#17, phối hợp AI #23 evaluation và chốt quality gate #18. Member AI giữ model/labels/evaluation.
5. Leader làm #39 persisted snapshots sau #6/#37/#41. SE tiếp tục dashboard nghiệp vụ #20, review #21; leader #22 report và #25 security/deletion.
6. #40 AWS staging đang blocked vì thiếu account/region/network/domain/budget; templates và container tests đã có. Chỉ chạy deployment sau khi đích và budget được chọn. Pilot vẫn phụ thuộc #24/#25/#26/#27/#28.
7. Leader duy trì #2 business discovery: chọn ICP, cost hypotheses, pilot success criteria; chưa có nghiên cứu thực tế thì ghi giả thuyết, không tự đưa KPI hoặc giá bán thành dữ kiện.

## Các task con

| Task | Parent | Deliverable chính |
|---|---|---|
| #36 | #20 (bàn giao) | Nền Blazor SSR/synthetic/form do leader làm; dashboard nghiệp vụ vẫn của SE |
| #37 | #12 | Dispatcher, heartbeat, transaction/idempotency, crash/replay |
| #38 | #14 | Checkpoint lưu PostgreSQL, resume bounded collection, truthful partial coverage |
| #39 | #19 | Immutable snapshots, revision/recompute, tenant isolation |
| #40 | #26 | AWS staging bootstrap, app DB role, rollout/restore drill |
| #41 | #18 (tích hợp) | Classifier worker wiring, validate version/evidence, review fallback |
| #46 | #44/#13 | Cố định public JSON không OAuth theo easy-reddit-downloader; anonymous HTTP, tests và hướng dẫn |

Task ID BT-031..BT-036 khác GitHub issue number #36..#41; xem github-map.json.
Dependency trong backlog là điều kiện hoàn tất deliverable, không cấm thiết kế/test contract trước.
Parent giữ mở khi còn acceptance ngoài task con. Không gán phần việc AI/SE còn lại sang leader.

## Quy ước commit/PR

Commit: `feat(queue): renew worker lease with fencing (#37)`; mỗi commit chỉ một task và có tests/docs liên quan.
Nhánh mới theo issue: `feat/37-worker-dispatcher`, `feat/38-reddit-checkpoint`, `feat/41-classifier-pipeline`.
Mỗi task tiếp theo mở PR riêng, ghi phạm vi/phụ thuộc/lệnh test/kết quả/giới hạn; không dùng `Closes` cho phần việc còn thiếu.
PR nền hiện là ngoại lệ bàn giao nhiều commit theo yêu cầu, không phải mẫu để gộp các task tiếp theo.
Repo đang chỉ cho squash merge: nếu giữ nguyên cấu hình, commit chi tiết vẫn tra trong PR/nhánh,
còn main nhận một commit. Không tự đổi merge policy; các task mới dùng PR riêng để main có một commit mỗi task.

## Kiểm tra

Code tree được đối chiếu e914d16. Kiểm tra từng commit riêng trong worktree: locked restore, Release build và unit tests.
PostgreSQL integration/container/migration được chạy ở CI của PR thay thế. Không suy ra AWS đã deploy từ CI.

PR nền hiện tại: [#42](https://github.com/AwsStartup/brand-tracker/pull/42), thay thế #35.

# Backlog Reddit MVP

37 tasks, gồm 6 task con cho phần nền và triển khai tiếp của leader. Acceptance của parent vẫn giữ đến nghiệm thu toàn bộ.

| Issue | Owner | Milestone | Phụ thuộc |
|---|---|---|---|
| [BT-001: Khởi tạo repository, quy tắc nhóm và CI/CD](https://github.com/AwsStartup/brand-tracker/issues/1) | @huyplay | foundation |  |
| [BT-002: Chốt ICP, bài toán khách hàng và business model pilot](https://github.com/AwsStartup/brand-tracker/issues/2) | @huyplay | foundation |  |
| [BT-003: Quyền GitHub, review enforcement và quản trị release](https://github.com/AwsStartup/brand-tracker/issues/3) | @huyplay | foundation | #1 |
| [BT-004: Kiến trúc, data contracts và extension boundary](https://github.com/AwsStartup/brand-tracker/issues/4) | @huyplay | foundation | #1 |
| [BT-005: Audit repo mẫu Reddit không OAuth và cách truy cập](https://github.com/AwsStartup/brand-tracker/issues/5) | @huyplay | reddit |  |
| [BT-006: Database PostgreSQL, EF Core và migrations nền tảng](https://github.com/AwsStartup/brand-tracker/issues/6) | @khanhvuong2005 | core | #4 |
| [BT-007: Tenant, membership và roles Owner/Analyst/Viewer](https://github.com/AwsStartup/brand-tracker/issues/7) | @khanhvuong2005 | core | #6 |
| [BT-008: Target Company/PublicFigure và query versioning](https://github.com/AwsStartup/brand-tracker/issues/8) | @khanhvuong2005 | core | #6, #7 |
| [BT-009: Annotation guide cho sentiment đúng đối tượng](https://github.com/AwsStartup/brand-tracker/issues/9) | @hoangnhhse183877 | core | #4 |
| [BT-010: Synthetic fixtures và golden labels độc lập](https://github.com/AwsStartup/brand-tracker/issues/10) | @hoangnhhse183877 | core | #9 |
| [BT-011: Import JSON, canonical dedup và provenance](https://github.com/AwsStartup/brand-tracker/issues/11) | @khanhvuong2005 | core | #6, #8, #10 |
| [BT-012: Durable jobs, lease fencing và recovery](https://github.com/AwsStartup/brand-tracker/issues/12) | @huyplay | core | #6 |
| [BT-013: Tích hợp crawler repo mẫu qua Reddit adapter](https://github.com/AwsStartup/brand-tracker/issues/13) | @huyplay | reddit | #4, #5, #12 |
| [BT-014: Crawl limits, pagination, partial failure và checkpoint](https://github.com/AwsStartup/brand-tracker/issues/14) | @huyplay | reddit | #13 |
| [BT-015: Normalize và thread context phục vụ AI](https://github.com/AwsStartup/brand-tracker/issues/15) | @khanhvuong2005 | core | #11 |
| [BT-016: Target relevance và disambiguation baseline](https://github.com/AwsStartup/brand-tracker/issues/16) | @hoangnhhse183877 | core | #9, #10, #15 |
| [BT-017: Sentiment baseline và classifier adapter](https://github.com/AwsStartup/brand-tracker/issues/17) | @hoangnhhse183877 | core | #16 |
| [BT-018: AI strategy, model review và quality gate](https://github.com/AwsStartup/brand-tracker/issues/18) | @huyplay | quality | #17 |
| [BT-019: Metric snapshots và công thức khen/chê](https://github.com/AwsStartup/brand-tracker/issues/19) | @huyplay | core | #17, #12 |
| [BT-020: Dashboard Việt, collection status và evidence viewer](https://github.com/AwsStartup/brand-tracker/issues/20) | @khanhvuong2005 | core | #8, #19 |
| [BT-021: Human review, audit và re-analysis revisions](https://github.com/AwsStartup/brand-tracker/issues/21) | @khanhvuong2005 | core | #20 |
| [BT-022: Template report và export có dẫn chứng](https://github.com/AwsStartup/brand-tracker/issues/22) | @huyplay | core | #19, #20 |
| [BT-023: Evaluation report và error analysis AI](https://github.com/AwsStartup/brand-tracker/issues/23) | @hoangnhhse183877 | quality | #17, #21 |
| [BT-024: E2E + integration trên PostgreSQL thật](https://github.com/AwsStartup/brand-tracker/issues/24) | @khanhvuong2005 | quality | #20, #21, #22 |
| [BT-025: Bảo mật tenant, crawler secrets và deletion policy](https://github.com/AwsStartup/brand-tracker/issues/25) | @huyplay | quality | #7, #13, #22 |
| [BT-026: Observability, backup/restore và deployment runbook](https://github.com/AwsStartup/brand-tracker/issues/26) | @huyplay | quality | #12, #24, #25 |
| [BT-027: Live smoke Reddit và nghiệm thu crawler mẫu](https://github.com/AwsStartup/brand-tracker/issues/27) | @huyplay | reddit | #14, #19, #25 |
| [BT-028: Pilot, unit economics và quyết định mở rộng](https://github.com/AwsStartup/brand-tracker/issues/28) | @huyplay | quality | #2, #18, #23, #24, #26, #27 |
| [BT-029: Roadmap connector đa mạng xã hội và metrics nâng cao](https://github.com/AwsStartup/brand-tracker/issues/29) | @huyplay | later | #28 |
| [BT-030: LLM summary có evidence validation và fallback](https://github.com/AwsStartup/brand-tracker/issues/30) | @hoangnhhse183877 | later | #18, #22, #28 |
| [BT-031: Nền website ASP.NET Core/Blazor và bàn giao UI cho SE](https://github.com/AwsStartup/brand-tracker/issues/36) | @huyplay | core | #4, #19 |
| [BT-032: Worker dispatcher, heartbeat và xử lý job idempotent](https://github.com/AwsStartup/brand-tracker/issues/37) | @huyplay | core | #4, #6 |
| [BT-033: Checkpoint Reddit và tiếp tục collection có giới hạn](https://github.com/AwsStartup/brand-tracker/issues/38) | @huyplay | reddit | #13, #6 |
| [BT-034: Persist metric snapshot và re-analysis revisions](https://github.com/AwsStartup/brand-tracker/issues/39) | @huyplay | core | #6, #37, #41 |
| [BT-035: AWS staging bootstrap, least privilege và restore drill](https://github.com/AwsStartup/brand-tracker/issues/40) | @huyplay | quality | #36, #3 |
| [BT-036: Tích hợp classifier vào worker và gate version/output](https://github.com/AwsStartup/brand-tracker/issues/41) | @huyplay | core | #37, #15, #17 |
| [BT-037: Nhập URL Reddit, thu thập thread và lưu PostgreSQL](https://github.com/AwsStartup/brand-tracker/issues/44) | @huyplay | reddit | #4, #13 |
| [BT-038: Cố định crawler Reddit public JSON không OAuth](https://github.com/AwsStartup/brand-tracker/issues/46) | @huyplay | reddit | #44 |

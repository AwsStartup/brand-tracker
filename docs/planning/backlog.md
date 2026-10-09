# Backlog Reddit MVP

Nguồn: `backlog.json`. Đồng bộ bằng `python scripts/sync_backlog.py` với gh đã login.
Không có deadline giả định. Dependency quyết định thứ tự; milestone không phải tuần cố định.
Task leader nặng hơn theo yêu cầu; AI task chưa assign được vẫn giữ intended owner trong body.

| Issue | Owner | Milestone | Phụ thuộc |
|---|---|---|---|
| [BT-001: Khởi tạo repository, quy tắc nhóm và CI/CD](https://github.com/AwsStartup/brand-tracker/issues/1) | @huyplay | foundation | — |
| [BT-002: Chốt ICP, bài toán khách hàng và business model pilot](https://github.com/AwsStartup/brand-tracker/issues/2) | @huyplay | foundation | — |
| [BT-003: Quyền GitHub, review enforcement và quản trị release](https://github.com/AwsStartup/brand-tracker/issues/3) | @huyplay | foundation | BT-001 |
| [BT-004: Kiến trúc, data contracts và extension boundary](https://github.com/AwsStartup/brand-tracker/issues/4) | @huyplay | foundation | BT-001 |
| [BT-005: Audit repo mẫu Reddit không OAuth và cách truy cập](https://github.com/AwsStartup/brand-tracker/issues/5) | @huyplay | reddit | — |
| [BT-006: Database PostgreSQL, EF Core và migrations nền tảng](https://github.com/AwsStartup/brand-tracker/issues/6) | @khanhvuong2005 | core | BT-004 |
| [BT-007: Tenant, membership và roles Owner/Analyst/Viewer](https://github.com/AwsStartup/brand-tracker/issues/7) | @khanhvuong2005 | core | BT-006 |
| [BT-008: Target Company/PublicFigure và query versioning](https://github.com/AwsStartup/brand-tracker/issues/8) | @khanhvuong2005 | core | BT-006, BT-007 |
| [BT-009: Annotation guide cho sentiment đúng đối tượng](https://github.com/AwsStartup/brand-tracker/issues/9) | @hoangnhhse183877 | core | BT-004 |
| [BT-010: Synthetic fixtures và golden labels độc lập](https://github.com/AwsStartup/brand-tracker/issues/10) | @hoangnhhse183877 | core | BT-009 |
| [BT-011: Import JSON, canonical dedup và provenance](https://github.com/AwsStartup/brand-tracker/issues/11) | @khanhvuong2005 | core | BT-006, BT-008, BT-010 |
| [BT-012: Durable jobs, lease fencing và recovery](https://github.com/AwsStartup/brand-tracker/issues/12) | @huyplay | core | BT-006 |
| [BT-013: Tích hợp crawler repo mẫu qua Reddit adapter](https://github.com/AwsStartup/brand-tracker/issues/13) | @huyplay | reddit | BT-004, BT-005, BT-012 |
| [BT-014: Crawl limits, pagination, partial failure và checkpoint](https://github.com/AwsStartup/brand-tracker/issues/14) | @huyplay | reddit | BT-013 |
| [BT-015: Normalize và thread context phục vụ AI](https://github.com/AwsStartup/brand-tracker/issues/15) | @khanhvuong2005 | core | BT-011 |
| [BT-016: Target relevance và disambiguation baseline](https://github.com/AwsStartup/brand-tracker/issues/16) | @hoangnhhse183877 | core | BT-009, BT-010, BT-015 |
| [BT-017: Sentiment baseline và classifier adapter](https://github.com/AwsStartup/brand-tracker/issues/17) | @hoangnhhse183877 | core | BT-016 |
| [BT-018: AI strategy, model review và quality gate](https://github.com/AwsStartup/brand-tracker/issues/18) | @huyplay | quality | BT-017 |
| [BT-019: Metric snapshots và công thức khen/chê](https://github.com/AwsStartup/brand-tracker/issues/19) | @huyplay | core | BT-017, BT-012 |
| [BT-020: Dashboard Việt, collection status và evidence viewer](https://github.com/AwsStartup/brand-tracker/issues/20) | @khanhvuong2005 | core | BT-008, BT-019 |
| [BT-021: Human review, audit và re-analysis revisions](https://github.com/AwsStartup/brand-tracker/issues/21) | @khanhvuong2005 | core | BT-020 |
| [BT-022: Template report và export có dẫn chứng](https://github.com/AwsStartup/brand-tracker/issues/22) | @huyplay | core | BT-019, BT-020 |
| [BT-023: Evaluation report và error analysis AI](https://github.com/AwsStartup/brand-tracker/issues/23) | @hoangnhhse183877 | quality | BT-017, BT-021 |
| [BT-024: E2E + integration trên PostgreSQL thật](https://github.com/AwsStartup/brand-tracker/issues/24) | @khanhvuong2005 | quality | BT-020, BT-021, BT-022 |
| [BT-025: Bảo mật tenant, crawler secrets và deletion policy](https://github.com/AwsStartup/brand-tracker/issues/25) | @huyplay | quality | BT-007, BT-013, BT-022 |
| [BT-026: Observability, backup/restore và deployment runbook](https://github.com/AwsStartup/brand-tracker/issues/26) | @huyplay | quality | BT-012, BT-024, BT-025 |
| [BT-027: Live smoke Reddit và nghiệm thu crawler mẫu](https://github.com/AwsStartup/brand-tracker/issues/27) | @huyplay | reddit | BT-014, BT-019, BT-025 |
| [BT-028: Pilot, unit economics và quyết định mở rộng](https://github.com/AwsStartup/brand-tracker/issues/28) | @huyplay | quality | BT-002, BT-018, BT-023, BT-024, BT-026, BT-027 |
| [BT-029: Roadmap connector đa mạng xã hội và metrics nâng cao](https://github.com/AwsStartup/brand-tracker/issues/29) | @huyplay | later | BT-028 |
| [BT-030: LLM summary có evidence validation và fallback](https://github.com/AwsStartup/brand-tracker/issues/30) | @hoangnhhse183877 | later | BT-018, BT-022, BT-028 |

# Nhóm 3 người và quyền quyết định

| Người | Vai trò | Trách nhiệm chính |
|---|---|---|
| @huyplay | Leader, Software Engineering + AI, project owner | Business model, scope, kiến trúc, crawler Reddit, contracts, AI strategy/quality gate, security, CI/CD, release, pilot |
| @khanhvuong2005 | Software Engineering | Database, API, UI, import, run status, integration tests, xử lý các task engineering đã giao |
| @hoangnhhse183877 | AI specialist | Annotation guide, fixture/golden dataset, target relevance, classifier, evaluation, đề xuất cải tiến |

Leader nhận nhiều task và phần quyết định khó hơn: vừa trực tiếp làm crawl/architecture/business,
vừa review phần AI và sản phẩm. Member chịu trách nhiệm deliverable của task, không chỉ hỗ trợ chung.
Huyplay phê duyệt acceptance và đổi scope; không bắt leader viết thay toàn bộ phần member.

## Review và quyền

- SE review code của leader khi liên quan engineering; AI review thay đổi classifier/metrics của leader.
- Leader review thay đổi của hai member; AI+SE cùng xem boundary ingestion → annotation.
- Mỗi PR có ít nhất một người khác tác giả review. Leader là release owner, không tự duyệt PR của mình.
- CODEOWNERS hiện dùng @huyplay vì đây là tài khoản đã xác minh có quyền write/admin.
- Kiểm tra lại 09/10/2026: cả @khanhvuong2005 và @hoangnhhse183877 đã assignable nhưng quyền vẫn read-only. Đã gán issue đúng owner; leader cấp write ở #3. Chưa tự thay quyền hoặc CODEOWNERS.
- GitHub trả 403 cho branch protection trên gói private hiện tại. Review rule là quy ước,
  chưa phải enforcement. Không tuyên bố main đã protected.

## Nhịp làm việc

Planning đầu tuần: chốt 1 mục tiêu demo, dependency và 1–2 issue đang làm/người.
Daily async trong issue: kết quả, bước tiếp theo, blocker. Không cần họp dài hàng ngày.
Demo cuối tuần: chạy luồng thật với fixture/live badge; lưu link CI và hạn chế.
Retrospective: một hành động cải tiến có owner. Không ấn định deadline khi chưa estimate crawler mẫu.

## Trình tự bắt đầu

Leader: scope/business → source audit + kiến trúc → crawler integration + queue → AI/release gates.
SE: DB/API contracts → import/storage → dashboard/evidence → integration/E2E.
AI: annotation guide → synthetic/golden dataset → classifier → evaluation → failure analysis.
Critical path: source audit → crawler → ingestion → target classification → metrics → dashboard → pilot.
Fixture cho phép SE và AI bắt đầu ngay khi leader chưa tích hợp crawler.

Nền implement và hướng dẫn nhánh/lệnh: [member-start.md](member-start.md), [contracts.md](contracts.md).
Giữ PostgreSQL + EF Core/queue PostgreSQL; website C# ASP.NET Core + Blazor; deploy target AWS ECS/RDS.

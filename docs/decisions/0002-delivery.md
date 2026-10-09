# ADR 0002: GitHub Issues + Actions cho nhóm nhỏ

Ngày: 09/10/2026. Trạng thái: accepted; enforcement limitations được công khai.

Decision: Issues là backlog, milestone là giai đoạn, label là owner-area/priority/status.
Actions thực thi repo checks, .NET build/smoke, container smoke và đồng bộ trạng thái issue.
CD hiện là manual delivery tới GHCR, không phải production deployment.
Publish chỉ từ main, chạy lại CI trước, gắn tag commit SHA, không dùng floating latest.

Token workflow mặc định read-only; quyền write chỉ ở job cần labels/packages.
Action refs pin SHA; Dependabot cập nhật. Không dùng pull_request_target để checkout code PR.

Hạn chế: GitHub branch protection trả 403 với gói private hiện tại. Không đổi repo thành public,
không mua gói. Leader áp dụng review process; task riêng theo dõi enforcement.
GitHub Project board chưa tạo vì chưa có project scope; Issues + milestones đủ để bắt đầu.
Không gọi backlog là đã đưa vào Project hoặc Actions là một Kanban board.

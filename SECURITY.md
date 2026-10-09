# Bảo mật

Không đăng credentials hoặc dữ liệu nhạy cảm vào public issue. Báo riêng cho project owner bằng
kênh nội bộ nhóm đã thống nhất; repository này không tự gửi thông báo ra ngoài.

- Secrets trong local environment, user-secrets hoặc GitHub environment secrets.
- Không lưu cookie/session của crawler trong repository, fixture, log hoặc CI artifact.
- Mọi API/job/evidence/export có tenant scope và authorization tại server.
- Render nội dung nguồn như text; outbound URL allowlist, giới hạn upload/depth/record count.
- AI chỉ xử lý nội dung đã được phép; không cho model tools hay quyền sửa dữ liệu gốc.
- Incident: dừng connector/binding bị ảnh hưởng, thu hồi secret nếu lộ, xác định scope,
  khôi phục và ghi postmortem đã loại bỏ dữ liệu nhạy cảm.
- Retention/deletion phải lan sang evidence/reports/cache; quyền truy cập public không có nghĩa giữ mãi.

Chưa đánh giá production readiness. Đã có migrations cho queue/key store; chưa có login, tenant authorization
hoặc source ingestion qua API. Website chỉ synthetic preview/validation; AWS ALB template yêu cầu CIDR giới hạn.

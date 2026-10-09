# Runbook development và delivery

## Fresh checkout

Cài .NET SDK trong global.json; Python 3.10+; Docker Compose v2 nếu chạy containers.
Chạy locked restore, build, repository check và host smoke trong README.
Không cần Reddit/LLM key để kiểm tra scaffold.
SDK update phải sửa global.json và Dockerfile cùng PR; action/package updates có lock và review.

## Troubleshooting

- SDK not found: cài đúng 10.0.401 hoặc chọn SDK cô lập trong README; không đổi global.json để né pin.
- `dotnet --info` lỗi workload trên máy Windows cũ: thử SDK cô lập; build là phép kiểm tra riêng.
- Port 5432/8080 bận: sửa host binding local, không đổi container port tùy tiện.
- Missing POSTGRES_PASSWORD: copy `.env.example`, đặt local password; không commit `.env`.
- Ready trả 503: domain MVP chưa nối; /health/serving kiểm tra Web và DB key store nếu được cấu hình.
- Actions đỏ: đọc job lỗi và lệnh tái hiện; không bypass gate hoặc tắt test để xanh.
- Crawl không có dữ liệu: adapter có nhưng chưa live-verified; đọc source status/caps/stop reason,
  không mặc định là không ai đề cập target.

## Data và recovery

Compose volume giữ DB qua restart/down. Có migrations jobs/key store, chưa có backup/restore drill.
Task #26 cần pg_dump/restore trên DB test, đo recovery và quản lý retention backup.
Không sử dụng down --volumes trên database cần giữ. CI dùng volume tạm và xóa sau mỗi run.

## Release checklist tương lai

- CI + business integration/E2E pass, leader và reviewer nghiệm thu issue.
- Snapshot/config/model/source status đúng; migration backup và compatibility đã kiểm tra.
- Publish image theo SHA/digest; deploy staging, smoke; production chỉ sau quyết định release.
- Khi lỗi, rollback image compatible; nếu schema không compatible dùng forward fix/restore theo drill.
- Ghi version, measurements và incident limitations trong status; không gửi báo cáo ra ngoài tự động.

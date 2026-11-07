# Infrastructure BrandTracker

`docker/Dockerfile` build backend .NET và đóng gói `frontend/public`. Root `compose.yaml` là cấu hình stack cơ sở; `docker/compose.local.yaml` bổ sung môi trường phát triển Mac: SQL ở loopback 14333, tài khoản local và volume Data Protection.

```bash
./scripts/dev.sh up
./scripts/dev.sh status
./scripts/dev.sh down
```

Các lệnh chạy từ root repo. `down` giữ volume SQL và trạng thái ứng dụng. Không dùng `down -v` nếu cần giữ dữ liệu.

Xem [hướng dẫn Mac và SQL](../docs/operations/local-macos.vi.md).

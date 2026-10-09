# Quy tắc đóng góp

Đọc [scope](docs/mvp-scope.md), [team](docs/team.md), [architecture](docs/architecture.md).

1. Chọn issue có owner, dependency rõ và acceptance có thể kiểm chứng.
2. Nhánh `feat/<issue>-description`, `fix/<issue>-description`, `docs/<issue>-description`.
3. Giữ PR vừa một mục đích; title theo `feat:`, `fix:`, `docs:`, `test:`, `chore:`.
4. Dùng PR template; ghi `Closes #N` chỉ khi hoàn thành toàn bộ acceptance.
5. Chạy lệnh trong README; attach kết quả tests/demo và ghi phần chưa kiểm tra.
6. Người khác review, leader chốt scope/release; squash merge và xóa branch sau merge.

Không merge khi CI đỏ hoặc thiếu test business invariant bị thay đổi. Không ép rebase/force push main.
Migration phải có kế hoạch compatibility/recovery; thay schema/contract phải version và cập nhật fixture.
Bug gồm repro, expected/actual, impact, version; không đính secrets hoặc raw PII.
Task bị chặn: label `status:blocked`, ghi blocker và điều kiện mở khóa; không đóng như đã xong.

Definition of Ready: mục tiêu, owner, input/output, dependency, acceptance, test plan, rủi ro.
Definition of Done: code chạy; test phù hợp pass; review; docs/status đúng; không còn TODO chặn acceptance.
CI xanh chỉ chứng minh checks đang có, không chứng minh toàn MVP hoàn tất.

Lần khởi tạo repo được đưa lên main để kích hoạt workflows; sau đó áp dụng PR process.
Branch protection chưa khả dụng trên gói hiện tại, xem [CI/CD](docs/cicd.md).

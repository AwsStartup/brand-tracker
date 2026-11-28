# Phiếu giao việc cho Gemini Carbon 4 · BrandTracker · 27/11/2026

Model đã gọi là `gemini-4-carbon-high` trong Antigravity. PKG-01 trả review bằng văn bản về đường dẫn POSIX và hai test đề xuất; model xác nhận đã chạy 0 test. Chủ trì đã tự dựng bundle và đối chiếu hash. Hai lệnh giao DEP-02/QA-02 trực tiếp trong thư mục QA được sandbox trả denied_actions cho Bash. Lượt yêu cầu xuất mã bằng văn bản hết thời gian, không có diff để duyệt. Chủ trì đã hoàn thành test regression hai zero-count service (7/7 rollout) và test layout âm/dương (42/42 Node). Kiểm thử Docker trên Linux vẫn mở. Bên dưới là các prompt để chuyển tiếp; khi nhận diff phải QC trên cùng SHA. [Receipt DEP-02](../../artifacts/audit-20261127/gemini-DEP-02/result.json) · [Receipt QA-02](../../artifacts/audit-20261127/gemini-QA-02/result.json)

Dán phần hướng dẫn chung và một phiếu mỗi lượt. Đầu vào là checkout feat/commercial-v1 với diff audit 27/11 và báo cáo cùng ngày. Không giao khóa thật cho model.

```text
Bạn là kỹ sư BrandTracker trên Antigravity. Đọc AGENTS.md và bốn tài liệu scope/architecture/CRM ở đầu file. Kiểm tra git status, báo HEAD và diff đầu vào. Trước khi sửa, đọc các caller và luồng liên quan trong mã nguồn. Báo các thay đổi có phạm vi rộng. Chỉ sửa phạm vi phiếu. Giữ hợp đồng TopProblem.*, SQL migration, Data Protection, receipt và quyền CRM riêng theo BusinessUser. Dùng database tạm hoặc fixture do test tạo. Production, dữ liệu thật và chi phí provider thật nằm ngoài quyền thực hiện phiếu. Công việc có ngoại lực phải ghi BLOCKED kèm điều còn thiếu. Trả patch, file:dòng, lệnh + exit code, số pass/fail/skip, bằng chứng trước/sau và phần chưa chạy. Không tự commit hay deploy. Nếu test không đạt, sửa lại và chạy lại trên cùng SHA. Đừng đánh dấu PASS với công việc mới chỉ review.
```

**DEP-02 · sau DEP-01**
```text
Kiểm tra scripts/ecs_rollout.py và scripts/tests/test_ecs_rollout.py. Bổ sung test tự động rằng một trong hai service có desiredCount=runningCount=0 thì không đăng ký revision, chạy migration hay update. Kiểm thử cả web lẫn worker bằng fake ECS, không sử dụng AWS. Chạy tất cả unittest rollout và gửi diff/test log. Nghiệm thu khi cả hai tình huống fail closed và sáu case cũ vẫn xanh.
```

**QA-02 · sau PKG-01**
```text
Kiểm tra infra/docker/Dockerfile.web và frontend/admin/build.mjs. Viết/chạy test chứng minh builder ghi vào cây được COPY sang stage .NET; thay WORKDIR thành /admin trong fixture phải làm test phát hiện stale bundle. Trên máy Linux có Docker, build hai image từ commit: thêm sentinel duy nhất trong bản sao nguồn Admin, để tracked bundle cũ, xác minh runtime web chứa sentinel và giấy phép. Gửi digest, log và test âm/dương; không push image.
```

**SRC-01 · sau CR-01–04**
```text
Trong ManagedApiCrawl.cs và tests provider, thực hiện continuation cho Reddit OAuth managed khi gặp morechildren/subtree. Tái sử dụng parser/frontier hợp lệ, giữ cursor legacy, parent/canonical ID, version và provider pin. Dùng fixture OAuth và quota SQL tạm. Kiểm thử 1 request/lượt, cache nóng/lạnh, duplicate, nested, deletion, token lặp, 429 theo ngày/delta và resume sau restart. Đối chiếu requests thực, budget SQL, số ID cuối và Complete chỉ khi frontier hết. Xuất TRX đỏ/xanh và bảng requests/IDs. Phạm vi không bao gồm gọi tài khoản Reddit thật.
```

**OPS-01 · sau khi có hai worker tạm**
```text
Theo Program.cs và EncryptedSessionVault.cs, dựng web và hai worker với SQL tạm và session directory riêng. Import một phiên fixture, freeze/delete ở web; đo revision và khả năng sử dụng file ở mỗi worker, cả sau restart. Thiết kế invalidation cho file do vault quản lý, giữ semantics phiên local CLI khi vault chưa từng quản lý. Chạy race import/freeze và auth ownership. Nghiệm thu khi cả hai worker áp dụng đúng revision trong SLA đã chốt; trả log đã bỏ cookie, bảng thời gian, diff và test. Không dùng trình duyệt đã đăng nhập của người dùng.
```

**DATA-01 · sau khi có local object store**
```text
Soát ArtifactStorage.cs PutAsync/ReadAsync/DeleteAsync và metadata EF. Trên prefix tạm, gây lỗi commit sau put và thử retry, concurrency, purge. Thiết kế reconcile có giới hạn theo owner, prefix và tuổi, kiểm thử replay idempotent và giữ nguyên mọi object không thuộc fixture. Nghiệm thu khi đối soát tất cả row/object, không lộ dữ liệu CRM, không dùng bucket thật. Trả cả log object store lẫn kết quả SQL trước/sau.
```

**AI-01 · sau khi có tập nhãn thương hiệu được phép dùng**
```text
Làm trong evaluation và tools/research-evaluation. Lập tập holdout đã ẩn danh theo brand, thread, thời gian; có phủ định, trùng tên và dữ liệu thiếu. Chốt chỉ số và ngưỡng với product trước xem điểm. Đo recall@k, nDCG, tỷ lệ trích dẫn hỗ trợ nhận định, đề xuất khả thi, tỷ lệ đủ bằng chứng để kết luận, chi phí và độ trễ theo slice. Kiểm tra quoteId qua dữ liệu gốc. Trả manifest/hash, kích thước mẫu, đánh giá mù, ví dụ lỗi và cách chạy lại. Nếu thiếu nhãn hoặc quyền dùng model, ghi rõ phần chỉ đạt ở fixture.
```

**STG-01 + DR-01 · sau build image và quyền staging**
```text
Chỉ làm trong môi trường staging riêng do vận hành cấp. Review CloudFormation change set, ACM/DNS, RDS CA, runtime login, EFS UID/key ring, task role và tài khoản bootstrap. Fresh stack ở desiredCount=0, migrate bằng release web task, exit 0 rồi scale. Chạy E2E nguồn công khai, signed S3 round-trip, restart đổi task vẫn đọc key, chứng minh backup restore tới catalog mới. Mô phỏng bản phát hành lỗi và quay lại đúng hai ARN trước. Gửi digest, receipt, RTO/RPO và ảnh UI đã bỏ bí mật. Dừng ở change set nếu chưa được ủy quyền staging; tuyệt đối không deploy production.
```

**UI-02 · sau SRC/OPS có API ổn định**
```text
Tập trung frontend/admin/src, frontend/public và frontend/tests. Kiểm tra Admin React/Twenty và CRM theo luồng brand → case → action/evidence → resolution. Với light/dark, 390/768/1440, keyboard và screen reader, ghi màn hình + selector cho loading/error/empty/retry, kiểm tra deep link/back/focus và hai user. Sửa có phạm vi workspace/dialog khi tái hiện được. Nghiệm thu với route matrix, ảnh trước/sau, log browser và test SQL/API thật cho quyền riêng tư.
```

Chủ trì nhận từng patch sẽ đối chiếu diff, trách nhiệm layer, ownership và transaction; chạy lại suite liên quan và E2E trên DB tạm. Nếu còn sai, trả lại đúng ID, expected/actual, lệnh tái hiện và bằng chứng cho lần sửa sau.

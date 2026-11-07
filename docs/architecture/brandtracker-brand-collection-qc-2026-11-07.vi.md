# QC collection snapshot — KW-06, 07/11/2026

Baseline `326ea13`. [Hợp đồng](brandtracker-brand-collection-api.v1.md), [plan](../plans/2026-11-07-brand-collection-snapshot.vi.md). Lô backend: không giao thay đổi UI cho Gemini khi chưa triển khai flow chọn hồ sơ/run ở UI. Không thay router, navigation hoặc tạo thêm trang.

## Đã triển khai

- Opt-in `identity` trong live request; canonical scope/query do server giải quyết từ owned Approved revision. Cấm override Focus/SearchQuery/seed URLs. Candidate không được compile thành query thực thi.
- Snapshot SQL insert-only, cùng transaction với run/usage; same-owner/version composite FKs, kiểm tra JSON/bounds và trigger UPDATE/DELETE. Không đổi nullable UserId của legacy run, namespace/job identifiers hoặc byte shape/hash của request không identity.
- Chụp một neutral query/nguồn, sort/time và search/post/comment/request caps. Worker dùng snapshot/version lịch sử, không current profile hoặc nối canonical name vào alias. Multi-query/discovery provenance/dedupe chưa có.
- Replay cùng key/input sau khi profile đổi trả receipt cũ. Đồng thời chỉ một run/usage/snapshot; queue enqueue có thể retry, worker CAS không lặp collection. Không tuyên bố exactly-once queue delivery.
- Snapshot/request thiếu/sai bị hủy và hoàn lượt trước nguồn/AI. GET metadata chỉ owner, lỗi receipt trả409. Không trả toàn bộ definition trong live response. Guard account/source/quota/cancel cũ được giữ.

## Bằng chứng kiểm thử

20 test/case mới:9 offline (legacy serialization/hash, selector overrides và semantic defaults/candidate),11 SQL workflow tests. SQL trên database tạm có dọn sạch; source/AI là stubs có kiểm tra call count, không phải crawl thực hoặc benchmark precision/recall.

1. Chụp AWS cloud theo queryIndex của profile normalize, sửa profile sang Draft/context RDS sau khi xếp run; retry vẫn cùng receipt, worker vẫn AWS cloud/popular/week và nguyên ngân sách. Một crawl, một usage, chạy job lại không gọi nguồn lần hai, không AI.
2. Draft/missing/stale/no-context/candidate hoặc input override không tạo run/snapshot/usage/job.
3. Foreign owner/Admin không tạo/đọc/hủy run của brand người khác; không account không dùng private profile.
4. Hai submit đồng thời cùng input tạo một run/snapshot/usage; cùng key khác query index/budget/AI flag409.
5. Hết quota không để lại receipt; lỗi queue sau commit có thể replay mà không tạo allowance lặp. Cancel hoàn collection allowance.
6. EF chặn sửa snapshot; SQL trigger chặn UPDATE/DELETE. Composite FKs/check constraints chặn owner/brand/revision/JSON sai.
7. Request/snapshot thiếu, thay raw query, xóa selector hoặc JSON hỏng đều Cancelled/BrandIdentitySnapshotInvalid, refund và không nguồn/AI. GET hỏng409.
8. Migration rollback về BrandIdentityProfiles rồi áp lại giữ legacy run, CRM brand và version identity. API cookie/CSRF/no-store,202/GET metadata UTC và404 đã kiểm tra thật.
9. Hai SQL transaction có barrier xác nhận capture chờ CRM lock trước brand read và từ chối revision mới sau khi chờ. Test này **đã thất bại trước sửa** với SQL command timeout, rồi đạt sau khi đổi thứ tự lock. Không thay assertion thành mock hoặc tăng timeout để che lỗi.

Lần chạy đầu cũng phát hiện lỗi fixture: queryIndex1 là AWS Amazon do term normalization sắp xếp, không phải AWS cloud; fixture đã chọn đúng index3 của cùng revision. Test damaged request cần fresh DbContext như Hangfire scope; đã bỏ entity tracked từ setup trước khi worker đọc input bị đổi trong SQL. Không sửa sản phẩm để khớp fixture sai.

Full suite đầu:724/725 đạt,1 ca duplicate-version cũ bị EF alternate-key identity map chặn sớm ở Add trước SaveChanges. Đọc fixture được đổi sang AsNoTracking để vẫn thực thi và giữ nguyên assertion SQL phải trả DbUpdateException khi version trùng; không nới assertion hoặc bỏ unique constraint. Bộ tập trung cuối48 ca (snapshot/live/time contracts) đạt.

Full suite cuối `./scripts/dev.sh test`: **725/725 .NET,0 skipped**, **18 JavaScript** và **62 Python** đạt. Build/publish Release không warning/error. Hai browser suites live-research/native-three đạt (controls, retry/cancel, partial/session errors, escaping/mobile); dữ liệu API mô phỏng, không nguồn/AI ngoài.

## Giới hạn graph và nghiệm thu

Đã bind rõ repo brand-tracker ở đúng checkout. Incremental index từng trả ID sai; đã force rebuild trước impact/code review. GitNexus vẫn có giới hạn parser primary-constructor C#/closure và process ranking; worker không luôn hiện thành symbol riêng. Các kết quả UNKNOWN/empty được đối chiếu source/DI/Hangfire và tests SQL, không được coi là không có ảnh hưởng. Impact ban đầu Submit/Read mỗi hàm1 caller/1 flow, LOW/lower-bound; compiler mới2 caller/3 flow HIGH đã được cảnh báo. Explain trên snapshot service không trả taint finding; đó không phải chứng minh an toàn.

Rollback binary/worker cũ yêu cầu drain hoặc cancel/refund identity jobs trước; không rolling downgrade khi có run mới đang chạy. Xem gate vận hành trong API contract.

Không chạy nguồn ngoài, AI hoặc triển khai AWS trong QC. Chưa nối form UI/TopicFollow sang selector; chưa có nhận diện tự động trên bài đã thu, review, metrics hoặc dữ liệu nguồn thật có nhãn. Bước tiếp theo KW-07 đa query/dedupe/provenance, rồi lô UI có contract rõ ràng.

Backend commit `caeeacb`. Pre-commit `detect_changes(scope=staged)`:12 file,89 symbol,8 flows, HIGH. Đã đối chiếu scope source/migration/tests/API spec và các process; không có degradation flags trong detect output nhưng parser/flow limitations nêu trên vẫn áp dụng. Migration EF designer chiếm2563 dòng sinh tự động; actual Up chỉ thêm snapshot table/trigger và2 alternate keys.

## Release local

Docker API/SQL healthy; migration `20261107090003_BrandCollectionSnapshots` đã áp trên database BrandTracker, trigger immutable có trong SQL và LiveResearchRuns.UserId vẫn nullable. Không tạo identity run hoặc tự gọi mạng xã hội trên database đang dùng (snapshot count0 sau migration).

Browser identity SQL riêng đạt lại7 nhóm/24 tổ hợp và3 profile/5 version, database tạm được xóa. Local Docker smoke dùng seed/tracker mô phỏng đạt readiness/auth/CSRF/persistence/brand-scope guards; AI vẫn tắt.73 asset source/publish/HTTP Docker khớp byte; assemblies/notices có đủ; không đóng gói appsettings.Local.json. Artifact release ở `artifacts/ui-check/brand-collection/release-assets.json`; log/test artifacts gitignored.

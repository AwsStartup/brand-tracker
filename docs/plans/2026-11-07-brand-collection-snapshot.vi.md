# KW-06 — snapshot nhận diện cho live collection

Baseline `326ea13`, ngày07/11/2026. Tiếp nối [plan UI/keyword](2026-11-07-ui-consolidation-brand-keywords.vi.md), hoàn thiện bước đầu nối profile đã lưu vào worker hiện hữu.

## Quyết định và ranh giới

- Giữ endpoint `POST /api/research/live`, thêm optional `identity:{brandId,profileRevision,queryIndex}`. Không gửi definition/query tùy ý để bỏ guard. Hồ sơ phải thuộc actor, đã lưu và Approved; Admin không bypass. Cấm Focus/SearchQuery/seed URLs khi chọn identity; server đặt Focus từ canonical name.
- KW-06 chạy **một query đã chọn mỗi nguồn**, cùng seed index0–9 từ QuerySeeds hiện có. Không tăng fan-out hoặc giới hạn1–2 bài/nguồn,20 search results,50 comment/6 requests mỗi bài. KW-07 mới thêm đa query, dedupe và discovery observations.
- Snapshot gồm profile/version/hash, định nghĩa, compiler version, query theo nguồn, sort/time, search/post budget và capturedUtc. Lưu riêng theo live run và owner, cùng transaction với usage. Composite FKs nối đúng owner/run và version. Chỉ insert, SQL trigger chặn UPDATE/DELETE; không có endpoint sửa/xóa.
- Khóa theo thứ tự business-usage rồi crm-owner. Profile save chỉ dùng crm-owner, nên capture là một version nhất quán. Retry cùng request key/input trả run cũ ngay cả khi hồ sơ hiện hành đã đổi; không chụp lại hoặc trừ lượt lặp.
- Worker kiểm tra receipt/hash/version lịch sử trước nguồn; không đọc current profile và không thêm canonical name vào alias query đã compile. Snapshot thiếu/sai bị hủy, hoàn collection allowance và không gọi nguồn/AI. Job/request cũ không identity giữ cách chạy/JSON/hash cũ.
- GET live chỉ trả metadata/query snapshot cho đúng owner. Không đưa dữ liệu hồ sơ tài khoản khác vào history, preview hay job.

## Thực hiện

1. Domain/model: selection, snapshot và plan, migration additive và constraints.
2. Submission: normalize input, ownership/review/revision, snapshot+quota atomic, replay.
3. Worker/read: frozen query, verify fail-closed, owned receipt metadata.
4. SQL tests: stale/draft/candidate, foreign actor/Admin, lost ACK/concurrent retry, sửa profile giữa run, tampering, migration rollback và legacy payload/hash.
5. Full tests/publish/Docker migration; cập nhật docs, detect_changes, commit và push theo lô.

Không thay đổi UI ở lô backend này. Gemini tiếp tục phụ trách các lô UI khi có contract/flow tương ứng để triển khai và QC. Chưa tự chạy thu thập mạng xã hội bên ngoài hoặc AI từ công cụ phát triển.

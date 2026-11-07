# Brand collection snapshot v1 — KW-06

Ngày07/11/2026, baseline `326ea13`. Bổ sung tùy chọn cho live collection; UI hiện vẫn gửi request legacy. [Identity API](brandtracker-brand-identity-api.v1.md), [plan triển khai](../plans/2026-11-07-brand-collection-snapshot.vi.md).

## Tạo lượt dùng hồ sơ đã duyệt

`POST /api/research/live`, cookie và `X-CSRF-Token` như hiện tại:

```json
{
  "q": "Phản hồi công khai về chất lượng dịch vụ?",
  "platforms": ["youtube"],
  "requestKey": "uuid-per-intent",
  "identity": { "brandId": "<owned-brand-uuid>", "profileRevision": 1, "queryIndex": 0 },
  "searchLimit": 10,
  "postsPerPlatform": 1,
  "synthesize": false,
  "sorts": { "youtube": "relevance" },
  "timeRanges": { "youtube": "all" }
}
```

- Không gửi `focus`, `searchQuery` hoặc seed URLs trong chế độ identity. Server lấy canonical Focus và query từ bản SQL đã duyệt. Không nhận definition/draft từ client để thực thi. `q` là câu hỏi phục vụ tổng hợp tùy chọn, không thay neutral discovery query.
- `identity` nullable và được bỏ khỏi JSON khi null để giữ nguyên hash/shape request legacy. Request không identity vẫn cần Focus và giữ cách thu hẹp query trước đó.
- Phải có tài khoản đang hoạt động; brand thuộc actor kể cả Admin. Selector có revision≥1 và queryIndex0–9. Hồ sơ chưa lưu, chưa duyệt hoặc revision đã đổi →409. Brand của người khác →404. Không có query tại index đã chọn hoặc sort/time/budget sai →400.
- `queryIndex` là vị trí seed trong bản xem trước hiện hành của **cùng revision đã lưu**, đếm từ0 trong mỗi nền tảng; mặc định0. Cùng một seed áp vào từng nền tảng được chọn, không chọn một index trong toàn mảng gộp các nguồn. Alias Candidate bị loại; tên ngắn cần context. Profile normalization sắp xếp/dedupe terms nên phải xem trước sau khi lưu, không đoán index theo thứ tự textarea. Nếu preview cắt bớt do budget, tăng budget preview tối đa10 trước khi chọn index tương ứng.
- Chỉ **một query/nền tảng** ở v1; không chạy mọi seed tự động. Giới hạn cũ1–5 nền tảng,1–20 kết quả search và1–2 bài/nền tảng giữ nguyên. Snapshot cố định thêm50 comment/6 requests mỗi bài. Khoảng thời gian/sort kiểm tra theo NativeSearchSpec, không suy cú pháp OR/quote chung.
- `synthesize:false` mặc định; nếu bật thì AI giữ allowance và receipt riêng như live flow cũ. Không tự bật AI vì có profile.

Response202 giữ `{id,state}` và Location. GET `/api/research/live/{id}` bổ sung `identity` hoặc null:

```text
{brandId,profileRevision,definitionHash,version,capturedUtc,
 queries:[{platform,query,origin,sort,timeRange}],
 searchLimit,postsPerPlatform,maxCommentsPerPost,maxRequestsPerPost}
```

Không trả full definition trong live metadata. GET/cancel theo OwnerKey như cũ; không có Admin bypass. `no-store`,401/CSRF/404 tiếp tục do middleware hiện hữu kiểm soát. UI nút Nhận diện vẫn chỉ lưu/preview; chưa có thao tác chọn profile/query để tạo run trong form. Không dùng bản API này làm bằng chứng rằng mọi lượt UI đã dùng profile.

## Persistence, locking và retry

Một `BrandCollectionSnapshots` theo RunId; owner GUID + OwnerKey, BrandId/ProfileRevision, SnapshotJson/Hash/CreatedUtc. Composite FKs tới `(LiveResearchRuns.Id,OwnerKey)` và `(BrandIdentityVersions.BrandId,UserId,Revision)`, check OwnerKey phải khớp GUID user, JSON/kích thước bounded. Giữ UserId nullable của live legacy, không ép các run local-workspace cũ thành CRM owner.

Tạo receipt và usage/run trong cùng serializable transaction. Khóa theo thứ tự `business-usage:<user>` rồi `crm-owner:<userN>` **trước khi đọc brand**; profile/brand write dùng cùng CRM lock. Chụp version hiện tại/hash nhất quán, lưu cả định nghĩa và plan đã compile. EF chặn sửa thuộc tính sau insert; SQL trigger chặn UPDATE/DELETE snapshot. Không có API sửa/xóa; retention/purge mới cần kế hoạch explicit vì snapshot chứa cấu hình keyword riêng, không phải nội dung nguồn đã crawl.

RequestHash tính từ input normalize/selector, loại Focus server bổ sung. Retry cùng key/input trả run và snapshot cũ cả khi profile hiện đã đổi/Draft; không tạo lại snapshot hoặc usage. Key cũ khác input →409. Queue enqueue có thể retry sau khi transaction đã commit; worker CAS Queued→Running ngăn chạy/trừ collection allowance lặp. Không cam kết exactly-once queue delivery.

## Worker và tương thích

Worker đọc snapshot và **version lịch sử đã chụp**, không current profile. Kiểm tra owner, request hash, snapshot hash, revision/history và compiler plan trước nguồn. Dùng query nguyên đã compile; không gọi BrandSearchQuery để nối canonical name vào alias. Sort/time và search/post/comment/request caps từ snapshot. Account bị khóa, source bị tắt, time limit hoặc hủy vẫn giữ guard vận hành hiện có.

Snapshot thiếu/sai, payload request bị thay hoặc compiler version không hỗ trợ →Cancelled với `BrandIdentitySnapshotInvalid`; hoàn collection allowance, không gọi nguồn/AI và không tự fallback sang legacy. GET của receipt sai trả409; dữ liệu không hợp lệ không được trả như metadata đáng tin cậy. Job legacy không identity/snapshot tiếp tục chạy đúng hợp đồng; job legacy thiếu brand Focus vẫn bị BrandScopeRequired như trước.

`brand-collection-single-query-v1` là hợp đồng persisted. Khi đổi query rules/normalization/compiler phải giữ reader/compiler v1 cho run cũ hoặc có migration/cancel-refund rõ ràng; không sửa algorithm dưới cùng version rồi diễn giải lại snapshot. SHA256 là kiểm tra nhất quán, không phải chữ ký chống người quản trị toàn quyền SQL. Boundary chính là server compile, ownership/FKs và insert-only receipt.

## Rollout và rollback

Áp migration trước khi khởi động code mới; API/worker phải cùng bản hỗ trợ snapshot. Không chạy worker binary cũ cạnh API mới có thể tạo selector. Trước khi downgrade binary/schema, dừng nhận request identity rồi drain hoặc cancel/refund mọi run identity Queued/Running và chờ worker ngừng; binary cũ sẽ bỏ qua JSON property chưa biết và không giữ nguyên plan mới. Chỉ sau đó mới rollback migration/binary. Down migration bỏ bảng snapshot (mất lịch sử receipt này), nhưng giữ live runs, brand/profile/history cũ; backup snapshot nếu cần audit. Test rollback là kiểm chứng schema giữ dữ liệu cũ, không phải bằng chứng rolling downgrade an toàn với identity jobs đang chạy.

## Chưa thuộc KW-06

Chưa có multi-query run, discovery observations/dedupe xuyên query, tự phân loại nội dung đã thu bằng matcher, review Related/Ambiguous, comment checkpoint mới, yield dashboard hoặc benchmark precision/recall nguồn thực. Search/crawl trả dữ liệu theo adapter cũ, không cam kết mọi kết quả đã đúng brand. Lịch theo dõi TopicFollow hiện vẫn dùng Focus/query cũ; không tự chuyển mọi lịch cũ sang hồ sơ identity.

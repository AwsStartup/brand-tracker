# BrandTracker — chuyển đúng phản hồi từ phòng lab sang AI

Ngày: 08/11/2026. Baseline: `65f76b40dd3a3dcecfb108bce2bbd09e47274e0b`. Kế hoạch: [phạm vi chọn bằng chứng](../plans/2026-11-08-lab-selection-handoff.vi.md). Đợt này nối luồng còn thiếu trong [Data Lab](brandtracker-evidence-lab-qc-2026-11-08.vi.md); không thay thế kế hoạch gốc hoặc mở rộng nguồn crawl.

## Vấn đề và hành vi mới

Trước đây ghim chỉ phục vụ đối chiếu; mở sàng lọc quay về cả bài, preview lấy mọi phản hồi Include/Relevant trong bài. Một phản hồi được duyệt trước đó nhưng không nằm trong tập ghim có thể được chốt theo luồng toàn bài. Kiểm thử HTTP trước khi sửa tái hiện: chọn một phản hồi nhưng `total` trả hai.

Đợt này chuyển **đúng tập bình luận gốc đã ghim**, tách theo bài, vào sàng lọc. Nút Problem và Comment dùng cùng `contentId` chỉ tạo một anchor. Bài gốc/nhãn không được biến thành comment anchor. Không tự ghi annotation khi ghim hoặc mở tập chọn.

Người dùng duyệt từng phản hồi: Include + Relevant mới được đưa vào bản chốt; Exclude được để ngoài; NeedsReview hoặc nguồn/nhãn đã đổi chặn chốt. Bình luận đã Include ngoài tập chọn không được thêm vào anchors. Nếu câu cha nằm ngoài tập chọn nhưng cần để hiểu reply, nó chỉ là **ngữ cảnh**, cần xác nhận riêng, không thành phát hiện độc lập.

Banner hiển thị số đã chọn/đã tải/được đưa vào/còn chờ, danh sách dẫn chứng và nút tải lại khi lỗi. **Mở toàn bộ bài** chủ động bỏ phạm vi chọn và bản chốt cũ. Đổi thương hiệu cũng bỏ bản chốt và tải lại nhãn riêng; phản hồi tải từ lần mở trước không ghi đè lần mở mới. Trạng thái được giữ trong bộ nhớ, không lưu nội dung vào localStorage hoặc URL chia sẻ.

## Cách sử dụng

1. Phản hồi → mở bài → Đồ thị bằng chứng → Phòng lab → Khám phá.
2. Chọn bình luận hoặc vấn đề có dẫn chứng, **Ghim đối chiếu**; ghim tối đa tám mục như trước.
3. Trong **Đối chiếu**, chọn **Sàng lọc … phản hồi đã ghim · bài …**. Nếu có nhiều bài, từng nhóm mở riêng.
4. Chọn thương hiệu, đọc nguyên văn, lưu quyết định và mức liên quan; không suy đoán độ liên quan chỉ vì cùng nhãn trên đồ thị.
5. Chốt bằng chứng → mở và xác nhận bài gốc/câu cha → Chốt bằng chứng đã xác nhận.
6. Tab Phân tích dùng bản chốt đó. Kết quả giữ quy tắc trích dẫn/anchor, phản chứng, hạn mức và kiểm tra quyền hiện hành.

## API và tương thích

| Endpoint | Phạm vi chọn |
|---|---|
| `GET /api/threads/{id}/review?brandId=…&contentId=c1&contentId=c2` | `rows`, `total`, `counts` chỉ tính tập chọn; phân trang 50; `availableComments` là số phản hồi còn đọc được trong bài; `selectionIds` trả tập ID đã chuẩn hóa |
| `GET /api/threads/{id}/review/preview?brandId=…&contentId=c1` | Chỉ các anchors Include/Relevant còn khớp phiên bản; thêm chuỗi ngữ cảnh hợp lệ như trước |
| `POST /api/threads/{id}/review/snapshots` | Body thêm `anchorIds: ["c1"]`; giữ `brandId`, `previewHash`, `approvedContextIds` |

Không gửi query `contentId` / để `anchorIds: null` giữ chế độ toàn bài. **Tập rỗng không có nghĩa là toàn bài**: rỗng, trùng, ký tự điều khiển, quá 160 ID hoặc ID dài hơn 180 ký tự →400. ID không tồn tại trong bài còn đọc được →404 cho toàn tập; không âm thầm bỏ phần lỗi. Anchor chưa duyệt hoặc preview/scope thay đổi →409. API vẫn áp dụng hạn mức anchors của chính sách, có thể thấp hơn giới hạn input 160. UI ghim chỉ tối đa tám mục, không mở rộng quota này.

Hash preview gắn cả chế độ toàn bài/tập chọn; đổi sang tập khác hoặc bỏ `anchorIds` khi gửi hash của tập chọn bị từ chối. Server tự tính lại preview trong transaction, không tin số đếm/nhãn từ trình duyệt. Bản chốt cũ đã lưu vẫn dùng hợp đồng lưu hiện hữu; preview chưa chốt từ bản ứng dụng cũ cần tải lại. Không migration SQL; không đổi assembly, job hoặc receipt key.

Quyền workspace, chủ sở hữu thương hiệu, grant bài gốc, stamp, revision, expiry và quyền trước mỗi lần gọi AI giữ nguyên; Admin không bypass. Frontend từ chối phản hồi API không khớp `selectionIds` hoặc trả dữ liệu ngoài tập chọn. Lỗi tải lại khóa nút chốt dù hàng cũ vẫn còn hiển thị.

## Phân công và QC

Gemini **3.8 Flash High**, effort high, làm hai lô **8 + 6 đầu việc UI**: banner tập chọn và sửa bố cục compact. Chỉ gửi brief, mã giao diện công khai và số đo mô phỏng. Codex làm API/model/controller, kiểm tra quyền/scope, tích hợp và kiểm thử; sửa wording Include-only và màu lỗi theo semantic token. [Biên nhận và SHA256](../design/2026-11-08-gemini-evidence-selection-receipt.json).

Kiểm thử đạt:

- `./scripts/dev.sh test`: **810 .NET/SQL, 28 JavaScript, 62 evaluation-tool tests**, không skip; Release publish thành công. Bốn ca mới của `FeedbackSelectionApiTests`: exact subset bằng HTTP và SQL snapshot; validation; missing/invalid IDs, đổi scope/hash, legacy mode; reply giữ cha đã duyệt làm context-only, undecided bị chặn và thu hồi grant. Regression trước sửa thất bại `Expected: 1, Actual: 2`.
- Browser mô phỏng đi hết ghim → nhóm bài/dedupe → chọn phản hồi ngoài 50 hàng đầu → duyệt Include/Exclude → xác nhận ngữ cảnh → snapshot → AI request đúng ID. Kiểm tra không ghi annotation khi ghim, phản hồi cũ hoàn thành trễ, chuyển brand/account, API bỏ qua scope bị chặn, tải lại lỗi khóa chốt, explicit reset về toàn bài, XSS, bàn phím, theme/mobile.
- Màu chữ lỗi trên panel: **4,83:1 light / 6,47:1 dark** từ computed styles. Ở 390px, search cao44px và nút nhỏ nhất44px; flex-basis trở về auto khi bố cục chuyển dọc, không tràn trang. Không thêm animation trang trí vào banner.
- Hồi quy browser: luồng sàng lọc toàn bài, generated views, reader highlight/phân trang/nguồn/lazy statistics, Lab trace/filter/pins/session views, WebGL3D depth/pause/reduced-motion/disposal/2D fallback; Minia 93 trang và điều hướng Admin đều đạt.

API tests ghi vào database test riêng và dùng fake provider; không gọi AI/crawl trả phí hoặc seed lên kho thật. Ảnh UI mô phỏng nằm trong `artifacts/evidence-selection-ui/`, bị gitignore.

Thử nghiệm đối chứng riêng bỏ điều kiện khóa chốt khi có lỗi tải lại (chỉ thay response JS của browser test, không sửa source hoặc dữ liệu thật) khiến kiểm thử thất bại `false !== true` tại kiểm tra nút chốt. Bản có điều kiện bảo vệ đạt. Việc này phân biệt được lỗi giữ hàng cũ và vô tình bật lại hành động sau khi API trả sai scope.

## Vận hành local và kiểm tra thay đổi

Đã build image và khởi động lại riêng API bằng Docker Compose; SQL vẫn khỏe, không reset volume, không thêm migration. Trước cập nhật có backup COPY_ONLY + COMPRESSION + CHECKSUM, RESTORE VERIFYONLY, lưu riêng trong `.secrets/sql-backups/` và bị gitignore. Đối chiếu trước/sau: **937 contents, 13 crawl runs, 8 grants, 0 analysis runs, 0 mentions**, giữ nguyên.

Kiểm tra đọc trực tiếp tại `http://localhost:5188`: 8 bài, 4 tab hội thoại, WebGL3D, Admin 7 nhóm/2 nhóm editable, không lỗi JavaScript. Luồng ghim một comment thật → mở sàng lọc bằng thương hiệu hiện hữu → tải đúng một hàng đạt; không ghi annotation/bản chốt hoặc chạy AI để nghiệm thu. Asset đang phục vụ khớp SHA256 source. Ảnh/receipt đọc thật ở `artifacts/ui-check/evidence-live/` được giữ local.

Các thay đổi API và UI được commit riêng. Kiểm tra tác động trước sửa: bộ điều khiển mở hội thoại có 4 điểm gọi và 22 luồng liên quan, mức CRITICAL; giao diện ghim có một điểm gọi và ba luồng, mức HIGH. Kiểm tra trước commit UI bao phủ 96 symbol trong chín file, không báo partial/truncated. Đã kiểm tra trực tiếp các điểm gọi dùng đối số tùy chọn, controller tab/brand và nhánh toàn bài; không đổi crawler, quota, grant hoặc provider.

Graph có PDG; kiểm tra data-flow xác nhận `contentIds` đi qua Normalize và query lọc, control-flow có guard trả lỗi trước tạo snapshot. Taint query không phát hiện luồng mới trong file API; đây không phải chứng minh an toàn tuyệt đối. Graph có giới hạn khi phân giải callback/window/DI và giới hạn tổng số flow; HTTP/SQL/browser tests cùng đọc source vẫn là bằng chứng quyết định. Index được làm mới và đối chiếu runner identity trước các gate; receipt máy lưu ngoài Git.

## Giới hạn

Một bản chốt vẫn gắn một bài; các ghim từ nhiều bài chia thành nhóm riêng. Chưa lưu pin/cách xem lâu dài, chưa cộng tác nhiều người và chưa chốt một snapshot xuyên nhiều bài. Bộ lọc/đồ thị chỉ biết phần đã tải; không cam kết đã thu đủ mạng xã hội, hiệu chuẩn sentiment tiếng Việt hoặc triển khai AWS trong đợt này.

# QUA-02 — snapshot nguồn và đánh giá truy hồi tiếng Việt

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Triển khai 12/10/2026. Bước này nối [trace truy hồi](../research/research-retrieval-trace.vi.md) với [phiếu gán nhãn nguồn](source-annotation.vi.md) và bộ đo offline. Đã có đường xuất dữ liệu/chuẩn bị phiếu/chấm retrieval; **chưa có gold labels từ hai reviewer trên pilot thật**, chưa chứng minh model chính xác hơn.

## Tải bộ nguồn đúng phiên bản

Đăng nhập → Khám phá → Lịch sử tìm kiếm & phân tích → ở lượt Tổng hợp AI, bấm **⋯ → Bộ nguồn đánh giá**. File `brandtracker-evaluation-<receipt>.json` chứa câu hỏi, trace và văn bản gốc của các ID trace đã ghi. Nút Tải trace vẫn tải riêng metadata; bộ nguồn nằm trong popup để giữ mỗi dòng lịch sử gọn.

API: `GET /api/account/research-traces/{id}/evaluation`, session/owner và `Cache-Control: no-store`. Admin cũng phải sở hữu lượt này. Export không gọi AI/embedding, cập nhật nguồn hoặc dùng quota.

Snapshot gồm title/body/text, parent/post IDs, kind/source, thời gian đăng, score gốc, version, observation hash và SHA-256 của text UTF-8. Không xuất author, raw upstream payload, cookie, khóa hoặc model output. File có văn bản nguồn và câu hỏi; xem lại quyền chia sẻ trước khi gửi cho reviewer. Không tự upload/gửi file.

Mọi row được kiểm tra trong transaction RepeatableRead. Nguồn đã thay đổi/gỡ/expired/suppressed trả 409; không thay bằng văn bản mới. Cache dùng lượt gốc và không tạo ca độc lập. Tổng text tối đa 2 MB UTF-8, file JSON tối đa 10 MB; vượt giới hạn trả lỗi, không xuất một phần. Chưa có lưu phiên bản văn bản cũ để xuất tiếp sau sửa.

Lượt cũ/tổng hợp từ kết quả đã lưu hoặc retrieval chưa xong có thể không có trace. Corpus rỗng không có nguồn để xuất phiếu này; phải có bộ đánh giá no-answer riêng. Đây là **pool trace đã quan sát**, không phải toàn bộ bình luận của các bài. Parent ngoài pool vẫn thiếu; không tải parent hiện tại rồi gán là dữ liệu lúc chạy. Full body có thể dài hơn excerpt AI đọc; đây không phải exact prompt replay.

## Chuẩn bị phiếu độc lập

Tạo thư mục mới mỗi đợt; người tổ chức giữ snapshot/ranking/attempts, reviewer chỉ nhận phiếu nguồn. Đường dẫn ví dụ dưới là chỗ lưu local, không phải dataset đã chấm.

```powershell
python tools/research-evaluation/retrieval_snapshot.py import artifacts/private/export-01.json artifacts/private/export-02.json --output-dir artifacts/private/pilot-01
python tools/research-evaluation/annotate.py prepare --cases artifacts/private/pilot-01/cases.draft.json --output-dir artifacts/private/pilot-01/reviewer-a
python tools/research-evaluation/annotate.py prepare --cases artifacts/private/pilot-01/cases.draft.json --output-dir artifacts/private/pilot-01/reviewer-b
```

Importer kiểm tra schema, nguồn/version khớp trace, text/checksum, pool ID, kind, rank và canonical run. Không cho nhập hai bản cùng lượt gốc, kể cả cache; không ghi đè công việc đang làm.

| Output | Cách sử dụng |
|---|---|
| `cases.draft.json` | Answerable/relevance để null, aspects rỗng, slice pending, split development. Context giữ text/parent; không có score/likes, thứ hạng, rule/model choices |
| `attempts.json` | Thứ tự truy hồi/lấy mẫu, stage và draft gốc để kiểm tra provenance; dành cho người tổ chức |
| `manifest.json` | SHA các snapshot/draft; giúp phát hiện nhầm/sửa dữ liệu, không là chữ ký server hoặc chứng nhận nhãn đúng |

Chọn ca Startup/Feedback và các nhóm lỗi: không dấu, teencode, phủ định, mỉa mai, nhầm đối tượng, reply phụ thuộc cha, phản chứng ít react, lời trùng, thiếu nguồn. Giữ cả ca tốt/lỗi/không đủ căn cứ. Hai người làm độc lập, không xem output AI hoặc nhãn nhau trước khi chấm.

Chia development/test theo bài, thời gian và cụm sao chép. Có thể thêm copy group vào draft; không xóa group gốc. Cửa sổ rộng có nhiều bài chung: cần thiết kế phạm vi tách được, không đổi alias ID để né leakage. Chấm bài và comment như hai đơn vị, đọc context khi diễn giải reply; phản chứng có thể đạt grade 3. `null` chưa chấm khác grade 0. Một câu không đủ kết luận rộng vẫn có nguồn liên quan.

Reviewer tải nhãn từ HTML; giữ file gốc và dùng [agreement](source-agreement.vi.md) để tìm bất đồng/missing trước khi người phụ trách phân xử. Đồng thuận không chứng minh đúng; không dùng priority/selected làm gold labels. Bộ này gán relevance/answerability/aspects, chưa là ontology sentiment/value/authenticity hoàn chỉnh.

```powershell
python tools/research-evaluation/annotate.py finalize --cases artifacts/private/pilot-01/cases.draft.json --labels artifacts/private/source-labels-a.json --output-dir artifacts/private/pilot-01/labeled-a
python tools/research-evaluation/annotate.py finalize --cases artifacts/private/pilot-01/cases.draft.json --labels artifacts/private/source-labels-b.json --output-dir artifacts/private/pilot-01/labeled-b
```

Sau phân xử, tạo bản nhãn cuối qua cùng workflow, giữ reviewer ID/ghi chú. `human:<id>` là khai báo; công cụ không xác minh danh tính/độc lập. Phiếu không tự lưu: tải tiến độ trước khi đóng. Pending/sai schema/thiếu judgment không được tính điểm.

## Chấm đúng loại đơn vị

```powershell
python tools/research-evaluation/retrieval_snapshot.py score --cases artifacts/private/pilot-01/labeled-final/cases.reviewed.json --attempts artifacts/private/pilot-01/attempts.json --method catalog-posts --k 20 --output artifacts/private/pilot-01/catalog-report.json
python tools/research-evaluation/retrieval_snapshot.py score --cases artifacts/private/pilot-01/labeled-final/cases.reviewed.json --attempts artifacts/private/pilot-01/attempts.json --method selected-comments --k 24 --output artifacts/private/pilot-01/sample-report.json
```

| Method | Đơn vị / thứ tự ghi nhận |
|---|---|
| `lexical-posts` | Bài / rank lexical sau gom nhóm |
| `fused-posts` | Bài / rank fusion của các đường đã chạy |
| `catalog-posts` | Bài / catalog, gồm recency fill |
| `selected-posts` | Bài / lựa chọn model giữ thứ tự catalog |
| `seed-comments` | Comment / seed từng bài, nối theo catalog |
| `selected-comments` | Comment / mẫu từng bài, nối theo catalog |
| `packed-comments` | Comment / lần xuất hiện đầu trong input, gồm cha |

Recall/nDCG dùng judgments của cùng loại đơn vị: không cho positive comment vào mẫu số bài. Pool comment gồm các seed/example/context đã quan sát. Grade >0 là liên quan theo scorer hiện có; không đổi ngưỡng sau khi nhìn điểm.

Thứ tự input/sampler không phải semantic rank toàn cục. Với sampler/packed, ưu tiên recall và phần bị mất; nDCG mô tả vị trí input, không chứng minh semantic ranking. Chưa đo riêng nhánh mention/local khi rank rỗng vì không đủ thông tin xác nhận đường đó thực thi đầy đủ.

Stage chưa diễn ra được skip với lý do, không tạo kết quả rỗng giả. Lượt AI Failed sau retrieval vẫn đo được retrieval đã diễn ra; execution state giữ riêng. Loại đơn vị không có positive judgment cho recall/nDCG null, không phải 100%. Kiểm tra leakage toàn file trước `--split test`.

Report có method/unit/order meaning, per-case, skipped, label sources, SHA đầu vào và giới hạn. Điểm chỉ là **trong pool cung cấp**, không phải Recall toàn kho, accuracy câu trả lời, tỷ lệ thị trường hoặc confidence đã hiệu chuẩn. Cần đánh giá ngoài pool để đo bằng chứng chưa được truy hồi.

## Kiểm chứng và tiếp theo

- **14 test .NET/SQL/HTTP đạt**, gồm 4 snapshot + 10 trace: text/parent/version/checksum, cache, thiếu cha, owner/no-store, nguồn sửa ngoài mẫu và snapshot quá lớn; không tạo AI call/quota.
- **62 test Python đạt**: pending/blinding, schema/revision/text checksum, cache duplicate, mẫu số bài/comment, stage chưa chạy, leakage và không ghi đè.
- Đã lấy **contract C# mô phỏng 3 source rows** → CLI import → hai phiếu nguồn còn pending. Đây là kiểm tra liên thông, không phải pilot hay nhãn người thật.
- Playwright cho popup/source download, trace download và lịch sử đã đạt. Provider/model dùng mock; không chạy nghiên cứu tính phí để tạo fixture trong kho người dùng.

Biên bản: `artifacts/retrieval-evaluation/source-snapshot.trx`, `python-tests.log`, `api-contract.json`, `contract-import/`, `reviewer-a/`, `reviewer-b/`. Không có migration mới. Fixture không đưa vào đánh giá thị trường.

Tiếp theo: tập pilot Việt thật có quyền dùng nguồn, phạm vi hợp lý → review độc lập/phân xử → baseline theo nhóm lỗi và thời gian/chi phí → thử reranker/classifier/sampler trên development, giữ test riêng. QUA-02 chưa hoàn tất gold benchmark chỉ vì công cụ đạt.

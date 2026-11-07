# BrandTracker — Thread Intelligence MVP

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Triển khai ngày 04/10/2026. Chạy tại `http://127.0.0.1:5188` khi API local đang mở. Đây là phần triển khai đầu của [kiến trúc](../architecture/brandtracker-architecture.vi.md); các giới hạn cuối tài liệu phân biệt rõ với roadmap đầy đủ.

**Cập nhật sau cài Full-Text và chạy AI thật:** SQL trả IsFullTextInstalled=1; catalog/index đã tạo và API search đang dùng sql-full-text. Các phần lỗi cài phía dưới là lịch sử xử lý. [Nghiệm thu MVP 0](../archive/mvp0-acceptance.vi.md): 92 tests đạt; [pipeline v9 và đánh giá live](../archive/mvp0-v9-evaluation.vi.md) còn lỗi claim/selfReported. Thứ tự tiếp tục là MVP 0 → MVP 1 → MVP 2.

## Đã có

- OpenAI Responses structured output và Gemini generateContent structured output; cấu hình provider/model/key riêng. Không tự tải model local.
- Context gồm anchor + ancestors tối đa 6 cấp + post, giới hạn ký tự, phát hiện cycle/missing/truncated. Không loại reply ngắn chỉ vì ít từ.
- Pipeline v9 phân loại hành vi hội thoại trước, rồi Category, Sentiment, SelfReported và loại claim cho các đoạn nguồn. Tách request, workaround, thảo luận chung và chỉ dẫn thao túng phân tích. Pain/claim giữ nguyên văn; Industry/Audience/Job để null. Claim có evidence riêng và bị giới hạn theo hành vi chính; nhãn vẫn cần review.
- Validate exact quote trong đúng field/version/context, yêu cầu anchor evidence và thêm parent evidence cho câu ngắn. Lưu offset UTF-16, lấy quote từ source khi trả kết quả.
- Run SQL có budget 1–100 units, idempotency, lease, cancellation, usage, error codes, partial state. Hangfire maintenance phục hồi queued/lease hết hạn; không tự gọi lại một request AI bị ngắt giữa chừng vì có thể đã tính phí.
- `AnalysisRuns → AnalysisUnits → ProblemMentions → MentionEmbeddings`: migration `20261004012631_ThreadIntelligence`.
- `IVectorStore` / `SqlExactVectorStore`: float32 lưu SQL, cosine chính xác trong scope, tối đa 10.000 mentions. Không cần SQL Server 2025, Qdrant hoặc Full-Text để chạy phần vector này.
- Tìm vấn đề bằng lexical ranking + vector độc lập + RRF, có metadata nguồn/năm, kiểm tra lại source sau embedding call. Chưa cấu hình embedding thì dùng lexical và trả degraded reason rõ.
- UI Thread Lab: budget, phân tích/dừng, funnel, cards, trích dẫn mở comment gốc, graph vấn đề/evidence/claims. Home có form tìm vấn đề.

## Cấu hình AI sau khi có API key

Sửa/merge section dưới vào `backend/src/TopProblem.Api/appsettings.Local.json` (gitignored), giữ lại connection string/các section đang có. File local không được đưa vào publish. Không dán key vào source, README hoặc chat.

```json
{
  "Intelligence": {
    "Enabled": true,
    "Extraction": {
      "Provider": "OpenAI",
      "Model": "",
      "ApiKey": "",
      "Revision": "1"
    },
    "Embedding": {
      "Provider": "OpenAI",
      "Model": "",
      "ApiKey": "",
      "Revision": "1"
    },
    "MaxContextChars": 12000,
    "MaxOutputTokens": 3000,
    "TimeoutSeconds": 90
  }
}
```

Điền Model và ApiKey thật, sau đó khởi động lại API. `Provider` nhận `OpenAI` hoặc `Gemini`, phân biệt hoa/thường. Chọn model trong tài khoản có hỗ trợ structured JSON schema; embedding phải là model embedding, không dùng model chat. Có thể chọn Gemini cho extraction và OpenAI cho embedding hoặc ngược lại. Để trống embedding vẫn chạy phân tích được. Model ID không có prefix `models/` hay URL.

Biến môi trường ghi đè file, ví dụ tên `Intelligence__Extraction__ApiKey`, `Intelligence__Embedding__Model`. Với Docker, `.env.example` đã có các biến `AI_*`, `EMBEDDING_*`; `compose.yaml` ánh xạ chúng. Production vẫn yêu cầu `Security__ApiKey` của ứng dụng, khác API key AI.

`GET /api/status` chỉ trả configured/provider/model, không trả secrets. Configured nghĩa đủ cấu hình, chưa chứng minh key/model thực sự truy cập được. `AiHttp401/403/429` báo lỗi quyền/quota, dừng run để không tiếp tục tiêu budget. Prompt v7 giới hạn mỗi unit một problem: tối đa hai extraction requests và một embedding request; không có retry provider tự động. Cancel được kiểm tra giữa các request, không đảm bảo dừng request đang chạy ở provider. Timeout/budget là giới hạn kỹ thuật, không cam kết mức chi phí tiền tuyệt đối.

V9 hỗ trợ anchor dài hơn 700 ký tự: chọn trích đoạn tối đa 650 ký tự để hiển thị và giữ đầy đủ bằng chứng anchor. Anchor bị cắt do hết budget ngữ cảnh, hơn 7 đoạn evidence 2.000 ký tự hoặc ngữ cảnh trên 256 đoạn sẽ cần review. Một anchor vẫn chỉ có một hành vi/vấn đề chính. Xem [giới hạn và đánh giá](../archive/mvp0-v9-evaluation.vi.md) trước khi chạy hàng loạt.

Tăng `Revision` khi thay đổi bản model dưới cùng alias hoặc preprocessing. Embedding space gồm provider/model/revision; space mới cần phân tích lại để tạo vector tương ứng. Không so sánh vector của hai model/dimensions khác nhau.

## Cách dùng

1. Crawl một thread Reddit/YouTube hoặc dùng dữ liệu demo tự tạo.
2. Mở hội thoại, đặt budget nhỏ (ví dụ 5 units) rồi bấm **Phân tích thread** sau khi cấu hình AI.
3. Theo dõi run. `Partial` có thể do UnitBudget, InvalidEvidence hoặc provider error; không đồng nghĩa phân tích đủ mọi comment.
4. Kiểm tra trích dẫn và context. `StructuralValid-SemanticUnreviewed` nghĩa quote đã khớp nguồn; ý nghĩa do AI diễn giải vẫn cần review.
5. Dùng **Tìm vấn đề** trên home. Ví dụ “ý tưởng startup IT năm 2025” lọc ngày đăng bằng chứng trong `[2025-01-01, 2026-01-01)`. Có thể sửa bằng ngày bắt đầu/kết thúc. Comment không rõ ngày không vào scope theo năm.

Trạng thái `Complete` chỉ nghĩa đã xử lý xong các units đủ điều kiện trong snapshot/budget của run; coverage crawl vẫn hiển thị riêng trong thread. Không có AI key thì submit trả 503 `AnalysisUnavailable`; không seed insight giả để giả lập AI thành công.

## API

| Method | Route | Mục đích |
| --- | --- | --- |
| POST | `/api/threads/{id}/analyses` | `{ "maxUnits": 20 }`, hỗ trợ `Idempotency-Key` |
| GET | `/api/analyses/{id}` | Progress, budgets, versions, usage, errors |
| GET | `/api/analyses/{id}/units` | State/error/context incomplete cho từng anchor |
| POST | `/api/analyses/{id}/cancel` | Cancel queued hoặc yêu cầu dừng running |
| GET | `/api/threads/{id}/intelligence` | Latest run và current evidence cards |
| GET | `/api/threads/{id}/problem-graph` | Graph dẫn xuất, tối đa 30 problem nodes và evidence/claim nodes liên quan |
| POST | `/api/discovery/search` | `{ "q": "...", "source": null, "from": null, "to": null, "limit": 10 }` |
| GET | `/api/database/capabilities` | Version SQL và FullTextInstalled |

Mỗi lượt mới dùng key mới. Retry cùng key trả lại run cũ, không chạy lại một run đã kết thúc; để phân tích lại dùng key mới. Không có tự động phân tích toàn corpus sau crawl; chi phí AI chỉ phát sinh khi submit run hoặc tìm semantic trên corpus có vectors.

## Full-Text: trạng thái và bước cài còn lại

Instance hiện tại: `SQLEXPRESS01`, SQL Server 2019 Express `15.0.2170.1`. Trước triển khai `FullTextInstalled=0`.

Đã tải và giải nén bộ **SQL Server 2019 Express Advanced Services** từ Microsoft vào `artifacts/installers/sql2019-advanced`; `setup.exe` có chữ ký Microsoft hợp lệ. Đã backup COPY_ONLY/CHECKSUM và VERIFYONLY thành công:

```text
D:\APP\SQLServer\MSSQL15.SQLEXPRESS01\MSSQL\Backup\BrandTracker_before_fulltext_20261004.bak
```

Lần mở installer bằng RunAs bị Windows trả “operation was canceled by the user”. Vì vậy **Full-Text chưa cài xong**, `Search:FullTextEnabled` vẫn false. Không có thay đổi vào instance SQL Server 2014 `SQLEXPRESS` khác trên máy.

Mở **PowerShell — Run as Administrator** rồi chạy:

```powershell
Set-Location 'D:\APP\laragon\www\problem'
.\scripts\install-sql-fulltext.ps1
```

Script chỉ thêm feature `FullText` vào `SQLEXPRESS01`, không tạo lại database/engine và không tự reboot. Kết quả nằm ở `artifacts/installers/fulltext-install-result.json`; SQL Setup log ở `C:\Program Files\Microsoft SQL Server\150\Setup Bootstrap\Log`. Nếu setup yêu cầu restart, xử lý lúc phù hợp trước khi bật search. Script dùng media RTM và tắt download update của setup; sau cài kiểm tra servicing/security update cho component mới, không mặc định rằng engine đã patch thì component vừa thêm cũng ở đúng patch level.

Sau khi feature thực sự có:

```powershell
sqlcmd -S '.\SQLEXPRESS01' -E -d TopProblem -b -i scripts/enable-fulltext.sql
```

Chờ catalog population hoàn tất, đặt `Search:FullTextEnabled=true` trong config local rồi restart API. `GET /api/database/capabilities` phải trả FullTextInstalled=1 và `/api/status` hiển thị `sql-full-text`. Không bật flag trước khi cài thành công.

Full-Text dùng lexical index trên Title/Body (English word breaker, stoplist off), chưa tối ưu word breaker cho mọi ngôn ngữ. Nó không tạo embeddings và không biến SQL Server 2019 thành engine có native `VECTOR`.

### Lỗi cài ngày 04/10/2026: thiếu Windows Installer cache

Lần chạy Administrator lúc 08:58 trả `-2147024894` / `0x80070002`. Log `C:\Program Files\Microsoft SQL Server\150\Setup Bootstrap\Log\20261004_085819\Summary.txt` chỉ ra file thiếu `C:\Windows\Installer\2cfe59.msi`, thuộc SQL Server 2019 Database Engine Shared. Đây là lỗi khác với lần UAC bị hủy trước đó.

Đã thêm `scripts/repair-sql2019-installer-cache.ps1`, mặc định chỉ quét. Đối chiếu PackageCode/ProductCode/PatchCode từ registry với media và SQL Update Cache: 48 cache files thiếu, 44 có nguồn khớp, gồm file gây lỗi. Bốn gói chưa khôi phục tự động: hai Database Engine Services có instance transforms, SQL CLR Types và SQL Setup support. Script không ghi đè cache đã có, không thay registry và không tác động gói SQL 2014. MSI nguồn phải có chữ ký Microsoft hợp lệ; MSP unsigned chỉ nhận từ thư mục SQL 2019 Update Cache được bảo vệ và phải khớp PatchCode đã đăng ký.

Trong CMD Administrator, chạy:

```bat
powershell -NoProfile -ExecutionPolicy Bypass -File "D:\APP\laragon\www\problem\scripts\install-sql-fulltext.ps1" -RepairInstallerCache
```

Lệnh khôi phục các gói xác định được rồi chạy lại Full-Text. Chưa kiểm chứng bước ghi/cài vì phiên agent không có quyền Administrator; không cam kết hoàn tất khi còn các gói unresolved. Báo cáo ở `artifacts/installers/sql2019-cache-report.json`. Nếu lỗi chuyển sang một trong bốn gói này, cần khôi phục đúng media/instance transforms theo [Microsoft KB969052](https://learn.microsoft.com/en-us/troubleshoot/sql/database-engine/install/windows/restore-missing-windows-installer-cache-files), không đổi tên MSI gần giống để thay thế.

Lúc chẩn đoán, `MSSQL$SQLEXPRESS01` đang Stopped. Có thể khởi động lại riêng dịch vụ ứng dụng bằng `net start MSSQL$SQLEXPRESS01` trong CMD Administrator sau khi SQL Setup kết thúc. Chưa xác định nguyên nhân dịch vụ dừng.

### Cập nhật lỗi 1648 sau khi khôi phục cache

Lần cài lúc 09:09 ngày 04/10/2026 đã vượt lỗi thiếu MSI nhưng dừng với `-2068052368`, component code `1648`. Log `20261004_090938/sql_engine_core_shared_Cpu64_1.log` chỉ rõ MSP KB5090408 thiếu embedded transform `RTM.1`. Bản MSP trong SQL Setup Update Cache chỉ có metadata, không đủ để thay thế Windows Installer cache. Kiểm tra PackageCode/PatchCode ở script phiên bản đầu chưa đủ; quy tắc chấp nhận unsigned MSP từ Update Cache đã được bỏ.

Đã tải `SQLServer2019-KB5090408-x64.exe` từ [Microsoft Download Center](https://www.microsoft.com/en-us/download/details.aspx?id=108665), xác minh chữ ký Microsoft hợp lệ, giải nén vào `artifacts/installers/KB5090408-full`. SHA256 của EXE: `856FC9D93104966C213C37D9417A1474C1A289B832054640C0F2CCCF0602D898`. Chỉ giải nén, chưa chạy cập nhật engine.

Script mới chỉ dùng MSI/MSP có chữ ký Microsoft hợp lệ; MSP còn phải chứa đủ các embedded transforms được khai báo. `-RepairInstallerCache` giờ kiểm tra cả active patch cache đang tồn tại nhưng thiếu transforms, sao lưu file cũ trước khi thay. Dry-run bằng Windows PowerShell 5.1 xác nhận 6 active MSP bị lỗi có nguồn đầy đủ khớp PatchCode; 4 MSI unresolved vẫn giữ nguyên. Các patch đã superseded không được sửa ở bước này; chưa thể coi toàn bộ Windows Installer cache đã lành.

Chạy lại đúng lệnh Administrator ở trên để áp dụng 6 MSP rồi thử Full-Text. Phiên agent không có quyền ghi cache hệ thống nên chưa áp dụng hoặc xác nhận thành công. SQL service đã Running; truy vấn xác nhận version `15.0.2170.1`, FullTextInstalled=0, BrandTracker vẫn đọc được.

## Giới hạn triển khai đầu

- Current-version evidence: chưa giữ toàn bộ `ContentVersions` lịch sử. Khi thread đổi, invalidates toàn bộ analysis/mentions/vectors của thread thay vì chỉ một nhánh. Read kiểm tra hash/expiry, purge xóa các dẫn xuất trong transaction. Đây là cách đơn giản hơn nhưng an toàn với schema hiện tại.
- Run SQL là durable work record; maintenance enqueue lại queued/lease hết hạn. Chưa có transactional outbox tổng quát hoặc automatic backfill sau crawl.
- Grouping là taxonomy, chưa semantic clustering nhiều thread; discovery trả từng mention. Không hiển thị market size, số người độc lập, opportunity score hoặc dự báo.
- Lexical discovery là term-match ranking trên mentions/evidence, chưa BM25. Vector scan bounded và RRF đã có; chưa ANN/Qdrant hoặc learned reranker.
- Query interpretation là quy tắc năm/intent đơn giản, chưa LLM query planner. Không có historical as-of/backtesting, temporal growth hoặc xác nhận khả năng startup thành công.
- 10.000 mentions/scope và 5.001 source records/thread là giới hạn pilot, không phải benchmark scale. Tập vượt giới hạn được báo lỗi, không cắt im lặng.
- Usage hiển thị extraction input/output token nếu provider trả về; chưa gồm embedding/billing, có cờ incomplete khi request lỗi. Không phải báo cáo hóa đơn.
- Chưa gọi OpenAI/Gemini live vì người dùng sẽ cung cấp cấu hình sau. Contract tests dùng HTTP giả và synthetic content, không thay thế đánh giá semantic bằng model thật.
- Chưa có Docker runtime trên PATH để smoke container; SQL/API local đã kiểm tra. Full-Text feature install chưa hoàn thành do quyền Windows nêu trên.

## Kiểm tra

```powershell
$env:TOPPROBLEM_TEST_SQL='Server=.\SQLEXPRESS01;Database=master;Integrated Security=True;TrustServerCertificate=True'
dotnet test BrandTracker.slnx
.\scripts\smoke-api.ps1
.\scripts\smoke-intelligence.ps1
```

SQL tests tự tạo database `TopProblemTest_*` riêng rồi xóa. Smoke intelligence không chủ động gọi model trả phí; với cấu hình bật nó chỉ kiểm tra routes hiện có. Kiểm tra model thật sau khi cấu hình bằng một run budget nhỏ và review bằng chứng.

Kết quả local 04/10/2026: **76/76 tests pass, không skip**, gồm SQL integration, lỗi embedding, latest-run và trích dẫn đúng parent cho reply ngắn. Release publish thành công và không chứa `appsettings.Local.json`. API smoke và intelligence smoke pass. Playwright/Edge headless kiểm tra desktop/mobile, mở demo thread, khóa nút khi chưa cấu hình AI, diễn giải năm và empty results; không lỗi JavaScript hoặc tràn ngang mobile. Ảnh kiểm tra trong `artifacts/ui-check/` (gitignored). Chạy UI demo và API smoke tuần tự vì cả hai cùng cập nhật fixture demo.

## API documentation đã đối chiếu

- [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- [OpenAI embeddings](https://developers.openai.com/api/reference/resources/embeddings/methods/create)
- [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output)
- [Gemini generateContent REST và GenerationConfig](https://ai.google.dev/api/generate-content)
- [Gemini embeddings](https://ai.google.dev/gemini-api/docs/embeddings)
- [Microsoft thêm feature vào SQL instance](https://learn.microsoft.com/en-us/sql/database-engine/install-windows/add-features-to-an-instance-of-sql-server-setup)

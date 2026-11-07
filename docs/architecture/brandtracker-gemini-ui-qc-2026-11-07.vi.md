# QC giao diện BrandTracker — Gemini batch 01

Ngày 07/11/2026. Triển khai: **Gemini 3.8 Flash High**, Antigravity conversation `BrandTracker UI Batch Implementation`. Review, sửa tích hợp, kiểm thử và nghiệm thu: **Codex**.

## Kết quả

**Đã tích hợp lô UI vào frontend và build lại Docker local.** API `http://127.0.0.1:5188` và SQL Server `127.0.0.1:14333` healthy. Đánh giá thiết kế: **Good** trong phạm vi các luồng kiểm tra; giao diện tập trung vào tracker, bằng chứng và đề xuất cải thiện. Không có phát hiện Critical/High còn mở trong phạm vi lô đã nghiệm thu; đây không phải chứng nhận toàn bộ WCAG hoặc kiểm chứng mọi tính năng của sản phẩm.

Gemini nhận trọn [7 task UI](../plans/2026-11-07-gemini-ui-batch-01.vi.md), hoàn tất rồi Codex mới QC cả lô. Sau đó Gemini nhận trọn [6 task sửa](../plans/2026-11-07-gemini-ui-repair-01.vi.md); Codex nghiệm thu lại và sửa phần tích hợp cuối. Không gửi credential hoặc session nguồn dữ liệu cho Gemini.

## Phạm vi đã tích hợp

| File | Trách nhiệm |
|---|---|
| `frontend/public/enterprise-tokens.css` | Semantic tokens, type scale, light/dark, focus, reduced motion và bridge với CSS hiện tại |
| `frontend/public/enterprise-shell.css` | Sidebar224px/collapsed68px, toolbar52px, drawer mobile, backdrop và điều hướng cửa sổ thấp |
| `frontend/public/enterprise-workspace.css` | Form, tracker, selected states, list hội thoại, input native và toolbar đồ thị mobile |
| `frontend/public/enterprise-evidence.css` | Bằng chứng/trích dẫn, quan sát/suy luận/giải pháp/bước kiểm chứng, inspector và lifecycle states |
| `frontend/public/index.html` | Chỉ thêm 4 stylesheet vào cuối head |

Đối chiếu với snapshot trước khi giao Gemini: **42 file JS giữ nguyên byte**, toàn bộ DOM/scripts/attributes của `index.html` giữ nguyên sau khi loại 4 link mới. Các file hiện hữu ngoài frontend không bị Gemini sửa. Không đổi API, backend, đăng nhập, CSRF, quota hay xử lý dữ liệu. Tài liệu README/scope/plan/QC do Codex cập nhật riêng.

## Findings đã sửa

| Mức độ | Finding khi QC | Kết quả |
|---|---|---|
| Critical | Focus ô tìm kiếm bị `outline:none!important` thắng cascade | Rule `:focus-visible` đúng specificity; kiểm tra bàn phím thực đạt |
| Critical | Success/info/inference/active nav có cặp màu dưới 4.5:1 | Gemini tách accent text/fill, đổi token; Codex sửa tiếp dark primary fill và màu selected tracker |
| High | Backdrop là button bị ép34px và hiện dải xanh | Reset ID-specific phủ toàn vùng dưới toolbar; đo bounding box, Escape và ảnh light/dark đạt |
| High | Topic-choice nhiều dòng bị ép chiều cao | Button auto height; tên/kind/count không bị cắt; đo scrollHeight/clientHeight |
| High | Dùng overflow hidden trên body/html để che bố cục | Loại guard khỏi CSS mới; 18 tổ hợp kiểm tra cả khi force overflow visible |
| Medium | Style input chung tác động checkbox/radio; touch targets nhỏ | Scope input, checkbox/radio18px; control mobile chính44px |
| Medium | Toolbar graph mobile lấy quá nhiều chiều cao | Codex giảm padding/gap, giữ target44px; canvas592px ở390×844, desktop/inspector/fullscreen tests đạt |
| Medium | Theme cũ thắng tokens, selected tracker còn tím/xanh khó đọc | Bridge body và selected state đúng specificity; primary/neutral tokens nhất quán hơn |

Các rule bảo vệ graph dùng biến graph riêng của ứng dụng; đã kiểm tra lại canvas, drawer, lựa chọn node và disposal. Codex cũng bỏ animation margin khi chuyển sang mobile để tránh tràn trong lúc đổi breakpoint.

## Bằng chứng kiểm thử

| Gate | Kết quả |
|---|---|
| `npm --prefix frontend test` | 13/13 pass |
| 7 browser fixtures trực tiếp | `brandtracker-ui`, `research-answer-ui`, `thread-synthesis-ui`, `topic-studio-ui`, `retrieval-snapshot-ui`, `live-research-ui`, `native-three-ui` pass |
| Hội thoại nâng cao | Statistics/retry, score0/unknown, reader50/50/23 comments, branch indentation, deep link và stale response pass |
| Graph workspace | Desktop canvas/docking, drawers/fullscreen, mobile filters/sheet, disposal pass |
| `node frontend/tests/local-stack.cjs` | SQL thật: readiness, account login/CSRF, synthetic seed, tracker persisted, guard scope và mobile pass |
| QC bổ sung | Explore/research/conversations ×390/768/1440 ×light/dark = 18 tổ hợp; không body overflow; assets đủ; drawer/Escape/focus và tracker multiline đạt |
| CSS parser | Cả 4 stylesheet parse/minify bằng Lightning CSS thành công |
| Hợp đồng và runtime | 42 JS unchanged; DOM byte check; `git diff --check` đạt; API/SQL healthy |

Hai fixture legacy hội thoại/graph được chạy qua bản sao tạm ngoài repo, đổi dependency sang Playwright đã có tại `tools/native-search/node_modules` và dùng Chromium thay channel `msedge`. **Giữ nguyên assertions**; không tuyên bố các lệnh legacy nguyên bản chạy được trên mọi máy. Cần chuẩn hóa runner nếu đưa chúng thành CI gate. Không thay file test trong repo trong lô này.

Backend không đổi trong lô UI nên không chạy lại toàn bộ 631 SQL/.NET tests đã pass ở đợt setup trước; Docker rebuild và kiểm tra SQL/browser thực là gate cho thay đổi này. Không chạy nguồn crawler, gọi AI hay checkout thật trong QC.

## Đo tương phản từ computed styles

18 cặp đo qua browser, không chỉ đọc giá trị khai báo. Bảng dưới là một số cặp đại diện; toàn bộ số liệu trong JSON artifacts.

| Cặp | Light | Dark |
|---|---:|---:|
| Body text / canvas |17.15:1|17.77:1|
| Muted / subtle surface |4.93:1|5.42:1|
| Success / success surface |5.21:1|7.68:1|
| Info / info surface |5.57:1|7.35:1|
| Primary tracker button |5.00:1|5.17:1|
| Selected tracker / active nav |5.51:1|7.75:1|
| Inference / inference surface |6.48:1|5.94:1|

Giới hạn: đây là các cặp kiểm tra có chọn lọc, không bảo đảm mọi màu trong tất cả module cũ hoặc biểu đồ đều được audit. Accessibility được kiểm tra bằng focus/keyboard/layout/contrast; chưa chạy audit screen reader đầy đủ.

## Nhận xét thiết kế

Thesis: một workspace yên tĩnh để người phụ trách đọc bằng chứng, nhận diện vấn đề và xem giải pháp có thể kiểm chứng. Sidebar và toolbar quen thuộc, viền mảnh, typography Inter/Geist sẵn có; điểm nhận diện nằm ở cách phân cấp bằng chứng và đề xuất, không thêm KPI giả.

Áp dụng nguyên tắc nền tảng từ skill `apple-design` cho **web app**, không áp đặt quy ước native macOS: `accessibility.md › Vision` — “Strive to meet color contrast minimum standards.”; `layout.md › Visual hierarchy` — nhóm và căn chỉnh nội dung; `generative-ai.md › Best practices` — “Keep people in control.”. Đề xuất vẫn có nhãn và bước kiểm chứng; không giả có lưu CRM hoặc tự thực hiện hành động.

Giữ lại: dẫn chứng gốc, phản chứng, empty/error states, điều hướng bàn phím, light/dark và reduced motion. Cải thiện ở phase CRM tiếp: dùng component/SDK boundary chính thức thay tiếp tục chồng nhiều layer CSS trên frontend cũ.

## Artifacts và giới hạn triển khai

- [Desktop tracker dark](../../artifacts/ui-check/enterprise-batch-01/research-1440-dark.png), [mobile tracker](../../artifacts/ui-check/enterprise-batch-01/research-390-light.png), [mobile drawer dark](../../artifacts/ui-check/enterprise-batch-01/drawer-dark.png).
- [Metrics 18 tổ hợp và contrast](../../artifacts/ui-check/enterprise-batch-01/metrics.json), [run summary + hashes](../../artifacts/ui-check/enterprise-batch-01/run-summary.json).
- Fixtures có dữ liệu phân tích mẫu nằm trong `artifacts/ui-check/topic-studio` và `artifacts/ui-check/research`; chúng không phải kết quả AI trên thương hiệu thật.
- Artifacts bị gitignore, tồn tại tại máy local; không xem chúng là tài liệu sẽ có sau clone mới.

**Twenty app/connector, workspace isolation, shared SSO và AWS chưa được triển khai trong lô UI này.** Kế hoạch kiến trúc ở [Twenty CRM/AWS integration](../plans/2026-11-07-gitnexus-plan-twenty-crm-aws-integration.md). Không dùng đổi giao diện để tuyên bố đã trở thành CRM đa doanh nghiệp. Đây là kết quả của batch 01; luồng CRM lưu thật được nghiệm thu ở [QC batch 02](brandtracker-native-crm-qc-2026-11-07.vi.md).

Kế hoạch GitNexus được pin trước lô UI; working tree đã thay đổi trong giai đoạn thực thi này. Executor của các phase CRM/AWS phải re-anchor provenance trước khi dựa vào context pack.

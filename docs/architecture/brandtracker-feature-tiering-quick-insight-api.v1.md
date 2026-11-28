# BrandTracker — Phân loại Tính năng Cơ bản / Nâng cao & API 1-Click Quick Insight (v1)

> **Phạm vi**: Chuẩn hóa phân tầng tính năng (`core` vs `advanced`), cơ chế Admin bật/tắt & xếp loại động ở runtime, cùng bộ API **1-Click Quick AI Insight** giúp người dùng chỉ cần **bấm vào bài viết** hoặc **bấm 1 nút kêu AI phân tích** là xem được ngay **Insight, vấn đề nằm ở khâu nào (`impactArea`), trích dẫn nguyên văn và giải pháp gợi ý (`ResearchPlaybook`)** — không bắt buộc qua các bước sàng lọc/kiểm duyệt thủ công phức tạp.

---

## 1. Triết lý UX & Nguyên tắc Phân tầng (`Core / Basic` vs `Advanced`)

Qua kiểm toán toàn bộ luồng phân tích trên BrandTracker, rào cản lớn nhất khiến người dùng phổ thông (chủ thương hiệu, quản lý vận hành, CSKH) bị choáng ngợp là:
1. Khi bấm vào một bài thảo luận (`/conversations` -> `#thread`), giao diện cũ hiển thị đồng thời **4 tab ngang** (`Hội thoại`, `Sàng lọc`, `Phân tích`, `Thông tin`), bảng ma trận điểm quy tắc `0–100`, nút xuất JSON thô, đồ thị 2D/3D, và **khóa cứng nút tổng hợp bài viết** cho đến khi người dùng sang tab `Sàng lọc` gắn nhãn từng bình luận rồi đóng băng `ReviewSnapshot`.
2. Trên trang Phân tích (`/explore`), người dùng phải điền biểu mẫu câu hỏi, đối tượng, nguồn, cộng đồng, khoảng thời gian và đọc các thông số kỹ thuật (`Vector RRF`, `LocalDocuments`, `IncompleteSampledComments`, `Token usage`).

### Mô hình 2 Chế độ (`basic` mặc định · `advanced` chuyên sâu)
- **Chế độ Cơ bản (`basic` — Mặc định cho mọi người dùng)**:
  - **Bấm vào bài viết là thấy ngay**:
    1. **Điểm nóng phản ánh cục bộ (`thread.sentimentPulse` · `0 token`)**: Tỷ lệ `Tiêu cực` / `Khen chê đan xen` / `Tích cực`, gợi ý khâu nghi ngờ phát sinh lỗi (`Sản phẩm & Kỹ thuật`, `CSKH & Bảo hành`, `Giá & Thanh toán`, `Vận hành & Giao nhận`, `Truyền thông`) và tối đa 4 bình luận tiêu cực/góp ý nổi bật nhất từ phễu lọc cục bộ.
    2. **Thẻ 1-Click AI Insight ngay đầu bài viết (`thread.quickAiInsight`)**: Nếu bài viết đã có kết quả AI còn hiệu lực, hiển thị ngay danh sách vấn đề + khâu lỗi + trích dẫn nguyên văn + Playbook hành động gợi ý + nút **"Chuyển vào CRM"**. Nếu chưa có, hiển thị **1 nút duy nhất `"Phân tích AI ngay"`** (`POST /api/threads/{id}/quick-insight`) tự động nhận diện thương hiệu của bài viết mà không cần nhập form hay duyệt tay từng dòng bình luận.
  - **Trang Phân tích (`/explore`) 1-Click theo Thương hiệu**:
    - Hiển thị bộ chọn nhanh Thương hiệu (tự chọn thương hiệu chính nếu người dùng chỉ có 1 thương hiệu) + nút **`"AI Phân tích Vấn đề & Giải pháp"`** (`POST /api/research/quick-insight`), trả về ngay danh sách phát hiện kèm nhãn **Vấn đề ở đâu (`impactArea`)**, **Bộ phận phụ trách gợi ý (`suggestedOwnerRole`)**, **Dẫn chứng nguyên văn** và **Playbook hành động**.
  - **Ẩn hoàn toàn các tab/công cụ chuyên viên**: Tab `Sàng lọc` thủ công, Tab `Phân tích từ bản chốt`, Tab `Thông tin kỹ thuật`, bảng điểm quy tắc chi tiết `0–100`, đồ thị mạng 2D/3D (`/graph`), tab kết quả thô (`/collected`), danh mục kỹ thuật nguồn (`/sources`, `/audiences`), bộ lọc phạm vi ngày/nguồn nâng cao và thông số RRF/token.
- **Chế độ Nâng cao (`advanced`)**:
  - Mở khóa toàn bộ các tab kiểm duyệt thủ công (`Sàng lọc`, `Review Snapshot`), bộ lọc khoanh vùng chuyên sâu, thông số kỹ thuật truy hồi, quy tắc từ khóa loại trừ thương hiệu, lịch theo dõi tự động và đồ thị bằng chứng 2D/3D (trừ các mục bị Admin tắt `enabled: false`).
- **Quyền kiểm soát của Admin (`/admin`)**:
  - Bật / tắt hoàn toàn từng tính năng (`enabled: true | false`).
  - Đổi phân loại bất kỳ tính năng không khóa nền tảng giữa **`Chức năng chính (core)`** và **`Nâng cao (advanced)`**.
  - Chọn chế độ mặc định toàn hệ thống (`defaultMode: "basic" | "advanced"`) và cho phép hoặc ẩn công tắc chuyển chế độ trên Header người dùng (`allowUserModeSwitch: true | false`).

---

## 2. Bảng Phân loại 23 Tính năng Chuẩn (`ui-feature-catalog`)

### Nhóm 1: `navigation` — Điều hướng & Không gian làm việc
| Mã (`key`) | Tên hiển thị | Mặc định `tier` | `enabled` | `coreLocked` | Ghi chú hiển thị |
|---|---|---|---|---|---|
| `nav.dashboard` | Tổng quan sức khỏe thương hiệu | `core` | `true` | `true` | `/dashboard` — Khung điều hướng cốt lõi |
| `nav.brands` | Hồ sơ thương hiệu | `core` | `true` | `true` | `/brands` — Bước 1 nhận diện |
| `nav.collect` | Thu thập phản hồi nhanh | `core` | `true` | `true` | `/collect`, `/research` — Bước 2 thu gom |
| `nav.conversations` | Danh sách bài viết & Đọc phản hồi | `core` | `true` | `true` | `/conversations` — Kho bài viết |
| `nav.analysis` | Phân tích AI & Vấn đề thương hiệu | `core` | `true` | `true` | `/explore` — Bước 3 AI Insight |
| `nav.crm` | Bảng xử lý vấn đề CRM | `core` | `true` | `true` | `/crm` — Bước 4 xử lý vấn đề |
| `nav.launcher` | Trung tâm khởi chạy phụ (`/launcher`) | `advanced` | `true` | `false` | Ẩn ở `basic` |
| `nav.collectedRaw` | Tab Kết quả thu thập thô (`/collected`) | `advanced` | `true` | `false` | Ẩn ở `basic` |
| `nav.evidenceGraph` | Đồ thị mạng bằng chứng 2D/3D (`/graph`) | `advanced` | `true` | `false` | Ẩn ở `basic` |
| `nav.audiencesAndSources` | Nhóm cộng đồng & Trạng thái nguồn kỹ thuật | `advanced` | `true` | `false` | `/audiences`, `/sources` — Ẩn ở `basic` |

### Nhóm 2: `conversation` — Chi tiết bài viết & Phản hồi (`#thread`)
| Mã (`key`) | Tên hiển thị | Mặc định `tier` | `enabled` | `surface` | Ghi chú hiển thị |
|---|---|---|---|---|---|
| `thread.quickAiInsight` | 1-Click AI phân tích vấn đề & gợi ý giải pháp ngay trên bài viết | `core` | `true` | `#thread-quick-insight` | Ngay đầu tab Hội thoại chính |
| `thread.sentimentPulse` | Điểm nóng cảm xúc & phản ánh tiêu cực nổi bật (`0 token`) | `core` | `true` | `#thread-sentiment-pulse` | Xem ngay khi bấm mở bài |
| `thread.manualReviewTab` | Tab Sàng lọc & duyệt nhãn thủ công từng bình luận | `advanced` | `true` | `tab:review` | Ẩn ở `basic` |
| `thread.snapshotAnalysisTab` | Tab Phân tích chuyên biệt từ Bản chốt sàng lọc | `advanced` | `true` | `tab:analysis` | Ẩn ở `basic` |
| `thread.propertiesTab` | Tab Thông tin kỹ thuật & Thống kê thu thập | `advanced` | `true` | `tab:properties` | Ẩn ở `basic` |
| `thread.qualityMatrixDetail` | Bảng thang điểm quy tắc chi tiết từng bình luận (`0–100`) | `advanced` | `true` | `#thread-quality` | Ẩn ở `basic` |
| `thread.headerGraphAndExport` | Nút Đồ thị hội thoại 2D/3D & Xuất tệp JSON thô | `advanced` | `true` | `#thread-advanced-actions` | Ẩn ở `basic` |

### Nhóm 3: `analysis` — Trang Phân tích AI & Insight (`/explore`)
| Mã (`key`) | Tên hiển thị | Mặc định `tier` | `enabled` | `surface` | Ghi chú hiển thị |
|---|---|---|---|---|---|
| `analysis.oneClickBrandInsight` | 1-Click AI phân tích tổng thể theo Thương hiệu | `core` | `true` | `#research-quick-insight` | Chọn thương hiệu + 1 nút bấm |
| `analysis.problemLocationAndPlaybook` | Hiển thị khâu phát sinh lỗi, dẫn chứng gốc & Playbook giải pháp CRM | `core` | `true` | `#research-answer-findings` | Nêu rõ vấn đề ở đâu + hành động |
| `analysis.scopeDateSourceFilters` | Bộ lọc khoanh vùng chuyên sâu (Nguồn, Cộng đồng, Ngày tháng, Câu hỏi tùy chỉnh) | `advanced` | `true` | `#research-advanced-filters` | Ẩn hoặc thu gọn vào Nâng cao |
| `analysis.technicalDiagnostics` | Thông số truy xuất kỹ thuật (Vector RRF, Độ phủ nhánh, Token & Lịch sử chạy) | `advanced` | `true` | `#research-technical-diagnostics` | Ẩn ở `basic` |

### Nhóm 4: `collection_brands` — Cấu hình Thương hiệu & Thu thập chuyên sâu
| Mã (`key`) | Tên hiển thị | Mặc định `tier` | `enabled` | `surface` | Ghi chú hiển thị |
|---|---|---|---|---|---|
| `brands.advancedIdentityRules` | Quy tắc nhận diện thương hiệu chuyên sâu (Từ khóa loại trừ, Domain, Kiểm thử mẫu) | `advanced` | `true` | `#brand-advanced-identity` | Ẩn ở `basic` |
| `collect.scheduledWatchAndBatch` | Lịch theo dõi định kỳ tự động, Nhập lô URL & Nhập dữ liệu NDJSON | `advanced` | `true` | `#collect-advanced-watch` | Ẩn ở `basic` |

> [!IMPORTANT]
> **Bất biến tương thích kiểm thử giao diện (`Playwright E2E Invariants`)**:
> 1. `#workspace-primary-nav a` luôn giữ đúng **5 mục điều hướng chính** (`Thương hiệu`, `Thu thập`, `Hội thoại`, `Phân tích`, `CRM`) vì cả 5 mục này đều có `coreLocked: true`.
> 2. Khi `/api/config/public` không trả về object `featureCatalog` hợp lệ (ví dụ trong môi trường test tĩnh `reviewed-conversation-flow-ui.cjs` nơi mock `/api/*` trả về mảng rỗng `[]`), Frontend **giữ nguyên hiển thị mặc định các tab `Hội thoại / Sàng lọc / Phân tích / Thông tin`** và giữ nguyên logic `Tổng hợp bài này` trong `#thread-reviewed-synthesis` để không phá vỡ kiểm thử luồng kiểm duyệt chuyên viên. Khi `featureCatalog` thực tế được tải từ Backend, quy tắc ẩn/hiện theo `enabled` + `tier` (`core` vs `advanced`) được áp dụng đầy đủ.

---

## 3. Đặc tả Endpoint API Danh mục & Phân loại Tính năng

### 3.1. `GET /api/config/public` & `GET /api/feature-catalog` (Public — Không cần đăng nhập)
`GET /api/config/public` nhúng sẵn trường `featureCatalog` (đồng thời có thể đọc độc lập tại `GET /api/feature-catalog`):

```json
{
  "revision": 1,
  "hash": "a94f...",
  "modePolicy": {
    "defaultMode": "basic",
    "allowUserModeSwitch": true
  },
  "sections": [
    {
      "key": "navigation",
      "title": "Điều hướng & Không gian làm việc",
      "description": "...",
      "order": 1
    }
  ],
  "items": [
    {
      "key": "thread.quickAiInsight",
      "section": "conversation",
      "title": "1-Click AI phân tích vấn đề & gợi ý giải pháp ngay trên bài viết",
      "description": "...",
      "tier": "core",
      "enabled": true,
      "order": 110,
      "coreLocked": false,
      "routes": null,
      "surface": "#thread-quick-insight"
    }
  ],
  "summary": {
    "total": 23,
    "coreCount": 10,
    "advancedCount": 13,
    "disabledCount": 0,
    "visibleInBasicCount": 10,
    "visibleInAdvancedCount": 23
  }
}
```

**Quy tắc hiển thị phía Client cho một tính năng `item`**:
```js
function isFeatureVisible(item, currentMode /* 'basic' | 'advanced' */, modePolicy) {
  if (!item || !item.enabled) return false;
  const effectiveMode = modePolicy?.allowUserModeSwitch === false
    ? (modePolicy?.defaultMode || 'basic')
    : (currentMode || modePolicy?.defaultMode || 'basic');
  return effectiveMode === 'advanced' ? true : item.tier === 'core';
}
```

### 3.2. `GET /api/admin/feature-catalog` (Admin + Cookie Auth)
Trả về toàn bộ `kind` (`"ui-feature-catalog"`), `revision`, `hash`, `modePolicy`, `sections`, `items`, `summary` và mảng `history` (50 phiên bản gần nhất kèm `actor`, `createdUtc`, `restoredFrom`).

### 3.3. `PUT /api/admin/feature-catalog` (Admin + `X-CSRF-Token`)
Cho phép Admin cập nhật `modePolicy` và/hoặc gửi danh sách các mục thay đổi `tier` (`"core"` | `"advanced"`), `enabled` (`true` | `false`), `order`:

```json
{
  "expectedRevision": 0,
  "modePolicy": {
    "defaultMode": "basic",
    "allowUserModeSwitch": true
  },
  "items": [
    { "key": "analysis.scopeDateSourceFilters", "tier": "core", "enabled": true },
    { "key": "nav.evidenceGraph", "tier": "advanced", "enabled": false },
    { "key": "thread.manualReviewTab", "tier": "advanced", "enabled": true }
  ]
}
```
- Trả về `409 Conflict` nếu `expectedRevision` lệch với phiên bản hiện tại.
- Trả về `400 Bad Request` nếu cố tắt hoặc hạ cấp một mục `coreLocked: true`.

### 3.4. `POST /api/admin/feature-catalog/rollback` & `POST /api/admin/feature-catalog/reset` (Admin + `X-CSRF-Token`)
- `POST /api/admin/feature-catalog/rollback`: `{ "expectedRevision": 2, "targetRevision": 1 }` — Khôi phục phiên bản đã xuất bản trước đó.
- `POST /api/admin/feature-catalog/reset`: `{ "expectedRevision": 3 }` — Đưa toàn bộ 23 mục và `modePolicy` về cấu hình chuẩn mặc định.

---

## 4. Đặc tả Endpoint API 1-Click Quick AI Insight

### 4.1. `GET /api/threads/{id}/latest-insight` (Member `EvidenceRead` — `0 token`, xem ngay khi bấm mở bài)
Tham số tùy chọn: `?brandId=<guid>&focus=<string>`.
- Tự động xác định đối tượng thương hiệu (`target.focus`, `target.brandId`, `target.resolutionSource`: `"selected-brand"` -> `"matched-post-brand"` -> `"post-topic"` -> `"primary-workspace-brand"` -> `"post-title-fallback"`).
- Trả về đồng thời:
  1. `localSpotlight` (`sourceKind: "local-pre-ai-0-token"`): Điểm nóng cảm xúc từ phễu lọc cục bộ + mô hình ONNX INT8, danh sách khâu nghi ngờ phát sinh vấn đề (`suspectedAreas`: `impactArea`, `areaLabel`, `suggestedOwnerRole`, `commentCount`) và tối đa 4 bình luận tiêu cực/khen-chê nổi bật (`topSignals` kèm `quote` nguyên văn).
  2. `latestAiAnswer`: Kết quả `ResearchAnswer` đã kiểm chứng gần nhất còn tươi (`FreshAsync == true`) của bài viết này (hoặc `null` nếu người dùng chưa chạy AI cho bài này).

```json
{
  "postId": "reddit:t3_vtp_quick1",
  "postTitle": "Trải nghiệm gửi hàng Viettel Post tuần này bị chậm và CSKH khó gọi",
  "source": "reddit",
  "isSyntheticFixture": false,
  "aiReady": true,
  "target": {
    "focus": "Viettel Post",
    "resolutionSource": "matched-post-brand",
    "brandId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "brandName": "Viettel Post"
  },
  "localSpotlight": {
    "sourceKind": "local-pre-ai-0-token",
    "label": "Điểm nóng phản ánh từ phễu lọc cục bộ (xem ngay · 0 token)",
    "observedComments": 38,
    "keptComments": 29,
    "skippedNoise": 9,
    "localSentimentScored": 29,
    "negativeCount": 14,
    "mixedCount": 5,
    "positiveCount": 4,
    "neutralCount": 6,
    "suspectedAreas": [
      {
        "impactArea": "CustomerSupport",
        "areaLabel": "Chăm sóc khách hàng & Bảo hành",
        "suggestedOwnerRole": "Chăm sóc khách hàng (CSKH)",
        "commentCount": 9
      },
      {
        "impactArea": "Operations",
        "areaLabel": "Vận hành & Giao nhận dịch vụ",
        "suggestedOwnerRole": "Vận hành dịch vụ (Operations)",
        "commentCount": 6
      }
    ],
    "topSignals": [
      {
        "contentId": "reddit:t1_vtp_cskh",
        "author": "buyer_dn",
        "sentiment": "Negative",
        "confidence": 0.94,
        "priority": 78,
        "impactArea": "CustomerSupport",
        "areaLabel": "Chăm sóc khách hàng & Bảo hành",
        "quote": "Đơn của mình kẹt 5 ngày chưa giao, gọi tổng đài CSKH khiếu nại 4 cuộc đều báo bận...",
        "permalink": "https://reddit.com/...",
        "publishedUtc": "2026-11-28T03:00:00Z"
      }
    ]
  },
  "latestAiAnswer": null
}
```

### 4.2. `POST /api/threads/{id}/quick-insight` (Member `AnalysisRun` + `X-CSRF-Token`)
Body (tất cả trường đều tùy chọn — gửi `{}` là chạy ngay!):
```json
{
  "brandId": null,
  "focus": null,
  "question": null,
  "requestKey": null
}
```
- Tự động phân giải `target` giống `latest-insight`, khởi chạy toàn bộ phễu lọc 5 tầng Pre-AI -> Tổng hợp LLM -> Kiểm chứng trích dẫn nguyên văn (`VerifyAsync`) -> Sinh Playbook hành động (`RemediationPlaybookBuilder`), và tận dụng cache `ResearchReuse` (`0` lượt trừ hạn mức nếu nội dung bài viết không đổi).
- Trả về `{ postId, target, answer }` trong đó mỗi `answer.findings[i]` chứa đầy đủ:
  - `title`, `observation`, `inference`, `hypothesis`, `validationStep`
  - `evidence[]` & `counterEvidence[]` (trích dẫn nguyên văn + permalink)
  - `playbook`: `{ impactArea, suggestedPriority, suggestedOwnerRole, rootCauseHypothesis, actions[{ title, detail, ownerRole, successMetric }] }` — cho biết chính xác **vấn đề ở đâu** và **giải pháp gợi ý là gì**.

### 4.3. `POST /api/research/quick-insight` (Member `AnalysisRun` + `X-CSRF-Token`)
Body (tất cả trường tùy chọn — gửi `{}` hoặc `{ "brandId": "..." }`):
```json
{
  "brandId": null,
  "focus": null,
  "question": null,
  "source": null,
  "requestKey": null
}
```
- Tự động chọn thương hiệu theo `brandId` -> `focus` -> thương hiệu chính của Workspace -> chủ đề bài thu thập gần nhất, chạy tổng hợp AI trên toàn bộ kho hội thoại còn hiệu lực và trả về `{ target, answer }`.

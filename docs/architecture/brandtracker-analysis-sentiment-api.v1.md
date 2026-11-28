# BrandTracker Multi-Layer Pre-AI Funnel, Local ONNX Sentiment & Remediation Playbook API v1

> **Phiên bản**: `v1.0` (2026-11-28)  
> **Đối tượng sử dụng**: Frontend / UI Engineers (Web Product — Metronic v8.2.0 Bootstrap 5 Demo 10)  
> **Phạm vi**: Các endpoint phân tích hội thoại, phễu lọc đa tầng Pre-AI, cảm xúc cục bộ ONNX INT8 (2 cực tính + tách mệnh đề Mixed), tổng hợp giải pháp khắc phục (`ResearchPlaybook`) và luồng chuyển giao 1-click sang Native CRM.

---

## 1. Quy tắc Kiến trúc & Bảo mật Bắt buộc cho UI

1. **Strict Dual-Template Separation (`AGENTS.md` Rule A)**:
   - Mọi màn hình sản phẩm người dùng (`/dashboard`, `/conversations`, `/problems`, `/research`, `/collected`, `/explore`, `/graph`, `/crm`, `/brands`) **chỉ sử dụng Metronic v8.2.0 Bootstrap 5 Demo 10** (`template-dashboard/demo10/dist/*`, `.symbol`, `ki-duotone`, 3-layer tonal surface `#F4F6FA` → `#FFFFFF` → `#F6F8FC` ở Light mode và `#12131D` → `#1B1D2B` → `#151724` ở Dark mode).
   - **Tuyệt đối không** nhúng CSS hoặc component của Admin Portal (`/admin-v95/*`, `kt-*` Tailwind v4) vào Web Product (và ngược lại).
2. **Xác thực & Chống giả mạo (Session + CSRF)**:
   - Mọi request `/api/*` khi `Business.Enabled = true` dùng cookie phiên đăng nhập; mọi thao tác ghi (`POST`, `PUT`, `DELETE`) bắt buộc gửi header `X-CSRF-Token` lấy từ `GET /api/account/csrf` (hàm helper `api(path, method, body)` trong `frontend/public/core.js` đã tự động đính kèm).
3. **Honest AI & Provenance Invariants**:
   - Kết quả từ mô hình ONNX INT8 cục bộ là **nhãn gợi ý máy học cục bộ (`0` token trả phí)**, không được tự động ghi đè thành nhãn duyệt của con người (`origin: "human"`).
   - Các đề xuất giải pháp (`finding.hypothesis`, `finding.playbook`) luôn phải hiển thị rõ là **giải pháp đề xuất dựa trên bằng chứng thu thập — cần kiểm chứng**, và chỉ lưu vào CRM sau khi người dùng xác nhận trong hộp thoại kiểm tra.
   - Đảm bảo WCAG AA (`>= 4.5:1`), cỡ chữ `>= 12px` và vùng chạm mobile `>= 44x44px` (`@media (max-width: 640px)`).

---

## 2. Danh mục Endpoint & Hợp đồng JSON

### 2.1. Trạng thái Hệ thống & Sức khỏe Sidecar Cảm xúc ONNX
#### `GET /api/status`
Kiểm tra trạng thái toàn bộ các tầng xử lý, bao gồm sidecar cảm xúc cục bộ `localSentiment` (`5CD-AI/Vietnamese-Sentiment-visobert` + `cardiffnlp/twitter-roberta-base-sentiment-latest` lượng tử hóa Dynamic INT8).

**Response `200 OK` (trích đoạn các trường phân tích):**
```json
{
  "analysisMode": "rule-signals-only | structured-evidence-extraction",
  "externalAiEnabled": false,
  "localSemantic": {
    "configured": false,
    "ready": false,
    "state": "Disabled | Ready | Starting | Unavailable | Timeout",
    "checkedUtc": "2026-11-28T03:40:00Z",
    "validUntilUtc": "2026-11-28T03:40:15Z",
    "scope": "worker-health-not-corpus-coverage"
  },
  "localSentiment": {
    "configured": true,
    "ready": true,
    "state": "Ready | Disabled | Starting | Unavailable | Unauthorized | ModelMismatch | Timeout",
    "checkedUtc": "2026-11-28T03:40:00Z",
    "validUntilUtc": "2026-11-28T03:40:15Z",
    "scope": "worker-health-not-sentiment-coverage"
  }
}
```
- **Gợi ý hiển thị UI**: Khi `localSentiment.ready === true`, hiển thị huy hiệu trạng thái xanh (`ONNX INT8 Sẵn sàng · 0 token`); nếu `Disabled` hoặc `Unavailable`, hệ thống tự động fallback về tầng quy tắc từ vựng (`PositiveCue` / `NegativeCue` / `MixedCue`) mà không gây lỗi giao diện.

---

### 2.2. Thang Chất lượng Bình luận & Phễu Lọc Đa Tầng Pre-AI
#### `GET /api/threads/{postId}/comment-quality?offset=0`
Đánh giá toàn bộ bình luận khả dụng của một hội thoại qua 4 tầng lọc trước AI:
1. Lọc nhiễu MXH Việt Nam (`SignalFilter`: chấm hóng, spam tương tác/giveaway, link affiliate).
2. Gom nhóm gần trùng ngữ nghĩa E5 (`cosine >= 0.93`).
3. Chấm cảm xúc 2 cực tính + vùng đệm + tách mệnh đề đối lập bằng ONNX INT8 cục bộ (`CorpusSentimentIndex`).
4. Chấm điểm ưu tiên đọc & trích xuất (`0..100`).

- **Query params**: `offset` (`0..5000`, mặc định `0`, mỗi trang tối đa `50` bình luận).
- **Errors**: `400` (`InvalidQualityPage`), `404` (bài viết không tồn tại hoặc không có quyền đọc), `409` (`ThreadScopeTooLarge` nếu vượt 5.000 bình luận).

**Response `200 OK`:**
```json
{
  "postId": "fixture:t3_demo",
  "version": "comment-quality-v2",
  "policyHash": "a1b2c3d4...",
  "status": "heuristic-unvalidated",
  "observed": 42,
  "assessable": 35,
  "contextMissing": 2,
  "repeatedComments": 3,
  "concreteCandidates": 18,
  "localSentimentCount": 35,
  "funnel": {
    "observed": 42,
    "skippedNoise": 5,
    "contextOnly": 2,
    "eligibleKeep": 35,
    "semanticDuplicates": 3,
    "localSentimentScored": 35,
    "negative": 19,
    "positive": 6,
    "mixed": 5,
    "neutral": 5
  },
  "snapshot": "sha256-thread-fingerprint",
  "offset": 0,
  "nextOffset": null,
  "items": [
    {
      "preview": "Giao diện đẹp nhưng khâu giao hàng quá chậm, gọi tổng đài 3 lần không ai nghe máy.",
      "assessment": {
        "contentId": "fixture:t1_c1",
        "postId": "fixture:t3_demo",
        "priority": 86,
        "value": "Candidate",
        "sentiment": "Mixed",
        "roles": ["pain-candidate", "experience-candidate"],
        "specificity": 3,
        "experience": 2,
        "reasoning": 1,
        "actionability": 1,
        "contextComplete": true,
        "engagementCount": 14,
        "replyCount": 2,
        "reasons": [
          "first-person-context",
          "cost-or-time-detail",
          "local-sentiment-negative",
          "local-sentiment-clause-mixed"
        ],
        "method": "comment-quality-v2",
        "binaryPolarity": "Negative",
        "confidence": 0.994,
        "clauseMixed": true,
        "semanticDuplicateGroup": null
      }
    }
  ]
}
```
- **Lưu ý quan trọng cho UI**:
  - `assessment.sentiment`: Khi có ONNX trả về `"Negative" | "Positive" | "Mixed" | "Neutral" | "Unknown"`; khi chạy thuần quy tắc trả về `"NegativeCue" | "PositiveCue" | "MixedCue" | "Unknown"`.
  - `assessment.binaryPolarity`: `"Negative" | "Positive" | null` (quy chiếu 2 cực tính để tính tỷ lệ khen/chê trực quan).
  - `assessment.clauseMixed === true`: Bình luận có liên từ đối lập (`nhưng`, `tuy nhiên`, `but`...) vừa khen vừa chê — rất quan trọng để highlight cho chuyên viên đọc kỹ vế phàn nàn.
  - `assessment.reasons` bổ sung các mã mới: `"near-duplicate-semantic-group"`, `"local-sentiment-negative"`, `"local-sentiment-positive"`, `"local-sentiment-clause-mixed"`.

---

### 2.3. Kiểm duyệt Phản hồi theo Thương hiệu kèm Gợi ý ONNX
#### `GET /api/threads/{postId}/review?brandId={brandGuid}&offset=0`
Trả về danh sách bình luận để chuyên viên kiểm duyệt trước khi tổng hợp bằng chứng hoặc đưa vào CRM.

**Response `200 OK`:**
```json
{
  "brandId": "11111111-2222-3333-4444-555555555555",
  "brandName": "Brand X",
  "total": 12,
  "availableComments": 12,
  "selectionIds": null,
  "offset": 0,
  "limit": 50,
  "counts": {
    "included": 4,
    "excluded": 2,
    "needsReview": 6,
    "stale": 0
  },
  "rows": [
    {
      "id": "fixture:t1_c1",
      "author": "user_01",
      "text": "Đóng gói kỹ nhưng sản phẩm bị lỗi nguồn ngay ngày đầu.",
      "revision": 0,
      "sourceRevision": "64-hex-observation-hash",
      "stale": false,
      "decision": "NeedsReview",
      "relevance": "Uncertain",
      "sentiment": "Unknown",
      "intent": "Unknown",
      "aspect": "",
      "tags": [],
      "note": "",
      "origin": "source",
      "contextOnly": false,
      "suggestedSentiment": "Mixed",
      "suggestedBinaryPolarity": "Negative",
      "suggestedConfidence": 0.991,
      "suggestedClauseMixed": true,
      "suggestedNeedsReview": true
    }
  ]
}
```
- **Bất biến bắt buộc (`FeedbackReviewTests` & `crm-intake-ui.cjs`)**:
  - `row.sentiment` luôn là `"Unknown"` khi `row.origin === "source"` (chưa được người thật lưu qua `PUT /api/threads/{postId}/review`).
  - Giao diện hiển thị gợi ý từ `suggestedSentiment`, `suggestedBinaryPolarity`, `suggestedConfidence`, `suggestedClauseMixed` dưới dạng huy hiệu gợi ý hoặc nút "Áp dụng gợi ý" (khi người dùng bấm mới điền vào `<select>` và đánh dấu form dirty để người dùng bấm **Lưu thay đổi**).

---

### 2.4. Tổng hợp Nghiên cứu Vấn đề, Phễu Cảm xúc & Playbook Giải pháp
#### `POST /api/research/plan`
Kiểm tra phạm vi câu hỏi miễn phí (`0` token, không trừ lượt):
- **Body**: `{ "q": "Khách hàng đang gặp lỗi gì khi thanh toán và giao hàng?", "mode": "feedback", "focus": "Brand X", "source": null, "community": null, "from": null, "to": null, "postIds": null, "reviewSnapshotId": null }`

#### `POST /api/research/answers`
Thực thi chuỗi lọc đa tầng → chọn ứng viên → tổng hợp AI → kiểm chứng trích dẫn nguyên văn (`VerifyAsync`) → sinh **Playbook giải pháp khắc phục (`ResearchPlaybook`)**.
- **Body**: `{ "question": { ... }, "requestKey": "<uuid>" }`
- **Lịch sử & đọc lại**:
  - `GET /api/research/history?offset=0&kind=all`
  - `GET /api/research/answers/{answerGuid}`

**Response `200 OK` (`ResearchAnswer`):**
```json
{
  "id": "88888888-9999-4444-aaaa-bbbbbbbbbbbb",
  "status": "answered",
  "overview": "Người dùng ghi nhận tình trạng trễ giao hàng và lỗi hoàn tiền lặp lại ở nhiều hội thoại.",
  "coverage": {
    "availablePosts": 15,
    "catalogPosts": 15,
    "selectedPosts": 6,
    "availableComments": 240,
    "sampledComments": 48,
    "sentiment": {
      "assessedComments": 180,
      "localModelScored": 180,
      "negative": 92,
      "positive": 31,
      "mixed": 24,
      "neutral": 33,
      "skippedNoise": 18,
      "brandExcluded": 7
    }
  },
  "findings": [
    {
      "title": "Chậm hoàn tiền sau khi hủy đơn lỗi",
      "conversations": 4,
      "observation": "Nhiều bình luận phản ánh phải chờ hơn 10 ngày làm việc vẫn chưa nhận lại tiền hoàn.",
      "inference": "Quy trình đối soát hoàn tiền giữa cổng thanh toán và bộ phận CSKH đang thiếu bước tự động cập nhật trạng thái.",
      "hypothesis": "Thiết lập SLA hoàn tiền tự động trong 48 giờ và gửi thông báo trạng thái từng bước cho khách hàng.",
      "validationStep": "Theo dõi tỷ lệ khiếu nại hoàn tiền quá hạn trong 14 ngày sau khi áp dụng SLA mới.",
      "evidence": [
        {
          "contentId": "yt:c_102",
          "postId": "yt:v_10",
          "source": "youtube",
          "permalink": "https://www.youtube.com/watch?v=...",
          "publishedUtc": "2026-11-25T08:00:00Z",
          "quote": "Hủy đơn do shop giao sai mẫu mà 12 ngày rồi chưa thấy hoàn tiền về thẻ."
        }
      ],
      "counterEvidence": [],
      "playbook": {
        "impactArea": "Pricing",
        "suggestedPriority": "High",
        "suggestedOwnerRole": "Tài chính & Quản lý sản phẩm",
        "actions": [
          {
            "title": "Thiết lập SLA hoàn tiền tự động trong 48 giờ và gửi thông báo trạng thái từng bước",
            "notes": "Đối chiếu từ 4 hội thoại (1 dẫn chứng nguyên văn).",
            "suggestedRole": "Tài chính & Quản lý sản phẩm",
            "verificationMetric": "Theo dõi tỷ lệ khiếu nại hoàn tiền quá hạn trong 14 ngày sau khi áp dụng SLA mới."
          },
          {
            "title": "Đo lường & kiểm chứng lại trên phản hồi thu thập mới",
            "notes": "Chạy lại truy vấn BrandTracker sau khi triển khai để kiểm tra tỷ lệ phản hồi tiêu cực có giảm thực tế hay không.",
            "suggestedRole": "Phân tích thương hiệu",
            "verificationMetric": "Theo dõi tỷ lệ khiếu nại hoàn tiền quá hạn trong 14 ngày sau khi áp dụng SLA mới."
          }
        ]
      }
    }
  ],
  "dataGaps": [],
  "usage": {
    "calls": 2,
    "inputTokens": 4120,
    "outputTokens": 980,
    "embeddingRequests": 0,
    "incomplete": false
  },
  "asOfUtc": "2026-11-28T03:40:00Z",
  "replayed": false
}
```

- **Enum `playbook.impactArea`**: `"Product" | "Operations" | "CustomerSupport" | "Pricing" | "Communication"`.
- **Enum `playbook.suggestedPriority`** (khớp 1-1 với Native CRM `CaseInput.priority`): `"Critical" | "High" | "Normal" | "Low"`.

---

### 2.5. Chuyển Giao 1-Click từ Playbook Giải pháp sang Native CRM
Khi người dùng bấm **"Đưa vào xử lý vấn đề (CRM)"** trên một `finding`, UI mở `<dialog>` cho phép chọn thương hiệu (`GET /api/crm/brands`), chỉnh sửa tiêu đề/mức ưu tiên/checklist hành động rồi gọi tuần tự các endpoint CRM hiện hữu (xem chi tiết tại [brandtracker-crm-api.v1.md](./brandtracker-crm-api.v1.md)):
1. `PUT /api/crm/cases/{caseUuid}` với `{ brandId, title, description, stage: "New", priority: finding.playbook.suggestedPriority, dueDate: null, resolution: "", revision: 0 }`
2. `PUT /api/crm/cases/{caseUuid}/actions/{actionUuid}` cho từng `playbook.actions[i]` được tick chọn (`status: "Todo"`, `revision: 0`)
3. `PUT /api/crm/cases/{caseUuid}/evidence/{evidenceUuid}` cho từng `finding.evidence[i]` (`revision: 0`)

---

### 2.6. Tổng quan Dashboard Analytics & Độ phủ Cảm xúc Cục bộ
#### `GET /api/dashboard/overview?days=14`
- **Query params**: `days` nhận `7`, `14`, hoặc `30` (ngoài tập này trả `400`).
- **Trường mới `sentiment` (`DashboardSentimentOverview`)**:
```json
{
  "storedPosts": 24,
  "storedComments": 680,
  "sentiment": {
    "scoredComments": 642,
    "negative": 280,
    "positive": 165,
    "mixed": 74,
    "neutral": 123,
    "needsReview": 96,
    "filteredNoiseComments": 38
  }
}
```
- **Gợi ý thiết kế Widget Analytics trên `/dashboard`, `/problems`, `/conversations` và `/explore`**:
  - Hiển thị biểu đồ thanh phân tầng / phễu chuyển đổi (Pre-AI Filter Funnel: `Tổng bình luận thu thập` → `Loại nhiễu MXH` → `Đánh giá ONNX cục bộ` → `Tín hiệu ưu tiên đưa vào AI`), kèm tỷ lệ 2 cực tính (`Tiêu cực` + `Khen chê đan xen` so với `Tích cực` + `Trung tính`) và huy hiệu số bình luận `needsReview` cần chuyên viên kiểm tra.

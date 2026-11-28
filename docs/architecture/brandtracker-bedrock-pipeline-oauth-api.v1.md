# BrandTracker Amazon Bedrock, Multi-Layer Pipeline Admin Config & Google/GitHub OAuth2 API v1

> **Phiên bản**: `v1.0` (2026-11-28)  
> **Đối tượng sử dụng**:
> - **Web Product UI Engineers** (`template-dashboard/demo10/dist/*` — Metronic v8.2.0 Bootstrap 5 Demo 10): Màn hình Đăng nhập (`/sign-in`), Đăng ký (`/sign-up`), Hồ sơ tài khoản (`/account` — liên kết/gỡ tài khoản Google & GitHub).
> - **Admin Portal UI Engineers** (`Metronic v9.5.0 Tailwind v4 Demo 10` — `frontend/admin/src/*`): Trung tâm Cấu hình Amazon Bedrock & AI (`/admin/system-config`), Cấu hình 5 Tầng Lọc Pre-AI & Mô phỏng trực tiếp (`/api/admin/pipeline-config`), và Cấu hình Cổng Đăng nhập OAuth Google/GitHub (`/api/admin/oauth-gateways`).

---

## 1. Quy tắc Phân tách Giao diện Bắt buộc (`AGENTS.md`)

1. **Web Product (`/sign-in`, `/sign-up`, `/account`, `/dashboard`, `/problems`, `/conversations`)**:
   - Chỉ sử dụng **Metronic v8.2.0 Bootstrap 5 Demo 10** (`/assets/media/svg/brand-logos/google-icon.svg`, `/assets/media/svg/brand-logos/github-1.svg` hoặc `/assets/media/svg/social-logos/google.svg` + `.btn.btn-flex.btn-outline` chuẩn trang `authentication/layouts/corporate/sign-in.html` trong `template-dashboard/demo10/dist/`).
2. **Admin Portal (`/admin/*`)**:
   - Chỉ sử dụng **Metronic v9.5.0 Tailwind CSS v4 Demo 10** (`kt-card`, `kt-btn`, `kt-input`, `kt-select`, `kt-switch`, `kt-badge`, Hexagon SVG badges & `/admin-v95/*`).

---

## 2. Đăng nhập & Liên kết Tài khoản bằng Google và GitHub (OAuth 2.0 + PKCE `S256`)

### 2.1. Kiểm tra trạng thái bật/tắt nút Google & GitHub (Public)
#### `GET /api/account/oauth/providers`
*(Cũng được nhúng sẵn trong trường `oauth` của `GET /api/config/public`)*

**Response `200 OK`:**
```json
{
  "enabled": true,
  "registrationEnabled": true,
  "google": {
    "enabled": true,
    "label": "Google"
  },
  "github": {
    "enabled": true,
    "label": "GitHub"
  }
}
```
- **Hành vi UI trên `/sign-in` và `/sign-up`**:
  - Khi `google.enabled === true` hoặc `github.enabled === true`, hiển thị cụm nút **"Tiếp tục với Google"** / **"Tiếp tục với GitHub"** phía trên dải phân cách `"Hoặc dùng email công việc"`.
  - Khi bấm nút, điều hướng toàn trang (`window.location.assign(...)` — **không dùng `fetch`/`XHR`** vì đây là luồng OAuth redirect `302`):
    - Đăng nhập / Đăng ký: `/api/account/oauth/google/start?returnUrl=/dashboard` hoặc `/api/account/oauth/github/start?returnUrl=/dashboard`
    - Liên kết thêm vào tài khoản đang đăng nhập (từ trang `/account`): `/api/account/oauth/google/start?mode=link&returnUrl=/account`
  - **Xử lý thông báo trên URL sau callback**:
    - Nếu URL có `?oauthError=<code>`, hiển thị thông báo thân thiện bằng tiếng Việt rồi xóa query khỏi thanh địa chỉ (`history.replaceState`):
      - `access_denied`: `"Bạn đã hủy xác thực đăng nhập mạng xã hội."`
      - `invalid_state`: `"Phiên xác thực OAuth đã hết hạn. Vui lòng thử lại."`
      - `unverified_email`: `"Tài khoản Google/GitHub cần có địa chỉ email đã xác minh."`
      - `account_disabled`: `"Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên."`
      - `registration_closed`: `"Hệ thống hiện tạm đóng đăng ký tài khoản mới."`
      - `already_linked_elsewhere`: `"Tài khoản mạng xã hội này đã được liên kết với một người dùng khác."`
      - `provider_not_configured` / `exchange_failed`: `"Cổng đăng nhập chưa sẵn sàng. Vui lòng đăng nhập bằng email hoặc thử lại sau."`
    - Nếu URL trên `/account` có `?oauthLinked=google|github`, hiển thị thông báo thành công: `"Đã liên kết tài khoản Google/GitHub thành công."`

---

### 2.2. Quản lý tài khoản mạng xã hội đã liên kết (Authenticated Member — `/account`)
#### `GET /api/account/external-logins`
**Response `200 OK`:**
```json
{
  "items": [
    {
      "provider": "google",
      "email": "user@company.vn",
      "displayName": "Nguyễn Văn A",
      "avatarUrl": "https://lh3.googleusercontent.com/...",
      "createdUtc": "2026-11-28T04:00:00Z",
      "lastLoginUtc": "2026-11-28T04:10:00Z"
    }
  ]
}
```

#### `DELETE /api/account/external-logins/{provider}`
- `provider`: `"google"` hoặc `"github"`. Yêu cầu header `X-CSRF-Token`.
- **Response**: `204 No Content` (hoặc `404` nếu chưa liên kết).

---

### 2.3. Cấu hình Cổng OAuth Google & GitHub cho Admin (`/admin/*`)
#### `GET /api/admin/oauth-gateways`
Trả về trạng thái cấu hình và **Callback URL chính xác** để Admin sao chép dán vào Google Cloud Console / GitHub Developer Settings.

**Response `200 OK`:**
```json
{
  "publicBaseUrl": "",
  "googleEnabled": true,
  "googleReady": true,
  "googleClientId": "123456-abc.apps.googleusercontent.com",
  "hasGoogleClientSecret": true,
  "googleSecretHint": "GOCS••••5678",
  "googleCallbackUrl": "https://app.brandtracker.vn/api/account/oauth/google/callback",
  "gitHubEnabled": true,
  "gitHubReady": true,
  "gitHubClientId": "Iv1.987654321",
  "hasGitHubClientSecret": true,
  "gitHubSecretHint": "ghs_••••9999",
  "gitHubCallbackUrl": "https://app.brandtracker.vn/api/account/oauth/github/callback",
  "revision": 2
}
```

#### `PUT /api/admin/oauth-gateways`
Yêu cầu Admin + `X-CSRF-Token`. Mật khẩu bí mật được mã hóa bằng DataProtection trên SQL.
```json
{
  "publicBaseUrl": "",
  "googleEnabled": true,
  "googleClientId": "123456-abc.apps.googleusercontent.com",
  "googleClientSecret": "GOCSPX-...",
  "clearGoogleClientSecret": false,
  "gitHubEnabled": true,
  "gitHubClientId": "Iv1.987654321",
  "gitHubClientSecret": "ghs_...",
  "clearGitHubClientSecret": false
}
```
*(Để giữ nguyên ClientSecret đã lưu mà không nhập lại, gửi `googleClientSecret: ""` và `clearGoogleClientSecret: false`.)*

---

## 3. Tích hợp & Cấu hình Amazon Bedrock cho Admin

### 3.1. Danh mục Mô hình & Inference Profile Amazon Bedrock Khuyến nghị
#### `GET /api/admin/bedrock/catalog`
Trả về danh sách AWS Regions (`ap-southeast-1`, `us-east-1`...), 3 phương thức xác thực (`iam`, `sigv4-keys`, `bearer`), các Cross-Region Inference Profile (`apac.anthropic.claude-3-5-sonnet-20241022-v2:0`, `apac.amazon.nova-pro-v1:0`, `apac.amazon.nova-lite-v1:0`, `us.meta.llama3-3-70b-instruct-v1:0`) và mô hình Vector (`amazon.titan-embed-text-v2:0`, `cohere.embed-multilingual-v3`) để Admin chọn nhanh 1-click trên UI mà không sợ gõ sai mã model.

### 3.2. Các trường mở rộng trong nhóm `providers` (`GET /api/admin/system-config` & `POST /api/admin/intelligence-config/{validate,draft,publish,rollback}`)
Ngoài 17 trường cơ bản, nhóm `providers` nay trả về và chấp nhận đầy đủ các trường chuyên sâu cho Amazon Bedrock:
- `extractionRegion` (`string`): VD `"ap-southeast-1"`, `"us-east-1"` (để trống tự lấy `AWS_REGION`).
- `extractionApiKeyMode`: Hỗ trợ `"keep"`, `"replace"`, `"clear"` và **`"iam"`** (khi `extractionProvider === "Bedrock"`, dùng IAM Task Role / EC2 Role / `~/.aws/credentials` mà không cần khóa tĩnh; hoặc `"replace"` với `AKIA...:Secret[:SessionToken]` hoặc Bedrock Bearer API Key dài tới `1500` ký tự).
- `embeddingRegion` (`string`), `embeddingDimensions` (`0 | 256 | 512 | 1024` cho Titan Embeddings v2).
- `bedrockStructuredMode`: `"auto" | "tool-strict" | "tool-any" | "json-schema"` (tự động tương thích cả Claude, Amazon Nova và Llama/DeepSeek/Mistral).
- `bedrockPromptCaching` (`boolean`): Gắn `cachePoint` giảm tới 85% chi phí input token cho system prompt trên Bedrock.
- `bedrockGuardrailId` (`string`) & `bedrockGuardrailVersion` (`string`, VD `"1"` hoặc `"DRAFT"`): Gắn Amazon Bedrock Guardrails trực tiếp vào Converse API.

### 3.3. Kiểm tra Kết nối AI / Bedrock Trực tiếp (Live Probe)
#### `POST /api/admin/intelligence-config/probe`
Kiểm tra thật kết nối SigV4 / IAM / API Key tới Bedrock, OpenAI hoặc Gemini (cả mô hình phân tích và mô hình vector) trước khi xuất bản cấu hình (`0` trừ hạn mức khách hàng).
- **Body**: `{ "values": { ... }, "probeEmbedding": true }` *(nếu `values` là `null`, kiểm tra cấu hình đang xuất bản hiện hành)*.
- **Response `200 OK`**:
```json
{
  "extraction": {
    "ok": true,
    "provider": "Bedrock",
    "model": "apac.amazon.nova-pro-v1:0",
    "region": "ap-southeast-1",
    "authMode": "iam-or-ambient",
    "latencyMs": 640,
    "selectedCount": 1
  },
  "embedding": {
    "ok": true,
    "provider": "Bedrock",
    "model": "amazon.titan-embed-text-v2:0",
    "region": "ap-southeast-1",
    "dimensions": 1024,
    "latencyMs": 210
  }
}
```

---

## 4. Cấu hình Đầy đủ 5 Tầng Lọc Pre-AI & Trình Mô phỏng Trực tiếp cho Admin

#### `GET /api/admin/pipeline-config`
Trả về `{ group, policy, runtime: { localSentiment, localSemantic } }` chứa đầy đủ 21 tham số cấu hình chia theo **5 tầng xử lý**:
1. **Tầng 1 — Lọc nhiễu MXH**: `filterPlaceholders`, `filterGiveawaySpam`, `filterAffiliatePromo`, `minMeaningfulChars`
2. **Tầng 2 — Đối chiếu thực thể thương hiệu**: `enforceApprovedBrandProfile`, `retainAmbiguousBrandMentions`
3. **Tầng 3 — Gom trùng ngữ nghĩa E5**: `semanticDedupeEnabled`, `semanticDedupeCosineThreshold`
4. **Tầng 4 — Cảm xúc cục bộ ONNX INT8 & Cổng tiết kiệm LLM**: `localSentimentEnabled`, `polarityDeadzoneMargin`, `minPolarizedConfidence`, `clauseMixedSplittingEnabled`, `negativePriorityBoost`, `clauseMixedPriorityBoost`, `skipPurePraiseInExtraction`, `praiseSkipMinConfidence`
5. **Tầng 5 — Tổng hợp AI & Playbook Giải pháp**: `maxCandidatePosts`, `maxSampledComments`, `verifyCitationsStrict`, `generatePlaybooks`, `maxPlaybookActionsPerFinding`

#### Các thao tác quản trị vòng đời cấu hình (Revision + Audit + Rollback):
- `POST /api/admin/pipeline-config/validate` — Body: `{ "expectedRevision": 0, "values": { ... } }`
- `POST /api/admin/pipeline-config/draft` — Lưu bản nháp
- `POST /api/admin/pipeline-config/publish` — Xuất bản áp dụng ngay cho lượt phân tích mới
- `POST /api/admin/pipeline-config/rollback` — Body: `{ "expectedRevision": 2, "targetRevision": 1 }`

#### `POST /api/admin/pipeline-config/preview` — Mô phỏng Phễu Lọc 5 Tầng Thời Gian Thực (`0` token trả phí)
Admin nhập thử các câu bình luận tiếng Việt/Anh và bộ tham số đang chỉnh để xem ngay từng câu đi qua Tầng 1 → Tầng 4 (chấm ONNX thật + hiệu chỉnh ngưỡng 2 cực tính/dead-zone/tách mệnh đề) → Tầng 5 (điểm ưu tiên & quyết định có bỏ qua gọi LLM trả phí hay không):
```json
{
  "values": {
    "filterPlaceholders": true,
    "polarityDeadzoneMargin": 0.12,
    "clauseMixedSplittingEnabled": true,
    "skipPurePraiseInExtraction": true
  },
  "postTitle": "Đánh giá dịch vụ giao hàng Brand X",
  "samples": [
    { "id": "s1", "text": "chấm hóng ." },
    { "id": "s2", "text": "Đóng gói đẹp nhưng giao hàng trễ 5 ngày, gọi hotline không ai bắt máy." },
    { "id": "s3", "text": "Sản phẩm tuyệt vời, rất hài lòng!" }
  ]
}
```

# Nghiên cứu Đối chuẩn & Nâng cấp Xử lý Dữ liệu Bài viết → Trích xuất Vấn đề → Đề xuất Giải pháp Thực tế (BrandTracker)

> **Ngày thực hiện**: `28/11/2026`  
> **Phạm vi**: Nâng cấp tầng xử lý dữ liệu bài viết & bình luận công khai, phân loại khía cạnh thương hiệu (ABSA), nhận diện cụm vấn đề thực tế (`PostIssueDiagnostics`), gợi ý giải pháp 3 giai đoạn (`3-Horizon Remediation Playbook`), Radar vấn đề toàn kho (`GET /api/insights/issue-radar`) và trải nghiệm Web Product trên khung **Metronic v8.2.0 Demo 10**.

---

## 1. Đối chuẩn Chi tiết với các Sản phẩm Nổi tiếng tại Việt Nam & Thế giới

### 1.1. Nhóm Nền tảng Dẫn đầu tại Việt Nam (Social Listening & Reputation Intelligence)

| Nền tảng tham chiếu | Điểm mạnh cốt lõi trong xử lý bài viết & sự cố khách hàng | Bài học chuyển hóa trực tiếp vào BrandTracker |
|---|---|---|
| **YouNet Media (`SocialHeat` & `YouNet AM`)** | - **Aspect-Based Sentiment Analysis (ABSA)**: Tách phản hồi theo các thuộc tính kinh doanh thực tế (*Sản phẩm, Giá cả, Dịch vụ CSKH, Giao nhận/Vận hành, Truyền thông/KOL*) thay vì chỉ chấm Tích cực/Tiêu cực chung chung.<br>- **Mô hình xử lý "Trước – Trong – Sau"**: Gắn vấn đề với kịch bản hành động theo từng giai đoạn (Phản hồi tức thời → Khắc phục vận hành → Đo lường lại thảo luận).<br>- **Lọc thảo luận nhiễu (Relevant Discussion)**: Tách minigame, chấm hóng, affiliate khỏi phản ánh thật của người dùng. | - Chuẩn hóa ma trận **5 Khâu vận hành × 11 Mẫu vấn đề cụ thể (Issue Archetypes)** phù hợp doanh nghiệp B2C/Dịch vụ/Công nghệ Việt Nam.<br>- Nâng cấp Playbook giải pháp thành **3 giai đoạn hành động thực tế**: *(1) Xử lý & Phản hồi 24–48h · (2) Khắc phục nguyên nhân gốc · (3) Chỉ số kiểm chứng sau 7–14 ngày*. |
| **Kompa.ai (`Kompa Brand Health & 3D Negative Risk`)** | - **Mô hình rủi ro tiêu cực 3 chiều (3D Negative Risk)**: Kết hợp *mức độ gay gắt ngôn từ* + *tác động thiệt hại (tiền/thời gian/an toàn)* + *độ lan tỏa bài đăng gốc (tâm chấn)* để xếp hạng ưu tiên xử lý.<br>- **Xác định "Tâm chấn" (Hotspot Posts)**: Chỉ ra ngay bài đăng gốc nào đang tập trung nhiều bức xúc nhất để đội CSKH/PR ưu tiên kiểm tra trước. | - Xây dựng bộ chấm mức ưu tiên minh bạch (`Critical / High / Normal / Low`) kèm danh sách `riskSignals` giải thích rõ vì sao vấn đề cần ưu tiên (ví dụ: *Xuất hiện ngay từ bài đăng gốc*, *Có thiệt hại chi phí/thời gian*, *Lặp lại ở nhiều người bình luận*).<br>- Bổ sung danh sách **Bài viết tâm chấn (`hotspotPosts`)** trên Radar Phân tích (`/explore`) và nhãn tín hiệu vấn đề ngay trên thẻ bài viết (`/conversations`). |
| **Reputa (`Viettel AI`) & Buzzmetrics (`BSI`)** | - **Xử lý tiếng Việt mạng xã hội**: Chuẩn hóa teencode, từ viết tắt và đặc biệt là các câu **khen chê đan xen** (*"đóng gói kỹ nhưng giao quá trễ"*) — nơi phần sau chữ *"nhưng/tuy nhiên"* mới là nỗi đau thực tế của khách hàng.<br>- **Phân tích đồng thời Bài đăng gốc (Root Post) + Bình luận**: Nhiều bài "bóc phốt" trên Facebook Group, VOZ, Reddit, Threads chứa toàn bộ chi tiết sự cố ở thân bài đăng gốc dù mới có rất ít bình luận. | - Khắc phục triệt để điểm mù cũ: phân tích hợp nhất **cả Tiêu đề/Thân bài đăng gốc (`post.Title + post.Body`) lẫn cây bình luận (`comments`)** để bài viết mới đăng (0–2 bình luận) vẫn trích xuất được ngay vấn đề, dẫn chứng nguyên văn và hướng xử lý. |

---

### 1.2. Nhóm Nền tảng Dẫn đầu Thế giới (Customer Feedback Intelligence & Closed-Loop VoC)

| Nền tảng tham chiếu | Điểm mạnh cốt lõi trong trích xuất vấn đề & giải pháp | Bài học chuyển hóa trực tiếp vào BrandTracker |
|---|---|---|
| **Enterpret** *(Unified Feedback Intelligence)* | - **Taxonomy 2 tầng (`Impact Area → Specific Issue Archetype`)**: Không dừng ở nhãn rộng "Operations", mà chỉ thẳng *"Giao hàng chậm / kẹt kho"* hay *"Đóng gói móp méo / giao sai mẫu"*.<br>- **Hiển thị mẫu số minh bạch (`n / N`) & Workarounds**: Ghi nhận rõ khách hàng đã tự thử cách khắc phục nào (*attempted workarounds*). | - Mỗi thẻ vấn đề (`DetectedPostIssue`) hiển thị rõ: Khâu phát sinh lỗi + Phân nhóm chi tiết (`subAspect`) + Số mẫu phản ánh / số tác giả độc lập + Danh sách **cách khắc phục người dùng đã thử (`workarounds`)**. |
| **Dovetail** *(AI-Native Evidence Repository)* | - **Trích dẫn nguyên văn đối ứng Phản chứng (`Counter-Evidence`)**: Luôn đặt lời phàn nàn cạnh các bình luận phản biện hoặc trải nghiệm tích cực trái chiều để tránh kết luận phiến diện từ 1 bình luận cá biệt. | - Giữ nguyên văn `evidence[]` (phân biệt rõ trích dẫn từ `Bài đăng gốc` hay `Bình luận`) đặt cạnh `counterEvidence[]` (ý kiến trái chiều / khen ngợi cùng khía cạnh) ngay trong thẻ chẩn đoán `0 token` lẫn báo cáo AI. |
| **Sprinklr Insights & Qualtrics XM Discover** | - **Closed-Loop Actionability**: Chuyển trực tiếp từ cụm vấn đề phát hiện được sang hồ sơ xử lý (Case/Ticket) kèm bộ phận phụ trách gợi ý (`Owner Role`) và thước đo kiểm chứng (`Verification KPI`), không để đứt gãy giữa người đọc dữ liệu và người sửa lỗi. | - Cho phép bấm **1-Click `"Chuyển vào CRM"`** ngay từ **thẻ vấn đề trích xuất cục bộ (`0 token`)** trên `/threads/:id` và `/explore` (dùng chung hộp thoại xác nhận Honest AI `BrandTrackerPlaybookCrm`), hoạt động trọn vẹn kể cả khi máy chủ tắt LLM trả phí (`externalAiEnabled = false`). |

---

## 2. Các Khoảng trống Thực tế Đã Phát hiện & Khắc phục trong Codebase

1. **Điểm mù thân bài đăng gốc (`QuickInsightService.BuildLocalSpotlightAsync`)**:
   - *Trước nâng cấp*: Chỉ quét `c.Kind == "Comment"`. Nếu một bài đăng phản ánh dài 500 chữ về việc *"App lỗi trừ tiền 2 lần không hoàn"* nhưng chưa có bình luận, hệ thống báo *"chưa ghi nhận phản ánh tiêu cực"*.
   - *Sau nâng cấp*: `PostIssueDiagnostics` đánh giá cả `Post` gốc (qua `VietnameseText.Normalize` + `VietnameseSignals.Analyze` + phân loại mẫu vấn đề) cùng toàn bộ bình luận hợp lệ, gắn cờ `includesRootPost: true` khi chính bài đăng gốc nêu sự cố.
2. **Bộ từ khóa phân loại khâu lỗi quá hẹp (`RemediationPlaybookBuilder`)**:
   - *Trước nâng cấp*: Chỉ có ~35 từ khóa cơ bản; thiếu phần lớn từ vựng thực chiến tại Việt Nam (*kẹt đơn, ngâm đơn, bưu cục, shipper, móp méo, giao nhầm, giật lag, rớt mạng, bóp băng thông, nuốt tiền, treo tiền, phí ẩn, thái độ nhân viên, từ chối bảo hành, quảng cáo lố, treo đầu dê...*) và dồn mọi thứ không khớp vào `Operations`.
   - *Sau nâng cấp*: Mở rộng thành **11 mẫu vấn đề thực tế (`IssueArchetype`)** phủ khắp 5 khâu chuẩn CRM (`Product`, `Operations`, `CustomerSupport`, `Pricing`, `Communication` — bao gồm cả mẫu `public-reputation-impersonation` cho cảnh báo trang/tài khoản giả mạo và tranh cãi uy tín công khai của thương hiệu/cá nhân), hỗ trợ **trích xuất đa khía cạnh (`MatchArchetypes`)** khi 1 bài viết/bình luận phản ánh nhiều khâu lỗi đồng thời, kèm bộ lọc mệnh đề chống dương tính giả với câu khen phủ định kép (*"không còn bị lỗi hay chậm"*) và câu hỏi tiền mua hàng thuần túy (*"có bị lỗi không ạ?"*).
3. **Giải pháp đề xuất còn chung chung, thiếu tính thực thi**:
   - *Trước nâng cấp*: Khi chưa gọi LLM thì không có bất kỳ gợi ý giải pháp nào; khi gọi LLM thì chỉ cắt câu `hypothesis` đơn giản.
   - *Sau nâng cấp*: Mỗi mẫu vấn đề đi kèm **Playbook 3 bước thực chiến** (*Phản hồi/Khoanh vùng 24–48h* → *Xử lý nguyên nhân gốc ở quy trình/sản phẩm* → *Chỉ số kiểm chứng trên chu kỳ thu thập tiếp theo*), đồng thời làm giàu `RemediationPlaybookBuilder.Build(...)` cho cả kết quả tổng hợp AI.
4. **Thiếu Radar Vấn đề Toàn kho (`0 token`), Lọc Từ khóa Loại trừ (`BrandIdentityProfile.Exclusions`) & Tín hiệu trên `/conversations`**:
   - *Sau nâng cấp*:
     - Bổ sung `GET /api/insights/issue-radar` trả về ma trận 5 khía cạnh thương hiệu, danh sách cụm vấn đề xuyên suốt nhiều bài viết kèm Playbook giải pháp và danh sách bài viết tâm chấn (`hotspotPosts`), kết hợp cả bài nhắc trực tiếp lẫn bài thảo luận so sánh đa thương hiệu và tự động cắt tỉa các bài/bình luận trùng tên thuộc danh sách loại trừ (`Exclusions`) của `BrandIdentityProfile` đã duyệt.
     - Bổ sung `issueHint` gọn nhẹ ngay trong `SearchHit` của `/api/search?groupThreads=true` để thẻ bài viết trên `/conversations` hiển thị ngay khâu nghi ngờ lỗi & số tín hiệu bức xúc mà **không phát sinh bất kỳ request phụ (zero N+1 / zero pre-fetch)**.
     - Bổ sung thanh lọc nhanh theo tín hiệu bình luận Unicode tiếng Việt (`Tất cả`, `Nêu vấn đề`, `Giải pháp / Góp ý`, `Chi phí / Thời gian`, `Câu hỏi`) ngay trên trình đọc bình luận phân trang của `/threads/:id`.

---

## 3. Cam kết Nguyên tắc Honest AI & Kiến trúc Giao diện

- **Honest AI**: Mọi cụm vấn đề trích xuất cục bộ (`0 token`) và Playbook giải pháp đều gắn nhãn rõ là **Tín hiệu trích xuất từ mẫu thu thập & Giải pháp đề xuất tham khảo — cần chuyên viên kiểm chứng thực tế**, tuyệt đối không tự động ghi vào CRM khi người dùng chưa xác nhận trong hộp thoại, và không suy diễn thành tỷ lệ toàn thị trường.
- **Strict Dual-Template (`AGENTS.md` Rule A & B)**: Toàn bộ nâng cấp trên `/threads/:id`, `/explore` và `/conversations` thuộc **Web Product**, tuân thủ nghiêm ngặt **Metronic v8.2.0 Bootstrap 5 Demo 10** (`.card.card-flush`, `.symbol`, `ki-duotone`, nền 3 lớp `#F4F6FA → #FFFFFF → #F6F8FC` Light / `#12131D → #1B1D2B → #151724` Dark, `tabular-nums`, tương phản WCAG AA `>= 4.5:1`, vùng chạm mobile `>= 44×44px`).

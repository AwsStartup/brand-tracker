# Tổng hợp nghiên cứu theo chủ đề

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Tại **Nghiên cứu → So sánh**, chọn 2–5 kết quả đã lưu, bấm **Chuẩn bị tổng hợp AI**. Popup kiểm tra quyền, dữ liệu và phạm vi; hiển thị câu hỏi hiện tại của chủ đề, số nội dung/ngữ cảnh, số bài, ký tự nguồn và giới hạn. Chỉ nút **Tổng hợp** mới gửi tác vụ AI. Kết quả lưu vào Lịch sử; người dùng có thể gắn vào chủ đề và mở dashboard. Dashboard có các nút mở lại từng kết quả nguồn.

## Luồng dữ liệu

1. Xác minh chủ đề thuộc tài khoản, revision khớp và 2–5 ID khác nhau đã gắn vào chủ đề. Admin cũng chỉ dùng chủ đề/kết quả của mình.
2. Đọc từng kết quả qua owner/freshness gate lịch sử. Khử trùng theo nguồn/content/field/quote, giữ cả evidence và counterEvidence. Từ chối bản gốc cache trùng.
3. Đối chiếu quote nguyên văn với field title/body hiện còn hiệu lực trong SQL, xác minh nguồn và bài. Không đưa observation/inference/hypothesis/overview cũ vào nguồn model.
4. Bổ sung ngữ cảnh bài gốc và tối đa ba tầng tổ tiên reply liên quan cùng bài/nguồn. Mỗi field ngữ cảnh tối đa 1.000 ký tự; quote tối đa 500 ký tự. Nhánh vẫn mang `partial-text` và root chưa biết là null; parent hiện diện không đồng nghĩa cây reply đầy đủ. Prompt hiện hữu chỉ cho phép dùng phát biểu tự đủ nghĩa khi thiếu ngữ cảnh.
5. Từ chối toàn bộ lựa chọn vượt **26.000 ký tự nguồn hoặc 180 đoạn**, yêu cầu chọn ít kết quả hơn. Không âm thầm bỏ phản chứng để vừa budget. Metadata/prompt còn chịu giới hạn input của provider wrapper hiện hữu.
6. Tổng hợp trực tiếp rồi kiểm chứng ngữ nghĩa; tối đa hai request provider, không gọi lại select/embedding. Kiểm tra ID và quote trước công bố. Kết luận không vượt kiểm chứng bị loại; thiếu căn cứ trả `insufficient`.
7. Kiểm tra snapshot corpus và các dependency lần cuối trong transaction trước khi lưu. Thay đổi nội dung trong lúc chạy không được công bố thành kết luận mới. Kết quả giữ `TopicSynthesis.AnswerIds`, fingerprint và method để truy vết.

## Cache, hạn mức và retry

- Preview là POST có CSRF nhưng không gọi model, không tạo receipt và không trừ quota.
- Fingerprint gồm ID/revision chủ đề, câu hỏi, tập lượt nguồn đã sắp ổn định, nguồn/đoạn trích/ngữ cảnh, hash quan sát nội dung và cấu hình model. Run phải gửi fingerprint của preview; nếu đổi thì trả 409 trước khi dùng lượt.
- Dùng chung receipt/quota/lock/cost journal của ResearchAnswerService, hash có namespace `topic-synthesis-v1`. Cùng request key không chạy lại; cùng nội dung và cache còn hiệu lực tạo replay không gọi AI. Cache 24 giờ tối đa, vẫn kiểm tra freshness. Lịch sử ngoài cache chỉ mở nếu dependency còn hợp lệ.
- Tối đa một lượt nghiên cứu theo gói cho một tác vụ mới của Member; Admin theo chính sách miễn quota hiện hữu. Số lượt theo kỳ và chống spam hiện hữu được giữ. Lỗi hoàn quota, giữ receipt Failed; retry cùng mã trả trạng thái chứ không tự gọi provider lại. Chi phí provider đã phát sinh không được giả là bằng không khi hoàn quota.
- Token đầu ra mỗi request dùng `Intelligence.MaxOutputTokens` hiện hành, hiển thị trong preview. Đây là trần số request/ký tự/token và quota kỳ; **chưa phải một ngân sách tiền AI theo tháng độc lập**.
- UI giữ request key theo fingerprint trong sessionStorage. **Thử lại cùng yêu cầu** giữ mã; **Tạo lượt mới** chỉ chuẩn bị mã mới, cần bấm Tổng hợp lần nữa. Nếu mất kết nối, kiểm tra Lịch sử trước khi tạo lượt mới. Đóng popup không hủy fetch; rời/reload trang có thể làm request bị hủy, receipt được xử lý theo cơ chế lỗi/expiry hiện hữu.
- API: `POST /api/account/research-topics/{id}/synthesis/preview` và `/synthesis`; session, CSRF, no-store và owner isolation áp dụng. Kết quả chưa tự gắn vào chủ đề; lỗi gắn do đầy 50 liên kết không chạy lại AI, kết quả vẫn ở Lịch sử.

## Phạm vi và kiểm chứng

Đây là tổng hợp tập trích dẫn được chọn, không thu thập thêm, không đọc toàn bộ bài, không đo xu hướng xã hội hoặc độc lập nhân chứng. Các kết quả khác câu hỏi/phạm vi được cảnh báo; câu trả lời bám câu hỏi chủ đề hiện tại. Kiểm tra bởi model không phải đánh giá của con người. Số coverage trong kết quả mô tả tập nguồn/ngữ cảnh đã đóng gói, không phải tổng comment ngoài mạng xã hội.

Kiểm thử SQL/HTTP có owner, link/revision/fingerprint, zero-cost preview, cache và replay, quota, failed refund, concurrency, mutation khi model chạy, abstention, trích dẫn giả, không đưa suy luận cũ vào nguồn, input budget và session/CSRF/no-store. Provider được thay bằng mock, không gọi AI thật. UI kiểm tra preview/submit tách biệt, retry key, cache, lưu/mở dashboard, mobile/dark và các tab hiện hữu. Ảnh minh họa kiểm thử dùng fixture.

Đã có [bộ công cụ đối chiếu A/B tiếng Việt](paired-synthesis-evaluation.vi.md) và phiếu HTML offline cho hai reviewer. 8 ca mẫu và output tự tạo chỉ kiểm tra công cụ; chưa có nhãn pilot thật. Phase tiếp: thu snapshots có quyền/phiên bản nguồn và thực hiện review để đo lợi ích tổng hợp so với đọc các lượt nguồn; sau đó theo dõi chủ đề có opt-in, cadence, reservation ngân sách và notification. Không tự kích hoạt cron hoặc gửi email từ việc tạo chủ đề/chạy tổng hợp.

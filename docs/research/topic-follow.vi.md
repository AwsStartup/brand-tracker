# Theo dõi keyword cho công ty / lĩnh vực

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Triển khai 11/10/2026. Trong **Nghiên cứu → chọn/tạo chủ đề → Theo dõi**, người dùng có thể bật lịch riêng, xem thông báo và nhận thêm bản tin email. Đây là luồng có owner và budget riêng; không sử dụng lịch quản trị toàn cục.

## Cách dùng

1. Tạo chủ đề, ví dụ **FPT Internet**, câu hỏi “Khách hàng gặp khó khăn gì về kết nối?”, mục tiêu Feedback; hoặc chủ đề “Chi phí nông nghiệp”, mục tiêu Startup.
2. Trong Theo dõi, nhập keyword cụ thể như **FPT lỗi mạng** hoặc **chi phí phân bón**. Chọn nền tảng, chu kỳ 1/6/24 giờ, 1–2 bài mỗi nguồn và trần lượt 30 ngày. Lưu bản nháp.
3. Bấm **Bật theo dõi từ bản nháp**. Popup hiển thị đúng cấu hình đã lưu, phạm vi và lượt dự kiến; chỉnh sửa chưa lưu không được tự áp dụng. Bấm **Xác nhận bật theo dõi** để bắt đầu. Việc tạo chủ đề, mở dashboard hoặc lưu nháp không tự chạy lịch.
4. Xem **Thông báo & lịch chạy**: bài lần đầu thấy, hội thoại thay đổi, trạng thái thiếu dữ liệu/lỗi, mở hội thoại hoặc đánh dấu đã đọc. Lịch chia 20 lượt/trang, có bộ lọc **Tất cả lượt / Có thay đổi / Chưa đọc**, nút **Mới hơn / Cũ hơn / Mới nhất**. Đánh dấu đã đọc giữ nguyên mốc trang. Tải lỗi giữ danh sách hiện tại để thử lại. Tab tự đọc lại mỗi 30 giây ở trang đầu của bộ lọc Tất cả khi không thao tác, không mở popup; các trang cũ và bộ lọc khác chờ cập nhật thủ công. Đọc lại không dùng AI/quota; số chưa đọc tính toàn bộ lịch sử; chưa có push notification của trình duyệt/mobile hoặc hộp thư toàn cục.
5. **Tạm dừng theo dõi** ngăn chu kỳ mới, hủy lượt còn Queued và hoàn quota tài khoản của lượt đó; lượt đang Running được yêu cầu hủy qua cơ chế live hiện hữu. Không xóa dữ liệu đã thu. Áp dụng bản nháp mới cần chờ lượt cũ được xử lý xong.

## Tìm kiếm và nhận diện thay đổi

- Mỗi chu kỳ dùng native search hiện hữu, keyword giữ nguyên, thứ tự liên quan và mọi thời gian. Tìm tối đa 20 kết quả/nguồn, thu bình luận từ 1–2 bài/nguồn, tối đa 50 comment và 6 request/bài. Không dùng tìm web thay native search.
- Nguồn phải bật, có script và phiên với Facebook/Threads/TikTok trước khi kích hoạt. Có file phiên không chứng minh đăng nhập còn hợp lệ. Lỗi nguồn/giới hạn trả về theo từng lượt; không cam kết quét toàn bộ mạng xã hội hoặc đủ mọi reply.
- Mỗi bài có fingerprint riêng theo chủ đề, gồm phiên bản nội dung, score, số comment được nguồn báo, các loại react/metrics, số comment hiện có và tối đa 500 comment sắp theo ID. Thời điểm tải và thời điểm quan sát không gây báo lại nếu dữ liệu khác không đổi.
- Lần đầu quan sát bài được đánh dấu **bài lần đầu thấy**, không gọi là bài mới đăng. Thay đổi fingerprint báo **hội thoại thay đổi**, không tự kết luận sentiment/trend. Giới hạn 500 comment có thể bỏ sót chỉnh sửa/react của comment ngoài mẫu; số lượng comment tổng vẫn được đối chiếu.
- Nội dung gỡ/không còn khả dụng không được render lại trong thông báo. Chỉ lưu ID/fingerprint và số liệu; khi mở bài dùng kiểm tra truy cập hiện hữu. Lịch sử chu kỳ tồn tại độc lập với cache live hết hạn một giờ.

## Hạn mức, AI và độ bền

- Mỗi chu kỳ phân bổ 1 lượt vào **trần chủ đề của 30 ngày gần nhất**, hoặc 2 nếu có AI. Chu kỳ thử nguồn vẫn tính vào trần này dù quota tài khoản được hoàn do không có bài. Đây là giới hạn số lần tự động thử nguồn, không phải số tiền đã thanh toán hoặc token thực tế.
- Hạn mức tài khoản dùng chung với tìm thủ công. Tạo cycle + LiveResearchRun + BusinessUsage thu thập trong một transaction Serializable, khóa theo chủ đề/tài khoản và khóa `business-usage`. Tất cả tài khoản, kể cả Admin, chịu quota khi dùng chế độ tự theo dõi này.
- AI chỉ chạy nếu người dùng đã bật tùy chọn. Tại lúc tạo chu kỳ yêu cầu còn đủ tối đa 2 lượt; **chưa giữ trước lượt AI**. Live pipeline xin thêm quota tại thời điểm gọi AI. Nếu người dùng dùng hết lượt trong lúc thu thập, AI có thể bị từ chối nhưng phần dữ liệu thu được vẫn giữ. Cache/receipt/refund dùng cơ chế hiện hữu. Sau thu thập, trước gọi AI, hệ thống kiểm tra lại kết quả gốc thành công của chính chủ đề và tài khoản. Cùng phạm vi/cấu hình model, toàn bộ corpus bài và comment không đổi và dependency còn hợp lệ thì tạo receipt dùng lại: 0 gọi AI, 0 embedding, không thêm lượt AI, kể cả cache thông thường đã quá 24 giờ. Kiểm tra này quét hash toàn bộ corpus theo luồng, không dùng mẫu 500 comment của thông báo. Thay đổi nội dung, quan hệ reply, react/metadata, bài/comment thêm hoặc bị gỡ, câu hỏi/model/pipeline sẽ chặn dùng lại. Lượt cũ thất bại/không có kết quả phải đi qua cơ chế tổng hợp và quota bình thường. Tìm thủ công giữ nguyên TTL 24 giờ.
- Kết quả AI hoàn tất được gắn vào chủ đề nếu chưa có và còn dưới 50 kết quả; lần dùng lại chỉ gắn kết quả gốc để không lấp đầy giới hạn bằng các bản sao; xem lại vẫn kiểm tra freshness. Khi đủ 50, kết quả vẫn ở lịch sử nghiên cứu, không xóa kết quả cũ để nhường chỗ.
- Vượt trần chủ đề hoặc hết quota thì lịch chờ theo tần suất đã chọn; không tự mua gói. Tạm dừng/bật lại không reset trần 30 ngày. Khi phạm vi chủ đề đổi revision, lịch tự dừng và yêu cầu áp dụng lại.
- Worker kiểm tra mỗi phút, tối đa 5 lịch đến hạn và 20 chu kỳ chờ đối soát; dừng tạo thêm khi backlog live đạt 20. Giờ chạy là dự kiến, có thể trễ do hàng đợi. Không chạy bù hàng loạt sau downtime. Mỗi cycle có ID và usage duy nhất; enqueue lỗi được phục hồi từ DB, live worker chỉ claim Queued một lần.
- Tác vụ bảo trì giữ PostIdsJson của lượt có cycle chưa xử lý thông báo; sau xử lý, chính sách cache live hiện hữu tiếp tục áp dụng. Bài/comment trong kho không bị xóa bởi tính năng này.

## Email opt-in

Email là tùy chọn riêng trong popup. Cần server SMTP ready, email đã xác minh và bật **Nghiên cứu** tại Tài khoản. Không tự bật tùy chọn tài khoản hoặc gửi mã xác minh chỉ vì mở tab. Khi chưa cấu hình, theo dõi và thông báo trong web vẫn dùng được.

Sau 08:00 UTC+7, tối đa một email/chủ đề/ngày nếu ngày trước có cycle phát hiện thay đổi. Không gửi cho lượt không đổi, không gửi bản tin rỗng, không gửi bù vô hạn khi máy chủ ngừng dài ngày. Email chỉ có tên chủ đề, số lượt quan sát có thay đổi và liên kết; không sao chép comment hoặc kết luận AI có thể đã mất hiệu lực.

Event key theo chủ đề/ngày chống trùng. Lượt live/AI thuộc follow được loại khỏi email nghiên cứu thông thường để tránh gửi hai loại thư. Dispatcher kiểm tra lại tài khoản, xác minh/opt-in, trạng thái theo dõi trước gửi; tắt theo dõi/email sẽ hủy thư còn chờ. SMTP acceptance không rõ vẫn dùng trạng thái Unknown hiện hữu, không hứa exactly-once ngoài hệ thống.

## API, migration và kiểm chứng

- `GET /api/account/research-topics/{id}/follow`: trạng thái, quota phân bổ gần nhất, cấu hình email, tối đa 20 cycle và số chưa đọc. Tham số `filter=all|changes|unread`, `before={runId}`; response có `nextBefore` cho trang cũ hơn. Cursor dựa trên ngày tạo và ID (SQL order), thuộc đúng chủ đề của owner; vẫn dùng được nếu cycle mốc vừa được đánh dấu đã đọc. Không tải toàn bộ lịch sử về trình duyệt.
- `PUT .../follow`: `{enabled,emailEnabled,topicRevision,draftRevision,revision}`. Bật yêu cầu đúng owner/revision và nguồn khả dụng. Tắt không bắt người dùng hoàn thiện draft/source. Tất cả thao tác ghi yêu cầu CSRF; GET không tạo công việc; mọi response tài khoản dùng no-store.
- `POST .../follow/{runId}/read`: đánh dấu đã đọc, có owner check.
- Migration `20261011123535_TopicFollows`: thêm TopicFollow, TopicFollowCycle, TopicFollowObservation, index và khóa ngoại Restrict; không sửa Contents hoặc NotificationPreference.

Kiểm thử SQL dùng database riêng; native search, nội dung và email transport dùng giả lập, không gửi email thật hoặc gọi mạng xã hội. Bao phủ owner/CSRF, revision, nguồn/jobs disabled, email opt-in, hai worker chạy đồng thời, account quota/trần 30 ngày, pause/refund, fingerprint mới/không đổi/comment/react, retention và native pipeline, digest đúng giờ/dedup/hủy thư. Browser kiểm tra bật có xác nhận, draft snapshot, lỗi 409, noti/đã đọc/tạm dừng, sáng/tối/mobile; ảnh sử dụng fixture.

Trước mở production: cần soak test phiên nguồn thật, SMTP/domain và inbox thật; đo backlog/chi phí nguồn/AI; bổ sung reservation AI, hộp thư thông báo toàn cục và nhiều keyword/điều kiện loại trừ. Không coi file phiên tồn tại hoặc bộ kiểm thử giả lập là kiểm chứng nguồn hoạt động ngoài thực tế.

## Kiểm chứng dùng lại AI cho lịch theo dõi (11/10/2026)

Lịch hiển thị dùng lại kết quả hoặc số lượt gọi/token của mỗi lần tổng hợp; ngày lượt gốc và AsOfUtc được giữ nguyên, không trình bày kết quả cũ như phân tích AI mới. Receipt cache mới có thời hạn tối đa 24 giờ để hiển thị theo cơ chế hiện có, giới hạn bởi thời hạn nội dung phụ thuộc. Chỉ mục chi phí cũng ghi nhận receipt cache 0 token.

Trần chủ đề vẫn phân bổ bảo thủ tối đa 2 lượt cho chu kỳ bật AI và lúc tạo lịch vẫn yêu cầu còn 2 lượt tài khoản; chưa giảm trần phân bổ khi cache hit. Quota tài khoản thực tế không trừ lượt AI khi dùng lại. Đây là hai loại hạn mức khác nhau.

SQL fixture kiểm tra qua nhiều chu kỳ quá TTL, thiếu bằng chứng, đổi comment ngoài dependency, reply/react, gỡ nội dung, đổi câu hỏi/model, cách ly owner/topic, AI thất bại và tìm thủ công. Không gọi provider thật. So sánh corpus bao gồm raw metadata nên thay đổi metadata nguồn cũng có thể làm cache mất hiệu lực; ưu tiên không bỏ sót thay đổi.

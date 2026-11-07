# BrandTracker: mô hình kinh doanh, gói dịch vụ và ưu đãi

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Cập nhật 11/10/2026. Đây là phương án giá thử nghiệm cho thị trường Việt Nam, bằng VND; chưa phải giá đã được kiểm chứng bằng hành vi mua. Các gói và chương trình khuyến mại cần được bật trong quản trị mới áp dụng. Website hiện là sản phẩm trả trước, không tự trừ tiền định kỳ.

Đã bổ sung bảng hiệu quả kinh doanh 30 ngày, công cụ mô phỏng biên đóng góp theo giá/quota/discount và thông báo email có xác minh, opt-in, lịch sử gửi. Hướng dẫn vận hành, giới hạn và phase tiếp theo: [Business operations và email](business-operations-and-email.vi.md). SMTP chưa cấu hình thì không gửi; chưa có đo chi phí đầy đủ hoặc lợi nhuận thực.

Đã có bước đầu [đo chi phí tổng hợp và mức hữu ích](../archive/research-cost-and-quality.vi.md): đóng băng model/đơn giá khi tạo lượt, ước tính phần token đã biết và thu phản hồi Useful/Partial/NotUseful theo kết quả gốc. Đơn giá mặc định chưa cấu hình; thiếu usage/giá không được tính thành 0. Phản hồi khách không phải accuracy hoặc bằng chứng thị trường.

Đã thêm [Analytics Studio](../research/studio-analytics.vi.md) với timeline, nguồn, trạng thái tổng hợp, phản hồi và chi phí có coverage. [Lộ trình production](../archive/production-roadmap.vi.md) chốt thứ tự tiếp theo: giá thành/hạn mức → chất lượng và khôi phục dữ liệu lịch sử → hạ tầng staging → pilot thanh toán/email thật → top-up/Team. Giá và discount hiện vẫn là giả thuyết thử nghiệm; các gate chưa đạt không được quảng cáo thành quyền đã có.

## 1. Giá trị khách hàng trả tiền

BrandTracker giúp người dùng biến hội thoại xã hội thành quyết định nghiên cứu: **vấn đề nào lặp lại, ai gặp phải, bối cảnh nào, bằng chứng ở đâu, và cần kiểm chứng điều gì tiếp theo**. Kết quả tốt gồm tổng quan, cụm vấn đề, trích dẫn có ngữ cảnh, ý kiến trái chiều, giới hạn dữ liệu và hướng đào sâu. Ý tưởng startup là giả thuyết được đề xuất từ bằng chứng, không phải ý tưởng đã được thị trường xác nhận.

Hai công việc chính:

| Khách hàng | Công việc | Kết quả mong đợi | Lý do quay lại |
|---|---|---|---|
| Sinh viên, founder trước sản phẩm | Chọn vấn đề đáng giải quyết trong một lĩnh vực | Danh sách nỗi đau có nguồn, nhóm người gặp, giải pháp thay thế, câu hỏi phỏng vấn | Kiểm tra thêm giả thuyết trong giai đoạn chọn ý tưởng |
| Founder, product/marketing tại doanh nghiệp nhỏ | Hiểu feedback về sản phẩm và đối thủ | Những vướng mắc lặp lại, bối cảnh sử dụng, tín hiệu để ưu tiên cải tiến | Theo dõi feedback sau thay đổi sản phẩm, trước mỗi chu kỳ lập kế hoạch |

Ưu tiên thương mại đầu tiên: founder/product có câu hỏi cụ thể, ví dụ “khó khăn khi tuyển DevOps fresher tại Việt Nam” hoặc “phản hồi về chi phí dịch vụ X”. Câu hỏi quá rộng như “tình hình IT” phải được hướng dẫn thu hẹp trước khi tiêu tốn lượt.

Không đồng nhất tương tác cao với nhu cầu lớn: drama dễ tạo mẫu thiên lệch, một người có thể đăng nhiều lần, tài khoản có thể không thuộc khách hàng mục tiêu, và người im lặng không xuất hiện trong dữ liệu. Chấm điểm cần tách tần suất người/bài độc lập, mức nghiêm trọng, giải pháp đang dùng, dấu hiệu sẵn sàng trả tiền và độ chắc chắn. Không gọi tỷ lệ trong mẫu comment là tỷ lệ dân số Việt Nam.

## 2. Mô hình doanh thu theo giai đoạn

**Hiện tại: Free + gói cá nhân trả trước 30 ngày.** Bán hạn mức nghiên cứu trong cùng studio, với cùng tiêu chuẩn bằng chứng. Hạn mức tăng theo nhu cầu; không làm chất lượng câu trả lời gói thấp kém đi để ép nâng cấp. Đọc lại bằng chứng và tìm từ khóa trong Hội thoại không trừ lượt nghiên cứu.

**Kênh doanh nghiệp ban đầu: nghiên cứu có người phụ trách, báo giá theo phạm vi.** Ví dụ thử nghiệm một báo cáo feedback 2–4 triệu đồng: một thương hiệu, một câu hỏi, tối đa hai nguồn khả dụng, một lần bàn giao và một lần chỉnh phạm vi. Đây là giả thuyết giá cần phỏng vấn khách, chưa có checkout cho dịch vụ này. Người vận hành phải xác nhận nguồn có dữ liệu trước khi nhận cam kết bàn giao. Không nhận thông tin bí mật vào thư viện dùng chung.

**Sau khi có workspace riêng và dữ liệu chi phí: Business/Team.** Mức thử nghiệm 2,49 triệu đồng/30 ngày cho 3 ghế, 3 thương hiệu, hạn mức dùng chung và báo cáo định kỳ có thể là điểm bắt đầu. Chưa đưa gói này vào danh sách mua: chưa có tenant isolation, quản lý ghế, kho báo cáo bền vững, SLA và quy trình hỗ trợ phù hợp.

Không nên bán lifetime, “crawl không giới hạn” hoặc “mọi nền tảng luôn đầy đủ”. Chi phí nguồn, trình duyệt và AI tiếp tục phát sinh; dữ liệu Facebook/Threads/TikTok có thể bị giới hạn. Gia tăng giá trị bằng lựa chọn vấn đề và bằng chứng tốt hơn, không chỉ bằng số comment.

## 3. Bảng giá thử nghiệm đã đưa vào bộ mẫu

| Gói | Giá / kỳ | Lượt | Đối tượng | Nếu dùng hết: giá / lượt |
|---|---:|---:|---|---:|
| Free | 0đ / tháng UTC | 5 mặc định, theo cấu hình server | Thử giá trị với một câu hỏi cụ thể | — |
| Explorer | 149.000đ / 30 ngày | 30 | Sinh viên, cá nhân khám phá một lĩnh vực | 4.967đ |
| Founder | 399.000đ / 30 ngày | 100 | Founder kiểm tra nhiều giả thuyết | 3.990đ |
| Research Pro | 999.000đ / 30 ngày | 300 | Cá nhân nghiên cứu feedback thường xuyên | 3.330đ |

Founder được làm nổi bật vì phù hợp nhóm khách hàng ưu tiên, không gắn nhãn “bán chạy nhất” khi chưa có dữ liệu. Research Pro vẫn là một tài khoản, không bao gồm chia sẻ mật khẩu hay nhiều ghế.

Cả ba gói có cùng công cụ hiện hữu. Khả năng AI và tìm trực tiếp phụ thuộc cấu hình server và nguồn khả dụng. Gói không bán quyền truy cập vào nguồn mà nền tảng chưa cung cấp. 30 ngày là 30 ngày thực tế từ thời điểm kích hoạt, không phải tháng lịch.

Mua kỳ tiếp theo cùng gói nối tiếp thời gian, không nạp thêm lượt vào kỳ hiện tại. Hạn chế này khiến người hết lượt sớm chưa thể tự phục vụ tốt: cần triển khai top-up và đổi gói có quy tắc rõ trước khi tăng trưởng. Chưa mở gói năm vì backend hiện chỉ có một quota cho toàn kỳ; bán 365 ngày rồi quảng cáo quota reset mỗi tháng sẽ sai.

## 4. Định nghĩa lượt: thực tế code hiện tại

| Thao tác | Hạn mức hiện tại |
|---|---|
| Thu hẹp câu hỏi bằng bước lập kế hoạch | Không trừ lượt nghiên cứu |
| Tìm vấn đề | Một lượt, kể cả kết quả rỗng; lỗi xử lý được hoàn |
| Tạo câu trả lời tổng hợp trong kho | Một lượt cho lần xử lý mới; replay/cache hợp lệ và đọc lịch sử không thu thêm |
| Tổng hợp không gọi AI do thiếu dữ liệu | Hoàn lượt; vẫn có thể đã tốn chi phí embedding |
| AI đã xử lý nhưng không đưa ra phát hiện | Vẫn tính lượt |
| Tạo lượt tìm trực tiếp trên nền tảng | Một lượt; không thu được bài thì hoàn; có kết quả một phần vẫn tính |
| Tìm trực tiếp + bật AI tổng hợp | Có thể tổng cộng **hai lượt**; bước tổng hợp có receipt/hạn mức riêng |
| Đọc hội thoại, phân trang comment, mở bằng chứng, tìm từ khóa trong Hội thoại | Không trừ lượt nghiên cứu |

Tìm trực tiếp hiện giới hạn tối đa 2 bài/nền tảng, 50 comment/bài, 6 request/bài, một job hoạt động/tài khoản và tối đa 3 lượt tạo trong 10 phút. Đây là trần công việc, không phải cam kết thu được từng ấy dữ liệu. Bộ tổng hợp chọn tối đa 4 bài, lấy mẫu comment có ngữ cảnh, ngân sách trích đoạn khoảng 26.000 ký tự và tối đa 3 lượt gọi provider theo bộ đếm; không đọc toàn bộ kho trong một câu hỏi.

**Điểm cần cải thiện trước mở rộng:** giá thành một lượt tìm trong kho và một lượt browser search nhiều nền tảng khác nhau đáng kể. Code hiện chưa có ví tiền chi phí AI theo gói hoặc quota thu thập riêng. Bản này giữ cách tính lượt hiện hữu, không âm thầm đổi quyền đơn đã mua. Bước tiếp theo nên tách 2 hạn mức dễ hiểu: “lượt tổng hợp” và “phiên thu thập bổ sung”, cho biết ước tính trước chạy, có trần chi phí ở server. AI synthesis của live cần kiểm tra đủ tổng lượt trước khi chạy để tránh thu thập xong rồi thiếu lượt tổng hợp.

## 5. Chi phí và biên đóng góp

Chưa có dữ liệu thực đo đủ để kết luận các giá trên có lợi nhuận. Không dùng riêng giá token để tính tổng chi phí. Mỗi lượt cần ghi: model/provider, input/output/cached tokens nếu có, embedding, request nền tảng, giây trình duyệt, retry, dữ liệu mới/lặp, chi phí lưu trữ theo thời hạn, công hỗ trợ và kết quả hoàn lượt. Giá provider/tỷ giá phải có phiên bản theo ngày; lượt thiếu telemetry đánh dấu “chưa đủ dữ liệu”, không ghi chi phí bằng 0.

`Chi phí AI = Σ(input_tokens × giá_input + output_tokens × giá_output + embedding_tokens × giá_embedding)` với đơn vị giá thống nhất. Cộng chi phí nguồn/trình duyệt, hạ tầng phân bổ và hỗ trợ biến đổi. Cache được phân bổ chi phí tạo ban đầu; lượt được hoàn cho khách vẫn có chi phí với doanh nghiệp.

`Biên đóng góp = tiền bán ròng sau discount − phí thu tiền − chi phí phục vụ biến đổi`. Đây chưa phải lợi nhuận: còn lương, phát triển, CAC, thuế, chi phí cố định và hoàn tiền. Doanh thu đơn đã nhận trên dashboard không phải MRR; gói trả trước 30 ngày gia hạn bằng mua thủ công cần đo paid renewal riêng.

Ví dụ nhạy cảm sau đây là **giả định**, không phải giá provider hay kết quả đo. Giả sử dùng hết quota, phí thu tiền/phân bổ giao dịch 2% doanh thu và hỗ trợ biến đổi lần lượt 10k/20k/50k mỗi kỳ:

| Gói | Giá hiệu dụng sau LAUNCH20 | Chi phí/lượt tối đa để còn biên đóng góp 70% | Nếu chi phí/lượt = 500đ: biên | Nếu = 1.500đ: biên |
|---|---:|---:|---:|---:|
| Explorer | 119.200đ | khoảng 779đ | 77,0% | 51,9% |
| Founder | 319.200đ | khoảng 694đ | 76,1% | 44,7% |
| Research Pro | 799.200đ | khoảng 579đ | 73,0% | 35,4% |

Tính trần: `(0,28 × giá sau giảm − hỗ trợ) / quota`. Nếu phí thực tế không phải 2%, phải tính lại. Research Pro giảm giá quá sâu dễ làm mất biên nhất; không áp mức giảm sinh viên 30% cho Pro một cách đại trà. Chạy pilot 20–30 tài khoản với nhiều tỷ lệ live search để đo p50/p95 chi phí một lượt thành công, chi phí một lượt không có kết quả và chi phí một insight khách đánh dấu hữu ích.

Ngưỡng mở bán đề xuất: p95 chi phí kỳ không vượt 30% doanh thu ròng sau ưu đãi ở mức sử dụng đầy đủ, hoặc điều chỉnh giá/quota trước khi mở. Khi chưa có telemetry chi phí browser/source, dùng pilot nhỏ và trần kỹ thuật hiện có, không nhận bán số lượng lớn bằng giả định chi phí trung bình thấp.

## 6. Chương trình ưu đãi

| Chương trình | Thiết kế đề xuất | Cơ chế hiện có / trạng thái |
|---|---|---|
| Ra mắt LAUNCH20 | Giảm 20% lần thanh toán đầu, tối đa 100 đơn, chiến dịch 30 ngày | Có mẫu điền ở quản trị; người vận hành tạo nháp, chọn thời gian và bật |
| Sinh viên | Giảm 30% Explorer: 104.300đ cho kỳ đầu; cấp mã riêng sau xác minh | Có giới hạn theo tài khoản và gói; chưa tự xác minh email/trường học |
| Đối tác cộng đồng | Giảm 15% kỳ đầu, tối đa 50 đơn/mã, 30 ngày | Tạo mã theo cộng đồng, đo activation và renewal; không chỉ đo lượt nhập mã |
| Quay lại | Giảm 10% một kỳ Founder: 359.100đ cho khách ngừng dùng | Cấp mã riêng cho tài khoản; admin xác minh điều kiện, bỏ “chỉ lần mua đầu” |
| Giới thiệu bạn | Đề xuất thưởng 10 lượt sau khi người được giới thiệu trả tiền và qua thời gian kiểm tra | **Chưa triển khai**: cần ledger top-up, attribution, chống tự giới thiệu và đảo thưởng khi hoàn tiền |
| Gói năm | Đề xuất giảm 15–17% khi có quota reset theo kỳ và chính sách nâng/hạ gói | **Chưa triển khai**, chưa mở bán |

Không cộng dồn mã; mỗi tài khoản dùng mỗi mã một lần. Giới hạn phần trăm trong công cụ quản trị là 1–40%, không có mã 100% tạo giao dịch 0đ. Tổng tiền sau giảm phải từ 1.000đ; phép tính VND dùng số nguyên, phần giảm làm tròn xuống theo đồng. Không đổi số lượt hoặc thời hạn gói khi áp discount.

Quote chỉ để xem giá, không giữ chỗ. Tạo đơn kiểm tra lại mã trong transaction có khóa, giữ lượt ưu đãi khi đơn còn hạn; hủy/hết hạn trả chỗ. Đơn hết hạn không được webhook tự cấp quyền. Giới hạn đơn ưu đãi là min(30 phút, thời gian còn lại của chiến dịch). Tắt mã ngăn đơn mới, vẫn giữ giá đã chụp trong đơn còn hạn. Thu hồi quyền không xóa lịch sử đã dùng ưu đãi. Một tài khoản đang giữ đơn phải tiếp tục hoặc hủy trước khi đổi mã.

Đối soát thủ công cho đơn hết hạn kiểm tra lại số lượt chiến dịch, một lần/tài khoản và điều kiện mua đầu ở cả bước xem trước và cấp quyền. Nếu chỗ đã được dùng/giữ bởi đơn khác, server từ chối cấp quyền và yêu cầu xử lý tiền bên ngoài. Nếu vẫn đủ điều kiện, giá đã chụp trong đơn được giữ, kể cả chiến dịch đã tắt/kết thúc; mọi thao tác có audit.

## 7. Trạng thái sản phẩm và điều kiện bán

| Có trong bản này | Chưa có / không nên quảng cáo đã có |
|---|---|
| Gói nháp, mở/tắt bán; đơn chụp giá/quyền; chuyển khoản SePay và đối soát | Tự động trừ tiền, proration, top-up, quota tháng trong gói năm |
| Quote, mã phần trăm, ngày hiệu lực, số lượt, gói/tài khoản mục tiêu, lịch sử | Referral payout, ví credit nhiều loại, tự xác minh sinh viên |
| Tìm trong kho, tổng hợp có trích dẫn, live theo nguồn khả dụng | Quét mọi nền tảng đầy đủ, lịch sử xã hội lâu dài, SLA nguồn |
| Một thư viện hội thoại công khai chung | Tenant/workspace riêng, dữ liệu nội bộ công ty, ghế team |
| Counters gọi AI/tokens và budget một số job | Chi phí VND đầy đủ mỗi người/plan/tháng, telemetry browser hoàn chỉnh |

Mặc định không tự mở bán gói mẫu hoặc tự bật checkout. Đây là trạng thái cấu hình, không phải yêu cầu xin phép bổ sung: chủ dự án có thể mở trong quản trị khi các điều kiện thương mại được đáp ứng. Bật nhận tiền thực cần tài khoản nhận, webhook có xác thực, tên miền HTTPS và kiểm thử nguồn dữ liệu phục vụ pilot. Giá giao diện là số tiền đơn; cấu hình hóa đơn và nghĩa vụ thuế theo thực tế doanh nghiệp cần được hoàn thiện trước phát hành thương mại. Tài liệu này không đưa ra kết luận pháp lý/thuế.

## 8. Kênh bán, chỉ số và thử nghiệm

Trong 4 tuần đầu, tập trung một nhóm khách và 2–3 lĩnh vực có độ phủ tốt. Tạo ví dụ nghiên cứu có nguồn, có chỉ rõ giới hạn; dùng workshop ngắn ở cộng đồng founder/sinh viên để người dùng thử chính câu hỏi của họ. Không mua traffic lớn vào kho ít dữ liệu. Doanh nghiệp nhỏ có thể bắt đầu bằng báo cáo thủ công để kiểm tra giá trị trước khi xây thêm dashboard.

Funnel cần đo: đăng ký → hoàn thành phạm vi câu hỏi → nhận kết quả có bằng chứng → mở trích dẫn → lưu/đánh dấu hữu ích → thanh toán → dùng lại → gia hạn. North-star đề xuất: số phiên nghiên cứu trong tuần có kết quả được người dùng xác nhận giúp quyết định và đã kiểm tra ít nhất một bằng chứng. Đây là định nghĩa mục tiêu, chưa phải event tracking đã có.

Theo cohort Free/Explorer/Founder/Pro và từng mã: activation, tỷ lệ từ rỗng/thiếu dữ liệu, time-to-first-value, conversion, giá thực nhận, chi phí phục vụ, tỷ lệ dùng hết lượt, support tickets, renewal kỳ 2, hoàn tiền. Mục tiêu thử nghiệm có thể là ≥50% phiên có bằng chứng hữu ích và ≥30% khách pilot gia hạn; coi đây là ngưỡng quyết định nội bộ cần điều chỉnh, không là số đã đạt.

Thứ tự tiếp theo: (1) quan sát chi phí thực và chất lượng; (2) báo trước tổng lượt cho live+AI, reservation đủ trước khi chạy; (3) top-up và phân loại hạn mức; (4) workspace riêng/ghế team; (5) báo cáo định kỳ và referral. Giữ một bảng giá trong ít nhất một cohort thử nghiệm để đọc được kết quả; không đổi giá liên tục theo từng khách mà không lưu điều kiện đã cam kết.

## 9. Tham khảo thị trường và bằng chứng trong repo

Tham khảo trang chính thức ngày 08/10/2026: [Brand24 pricing](https://brand24.com/prices/) niêm yết Individual $249/tháng hoặc $199/tháng khi trả năm, 3 keywords và 2.000 mentions. [Octolens pricing](https://octolens.com/pricing) hiển thị Pro $159/tháng khi trả năm, 15.000 mentions và 10 keywords. Hai sản phẩm bán monitoring/mentions, không tương đương trực tiếp với “lượt nghiên cứu” BrandTracker; không suy ra khách Việt sẽ trả tiền chỉ từ giá đối thủ.

[GummySearch thông báo đóng cửa](https://gummysearch.com/closing-time/) cho thấy không nên dùng giá cũ của sản phẩm này làm đối thủ đang hoạt động. Bài học áp dụng ở đây là cần kiểm soát rủi ro phụ thuộc nguồn và kiểm chứng mô hình bằng khách thật, không coi một repo scraper là độ phủ thương mại được bảo đảm.

Code đối chiếu: `BusinessService.cs` (đơn/quota/thanh toán), `ResearchAnswerEndpoints.cs` và `ResearchAnswers.cs` (receipt/hoàn lượt tổng hợp), `LiveResearchEndpoints.cs` (thu thập và tổng hợp riêng), `CommercialService.cs` (bảng giá mẫu/quote/ưu đãi), `CommercialEndpoints.cs` (API thương mại), `commercial.js` (checkout và ưu đãi). Xem thêm [quy trình vận hành](business-subscriptions.vi.md).

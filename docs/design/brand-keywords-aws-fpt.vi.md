# Hồ sơ kiểm chứng keyword — AWS, FPT Software, FPT University

Ngày 07/11/2026. Ba đối tượng do người dùng chọn. Tài liệu này chốt identity/query/review rules để triển khai KW-PROFILE/KW-DISCOVERY trong [plan UI và keyword](../plans/2026-11-07-ui-consolidation-brand-keywords.vi.md). Ba mẫu tùy chọn đã có trong `frontend/public/brand-identity-seeds.json`: chỉ áp vào nháp theo thao tác người dùng, sau đó phải rà soát và lưu qua [API identity](../architecture/brandtracker-brand-identity-api.v1.md). Không tự tạo profile trong database đang dùng; đây không phải kết quả thu thập thật.

Ba đối tượng bao phủ cloud, dịch vụ CNTT và giáo dục. Đây là bộ kiểm chứng nhận diện theo lựa chọn mới; taxonomy không được ép cả ba thành một ngành B2C hoặc coi mọi đối tượng mang tên FPT là cùng brand.

## 1. Identity và ranh giới

| Hồ sơ | Tên chính/alias đề xuất | Tín hiệu cần ngữ cảnh | Không tự đồng nhất |
|---|---|---|---|
| AWS | Amazon Web Services; AWS khi có ngữ cảnh cloud/Amazon/service | EC2, S3, Lambda, IAM, RDS, EKS; billing/certification cần xác định đối tượng | Amazon bán lẻ; American Welding Society; mã AWS không có ngữ cảnh; Lambda/S3 riêng lẻ |
| FPT Software | FPT Software; FSoft/FSOFT là alias ứng viên có nguồn chính thức | Phần mềm FPT, outsourcing, nhân viên FPT; phải có tín hiệu phân biệt đơn vị | Tập đoàn FPT nói chung, FPT IS, FPT Telecom/Internet, FPT University |
| FPT University | FPT University; Đại học FPT; Trường Đại học FPT; FPTU; DaiHocFPT là biến thể truy vấn cần kiểm chứng | Sinh viên FPT, FPT campus/địa điểm; chưa đủ để phân biệt các trường trong hệ giáo dục | FPT Education toàn hệ, FPT Polytechnic, Greenwich, Swinburne, FSB và FPT Software |

Nguồn đối chiếu: [AWS overview](https://docs.aws.amazon.com/whitepapers/latest/aws-overview/introduction.html), [FPT Software About Us](https://fptsoftware.com/about-us), [FSoft brochure2026](https://fptsoftware.com/-/media/Project/FPT%20Software/FSO/FSoft_Brochure_Jan-2026), [Đại học FPT](https://daihoc.fpt.edu.vn/), [hệ sinh thái FPT Education](https://fpt.edu.vn/). Các biến thể có/không dấu/viết liền là đề xuất discovery, không phải khẳng định tên thương mại chính thức.

## 2. Domain và handle

- AWS: `aws.amazon.com` và các subdomain thuộc nó như `docs.aws.amazon.com` là tín hiệu identity. `amazon.com` chung không tự đủ. URL lookalike như `aws.amazon.com.example.test` không match domain.
- FPT Software: `fptsoftware.com` là tín hiệu trực tiếp. `fpt.com` là domain tập đoàn, không được dùng làm bằng chứng đủ cho mọi đơn vị. Thông báo [đổi email domain2023](https://fptsoftware.com/newsroom/news-and-press-releases/news/fpt-software-migrating-to-new-email-domain) giúp giải thích legacy `fsoft.com.vn`; không coi email/domain legacy là đường crawl đã được xác minh.
- FPT University: `daihoc.fpt.edu.vn` là tín hiệu trực tiếp; `fpt.edu.vn` là toàn hệ giáo dục nên cần thêm ngữ cảnh. Các campus/handle phải xác minh từng URL trước khi whitelist.
- Domain/handle match phục vụ nhận diện; không đồng nghĩa có quyền thu mọi path, console, tài khoản hoặc nội dung trên domain đó.

## 3. Query seed trung tính

| Hồ sơ | Query ưu tiên | Query mở rộng có kiểm soát |
|---|---|---|
| AWS | `Amazon Web Services`, `AWS cloud`, `AWS Amazon` | `AWS EC2`, `AWS S3`, `AWS Lambda`, `AWS billing`, `AWS certification` |
| FPT Software | `FPT Software`, `FSoft` | `FSOFT`, `phần mềm FPT Software`, `FPT Software dịch vụ`, `FPT Software tuyển dụng` khi scope employer được bật |
| FPT University | `FPT University`, `Đại học FPT`, `FPTU` | `dai hoc fpt`, `DaiHocFPT`, `FPT University học phí`, `FPT University sinh viên` |

Mỗi chuỗi là query riêng, không nối mọi alias thành một câu dài hoặc tự thêm canonical name vào tất cả alias query. Quote/OR/minus chỉ được dùng khi connector đích đã xác nhận hỗ trợ; web Facebook/TikTok/YouTube không mặc định dùng cùng cú pháp API.

Luôn giữ query trung tính để không chỉ tìm nội dung phàn nàn. Facet chất lượng/giá/phục vụ/chi phí là bổ sung; không để các từ chê thành điều kiện cần của mọi query. Query tuyển dụng/certification không tự được diễn giải thành phản hồi về chất lượng dịch vụ brand; intent và đối tượng phản hồi cần được phân loại sau.

## 4. Quy tắc Related/Ambiguous/Unrelated

1. Match nguyên cụm theo token boundary; giữ Unicode gốc, có normalization riêng cho case/dấu/khoảng trắng. Không nhận `aws` bên trong một từ dài là tên brand.
2. Canonical phrase/alias đã duyệt mạnh hơn từ khóa dịch vụ chung. AWS riêng lẻ hoặc FPT riêng lẻ phải có ngữ cảnh, không được gán confidence giả100%.
3. Tên đơn vị cụ thể thắng tín hiệu tập đoàn chung khi xác định target; bài nhiều đơn vị vẫn có thể liên quan nhiều brand. Exclusion là giải thích/disambiguation, không phải lệnh xóa bài có nhắc cả đối tượng đúng và đối thủ.
4. Trong bài so sánh Software/University, match từng đoạn và comment target; không gán mọi comment cho cả hai. Comment thiếu target→Ambiguous.
5. Reply không nhắc brand có thể kế thừa context từ post/parent đã xác nhận một target; thiếu/cyclic parent hoặc nhiều target→review.
6. Content chỉ nhắc sản phẩm chung hoặc URL người khác trích lại vẫn cần xác định ngữ cảnh. Không suy người bình luận là khách hàng đã xác minh.

## 5. Challenge set tối thiểu

Những câu dưới là **mẫu tự soạn để kiểm thử logic**, không là comment đã thu thập hoặc kết luận về các doanh nghiệp.

| Mẫu | Target | Kỳ vọng và lý do |
|---|---|---|
| “Tìm tài liệu Amazon Web Services.” | AWS | Related: tên đầy đủ |
| “AWS EC2 và chi phí cloud trong bài thử nghiệm.” | AWS | Related candidate: alias + ngữ cảnh |
| “AWS là viết tắt của tổ chức hàn.” | AWS | Unrelated với cloud target; nghĩa khác được nêu rõ |
| “Mình thấy chữ AWS.” | AWS | Ambiguous: thiếu ngữ cảnh |
| “Lambda và S3 trong một ký hiệu nội bộ.” | AWS | Ambiguous/Unrelated tùy context; không suy từ tên sản phẩm chung |
| “Link docs.aws.amazon.com của AWS.” | AWS | Related candidate: domain đúng, không tự fetch URL |
| “Link aws.amazon.com.example.test.” | AWS | Không domain match; chống lookalike |
| “Tài liệu FPT Software.” | FPT Software | Related: tên đơn vị |
| “FSOFT trong bài mô phỏng về dịch vụ CNTT.” | FPT Software | Related candidate sau khi alias được duyệt |
| “FPT có nhiều mảng kinh doanh.” | FPT Software | Ambiguous: tập đoàn chung |
| “Đăng ký Internet FPT Telecom.” | FPT Software | Unrelated nếu không có thông tin Software |
| “So sánh FPT Software và FPT University.” | Cả hai | Post có hai target; comment cần target riêng |
| “FPT IS cung cấp phần mềm.” | FPT Software | Không tự Related chỉ vì có FPT + phần mềm |
| “Thông tin Trường Đại học FPT.” | FPT University | Related: cụm định danh |
| “dai hoc fpt trong truy vấn không dấu.” | FPT University | Related candidate theo normalization |
| “FPTU đăng thông tin tuyển sinh.” | FPT University | Related candidate theo alias đã xác nhận |
| “Sinh viên FPT chia sẻ.” | FPT University | Ambiguous: chưa biết đơn vị giáo dục |
| “FPT Polytechnic trong bài mô phỏng.” | FPT University | Unrelated nếu chỉ nói đơn vị khác |
| Reply “Thông tin này ở đâu?” dưới post một target đã xác nhận | Brand của post | Inherit context; không bắt reply lặp keyword |
| Reply “Ở đó học thế nào?” dưới bài so sánh nhiều trường | FPT University | Ambiguous: chưa đủ target |

Trước khi báo chất lượng phải mở rộng bằng dữ liệu thực có quyền sử dụng, gán nhãn độc lập và adjudication. Challenge set giúp bắt lỗi logic, không là benchmark precision/recall của mạng xã hội.

## 6. Tối ưu lượng dữ liệu liên quan

- Đo unique relevant posts tăng thêm trên mỗi query/request, tỷ lệ trùng, tỷ lệ Ambiguous/Unrelated và pending comments/replies.
- Query budget có phần khai thác truy vấn đã có yield tốt và phần khám phá alias/ngữ cảnh mới; không tự xóa query hiếm nhưng có tín hiệu quan trọng.
- Lưu `profileRevision`, `queryPlanVersion`, query source/ranking/time window và lý do match. Job đang chạy dùng snapshot đã duyệt, không đọc alias mới giữa chừng.
- Khi một canonical post xuất hiện ở nhiều query, thu một lần và giữ nhiều discovery observations. Mục tiêu là tăng bản ghi đúng/độc lập, không tăng số lượt crawl trùng.
- Các cap hiện có như số bài/platform,50 comment/bài trong live flow phải được hiển thị; việc nâng cap cần budget/resume và source-access gate, không chỉ sửa UI thành “không giới hạn”.

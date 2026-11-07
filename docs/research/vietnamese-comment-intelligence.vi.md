# Xử lý comment tiếng Việt và teencode

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày cập nhật: 08/10/2026. Bản triển khai: `vi-social-v1`, `comment-quality-v2-vi-social`, `research-answer-v6-vi-social`.

Cập nhật tiếp theo: `research-answer-v7-local-semantic` đã thêm [embedding cục bộ đọc trực tiếp comment](../../tools/local-semantic/README.md), dùng multilingual E5 Small sau chuẩn hóa tiếng Việt. Không cần trích xuất mention trước. Đây là cửa sổ truy hồi có giới hạn, chưa phải semantic index toàn kho. Những mục “chưa triển khai retrieval” bên dưới mô tả phạm vi của bản chuẩn hóa ban đầu.

## Đã áp dụng từ nghiên cứu

| Nguồn gốc | Ý tưởng áp dụng | Code / giới hạn |
|---|---|---|
| [ViSoLex, COLING 2025](https://aclanthology.org/2025.coling-demos.18/) | Tách nhận diện từ phi chuẩn và chuẩn hóa từ vựng thành một lớp trước tác vụ phân tích. | `VietnameseText.cs`: bản đọc chuẩn hóa riêng, từ điển nhỏ có điều kiện, giữ các từ chưa rõ nghĩa. Đây là phương án CPU do project viết, **không phải chạy mô hình teacher/student hoặc Rule Attention Network của paper**. |
| [ViLexNorm, EACL 2024](https://aclanthology.org/2024.eacl-long.85/) | Chuẩn hóa văn bản MXH là tác vụ riêng, cần đối chiếu với lời gốc. | Lưu vị trí UTF-16 của từng thay thế; trích dẫn vẫn chọn span từ lời gốc. Fixture dùng chung giữa C# và Python để phát hiện khác biệt. Không nhập dataset vào production/training. |
| [ViGoEmotions, EACL 2026](https://aclanthology.org/2026.eacl-long.129/) | Cảm xúc là nhiệm vụ riêng; emoji có ý nghĩa với văn bản MXH. | Giữ emoji, dấu và phủ định; không suy sentiment = giá trị. Cue cảm xúc được phép abstain. Chưa triển khai bộ phân loại 27 cảm xúc. |
| [ViSoBERT, EMNLP 2023](https://arxiv.org/abs/2310.11166) | Backbone chuyên văn bản MXH Việt Nam là ứng viên phù hợp để fine-tune. | Chưa nạp pretrained weights hay gọi encoder là classifier hoàn chỉnh. Cần dữ liệu người gán nhãn đúng miền trước khi so sánh với baseline CPU. |

Repo ViSoLex đã clone vào `artifacts/research-visolex`, commit `53c62c728eb07610fafdde25df86f0340069ec19`. LICENSE kiểm tra: MIT, Copyright (c) 2024 HaDung2002. Chỉ tham khảo thiết kế; không sao chép toàn bộ từ điển giải nghĩa tự động, không thực thi script upstream hoặc tải checkpoint. Lexicon đang dùng được viết riêng trong project, có version. Các quyết định thích nghi trên là thiết kế của BrandTracker, không phải kết quả thực nghiệm mà các paper đã chứng nhận cho sản phẩm.

## Luồng vận hành

1. Giữ nguyên `Content.Body`, thông tin reply, tác giả và tương tác đã có.
2. Tạo view chuẩn hóa trong bộ nhớ. Ví dụ `mik ... k đc` → `mình ... không được`. Cụm `50k`, `50 k`, mã OTP, URL, email, @mention, hashtag, code và acronym viết hoa được bảo vệ. Không tự thêm dấu toàn câu.
3. Xét từng mệnh đề để phân biệt dấu hiệu trải nghiệm, câu hỏi, giả định, lời dẫn lại, cách nói bóng và phủ định khó khăn. Đây là quy tắc thận trọng, không phải parser ngữ nghĩa hoàn chỉnh.
4. Chấm các chiều thông tin và ưu tiên đọc; trùng bản chuẩn hóa cùng một nhóm. Không suy trùng = bot, không nâng độ tin cậy theo số like. Không xóa bình luận vì bị đánh giá thấp.
5. Chọn đa dạng nhánh, phản biện, trải nghiệm và một phần comment chưa rõ; kèm parent context như pipeline trước.
6. AI đọc lời gốc, quan hệ reply và nhãn gợi ý chưa kiểm chứng. Dẫn chứng tiếp tục lấy bằng quote ID từ **văn bản gốc**, không dùng câu đã chuẩn hóa làm lời tác giả.

Khâu ingest `SignalFilter` và khâu đọc `CommentQuality.Assess` cùng dùng lớp tiếng Việt. Chỉ nhãn gợi ý thay đổi; quyết định lưu giữ vẫn giữ comment ngắn và không đổi chính sách dữ liệu đã xóa/hết hạn. Metadata filter đã lưu của các comment cũ không bị backfill tự động; đánh giá trong trang hội thoại và lựa chọn cho phân tích mới được tính lại bằng phiên bản mới. Cache câu trả lời được tăng version để không dùng lại kết quả cũ cho yêu cầu mới; hồ sơ phân tích lịch sử vẫn giữ nguyên.

## Ví dụ hành vi

| Lời gốc | Cách xử lý mong đợi |
|---|---|
| `mik thanh toán 5$ xong cũng k đc nữa 😢` | Có lời tự thuật và khó khăn; giữ nguyên quote, chuẩn hóa cho việc nhận diện. |
| `Nếu mình trả 5$ thì sao?` | Câu hỏi/giả định; không xem là đã trả tiền. |
| `Mình ko gặp vấn đề` | Phủ định khó khăn; không gắn khó khăn từ riêng chữ “vấn đề”. |
| `Tôi thắp hương chờ các cụ phù hộ :))` | Cách nói bóng cần ngữ cảnh; không coi từ “chờ” là đủ bằng chứng trải nghiệm. |
| `Mình đã mất 5 triệu. Làm sao đòi lại?` | Giữ trải nghiệm ở mệnh đề đầu, nhận diện câu hỏi ở phần sau. |
| `mik cũng vậy` trả lời comment cha | Đồng tình cần đọc cha; không nhận chi phí/thời gian của cha làm trải nghiệm của người trả lời. |

Một câu có nhiều mệnh đề có thể đồng thời mang nhiều vai trò. Nhãn không phải kết luận về toàn bộ người viết. Những câu hỏi tu từ, châm biếm, lời dẫn gián tiếp không có dấu ngoặc, trộn tiếng Anh, tiếng địa phương và các dạng teencode mới vẫn có thể bị nhận sai.

## Huấn luyện Python

`tools/comment-quality/vietnamese.py` đọc chính lexicon embedded trong C#. `train.py` cung cấp cả trường raw và trường `vi_*`, tách `question/post/parent/text` để không nhập lời người khác thành lời tác giả. Giữ dấu, emoji, phủ định. Kiểm tra rò rỉ dữ liệu bằng bản chuẩn hóa bên cạnh điều kiện tách thread/author; teencode và chính tả chuẩn không được nằm ở hai split khác nhau nếu canonical text giống nhau.

Baseline vẫn là character TF-IDF + logistic regression + sigmoid calibration, không gọi AI. Model artifacts ghi `normalization_version` và format `raw+vi/question/post/parent/text-v2`. Không dùng artifact v1 với input v2; cần train lại. Artifact v2 phải đi cùng mã preprocessing và lexicon cùng version. `deployment_approved=false` vẫn bắt buộc: không tự đưa model chưa được đánh giá vào production.

Chạy kiểm thử:

```powershell
python -m unittest discover -s tools/comment-quality -p "test_*.py"
dotnet test backend/tests/TopProblem.Tests --filter "FullyQualifiedName~VietnameseIntelligenceTests"
```

Fixture là các tình huống do lập trình viên viết để kiểm tra hợp đồng, **không phải gold set đại diện xã hội Việt Nam**. Không suy ra accuracy, precision hoặc recall từ tỷ lệ pass của unit test.

## Phần chưa được chứng minh / tiếp theo

- Chưa có nhãn chuyên gia và holdout thật để đo mức tăng chất lượng câu trả lời. Quy tắc chưa được hiệu chuẩn; `Confidence=null`, `Authenticity=Unknown` giữ nguyên.
- Chuẩn hóa không thay thế semantic retrieval. Kho vẫn cần embedding comment + context, reranker theo câu hỏi và đánh giá recall độc lập; bản này tối ưu cách chọn/đọc comment trong hội thoại đã truy hồi.
- Cần bộ nhãn đa nền tảng và lĩnh vực, giữ các câu teencode/không dấu/địa phương. So sánh raw-only, raw+normalization, +parent context; đánh giá riêng câu hỏi, phủ định, câu đùa, trường hợp hiếm.
- Khi đủ nhãn: fine-tune ViSoBERT hoặc SetFit, so sánh với baseline CPU bằng macro-F1, calibration, tỷ lệ abstain và recall của bằng chứng được giữ lại. Chỉ chọn model nếu cải thiện hữu ích so với chi phí/độ trễ.
- Không có bot/person classifier đáng tin từ một câu đơn lẻ. Không suy thị trường hoặc tỷ lệ dân số từ nhóm bình luận tự chọn.

## Kiểm tra triển khai

- Build .NET thành công, không cảnh báo. Lượt cuối: **376/376** kiểm thử .NET đạt, không skip, có SQL integration (`artifacts/vi-social-release-tests`). Một lượt trước có ca Reddit lệch ngưỡng thời gian chờ; hai lượt hồi quy sau tối ưu cache regex đều đạt, không nới assertion của ca đó.
- **7/7** kiểm thử Python đạt. Có 16 tình huống chuẩn hóa dùng chung để kiểm tra C#/Python, bảo toàn raw và tính idempotent; kiểm tra rò rỉ giữa teencode và văn bản chuẩn qua split.
- Hai kịch bản UI hiện có đạt: bảng chất lượng (chi tiết chiều điểm, paging 50, mobile/dark) và tổng hợp một bài (scope, chống gửi lặp, dẫn chứng/phản chứng). Kiểm tra API/UI thật với đăng nhập và chặn truy cập vô danh đạt; screenshot mobile đã được xem lại.
- Một bài thật có 174 comment: phiên bản mới xác định 14 ứng viên, trả 50 hồ sơ đầu, có dấu hiệu chuẩn hóa teencode. 5 lượt đọc API cục bộ mất 108/106/102/90/82 ms, gồm DB và HTTP (`artifacts/vi-social-live-result.json`). Đây không phải cam kết latency hay benchmark tải lớn.
- Số ứng viên ít hơn **không chứng minh chất lượng tốt hơn**. Không đo semantic accuracy bằng số nhãn; chưa gọi AI tổng hợp lại để tuyên bố câu trả lời cuối đã cải thiện. Các phép thử mới không phát sinh lượt AI thật.

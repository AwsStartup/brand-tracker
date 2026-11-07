# BrandTracker: chuẩn đánh giá comment và tổng hợp bằng chứng v1

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Ngày nghiên cứu: **08/10/2026**. Phạm vi tìm kiếm: paper, nguồn tác giả và repo công khai truy cập được trước ngày này. Đây là **rubric nội bộ đề xuất**, chưa phải tiêu chuẩn khoa học phổ quát hay mô hình đã được xác nhận trên dữ liệu BrandTracker. Không tuyên bố đã khảo sát hết công bố của tháng 10.

Cập nhật triển khai tiếng Việt/teencode: xem [thiết kế, paper áp dụng và giới hạn](../research/vietnamese-comment-intelligence.vi.md). Bộ lọc mới hỗ trợ tiếng Việt theo mệnh đề; các số kiểm thử và thử nghiệm ở mục 9 dưới đây là kết quả của phiên bản trước cập nhật này.

## 1. Quyết định sản phẩm

Đơn vị giá trị là một **mệnh đề có ngữ cảnh và nguồn**, không phải một comment, một từ khóa hay một điểm sentiment. Một comment có thể chứa nhiều mệnh đề; nhiều reply ngắn có thể cùng hoàn thiện một mệnh đề. Bắt đầu từ một bài và cây reply, sau đó mới so sánh các bài độc lập.

Ví dụ mô phỏng:

- A: “Tôi mất 3 giờ mỗi tuần đối soát vì đơn trên hai kênh không khớp.”
- B trả lời A: “Mình cũng vậy.”
- C trả lời A: “Đổi sang công cụ X xử lý được, nhưng phí 600k/tháng.”
- D: “Bên mình không bị; một kênh bán hàng là đủ.”

Kết quả cần có: vấn đề đối soát của người bán đa kênh; ảnh hưởng thời gian A tự khai; giải pháp hiện có và chi phí C tự khai; giới hạn rằng trường hợp một kênh của D khác. B chỉ hỗ trợ diễn giải đồng tình, **không được gán 3 giờ/tuần cho B**. “Có thể thử công cụ đối soát rẻ hơn” là giả thuyết, chưa phải nhu cầu thị trường đã xác thực. Like nhiều không thay đổi bản chất bằng chứng này.

## 2. Những điểm yếu tìm thấy trong code

1. `SignalFilter.Evaluate` dùng dấu hiệu chủ yếu tiếng Anh và trả `Keep` cho phần lớn văn bản; số lượng signal không tương đương giá trị nghiên cứu tiếng Việt.
2. `ThreadIntelligence.SubmitAsync` trước đây xếp theo số signal rồi lấy budget. Các đơn vị được trích xuất riêng, chưa tạo một kết luận thống nhất cho cả bài. Số `Processed` chỉ cho biết tiến độ, **không phải số vấn đề đã xác nhận**.
3. `ResearchAnswers.ExecuteAsync` trước đây lấy top tương tác 8 + mới 6 + cũ 6 + seed, tối đa 24/bài; context chỉ lấy cha trực tiếp. Comment ít like nhưng có chi phí, cơ chế hoặc phản biện có thể không được đọc.
4. `ResearchSynthesisProvider` đã có tổng hợp và kiểm tra trích dẫn, nhưng chất lượng mẫu đầu vào là nút thắt. Đổi prompt hoặc tăng số token đơn thuần không giải quyết được mất bằng chứng từ đầu.
5. Tìm semantic hiện còn dựa một phần vào embedding các mention đã trích xuất. Comment chưa được trích xuất có thể thiếu đường truy hồi semantic. Bản này cải thiện lựa chọn **trong bài đã truy hồi**, chưa thay thế toàn bộ retrieval.
6. Chưa có tập nhãn người đánh giá, kiểm tra độ đồng thuận, benchmark theo lĩnh vực/nền tảng, hay calibration. Vì thế chưa thể gọi điểm 80/100 là “80% đáng tin”.

## 3. Paper và repo đã đối chiếu

| Nguồn | Kết quả liên quan | Quyết định cho BrandTracker |
|---|---|---|
| [ViGoEmotions, EACL 2026](https://aclanthology.org/2026.eacl-long.129/), bản sửa 26/03/2026 | 20.664 comment tiếng Việt, 27 loại cảm xúc; kết quả tốt nhất báo cáo macro-F1 61,50%. Xử lý emoji có ảnh hưởng. | Giữ dấu, emoji, phủ định; cho phép nhiều cảm xúc và nhãn chưa rõ. Không dùng sentiment làm điểm giá trị. |
| [In Bad Faith, arXiv 03/02/2026; ASONAM 2025 proceedings](https://arxiv.org/abs/2602.03090) | Đánh giá chất lượng tương tác với bài gốc, không chỉ độc hại trong câu độc lập. | Xét đúng chủ đề, vai trò reply; không suy tỷ lệ bad-faith của người Việt từ mẫu X/Twitter trong paper. |
| [Article and Comment Frames Shape the Quality of Online Comments, 29/03/2026, sửa 20/04](https://arxiv.org/abs/2603.27889) | Nghiên cứu liên hệ khung diễn đạt của bài/comment và chất lượng hội thoại trên dữ liệu báo chí. | Context bài và nhánh phải đi cùng comment; không coi bất đồng là kém chất lượng. |
| [When Models Disagree, 27/05/2026](https://arxiv.org/abs/2605.29025) | Preprint cho thấy bất đồng giữa mô hình có thể phản ánh khác biệt diễn giải mà accuracy đơn lẻ không thể hiện. | Lưu nhãn chưa chắc và hàng đợi người kiểm tra; đồng thuận AI không thay thế gold labels. |
| [FATe of Bots, 05/02/2026](https://arxiv.org/abs/2602.05200) | Phân tích dữ liệu, công bằng, minh bạch và hệ quả gán nhầm bot. | Tách `authenticity=unknown` khỏi tín hiệu lặp/quảng cáo; không loại comment chỉ vì nghi bot. |
| [ViCTSD, 2021](https://arxiv.org/abs/2103.10069), [repo tác giả](https://github.com/tarudesu/ViCTSD) | Dataset tiếng Việt có hai nhiệm vụ constructive và toxic. | Hai trục độc lập: comment khó chịu vẫn có thể nêu trải nghiệm thật; lịch sự vẫn có thể vô thông tin. |
| [ViSoBERT, EMNLP 2023](https://arxiv.org/abs/2310.11166) | Encoder dành cho văn bản mạng xã hội tiếng Việt. | Ứng viên backbone để fine-tune sau khi có nhãn đúng miền; không mặc định backbone là classifier hoàn chỉnh. |
| [SetFit](https://github.com/huggingface/setfit) | Few-shot classification dựa Sentence Transformers, hỗ trợ backbone đa ngôn ngữ. | Ứng viên cạnh tranh với baseline CPU khi nhãn còn ít. Kết quả benchmark của repo không phải kết quả BrandTracker. |
| [Sentence Transformers](https://github.com/huggingface/sentence-transformers) | Embedding, retrieval, reranking. | Dùng semantic relevance cho cặp câu hỏi–comment–context ở giai đoạn tiếp theo; không gọi lexicon là semantic. |
| [Snorkel](https://github.com/snorkel-team/snorkel) | Weak supervision bằng các hàm gán nhãn. | Rule tạo nhãn yếu/ứng viên; không dùng chính nhãn yếu làm test gold. Chưa cần thêm runtime dependency. |
| [scikit-learn calibration](https://scikit-learn.org/stable/modules/calibration.html) | Hiệu chuẩn xác suất cần dữ liệu tách biệt với huấn luyện. | Baseline Python: train / validation để calibration / test, tách theo hội thoại, kiểm tra trùng. |

Các khuyến nghị triển khai trong tài liệu này là suy luận thiết kế từ nghiên cứu và hiện trạng code; các paper trên **không chứng nhận công thức điểm** ở mục 5.

Snapshot GitHub kiểm tra qua API ngày 08/10/2026, commit gần nhất không sau ngày chốt:

| Repo | Commit | Ngày UTC | License repo từ API |
|---|---|---|---|
| huggingface/setfit | `d70dad84de757d30f03465d120e0d3fad2c725b0` | 06/10/2026 | Apache-2.0 |
| huggingface/sentence-transformers | `88b686f307149f4cc189ba08f3d6f929c31459a7` | 08/10/2026 | Apache-2.0 |
| snorkel-team/snorkel | `45824f9867228c6cb6c9fdc2afd2b7e5bb7fd0b3` | 10/04/2026 | Apache-2.0 |
| scikit-learn/scikit-learn | `e316dbeeebfd8f38cf293d6443ce81aaa33686d3` | 07/10/2026 | BSD-3-Clause |
| tarudesu/ViCTSD | `e1ffb854ef7b7b7ae45a56d132c1f125e02e55e2` | 17/05/2024 | Chưa được API nhận diện |
| [ricardo-tran/ViGoEmotions](https://github.com/ricardo-tran/ViGoEmotions) | `10606ae7806e77691c56549d4d2b124883342d28` | 14/05/2026 | Chưa được API nhận diện |

License code không tự cấp quyền cho mọi dataset/model weight. Hai corpus tiếng Việt hiện chỉ được tham khảo, **chưa nhập vào bộ train thương mại**. Ưu tiên data BrandTracker có quyền sử dụng và người đánh giá gán nhãn. Chưa tải model weights hoặc chạy mã của các repo nghiên cứu.

## 4. Rubric nhiều trục dành cho người gán nhãn và mô hình tiếp theo

| Trục | Thang/nhãn chuẩn nội bộ | Ý nghĩa và điều kiện |
|---|---|---|
| Liên quan câu hỏi | 0 ngoài phạm vi; 1 bối cảnh; 2 trực tiếp; U chưa rõ | Đánh giá cả câu hỏi, đối tượng, bài gốc và cha. Một comment hay vẫn có thể không trả lời câu hỏi này. |
| Giá trị thông tin | informative / context_only / noise / uncertain | Informative: thêm trải nghiệm, ràng buộc, giải pháp, lý do hoặc phản chứng. Context-only: có ích khi ghép cha. Noise cần người xác nhận; không suy từ độ dài. |
| Cụ thể | 0 khẳng định chung; 1 có đối tượng/tác vụ; 2 thêm tình huống/ràng buộc; 3 có hậu quả hoặc chi tiết kiểm tra được | Không cộng điểm chỉ vì dài hay nhồi con số. |
| Trải nghiệm | 0 không có; 1 lời kể gián tiếp/chưa rõ; 2 tự khai trực tiếp | “Tự khai” không có nghĩa đã xác minh ngoài đời. Trải nghiệm cha không chuyển sang tác giả reply. |
| Căn cứ/lý do | 0 không nêu; 1 giải thích; 2 bằng chứng hoặc chuỗi lý giải kiểm tra được | Link chỉ là nguồn tham chiếu chưa xác minh. Không tự xem có link là đáng tin. |
| Khả năng hành động | 0 không rõ; 1 nhu cầu hoặc ràng buộc; 2 giải pháp/đã thử/kết quả | Giải pháp thất bại cũng có giá trị, phải giữ kết quả và điều kiện thất bại. |
| Vai trò hội thoại | nêu vấn đề / bổ sung / đồng tình / phản biện / giải pháp / hỏi / đùa / chưa rõ | Có thể nhiều nhãn, kèm cạnh `reply_to`, `supports`, `contradicts`, `resolves`. Ba cạnh ngữ nghĩa cuối cần model/người đánh giá, không suy từ ParentId. |
| Cảm xúc theo khía cạnh | positive / negative / neutral / mixed / uncertain | Phải ghi đối tượng cảm xúc: giá, support, chất lượng… Cảm xúc ≠ độ đúng ≠ tính xây dựng. |
| Độc hại | toxic / non_toxic / uncertain, có span | Không dùng độc hại làm hard filter bằng chứng phản ánh thiệt hại. |
| Xác thực tác giả | unknown / automation_signal / verified_automation | Chỉ kết luận automation khi có nguồn kiểm chứng riêng. Hiện dữ liệu text/react không đủ để gán human/bot. |
| Trùng/phối hợp | exact duplicate / near duplicate / possible coordination / unknown | Không cộng mỗi bản sao thành một bằng chứng độc lập. Phối hợp cần dữ liệu thời gian/hành vi ngoài text. |
| Ngữ cảnh | complete / missing_parent / missing_post / cycle / truncated | Không diễn giải độc lập câu ngắn khi thiếu cha. |
| Tương tác | count gốc, loại react, thời điểm quan sát, percentile trong bài | React giận dữ/haha không phải sentiment của tác giả. Không cộng lượt xem với like/share thành độ tin cậy. |
| Độ chắc của nhãn | xác suất đã hiệu chuẩn hoặc null | Null cho rules chưa đánh giá. Không hiển thị “AI tự tin 95%” từ lời model tự khai. |

Hướng dẫn gán nhãn: hai người đánh giá độc lập, thấy bài–cha–con nhưng lượt like nên ẩn ở vòng đầu để giảm thiên lệch. Bất đồng đưa người thứ ba xử lý; lưu cả bất đồng thay vì chỉ nhãn cuối. Quy định trường hợp nói đùa, phủ định, teencode, tiếng Anh trộn Việt, quảng cáo có trải nghiệm thật và tin đồn. `U/uncertain` là nhãn hợp lệ.

## 5. Phiên bản đã triển khai trong code

`CommentQuality.Assess` chạy CPU .NET ngay trong pipeline, không gọi API AI, không xóa raw data và không thay `FilterDecision` lưu trong kho. Hiện thực được **một tập con** rubric: dấu hiệu từ/cụm từ Việt–Anh, vai trò ứng viên, ngữ cảnh tối đa 12 tổ tiên, số reply quan sát được, trùng văn bản chính xác sau NFC/lowercase/gộp khoảng trắng, tương tác theo percentile nội bộ bài.

Thang ưu tiên đọc thử nghiệm:

```text
P = 10 × specificity[0..3]
  + 10 × experience[0..2]
  + 10 × reasoning[0..2]
  + 7,5 × actionability[0..2]
  + 10 × context_complete[0|1]
  + 5 × engagement_percentile[0..1]  (chỉ khi có tín hiệu nội dung cụ thể)
```

Tổng 0–100, **không phải xác suất hoặc chuẩn đã validate**. Các chiều triển khai là proxy quy tắc, chưa bằng nhãn người ở mục 4: ví dụ specificity cộng các dấu hiệu chi phí/thời gian, lý do, giải pháp; experience nhận từ tự xưng + tình huống; reasoning nhận từ chỉ lý do/phản biện. Câu phủ định, mỉa mai hoặc trích lời người khác có thể làm rule sai; vì vậy nhãn chỉ là `Candidate/Uncertain`, model cuối phải đối chiếu văn bản.

Tương tác: chỉ lấy một loại count (`reactions`, `likes`, hoặc score), không cộng chồng. Không có count → null; không diễn giải 1,2K thành số chính xác. Percentile dùng midrank trong cùng bài; một quan sát đơn lẻ không được bonus. Reddit score âm được giữ trong thứ hạng. Số react không quyết định cảm xúc hoặc sự thật.

Chọn mẫu `CommentQuality.Select`:

1. Dành tối đa 1/4 ngân sách anchor cho các kết quả truy hồi liên quan, xếp tiếp theo giá trị.
2. Giữ ứng viên phản biện, giải pháp, trải nghiệm. Nếu budget ≥4, giữ ít nhất một comment chưa rõ để tránh rule loại sạch cách diễn đạt mới.
3. Chọn tiếp theo điểm biên, trừ 65 điểm cho mỗi mẫu trùng đã chọn, 12 cho mỗi mẫu cùng nhánh, 8 cho mỗi mẫu cùng tác giả biết được. Đây là giảm ưu tiên mềm, không loại vĩnh viễn.
4. Luôn có giới hạn count, thứ tự ổn định. Cùng nội dung nhưng không có author không bị tự gom thành một người.

Tích hợp:

- Phân tích đơn vị: ưu tiên bài gốc rồi các comment được chọn theo giá trị. `MaxUnits` vẫn là ngân sách cứng, pipeline có version mới.
- Trả lời nghiên cứu: quét tối đa 2.000 comment/bài cộng seed truy hồi, chọn tối đa 24 anchor/bài, tối đa 4 bài. Tải tổ tiên tối đa 12; đưa tối đa 3 tổ tiên gần nhất/anchor vào ngân sách trích đoạn. Mẫu vượt giới hạn được công bố là thiếu coverage.
- Giữ nguyên tối đa **3 lượt model** (chọn bài, tổng hợp, kiểm chứng), một ngân sách 26.000 ký tự văn bản nguồn. Chỉ dẫn tổng hợp yêu cầu hiểu từng bài trước, tách nguồn độc lập, rồi liên kết nhiều bài. Đây chưa phải một job map/reduce đầy đủ cho mọi nhánh trong bài lớn.
- `ResearchSource.Assessment` gửi tín hiệu và mã tác giả băm theo nền tảng; model không được coi đó là bằng chứng. Chuỗi liên kết gốc vẫn quan trọng hơn điểm.
- Thay đổi score/metadata nguồn làm revision đổi để kết quả dựa tương tác cũ không được coi là mới.
- `GET /api/threads/{id}/comment-quality?offset=0` trả profile 50 comment/lần, summary, snapshot; phân quyền và public-catalog filter như dữ liệu hội thoại. Quá 5.000 comment hiện yêu cầu chế độ lô, chưa trả điểm giả cho phần còn lại.
- Trang hội thoại có bảng giải thích điểm, mở từng hàng xem chiều đánh giá và đi tới lời gốc. Bảng cuộn thêm 50 hàng theo yêu cầu; snapshot đổi thì tải lại để tránh ghép hai phiên bản.
- Nút **Tổng hợp bài này** nhận câu hỏi riêng và khóa phạm vi bằng `postIds=[bài đang mở]`. Hiển thị bằng chứng, suy luận, giả thuyết, cách kiểm chứng và phản biện ngay trong bài. Dùng API quota/idempotency hiện có; kiểm tra lại cùng lượt không tự tạo lượt mới. Không tự chạy AI khi mở trang.
- AI chọn `quoteId` từ các đoạn nguyên văn có sẵn, tối đa 400 ký tự/đoạn, giữ cặp Unicode. Server khôi phục quote và sourceId, từ chối mã ngoài danh sách, rồi kiểm tra ý nghĩa ở lượt cuối. Không yêu cầu AI chép lại nguyên văn. Điều này ngăn lỗi trích sai chữ nhưng không chứng minh diễn giải đúng.
- Bước tổng hợp cho phép trả lời phần có bằng chứng khi câu hỏi có nhiều vế; thiếu lời gốc bài không tự làm mất giá trị các comment tự đủ ngữ cảnh. Câu hỏi xin hướng dẫn chỉ chứng minh nhu cầu hướng dẫn, không chứng minh sản phẩm bị lỗi. Kiểm chứng phải xét cả giả định mới trong tiêu đề/suy luận, kể cả có chữ “có thể”.
- `authenticity` hiện luôn `Unknown`; `confidence=null`; cảm xúc chỉ là cue hoặc Unknown, không ép Neutral. Toxicity và semantic relation chưa có classifier production.

Không có migration dữ liệu trong phần nâng cấp này. Profile tính từ dữ liệu còn hiệu lực, không tạo kho riêng giữ comment sau khi nguồn bị xóa/hết hạn.

## 6. Python: baseline train trước khi thêm mô hình lớn

Đã có `tools/comment-quality/train.py`. Mô hình CPU: character TF-IDF 3–5 gram → Logistic Regression → sigmoid calibration trên validation riêng. Đây là **baseline so sánh**, không phải semantic model và chưa được tự nạp vào API. Không có dữ liệu người gán nhãn thực tế thì không thể tuyên bố đã train model đáng tin.

Mỗi dòng JSONL cần:

```json
{"id":"sample-001","thread_id":"thread-001","author_key":"pseudonym-001","split":"train","question":"Trở ngại đối soát là gì?","post":"Bài gốc đã ẩn thông tin cá nhân","parent":"Comment cha nếu có","text":"Tôi mất 3 giờ mỗi tuần vì số đơn lệch nhau","label_source":"human","labels":{"value":"informative","sentiment":"negative","toxicity":"non_toxic"}}
```

Ví dụ minh họa schema, không phải dataset đủ để train. `label_source=human` là khai báo provenance, không tự xác thực người gán nhãn; cần hồ sơ reviewer ở quy trình dữ liệu.

```powershell
python -m pip install -r tools/comment-quality/requirements.txt
python tools/comment-quality/train.py artifacts/labeled-comments.jsonl artifacts/value-model --dimension value
python -m unittest discover -s tools/comment-quality -p test_train.py
```

Script từ chối trùng thread, author biết được hoặc text qua train/validation/test; từ chối pseudo-label làm gold, thiếu lớp ở một split, thiếu ID. Giữ dấu/emoji/phủ định. Gán split trước ở cấp nhóm hội thoại; nếu tác giả tham gia nhiều bài, ghép nhóm để tác giả đó chỉ ở một split. Có test theo thời gian/nền tảng bên ngoài để đo domain shift.

Xuất model local, SHA-256 của tập đầu vào, số lượng nhãn, macro-F1, per-class report, log-loss, ECE, coverage và accuracy trên phần không abstain. `deployment_approved=false` luôn mặc định; smoke test dữ liệu mô phỏng chỉ kiểm tra phần mềm, không chứng minh chất lượng classifier. Không commit model có vocabulary từ nội dung riêng tư; chỉ load joblib do chính pipeline tin cậy tạo ra.

Lựa chọn tiếp theo: so sánh baseline với SetFit + encoder đa ngôn ngữ và ViSoBERT fine-tune; dùng cùng split và cùng metric. Chưa thêm service Python vào đường request cho tới khi có model vượt baseline. Khi đạt: service local batch/ONNX với timeout, version, cache theo content revision; lỗi model quay về rules, không làm hỏng câu trả lời.

## 7. Kế hoạch đo chất lượng và điều kiện nâng cấp

Các con số dưới đây là **mục tiêu nghiệm thu đề xuất**, chưa phải kết quả đo:

1. Khởi đầu khoảng 1.200 comment từ ít nhất 60 bài, cân bằng nền tảng, lĩnh vực startup/feedback, độ dài, tương tác thấp/cao. Chủ động thêm reply sâu, sarcasm và phản biện. Lập 100 câu hỏi có đáp án tham chiếu và evidence spans.
2. Đo đồng thuận theo từng chiều (Krippendorff alpha hoặc Cohen kappa tùy thiết kế). Nhãn có bất đồng cao phải sửa hướng dẫn; không che bất đồng bằng model vote.
3. Prefilter cần recall comment mang bằng chứng ≥95% trên holdout; phản biện ≥95%. Độ chính xác chung không đủ: bỏ sót một phản chứng có thể đảo kết luận.
4. Tối ưu retrieval bằng Recall@k, nDCG@k cho câu hỏi–bài–comment. So sánh keyword, embedding, hybrid, reranker trên cùng corpus; lưu riêng kết quả không có đáp án.
5. Đánh giá câu trả lời: đúng trọng tâm, support của từng mệnh đề, sai quy tác giả, bỏ phản chứng, kết luận vượt coverage, hữu ích để hành động. Exact-quote pass không đồng nghĩa semantic support pass.
6. Thử ablation: text-only; +parent; +full branch; +bounded react; +dedup/diversity. Chỉ giữ lớp tạo lợi ích đo được. Thêm nhiều filter không tự động làm kết quả đúng hơn, có thể nhân số lỗi bỏ sót.
7. Theo dõi chi phí/câu trả lời hữu ích, token, số mẫu, CPU p50/p95, tỷ lệ abstain, tỷ lệ cần bổ sung crawl. Đặt ngân sách cứng theo gói trước deep research.

## 8. Lộ trình sau nền tảng đã triển khai

**Ưu tiên 1 – gold set và semantic relevance:** công cụ người đánh giá, version dataset, train/evaluate ba baseline; index embedding của comment + context ngay cả khi chưa có mention. Không dùng nhãn sentiment làm semantic relevance.

**Ưu tiên 2 – bản tổng hợp sâu cho mỗi bài:** bản nhanh theo câu hỏi đã có trong trang hội thoại. Bước tiếp theo là job có budget, phân tích toàn bộ từng nhánh thành mệnh đề với span, người nói, đối tượng, khó khăn, hậu quả, giải pháp, phản chứng; hợp nhất theo nghĩa. Lưu bằng chứng đã đọc/chưa đọc, không suy “không có vấn đề” từ phần chưa đọc. Cache phụ thuộc revision từng nguồn, hết hạn cùng nguồn.

**Ưu tiên 3 – kết luận nhiều bài:** gom mệnh đề theo đối tượng + công việc + trở ngại, xử lý repost/trùng tác giả, phân tầng nền tảng/thời gian; tổng hợp điều kiện đồng thuận và mâu thuẫn. Một bài với 500 reply không bằng 500 nguồn độc lập. Muốn suy rộng thị trường phải có thiết kế mẫu bổ sung.

**Ưu tiên 4 – deep research khi kho thiếu:** native search theo nền tảng đã cấu hình, lập crawl có giới hạn chi phí, chỉ nói đã đọc nguồn nào và hạn chế truy cập nào. Dùng insight thiếu bằng chứng để đề xuất dữ liệu cần thêm, thay vì quét vô hạn.

Chưa giải quyết ở bản này: semantic classifier production, bot detection được kiểm chứng, aspect sentiment, clustering mệnh đề cross-post có lưu trữ, worker phân tích toàn bộ cây >5.000 comment, dashboard chất lượng mô hình. Đây là backlog cụ thể, không nằm trong những tính năng đã công bố hoàn thành.

## 9. Kiểm tra thực tế ngày 08/10/2026

- 355 kiểm thử .NET chạy thành công, không skip, gồm SQL integration; 4 kiểm thử Python thành công. Sau khi chỉnh chỉ dẫn kiểm chứng, chạy lại 6 kiểm thử hợp đồng provider, đều thành công.
- Ba kịch bản trình duyệt: bảng chất lượng, tổng hợp riêng một bài, hồi quy trang chi tiết hội thoại. Bao gồm mobile/dark mode, nội dung HTML được hiển thị như text, tải thêm 50, khóa gửi lặp, cùng requestKey khi xem lại và requestKey mới khi người dùng chủ động tạo lượt mới.
- API thật đọc bài có 174 comment: 20 ứng viên theo rule, trả 50 hồ sơ/trang. Đây không phải precision/recall vì chưa có gold set.
- Thử tổng hợp với `gpt-4o-mini`: các lượt đầu trả rỗng; một lượt sau có diễn giải nhưng bị từ chối do quote sai nguyên văn. Điều này dẫn tới thay đổi lựa chọn `quoteId`, không nới điều kiện kiểm tra trích dẫn.
- Lượt cuối theo câu hỏi cụ thể đọc 39/174 comment, 40 nội dung gồm bài gốc, 3 lượt model, 16.297 input / 470 output tokens, khoảng 12,3 giây. Trả 4 phát hiện, trạng thái `limited`. Các số này chỉ là một phép thử vận hành, **không phải benchmark chất lượng hoặc cam kết latency**.
- Đọc định tính vẫn thấy điểm phải cải thiện: một số phát hiện còn gần dạng tóm tắt comment; câu phỏng đoán của tác giả có thể bị đặt tiêu đề quá chắc; một số mã đoạn trích có thể xuất hiện trong văn bản model. Bộ kiểm chứng dùng cùng model không bảo đảm phát hiện hết các lỗi này. Cần gold set đánh giá ở cấp mệnh đề và so sánh model trước khi quảng bá khả năng kết luận đáng tin cậy.

Kết luận nghiệm thu: tầng dữ liệu/điểm giải thích được, cách chọn mẫu, dẫn chứng nguyên văn và thao tác tổng hợp một bài đã hoạt động. Chất lượng kết luận ngữ nghĩa ở quy mô sản phẩm **chưa được xác nhận**; không gắn nhãn “đã xác thực” cho đầu ra AI.

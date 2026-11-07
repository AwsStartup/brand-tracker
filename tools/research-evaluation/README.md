# Đánh giá truy hồi trước khi đổi model

Đã thêm `paired.py` và phiếu HTML A/B để so sánh tập kết quả nguồn với tổng hợp chủ đề. [Cách chuẩn bị, chấm hai người và đọc báo cáo](../../docs/research/paired-synthesis-evaluation.vi.md). Mẫu có 8 ca tự tạo; chưa có nhãn người thật hoặc điểm chất lượng production.

Đã bổ sung `quality.py` để đo riêng kết luận có căn cứ, độ phủ câu hỏi, từ chối và lỗi thực thi, cùng kiểm tra rò rỉ giữa development/test. [Hợp đồng, lệnh chạy và kế hoạch pilot](../../docs/research/research-quality-evaluation.vi.md). Bộ mẫu tiếng Việt là synthetic; điểm mẫu không phải accuracy của ứng dụng.

Chạy offline, không gọi AI hoặc sửa dữ liệu. Nhận hai file JSON:

```json
[{"id":"q1","question":"Khó khăn dòng tiền của cửa hàng?","slice":"startup-vi-teencode","label_source":"human-adjudicated","judgments":{"facebook:c1":3,"facebook:c2":1,"facebook:c3":0}}]
```

```json
[{"id":"q1","ranked_ids":["facebook:c1","facebook:c3"],"latency_ms":350}]
```

Ví dụ định dạng trên không phải bộ dữ liệu đã được người đánh giá. Grade: 0 không liên quan, 1 liên quan một phần, 2 đúng vấn đề, 3 có bằng chứng cụ thể trực tiếp. Gán nhãn sau khi đọc bài/parent; hai người phân xử các bất đồng. Không dùng thứ tự like làm đáp án chuẩn.

```powershell
python tools/research-evaluation/evaluate.py --cases artifacts/eval-cases.json --runs artifacts/eval-runs.json --output artifacts/eval-report.json --k 20
python -m unittest discover -s tools/research-evaluation
```

Scorer báo Recall@k, nDCG@k, hit chưa được gán nhãn và từng câu hỏi. Bắt buộc có kết quả cho mọi câu hỏi kể cả danh sách rỗng; không bỏ ca thất bại khỏi mẫu. Ca không có bằng chứng liên quan không được tính như recall=1. Unjudged tạm tính gain=0 và được báo riêng; cần gán nhãn thêm trước khi so sánh hệ thống.

Tập pilot cần phủ: câu hỏi không trùng từ; teencode/phủ định; reply ngắn phụ thuộc parent; ý kiến ít like; dữ liệu cũ ngoài 256 nội dung; phản chứng; sai brand; không có evidence; nguồn thiếu hoặc bị chặn. Chia theo hội thoại/cụm copy/thời gian, không chia ngẫu nhiên comment cùng bài giữa train và test. Dữ liệu thật và quote được giữ ở artifacts, không commit thông tin tài khoản vào fixture.

Chưa có tập 1.000 comment được người gán nhãn. SQL regression `CorpusSemanticIndexTests` dùng encoder giả để kiểm tra phạm vi, phiên bản và tính bền vững; không dùng điểm pass của nó làm độ chính xác model. Smoke E5 tiếng Việt hiện có ở `tools/local-semantic/evaluate.py` vẫn là tập ví dụ tự soạn.

# AI workflow và quality gate

Owner thực thi: hoangnhhse183877. Accountable/release gate: huyplay.

1. Annotation guide cho target relevance, positive/negative/neutral/mixed/unknown.
2. Dataset synthetic test kỹ thuật; dataset có quyền + người gán nhãn độc lập để đo chất lượng.
3. Split theo thread/time/source để tránh leakage; không cho replies cùng thread lọt hai tập.
4. Rule baseline → model candidate có license phù hợp → evaluation trên cùng held-out set.
5. Báo relevance precision/recall, sentiment macro-F1/confusion matrix, per-class support,
   unknown/review rate, latency, cost nếu đo được, errors theo ngôn ngữ và loại target.
6. Leader đặt threshold sau baseline, phê duyệt tradeoff; không bịa accuracy hoặc confidence.

Bắt buộc edge cases: A tốt/B tệ, phủ định, mỉa mai, slang, tên trùng, thiếu parent,
parent khen/reply phản đối, multilingual, prompt injection, allegations chưa xác minh.
Với cá nhân, chỉ phân tích thái độ trong phát ngôn công khai liên quan target; không suy đoán
thuộc tính nhạy cảm, sức khỏe hoặc tính cách của tác giả/target.

Evidence quote phải khớp text/revision; classifier/model/taxonomy/prompt version được lưu.
LLM summary không thuộc đường critical của MVP. Training trên Reddit data không mặc định được phép.

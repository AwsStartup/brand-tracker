"""Small authored Vietnamese smoke set; not a representative retrieval benchmark."""
import json
import sys
import time
from pathlib import Path
from engine import E5Encoder, RankEngine, SPACE

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / "tools/comment-quality"))
from vietnamese import normalize_social

documents = [
    ("cloud", "Hóa đơn máy chủ tăng gấp đôi sau khi lượng truy cập tăng, tôi không dự trù nổi ngân sách."),
    ("job", "Em nộp CV hơn ba chục nơi mà chẳng bên nào gọi phỏng vấn, mới ra trường khó kiếm việc quá."),
    ("farm", "Nông dân thu hoạch xong phải bán tháo vì thương lái ép giá, không tìm được đầu ra ổn định."),
    ("payment", "mik thanh toán 5$ xong mà vẫn k dùng đc dịch vụ, gửi hỗ trợ chưa ai trả lời 😢"),
    ("delivery", "Đặt đồ ăn mà shipper tới muộn cả tiếng, đồ nguội hết rồi."),
    ("school", "Lớp đông quá cô không thể theo sát từng bé, phụ huynh không biết con học tới đâu."),
    ("noise", "Haha hóng drama, thắp hương chờ các cụ phù hộ :))"),
    ("game", "Tối qua chơi game với bạn vui thật, cuối tuần lại hẹn nhau."),
]
queries = [
    ("cloud", "Khó khăn kiểm soát chi phí điện toán đám mây"),
    ("job", "Rào cản tuyển dụng đối với sinh viên vừa tốt nghiệp"),
    ("farm", "Vấn đề tiêu thụ nông sản và thu nhập của người trồng"),
    ("payment", "Trả tiền rồi nhưng không truy cập được sản phẩm"),
    ("delivery", "Trải nghiệm giao hàng thực phẩm chậm trễ"),
    ("school", "Nhu cầu theo dõi tiến độ học tập của trẻ"),
]
engine = RankEngine(E5Encoder(root / "artifacts/models/multilingual-e5-small"))
rows = [{"id": key, "text": normalize_social(text), "expires": int(time.time()+600)} for key, text in documents]
results = []
for expected, query in queries:
    start = time.perf_counter()
    result = engine.rank(normalize_social(query), rows, 3)
    results.append({"query": query, "expected": expected, "top3": [h["id"] for h in result["hits"]],
                    "ms": round((time.perf_counter()-start)*1000), "encoded": result["encoded"], "cacheHits": result["cacheHits"]})
report = {"model": SPACE, "cases": results, "top1": sum(r["expected"] == r["top3"][0] for r in results),
          "top3": sum(r["expected"] in r["top3"] for r in results), "total": len(results),
          "limitation": "Authored smoke set with obvious distractors; not production accuracy or calibration."}
(root / "artifacts/local-semantic-smoke.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(report, ensure_ascii=True))

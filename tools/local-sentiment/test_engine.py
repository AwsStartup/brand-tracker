from types import SimpleNamespace
import unittest

from engine import SPACE, SentimentEngine, calibrate_polarity, detect_language, split_clauses


class FakeDetector:
    def compute_language_confidence_values(self, text):
        is_en = "service" in text.lower() or "great" in text.lower() or "crashes" in text.lower()
        return [
            SimpleNamespace(language=SimpleNamespace(name="VIETNAMESE"), value=0.15 if is_en else 0.88),
            SimpleNamespace(language=SimpleNamespace(name="ENGLISH"), value=0.85 if is_en else 0.12),
        ]


class FakeClassifier:
    def predict_proba(self, texts, batch_size=32):
        out = []
        for t in texts:
            low = t.lower()
            if any(k in low for k in ("chậm", "lỗi", "tệ", "không vào được", "crashes", "terrible")):
                out.append({"negative": 0.91, "positive": 0.04, "neutral": 0.05})
            elif any(k in low for k in ("ngon", "tốt", "tuyệt", "great", "amazing")):
                out.append({"negative": 0.03, "positive": 0.93, "neutral": 0.04})
            else:
                out.append({"negative": 0.10, "positive": 0.09, "neutral": 0.81})
        return out


class EngineTests(unittest.TestCase):
    def setUp(self):
        self.detector = FakeDetector()
        self.engine = SentimentEngine(
            ".",
            classifiers={"vi": FakeClassifier(), "en": FakeClassifier()},
            detector=self.detector,
        )

    def test_vietnamese_negation_complaint_is_negative(self):
        res = self.engine.classify([{"id": "1", "text": "Mạng FPT tối nào cũng không vào được, quá chậm"}])
        self.assertEqual(res["model"], SPACE)
        item = res["results"][0]
        self.assertEqual(item["sentiment"], "Negative")
        self.assertEqual(item["binaryPolarity"], "Negative")
        self.assertTrue(item["isPolarized"])
        self.assertGreater(item["negativeScore"], 0.85)

    def test_adversative_mixed_comment_preserves_negative_clause(self):
        clauses = split_clauses("vi", "Đồ uống rất ngon nhưng nhân viên phục vụ quá chậm")
        self.assertEqual(len(clauses), 2)
        res = self.engine.classify([{"id": "m1", "text": "Đồ uống rất ngon nhưng nhân viên phục vụ quá chậm"}])
        item = res["results"][0]
        self.assertEqual(item["sentiment"], "Mixed")
        self.assertEqual(item["binaryPolarity"], "Negative")
        self.assertTrue(item["clauseMixed"])
        self.assertGreater(item["maxNegativeScore"], 0.85)
        self.assertGreater(item["maxPositiveScore"], 0.85)

    def test_neutral_question_stays_in_deadzone(self):
        res = self.engine.classify([{"id": "q1", "text": "Cho mình hỏi gói cước này đăng ký ở chi nhánh nào vậy?"}])
        item = res["results"][0]
        self.assertEqual(item["sentiment"], "Neutral")
        self.assertFalse(item["isPolarized"])

    def test_short_numeric_or_emoji_is_unknown(self):
        res = self.engine.classify([{"id": "u1", "text": "95"}])
        item = res["results"][0]
        self.assertEqual(item["sentiment"], "Unknown")
        self.assertIsNone(item["binaryPolarity"])
        self.assertTrue(item["needsReview"])

    def test_borderline_scores_trigger_review(self):
        cal = calibrate_polarity({"negative": 0.42, "positive": 0.39, "neutral": 0.19})
        self.assertEqual(cal["sentiment"], "Mixed")
        self.assertTrue(cal["needsReview"])


if __name__ == "__main__":
    unittest.main()

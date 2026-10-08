import unittest
import numpy as np
from engine import RankEngine


class EngineTests(unittest.TestCase):
    def test_prefix_cache_expiry_and_text_revision(self):
        calls = []
        now = [100]
        def encode(texts):
            calls.append(texts)
            return np.array([[1., 0.] for _ in texts])
        engine = RankEngine(encode, clock=lambda: now[0])
        docs = [{"id": "c", "text": "nội dung", "expires": 102}]
        first = engine.rank("câu hỏi", docs)
        self.assertEqual(first["encoded"], 1)
        self.assertEqual(calls[0], ["query: câu hỏi", "passage: nội dung"])
        self.assertEqual(engine.rank("khác", docs)["cacheHits"], 1)
        docs[0]["text"] = "đã sửa"
        self.assertEqual(engine.rank("khác", docs)["encoded"], 1)
        now[0] = 103
        self.assertEqual(engine.rank("khác", docs)["hits"], [])
        self.assertEqual(len(engine.cache), 0)

    def test_duplicate_text_returns_independent_ids_and_cache_is_bounded(self):
        engine = RankEngine(lambda texts: np.array([[1., 0.] for _ in texts]), max_cache=1, clock=lambda: 0)
        docs = [{"id": str(i), "text": str(i // 2), "expires": 10} for i in range(4)]
        result = engine.rank("q", docs)
        self.assertEqual(result["encoded"], 2)
        self.assertEqual([h["id"] for h in result["hits"]], ["0", "1", "2", "3"])
        self.assertEqual(len(engine.cache), 1)

    def test_nonfinite_vectors_are_rejected(self):
        engine = RankEngine(lambda texts: np.full((len(texts), 2), float('nan')))
        with self.assertRaises(ValueError):
            engine.rank("q", [{"id":"c", "text":"bad", "expires":9999999999}])


if __name__ == "__main__":
    unittest.main()
